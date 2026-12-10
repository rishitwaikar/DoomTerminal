"use strict";
// Healthy fixtures and drivers for each tab script, shared by the defect tests and the sweeps. A scenario = which market and scripts to load,
// what the server answers when healthy, and how a person uses the tab (open it, press its buttons).
const mk = o => Object.assign({id: "us", name: "US", stocks: true, tabs: null, bench: [], source: "Y", unit: "shares", all: []}, o);
const BOT = mk({id: "bot", name: "DoomBot", stocks: false, bot: true, unit: ""});
const US = mk({tabs: ["screens", "value", "obb", "vol", "tv", "flows"]});
const active = (env, id) => { env.sel(id).classList.contains = () => true; };
const press = async (env, sel, ...a) => { const e = env.sel(sel); if (typeof e.onclick === "function") await e.onclick(...a); };

const vrow = t => ({t, name: "N " + t, price: 10.5, y1: 12.3, pe: 15, fpe: 14, pb: 2, ev_ebitda: 8, div_yield: 2, fcf_yield: 4, de: 50, margin: 20, roe: 15, passed: 4, known: 6, missing: false, why: ["a"]});
const batch = (id, st) => ({id, at: 1700000000, status: st, mode: "paper", why: "because", orders: [{sym: "BTCUSDT", coin: "BTC", side: "BUY", units: 0.5, price: 60000, usd: 30000, result: "ok"}]});
const stage = o => ({status: "done", output: o});
const rows9 = [280, 300, 320, 340, 360, 380, 400, 420, 440].map((k, i) => { const q = m => ({bid: m - 0.1, ask: m + 0.1, mid: m, iv: 25}); return {k, iv: 0.2 + i * 0.01, d: 0.9 - i * 0.1, c: q(Math.max(0.5, 400 - k)), p: q(Math.max(0.5, k - 400)), oi: 5, vol: 3}; });
const OPT = {t: "SPY", name: "Spy", spot: 400, iv: 20, at: "now", demo: false, notes: ["n"], exps: [{exp: "2030-01-01", dte: 30, atm: 20, fwd: 400, rows: rows9}, {exp: "2030-03-01", dte: 90, atm: 22, fwd: 401, rows: rows9}, {exp: "2030-06-01", dte: 150, atm: 22, fwd: 401, rows: rows9}]};
const RUN = {id: "r1", status: "awaiting_confirmation", market: "us", error: "err", stages: {
  gather: stage({screens: [1], insiders: [], calendar: [], value: [1], research: {a: 1}}), find: stage({source: "s", candidates: ["A", "B"]}), strategy: stage({kind: "k", markets: ["us"], params: {a: 1}}),
  backtest: stage({name: "n", kind: "k", from: "2020", to: "2025", qualifies: true, metrics: {cagr: 0.1, sharpe: 1, maxdd: -0.2, turnover: 3}, checks: ["c", {a: 1}]}),
  portfolio: stage({suggestion: "sug", candidates: ["A"], analysis: {error: "e", hedges: [{title: "t", detail: "d"}], totals: {value: 1000, bwd: 2, bench: "SPY"}}}),
  live: stage({batch: {id: "b", mode: "paper", why: "w", orders: [{sym: "A", side: "BUY", reduce: true, units: 1, price: 2, usd: 3}]}, decision: {status: "ok"}})}};
const LIVE = {config: {mode: "paper", kind: "zscore", source: "", markets: ["crypto"], params: {n: 20}, capital: 1000, trade_pct: 2, max_gross: 1, max_orders_day: 10, daily_loss_pct: 5, stale_days: 3, band: 0.1},
  state: {halted: false, day: "2000-01-01", orders_today: 0, testnet_ok: false},
  sheet: {name: "Z", equity: 1000, base: 1000, asof: "2026-01-01", problems: ["p"], rows: [{sym: "BTCUSDT", coin: "BTC", price: 60000, have: 0, want: 0.1, side: "BUY", units: 0.1, usd: 100, note: "n"}]},
  batches: [batch("b1", "waiting"), batch("b2", "filled")], node: null, wallet: {paper: null}, log: [{at: 1700000000, what: "x", reasons: ["r"], id: "b1"}],
  limits: {capital: [1, 1e9], trade_pct: [1, 5], max_gross: [0, 1], max_orders_day: [1, 100], daily_loss_pct: [1, 50], stale_days: [1, 30], band: [0, 1]}};
const INFO = {kinds: [{id: "zscore", name: "Z", desc: "d", params: {n: 20}, notes: []}, {id: "basket", name: "B", desc: "d", params: {}, notes: []}], common: {fee: 1}, labels: {n: "Window"}, markets: [{id: "crypto", name: "Crypto", have: true, symbols: 10}], series: [{name: "s", title: "S"}]};

