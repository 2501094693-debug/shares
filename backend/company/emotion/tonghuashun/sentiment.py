"""同花顺「社区情绪」逐日评论量（``interval_data``，需登录 cookie）。

    POST https://dataq.10jqka.com.cn/fetch-data-server/fetch/v1/interval_data
    header  Source-Id: charge-community-sentiment   Platform: mobileweb
            Cookie: <登录态，见 session.py>
    body    indexes[].codes=["{marketId}:{code}"]
            indexes[].index_info=[{index_id: community_comment_total_count}]
            time_range={time_type: NATURAL_DAILY, start, end}

这是同花顺「社区情绪」页那条逐日评论量曲线（约两年日线），数据需登录态。
没有 cookie 时返回带提示的错误，heat 面板据此退回「数据受限」。
"""

from __future__ import annotations

import json
import logging
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any
from urllib.parse import quote

from core.codes import normalize_code, safe_str
from core.cache import TtlCache
from core.http import browser_post

from company.emotion.tonghuashun._common import TZ_CN, ths_market
from company.emotion.tonghuashun.session import load_cookie, refresh_from_browser, save_cookie

logger = logging.getLogger(__name__)

INTERVAL_API = "https://dataq.10jqka.com.cn/fetch-data-server/fetch/v1/interval_data"
SOURCE_ID = "charge-community-sentiment"
COMMENT_INDEX = "community_comment_total_count"
SENTIMENT_PAGE = "https://ozone.10jqka.com.cn/webpage/fee-operation/communitySentiment.html"

_series_cache = TtlCache(1800)


def _safe_cookie(cookie: str) -> str:
    """Cookie 头必须是 latin-1。含中文（如 u_name 昵称）时把该值百分号编码。"""
    try:
        cookie.encode("latin-1")
        return cookie
    except UnicodeEncodeError:
        pass
    parts: list[str] = []
    for seg in cookie.split(";"):
        seg = seg.strip()
        if not seg:
            continue
        key, sep, val = seg.partition("=")
        if sep:
            try:
                val.encode("latin-1")
            except UnicodeEncodeError:
                val = quote(val, safe="")
            try:
                key.encode("latin-1")
            except UnicodeEncodeError:
                key = quote(key, safe="")
            parts.append(f"{key}={val}")
        else:
            try:
                seg.encode("latin-1")
                parts.append(seg)
            except UnicodeEncodeError:
                parts.append(quote(seg, safe=""))
    return "; ".join(parts)


def _headers(cookie: str, code: str = "") -> dict[str, str]:
    page = f"{SENTIMENT_PAGE}?stockCode={code}" if code else SENTIMENT_PAGE
    return {
        "Content-Type": "application/json",
        "Source-Id": SOURCE_ID,
        "Platform": "mobileweb",
        "Referer": page,
        "Origin": "https://ozone.10jqka.com.cn",
        "Cookie": _safe_cookie(cookie),
    }


def _is_auth_fail(payload: Any) -> bool:
    if not isinstance(payload, dict):
        return False
    status = payload.get("status_code")
    msg = safe_str(payload.get("status_msg"))
    if status in (401, "401"):
        return True
    return "sess_tk" in msg or "登录" in msg or "login" in msg.lower()



def _to_date(value: Any) -> str:
    """时间戳（秒/毫秒）或 ``YYYYMMDD``/``YYYY-MM-DD`` → ``YYYY-MM-DD``。"""
    if value is None:
        return ""
    if isinstance(value, (int, float)) or (isinstance(value, str) and value.strip().isdigit()):
        num = float(value)
        if num > 1e12:  # 毫秒
            num /= 1000.0
        elif num > 1e9:  # 秒
            pass
        else:  # 8 位日期
            text = str(int(num))
            if len(text) == 8:
                return f"{text[:4]}-{text[4:6]}-{text[6:8]}"
            return ""
        try:
            return datetime.fromtimestamp(num, tz=timezone.utc).astimezone(TZ_CN).date().isoformat()
        except (OverflowError, OSError, ValueError):
            return ""
    text = safe_str(value).strip()
    if len(text) >= 10 and text[4] == "-":
        return text[:10]
    if len(text) == 8 and text.isdigit():
        return f"{text[:4]}-{text[4:6]}-{text[6:8]}"
    return ""


