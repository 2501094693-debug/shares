"""日线基础类（正常口径）指标。

- ``average_line`` 均线三维（斜率/加速度 + dir/spread + 价均差 diff；默认 5/10/20/60）
- ``local_extrema`` 日线局部极值点（峰 / 谷）检测；支持 ``recent_low`` 回溯与多层极值分析
"""
