"""Value tab: a list of stocks measured against six plain, widely used cheapness and safety checks.

The numbers come from the same Yahoo fundamentals the scan already caches (scanner/sources.py fetch_info); nothing here downloads.
The sample portfolios are examples of large, long-listed companies so the tab has something to show. They are not recommendations.
"""
import statistics
import math


def _num(value, positive=False):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and (not positive or value > 0)


def _get(data, key, positive=False):
    value = data.get(key) if isinstance(data, dict) else None
    return value if _num(value, positive) else None


def series(value):
    """The one place a fundamentals field becomes a list: lists stay, a finite scalar is a one-point series, anything else is missing."""
    if isinstance(value, (list, tuple)):
        return list(value)
    return [value] if _num(value) else []


def latest(value):
    """Newest usable point of a field that may be a list, a lone number or missing."""
    return next((v for v in reversed(series(value)) if _num(v)), None)


def _divide(a, b):
    return a / b if _num(a) and _num(b, True) else None


def cash_flow_analysis(fundamentals):
    """Calculate annual cash-flow measures from a fundamentals mapping."""
    ocf, capex = _get(fundamentals, "ocf"), _get(fundamentals, "capex")
    revenue, ni = _get(fundamentals, "revenue", True), _get(fundamentals, "ni", True)
    mcap, ev = _get(fundamentals, "mcap", True), _get(fundamentals, "ev", True)
    fcf = ocf - capex if ocf is not None and capex is not None else None
    result = {"ocf": ocf, "capex": capex, "fcf": fcf,
              "fcf_margin": _divide(fcf, revenue), "fcf_conversion": _divide(fcf, ni),
              "fcf_yield": _divide(fcf, mcap), "fcf_ev_yield": _divide(fcf, ev)}
    for key in ("fcf_margin", "fcf_conversion", "fcf_yield", "fcf_ev_yield"):
        if result[key] is not None:
            result[key] *= 100
    return result


def multi_year_growth(values):
    """CAGR of an oldest-to-newest annual sequence; undefined for bad endpoints."""
    if not isinstance(values, (list, tuple)) or len(values) < 2 or not all(_num(v) for v in values):
        return None
    if values[0] <= 0 or values[-1] <= 0:
        return None
    return (values[-1] / values[0]) ** (1 / (len(values) - 1)) - 1


def multi_year_fcf_growth(ocf, capex):
    """CAGR of annual OCF less capex for periods where both inputs are reported."""
    if not isinstance(ocf, (list, tuple)) or not isinstance(capex, (list, tuple)):
        return None
    return multi_year_growth([a - b for a, b in zip(ocf, capex) if _num(a) and _num(b)])


def historical_growth_percent(values):
    growth = multi_year_growth(values)
    return growth * 100 if growth is not None else None


def effective_tax_rate(tax_expense, pretax_income):
    return _divide(tax_expense, pretax_income)


def current_ratio(current_assets, current_liabilities):
    return _divide(current_assets, current_liabilities)


def net_current_assets(current_assets, current_liabilities):
    return current_assets - current_liabilities if _num(current_assets) and _num(current_liabilities) else None


def owner_earnings(fundamentals):
    """Buffett owner earnings using total capex, plus D&A capex bound."""
    ni, da, capex, dwc = (_get(fundamentals, k) for k in ("ni", "da", "capex", "delta_wc"))
    if any(v is None for v in (ni, da, capex, dwc)):
        return None
    return {"owner_earnings": ni + da - capex - dwc,
            "da_capex_bound": ni + da - da - dwc}