def _pairs_from_node(node: Any) -> list[tuple[str, float]]:
    """从各种可能的节点里抽 ``(date, value)`` 对。"""
    out: list[tuple[str, float]] = []

    def as_num(v: Any) -> float | None:
        try:
            return float(v)
        except (TypeError, ValueError):
            return None

    if isinstance(node, dict):
        dates = node.get("dates") or node.get("date") or node.get("times") or node.get("time")
        values = node.get("values") or node.get("value") or node.get("data")
        if isinstance(dates, list) and isinstance(values, list) and len(dates) == len(values):
            for d, v in zip(dates, values):
                num = as_num(v)
                day = _to_date(d)
                if day and num is not None:
                    out.append((day, num))
            if out:
                return out
        # 列表套 {date, value}/{time, val}
        for key_d, key_v in (("date", "value"), ("time", "value"), ("date", "val"), ("t", "v")):
            if all(isinstance(x, dict) and key_d in x and key_v in x for x in node.values()):
                break
    if isinstance(node, list):
        for item in node:
            if isinstance(item, (list, tuple)) and len(item) >= 2:
                day = _to_date(item[0])
                num = as_num(item[1])
                if day and num is not None:
                    out.append((day, num))
            elif isinstance(item, dict):
                day = _to_date(item.get("date") or item.get("time") or item.get("t"))
                num = as_num(item.get("value") if "value" in item else item.get("val", item.get("v")))
                if day and num is not None:
                    out.append((day, num))
    return out


def _find_series(node: Any, index_id: str, depth: int = 0) -> list[tuple[str, float]]:
    """递归找 ``index_id`` 对应的序列。"""
    if depth > 8 or node is None:
        return []
    if isinstance(node, dict):
        if index_id in node:
            pairs = _pairs_from_node(node[index_id])
            if pairs:
                return pairs
        # 键里可能带 index 名的直接节点
        for key, value in node.items():
            if isinstance(key, str) and index_id in key:
                pairs = _pairs_from_node(value)
                if pairs:
                    return pairs
        for value in node.values():
            pairs = _find_series(value, index_id, depth + 1)
            if pairs:
                return pairs
    elif isinstance(node, list):
        for item in node:
            pairs = _find_series(item, index_id, depth + 1)
            if pairs:
                return pairs
    return []


def _parse_payload(payload: Any, index_id: str) -> list[tuple[str, float]]:
    """解析 dataq ``interval_data`` 真实结构：

    ``data.time_range`` = [每日时间戳...]；``data.indexes`` 定义索引顺序；
    ``data.data[].values`` = ``[{idx, values:[按日数值]}]``，与 time_range 对齐。
    """
    data = payload.get("data") if isinstance(payload, dict) else None
    if not isinstance(data, dict):
        return []
    time_range = data.get("time_range")
    slots = data.get("data")
    indexes = data.get("indexes")
    if not isinstance(time_range, list) or not isinstance(slots, list):
        return []
    idx = None
    if isinstance(indexes, list):
        for i, info in enumerate(indexes):
            if isinstance(info, dict) and info.get("index_id") == index_id:
                idx = i
                break
    if idx is None:
        idx = 0
    out: list[tuple[str, float]] = []
    for slot in slots:
        if not isinstance(slot, dict):
            continue
        series = None
        values = slot.get("values")
        if isinstance(values, list):
            for v in values:
                if isinstance(v, dict) and v.get("idx") == idx:
                    series = v.get("values")
                    break
            if series is None and values and isinstance(values[0], dict):
                series = values[0].get("values")
        if not isinstance(series, list):
            continue
        for ts, val in zip(time_range, series):
            day = _to_date(ts)
            try:
                num = float(val)
            except (TypeError, ValueError):
                continue
            if day:
                out.append((day, num))
    return out


