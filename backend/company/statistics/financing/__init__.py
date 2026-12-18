"""个股股市融资数据。

- ``_common``  字段解析（东财 F10 ``zfmx``/``pgmx`` 逐笔 + 现金流量表年报累计）
- ``fetcher``  带缓存的统一入口 ``get_financing``

口径：逐笔增发/配股（自上市以来，真实募资额）+ 现金流量表股权/债券/借款融资累计
（约 15 年）+ 历年累计现金分红，用于回答「一家公司从股市融资了多少钱」。
"""

from company.statistics.financing.fetcher import FINANCING_TTL, get_financing

__all__ = [
    "FINANCING_TTL",
    "get_financing",
]