def two_stage_dcf(fcf_0, shares, cash=0, total_debt=0, growth=None, terminal_growth=0.025, discount_rate=0.09):
    """Per-share two-stage DCF over ten years; first five years use growth, then fade."""
    if not all(_num(v, True) for v in (fcf_0, shares, discount_rate)) or not all(_num(v) for v in (cash, total_debt, terminal_growth)):
        return None
    if growth is None:
        growth = 0.10
    if not _num(growth) or discount_rate <= terminal_growth or growth <= -1:
        return None
    growth = min(growth, 0.10)
    flows, prev = [], fcf_0
    for year in range(1, 11):
        rate = growth if year <= 5 else growth + (terminal_growth - growth) * (year - 5) / 5
        prev *= 1 + rate
        flows.append(prev)
    terminal = flows[-1] * (1 + terminal_growth) / (discount_rate - terminal_growth)
    pv = sum(cf / (1 + discount_rate) ** i for i, cf in enumerate(flows, 1))
    pv += terminal / (1 + discount_rate) ** 10
    return (pv + cash - total_debt) / shares


def reverse_dcf(price, fcf_0, shares, cash=0, total_debt=0, terminal_growth=0.025, discount_rate=0.09):
    """Solve the five-year growth needed to support price, using bisection."""
    if not _num(price, True):
        return None
    lo, hi = -0.20, 0.30
    vlo = two_stage_dcf(fcf_0, shares, cash, total_debt, lo, terminal_growth, discount_rate)
    vhi = two_stage_dcf(fcf_0, shares, cash, total_debt, hi, terminal_growth, discount_rate)
    if vlo is None or vhi is None or not (min(vlo, vhi) <= price <= max(vlo, vhi)):
        return None
    for _ in range(100):
        mid = (lo + hi) / 2
        value = two_stage_dcf(fcf_0, shares, cash, total_debt, mid, terminal_growth, discount_rate)
        if value < price:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def graham_number(eps, bvps):
    return math.sqrt(22.5 * eps * bvps) if _num(eps, True) and _num(bvps, True) else None


def graham_formula(eps, growth_percent, aaa_yield):
    if not all(_num(v, True) for v in (eps, aaa_yield)) or not _num(growth_percent):
        return None
    return eps * (8.5 + 2 * growth_percent) * 4.4 / aaa_yield


def net_current_asset_value(current_assets, total_liabilities, shares):
    if not all(_num(v, True) for v in (current_assets, total_liabilities, shares)):
        return None
    return (current_assets - total_liabilities) / shares


def earnings_power_value(ebit_history, tax_rate, wacc, cash, total_debt, shares):
    if not isinstance(ebit_history, (list, tuple)) or not ebit_history or not all(_num(x) for x in ebit_history):
        return None
    if not all(_num(v, True) for v in (wacc, shares)) or not all(_num(v) for v in (tax_rate, cash, total_debt)) or tax_rate >= 1:
        return None
    return (statistics.mean(ebit_history[-5:]) * (1 - tax_rate) / wacc + cash - total_debt) / shares


def margin_of_safety(intrinsic_values, price):
    if not _num(price, True) or not isinstance(intrinsic_values, (list, tuple)):
        return None
    vals = [v for v in intrinsic_values if _num(v, True)]
    return (statistics.median(vals) - price) / statistics.median(vals) if vals else None


def earnings_yield(ebit, ev):
    return _divide(ebit, ev)


def return_on_capital(ebit, current_assets, cash, current_liabilities, short_debt, ppe_net):
    vals = (ebit, current_assets, cash, current_liabilities, short_debt, ppe_net)
    if not all(_num(v) for v in vals):
        return None
    capital = (current_assets - cash) - (current_liabilities - short_debt) + ppe_net
    return _divide(ebit, capital)


def peg(pe, growth_percent):
    if not _num(pe, True) or not _num(growth_percent, True):
        return None
    return pe / growth_percent