const S = {};
S.value = {market: US, files: ["value.js"], pre: env => { env.sel("#valTickers").value = "A, B"; },
  fixtures: {"/api/value": {rows: [vrow("A"), vrow("B")], median: {pe: 15, pb: 2, ev_ebitda: 8, div_yield: 2, fcf_yield: 4, passed: 4}, checks: ["c1"], sample: ["A", "B"], sec: ["A"], sec_error: "x"},
    "/api/value/analyze": {ticker: "AAPL", name: "Apple", source: "edgar", price: 200, assumptions: {growth: 0.1}, cash_flow: {annual: {years: [2023, 2024], ocf: [10, 20], capex: [1, 2], revenue: [100, 200], ni: [5, 6]}, latest: {fcf: 9, fcf_margin: 5, fcf_conversion: 50, fcf_yield: 3}, ocf_cagr: 0.1, fcf_cagr: 0.2, owner_earnings: {owner_earnings: 1e9}},
      metrics: {roic: 0.1, earnings_yield: 0.05, return_on_capital: 0.2, peg: 1.5, altman_z: 3, piotroski: 7, pe: 20, pb: 3, ev_ebitda: 10, de: 50}, intrinsic_value: {graham_number: 100, graham_formula: 110, ncav_per_share: 5, earnings_power_value: 120, dcf: 130, margin_of_safety: 0.2, reverse_dcf_growth: 0.05}},
    "/api/value/screen": {preset: "p", count: 1, universe_count: 10, safety_filter: true, rows: [{ticker: "AAPL", fundamentals: {price: 200, mcap: 3e12, roic: 0.2, earnings_yield: 0.04, peg: 2, altman_z: 4}}]}},
  drive: async env => { env.ctx.window.showTab("value"); await env.flush(); await press(env, "#valGo"); await press(env, "#valSample");
    env.sel("#vlTicker").value = "aapl"; await env.sel("#vlForm").onsubmit({preventDefault() {}}); await env.flush(); const rc = env.sel("#vlRecalc"); if (rc.onclick) rc.onclick(); await env.flush(); await press(env, "#vsGo"); await env.flush(); }};
S.live = {market: BOT, files: ["live.js"], pre: env => { env.sel("#blKind").value = "zscore"; env.sel("#blMode").value = "paper"; },
  fixtures: {"/api/live": LIVE, "/api/bot/info": INFO, "/api/bot/lab": {runs: [{id: "h1", idea: "idea", kind: "zscore", markets: ["crypto"], params: {n: 1}, best: {n: 2}, final: {pass: true}}]}},
  drive: async env => { active(env, "#tab-blive"); env.ctx.window.LIVE.show(); await env.flush(); for (const s of ["#blPropose", "#blHalt", "#blFlat", "#blSave", "#blStart", "#blStop"]) await press(env, s, {target: env.sel(s)}); await env.flush(); }};
S.agents = {market: BOT, files: ["agents.js"], fixtures: {"/api/agents/start": RUN, "/api/agents/state?id=r1": RUN, "/api/agents/confirm": RUN, "/api/agents/cancel": RUN},
  drive: async env => { active(env, "#tab-agents"); env.sel("#agMarket").value = "all"; await press(env, "#agStart"); await env.flush(); env.ctx.window.AGENTSTAB.show(); await env.flush(); await press(env, "#agConfirm"); await press(env, "#agCancel"); await env.flush(); }};
S.flows = {market: BOT, files: ["flows.js"], fixtures: {"/api/flows": {globe: {cloned: true, installed: true, node_ok: true, running: true, starting: false, url: "http://x/", node: "24"}, series: [{name: "hormuz_x", title: "T", source: "S", last: 5.5, vs30: 1.2, from: "2020-01-01", to: "2020-02-01", points: 30, spark: [1, 2, 3], z: 2.5}],
    demo: false, running: false, day: "2020-01-01", feeds: [{name: "f", busy: false, error: "e", day: "d", series: 3}], logging: true, layers: {treasuries: {title: "Tr: x", asof: "d", note: "n", rows: [["t", true]], annotations: []}}, news: {red: "q"}}},
  drive: async env => { active(env, "#tab-bflows"); env.ctx.window.FLOWS.show(); await env.flush(); await press(env, "#bfNow"); await press(env, "#bfNewsAdd"); const f = env.sel("#bfFilter"); if (f.oninput) f.oninput({target: {value: "x"}}); await env.flush(); }};
