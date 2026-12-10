import unittest
from scanner import agent_pipeline as ap


class Live:
    """Stub of the live.propose / live.decide pair: records every approval."""
    def __init__(self):
        self.decisions = []

    def propose(self):
        return {"id": "b1", "status": "waiting"}

    def decide(self, bid, approve):
        self.decisions.append((bid, approve))
        return {"id": bid, "status": "filled" if approve else "rejected"}


def fns(lv, **over):
    f = {"gather": lambda m: {"screens": [{"t": "AAA", "r_m3": 90, "r_m6": 80}, {"t": "BBB", "r_m3": 10}], "value": []},
         "strategy": lambda run, out: {"kind": "xsmom", "markets": run.markets, "params": {}},
         "backtest": lambda run, out: {"qualifies": True, "metrics": {}},
         "analyse": lambda: {"rows": []}, "propose": lv.propose, "decide": lv.decide}
    f.update(over)
    return f


class Pipeline(unittest.TestCase):
    def test_all_stages_in_order_and_no_order_before_confirm(self):
        lv, order = Live(), []
        f = fns(lv, gather=lambda m: order.append("gather") or {"screens": [{"t": "AAA", "r_m3": 5}]},
                strategy=lambda r, o: order.append("strategy") or {"kind": "xsmom", "markets": r.markets, "params": {}})
        r = ap.Run(market="all", fns=f).execute()
        self.assertEqual(order, ["gather", "strategy"])
        self.assertEqual([s["status"] for s in r.stages.values()], ["ok"] * 6)
        self.assertEqual(list(r.stages), list(ap.STAGES))
        self.assertEqual(r.status, "awaiting_confirmation")
        self.assertEqual(r.stages["find"]["output"]["candidates"], ["AAA"])
        self.assertEqual(lv.decisions, [])
        r.confirm()
        self.assertEqual(lv.decisions, [("b1", True)])
        self.assertEqual(r.status, "done")
        with self.assertRaises(ValueError):
            r.confirm()

    def test_failed_stage_stops_run(self):
        lv = Live()
        def boom(run, out):
            raise RuntimeError("no prices")
        r = ap.Run(market="all", fns=fns(lv, backtest=boom)).execute()
        self.assertEqual(r.status, "failed")
        self.assertIn("no prices", r.stages["backtest"]["error"])
        self.assertEqual([r.stages[s]["status"] for s in ("portfolio", "live")], ["pending", "pending"])
        self.assertEqual(lv.decisions, [])
        with self.assertRaises(ValueError):
            r.confirm()

    def test_cancel_rejects_and_blocks_confirm(self):
        lv = Live()
        r = ap.Run(market="all", fns=fns(lv)).execute().cancel()
        self.assertEqual(lv.decisions, [("b1", False)])
        self.assertEqual(r.status, "cancelled")
        with self.assertRaises(ValueError):
            r.confirm()
        self.assertNotIn(("b1", True), lv.decisions)

    def test_refused_confirm_keeps_proposal(self):
        def refuse(bid, approve):
            raise ValueError("Trading is halted.")
        r = ap.Run(market="all", fns=fns(Live(), decide=refuse)).execute()
        with self.assertRaises(ValueError):
            r.confirm()
        self.assertEqual(r.status, "awaiting_confirmation")

    def test_unknown_market(self):
        with self.assertRaises(ValueError):
            ap.Run(market="nope", fns={})


if __name__ == "__main__":
    unittest.main()
