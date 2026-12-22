"""外资券商席位监控服务。

数据口径（混用两套源）：
- 东财龙虎榜（``money.eastmoney.service``）：一次拉某交易日全市场上榜股与买/卖前五
  席位，用来「每日发现」哪些上榜股出现目标外资券商营业部，并带上榜原因与后续
  1/2/5/10 日涨幅（d1/d2/d5/d10）。
- 同花顺营业部（``money.tonghuashun``）：给营业部稳定 ``orgcode`` + 画像
  （1 年上榜次数、持仓 1~5 日胜率、操作历史），用于锁定实体与展示画像。

⚠️ 重要口径：龙虎榜是「营业部/席位」，不是机构本体。这里匹配的是这三家在华
券商子公司（高盛(中国)证券、摩根大通证券(中国)、瑞银证券）的营业部席位，只能
近似追踪其"通道活跃"，不等于母公司自营 / QFII 持仓，仅供参考。
"""

from __future__ import annotations

import time
from typing import Any, Optional

from core.cache import TtlCache

from money.eastmoney.service import service as em_service
from money.foreign_seat import store
from money.foreign_seat.entities import (
    ENTITY_CODES,
    ENTITY_LABELS,
    classify_seat,
    entity_label,
    normalize_entity,
)
from money.tonghuashun import (
    fetch_department,
    fetch_lhb_dates,
    fetch_stock_departments,
    fetch_yyb_profile,
)

_NOTE = "龙虎榜营业部席位口径：高盛(中国)/摩根大通证券(中国)/瑞银证券 的营业部通道，非机构本体持仓，仅供参考"

_profile_cache = TtlCache(1800.0)

_NUM_FIELDS = ("buy", "sell", "net", "buy_ratio", "sell_ratio", "d1", "d2", "d5", "d10", "change_pct")


def _num(value: Any) -> Optional[float]:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _norm_date(value: str) -> str:
    text = str(value or "").strip()
    if len(text) == 8 and text.isdigit():
        return f"{text[:4]}-{text[4:6]}-{text[6:]}"
    return text


# ---------- 解析 / 匹配 ----------

def _match_rows(payload: dict[str, Any]) -> list[dict[str, Any]]:
    """把一个 daily / stock 结构摊平成「命中目标外资席位的记录」。"""
    bucket: dict[tuple[str, str, str], dict[str, Any]] = {}
    for item in payload.get("items") or []:
        code = str(item.get("code") or "").strip()
        if not code:
            continue
        stock_name = str(item.get("name") or "").strip()
        date = str(item.get("date") or "").strip()
        market = str(item.get("market") or "").strip()
        industry = str(item.get("l1_name") or "").strip()
        change_pct = _num(item.get("change_pct"))
        for listing in item.get("listings") or []:
            reason = str(listing.get("reason") or "").strip()
            forward = {k: _num(listing.get(k)) for k in ("d1", "d2", "d5", "d10")}
            for side, key in (("buy", "buyers"), ("sell", "sellers")):
                for seat in listing.get(key) or []:
                    dept = str(seat.get("dept") or "").strip()
                    entity = classify_seat(dept)
                    if not entity:
                        continue
                    rec = {
                        "date": date,
                        "code": code,
                        "stock_name": stock_name,
                        "market": market,
                        "industry": industry,
                        "side": side,
                        "dept": dept,
                        "dept_type": str(seat.get("dept_type") or ""),
                        "entity": entity,
                        "entity_label": entity_label(entity),
                        "orgcode": "",
                        "buy": _num(seat.get("buy")),
                        "sell": _num(seat.get("sell")),
                        "net": _num(seat.get("net")),
                        "buy_ratio": _num(seat.get("buy_ratio")),
                        "sell_ratio": _num(seat.get("sell_ratio")),
                        "change_pct": change_pct,
                        "reason": reason,
                        **forward,
                    }
                    k = (date, code, dept)
                    prev = bucket.get(k)
                    if prev is None:
                        bucket[k] = rec
                        continue
                    # 东财龙虎榜把「买前五」和「卖前五」拆成两组名单，同一席位的买额
                    # 只出现在买方名单、卖额只出现在卖方名单。同一席位同一天可能既在
                    # 买前五又在卖前五，合并时应累加买/卖额，不能互相覆盖，否则买卖
                    # 任一方会被丢弃（现象：明明有买有卖，展示却只剩「卖」）。
                    pb = _num(prev.get("buy")) or 0.0
                    ps = _num(prev.get("sell")) or 0.0
                    rb = _num(rec.get("buy")) or 0.0
                    rs = _num(rec.get("sell")) or 0.0
                    buy = pb + rb
                    sell = ps + rs
                    net = buy - sell
                    merged_reason = prev.get("reason") or ""
                    if reason and reason not in merged_reason:
                        merged_reason = "；".join([x for x in (merged_reason, reason) if x])
                    prev.update(
                        {
                            "side": "buy" if net > 0 else ("sell" if net < 0 else prev.get("side") or side),
                            "buy": buy,
                            "sell": sell,
                            "net": net,
                            "buy_ratio": rec.get("buy_ratio") if rec.get("buy_ratio") is not None else prev.get("buy_ratio"),
                            "sell_ratio": rec.get("sell_ratio") if rec.get("sell_ratio") is not None else prev.get("sell_ratio"),
                            "change_pct": rec.get("change_pct") if rec.get("change_pct") is not None else prev.get("change_pct"),
                            "industry": rec["industry"],
                            "stock_name": rec["stock_name"],
                            "market": rec["market"],
                            "dept_type": rec["dept_type"],
                            "d1": rec["d1"],
                            "d2": rec["d2"],
                            "d5": rec["d5"],
                            "d10": rec["d10"],
                        }
                    )
                    prev["reason"] = merged_reason
    return list(bucket.values())


