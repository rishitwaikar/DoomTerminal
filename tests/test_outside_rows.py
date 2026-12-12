"""Symbols a question names that the scan does not hold: which words count as tickers, and that nothing is fetched for the rest."""
import unittest
from unittest import mock

import pandas as pd


class OutsideRows(unittest.TestCase):
    def test_which_words_are_fetched(self):
        import app
        bars = pd.DataFrame({"Close": [float(i) for i in range(1, 301)]}, index=pd.date_range("2025-01-01", periods=300))
        asked = []
        with mock.patch.object(app.ENGINE, "rows", return_value=[{"t": "NVDA"}]), mock.patch.object(app.ENGINE, "history", side_effect=lambda t: asked.append(t) or (bars if t != "ZZZZ" else None)):
            got = lambda q: [r["t"] for r, _ in app.outside_rows(q)]
            self.assertEqual(got("plot tqqq and how it looks"), ["TQQQ"])
            self.assertEqual(got("Plot TQQQ and how it looks"), ["TQQQ"])
            self.assertEqual(got("what about $spy, QQQ and IWM"), ["SPY", "QQQ"])          # at most two
            self.assertEqual(got("Is NVDA strong? And ZZZZ?"), [])                         # in the scan already; no bars
            asked.clear()
            for q in ("Why is nvidia falling", "AI and the FED: what does the CPI say for US ETFS", "", None, "<script>", "plot " + "x" * 5000):
                self.assertEqual(got(q), [])
            self.assertEqual(asked, [])                                                    # ordinary words never reach the network
            r, c = app.outside_rows("chart of TQQQ")[0]
            self.assertEqual((r["price"], r["from_high"], len(c)), (300.0, 0.0, 252))


if __name__ == "__main__":
    unittest.main()
