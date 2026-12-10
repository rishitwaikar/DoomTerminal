import unittest
from unittest import mock

import pandas as pd

from scanner import agent_pipeline as ap, live

MON = pd.Timestamp("2026-12-07 09:00")


def sheet_at(asof, now, limit=3, markets=("us",)):
    close = pd.DataFrame({"AAA": [10.0, 10.0]}, index=pd.to_datetime(["2026-01-01", asof]))
    pn = {"close": close, "demo": []}
    c = dict(live.DEFAULTS, markets=list(markets), stale_days=limit)
    with mock.patch.object(live.bots, "_run", return_value=(None, pn, None, pd.DataFrame({"AAA": [0.0, 0.0]}, index=close.index), None, None, None)):
        return live.sheet(c, {"paper": None}, now=now)


class Age(unittest.TestCase):
    def test_equal_to_limit_passes(self):
        sh = sheet_at("2026-12-01", pd.Timestamp("2026-12-04"))      # Tue -> Fri: 3 days
        self.assertEqual(live.age_days("2026-12-01", "2026-12-04"), 3)
        self.assertFalse(sh["stale"])
        self.assertEqual(sh["problems"], [])

    def test_older_than_limit_refused_with_consistent_numbers(self):
        sh = sheet_at("2026-12-01", pd.Timestamp("2026-12-05 12:00"), markets=("crypto",))   # 4 calendar days
        self.assertTrue(sh["stale"] and sh["block"])
        self.assertIn("4 days old (latest bar 2026-12-01)", sh["problems"][0])
        self.assertIn("limit is 3 days", sh["problems"][0])

    def test_friday_bar_on_monday_is_not_stale(self):
        self.assertEqual(live.age_days("2026-12-04", MON), 1)
        self.assertFalse(sheet_at("2026-12-04", MON, limit=1)["stale"])

    def test_weekend_alone_does_not_count_but_real_age_does(self):
        self.assertEqual(live.age_days("2026-12-03", MON), 2)         # Thu -> Mon
        self.assertTrue(sheet_at("2026-11-30", pd.Timestamp("2026-12-07"))["stale"])   # 5 weekdays


class LiveStage(unittest.TestCase):
    def test_stale_prices_give_a_handled_result_naming_the_market(self):
        def propose():
            raise live.StalePrices("The prices are 4 days old", ["crypto"])
        f = {"gather": lambda m: {"screens": []}, "strategy": lambda r, o: {"kind": "xsmom", "markets": r.markets, "params": {}},
             "backtest": lambda r, o: {"qualifies": True}, "analyse": lambda: {}, "propose": propose, "decide": lambda *a: {}}
        r = ap.Run(market="crypto", fns=f).execute()
        st = r.stages["live"]
        self.assertEqual((st["status"], r.status), ("blocked", "needs_update"))
        self.assertIn("crypto", st["error"])
        self.assertEqual(st["output"]["update"], ["crypto"])


if __name__ == "__main__":
    unittest.main()
