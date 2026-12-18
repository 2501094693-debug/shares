"""同花顺登录态 Cookie 持久化（文件 + 环境变量）。

社区情绪「逐日评论」接口需要登录 cookie（``sess_tk``）。这里把它存到磁盘，
登录一次长期复用，过期后重新写入即可。

优先级：环境变量 ``THS_COOKIE`` > 文件；文件路径可由 ``THS_COOKIE_FILE`` 指定，
默认放在后端根目录 ``ths_cookie.txt``。文件内容就是浏览器里复制的那一整段 Cookie。
"""

from __future__ import annotations

import os
from pathlib import Path

_BACKEND_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_COOKIE_FILE = _BACKEND_ROOT / "ths_cookie.txt"


def cookie_file() -> Path:
    raw = os.environ.get("THS_COOKIE_FILE", "").strip()
    return Path(raw) if raw else DEFAULT_COOKIE_FILE


def load_cookie() -> str:
    """读登录 Cookie：环境变量优先，其次文件；都没有返回空串。"""
    env = (os.environ.get("THS_COOKIE") or "").strip()
    if env:
        return env
    path = cookie_file()
    try:
        if path.is_file():
            return path.read_text(encoding="utf-8").strip()
    except OSError:
        pass
    return ""


def save_cookie(text: str) -> Path:
    """把整段 Cookie 写入文件（覆盖），返回文件路径。"""
    path = cookie_file()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text((text or "").strip() + "\n", encoding="utf-8")
    return path


def has_cookie() -> bool:
    return bool(load_cookie())


def refresh_from_browser() -> str:
    """尝试从本机浏览器读取 10jqka 登录 Cookie（需 ``browser_cookie3``）。

    成功返回整段 Cookie（含 ``sess_tk``），失败/未装库返回空串。用于登录态
    过期后「自愈」：只要浏览器仍登录，就能拿回新的 ``sess_tk``。
    """
    try:
        import browser_cookie3  # type: ignore
    except Exception:  # noqa: BLE001
        return ""
    loaders = []
    for name in ("chrome", "edge", "chromium", "brave", "opera", "firefox"):
        fn = getattr(browser_cookie3, name, None)
        if callable(fn):
            loaders.append(fn)
    for fn in loaders:
        try:
            jar = fn(domain_name="10jqka.com.cn")
        except Exception:  # noqa: BLE001
            continue
        pairs = []
        has_tk = False
        for c in jar:
            name = getattr(c, "name", "")
            value = getattr(c, "value", "")
            if not name:
                continue
            if name == "sess_tk" and value:
                has_tk = True
            pairs.append(f"{name}={value}")
        if has_tk:
            return "; ".join(pairs)
    return ""


def clear_cookie() -> None:
    try:
        cookie_file().unlink()
    except OSError:
        pass


__all__ = [
    "DEFAULT_COOKIE_FILE",
    "clear_cookie",
    "cookie_file",
    "has_cookie",
    "load_cookie",
    "refresh_from_browser",
    "save_cookie",
]
