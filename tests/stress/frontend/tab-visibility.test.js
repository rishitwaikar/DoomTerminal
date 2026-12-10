"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {isAgentsTabVisible, resolveTab} = require("../../../static/tab-visibility.js");

test("AI Agents is visible only in DoomBot mode", () => {
  assert.equal(isAgentsTabVisible("bot"), true);
  for (const market of ["us", "crypto", "commodities", "forex", "uk", "india"]) {
    assert.equal(isAgentsTabVisible(market), false, `${market} hides AI Agents`);
  }
});

test("an active AI Agents tab falls back after switching away from DoomBot", () => {
  assert.equal(resolveTab("agents", "us", "screens"), "screens");
  assert.equal(resolveTab("agents", "crypto", "screens"), "screens");
});

test("a URL or saved AI Agents tab falls back under every non-DoomBot market", () => {
  for (const market of ["us", "crypto", "commodities", "forex", "uk", "india"]) {
    assert.equal(resolveTab("agents", market, "screens"), "screens", `${market} restores its default`);
  }
});

test("DoomBot keeps the AI Agents selection", () => {
  assert.equal(resolveTab("agents", "bot", "bbacktest"), "agents");
});
