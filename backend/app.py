"""申万三级行业浏览器 — FastAPI 后端。

业务模块：
- ``market``：行情与申万行业（涨跌 / 资金流 / 个股榜 / 基金 / 期货；以及 ``market.industry`` 分类、成分股检索、地图标注）
- ``company``：单只股票的盘口、K 线、资讯、龙虎榜历史上榜
- ``world``：全球主要股指、国债收益率、原油期货
- ``exponent``：A 股指数（东财 / 同花顺；上证 / 深证 / 沪深300 / 中证系列等）
- ``analysis``：研判（涨跌停分析 / 行业分析）
- ``mine``：自选股票分组管理
"""

from __future__ import annotations

import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path

# 保证从仓库根目录启动 / PyCharm 调试时也能解析 market / company / agent / analysis
_BACKEND_DIR = Path(__file__).resolve().parent
_ROOT_DIR = _BACKEND_DIR.parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))
if str(_ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(_ROOT_DIR))

import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from agent.api import router as ai_router
from company.api import router as company_router
from company.statistics.blocktrade.api import router as blocktrade_router
from company.statistics.dividend.api import router as dividend_router
from company.statistics.financing.api import router as financing_router
from company.statistics.fundflow.api import router as fundflow_router
from company.statistics.holdings.api import router as holdings_router
from company.statistics.margintrading.api import router as margintrading_router
from company.news.financialreport.api import router as financialreport_router
from company.analysis.financialreport.api import router as financial_views_router
from company.analysis.competition.api import router as competition_router
from company.analysis.valuation.api import router as valuation_router
from company.analysis.riskassessment.api import router as riskassessment_router
from company.analysis.speculation.api import router as speculation_router
from company.analysis.businessoverview.interfaces.api import router as businessoverview_router
from company.analysis.businessoverview.bizprofile.api import router as bizprofile_router
from company.analysis.line.indicator.compare.api import router as line_compare_router
from company.analysis.line.indicator.normal.local_extrema.api import router as line_local_extrema_router
from company.analysis.line.indicator.volatility.undulate.api import router as line_undulate_router
from company.analysis.line.indicator.volatility.section.api import router as line_section_router
from company.analysis.line.speculation.api import router as line_speculation_router
from company.analysis.line.indicator.trend.MACD.api import router as line_macd_router
from company.analysis.line.indicator.volatility.NATR.api import router as line_natr_router
from company.analysis.line.indicator.volatility.BOLL.api import router as line_boll_router
from company.analysis.line.indicator.momentum.RSI.api import router as line_rsi_router
from company.analysis.line.indicator.trend.ADX.api import router as line_adx_router
from company.analysis.line.indicator.trend.SAR.api import router as line_sar_router
from company.analysis.line.indicator.normal.average_line.api import (
    router as line_average_line_router,
)
from company.analysis.line.indicator.normal.volume.api import (
    router as line_volume_router,
)
from company.analysis.line.indicator.momentum.KDJ.api import router as line_kdj_router
from company.analysis.line.indicator.momentum.CCI.api import router as line_cci_router
from company.analysis.line.indicator.volume.ADL.api import router as line_adl_router
from company.analysis.line.indicator.volume.CMF.api import router as line_cmf_router
from company.analysis.line.backtesting.MACD.api import router as line_gene_router
from company.analysis.line.chip.api import router as line_chip_router
from company.analysis.line.chip.v2_api import router as line_chip_v2_router
from company.analysis.line.evaluate.api import router as line_evaluate_router
from company.analysis.line.conclusion.api import router as line_conclusion_router
from company.analysis.deal.fundflow.api import router as deal_stats_router
from company.analysis.deal.price_levels.api import router as price_levels_router
from company.entrust.api import router as entrust_router
from company.news.periodicreport.api import router as periodicreport_router
from company.news.theme.api import router as theme_router
from market.funds.fund.api import router as fund_router
from market.futures.api import router as futures_router
from market.industry.api import router as industry_router
from market.industry.service import service as industry_service
from market.funds.fund.service import service as fund_service
from market.futures.service import service as futures_service
from money.eastmoney.api import router as list_router
from money.national_team.api import router as national_team_router
from money.foreign_seat.api import router as foreign_seat_router
from money.hot_money.api import router as hot_money_router
from market.api import router as market_router
from world.api import router as world_router
from exponent.api import router as exponent_router
from analysis.api import router as screen_router
from market.funds.otc_fund.api import router as otc_fund_router
from market.funds.otc_fund.service import service as otc_fund_service
from mine.api import router as mine_router
from money.tonghuashun.api import router as money_ths_router