def _orgcode_by_entity() -> dict[str, str]:
    registry = store.load_registry()
    out: dict[str, str] = {}
    for orgcode, info in registry.items():
        entity = str(info.get("entity") or "")
        if entity and entity not in out:
            out[entity] = orgcode
    return out


def _resolve_orgcodes(rows: list[dict[str, Any]]) -> None:
    """给命中行补上 orgcode：先用登记表，缺失时向同花顺发现并补录。"""
    if not rows:
        return
    entity_org = _orgcode_by_entity()
    missing = {r["entity"] for r in rows} - set(entity_org)
    if missing:
        codes = sorted({r["code"] for r in rows if r.get("entity") in missing})
        for code in codes:
            need = {r["entity"] for r in rows if r.get("code") == code} & missing
            if not need:
                continue
            try:
                dep = fetch_stock_departments(code)
            except Exception:  # noqa: BLE001
                continue
            for it in dep.get("items") or []:
                name = str(it.get("name") or "")
                orgcode = str(it.get("orgcode") or "").strip().lower()
                entity = classify_seat(name)
                if entity and orgcode:
                    store.remember_orgcode(orgcode, name, entity)
                    entity_org.setdefault(entity, orgcode)
            missing = {r["entity"] for r in rows} - set(entity_org)
            if not missing:
                break
    for row in rows:
        row["orgcode"] = entity_org.get(row.get("entity") or "", "")


def aggregate_entities(
    rows: list[dict[str, Any]], entities: Optional[list[str]] = None
) -> list[dict[str, Any]]:
    ents = list(entities) if entities else list(ENTITY_CODES)
    agg: dict[str, dict[str, Any]] = {}
    for e in ents:
        agg[e] = {
            "entity": e,
            "entity_label": entity_label(e),
            "hit_count": 0,
            "stock_count": 0,
            "buy_amt": 0.0,
            "sell_amt": 0.0,
            "net_amt": 0.0,
            "buy_amt_yi": 0.0,
            "sell_amt_yi": 0.0,
            "net_amt_yi": 0.0,
            "avg_d5": None,
            "_codes": set(),
            "_d5": [],
        }
    for row in rows:
        e = row.get("entity")
        if e not in agg:
            continue
        a = agg[e]
        a["hit_count"] += 1
        a["_codes"].add(row.get("code"))
        for key, field in (("buy", "buy_amt"), ("sell", "sell_amt"), ("net", "net_amt")):
            value = row.get(key)
            if value is not None:
                a[field] += float(value)
        if row.get("d5") is not None:
            a["_d5"].append(float(row["d5"]))
    out: list[dict[str, Any]] = []
    for e in ents:
        a = agg[e]
        d5 = a.pop("_d5")
        codes = a.pop("_codes")
        a["stock_count"] = len(codes)
        a["buy_amt"] = round(a["buy_amt"], 2)
        a["sell_amt"] = round(a["sell_amt"], 2)
        a["net_amt"] = round(a["net_amt"], 2)
        a["buy_amt_yi"] = round(a["buy_amt"] / 1e8, 4)
        a["sell_amt_yi"] = round(a["sell_amt"] / 1e8, 4)
        a["net_amt_yi"] = round(a["net_amt"] / 1e8, 4)
        a["avg_d5"] = round(sum(d5) / len(d5), 2) if d5 else None
        out.append(a)
    return out