S.obb = {market: US, files: ["obb.js"], lists: {"#obbForm [data-a]": [{dataset: {a: "symbol"}, value: "AAPL"}]}, pre: env => { env.sel("#obbGroup").value = "sec"; },
  fixtures: {"/api/obb/catalog": {groups: [{id: "sec", commands: ["sec.a"], locked: null}], total: 1, featured: [{title: "F", path: "sec.a", params: {x: "1"}}]},
    "/api/obb/describe?path=sec.a": {path: "sec.a", summary: "sum", params: [{name: "symbol", required: true, help: "h", choices: [], default: null}, {name: "c", required: false, help: "h", choices: ["a", "b"], default: "a"}]},
    "/api/obb/run": {path: "sec.a", columns: ["date", "v", "strike", "dte", "implied_volatility"], rows: [["2020-01-01", 1.5, 100, 30, 0.2], ["2020-01-02", 2.5, 110, 60, 0.3], ["2020-01-03", 3.5, 120, 90, 0.25]], total: 3, seconds: 1.2, args: {symbol: "A"}, text: ""}},
  drive: async env => { active(env, "#tab-obb"); await env.ctx.window.OBBTAB.show(); await env.flush(); const c = env.sel("#obbCmd"); if (c.onchange) await c.onchange({target: {value: "sec.a"}}); await env.flush();
    env.sel("#obbSymbol"); await press(env, "#obbRun"); await env.flush(); const y = env.sel("#obbY"); if (y.onchange) y.onchange(); await press(env, "#obbCsv"); }};
S.vol = {market: US, files: ["obb.js", "vol.js"], fixtures: {"/api/options?t=SPY": {t: "SPY", name: "Spy", spot: 400, iv: 20, at: "now", demo: true, notes: ["n"], exps: [{dte: 30, atm: 20, fwd: 400, rows: [{k: 300, iv: 0.3}, {k: 380, iv: 0.25}, {k: 400, iv: 0.2}, {k: 430, iv: 0.18}, {k: 500, iv: 0.17}]}, {dte: 60, atm: 22, fwd: 401, rows: [{k: 300, iv: 0.3}, {k: 400, iv: 0.2}, {k: 450, iv: 0.19}]}]},
    "/api/volmap": {rows: [{t: "A", name: "n", rv20: 20, rv60: 25, chg: 1.2, sector: "Tech"}, {t: "B", name: "n", rv20: 30, rv60: 25, chg: -1, sector: "Tech"}, {t: "C", name: "n", rv20: 10, rv60: null, chg: null, sector: "Fin"}], demo: true}},
  drive: async env => { env.ctx.window.VOLTAB.show(); await env.flush(); await env.flush(); }};
S.tv = {market: US, files: ["tv.js"], fixtures: {"/api/television": {healthy: false, installed: true, link: "http://l"}, "/api/notes/ask": {answer: "a"}},
  drive: async env => { await env.ctx.window.TVTAB.show(); await env.flush(); const b = env.sel("#tvStart"); if (b.onclick) await b.onclick({target: b}); env.sel("#tvQ").value = "hi"; await press(env, "#tvAsk"); await env.flush(); }};
S.options = {market: US, files: ["options.js", "deschart.js"], fixtures: {"/api/options?t=SPY": OPT, "/api/candles?t=SPY": {candles: Array.from({length: 70}, (_, i) => [i, 100, 110, 90, 105])}},
  drive: async env => { env.sel("#dzT").value = "SPY"; await env.ctx.window.DASH.load(true); await env.flush(); for (const s of ["#dsStock", "#dsHedge"]) await press(env, s); await env.flush(); const t = env.sel("#dsTpl"); if (t.onchange) t.onchange({target: {value: "long_call"}}); await env.flush(); }};
// the tabs that live inside app.js: one scenario each (the market passes tabs: null so every tab is allowed)
const ALL = mk({tabs: null});
const appTab = (tab, fixtures) => ({market: ALL, files: [], fixtures, drive: async env => { env.ctx.window.showTab(tab); await env.flush(); env.ctx.window.showTab("screens"); env.ctx.window.showTab(tab); await env.flush(); }});
S.credit = appTab("credit", {"/api/credit": {demo: false, source: "s", gauges: [{name: "n", what: "w", value: 1.5, unit: "%", label: "Cheap", pct: 50, since: "2000", asof: "d", note: "n", extra: [{name: "e", value: 2, pct: 4}]}]}});
S.portfolio = appTab("portfolio", {"/api/portfolio": {positions: [], totals: {}}});
S.calendar = appTab("calendar", {"/api/events": {events: [], verified: "2026-01-01"}});
S.insiders = appTab("insiders", {"/api/insiders?days=90": {trades: [], status: {}, demo: false, via: "x"}});
module.exports = {S, mk, BOT, US, ALL, LIVE, INFO, RUN, OPT, batch, vrow, active, press};