ROOT = _BACKEND_DIR.parent
FRONTEND = ROOT / "frontend"


def _load_dotenv() -> None:
    """轻量加载仓库根目录 .env（不覆盖已有环境变量）。"""
    path = ROOT / ".env"
    if not path.exists():
        return
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        return
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


_load_dotenv()


def _running_under_debugger() -> bool:
    """检测是否在 PyCharm / pydevd 等调试器下运行。

    uvicorn reload 会二次启动进程；若启动命令路径含空格
    （如 D:\\Program Files\\JetBrains\\...），重载时可能拆断路径。
    调试场景下应关闭 reload。
    """
    if "pydevd" in sys.modules:
        return True
    if sys.gettrace() is not None:
        return True
    return False


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        industry_service.get_tree()
        print("行业树加载完成")
    except Exception as exc:  # noqa: BLE001
        print(f"行业树预热失败（首次访问时将重试）: {exc}")

    try:
        industry_service.start_build_stock_index(force=False)
        print("已启动公司索引同步")
    except Exception as exc:  # noqa: BLE001
        print(f"公司索引启动失败: {exc}")

    try:


        fund_service.start_build_index(force=False)
        print("已启动场内基金索引同步")
    except Exception as exc:  # noqa: BLE001
        print(f"场内基金索引启动失败: {exc}")

    try:
        import threading

        threading.Thread(
            target=otc_fund_service.warmup_index,
            kwargs={"force": False},
            daemon=True,
            name="otc-fund-index-warmup",
        ).start()
        print("已启动场外基金索引同步")
    except Exception as exc:  # noqa: BLE001
        print(f"场外基金索引启动失败: {exc}")

    try:
        futures_service.start_build_index(force=False)
        print("已启动期货索引同步")
    except Exception as exc:  # noqa: BLE001
        print(f"期货索引启动失败: {exc}")

    try:
        import threading

        from market.shares.service import service as shares_service
        from market.sw.service import service as market_service

        def _warmup_market() -> None:
            try:
                market_service.tree()
                print("行业行情树预热完成")
            except Exception as exc:  # noqa: BLE001
                print(f"行业行情树预热失败: {exc}")
            try:
                shares_service.list()
                print("个股行情预热完成")
            except Exception as exc:  # noqa: BLE001
                print(f"个股行情预热失败: {exc}")
            try:
                from market.steep.service import service as steep_service

                steep_service.recent(days=15)
                print("涨跌停预热完成")
            except Exception as exc:  # noqa: BLE001
                print(f"涨跌停预热失败: {exc}")

        threading.Thread(
            target=_warmup_market,
            daemon=True,
            name="market-tree-warmup",
        ).start()
        print("已启动行业/个股行情预热")
    except Exception as exc:  # noqa: BLE001
        print(f"行业行情预热启动失败: {exc}")

    try:
        from market.sw.history import start_snapshot_loop

        start_snapshot_loop()
        print("已启动行业行情每日快照")
    except Exception as exc:  # noqa: BLE001
        print(f"行业行情快照启动失败: {exc}")

    yield