# ---------- 扫描 / 日度 ----------

def scan_date(date: str = "", *, force: bool = False, with_orgcode: bool = True) -> dict[str, Any]:
    """拉某交易日东财龙虎榜全量 → 匹配三家席位 → 落盘。"""
    payload = em_service.daily(date=(date or "").strip(), force=force)
    trade_date = str(payload.get("date") or date or "").strip()
    rows = _match_rows(payload)
    if with_orgcode and rows:
        _resolve_orgcodes(rows)
    store.save_events(trade_date, rows)
    return {
        "date": trade_date,
        "scanned_stocks": int(payload.get("count") or len(payload.get("items") or [])),
        "matched": len(rows),
        "summary": aggregate_entities(rows, list(ENTITY_CODES)),
        "rows": rows,
        "source": "eastmoney",
        "note": _NOTE,
    }


def _daily_payload(
    date: str, rows: list[dict[str, Any]], entity: Optional[str], source: str
) -> dict[str, Any]:
    if entity:
        rows = [r for r in rows if r.get("entity") == entity]
    ents = [entity] if entity else list(ENTITY_CODES)
    rows_sorted = sorted(rows, key=lambda r: abs(r.get("net") or 0), reverse=True)
    return {
        "date": date,
        "entity": entity or "",
        "source": source,
        "matched": len(rows_sorted),
        "summary": aggregate_entities(rows_sorted, ents),
        "rows": rows_sorted,
        "note": _NOTE,
    }


def daily(date: str = "", entity: Optional[str] = None, *, refresh: bool = False) -> dict[str, Any]:
    """某交易日命中明细（默认读已落盘；未落盘或 refresh 时实时扫描）。"""
    ent = normalize_entity(entity)
    day = str(date or "").strip()
    if day and store.has_events(day) and not refresh:
        return _daily_payload(day, store.load_events(day), ent, "store")
    data = scan_date(day, force=refresh)
    return _daily_payload(data["date"], data["rows"], ent, "live")


def _ensure_events() -> None:
    if not store.event_dates():
        try:
            scan_date("", force=False)
        except Exception:  # noqa: BLE001
            pass


def summary(days: int = 20, entity: Optional[str] = None, *, refresh: bool = False) -> dict[str, Any]:
    """近 N 个交易日汇总（按实体聚合）。"""
    ent = normalize_entity(entity)
    n = max(1, int(days or 20))
    if refresh:
        try:
            scan_date("", force=True)
        except Exception:  # noqa: BLE001
            pass
    else:
        _ensure_events()
    dates = store.event_dates()[-n:]
    rows = store.load_recent_events(n)
    if ent:
        rows = [r for r in rows if r.get("entity") == ent]
    ents = [ent] if ent else list(ENTITY_CODES)
    return {
        "days": n,
        "dates": dates,
        "entity": ent or "",
        "matched": len(rows),
        "summary": aggregate_entities(rows, ents),
        "note": _NOTE,
    }


_FLOW_LABELS = {
    "pure_buy": "基本上纯买",
    "pure_sell": "基本上纯卖",
    "mixed": "买卖都有",
}
_FLOW_THRESHOLD = 0.9