def piotroski_f_score(current, prior):
    """Return 0..9, or None unless all inputs for the nine signals are present."""
    keys = ("ni", "total_assets", "ocf", "long_debt", "current_assets", "current_liabilities", "shares_out", "gross_profit", "revenue")
    if not all(_num(_get(d, k)) for d in (current, prior) for k in keys):
        return None
    ca, pr = current, prior
    roa, old_roa = ca["ni"] / ca["total_assets"], pr["ni"] / pr["total_assets"]
    signals = [roa > 0, ca["ocf"] > 0, roa > old_roa,
               ca["ocf"] / ca["total_assets"] > roa,
               ca["long_debt"] / ca["total_assets"] < pr["long_debt"] / pr["total_assets"],
               ca["current_assets"] / ca["current_liabilities"] > pr["current_assets"] / pr["current_liabilities"],
               ca["shares_out"] <= pr["shares_out"],
               ca["gross_profit"] / ca["revenue"] > pr["gross_profit"] / pr["revenue"],
               ca["revenue"] / pr["total_assets"] > pr["revenue"] / (pr["total_assets"] if pr["total_assets"] else 1)]
    return sum(signals)


def altman_z(fundamentals, manufacturing=True):
    d = fundamentals
    denominators = ("current_assets", "total_assets", "total_liabilities", "revenue")
    numerators = ("current_liabilities", "retained_earnings", "ebit")
    if not all(_num(_get(d, k, True)) for k in denominators) or not all(_num(_get(d, k)) for k in numerators):
        return None
    x1 = (d["current_assets"] - d["current_liabilities"]) / d["total_assets"]
    x2, x3 = d["retained_earnings"] / d["total_assets"], d["ebit"] / d["total_assets"]
    x4base = _get(d, "mcap", True) if manufacturing else _get(d, "equity", True)
    if x4base is None:
        return None
    x4 = x4base / d["total_liabilities"]
    if manufacturing:
        return 1.2*x1 + 1.4*x2 + 3.3*x3 + 0.6*x4 + d["revenue"]/d["total_assets"]
    return 6.56*x1 + 3.26*x2 + 6.72*x3 + 1.05*x4


def roic(ebit, tax_expense, pretax_income, total_debt, equity, cash):
    if not all(_num(v) for v in (ebit, tax_expense, total_debt, equity, cash)) or not _num(pretax_income, True):
        return None
    invested_capital = total_debt + equity - cash
    if not _num(invested_capital, True):
        return None
    tax_rate = tax_expense / pretax_income
    if tax_rate >= 1:
        return None
    return ebit * (1 - tax_rate) / invested_capital


def screen(stocks, preset, safety_filter=True):
    """Apply a documented preset to stock dicts; missing criteria do not match."""
    criteria = {
        "S1": lambda d: _get(d,"pe",True) is not None and d["pe"] <= 15 and _get(d,"pb",True) is not None and d["pe"]*d["pb"] <= 22.5 and _get(d,"current_ratio",True) is not None and d["current_ratio"] >= 2 and _get(d,"total_debt") is not None and _get(d,"net_current_assets") is not None and d["total_debt"] <= d["net_current_assets"] and _get(d,"positive_eps_years") == 5 and _get(d,"div_yield") is not None and d["div_yield"] > 0,
        "S2": lambda d: _get(d,"mcap",True) is not None and d["mcap"] >= 50_000_000 and d.get("sector") not in ("Financials","Utilities") and _get(d,"earnings_yield",True) is not None and _get(d,"roic",True) is not None,
        "S3": lambda d: _get(d,"ncav_per_share",True) is not None and _get(d,"price",True) is not None and d["price"] <= 2/3*d["ncav_per_share"],
        "S4": lambda d: _get(d,"peg",True) is not None and d["peg"] <= 1 and _get(d,"eps_growth_5y") is not None and 10 <= d["eps_growth_5y"] <= 25 and _get(d,"de") is not None and d["de"] <= 80,
        "S5": lambda d: _get(d,"f_score") is not None and d["f_score"] >= 8 and _get(d,"pb",True) is not None and d["pb"] <= 1.5,
        "S6": lambda d: _get(d,"roic_5y_avg") is not None and d["roic_5y_avg"] >= .15 and _get(d,"positive_fcf_years") == 5 and _get(d,"fcf_to_ni_5y") is not None and d["fcf_to_ni_5y"] >= .8 and _get(d,"de") is not None and d["de"] <= 80 and _get(d,"mos") is not None and d["mos"] >= .25,
    }
    if preset not in criteria or not isinstance(stocks, (list, tuple)):
        return []
    result = []
    for stock in stocks:
        d = stock.get("fundamentals", stock) if isinstance(stock, dict) else {}
        z = _get(d, "altman_z")
        if criteria[preset](d) and (not safety_filter or z is not None and z >= (1.81 if d.get("manufacturing", True) else 1.10)):
            result.append(stock)
    return result

