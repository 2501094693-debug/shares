"""speculation 按日缓存：路径与版本校验（无网络）。"""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from analysis.speculation import daycache


class DaycacheTests(unittest.TestCase):
    def test_normalize_date_raw(self) -> None:
        self.assertEqual(daycache.normalize_date_raw("2026-12-01"), "20261201")
        self.assertEqual(daycache.normalize_date_raw("20261201"), "20261201")
        with self.assertRaises(ValueError):
            daycache.normalize_date_raw("bad")

    def test_load_save_roundtrip(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with patch.object(daycache, "_dir", return_value=root):
                payload = {"date_raw": "20261128", "limit_up_count": 3}
                daycache.save_day("20261128", payload)
                hit = daycache.load_day("20261128")
                self.assertEqual(hit, payload)
                raw = json.loads((root / "20261128.json").read_text(encoding="utf-8"))
                self.assertEqual(raw["version"], daycache.CACHE_VERSION)

    def test_version_mismatch_ignored(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / "20261127.json"
            path.write_text(
                json.dumps({"version": 0, "data": {"date_raw": "20261127"}}),
                encoding="utf-8",
            )
            with patch.object(daycache, "_dir", return_value=root):
                self.assertIsNone(daycache.load_day("20261127"))


if __name__ == "__main__":
    unittest.main()