def _flow_kind(
    buy: Any, sell: Any, *, threshold: float = _FLOW_THRESHOLD
) -> Optional[str]:
    """按买卖占比切分：pure_buy / pure_sell / mixed；买卖额均为 0 返回 None。"""
    b = _num(buy) or 0.0
    s = _num(sell) or 0.0
    total = b + s
    if total <= 0:
        return None
    thr = float(threshold)
    buy_share = b / total
    sell_share = s / total
    if buy_share >= thr:
        return "pure_buy"
    if sell_share >= thr:
        return "pure_sell"
    return "mixed"


def movers(days: int = 5, entity: Optional[str] = None, limit: int = 30) -> dict[str, Any]:
    """近 N 日龙虎榜命中三分（基本上纯买/纯卖/买卖都有）+ 次日买入胜率（d1>0）。"""
    ent = normalize_entity(entity)
    n = max(1, int(days or 5))
    row_limit = max(1, int(limit or 30))
    thr = _FLOW_THRESHOLD
    _ensure_events()
    rows = store.load_recent_events(n)
    if ent:
        rows = [r for r in rows if r.get("entity") == ent]

    raw: dict[str, list[dict[str, Any]]] = {k: [] for k in _FLOW_LABELS}
    for r in rows:
        buy = _num(r.get("buy"))
        sell = _num(r.get("sell"))
        kind = _flow_kind(buy, sell, threshold=thr)
        if not kind:
            continue
        b = buy or 0.0
        s = sell or 0.0
        total = b + s
        buy_share = round(b / total, 4) if total > 0 else None
        net = _num(r.get("net"))
        if net is None:
            net = b - s
        item = {
            "date": r.get("date") or "",
            "entity": r.get("entity"),
            "entity_label": entity_label(r.get("entity") or ""),
            "code": r.get("code"),
            "stock_name": r.get("stock_name"),
            "industry": r.get("industry"),
            "dept": r.get("dept") or "",
            "buy": round(b, 2) if buy is not None else None,
            "sell": round(s, 2) if sell is not None else None,
            "net": round(net, 2),
            "net_amt_yi": round(net / 1e8, 4),
            "buy_share": buy_share,
            "flow_kind": kind,
            "d1": _num(r.get("d1")),
            "reason": r.get("reason") or "",
        }
        raw[kind].append(item)

    buckets: dict[str, dict[str, Any]] = {}
    for kind, label in _FLOW_LABELS.items():
        items = raw[kind]
        items.sort(key=lambda x: abs(x.get("net") or 0.0), reverse=True)
        d1s = [float(x["d1"]) for x in items if x.get("d1") is not None]
        sample_n = len(d1s)
        win_n = sum(1 for v in d1s if v > 0)
        win_rate = round(100.0 * win_n / sample_n, 2) if sample_n else None
        avg_d1 = round(sum(d1s) / sample_n, 3) if sample_n else None
        buckets[kind] = {
            "label": label,
            "count": len(items),
            "sample_n": sample_n,
            "win_n": win_n,
            "win_rate": win_rate,
            "avg_d1": avg_d1,
            "rows": items[:row_limit],
        }

    return {
        "days": n,
        "entity": ent or "",
        "threshold": thr,
        "buckets": buckets,
        "note": _NOTE,
    }


# ---------- 个股 ----------

def stock(code: str, *, refresh: bool = False) -> dict[str, Any]:
    """某只股票历史上被这三家席位买卖的记录。"""
    stock_code = str(code or "").strip()
    if not stock_code:
        raise ValueError("缺少股票代码")
    rows: list[dict[str, Any]] = []
    try:
        payload = em_service.stock(stock_code, force=refresh)
        rows = _match_rows(payload)
        if rows:
            _resolve_orgcodes(rows)
    except Exception:  # noqa: BLE001
        rows = []
    if not rows:
        rows = [r for r in store.load_recent_events(0) if r.get("code") == stock_code]
    rows.sort(key=lambda r: (str(r.get("date") or ""), abs(r.get("net") or 0)), reverse=True)
    return {
        "code": stock_code,
        "matched": len(rows),
        "rows": rows,
        "summary": aggregate_entities(rows, list(ENTITY_CODES)),
        "note": _NOTE,
    }


# ---------- 营业部画像 / 实体信息 ----------

