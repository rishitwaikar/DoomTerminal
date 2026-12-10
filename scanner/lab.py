"""DoomBot's research loop (the Agent tab): an AI agent proposes strategies, this app tests them.

The agent can be anything that can write a file into this folder (Claude Cowork, Claude Code, ...). It never runs code here
and needs no key and no network address: it drops a recipe (a small JSON file: an idea, one of the rules in scanner/bots.py,
markets, and the settings to sweep) into data/bot/lab/inbox/, and reads the verdict from data/bot/lab/outbox/. docs/AGENT.md is
written for the agent and copied into data/bot/lab/, so that folder is all an agent has to be given.
The limit: an agent that can write in that folder could also edit ledger.json. The lock on the newest bars keeps an honest
agent from fooling itself; it is not a defence against one that sets out to cheat.

Each recipe goes through DoomBT (scanner/doombt.py) on the history WITHOUT its newest bars. Those bars (HOLD) are locked: no
result on them is ever written until a recipe that passed is sent for its one final test, and only SLOTS final tests are run
per WINDOW. An agent that reads results and tries again would otherwise fit the test data by trial and error.
"""
import json
import os
import re
import shutil
import tempfile
import threading
import time

import numpy as np

from . import bots, doombt, markets

DIR = os.path.join(bots.DIR, "lab")
INBOX, OUTBOX, RUNS, DONE, LEDGER = (os.path.join(DIR, x) for x in ("inbox", "outbox", "runs", "done", "ledger.json"))
HOLD, SLOTS, WINDOW, P_FINAL = 0.15, 5, 30 * 86400, 0.05          # newest 15% of bars locked; 5 final tests per 30 days; 5% shared between them
STATE = {"running": None}
_LOCK = threading.RLock()
_ID = re.compile(r"[a-z0-9][a-z0-9_-]{0,39}")
_INT_PARAMS = {"window", "slots", "fast", "slow", "lookback", "hold", "form", "max_pairs", "top", "skip", "n"}


def _setting_bounds(key):
    if key == "n": return 4, 120
    if key in _INT_PARAMS: return 2, 600
    if key == "target_vol": return 0, 2
    if key in ("z_in", "z_out"): return 0, 10
    if key == "against": return 0, 1
    if key.startswith("w_"): return 0, 5
    if key == "cost_bps": return 0, 1000
    return 0, 10000


def _read(path, default):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, ValueError, RecursionError):
        return default


