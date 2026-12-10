/* AI Agents tab (scanner/agent_pipeline.py): start a run, watch the six stages from /api/agents/state, then Confirm or Cancel the live proposal.
   No pipeline logic here: this file only calls the endpoints and draws what they return. */
(() => {
"use strict";
const {$, api, esc, num, MKT} = window.APP;
const NAMES = {gather: "1 · Gather", find: "2 · Find", strategy: "3 · Strategy", backtest: "4 · Backtest", portfolio: "5 · Portfolio", live: "6 · Live"};
const MARKETS = [["all", "All markets"], ["us", "US stocks"], ["uk", "UK stocks"], ["india", "India stocks"], ["crypto", "Crypto"], ["commodities", "Commodities"], ["forex", "Forex"]];
const END = ["done", "failed", "cancelled"];
let RUN = null, TIMER = null;

const tag = (s) => `<span class="tag ${s === "done" ? "g" : s === "failed" ? "r" : s === "running" ? "b" : ""}">${esc(s)}</span>`;
const n = (v, d = 2) => v == null ? "–" : num(v, d);
const pc = v => v == null ? "–" : num(v * 100, 1) + "%";

function body(name, o) {
  if (!o) return "";
  if (name === "gather") return `<p class="hint">${["screens", "insiders", "calendar", "value"].map(k => `${esc(k)}: <b>${Array.isArray(o[k]) ? o[k].length : "–"}</b>`).join(" · ")} · research: <b>${o.research ? Object.keys(o.research).length : "–"}</b></p>`;
  if (name === "find") return `<p class="hint">Source: <b>${esc(o.source)}</b></p><div>${(o.candidates || []).map(t => `<span class="tag">${esc(t)}</span>`).join(" ")}</div>`;
  if (name === "strategy") return `<p class="hint">Rule <b>${esc(o.kind)}</b> on ${(o.markets || []).map(esc).join(", ")}</p><pre class="agpre">${esc(JSON.stringify(o.params, null, 1))}</pre>`;
  if (name === "backtest") { const m = o.metrics || {};
    return `<p class="hint"><b>${esc(o.name || o.kind)}</b> · ${esc(o.from)} → ${esc(o.to)} · ${o.qualifies ? `<span class="pos">qualifies</span>` : `<span class="neg">does not qualify</span>`}</p>
      <div class="mstats"><div class="stat"><div class="k">CAGR</div><div class="v">${pc(m.cagr)}</div></div><div class="stat"><div class="k">Sharpe</div><div class="v">${n(m.sharpe)}</div></div><div class="stat"><div class="k">Max drawdown</div><div class="v">${pc(m.maxdd)}</div></div><div class="stat"><div class="k">Turnover</div><div class="v">${n(m.turnover)}</div></div></div>
      <ul class="agul">${(o.checks || []).map(c => `<li>${esc(typeof c === "string" ? c : JSON.stringify(c))}</li>`).join("")}</ul>`; }
  if (name === "portfolio") { const a = o.analysis || {}, t = a.totals;
    return `<p><b>${esc(o.suggestion)}</b></p>${a.error ? `<p class="neg">${esc(a.error)}</p>` : ""}
      ${t ? `<p class="hint">Saved portfolio: value ${n(t.value, 0)} · beta-weighted ${n(t.bwd)} ${esc(t.bench)}</p>` : ""}
      <ul class="agul">${(a.hedges || []).map(h => `<li><b>${esc(h.title)}</b> ${esc(h.detail)}</li>`).join("")}</ul>
      <div>${(o.candidates || []).map(c => `<span class="tag">${esc(c)}</span>`).join(" ")}</div>`; }
  if (name === "live") { const b = o.batch || {};
    return `<p class="hint">Batch ${esc(b.id)} · mode <b>${esc(b.mode)}</b> · ${esc(b.why)}</p>
      <div class="tablewrap"><table class="grid"><thead><tr><th class="l">Symbol</th><th>Side</th><th>Units</th><th>Price</th><th>USD</th></tr></thead><tbody>
      ${(b.orders || []).map(x => `<tr><td class="l">${esc(x.sym)}</td><td>${esc(x.side)}${x.reduce ? " (reduce)" : ""}</td><td>${n(x.units, 4)}</td><td>${n(x.price)}</td><td>${n(x.usd, 0)}</td></tr>`).join("")}</tbody></table></div>
      ${o.decision ? `<p class="hint">Decision: <b>${esc(o.decision.status || JSON.stringify(o.decision))}</b></p>` : ""}`; }
  return "";
}

function render(r) {
  const wait = r.status === "awaiting_confirmation";
  $("#agOut").innerHTML = `<div class="card"><h3>Run ${esc(r.id)} ${tag(r.status)} <span class="muted">· ${esc(r.market)}</span></h3>
    ${r.error ? `<p class="neg">${esc(r.error)}</p>` : ""}
    <div class="agstages">${Object.keys(NAMES).map(k => { const s = r.stages[k] || {};
      return `<div class="agstage ${esc(s.status)}"><h4>${NAMES[k]} ${tag(s.status || "pending")}</h4>${s.error ? `<p class="neg">${esc(s.error)}</p>` : ""}${body(k, s.output)}</div>`; }).join("")}</div>
    ${wait ? `<p class="hint"><b>Nothing has been sent.</b> Orders are placed only when you press Confirm; Cancel rejects the batch.</p>
      <div class="btns"><button class="btn primary" id="agConfirm">Confirm and place orders</button><button class="btn" id="agCancel">Cancel</button></div>` : ""}</div>`;
  if (wait) { $("#agConfirm").onclick = () => decide("confirm"); $("#agCancel").onclick = () => decide("cancel"); }
}

async function decide(what) {          // the only place the confirm endpoint is called
  if (!RUN) return;
  $("#agConfirm").disabled = $("#agCancel").disabled = true;
  const r = await api("/api/agents/" + what, {id: RUN}).catch(e => ({error: String(e)})) || {error: "The app sent no answer."};
  if (!r.stages) { $("#agMsg").innerHTML = `<span class="neg">${esc(r.error)}</span>`; await poll(); return; }
  render(r);
}

function stop() { clearTimeout(TIMER); TIMER = null; }
async function poll() {
  stop();
  if (!RUN || !$("#tab-agents").classList.contains("active")) return;          // stop polling when the tab is left
  const r = await api("/api/agents/state?id=" + encodeURIComponent(RUN)).catch(e => ({error: String(e)})) || {error: "The app sent no answer."};
  if (!r.stages) { $("#agMsg").innerHTML = `<span class="neg">${esc(r.error)}</span>`; return; }          // a failed run carries .error and stages: render it
  render(r);
  if (!END.includes(r.status) && r.status !== "awaiting_confirmation") TIMER = setTimeout(poll, 1500);          // the run ended or waits for the person
}

$("#agStart").onclick = async () => {
  stop(); $("#agMsg").textContent = "Starting…"; $("#agStart").disabled = true;
  const r = await api("/api/agents/start", {market: $("#agMarket").value, goal: $("#agGoal").value, kind: "xsmom"}).catch(e => ({error: String(e)})) || {error: "The app sent no answer."};
  $("#agStart").disabled = false;
  if (!r.stages) { $("#agMsg").innerHTML = `<span class="neg">${esc(r.error)}</span>`; return; }
  $("#agMsg").textContent = ""; RUN = r.id; render(r); poll();
};
$("#agMarket").innerHTML = MARKETS.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join("");
window.AGENTSTAB = {show: () => { poll(); }, hide: stop};
})();