def profile(
    entity: str, *, history_limit: int = 60, refresh: bool = False
) -> dict[str, Any]:
    """某实体对应营业部的同花顺画像（1年上榜/胜率/操作历史）。"""
    ent = normalize_entity(entity)
    if not ent:
        raise ValueError(f"未知实体：{entity}（可选 gs/jpm/ubs 或 高盛/摩根大通/瑞银）")
    cache_key = f"profile:{ent}:{int(history_limit)}"
    if not refresh:
        hit = _profile_cache.get(cache_key)
        if hit is not None:
            return hit
    entity_org = _orgcode_by_entity()
    orgcode = entity_org.get(ent)
    if not orgcode:
        raise ValueError(f"尚未发现「{entity_label(ent)}」营业部 orgcode，请先扫描一日龙虎榜")
    data = fetch_department(orgcode, history_limit=max(0, int(history_limit)))
    try:
        mobile = fetch_yyb_profile(orgcode, history_limit=0)
    except Exception:  # noqa: BLE001
        mobile = {}
    mobile = mobile if isinstance(mobile, dict) else {}
    out = {
        "entity": ent,
        "entity_label": entity_label(ent),
        "orgcode": orgcode,
        "department_name": data.get("name") or mobile.get("name") or "",
        "year_list_count": data.get("year_list_count"),
        "best_hold_days": data.get("best_hold_days"),
        "hold_win_rate": data.get("hold_win_rate") or [],
        "follow_success": mobile.get("periods") or {},
        "follow_success_curve": mobile.get("follow_success_curve") or {},
        "classic": data.get("classic"),
        "summary": data.get("summary") or {},
        "history": data.get("history") or [],
        "url": data.get("url") or "",
        "source": "tonghuashun_enhanced",
    }
    _profile_cache.put(cache_key, out)
    return out


def entities_info() -> dict[str, Any]:
    entity_org = _orgcode_by_entity()
    registry = store.load_registry()
    items = []
    for code in ENTITY_CODES:
        orgcode = entity_org.get(code, "")
        items.append(
            {
                "entity": code,
                "label": entity_label(code),
                "orgcode": orgcode,
                "department_name": (registry.get(orgcode) or {}).get("name", "") if orgcode else "",
            }
        )
    return {"entities": items, "registry": registry}


def overview(entity: Optional[str] = None, *, refresh: bool = False) -> dict[str, Any]:
    """一屏总览：当日命中 + 多/单实体画像（前端卡片可直接用）。"""
    ent = normalize_entity(entity)
    day = daily("", ent, refresh=refresh)
    profiles: list[dict[str, Any]] = []
    for code in ([ent] if ent else list(ENTITY_CODES)):
        try:
            profiles.append(profile(code, history_limit=0))
        except Exception as exc:  # noqa: BLE001
            profiles.append(
                {"entity": code, "entity_label": entity_label(code), "error": str(exc)}
            )
    return {"daily": day, "profiles": profiles, "dates": store.event_dates(), "note": _NOTE}


# ---------- 历史回补 ----------

