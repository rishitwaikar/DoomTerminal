"use strict";
// Stress sweeps over every tab script in static/: healthy baselines, mutated replies, long lists, themes, rapid switching, the AI Agents tab's
// visibility per market, the backtest tab without its Agents section, and the Live Trader batch Clear / Delete controls.
// Anything a known defect (defects.js) explains is left to defects.test.js; anything else fails here.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const {S, BOT, US, mk, LIVE, INFO, batch, active, press} = require("./scenarios.js");
const D = require("./defects.js"), {explore, trial, problems, mutants, put} = require("./fuzz.js");
const {bootApp} = require("./harness.js");
const STATIC = path.join(__dirname, "..", "..", "..", "static");
const known = p => D.some(d => d.match.test(p));
const OUT = {value: "#valOut", live: "#blOut", flows: "#bfRows", obb: "#obbRes", vol: "#volOut", tv: "#tvOff", options: "#dzBody", credit: "#crGauges", portfolio: "#pfOut", calendar: "#calInfo", insiders: "#insStatus"};
const run = (sc, o = {}) => trial({market: o.market || sc.market, routes: o.routes || sc.fixtures, drive: sc.drive, files: sc.files, boot: {pre: sc.pre, theme: o.theme, lists: sc.lists}});

test("every tab scenario draws something and raises nothing when the server is healthy", async () => {
  for (const [k, sc] of Object.entries(S)) {
    const r = await run(sc);
    assert.deepEqual(problems(r), [], k);
    if (k !== "portfolio") assert.ok((r.env.sel(OUT[k]).innerHTML || r.env.sel(OUT[k]).textContent || "").length > 0, `${k} drew into ${OUT[k]}`);
  }
});

test("mutated replies (missing, null, NaN, huge, long lists, markup, errors) produce only the known defects", async () => {
  for (const [k, sc] of Object.entries(S)) {
    const r = await explore({market: sc.market, fixtures: sc.fixtures, drive: sc.drive, files: sc.files, pre: sc.pre, lists: sc.lists});
    assert.deepEqual(r.found.filter(f => !known(f.problem)).map(f => `${k} ${f.route} ${f.path} ${f.kind}: ${f.problem}`), [], k);
  }
});

test("very long lists draw in bounded time on every tab", async () => {
  for (const [k, sc] of Object.entries(S)) {
    for (const route of Object.keys(sc.fixtures)) {
      for (const [p, kind, v] of mutants(sc.fixtures[route])) {
        if (kind !== "long-list") continue;
        const t0 = Date.now(), r = await run(sc, {routes: Object.assign({}, sc.fixtures, {[route]: put(sc.fixtures[route], p, v)})});
        assert.deepEqual(problems(r).filter(x => !known(x)), [], `${k} ${route} ${p.join(".")}`);
        assert.ok(Date.now() - t0 < 8000, `${k} ${route} ${p.join(".")} took ${Date.now() - t0} ms`);
      }
    }
  }
});

test("every theme in settings: every tab scenario still runs", async () => {
  for (const theme of ["evil", "doomterminal", "desk", "no-such-theme", undefined]) {
    for (const [k, sc] of Object.entries(S)) assert.deepEqual(problems(await run(sc, {theme})), [], `${theme} ${k}`);
  }
});

test("the theme picker shows the saved theme, falls back to evil, and saving one reloads the page", async () => {
  for (const [theme, shown] of [["evil", "evil"], ["doomterminal", "doomterminal"], ["desk", "desk"], [undefined, "evil"]]) {
    const env = await bootApp({MKT: mk({}), theme}); let reloads = 0; env.ctx.location.reload = () => reloads++;
    assert.equal(env.sel("#s_theme").value, shown); assert.deepEqual(env.errs, []); assert.deepEqual(env.uncaught, []);
    env.sel("#s_theme").onchange({target: {value: "desk"}}); assert.equal(env.store.get("dd_theme"), "desk"); assert.equal(reloads, 1); env.dispose();
  }
});

const MARKETS = ["us", "uk", "india", "crypto", "commodities", "forex", "bot"];

