"""乐咕乐股申万行业分类。

一级仍嵌在总览页 ``#level1Items``。二、三级容器是空的，行数据在
``/stockdata/sw-industry-overview/items?level=2|3``。
akshare 仍只在总览 HTML 里找这三个节点，二、三级会解析成空表。
"""

from __future__ import annotations

import re
import time
from urllib.parse import urljoin

import pandas as pd
import requests
from bs4 import BeautifulSoup
from pandas import DataFrame

OVERVIEW_URL = "https://legulegu.com/stockdata/sw-industry-overview"
_ORIGIN = "https://legulegu.com"

_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/122.0.0.0 Safari/537.36"
    ),
    "Referer": OVERVIEW_URL,
}

_VALUE_COLS = ("静态市盈率", "TTM(滚动)市盈率", "市净率", "静态股息率")
_L1_COLS = ("行业代码", "行业名称", "成份个数", *_VALUE_COLS)
_CHILD_COLS = ("行业代码", "行业名称", "上级行业", "成份个数", *_VALUE_COLS)
_NAME_RE = re.compile(r"^(?P<name>.*?)\((?P<num>\d+)\)\s*$")


def fetch_sw_frames() -> tuple[DataFrame, DataFrame, DataFrame]:
    """申万一 / 二 / 三级表，列与旧版 akshare ``sw_index_*_info`` 一致。"""
    overview = _get(OVERVIEW_URL)
    soup = BeautifulSoup(overview, "lxml")
    l1 = _frame_from_container(soup, level=1, with_parent=False)
    l2 = _frame_from_container(soup, level=2, with_parent=True)
    l3 = _frame_from_container(soup, level=3, with_parent=True)
    return l1, l2, l3


def _frame_from_container(soup: BeautifulSoup, *, level: int, with_parent: bool) -> DataFrame:
    node = soup.find("div", id=f"level{level}Items")
    items = _item_nodes(node) if node is not None else []
    if items:
        return _frame(items, with_parent=with_parent)
    url = ""
    if node is not None:
        url = str(node.get("data-items-url") or "").strip()
    if not url and level in (2, 3):
        url = f"/stockdata/sw-industry-overview/items?level={level}"
    if not url:
        raise RuntimeError(f"乐咕乐股申万{level}级行业节点为空，且没有 items 地址")
    html = _get(urljoin(_ORIGIN, url))
    frame = _frame(_item_nodes(BeautifulSoup(html, "lxml")), with_parent=with_parent)
    if frame.empty:
        raise RuntimeError(f"乐咕乐股申万{level}级行业列表为空")
    return frame


def _item_nodes(root) -> list:
    if root is None:
        return []
    return root.select("div.lg-industries-item")


def _frame(items: list, *, with_parent: bool) -> DataFrame:
    rows = [_parse_item(node, with_parent=with_parent) for node in items]
    rows = [row for row in rows if row["行业代码"]]
    columns = _CHILD_COLS if with_parent else _L1_COLS
    frame = pd.DataFrame(rows, columns=list(columns))
    if frame.empty:
        return frame
    frame["成份个数"] = pd.to_numeric(frame["成份个数"], errors="coerce")
    for col in _VALUE_COLS:
        frame[col] = pd.to_numeric(frame[col], errors="coerce")
    return frame


def _parse_item(node, *, with_parent: bool) -> dict[str, str]:
    code_node = node.select_one(".lg-industries-item-chinese-title")
    number = node.select_one(".lg-industries-item-number")
    parent = ""
    if number is not None:
        parent_node = number.find("span", class_="parent-industry-name")
        if parent_node is not None:
            parent = parent_node.get_text(strip=True).strip("[]")
            parent_node.extract()
    name, count = _split_name(number.get_text(" ", strip=True) if number is not None else "")
    values = [span.get_text(strip=True) for span in node.select("span.value")]
    values = (values + ["", "", "", ""])[:4]
    row = {
        "行业代码": code_node.get_text(strip=True) if code_node is not None else "",
        "行业名称": name,
        "成份个数": count,
        "静态市盈率": values[0],
        "TTM(滚动)市盈率": values[1],
        "市净率": values[2],
        "静态股息率": values[3],
    }
    if with_parent:
        row["上级行业"] = parent
    return row


def _split_name(text: str) -> tuple[str, str]:
    match = _NAME_RE.match(text.strip())
    if match is None:
        return text.strip(), ""
    return match.group("name").strip(), match.group("num")


def _retry_wait(resp: requests.Response, attempt: int) -> float:
    raw = str(resp.headers.get("Retry-After") or "").strip()
    if raw:
        try:
            return min(60.0, max(1.0, float(raw)))
        except ValueError:
            pass
    if resp.status_code == 429:
        return min(30.0, 8.0 * attempt)
    return 1.5 * attempt


def _get(url: str) -> str:
    last_exc: Exception | None = None
    for attempt in range(1, 4):
        try:
            resp = requests.get(url, headers=_HEADERS, timeout=40)
            if resp.status_code in {429, 500, 502, 503, 504} and attempt < 3:
                time.sleep(_retry_wait(resp, attempt))
                continue
            resp.raise_for_status()
            return resp.text
        except requests.RequestException as exc:
            last_exc = exc
            if attempt >= 3:
                raise
            time.sleep(1.5 * attempt)
    raise last_exc or RuntimeError(f"乐咕乐股请求失败: {url}")