def signals(days: int = 5, entity: Optional[str] = None, *, refresh: bool = False) -> dict[str, Any]:
    """龙虎榜信号台：方向胜率 + 共振/大额/连续/首次上榜 + 时间线（仅龙虎榜口径）。"""
    n = max(1, min(int(days or 5), 250))
    if refresh:
        try:
            scan_date("", force=False)
        except Exception:  # noqa: BLE001
            pass
    _ensure_events()
    dates = store.event_dates()[-n:]
    all_rows = store.load_recent_events(n)
    ent = (entity or "").strip().lower() or None
    rows = [r for r in all_rows if (r.get("entity") or "") == ent] if ent else all_rows

    def _avg(values: list[float]) -> Optional[float]:
        return round(sum(values) / len(values), 3) if values else None

    def _win(values: list[float], positive: bool) -> Optional[float]:
        if not values:
            return None
        ok = sum(1 for v in values if (v > 0 if positive else v < 0))
        return round(100.0 * ok / len(values), 2)

    entities = [ent] if ent else list(ENTITY_CODES)
    stats: list[dict[str, Any]] = []
    for code in entities:
        ers = [r for r in rows if (r.get("entity") or "") == code]
        buy = [r for r in ers if (_num(r.get("net")) or 0) > 0]
        sell = [r for r in ers if (_num(r.get("net")) or 0) < 0]
        buy_d1 = [float(r["d1"]) for r in buy if _num(r.get("d1")) is not None]
        buy_d5 = [float(r["d5"]) for r in buy if _num(r.get("d5")) is not None]
        sell_d1 = [float(r["d1"]) for r in sell if _num(r.get("d1")) is not None]
        sell_d5 = [float(r["d5"]) for r in sell if _num(r.get("d5")) is not None]
        net_sum = sum((_num(r.get("net")) or 0.0) for r in ers)
        stats.append({
            "entity": code,
            "entity_label": entity_label(code),
            "hit_count": len(ers),
            "stock_count": len({r.get("code") for r in ers if r.get("code")}),
            "buy_hits": len(buy),
            "sell_hits": len(sell),
            "net_amt": round(net_sum, 2),
            "net_amt_yi": round(net_sum / 1e8, 4),
            "buy_amt_yi": round(sum((_num(r.get("buy")) or 0.0) for r in ers) / 1e8, 4),
            "sell_amt_yi": round(sum((_num(r.get("sell")) or 0.0) for r in ers) / 1e8, 4),
            "buy_avg_d1": _avg(buy_d1),
            "buy_avg_d5": _avg(buy_d5),
            "buy_win_d1": _win(buy_d1, True),
            "buy_win_d5": _win(buy_d5, True),
            "sell_avg_d1": _avg(sell_d1),
            "sell_avg_d5": _avg(sell_d5),
            "sell_win_d1": _win(sell_d1, False),
            "sell_win_d5": _win(sell_d5, False),
            "samples": {
                "buy_d1": len(buy_d1), "buy_d5": len(buy_d5),
                "sell_d1": len(sell_d1), "sell_d5": len(sell_d5),
            },
        })

    # 共振 / 分歧（跨实体，同日同股）
    groups: dict[tuple[str, str], dict[str, Any]] = {}
    for r in all_rows:
        code = r.get("code") or ""
        date = r.get("date") or ""
        if not code or not date:
            continue
        g = groups.setdefault((date, code), {
            "date": date, "code": code,
            "stock_name": r.get("stock_name") or "",
            "industry": r.get("industry") or "",
            "net": 0.0, "buy": set(), "sell": set(),
        })
        net = _num(r.get("net")) or 0.0
        g["net"] += net
        e = r.get("entity") or ""
        if net > 0:
            g["buy"].add(e)
        elif net < 0:
            g["sell"].add(e)

    resonance: list[dict[str, Any]] = []
    for g in groups.values():
        buys = [x for x in g["buy"] if x]
        sells = [x for x in g["sell"] if x]
        is_align = len(buys) >= 2
        is_diverge = bool(buys) and bool(sells)
        if not (is_align or is_diverge):
            continue
        if ent and ent not in buys and ent not in sells:
            continue
        resonance.append({
            "type": "共振" if is_align else "分歧",
            "date": g["date"], "code": g["code"],
            "stock_name": g["stock_name"], "industry": g["industry"],
            "buy_entities": [entity_label(x) for x in buys],
            "sell_entities": [entity_label(x) for x in sells],
            "net_amt_yi": round(g["net"] / 1e8, 4),
            "entities_n": len(set(buys) | set(sells)),
        })
    resonance.sort(key=lambda x: (0 if x["type"] == "共振" else 1, -x["entities_n"], -abs(x["net_amt_yi"])))
    resonance = resonance[:30]

    # 大额净买入（按 日+股 合并）
    big: dict[tuple[str, str], dict[str, Any]] = {}
    for r in rows:
        code = r.get("code") or ""
        date = r.get("date") or ""
        if not code or not date:
            continue
        b = big.setdefault((date, code), {
            "date": date, "code": code,
            "stock_name": r.get("stock_name") or "",
            "industry": r.get("industry") or "",
            "net": 0.0, "entities": set(),
        })
        b["net"] += _num(r.get("net")) or 0.0
        if r.get("entity"):
            b["entities"].add(r["entity"])
    big_buys = [
        {"date": v["date"], "code": v["code"], "stock_name": v["stock_name"], "industry": v["industry"],
         "net_amt_yi": round(v["net"] / 1e8, 4), "entities": [entity_label(x) for x in v["entities"]]}
        for v in big.values() if v["net"] > 0
    ]
    big_buys.sort(key=lambda x: -x["net_amt_yi"])
    big_buys = big_buys[:20]

    # 连续 / 多次上榜（窗口内不同日期数 >= 2）
    rep: dict[str, dict[str, Any]] = {}
    for r in rows:
        code = r.get("code") or ""
        if not code:
            continue
        q = rep.setdefault(code, {
            "code": code, "stock_name": r.get("stock_name") or "",
            "industry": r.get("industry") or "",
            "dates": set(), "entities": set(), "net": 0.0,
        })
        if r.get("date"):
            q["dates"].add(r["date"])
        if r.get("entity"):
            q["entities"].add(r["entity"])
        q["net"] += _num(r.get("net")) or 0.0
    repeat = [
        {"code": v["code"], "stock_name": v["stock_name"], "industry": v["industry"],
         "hit_dates": sorted(v["dates"]), "hit_count": len(v["dates"]),
         "entities": [entity_label(x) for x in v["entities"]],
         "net_amt_yi": round(v["net"] / 1e8, 4)}
        for v in rep.values() if len(v["dates"]) >= 2
    ]
    repeat.sort(key=lambda x: (-x["hit_count"], -abs(x["net_amt_yi"])))
    repeat = repeat[:20]

    # 首次净买入（窗口内仅一次上榜且净买入）
    first_buys = [
        {"date": sorted(v["dates"])[-1], "code": v["code"], "stock_name": v["stock_name"],
         "industry": v["industry"], "net_amt_yi": round(v["net"] / 1e8, 4),
         "entities": [entity_label(x) for x in v["entities"]]}
        for v in rep.values() if len(v["dates"]) == 1 and v["net"] > 0
    ]
    first_buys.sort(key=lambda x: -x["net_amt_yi"])
    first_buys = first_buys[:20]

    timeline = [
        {
            "date": r.get("date") or "",
            "entity": r.get("entity") or "",
            "entity_label": entity_label(r.get("entity") or ""),
            "code": r.get("code") or "",
            "stock_name": r.get("stock_name") or "",
            "industry": r.get("industry") or "",
            "net": r.get("net"),
            "net_amt_yi": round((_num(r.get("net")) or 0.0) / 1e8, 4),
            "d1": _num(r.get("d1")),
            "d5": _num(r.get("d5")),
            "reason": r.get("reason") or "",
        }
        for r in rows
    ]
    timeline.sort(key=lambda x: (x["date"], abs(x["net_amt_yi"])), reverse=True)

    return {
        "days": n,
        "entity": ent,
        "dates": dates,
        "matched": len(rows),
        "stats": stats,
        "resonance": resonance,
        "big_buys": big_buys,
        "repeat": repeat,
        "first_buys": first_buys,
        "timeline": timeline[:300],
        "note": _NOTE,
    }


def backfill(days: int = 5, *, force: bool = True) -> dict[str, Any]:
    """按交易日回补最近 N 日的龙虎榜命中并落盘。"""
    n = max(1, min(int(days or 1), 30))
    try:
        raw_dates = fetch_lhb_dates()
    except Exception:  # noqa: BLE001
        raw_dates = []
    dates = sorted({d for d in (_norm_date(x) for x in raw_dates) if d})[-n:]
    scanned: list[str] = []
    matched = 0
    if not dates:
        data = scan_date("", force=force)
        return {
            "scanned": [data["date"]],
            "matched": data["matched"],
            "summary": data["summary"],
            "note": _NOTE,
        }
    for d in dates:
        try:
            data = scan_date(d, force=force)
            scanned.append(data["date"] or d)
            matched += data["matched"]
        except Exception:  # noqa: BLE001
            continue
    rows = store.load_recent_events(n)
    return {
        "scanned": scanned,
        "matched": matched,
        "summary": aggregate_entities(rows, list(ENTITY_CODES)),
        "note": _NOTE,
    }
