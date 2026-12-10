"use strict";
// Offline fuzz helper: mutate a healthy fixture one field at a time, drive a tab, and report what a person would see go wrong.
const {bootApp} = require("./harness.js");
const XSS = '<i id="xss">';
const LONG = 1500;

function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
// every (path, replacement) pair: a missing field, null, hostile text, NaN / huge numbers, empty and very long lists
function* mutants(fx, path = []) {
  if (Array.isArray(fx)) {
    yield [path, "empty-list", []];
    if (fx.length) yield [path, "long-list", Array.from({length: LONG}, () => clone(fx[0]))];
    for (let i = 0; i < Math.min(fx.length, 1); i++) yield* mutants(fx[i], [...path, i]);
  } else if (fx && typeof fx === "object") {
    for (const k of Object.keys(fx)) {
      yield [[...path, k], "missing", undefined]; yield [[...path, k], "null", null];
      yield* mutants(fx[k], [...path, k]);
    }
  } else if (typeof fx === "number") {
    yield [path, "NaN", NaN]; yield [path, "Infinity", Infinity]; yield [path, "huge", 1e308]; yield [path, "negative-huge", -1e308]; yield [path, "string", "abc"];
  } else if (typeof fx === "string") {
    yield [path, "markup", XSS + fx]; yield [path, "empty-string", ""]; yield [path, "number", 7];
  }
}
function put(root, path, v) {
  if (!path.length) return v;
  const r = clone(root);
  let o = r; for (const k of path.slice(0, -1)) o = o[k];
  const last = path[path.length - 1]; if (v === undefined) delete o[last]; else o[last] = v; return r;
}
// what is wrong in the page after a run
function symptoms(env) {
  const out = [];
  for (const [sel, e] of Object.entries(env.els)) {
    for (const [what, s] of [["html", e.innerHTML], ["text", e.textContent]]) {
      if (typeof s !== "string" || !s) continue;
      const plain = s.replace(/<[^>]*>/g, " ");
      if (/\bundefined\b/.test(what === "html" ? s : s)) out.push(`'undefined' in ${sel} ${what}`);
      if (/\bNaN\b/.test(plain) || (what === "html" && /="[^"]*\bNaN\b/.test(s))) out.push(`'NaN' in ${sel} ${what}`);
      if (/\[object Object\]/.test(s)) out.push(`'[object Object]' in ${sel} ${what}`);
      if (what === "html" && s.includes(XSS)) out.push(`unescaped markup in ${sel}`);
      if (what === "text" && /\bNaN\b|\bundefined\b/.test(s) && sel === "#toast") out.push(`bad toast`);
    }
  }
  return [...new Set(out)];
}
async function trial({market, routes, drive, boot, files = []}) {
  const env = await bootApp({MKT: market, routes: Object.assign({"/api/settings": {profiles: {}, profile: "", ai_providers: {}, telegram: {}, tabs_off: []}}, routes), rows: [], storage: boot?.storage, lists: boot?.lists, theme: boot?.theme});
  const thrown = [];
  try { for (const f of files) env.runFile(f); await env.flush(); await boot?.pre?.(env); await drive(env); await env.flush(); } catch (e) { thrown.push(String(e && e.stack || e).split("\n").slice(0, 2).join(" | ")); }
  await env.flush();
  const res = {thrown, rejections: env.uncaught.map(e => String(e && e.stack || e).split("\n").slice(0, 2).join(" | ")), logged: env.errs.slice(), symptoms: symptoms(env), env};
  env.dispose();
  return res;
}
const problems = r => [...r.thrown.map(x => "threw " + x), ...r.rejections.map(x => "unhandled rejection " + x), ...r.logged.map(x => "console.error " + x), ...r.symptoms];

// Run baseline (must be clean) then every mutant. Returns [{route, path, kind, problem}], de-duplicated by problem text.
async function explore({market, fixtures, drive, only, files, pre, lists}) {
  const base = await trial({market, routes: fixtures, drive, files, boot: {pre, lists}});
  const found = [], baseProblems = problems(base);
  const seen = new Set(baseProblems);
  for (const route of Object.keys(fixtures)) {
    if (only && !only.includes(route)) continue;
    const top = [[[], "empty-object", {}], [[], "empty-list", []], [[], "null", null], [[], "text", "oops"], [[], "zero", 0], [[], "error-markup", {error: XSS}], [[], "network-error", new Error("down")]];
    for (const [path, kind, v] of [...top, ...mutants(fixtures[route])]) {
      const fx = Object.assign({}, fixtures, {[route]: put(fixtures[route], path, v)});
      const r = await trial({market, routes: fx, drive, files, boot: {pre, lists}});
      for (const p of problems(r)) if (!seen.has(p)) { seen.add(p); found.push({route, path: path.join("."), kind, problem: p}); }
    }
  }
  return {baseProblems, found};
}
module.exports = {explore, trial, problems, mutants, put, clone, XSS};