SAMPLE = {
    "us": ["BRK-B", "JNJ", "KO", "PG", "CVX", "XOM", "VZ", "PFE", "CSCO", "BAC"],
    "uk": ["SHEL.L", "BP.L", "HSBA.L", "LLOY.L", "BATS.L", "IMB.L", "LGEN.L", "AV.L", "TSCO.L", "VOD.L", "RIO.L", "NG.L"],
    "india": ["ITC.NS", "COALINDIA.NS", "ONGC.NS", "NTPC.NS", "POWERGRID.NS", "SBIN.NS", "BPCL.NS", "IOC.NS", "GAIL.NS", "HINDALCO.NS", "TATASTEEL.NS", "BANKBARODA.NS"],
}
# (fundamentals key, what passing means, test). Change a threshold here and the tab follows.
CHECKS = [
    ("pe", "P/E below 15", lambda v: 0 < v < 15),
    ("pb", "Price/book below 1.5", lambda v: 0 < v < 1.5),
    ("ev_ebitda", "EV/EBITDA below 10", lambda v: 0 < v < 10),
    ("div_yield", "Dividend yield above 2%", lambda v: v > 2),
    ("fcf_yield", "Free-cash-flow yield above 5%", lambda v: v > 5),
    ("de", "Debt/equity below 100%", lambda v: 0 <= v < 100),
]
COLS = ("pe", "fpe", "pb", "ev_ebitda", "div_yield", "fcf_yield", "de", "margin", "roe")


def score(f):
    """(checks passed, checks that had a number, [labels passed]). A missing number neither passes nor fails."""
    known = [(label, test(f[k])) for k, label, test in CHECKS if isinstance(f.get(k), (int, float)) and f[k] == f[k]]
    return sum(ok for _, ok in known), len(known), [label for label, ok in known if ok]


def payload(tickers, scan_rows, fund):
    """tickers in order; scan_rows {ticker: scan row}; fund {ticker: fundamentals}. Returns the table and the portfolio's medians."""
    rows = []
    for t in tickers:
        f, r = fund.get(t) or {}, scan_rows.get(t) or {}
        ok, known, passed = score(f)
        rows.append(dict({k: f.get(k) for k in COLS}, t=t, name=r.get("name") or "", price=r.get("price"), y1=r.get("y1"), passed=ok, known=known, why=passed, missing=not f))
    med = lambda k: (lambda v: round(statistics.median(v), 2) if v else None)([x[k] for x in rows if isinstance(x.get(k), (int, float))])
    return {"rows": rows, "median": {k: med(k) for k in COLS + ("passed",)}, "checks": [label for _, label, _ in CHECKS]}


if __name__ == "__main__":             # python -m scanner.value : offline self-check
    cheap = {"pe": 9, "pb": 1.1, "ev_ebitda": 6, "div_yield": 4.5, "fcf_yield": 8, "de": 40}
    assert score(cheap)[:2] == (6, 6) and score({"pe": 40, "pb": None})[:2] == (0, 1) and score({})[:2] == (0, 0)
    assert score({"pe": -5})[0] == 0                      # a loss-making company has a negative P/E: not cheap
    p = payload(["A", "B", "C"], {"A": {"name": "Alpha", "price": 10}}, {"A": cheap, "B": {"pe": 30, "div_yield": 0}})
    assert [x["passed"] for x in p["rows"]] == [6, 0, 0] and p["rows"][2]["missing"] and p["median"]["pe"] == 19.5 and p["rows"][0]["name"] == "Alpha"
    assert all(len(v) >= 8 for v in SAMPLE.values())
    print("value ok")
