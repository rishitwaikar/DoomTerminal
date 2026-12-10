"""AI Agents tab: one run walks gather > find > strategy > backtest > portfolio > live.

Every stage calls an existing function (passed in `fns`, so tests can stub them). Each records status, inputs, output and error;
a failed stage stops the run. The live stage only prepares a batch through live.propose(); orders are placed by confirm(), which
calls live.decide(), so every guard rail of scanner/live.py applies unchanged."""
import threading
import time
import uuid

from scanner import bots, live, markets

STAGES = ("gather", "find", "strategy", "backtest", "portfolio", "live")
RUNS = {}
_LOCK = threading.Lock()


def _find(run, out):
    """Candidates: the value screen rows if the gather found any, else the strongest rows of the scanner's screens."""
    g = out["gather"]
    rows = g.get("value") or sorted(g.get("screens") or [], key=lambda r: -((r.get("r_m3") or 0) + (r.get("r_m6") or 0)))
    return {"source": "value" if g.get("value") else "screens", "candidates": [r.get("ticker") or r.get("t") for r in rows[:run.top]]}


def _strategy(run, out):
    return bots.prepare_strategy(run.kind, run.markets, run.params)


def _backtest(run, out):
    s = out["strategy"]
    return bots.summarize_backtest(bots.backtest(s["kind"], s["markets"], s["params"]))


def _portfolio(run, out):
    """Check the saved portfolio; a backtest that does not qualify is a warning in the suggestion, not an error."""
    bt = out["backtest"]
    return {"analysis": run.fns["analyse"](), "suggestion": "Backtest qualifies: candidates may be added." if bt["qualifies"]
            else "Backtest does not qualify: keep the current portfolio and do not trade this strategy.", "candidates": out["find"]["candidates"]}


def _live(run, out):
    b = run.fns["propose"]()
    return {"batch": b, "awaiting_confirmation": True}


DEFAULTS = {"find": _find, "strategy": _strategy, "backtest": _backtest, "portfolio": _portfolio, "live": _live,
            "propose": live.propose, "decide": live.decide}


class Run:
    def __init__(self, market="all", kind="xsmom", params=None, top=10, fns=None):
        """market: a market id or "all". fns must hold "gather" (market ids -> dict with optional "screens", "value", "market", ...) and
        "analyse" (-> analysis of the saved portfolio, scanner/portfolio.py); stage names, "propose" and "decide" replace the defaults."""
        if market != "all" and market not in markets.MARKETS:
            raise ValueError("Unknown market.")
        self.id, self.at = uuid.uuid4().hex[:12], int(time.time())
        self.market, self.kind, self.params, self.top = market, kind, params or {}, top
        self.markets = [m for m in markets.MARKETS if m != "bot"] if market == "all" else [market]
        self.fns = {**DEFAULTS, **(fns or {})}
        self.status = "pending"                     # pending, running, awaiting_confirmation, done, failed, cancelled
        self.error = None
        self.stages = {s: {"status": "pending", "input": None, "output": None, "error": None} for s in STAGES}

    def _stage(self, name, inp, fn):
        st = self.stages[name]
        st.update(status="running", input=inp)
        try:
            st["output"] = fn()
            st["status"] = "ok"
        except live.StalePrices as e:   # no synchronous price update exists (the engine updates in a thread), so say what to update
            st.update(status="blocked", error=f"Update the prices of {', '.join(e.markets)} first, then run again. {e}", output={"stale": True, "update": e.markets})
            self.status, self.error = "needs_update", f"{name}: {st['error']}"
            return False
        except Exception as e:  # noqa: a stage may fail for any reason; the run records it and stops
            st.update(status="failed", error=f"{type(e).__name__}: {e}")
            self.status, self.error = "failed", f"{name}: {st['error']}"
            return False
        return True

    def execute(self):
        """Run the stages in order, synchronously. Stops at the first failure; stops at the live proposal."""
        self.status = "running"
        out = {}
        steps = (("gather", {"markets": self.markets}, lambda: self.fns["gather"](self.markets)),
                 ("find", {"top": self.top}, lambda: self.fns["find"](self, out)),
                 ("strategy", {"kind": self.kind, "markets": self.markets, "params": self.params}, lambda: self.fns["strategy"](self, out)),
                 ("backtest", None, lambda: self.fns["backtest"](self, out)),
                 ("portfolio", None, lambda: self.fns["portfolio"](self, out)),
                 ("live", None, lambda: self.fns["live"](self, out)))
        for name, inp, fn in steps:
            if not self._stage(name, inp, fn):
                return self
            out[name] = self.stages[name]["output"]
        self.status = "awaiting_confirmation"
        return self

    def _batch_id(self):
        return self.stages["live"]["output"]["batch"]["id"]

    def confirm(self):
        """The only place orders are placed: live.decide(approve) re-checks every guard rail and may raise ValueError."""
        with _LOCK:
            if self.status != "awaiting_confirmation":
                raise ValueError("This run has no live proposal waiting for confirmation.")
            self.status = "done"
            try:
                self.stages["live"]["output"]["decision"] = self.fns["decide"](self._batch_id(), True)
            except Exception as e:
                self.status = "awaiting_confirmation"      # refused: the proposal stays, the person may retry or cancel
                self.stages["live"]["error"] = str(e)
                raise
            self.stages["live"]["error"] = None
        return self

    def cancel(self):
        with _LOCK:
            if self.status == "awaiting_confirmation":
                self.stages["live"]["output"]["decision"] = self.fns["decide"](self._batch_id(), False)
            elif self.status in ("done", "failed", "cancelled"):
                raise ValueError("This run is already finished.")
            self.status = "cancelled"
        return self

    def view(self):
        return {"id": self.id, "at": self.at, "market": self.market, "markets": self.markets, "status": self.status, "error": self.error, "stages": self.stages}


def start(fns, **kw):
    """Create a run and execute it in a background thread. Returns the run (poll view())."""
    r = Run(fns=fns, **kw)
    with _LOCK:
        RUNS[r.id] = r
        for old in sorted(RUNS, key=lambda k: RUNS[k].at)[:-20]:
            del RUNS[old]
    threading.Thread(target=r.execute, daemon=True).start()
    return r


def get(rid):
    r = RUNS.get(rid)
    if r is None:
        raise ValueError("No such run.")
    return r