def _write(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix="." + os.path.basename(path) + ".", suffix=".tmp", dir=os.path.dirname(path))
    try:
        with os.fdopen(fd, "w") as f:
            json.dump(doombt_safe(obj), f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        try:
            os.unlink(tmp)
        except FileNotFoundError:
            pass


def doombt_safe(o):
    """NaN and infinity are not JSON: a reader in another language would choke on them."""
    if isinstance(o, float):
        return o if o == o and abs(o) != float("inf") else None
    if isinstance(o, dict):
        return {k: doombt_safe(v) for k, v in o.items()}
    return [doombt_safe(v) for v in o] if isinstance(o, (list, tuple)) else o


def ledger():
    led = _read(LEDGER, {})
    return {"runs": led.get("runs") if isinstance(led.get("runs"), list) else [], "finals": led.get("finals") if isinstance(led.get("finals"), list) else [],
            "errors": led.get("errors") if isinstance(led.get("errors"), list) else []}


def slots_left(led, now=None):
    return SLOTS - sum(1 for t in led["finals"] if t > (now or time.time()) - WINDOW)


def recipe(obj):
    """A recipe from an agent, checked: known keys only, plain types, sane sizes. Raises ValueError with a message the agent can act on."""
    if not isinstance(obj, dict):
        raise ValueError("A recipe is a JSON object: see docs/AGENT.md.")
    allowed = {"id", "agent", "builds_on", "idea", "kind", "markets", "params", "sweep", "perms"}
    unknown = set(obj) - allowed
    if unknown:
        raise ValueError(f"Unknown recipe field(s): {', '.join(sorted(map(str, unknown)))}.")
    rid = obj.get("id")
    if not (isinstance(rid, str) and _ID.fullmatch(rid)):
        raise ValueError("'id' must be 1 to 40 characters of a-z, 0-9, - and _, starting with a letter or digit.")
    if obj.get("kind") not in doombt.RANGES:
        raise ValueError(f"'kind' must be one of: {', '.join(doombt.RANGES)}.")
    mids_in = obj.get("markets")
    if not isinstance(mids_in, list) or len(mids_in) > 12:
        raise ValueError("'markets' must be a list of 1 to 12 market ids.")
    if any(not isinstance(m, str) or m not in markets.MARKETS or m == "bot" for m in mids_in):
        raise ValueError(f"'markets' contains an unsupported market; choose from: {', '.join(m for m in markets.MARKETS if m != 'bot')}.")
    mids = list(dict.fromkeys(mids_in))
    if not mids:
        raise ValueError(f"'markets' must list at least one of: {', '.join(m for m in markets.MARKETS if m != 'bot')}.")
    for field, limit in (("agent", 40), ("idea", 300)):
        value = obj.get(field, "")
        if not isinstance(value, str) or len(value) > limit:
            raise ValueError(f"'{field}' must be a string of at most {limit} characters.")
    builds = obj.get("builds_on", [])
    if not isinstance(builds, list) or len(builds) > 5 or any(not isinstance(x, str) or not _ID.fullmatch(x) for x in builds):
        raise ValueError("'builds_on' must contain at most five valid recipe ids.")
    params = obj.get("params", {})
    if not isinstance(params, dict):
        raise ValueError("'params' must be an object.")
    supported = set(bots.KINDS[obj["kind"]]["params"]) | set(bots.COMMON)
    if set(params) - supported:
        raise ValueError(f"'params' has unsupported setting(s) for {obj['kind']}: {', '.join(sorted(set(params) - supported))}.")
    clean = bots.clean(obj["kind"], params)
    for key, value in params.items():
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not np.isfinite(value):
            raise ValueError(f"'params.{key}' must be a finite number.")
        lo, hi = _setting_bounds(key)
        if float(value) < lo or float(value) > hi:
            raise ValueError(f"'params.{key}' must be between {lo} and {hi}.")
    sweep = obj.get("sweep", [])
    if not isinstance(sweep, list) or not 1 <= len(sweep) <= 2:
        raise ValueError("'sweep' must contain one or two setting ranges.")
    seen = set()
    for i, item in enumerate(sweep):
        if not isinstance(item, dict) or set(item) != {"p", "lo", "hi", "steps"}:
            raise ValueError(f"'sweep[{i}]' must contain exactly p, lo, hi and steps.")
        p = item["p"]
        if p not in {x[0] for x in doombt.RANGES[obj["kind"]]}:
            raise ValueError(f"'sweep[{i}].p' is not a sweepable setting for {obj['kind']}.")
        if p in seen:
            raise ValueError(f"'sweep[{i}].p' duplicates an earlier setting.")
        seen.add(p)
        bounds = _setting_bounds(p)
        lo, hi, steps = item["lo"], item["hi"], item["steps"]
        if any(isinstance(x, bool) or not isinstance(x, (int, float)) or not np.isfinite(x) for x in (lo, hi)):
            raise ValueError(f"'sweep[{i}].lo' and 'sweep[{i}].hi' must be finite numbers.")
        if bounds and (min(lo, hi) < bounds[0] or max(lo, hi) > bounds[1]):
            raise ValueError(f"'sweep[{i}]' values must be within {bounds[0]}..{bounds[1]} for {p}.")
        if isinstance(steps, bool) or not isinstance(steps, int) or not 2 <= steps <= 20:
            raise ValueError(f"'sweep[{i}].steps' must be an integer from 2 to 20.")
    perms = obj.get("perms", 200)
    if isinstance(perms, bool) or not isinstance(perms, int) or not 20 <= perms <= doombt.MAX_PERMS:
        raise ValueError(f"'perms' must be an integer from 20 to {doombt.MAX_PERMS}.")
    return {"id": rid, "agent": obj.get("agent", ""), "builds_on": builds, "idea": obj.get("idea", ""), "kind": obj["kind"], "markets": mids,
            "params": clean, "sweep": sweep, "perms": perms}


def submit(obj):
    """Put a recipe or a final-test request in the inbox (the page and local tools use this; an agent may simply write the file)."""
    with _LOCK:
        os.makedirs(INBOX, exist_ok=True)
        if isinstance(obj, dict) and isinstance(obj.get("final"), str) and _ID.fullmatch(obj["final"]):
            name, obj = f"final-{obj['final']}.json", {"final": obj["final"]}
        else:
            rec = recipe(obj)
            name, obj = rec["id"] + ".json", rec
        if name in os.listdir(INBOX) or (not name.startswith("final-") and name[:-5] in {r.get("id") for r in ledger()["runs"]}):
            raise ValueError(f"Recipe id '{name[:-5]}' is already queued or tested; choose a new id.")
        _write(os.path.join(INBOX, name), obj)
        return name


def search(rec):
    """Steps 1 to 4 of DoomBT on the history without its locked bars. Returns (ledger entry, the full DoomBT result for the page)."""
    t0 = time.time()
    res = doombt.run(doombt.plan(rec["kind"], rec["markets"], rec["params"], rec["sweep"], perms=rec["perms"], hold=HOLD))
    res.update(runs=bots._trials("doombt_" + rec["kind"]), seconds=round(time.time() - t0))
    steps = res["checks"][1:]                                                   # [0] is "real prices": reported, not a stage
    failed = next((i + 1 for i, c in enumerate(steps) if not c["pass"]), None)
    entry = dict(rec, status="failed" if failed else "passed", stage=failed, at=int(time.time()), seconds=res["seconds"], demo=res["demo"], symbols=res["symbols"],
                 bars=res["bars"], to=res["to"], best=res["insample"]["params"], pf_in=res["insample"]["pf"], p_in=res["insample"]["p"],
                 pf_wf=res["walk"]["pf"], p_wf=res["walk"]["p"], total_wf=res["walk"]["total"], checks=steps,
                 resolution={"permutations": rec["perms"], "minimum_p": 1 / (rec["perms"] + 1), "in_comparisons": sum(x >= res["insample"]["pf"] for x in res["insample"]["perm_pf"]),
                             "walk_comparisons": sum(x >= res["walk"]["pf"] for x in res["walk"]["perm_pf"]), "alpha_in": doombt.P_IN, "alpha_walk": doombt.P_WF,
                             "final_alpha_total": P_FINAL, "final_slots": SLOTS})
    return entry, res


def final(entry, led, seed=None):
    """The one look at the locked bars: walk forward into them with settings picked on earlier bars only, then the same on shuffles
    of those bars. The pass mark is P_FINAL shared between the final tests of the last WINDOW, this one included."""
    pl = doombt.plan(entry["kind"], entry["markets"], entry["params"], entry["sweep"], perms=entry["perms"])
    close, combos, year, warm = pl["close"], pl["combos"], pl["year"], pl["warm"]
    start, rng = len(close) - int(len(close) * HOLD), np.random.default_rng(seed)
    wf, _ = doombt.walk(doombt.returns(close, entry["kind"], combos, year, ok=pl.get("ok")), warm, start, pl["step"])
    real = float(doombt.pf(wf))
    got = [float(doombt.pf(doombt.walk(doombt.returns(doombt.permute(close, start - 1, rng), entry["kind"], combos, year, ok=pl.get("ok")), warm, start, pl["step"])[0])) for _ in range(pl["perms"])]
    p, mark = (1 + sum(x >= real for x in got)) / (len(got) + 1), P_FINAL / (SLOTS - slots_left(led) + 1)
    return {"pf": round(real, 3), "total": round(float(np.prod(1 + wf) - 1) * 100, 1), "bars": len(wf), "from": close.index[start].strftime("%Y-%m-%d"),
            "to": close.index[-1].strftime("%Y-%m-%d"), "p": round(p, 4), "mark": round(mark, 4), "pass": bool(real > 1 and p <= mark), "at": int(time.time()),
            "permutations": pl["perms"], "minimum_p": 1 / (pl["perms"] + 1), "comparisons": sum(x >= real for x in got), "alpha_total": P_FINAL,
            "slots_in_allocation": SLOTS - slots_left(led) + 1}


def step():
    """Process one inbox file; keep the shared lock around queue naming and short ledger commits only."""
    return _step()


def _step():
    """Handle the oldest file in the inbox. Returns its name, or None when the inbox is empty."""
    try:
        names = [n for n in os.listdir(INBOX) if n.endswith(".json")]
    except FileNotFoundError:
        return None
    except OSError as e:
        import logging
        logging.getLogger(__name__).exception("Could not list lab inbox")
        _write(os.path.join(OUTBOX, "inbox.error.json"), {"error": f"{type(e).__name__}: {str(e)[:200]}", "error_type": type(e).__name__, "recipe_file": "inbox", "at": int(time.time())})
        return None
    metadata_errors = {}
    mtimes = {}
    for candidate in names:
        try:
            mtimes[candidate] = os.path.getmtime(os.path.join(INBOX, candidate))
        except OSError as e:
            metadata_errors[candidate] = f"{type(e).__name__}: {str(e)[:200]}"
    names.sort(key=lambda n: mtimes.get(n, float("-inf")))
    if not names:
        return None
    name, led = names[0], ledger()
    path, by_id = os.path.join(INBOX, name), {r["id"]: r for r in led["runs"]}
    try:
        if name in metadata_errors:
            raise OSError(metadata_errors[name])
        size = os.path.getsize(path)
        obj = _read(path, None) if size <= 65536 else None
    except OSError as e:
        size, obj = 65537, None
        filesystem_error = f"{type(e).__name__}: {str(e)[:200]}"
    else:
        filesystem_error = None
    out = (re.sub(r"[^a-z0-9_-]", "", name[:-5].lower())[:50] or "unnamed") + ".error.json"          # a refusal never overwrites a result
    try:
        if filesystem_error:
            raise ValueError(f"Unreadable inbox file {name}: {filesystem_error}")
        if size > 65536:
            raise ValueError(f"Inbox file {name} is oversized ({size} bytes; maximum 65536).")
        if isinstance(obj, dict) and "final" in obj:
            e = by_id.get(obj["final"])
            if not e or e["status"] != "passed":
                raise ValueError("Only a recipe that passed all four DoomBT steps can be sent for its final test.")
            if e.get("final"):
                raise ValueError("That recipe already had its final test. The locked bars are looked at once per recipe.")
            if slots_left(led) < 1:
                raise ValueError(f"No final tests left: {SLOTS} are allowed per {WINDOW // 86400} days, so the locked bars stay close to unseen.")
            STATE["running"] = e["id"] + " (final test)"
            e["final"] = final(e, led)
            led["finals"].append(e["final"]["at"])
            result, out = {"id": e["id"], "final": e["final"]}, e["id"] + ".final.json"
        else:
            rec = recipe(obj)
            if rec["id"] in by_id:
                raise ValueError("That id was already tested. Every recipe is a new try and needs a new id, so the count of tries stays honest.")
            STATE["running"] = rec["id"]
            entry, res = search(rec)
            out = rec["id"] + ".json"
            led["runs"].append(entry)
            _write(os.path.join(RUNS, rec["id"] + ".json"), res)
            result = dict({k: v for k, v in entry.items() if k not in ("params", "sweep")}, sweep=res["sweep"],
                          note=f"Tested on the history up to {res['to']}. The newest {HOLD:.0%} of bars are locked for a final test.")
    except Exception as e:  # one bad file must not stop the queue
        if not isinstance(e, ValueError):
            import logging
            logging.getLogger(__name__).exception("Lab worker failed for %s", name)
        result = {"error": str(e)[:300], "error_type": type(e).__name__, "recipe_file": name, "at": int(time.time())}
    finally:
        STATE["running"] = None
    try:
        led.setdefault("errors", []).append({"file": name, "at": int(time.time()), "error": result.get("error", "")[:300]}) if "error" in result else None
        with _LOCK:
            _write(LEDGER, led)
        _write(os.path.join(OUTBOX, out), result)
        os.makedirs(DONE, exist_ok=True)
        os.replace(path, os.path.join(DONE, f"{int(time.time())}-{out}"))
    except OSError as e:
        import logging
        logging.getLogger(__name__).exception("Could not persist lab result for %s", name)
        failure = {"error": f"{type(e).__name__}: {str(e)[:200]}", "error_type": type(e).__name__, "recipe_file": name, "at": int(time.time())}
        led.setdefault("errors", []).append({"file": name, "at": failure["at"], "error": failure["error"]})
        with _LOCK:
            _write(LEDGER, led)
        _write(os.path.join(OUTBOX, out.rsplit(".json", 1)[0] + ".error.json"), failure)
    return name


def watch(every=5):
    """Run forever in a background thread: write the menu of rules for the agent, then work through the inbox."""
    os.makedirs(INBOX, exist_ok=True)
    try:                                             # the agent's instructions inside its own folder, so that is the only folder it needs to be given
        shutil.copyfile(os.path.join(os.path.dirname(bots.ROOT), "docs", "AGENT.md"), os.path.join(DIR, "AGENT.md"))
    except OSError:
        pass
    _write(os.path.join(DIR, "rules.json"), {"rules": {k: {"name": bots.KINDS[k]["name"], "what": bots.KINDS[k]["desc"], "settings": bots.KINDS[k]["params"],
                                                         "sweep_examples": [{"p": p, "lo": lo, "hi": hi, "steps": 4} for p, lo, hi in rg]} for k, rg in doombt.RANGES.items()},
                                             "common_settings": bots.COMMON, "markets": [m for m in markets.MARKETS if m != "bot"], "locked_share": HOLD, "final_tests": SLOTS, "per_days": WINDOW // 86400})
    while True:
        try:
            worked = step()
        except Exception:
            import logging
            logging.getLogger(__name__).exception("Lab watcher iteration failed")
            worked = None
        if not worked:
            time.sleep(every)


def status():
    led = ledger()
    try:
        queued = max(0, sum(1 for n in os.listdir(INBOX) if n.endswith(".json")) - bool(STATE["running"]))          # the one being run is still in the inbox
    except OSError:
        queued = 0
    return {"runs": led["runs"][::-1][:500], "tested": len(led["runs"]), "queued": queued, "running": STATE["running"], "slots": max(0, slots_left(led)), "of": SLOTS,
            "days": WINDOW // 86400, "hold": HOLD, "folder": "data/bot/lab"}


def run_of(rid):
    if not isinstance(rid, str) or not _ID.fullmatch(rid):
        return None
    full = _read(os.path.join(RUNS, rid + ".json"), None)
    if not isinstance(full, dict):
        return None
    keys = ("kind", "markets", "params", "sweep", "symbols", "bars", "from", "to", "demo", "checks", "insample", "walk", "resolution")
    return {k: full.get(k) for k in keys}


if __name__ == "__main__":             # python -m scanner.lab : offline self-check in a temporary folder, on made-up prices (no network)
    import tempfile

    import pandas as pd
    rng, idx = np.random.default_rng(11), pd.bdate_range("2018-01-01", periods=1500)

    def made(trend):
        cols = {}
        for k in range(6):
            e, m = rng.normal(0, 0.01, 1500), np.zeros(1500)
            for i in range(1, 1500):
                m[i] = trend * m[i - 1] + e[i]
            cols[f"S{k}"] = 100 * np.exp(np.cumsum(m))
        return pd.DataFrame(cols, index=idx)
    data = {"us": made(0.25), "uk": made(0.0)}              # "us" trends, "uk" is noise
    doombt.prices = lambda kind, mids, p: (data[mids[0]], {"year": 252.0, "demo": [], "ok": data[mids[0]].notna()})
    with tempfile.TemporaryDirectory() as tmp:
        DIR = tmp
        INBOX, OUTBOX, RUNS, DONE, LEDGER = (os.path.join(DIR, x) for x in ("inbox", "outbox", "runs", "done", "ledger.json"))
        bots.DIR = tmp
        sweep = [{"p": "lookback", "lo": 5, "hi": 60, "steps": 4}]
        assert step() is None
        for i, (rid, mid) in enumerate((("trend-1", "us"), ("noise-1", "uk"))):
            submit({"id": rid, "agent": "scout", "builds_on": ["a"], "idea": "test idea", "kind": "tsmom", "markets": [mid], "sweep": sweep, "perms": 120})
            os.utime(os.path.join(INBOX, rid + ".json"), (i, i))
        for name, body in (("bad1.json", "{nope"), ("bad2.json", "[1]"), ("BAD 3.json", json.dumps({"id": "Up/..", "kind": "tsmom"})), ("bad4.json", json.dumps({"id": "p", "kind": "pairs", "markets": ["us"]})),
                           ("dup.json", json.dumps({"id": "trend-1", "kind": "tsmom", "markets": ["us"], "sweep": sweep})), ("final-noise-1.json", json.dumps({"final": "noise-1"})),
                           ("final-zz.json", json.dumps({"final": "zz"}))):
            with open(os.path.join(INBOX, name), "w") as f:
                f.write(body)
        while step():
            pass
        led, o = ledger(), lambda n: _read(os.path.join(OUTBOX, n), None)
        t, n = led["runs"]
        assert (t["id"], t["status"], n["id"], n["status"]) == ("trend-1", "passed", "noise-1", "failed") and t["idea"] == "test idea" and t["markets"] == ["us"] and (t["agent"], t["builds_on"]) == ("scout", ["a"]), (t["checks"], n["status"])
        assert t["bars"] == 1275 and t["to"] == idx[1274].strftime("%Y-%m-%d") and run_of("trend-1")["bars"] == 1275 and run_of("../x") is None        # the newest 15% never reached the search
        assert all("error" in o(x + ".error.json") for x in ("bad1", "bad2", "bad3", "bad4", "dup", "final-noise-1", "final-zz")) and "sweep" in o("trend-1.json")
        assert not os.listdir(INBOX) and len(os.listdir(DONE)) == 9 and slots_left(led) == SLOTS
        submit({"final": "trend-1"})
        step()
        f = ledger()["runs"][0]["final"]
        assert f["bars"] == 225 and f["from"] == idx[1275].strftime("%Y-%m-%d") and f["mark"] == 0.05 and f["pass"] and o("trend-1.final.json")["final"] == f, f
        submit({"final": "trend-1"})
        step()
        assert "already" in o("final-trend-1.error.json")["error"] and o("trend-1.final.json")["final"] == f and slots_left(ledger()) == SLOTS - 1
        led = ledger()
        led["finals"] += [time.time()] * 4 + [time.time() - WINDOW - 9]            # four more recent final tests, and one too old to count
        led["runs"].append(dict(t, id="trend-2", final=None))
        _write(LEDGER, led)
        submit({"final": "trend-2"})
        step()
        assert "No final tests left" in o("final-trend-2.error.json")["error"] and status()["slots"] == 0 and status()["tested"] == 3
        for bad in ({}, {"id": "a"}, {"id": "a", "kind": "tsmom"}, {"id": "a", "kind": "tsmom", "markets": ["bot"]}, "x", None):
            try:
                submit(bad)
                raise AssertionError(f"{bad} must be refused")
            except ValueError:
                pass
    print(f"lab ok: trend passed (final p {f['p']:.3f}), noise failed at step {n['stage']}, slots and bad files handled")