def fetch_comment_series(
    code: str,
    *,
    days: int = 30,
    raw: bool = False,
) -> dict[str, Any]:
    """近 ``days`` 天的逐日评论量。返回 ``{ok, error, points:[{date, comment_total}]}``。"""
    stock = normalize_code(code) or safe_str(code)
    if not stock:
        return {"ok": False, "error": "缺少股票代码", "points": []}
    if not raw:
        cached = _series_cache.get(f"thscmt:{stock}:{int(days)}")
        if isinstance(cached, dict) and cached.get("points"):
            return cached

    market = ths_market(stock) or "17"
    now = int(time.time())
    body = {
        "indexes": [
            {
                "codes": [f"{market}:{stock}"],
                "index_info": [{"index_id": COMMENT_INDEX}],
            }
        ],
        "time_range": {
            "time_type": "NATURAL_DAILY",
            "end": now,
            "start": now - max(int(days), 1) * 86400,
        },
    }

    def _request(cookie: str) -> Any:
        resp = browser_post(INTERVAL_API, json_body=body, headers=_headers(cookie, stock), timeout=25)
        return resp.json()

    cookie = load_cookie()
    if not cookie:
        # 没有就用浏览器里现有登录态的 cookie 自动补一次
        cookie = refresh_from_browser()
        if cookie:
            save_cookie(cookie)
    if not cookie:
        return {
            "ok": False,
            "error": "缺同花顺登录态：请把登录后的整段 Cookie 写入 ths_cookie.txt 或设环境变量 THS_COOKIE",
            "points": [],
        }

    try:
        payload = _request(cookie)
    except Exception as exc:  # noqa: BLE001
        logger.warning("同花顺逐日评论请求失败 %s: %s", stock, exc)
        return {"ok": False, "error": str(exc), "points": []}

    # 登录态失效：自动从浏览器重读一次再试（浏览器仍登录时即可自愈）
    if _is_auth_fail(payload):
        fresh = refresh_from_browser()
        if fresh and fresh != cookie:
            cookie = fresh
            save_cookie(fresh)
            try:
                payload = _request(cookie)
            except Exception as exc:  # noqa: BLE001
                return {"ok": False, "error": str(exc), "points": []}

    if isinstance(payload, dict):
        status = payload.get("status_code")
        if status not in (None, 0, "0"):
            msg = safe_str(payload.get("status_msg")) or f"status_code={status}"
            hint = ""
            if _is_auth_fail(payload):
                hint = "（登录态已失效，且未能自动刷新；请在浏览器重新登录后重跑，或重新写入 Cookie）"
            return {"ok": False, "error": msg + hint, "points": [], **({"raw": payload} if raw else {})}

    pairs = _parse_payload(payload, COMMENT_INDEX) or _find_series(payload, COMMENT_INDEX)
    cutoff = (date.today() - timedelta(days=int(days))).isoformat()
    points = [
        {"date": day, "comment_total": int(round(num))}
        for day, num in pairs
        if day and day >= cutoff
    ]
    points.sort(key=lambda p: p["date"])
    result: dict[str, Any] = {"ok": True, "error": "", "points": points}
    if raw:
        result["raw"] = payload
    else:
        _series_cache.put(f"thscmt:{stock}:{int(days)}", result)
    return result


def _main() -> None:  # pragma: no cover - 命令行
    import argparse

    from company.emotion.tonghuashun.session import cookie_file, refresh_from_browser, save_cookie

    parser = argparse.ArgumentParser(description="同花顺逐日评论（社区情绪）")
    parser.add_argument("--set", dest="set_cookie", default="", help="写入 Cookie 到文件（整段粘贴）")
    parser.add_argument("--from-browser", action="store_true", help="从本机浏览器读取 Cookie 并写入（需 browser_cookie3）")
    parser.add_argument("--show", action="store_true", help="显示当前是否已配置 Cookie")
    parser.add_argument("--code", default="", help="股票代码")
    parser.add_argument("--dump", action="store_true", help="打印接口原始 JSON（调试格式用）")
    parser.add_argument("--json", action="store_true", help="以 JSON 打印解析结果")
    args = parser.parse_args()

    if args.from_browser:
        cookie = refresh_from_browser()
        if cookie:
            path = save_cookie(cookie)
            print(f"已从浏览器读取 Cookie（{len(cookie)} 字符）并写入 → {path}")
        else:
            print("未能从浏览器读取（未安装 browser_cookie3，或浏览器未登录 10jqka，或被加密锁占用）")
        return
    if args.set_cookie:
        path = save_cookie(args.set_cookie)
        print(f"已写入 Cookie → {path}")
        return
    if args.show:
        from company.emotion.tonghuashun.session import load_cookie

        cookie = load_cookie()
        if cookie:
            print(f"已配置 Cookie（{len(cookie)} 字符）文件：{cookie_file()}")
        else:
            print(f"未配置 Cookie。请把整段 Cookie 写入：{cookie_file()}")
        return
    if args.code:
        pack = fetch_comment_series(args.code, raw=args.dump)
        if args.json or args.dump:
            print(json.dumps(pack, ensure_ascii=False, indent=2))
        else:
            print("error:", pack.get("error"))
            for p in pack.get("points") or []:
                print(p["date"], p["comment_total"])
        return
    parser.print_help()


if __name__ == "__main__":  # pragma: no cover
    _main()
