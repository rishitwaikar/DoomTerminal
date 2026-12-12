/* DoomAI tab (scanner/doomai.py): a chat with an AI command-line agent installed on this computer, with this market's last
   scan attached. Agents on the left, the conversation in the middle, background tasks on the right. Also the agent-and-model
   picker that Television and the globe share (window.DOOMAI.picker). */
(() => {
"use strict";
const {$, $$, api, esc, toast, MKT} = window.APP;
let AGENTS = null, APIKEY = "", PICK = "", BUSY = false, CLOCK = null, POLL = null, OPEN = {};
const KEY = "dd_doomai", KEY2 = "dd_ai_pick";
const QUICK = ["What stands out in this scan, and what would you check before acting on it?", "Which of the strongest names have news behind the move? Name your sources.",
  "Give me the bear case for the three strongest symbols."];
const get = k => { try { return localStorage.getItem(k) || ""; } catch { return ""; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
// Markdown, after escaping: bold, code, links to web pages only, headings and lists. Nothing the agent writes reaches the page as markup.
function md(text) {
  const lines = esc(text).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>').split("\n");
  let out = "", list = false;
  for (const raw of lines) {
    const l = raw.trim(), li = l.match(/^(?:[-*•]|\d+[.)])\s+(.*)/), h = l.match(/^#{1,4}\s+(.*)/);
    if (li) { if (!list) { out += "<ul>"; list = true; } out += `<li>${li[1]}</li>`; continue; }
    if (list) { out += "</ul>"; list = false; }
    if (h) out += `<h4>${h[1]}</h4>`; else if (l) out += `<p>${l}</p>`;
  }
  return out + (list ? "</ul>" : "");
}
async function load() {
  if (AGENTS) return;
  const r = await api("/api/doomai").catch(() => null);
  AGENTS = r && Array.isArray(r.agents) ? r.agents.filter(a => a && typeof a.id === "string" && Array.isArray(a.models)) : [];
  APIKEY = r && typeof r.key === "string" ? r.key : "";
  PICK = (AGENTS.find(a => a.installed && a.id === get(KEY)) || AGENTS.find(a => a.installed) || {}).id || "";
  return r;
}
// A <select> of every agent found on this computer with each of its models, plus the API key from Settings when one is saved.
// Its value is "agent|model", or "" for the API key. The choice is remembered and shared by the pages that use it.
async function picker(sel, withKey) {
  await load(); if (!sel) return;
  const opts = AGENTS.filter(a => a.installed).flatMap(a => a.models.map(m => `<option value="${esc(a.id + "|" + m)}">${esc(a.name + (m ? " · " + m : ""))}</option>`));
  if (withKey && APIKEY) opts.push(`<option value="">API key · ${esc(APIKEY)}</option>`);
  sel.innerHTML = opts.join("") || `<option value="" disabled selected>No AI found</option>`;
  const saved = get(KEY2); if ($$("option", sel).some(o => o.value === saved)) sel.value = saved;
  sel.onchange = () => put(KEY2, sel.value);
}
const choice = sel => { const [agent, model] = String((sel && sel.value) || "").split("|"); return {agent: agent || "", model: model || ""}; };

const agent = () => (AGENTS || []).find(a => a.id === PICK);
function rail() {
  const a = agent();
  $("#daAgents").innerHTML = (AGENTS || []).map(x => `<button type="button" class="da-agent${x.id === PICK ? " on" : ""}" data-agent="${esc(x.id)}"${x.installed ? "" : " disabled"} aria-pressed="${x.id === PICK}"
      title="${esc(x.installed ? x.note : "Not found on this computer")}"><b>${esc(x.name)}</b><small>${x.installed ? esc(x.note) : "not installed"}</small></button>`).join("");
  $$("#daAgents [data-agent]").forEach(b => b.onclick = () => { PICK = b.dataset.agent; put(KEY, PICK); rail(); });
  $("#daModel").innerHTML = a ? a.models.map(m => `<option value="${esc(m)}">${esc(m || "its own default")}</option>`).join("") : "";
  $("#daModel").hidden = !a || a.models.length < 2;
  $("#daNone").hidden = (AGENTS || []).some(x => x.installed);
  $("#daAsk").disabled = $("#daTask").disabled = !a || BUSY;
}
function bubble(cls, who, html) {
  const el = document.createElement("div"); el.className = "da-msg " + cls;
  el.innerHTML = `<span class="da-who">${esc(who)}</span><div class="da-text">${html}</div>`;
  const log = $("#daLog"); log.append(el); log.scrollTop = log.scrollHeight; $("#daEmpty").hidden = true;
  return el;
}
const named = q => { const m = q.match(/^@(\w+)\s+([\s\S]+)/), a = m && (AGENTS || []).find(x => x.installed && (x.id === m[1].toLowerCase() || x.name.toLowerCase().replace(/\s/g, "") === m[1].toLowerCase())); return a ? [a.id, m[2]] : null; };
async function ask(q) {
  q = (q || "").trim(); if (!q || BUSY || !agent()) return;
  const at = named(q); if (at) return task(at[1], at[0]);              // "@codex compare the rules" hands the job over as a task
  BUSY = true; rail(); bubble("me", "You", `<p>${esc(q)}</p>`); $("#daQ").value = "";
  const t0 = Date.now(), name = agent().name, wait = bubble("ai wait", name, "<p>Working…</p>");
  $("#daStop").hidden = false;
  CLOCK = setInterval(() => { $(".da-text", wait).innerHTML = `<p>Working… ${Math.round((Date.now() - t0) / 1000)} s (an answer with web search can take a minute or two)</p>`; }, 1000);
  const r = await api("/api/doomai", {what: "ask", q, agent: PICK, model: $("#daModel").value}).catch(e => ({error: String(e)})) || {error: "No answer came back."};
  clearInterval(CLOCK); BUSY = false; $("#daStop").hidden = true; wait.remove();
  bubble("ai" + (r.error ? " err" : ""), name + (r.seconds != null ? ` · ${r.seconds} s` : ""), r.error ? `<p>${esc(r.error)}</p>` : md(r.say || ""));
  if (r.error) $("#daQ").value = q;
  rail();
}
async function task(q, who) {
  q = (q || "").trim(); if (!q) return toast("Type the task first", 2500);
  const r = await api("/api/doomai", {what: "task", q, agent: who || PICK, model: who && who !== PICK ? "" : $("#daModel").value}).catch(e => ({error: String(e)})) || {};
  if (r.error) return toast(r.error, 6000);
  $("#daQ").value = ""; board(r.tasks); toast("Task started: it is on the right", 2500);
}
function board(list) {
  if (!Array.isArray(list) || !$("#daTasks")) return;
  $("#daTasks").innerHTML = list.map(t => { const id = esc(t.id), open = !!OPEN[t.id];
    return `<article class="da-task ${esc(t.status)}"><div class="da-thead"><span class="da-state">${esc(t.status)}</span><span>${esc(t.agent)} · ${esc(String(t.seconds))} s</span></div>
      <p class="da-tq">${esc(t.q)}</p>${t.status === "running" ? `<button type="button" class="btn sm" data-tstop="${id}">Stop</button>`
        : `<button type="button" class="btn sm" data-topen="${id}" aria-expanded="${open}">${open ? "Hide the report" : "Read the report"}</button>${open ? `<div class="da-text">${t.status === "done" ? md(t.say) : `<p>${esc(t.say)}</p>`}</div>` : ""}`}</article>`; }).join("")
    || `<p class="muted">No tasks yet. A task is a longer question an agent works on in the background while you carry on.</p>`;
  $$("#daTasks [data-tstop]").forEach(b => b.onclick = async () => board((await api("/api/doomai", {what: "task_stop", id: b.dataset.tstop}).catch(() => ({})) || {}).tasks));
  $$("#daTasks [data-topen]").forEach(b => b.onclick = () => { OPEN[b.dataset.topen] = !OPEN[b.dataset.topen]; board(list); });
  clearTimeout(POLL);
  if (list.some(t => t.status === "running") && $("#tab-doomai").classList.contains("active"))        // stops polling when the tab is left
    POLL = setTimeout(async () => board((await api("/api/doomai", {what: "tasks"}).catch(() => ({})) || {}).tasks || list), 3000);
}
async function show() {
  if (!$("#daQ")) {
    $("#daOut").innerHTML = `<div class="da-shell">
      <aside class="da-rail card" aria-label="Agents"><h3>Agents</h3><div id="daAgents" class="da-agents" role="group" aria-label="Agent"></div>
        <button type="button" class="btn sm" id="daNew" title="The agent is reminded of your last two questions; this makes it forget them and clears the chat">New chat</button>
        <p class="hint">Found on this computer. Each runs on the sign-in you already have for it: no API key.</p></aside>
      <section class="da-chat card" aria-label="Chat"><h3>DoomAI <span class="muted">· asked with ${esc(MKT.name)}'s last scan attached</span></h3>
        <p class="neg" id="daNone" hidden>No agent was found. DoomAI uses the command-line tools Claude Code, Codex or OpenCode on the sign-in you already have for them; install one, sign in to it once in a terminal, and reload this page.</p>
        <div id="daLog" class="da-log" aria-live="polite"><div id="daEmpty" class="da-empty"><p class="muted">Ask about this market, a symbol, or the news behind a move.</p>
          ${QUICK.map((q, i) => `<button type="button" data-quick="${i}">${esc(q)}</button>`).join("")}</div></div>
        <form id="daForm" class="da-ask"><textarea id="daQ" rows="2" maxlength="4000" placeholder="Message DoomAI. Start with @codex or @opencode to hand a job to another agent as a task." aria-label="Message"></textarea>
          <div class="da-row"><select id="daModel" aria-label="Model"></select><span class="da-gap"></span>
            <button class="btn" id="daTask" type="button" title="Hand this to the agent as a background task: the report appears on the right when it is done">Run as task</button>
            <button class="btn ghost" id="daStop" type="button" hidden>Stop</button><button class="btn primary" id="daAsk" type="submit">Send</button></div></form>
        <p class="hint" style="max-width:none">The agent runs in an empty folder, with no API key from this app, and is told the scan only: not your portfolio, positions or notes. It cannot place orders. Claude Code is given web search and nothing else; Codex can still read files on this computer.</p></section>
      <aside class="da-side card" aria-label="Tasks"><h3>Tasks <button type="button" class="btn sm" id="daClear" title="Remove the tasks that have finished">Clear finished</button></h3><div id="daTasks"></div></aside></div>`;
    $("#daForm").onsubmit = e => { e.preventDefault(); ask($("#daQ").value); };
    $("#daQ").onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask($("#daQ").value); } };
    $("#daTask").onclick = () => task($("#daQ").value);
    $("#daStop").onclick = () => api("/api/doomai", {what: "stop"}).catch(() => {});
    $("#daClear").onclick = async () => board((await api("/api/doomai", {what: "task_clear"}).catch(() => ({})) || {}).tasks);
    $("#daNew").onclick = async () => { await api("/api/doomai", {what: "new"}).catch(() => {}); $$("#daLog .da-msg").forEach(m => m.remove()); $("#daEmpty").hidden = false; };
    $$("#daOut [data-quick]").forEach(b => b.onclick = () => { $("#daQ").value = QUICK[+b.dataset.quick]; $("#daQ").focus(); });
  }
  const r = await load();
  rail(); board(r ? r.tasks || [] : (await api("/api/doomai", {what: "tasks"}).catch(() => ({})) || {}).tasks || []);
}
window.DOOMAI = {show, md, picker, choice};
})();
