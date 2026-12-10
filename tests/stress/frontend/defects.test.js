"use strict";
// One test per confirmed defect (FINDINGS.md). Each asserts the EXPECTED behaviour, so it fails today and is marked todo: the suite stays green
// while a defect is open. When a defect is fixed its test starts passing: remove `todo` then.
const test = require("node:test"), assert = require("node:assert/strict");
const {S} = require("./scenarios.js"), D = require("./defects.js"), {trial, problems, put} = require("./fuzz.js");

for (const d of D) {
  const name = `DEFECT-${String(d.id).padStart(2, "0")} ${d.script} ${d.fn}: ${d.input}`;
  test(name, {todo: `FINDINGS.md #${d.id}`}, async () => {
    const sc = S[d.scenario], [route, path] = d.at;
    const routes = Object.assign({}, sc.fixtures, {[route]: put(sc.fixtures[route], path, d.value)});
    const r = await trial({market: sc.market, routes, drive: sc.drive, files: sc.files, boot: {pre: sc.pre, lists: sc.lists}});
    const mine = problems(r).filter(p => d.match.test(p));
    assert.deepEqual(mine, [], `${d.script} ${d.fn}`);
  });
}
