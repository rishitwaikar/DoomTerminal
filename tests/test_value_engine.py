import unittest

from scanner.value import (
    altman_z, cash_flow_analysis, earnings_power_value, earnings_yield,
    graham_formula, graham_number, margin_of_safety, multi_year_growth,
    net_current_asset_value, owner_earnings, peg, piotroski_f_score,
    latest, reverse_dcf, series, return_on_capital, roic, screen, two_stage_dcf,
)


class ValueEngineTests(unittest.TestCase):
    def test_series_and_latest_accept_any_shape(self):
        nan = float("nan")
        for raw, seq, last in ((5.5, [5.5], 5.5), (None, [], None), (nan, [], None), ([], [], None),
                               ([1, None, 3], [1, None, 3], 3), ([2, nan], [2, nan], 2), ("x", [], None)):
            with self.subTest(raw=raw):
                self.assertEqual(len(series(raw)), len(seq))
                self.assertEqual(latest(raw), last)

    def test_value_path_with_scalar_fields(self):
        for raw in (5.5, None, float("nan"), [], [1, 2, 3]):
            with self.subTest(raw=raw):
                s = series(raw)
                earnings_power_value(s, .2, .09, 0, 0, 10)
                multi_year_growth(s)
                screen([{"ticker": "A", "fundamentals": {"pe": latest(raw)}}], "S1")

    def test_cash_flow_analysis(self):
        result = cash_flow_analysis({"ocf": 120, "capex": 20, "revenue": 500,
                                     "ni": 80, "mcap": 1000, "ev": 1100})
        self.assertEqual(result["fcf"], 100)
        self.assertEqual(result["fcf_margin"], 20)
        self.assertEqual(result["fcf_conversion"], 125)
        self.assertEqual(result["fcf_yield"], 10)

    def test_cash_flow_missing(self):
        self.assertIsNone(cash_flow_analysis({"ocf": 10})["fcf"])

    def test_multi_year_growth(self):
        self.assertAlmostEqual(multi_year_growth([100, 121]), .21)

    def test_growth_missing(self):
        self.assertIsNone(multi_year_growth([100, 0]))

    def test_owner_earnings(self):
        self.assertEqual(owner_earnings({"ni": 100, "da": 20, "capex": 30, "delta_wc": 5}),
                         {"owner_earnings": 85, "da_capex_bound": 95})

    def test_owner_earnings_missing(self):
        self.assertIsNone(owner_earnings({"ni": 100, "da": 20}))

    def test_dcf_and_reverse_dcf(self):
        # With flat cash flow, both growth stages are flat: PV of 10 years plus terminal value.
        expected = (sum(100 / 1.1**i for i in range(1, 11)) + 100 / .1 / 1.1**10) / 10
        self.assertAlmostEqual(two_stage_dcf(100, 10, growth=0, terminal_growth=0, discount_rate=.1), expected)
        price = two_stage_dcf(100, 10, growth=.05, terminal_growth=.02, discount_rate=.09)
        self.assertAlmostEqual(reverse_dcf(price, 100, 10, terminal_growth=.02, discount_rate=.09), .05, places=7)

    def test_dcf_missing(self):
        self.assertIsNone(two_stage_dcf(None, 10))
        self.assertIsNone(reverse_dcf(10, None, 1))

    def test_graham_methods(self):
        self.assertAlmostEqual(graham_number(2, 8), 18.973665961)
        self.assertAlmostEqual(graham_formula(2, 10, 4), 62.7)

    def test_graham_missing(self):
        self.assertIsNone(graham_number(0, 8))
        self.assertIsNone(graham_formula(2, 10, 0))

    def test_ncav(self):
        self.assertEqual(net_current_asset_value(500, 300, 10), 20)

    def test_ncav_missing(self):
        self.assertIsNone(net_current_asset_value(500, 300, 0))

    def test_earnings_power_value(self):
        self.assertAlmostEqual(earnings_power_value([80, 100, 120], .25, .1, 50, 20, 10), 78)

    def test_epv_missing(self):
        self.assertIsNone(earnings_power_value([], .25, .1, 50, 20, 10))

    def test_mos(self):
        self.assertAlmostEqual(margin_of_safety([100, 120, 110], 55), .5)

    def test_mos_missing(self):
        self.assertIsNone(margin_of_safety([], 55))

    def test_yield_and_return_on_capital(self):
        self.assertEqual(earnings_yield(20, 100), .2)
        self.assertAlmostEqual(return_on_capital(20, 100, 10, 40, 5, 30), 20/85)

    def test_yield_missing(self):
        self.assertIsNone(earnings_yield(20, 0))
        self.assertIsNone(return_on_capital(20, 100, 10, 40, 5, -100))

    def test_peg(self):
        self.assertEqual(peg(15, 20), .75)

    def test_peg_missing(self):
        self.assertIsNone(peg(15, 0))

    def test_piotroski(self):
        prior = dict(ni=5, total_assets=100, ocf=6, long_debt=20, current_assets=40,
                     current_liabilities=20, shares_out=10, gross_profit=30, revenue=100)
        current = dict(ni=10, total_assets=100, ocf=12, long_debt=10, current_assets=60,
                       current_liabilities=20, shares_out=10, gross_profit=40, revenue=110)
        self.assertEqual(piotroski_f_score(current, prior), 9)

    def test_piotroski_missing(self):
        self.assertIsNone(piotroski_f_score({}, {}))

    def test_altman(self):
        d = dict(current_assets=200, current_liabilities=100, total_assets=500,
                 retained_earnings=100, ebit=50, total_liabilities=250,
                 revenue=600, mcap=500, equity=250)
        expected = 1.2*.2 + 1.4*.2 + 3.3*.1 + .6*2 + 1.2
        self.assertAlmostEqual(altman_z(d), expected)
        self.assertAlmostEqual(altman_z(d, False), 6.56*.2 + 3.26*.2 + 6.72*.1 + 1.05*1)

    def test_altman_missing(self):
        self.assertIsNone(altman_z({}))

    def test_roic(self):
        self.assertAlmostEqual(roic(100, 20, 100, 100, 200, 50), .32)

    def test_roic_missing(self):
        self.assertIsNone(roic(100, 20, 0, 100, 200, 50))

    def test_screen(self):
        good = {"pe": 10, "pb": 1, "current_ratio": 2, "total_debt": 20,
                "net_current_assets": 25, "positive_eps_years": 5, "div_yield": 1,
                "altman_z": 2}
        self.assertEqual(screen([good, {"pe": 10}], "S1"), [good])

    def test_screen_missing_and_safety(self):
        good = {"pe": 10, "pb": 1, "current_ratio": 2, "total_debt": 20,
                "net_current_assets": 25, "positive_eps_years": 5, "div_yield": 1,
                "altman_z": 1}
        self.assertEqual(screen([good], "S1"), [])
        self.assertEqual(screen([good], "unknown"), [])


if __name__ == "__main__":
    unittest.main()
