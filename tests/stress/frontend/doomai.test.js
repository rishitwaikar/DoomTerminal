"use strict";
// DoomAI's answer renderer: whatever an agent (or a web page it read) writes must reach the page as text, never as markup.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const window = {APP: {$: () => null, $$: () => [], api: async () => ({}), esc, toast() {}, MKT: {name: "Test"}}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "..", "..", "static", "doomai.js"), "utf8"), {window, document: {}, localStorage: {}, setInterval() {}, clearInterval() {}});
const md = window.DOOMAI.md;

test("DoomAI: hostile answers come out as text", () => {
  const bad = ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '**<b onmouseover=alert(1)>x</b>**', '`<svg onload=alert(1)>`', '[x](javascript:alert(1))', '[x](data:text/html,<script>1</script>)',
    '[x](https://a.test/"onmouseover="alert(1))', '[x](https://a.test/\'><script>1</script>)', '# <iframe src=//evil>', '- <a href=javascript:1>y</a>', '[<img src=x>](https://ok.test)', "\u0000<x>", "]]>&lt;script&gt;"];
  for (const s of bad) {
    const out = md(s);
    assert.ok(!/<(?!\/?(?:p|b|code|ul|li|h4|a)\b)/i.test(out), `unexpected tag for ${s}: ${out}`);
    for (const tag of out.match(/<[^>]*>/g) || [])
      assert.ok(/^<\/?(?:p|b|code|ul|li|h4)>$|^<\/a>$|^<a href="https?:\/\/[^"<>\s]*" target="_blank" rel="noopener noreferrer">$/.test(tag), `unsafe tag ${tag} for ${s}`);
  }
});

test("DoomAI: ordinary markdown is kept", () => {
  assert.equal(md("**Up** on `NVDA`"), "<p><b>Up</b> on <code>NVDA</code></p>");
  assert.equal(md("- a\n- b\n\nSee [Reuters](https://www.reuters.com/x)."), '<ul><li>a</li><li>b</li></ul><p>See <a href="https://www.reuters.com/x" target="_blank" rel="noopener noreferrer">Reuters</a>.</p>');
  assert.equal(md("## Verdict\n1. one"), "<h4>Verdict</h4><ul><li>one</li></ul>");
});

test("DoomAI: odd input never throws and stays bounded", () => {
  for (const s of [null, undefined, 0, {}, [], "", "x".repeat(200000), "*".repeat(5000), "[".repeat(5000) + "](https://a.b)", "(".repeat(3000) + "a+".repeat(3000)]) {
    const t0 = Date.now(), out = md(s);
    assert.equal(typeof out, "string");
    assert.ok(Date.now() - t0 < 1500, "slow on " + String(s).slice(0, 20));
  }
});

test("DoomAI: the picker's value splits into an agent and a model, whatever it holds", () => {
  const c = window.DOOMAI.choice;
  assert.deepEqual({...c({value: "claude|opus"})}, {agent: "claude", model: "opus"});
  assert.deepEqual({...c({value: "codex|"})}, {agent: "codex", model: ""});
  for (const v of [null, undefined, {}, {value: ""}, {value: null}, {value: 5}]) assert.equal(c(v).agent.length >= 0, true);
  assert.deepEqual({...c({value: ""})}, {agent: "", model: ""});
});
