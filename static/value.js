/* Value tab (scanner/value.py): a list of stocks against six plain cheapness and safety checks, and a button that sends the
   list to DoomBot to be backtested as an equal-money basket. Stock markets only (US, UK, India). */
(() => {
"use strict";
const {$, $$, api, esc, num, pct, stat, toast, MKT} = window.APP;
if (!(MKT.tabs || []).includes("value")) return;
const KEY = "ss2_value_" + MKT.id;
let LOADED = false;
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
const typed = () => $("#valTickers").value.toUpperCase().split(/[\s,;]+/).filter(Boolean).slice(0, 40);
const n1 = (v, suffix = "") => v == null ? "–" : num(v, 1) + suffix;

async function load(tickers) {
  $("#valMsg").textContent = "Loading fundamentals…";
  const r = await api("/api/value", {tickers}).catch(e => ({error: String(e)}));
  $("#valMsg").textContent = "";
  if (!r || r.error || !Array.isArray(r.rows) || !r.median || !Array.isArray(r.checks)) { $("#valMsg").innerHTML = `<span class="neg">${esc(r?.error || "Fundamentals came back in an unexpected shape.")}</span>`; return; }
  if (!tickers.length) $("#valTickers").value = r.rows.map(x => x.t).join(", ");
  const m = r.median, sample = !tickers.length || tickers.join() === (r.sample || []).join();
  $("#valOut").innerHTML = `<div class="card"><h3>${sample ? "Sample value portfolio" : "Your value portfolio"} <span class="muted">· ${r.rows.length} stocks · medians below</span></h3>
    ${sample ? `<p class="hint" style="max-width:none"><b>An example, not a recommendation.</b> These are large, long-listed companies picked so the tab has something to show. Replace them with your own list above.</p>` : ""}
    <div class="mstats">${stat("P/E", n1(m.pe), "price ÷ yearly earnings")}${stat("Price / book", n1(m.pb), "price ÷ net assets")}${stat("EV / EBITDA", n1(m.ev_ebitda), "whole company ÷ operating profit")}${stat("Dividend yield", n1(m.div_yield, "%"), "a year")}${stat("Free-cash-flow yield", n1(m.fcf_yield, "%"), "cash left after investment ÷ value")}${stat("Checks passed", n1(m.passed), `of ${r.checks.length}, median`)}</div>
    <div class="tablewrap" style="max-height:640px;margin-top:12px"><table class="grid"><thead><tr><th class="l">Stock</th><th>Price</th><th>12M</th><th>P/E</th><th title="On next year's expected earnings">Fwd P/E</th><th>P/B</th><th>EV/EBITDA</th><th>Div yield</th><th>FCF yield</th><th>Debt/equity</th><th>Margin</th><th>ROE</th><th title="${esc(r.checks.join(" · "))}">Checks</th></tr></thead><tbody>
    ${r.rows.map(x => `<tr title="${esc(x.missing ? "No fundamentals came back for this symbol" : (x.why || []).join(" · ") || "No check passed")}"><td class="l"><span class="tk">${esc(x.t)}</span> <span class="nm">${esc(x.name)}</span></td><td>${x.price == null ? "–" : num(x.price, 2)}</td><td>${x.y1 == null ? "–" : pct(x.y1, 0)}</td>
      <td>${n1(x.pe)}</td><td>${n1(x.fpe)}</td><td>${n1(x.pb)}</td><td>${n1(x.ev_ebitda)}</td><td>${n1(x.div_yield, "%")}</td><td>${n1(x.fcf_yield, "%")}</td><td>${x.de == null ? "–" : num(x.de, 0) + "%"}</td><td>${n1(x.margin, "%")}</td><td>${n1(x.roe, "%")}</td>
      <td>${x.known ? `<span class="tag ${x.passed >= 4 ? "g" : x.passed <= 1 ? "r" : ""}">${n1(x.passed)} / ${x.known}</span>` : "–"}</td></tr>`).join("")}</tbody></table></div>
    <p class="hint" style="max-width:none">The checks: ${r.checks.map(esc).join(" · ")}. Hover a row to see which ones it passed; change the thresholds in <code>scanner/value.py</code>. A cheap stock can stay cheap or be cheap for a reason: these numbers are a first filter, not advice. Fundamentals are Yahoo's, cached for three days; a blank means Yahoo has no figure.${r.sec && r.sec.length ? ` For ${r.sec.length} of these stocks, P/E, P/B, margin and free-cash-flow yield are instead worked out from the company's own SEC filings (through edgartools) at the latest scan price.` : ""}${r.sec_error ? ` <span class="neg">SEC filings failed for some: ${esc(r.sec_error)}</span>` : ""}</p></div>`;
}
// ---- US-only sections: every figure below comes from /api/value/analyze and /api/value/screen ----
const US = MKT.id === "us";
const d1 = (v, suffix = "", k = 1) => v == null ? "–" : num(v, k) + suffix;       // a missing metric is a dash
const frac = v => v == null ? "–" : num(v * 100, 1) + "%";                          // the API gives these as fractions
const money = v => v == null ? "–" : (v < 0 ? "-" : "") + "$" + (Math.abs(v) >= 1e9 ? num(Math.abs(v) / 1e9, 2) + "B" : Math.abs(v) >= 1e6 ? num(Math.abs(v) / 1e6, 1) + "M" : num(Math.abs(v), 0));
const usd = v => v == null ? "–" : "$" + num(v, 2);
let DCF = {growth: "", discount: "9", terminal: "2.5"};                           // editable DCF assumptions, in percent
const asm = () => { const o = {}, f = (k, v) => { if (v !== "" && isFinite(+v)) o[k] = +v / 100; }; f("growth", DCF.growth); f("discount_rate", DCF.discount); f("terminal_growth", DCF.terminal); return o; };

function cashFlowCard(d) {
  const a = d.cash_flow?.annual || {}, c = d.cash_flow?.latest || {}, oe = d.cash_flow?.owner_earnings;
  const yrs = a.years || [], at = (k, i) => (a[k] || [])[i];
  const rows = yrs.map((y, i) => { const ocf = at("ocf", i), cx = at("capex", i), rev = at("revenue", i), ni = at("ni", i), fcf = ocf != null && cx != null ? ocf - cx : null;
    return `<tr><td class="l">${typeof y === "number" && !isFinite(y) ? "–" : esc(y)}</td><td>${money(ocf)}</td><td>${money(cx)}</td><td>${money(fcf)}</td><td>${fcf != null && rev ? num(fcf / rev * 100, 1) + "%" : "–"}</td><td>${fcf != null && ni ? num(fcf / ni, 2) + "×" : "–"}</td></tr>`; }).join("");
  return `<div class="card vl-card"><h3>Cash-flow analysis <span class="muted">· ${esc(d.source || "")}</span></h3>
    <div class="mstats">${stat("Free cash flow", money(c.fcf), "operating cash flow − capex")}${stat("FCF margin", d1(c.fcf_margin, "%"), "FCF ÷ revenue")}${stat("Cash conversion", c.fcf_conversion == null ? "–" : num(c.fcf_conversion, 0) + "%", "FCF ÷ net income")}${stat("FCF yield", d1(c.fcf_yield, "%"), "FCF ÷ market cap")}${stat("OCF growth / yr", frac(d.cash_flow?.ocf_cagr), "multi-year")}${stat("FCF growth / yr", frac(d.cash_flow?.fcf_cagr), "multi-year")}${stat("Owner earnings", money(oe?.owner_earnings), "Buffett, total capex")}</div>
    ${rows ? `<div class="tablewrap" style="margin-top:12px"><table class="grid"><thead><tr><th class="l">Year</th><th>Operating cash flow</th><th>Capex</th><th>Free cash flow</th><th>FCF margin</th><th>FCF ÷ net income</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="hint">No multi-year cash-flow statements came back.</p>`}</div>`;
}
function metricsCard(d) {
  const m = d.metrics || {}, z = m.altman_z, zt = z == null ? "" : z >= 2.99 ? "g" : z < 1.81 ? "r" : "w";
  return `<div class="card vl-card"><h3>Value metrics</h3><div class="mstats">${stat("ROIC", frac(m.roic), "after-tax operating profit ÷ invested capital")}${stat("Earnings yield", frac(m.earnings_yield), "EBIT ÷ enterprise value")}${stat("Return on capital", frac(m.return_on_capital), "Greenblatt")}${stat("PEG", d1(m.peg, "", 2), "P/E ÷ growth")}${stat("Altman Z", z == null ? "–" : `${num(z, 2)} <span class="tag ${zt}">${z >= 2.99 ? "safe" : z < 1.81 ? "distress" : "grey"}</span>`, "bankruptcy risk")}${stat("Piotroski F", m.piotroski == null ? "–" : num(m.piotroski, 0) + " / 9", "financial strength")}${stat("P/E", d1(m.pe), "")}${stat("P/B", d1(m.pb), "")}${stat("EV/EBITDA", d1(m.ev_ebitda), "")}${stat("Debt/equity", d1(m.de, "%", 0), "")}</div></div>`;
}
function intrinsicCard(d) {
  const v = d.intrinsic_value || {}, mos = v.margin_of_safety;
  const meth = [["Graham number", v.graham_number], ["Graham formula", v.graham_formula], ["Net current assets (NCAV)", v.ncav_per_share], ["Earnings power value", v.earnings_power_value], ["Two-stage DCF", v.dcf]];
  const inp = (id, label, val) => `<label>${label}<input type="number" step="0.1" id="${id}" value="${esc(val)}" style="width:80px"></label>`;
  return `<div class="card vl-card"><h3>Intrinsic value <span class="muted">· per share, against the current price</span></h3>
    <div class="mstats">${stat("Current price", usd(d.price), esc(d.ticker))}${stat("Margin of safety", frac(mos), "median of the methods vs price", mos == null ? "" : mos > 0 ? "--good" : "--bad")}${stat("Growth the price implies", frac(v.reverse_dcf_growth), "reverse DCF, 5 years")}</div>
    <div class="tablewrap" style="margin-top:12px"><table class="grid"><thead><tr><th class="l">Method</th><th>Value / share</th><th>vs price</th></tr></thead><tbody>${meth.map(([n, x]) => `<tr><td class="l">${esc(n)}</td><td>${usd(x)}</td><td>${x != null && d.price ? pct((x / d.price - 1) * 100, 0) : "–"}</td></tr>`).join("")}</tbody></table></div>
    <div class="form vl-dcf" style="margin-top:10px"><b>DCF assumptions</b> ${inp("vlGrowth", "Growth % / yr (blank = default)", DCF.growth)}${inp("vlDisc", "Discount rate %", DCF.discount)}${inp("vlTerm", "Terminal growth %", DCF.terminal)} <button class="btn" id="vlRecalc">Recompute</button> <span class="muted" id="vlDcfMsg"></span></div></div>`;
}
async function lookup(t) {
  t = (t || "").trim().toUpperCase(); if (!t) return;
  $("#vlTicker").value = t; $("#vlMsg").textContent = "Loading…";
  const d = await api("/api/value/analyze", {ticker: t, ...asm(), assumptions: asm()}).catch(e => ({error: String(e)}));
  $("#vlMsg").textContent = "";
  if (!d || d.error) { $("#vlOut").innerHTML = `<div class="card"><span class="neg">${esc(d?.error || "No analysis came back.")}</span></div>`; return; }
  $("#vlOut").innerHTML = `<div class="card vl-card"><h3><span class="tk">${esc(d.ticker)}</span> ${esc(d.name || "")}</h3></div>` + cashFlowCard(d) + metricsCard(d) + intrinsicCard(d);
  $("#vlRecalc").onclick = () => { DCF = {growth: $("#vlGrowth").value, discount: $("#vlDisc").value, terminal: $("#vlTerm").value}; lookup(t); };
  if (d.assumptions == null && (DCF.growth !== "" || DCF.discount !== "9" || DCF.terminal !== "2.5")) $("#vlDcfMsg").innerHTML = `<span class="neg">The server did not echo the assumptions, so the DCF may still use its defaults.</span>`;
}
async function runScreen() {
  const preset = $("#vsPreset").value; $("#vsMsg").textContent = "Screening… (one fundamentals request per stock the first time)"; $("#vsOut").innerHTML = "";
  const r = await api("/api/value/screen", {preset, safety_filter: $("#vsSafe").checked}).catch(e => ({error: String(e)}));
  $("#vsMsg").textContent = "";
  if (!r || r.error || !Array.isArray(r.rows)) { $("#vsOut").innerHTML = `<span class="neg">${esc(r?.error || "No screen result came back.")}</span>`; return; }
  $("#vsOut").innerHTML = `<p class="hint" style="max-width:none">${esc(r.preset)}: ${n1(r.count)} of ${n1(r.universe_count)} stocks passed${r.safety_filter ? " (Altman Z safety filter on)" : ""}.</p>` + (r.rows.length ? `<div class="tablewrap" style="max-height:480px"><table class="grid"><thead><tr><th class="l">Stock</th><th>Price</th><th>Market cap</th><th>ROIC</th><th>Earnings yield</th><th>PEG</th><th>Altman Z</th></tr></thead><tbody>${r.rows.map(x => { const f = x.fundamentals || {};
    return `<tr><td class="l"><a href="#" class="vl-open tk" data-t="${esc(x.ticker)}">${esc(x.ticker)}</a></td><td>${usd(f.price)}</td><td>${money(f.mcap)}</td><td>${frac(f.roic)}</td><td>${frac(f.earnings_yield)}</td><td>${d1(f.peg, "", 2)}</td><td>${d1(f.altman_z, "", 2)}</td></tr>`; }).join("")}</tbody></table></div>` : `<p class="hint">No stock passed.</p>`);
  $$("#vsOut .vl-open").forEach(a => a.onclick = e => { e.preventDefault(); $("#vlForm").scrollIntoView({block: "center"}); find(a.dataset.t); });
}
const find = t => window.APP.research ? window.APP.research(t) : lookup(t);          // with Search folded in, research runs the value lookup too (static/app.js)
function show() {
  if (LOADED) return;
  LOADED = true;
  if (US) {
    $("#valUS").hidden = false;
    $("#vlForm").onsubmit = e => { e.preventDefault(); find($("#vlTicker").value); };
    $("#vsGo").onclick = runScreen;
  }
  $("#valTickers").value = saved().join(", ");
  $("#valGo").onclick = () => { const t = typed(); try { localStorage.setItem(KEY, JSON.stringify(t)); } catch {} load(t); };
  $("#valSample").onclick = () => { try { localStorage.removeItem(KEY); } catch {} $("#valTickers").value = ""; load([]); };
  $("#valBacktest").onclick = async () => {
    const r = await api("/api/value/backtest", {tickers: typed()}).catch(() => ({error: "The app is not answering."}));
    if (r.error) return toast(r.error, 5000);
    toast("Opening DoomBot to backtest this portfolio…", 20000);
    for (let i = 0; i < 120; i++) { await new Promise(ok => setTimeout(ok, 1000));
      const s = await api("/api/settings").catch(() => null);
      if (s && s.markets?.id === "bot") return location.assign("/?tab=bbacktest"); }
    toast("The app did not come back: start it again with python3 run.py.", 15000);
  };
  load(saved());
}
window.VALUE = {show, lookup};
})();