app = FastAPI(
    title="申万三级行业浏览器",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(industry_router)
app.include_router(company_router)
app.include_router(fundflow_router)
app.include_router(holdings_router)
app.include_router(margintrading_router)
app.include_router(blocktrade_router)
app.include_router(dividend_router)
app.include_router(financing_router)
app.include_router(financialreport_router)
app.include_router(financial_views_router)
app.include_router(competition_router)
app.include_router(valuation_router)
app.include_router(riskassessment_router)
app.include_router(speculation_router)
app.include_router(businessoverview_router)
app.include_router(bizprofile_router)
app.include_router(line_compare_router)
app.include_router(line_local_extrema_router)
app.include_router(line_undulate_router)
app.include_router(line_section_router)
app.include_router(line_speculation_router)
app.include_router(line_macd_router)
app.include_router(line_natr_router)
app.include_router(line_boll_router)
app.include_router(line_rsi_router)
app.include_router(line_adx_router)
app.include_router(line_sar_router)
app.include_router(line_average_line_router)
app.include_router(line_volume_router)
app.include_router(line_kdj_router)
app.include_router(line_cci_router)
app.include_router(line_adl_router)
app.include_router(line_cmf_router)
app.include_router(line_gene_router)
app.include_router(line_chip_router)
app.include_router(line_chip_v2_router)
app.include_router(line_evaluate_router)
app.include_router(line_conclusion_router)
app.include_router(deal_stats_router)
app.include_router(price_levels_router)
app.include_router(entrust_router)
app.include_router(periodicreport_router)
app.include_router(theme_router)
app.include_router(market_router)
app.include_router(world_router)
app.include_router(exponent_router)
app.include_router(list_router)
app.include_router(fund_router)
app.include_router(otc_fund_router)
app.include_router(futures_router)
app.include_router(ai_router)
app.include_router(screen_router)
app.include_router(mine_router)
app.include_router(money_ths_router)
app.include_router(national_team_router)
app.include_router(foreign_seat_router)
app.include_router(hot_money_router)
try:
    from mine.synchro.api import router as mine_synchro_router

    app.include_router(mine_synchro_router)
except ImportError:
    pass


@app.get("/api/health")
def health():
    return {"ok": True, "service": "sw-industry"}


@app.get("/")
def index(request: Request):
    qs = request.query_params
    if any(qs.get(key) for key in ("industry", "cname", "ccode")):
        target = "/industry"
        raw = request.url.query
        if raw:
            target = f"{target}?{raw}"
        return RedirectResponse(url=target, status_code=302)
    return FileResponse(
        FRONTEND / "world" / "index.html",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/industry")
@app.get("/industry.html")
def industry_page():
    return FileResponse(
        FRONTEND / "industry" / "index.html",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/cn")
def china_market_entry():
    return RedirectResponse(url="/market", status_code=302)


@app.get("/market")
@app.get("/market.html")
def market_page():
    return FileResponse(
        FRONTEND / "market" / "index.html",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/js/market.js")
def js_market():
    return FileResponse(
        FRONTEND / "market" / "app.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/shares")
@app.get("/shares.html")
def shares_page():
    return FileResponse(
        FRONTEND / "shares" / "index.html",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/js/shares.js")
def js_shares():
    return FileResponse(
        FRONTEND / "shares" / "app.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/steep")
@app.get("/steep.html")
def steep_page():
    return FileResponse(
        FRONTEND / "steep" / "index.html",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/js/steep.js")
def js_steep():
    return FileResponse(
        FRONTEND / "steep" / "app.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/mine")
@app.get("/mine.html")
def mine_page():
    return FileResponse(
        FRONTEND / "mine" / "index.html",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/js/mine.js")
def js_mine():
    return FileResponse(
        FRONTEND / "mine" / "app.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/world")
@app.get("/world.html")
def world_page():
    return RedirectResponse(url="/", status_code=302)


@app.get("/js/world.js")
def js_world():
    return FileResponse(
        FRONTEND / "world" / "app.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/screen")
@app.get("/screen.html")
def screen_page():
    return RedirectResponse(url="/analysis", status_code=302)


@app.get("/analysis")
@app.get("/analysis.html")
def analysis_page():
    return FileResponse(
        FRONTEND / "analysis" / "index.html",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/js/analysis.js")
def js_analysis():
    return FileResponse(
        FRONTEND / "analysis" / "app.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/capital-flow")
@app.get("/capital-flow.html")
def capital_flow_page():
    return FileResponse(
        FRONTEND / "capital-flow" / "index.html",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/js/capital-flow.js")
def js_capital_flow():
    return FileResponse(
        FRONTEND / "capital-flow" / "app.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/fund")
@app.get("/fund.html")
def fund_page():
    return FileResponse(
        FRONTEND / "fund" / "index.html",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/js/fund.js")
def js_fund():
    return FileResponse(
        FRONTEND / "fund" / "app.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/futures")
@app.get("/futures.html")
def futures_page():
    return FileResponse(
        FRONTEND / "futures" / "index.html",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/js/futures.js")
def js_futures():
    return FileResponse(
        FRONTEND / "futures" / "app.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/otc-fund")
@app.get("/otc-fund.html")
def otc_fund_page():
    return RedirectResponse("/fund?cat=gp", status_code=301)


@app.get("/js/otc-fund.js")
def js_otc_fund():
    return RedirectResponse("/js/fund.js", status_code=301)


@app.get("/company")
@app.get("/company.html")
def company_page():
    return FileResponse(
        FRONTEND / "company" / "company.html",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/js/app.js")
def js_app():
    """兼容旧路径；行业页已改用 /js/industry/app.js（ES module）。"""
    return FileResponse(
        FRONTEND / "industry" / "app.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/js/company.js")
def js_company():
    return FileResponse(
        FRONTEND / "company" / "company.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/js/company/ths-auth.js")
def js_ths_auth():
    return FileResponse(
        FRONTEND / "company" / "ths-auth.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-store, max-age=0"},
    )


@app.get("/ai")
@app.get("/ai.html")
@app.get("/earnings")
@app.get("/earnings.html")
@app.get("/competition")
@app.get("/competition.html")
@app.get("/gmap")
@app.get("/gmap.html")
def removed_pages():
    return RedirectResponse(url="/", status_code=302)


# Static assets after API / page routes.
app.mount("/css", StaticFiles(directory=str(FRONTEND / "shared" / "css")), name="css")
app.mount("/geo", StaticFiles(directory=str(FRONTEND / "shared" / "geo")), name="geo")
app.mount(
    "/js/shared",
    StaticFiles(directory=str(FRONTEND / "shared" / "js")),
    name="js_shared",
)
# 行业页 ES modules：/js/industry/app.js → ./map/*.js
app.mount(
    "/js/industry",
    StaticFiles(directory=str(FRONTEND / "industry")),
    name="js_industry",
)


_INSTANCE_LOCK_HANDLE = None


def _acquire_single_instance() -> None:
    """单实例锁：在 ``_stop_old_servers`` 清场后抢锁，挡住几乎同时启动的第二个实例。

    用系统级文件锁（进程退出自动释放，不怕残留）；reload 模式下由父进程持有，
    子进程只 import 模块不走这里，不受影响。
    """
    global _INSTANCE_LOCK_HANDLE
    lock_path = _BACKEND_DIR / ".server.lock"
    try:
        fh = open(lock_path, "a+b")
    except OSError as exc:
        print(f"无法创建实例锁文件 {lock_path}: {exc}")
        raise SystemExit(1)
    try:
        try:
            import msvcrt  # Windows

            msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
        except ImportError:
            import fcntl  # POSIX

            fcntl.flock(fh, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        fh.close()
        print("Another server instance is already running. This launch is cancelled.")
        print("已有服务正在运行，本次启动已取消；如确认无服务在跑，请先结束残留 python.exe 进程。")
        raise SystemExit(1)
    _INSTANCE_LOCK_HANDLE = fh  # 保持句柄打开，锁随进程持有


def _stop_old_servers(port: int) -> None:
    """启动前先停掉所有旧实例，再绑定端口。

    覆盖三类残留：
    1. 仍在跑的 ``backend/app.py`` / ``uvicorn`` 进程；
    2. netstat 显示占用端口的 LISTENING PID；
    3. Windows 上父进程已死后，``multiprocessing`` 子进程仍继承监听 socket
       （netstat 仍显示已死父 PID，真正占端口的是 ``spawn_main(parent_pid=...)`` 子进程）。
    """
    import re
    import socket
    import subprocess
    import time

    me = os.getpid()

    def _port_busy() -> bool:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            s.bind(("127.0.0.1", port))
            return False
        except OSError:
            return True
        finally:
            s.close()

    def _terminate(pid: int) -> None:
        if pid in (0, 4, me):
            return
        print(f"Killing stale server PID {pid} ...")
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(pid)],
                capture_output=True,
                timeout=30,
            )
        else:
            import signal
            try:
                os.kill(pid, signal.SIGKILL)
            except OSError:
                pass

    def _listener_pids() -> set[int]:
        pids: set[int] = set()
        if os.name == "nt":
            try:
                out = subprocess.run(
                    ["netstat", "-ano", "-p", "TCP"],
                    capture_output=True, text=True, timeout=15,
                    encoding="utf-8", errors="replace",
                ).stdout or ""
            except Exception as exc:  # noqa: BLE001
                print(f"netstat failed: {exc}")
                return pids
            for line in out.splitlines():
                if "LISTENING" not in line or f":{port}" not in line:
                    continue
                parts = line.split()
                if len(parts) >= 5 and parts[-1].isdigit():
                    pid = int(parts[-1])
                    if pid != me:
                        pids.add(pid)
        else:
            import shutil
            if shutil.which("lsof"):
                try:
                    out = subprocess.run(
                        ["lsof", "-ti", f"tcp:{port}"],
                        capture_output=True, text=True, timeout=15,
                    ).stdout or ""
                    for token in out.split():
                        if token.isdigit() and int(token) != me:
                            pids.add(int(token))
                except Exception:  # noqa: BLE001
                    pass
        return pids

    def _python_procs() -> list[tuple[int, str]]:
        rows: list[tuple[int, str]] = []
        if os.name != "nt":
            return rows
        # 新版 Windows 已移除 wmic，优先用 PowerShell 的 CIM 查询拿命令行
        ps_cmd = (
            "Get-CimInstance Win32_Process -Filter \"name='python.exe'\" | "
            "ForEach-Object { \"$($_.ProcessId)`t$($_.CommandLine)\" }"
        )
        try:
            out = subprocess.run(
                ["powershell", "-NoProfile", "-NonInteractive", "-Command", ps_cmd],
                capture_output=True, text=True, timeout=60,
                encoding="utf-8", errors="replace",
            ).stdout or ""
        except Exception:  # noqa: BLE001
            out = ""
        for raw in out.splitlines():
            line = raw.strip("\r\n")
            pid_str, _, cmd = line.partition("\t")
            pid_str = pid_str.strip()
            if pid_str.isdigit():
                rows.append((int(pid_str), cmd.strip()))
        if rows:
            return rows
        # 兜底：老系统仍保留 wmic
        try:
            out = subprocess.run(
                [
                    "wmic", "process", "where", "name='python.exe'",
                    "get", "ProcessId,CommandLine", "/FORMAT:LIST",
                ],
                capture_output=True, text=True, timeout=60,
                encoding="utf-8", errors="replace",
            ).stdout or ""
        except Exception:  # noqa: BLE001
            return rows
        cmd = ""
        for raw in out.splitlines():
            line = raw.strip()
            if line.startswith("CommandLine="):
                cmd = line[len("CommandLine="):]
            elif line.startswith("ProcessId=") and line[len("ProcessId="):].isdigit():
                rows.append((int(line[len("ProcessId="):]), cmd))
                cmd = ""
        return rows

    def _is_server_cmd(cmd: str) -> bool:
        low = cmd.lower().replace("/", "\\")
        if "backend\\app.py" in low or low.rstrip().endswith("\\app.py") or low.rstrip().endswith(" app.py"):
            return True
        if "uvicorn" in low and ("app:app" in low or "app.py" in low):
            return True
        return False

    def _orphan_of(cmd: str, parents: set[int]) -> bool:
        if "spawn_main" not in cmd and "multiprocessing" not in cmd:
            return False
        for pid in parents:
            if f"parent_pid={pid}" in cmd:
                return True
        # 宽松兜底：命令行里写了 parent_pid=监听者
        m = re.search(r"parent_pid=(\d+)", cmd)
        return bool(m and int(m.group(1)) in parents)

    parents: set[int] = set()
    for pid, cmd in _python_procs():
        if pid != me and _is_server_cmd(cmd):
            print(f"Found old server {pid}: {cmd[:160]}")
            parents.add(pid)
            _terminate(pid)

    parents |= _listener_pids()
    for pid in sorted(_listener_pids()):
        _terminate(pid)

    if parents:
        for pid, cmd in _python_procs():
            if pid != me and _orphan_of(cmd, parents):
                print(f"Found orphan child {pid}: {cmd[:160]}")
                _terminate(pid)

    if not _port_busy():
        print(f"Port {port} is free now.")
        return

    for _round in range(10):
        for pid in sorted(_listener_pids()):
            _terminate(pid)
            for cpid, cmd in _python_procs():
                if cpid != me and _orphan_of(cmd, {pid}):
                    _terminate(cpid)
        for _ in range(10):
            if not _port_busy():
                print(f"Port {port} is free now.")
                return
            time.sleep(0.2)

    print(f"WARNING: port {port} still busy after killing old processes.")


if __name__ == "__main__":
    _stop_old_servers(5000)
    _acquire_single_instance()
    # 调试器下关闭 reload，避免 Program Files 路径空格导致二次启动失败
    use_reload = not _running_under_debugger()
    reload_dirs = [str(_BACKEND_DIR), str(_ROOT_DIR / "agent")] if use_reload else None
    uvicorn.run(
        "app:app",
        host="127.0.0.1",
        port=5000,
        reload=use_reload,
        reload_dirs=reload_dirs,
    )
