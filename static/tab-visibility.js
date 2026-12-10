/* Shared tab visibility rules. Keep this file dependency-free for Node tests. */
(function (root) {
  "use strict";
  const isAgentsTabVisible = marketId => marketId === "bot";
  const resolveTab = (tab, marketId, defaultTab) => tab === "agents" && !isAgentsTabVisible(marketId) ? defaultTab : tab;
  const api = {isAgentsTabVisible, resolveTab};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TAB_VISIBILITY = api;
})(typeof window !== "undefined" ? window : globalThis);