// ---- Backtest tab without the Agents section ----
test("the backtest tab has no Agents section in the page or in what bot.js draws and fetches", async () => {
  const html = fs.readFileSync(path.join(STATIC, "index.html"), "utf8"), m = html.match(/<section id="tab-bbacktest"[\s\S]*?<\/section>/);
  assert.ok(m, "backtest section exists"); assert.doesNotMatch(m[0], /agent/i);
  assert.doesNotMatch(fs.readFileSync(path.join(STATIC, "bot.js"), "utf8"), /\/api\/agents|\/api\/bot\/lab|bagents|#bnAgents/i);
  const env = await bootApp({MKT: BOT, routes: {"/api/bot/info": Object.assign({}, INFO, {history: {running: false, have: [], years: 10, done: 0, total: 0}, doombt: {ranges: {}}, nautilus: {installed: false}}), "/api/bot/doombt": {running: false, result: null}}});
  env.runFile("bot.js"); await env.flush(); await env.ctx.window.BOT.show("bbacktest"); await env.flush();
  for (const id of ["#bxOut", "#bbOut", "#bnOut", "#botCfg"]) assert.doesNotMatch(env.sel(id).innerHTML, /agent/i, id);
  assert.ok(!env.fetchLog.some(([p]) => /agents|\/lab/.test(p)), "no agents or lab request"); assert.deepEqual(env.errs.concat(env.uncaught.map(String)), []); env.dispose();
});

// ---- Live Trader: batch Clear and Delete ----
const EVIL = '"><i id="xss">';
const buttons = (env, attr) => { const cache = {}; return () => [...env.sel("#blOut").innerHTML.matchAll(new RegExp(`data-${attr}="([^"]*)"`, "g"))].map(m => cache[m[1]] ||= {dataset: {[attr.replace(/-(\w)/g, (_, c) => c.toUpperCase())]: m[1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&amp;/g, "&")}, onclick: null}); };
async function liveEnv(batches, post = {}) {
  const env = await bootApp({MKT: BOT, lists: {}, routes: {"/api/bot/info": INFO, "/api/bot/lab": {runs: []}, "/api/live": (p, o) => o && o.method ? (post.reply ?? {}) : Object.assign({}, LIVE, {batches})}});
  env.sel("#blKind").value = "zscore"; env.sel("#blMode").value = "paper"; active(env, "#tab-blive");
  const lists = env.reg.lists, orig = env.reg.list;
  env.reg.list = s => { const m = s.match(/^#blOut \[data-(clear-batch|delete-batch|ok|no)\]$/); if (m) return (lists[s] ||= buttons(env, m[1]))(); return orig(s); };
  env.runFile("live.js"); env.ctx.window.LIVE.show(); await env.flush(); return env;
}
const live = (env, attr) => env.reg.list(`#blOut [data-${attr}]`);
const posts = env => env.fetchLog.filter(([, o]) => o && o.method === "POST").map(([, o]) => JSON.parse(o.body));
const STATUSES = ["waiting", "approved", "sent", "filled", "failed", "rejected", "expired"];
test("Live Trader: every batch, in every status, has a Clear and a Delete button", async () => {
  const env = await liveEnv(STATUSES.map((s, i) => batch("b" + i, s))), html = env.sel("#blOut").innerHTML;
  assert.equal((html.match(/data-clear-batch=/g) || []).length, STATUSES.length); assert.equal((html.match(/data-delete-batch=/g) || []).length, STATUSES.length);
  assert.deepEqual(env.errs.concat(env.uncaught.map(String)), []); env.dispose();
});
test("Live Trader: Clear and Delete ask first, send one clear_batch / delete_batch with the batch id, and send nothing when declined", async () => {
  const env = await liveEnv([batch("b1", "filled"), batch("b2", "waiting")]);
  for (const [attr, what] of [["clear-batch", "clear_batch"], ["delete-batch", "delete_batch"]]) {
    const b = live(env, attr); assert.equal(b.length, 2);
    env.ctx.window.confirm = () => false; await b[1].onclick(); await env.flush(); assert.deepEqual(posts(env).filter(x => x.what === what), [], "declined: nothing sent");
    env.ctx.window.confirm = () => true; await b[1].onclick(); await env.flush(); assert.deepEqual(posts(env).filter(x => x.what === what), [{what, id: "b2"}]);
  }
  assert.deepEqual(env.errs.concat(env.uncaught.map(String)), []); env.dispose();
});
test("Live Trader: a batch id with markup is escaped in the buttons and sent back unchanged", async () => {
  const env = await liveEnv([batch(EVIL, "filled")]);
  assert.ok(!env.sel("#blOut").innerHTML.includes(EVIL), "raw id not in the page"); await live(env, "delete-batch")[0].onclick(); await env.flush();
  assert.deepEqual(posts(env).filter(x => x.what === "delete_batch"), [{what: "delete_batch", id: EVIL}]); env.dispose();
});
test("Live Trader: an error reply to Clear or Delete is toasted, not thrown; an empty list afterwards draws with no Batches card", async () => {
  const env = await liveEnv([batch("b1", "filled")], {reply: {error: "Batch is waiting: reject it first"}});
  await live(env, "clear-batch")[0].onclick(); await env.flush(); assert.match(env.sel("#toast").textContent, /reject it first/);
  await env.flush(); const env2 = await liveEnv([]); assert.doesNotMatch(env2.sel("#blOut").innerHTML, /Batches/); assert.deepEqual(env.errs.concat(env.uncaught.map(String), env2.errs, env2.uncaught.map(String)), []); env.dispose(); env2.dispose();
});
test("Live Trader: 40 rapid presses and a 3000-batch list stay responsive without unhandled errors", async () => {
  const env = await liveEnv(Array.from({length: 3000}, (_, i) => batch("b" + i, STATUSES[i % 7])));
  const b = live(env, "clear-batch"); assert.equal(b.length, 3000);
  const t0 = Date.now(); for (let i = 0; i < 40; i++) b[i].onclick(); await env.flush(); assert.ok(Date.now() - t0 < 8000);
  assert.equal(posts(env).filter(x => x.what === "clear_batch").length, 40); assert.deepEqual(env.errs.concat(env.uncaught.map(String)), []); env.dispose();
});
test("Live Trader: a cleared batch (no orders) and orders with NaN or huge amounts print no 'NaN' or 'undefined'", async () => {
  const empty = batch("c1", "filled"); empty.orders = []; const big = batch("c2", "filled"); big.orders[0].usd = 1e308; big.orders[0].units = 1e308;
  const env = await liveEnv([empty, big]); const html = env.sel("#blOut").innerHTML.replace(/<[^>]*>/g, " ");
  assert.doesNotMatch(html, /\bNaN\b|\bundefined\b/); assert.deepEqual(env.errs.concat(env.uncaught.map(String)), []); env.dispose();
});

// ---- rapid switching ----
test("2000 rapid tab switches across every tab, with every script loaded, leave no errors and few timers", async () => {
  const env = await bootApp({MKT: BOT, routes: Object.assign({}, ...Object.values(S).map(s => s.fixtures), {"/api/bot/info": INFO, "/api/bot/doombt": {running: false, result: null}, "/api/bot/lab": {runs: []}})});
  for (const f of ["bot.js", "live.js", "flows.js", "value.js", "obb.js", "vol.js", "tv.js", "options.js", "deschart.js"]) { try { env.runFile(f); } catch (e) { assert.fail(f + " " + e); } }
  const tabs = ["screens", "market", "insiders", "credit", "portfolio", "calendar", "bbacktest", "blive", "bflows", "value", "obb", "vol", "tv", "settings"];
  for (let i = 0; i < 2000; i++) env.ctx.window.showTab(tabs[i % tabs.length]);
  await env.flush(); assert.deepEqual(env.uncaught.map(String), []); assert.ok(env.timers.size < 40, "timers " + env.timers.size); env.dispose();
});
test("50 rapid market switches send 50 requests and never throw; an error reply with markup is shown as text", async () => {
  const env = await bootApp({MKT: US, routes: {"/api/market": {error: '<i id="xss">'}}});
  for (let i = 0; i < 50; i++) await env.sel("#marketSel").onchange({target: {value: MARKETS[i % 7]}});
  await env.flush(); assert.equal(env.fetchLog.filter(([p]) => p === "/api/market").length, 50); assert.deepEqual(env.uncaught.map(String), []); assert.ok(!env.sel("#toast").innerHTML.includes("<i")); env.dispose();
});

// ---- coverage: every script under static/ loads, and the scenarios above exercise it ----
const COVERED = {"app.js": "every test (bootApp)", "bot.js": "bot.test.js + backtest test", "deschart.js": "options", "doomai.js": "doomai.test.js", "flows.js": "flows", "live.js": "live + batch tests", "obb.js": "obb, vol", "options.js": "options", "side.js": "this test (it only moves elements)", "tv.js": "tv", "value.js": "value", "vol.js": "vol"};
test("every script under static/ is loaded by the suite", async () => {
  const files = fs.readdirSync(STATIC).filter(f => f.endsWith(".js")).sort();
  assert.deepEqual(files, Object.keys(COVERED).sort(), "a script was added or removed under static/: give it a stress test");
  for (const f of files) { const env = await bootApp({MKT: BOT, routes: {"/api/bot/info": INFO}}); if (f !== "app.js") env.runFile(f); await env.flush(); assert.deepEqual(env.uncaught.map(String), [], f); env.dispose(); }
});
