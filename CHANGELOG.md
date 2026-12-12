# Changelog

## v0.1.0 (2026-12-12)

DoomTerminal's first tagged release. What is new since the last push:

**AI without an API key**
- **DoomAI** tab (right after Notes): a chat with the AI command-line agents found on your computer (Claude Code, Codex,
  OpenCode), each on its own sign-in. Agents on the left, the conversation in the middle, background tasks on the right.
- Television, Notes and the globe use those agents too. Television and the globe have a picker for the agent and its model.
- Television's chat never reads your notes; Scanner and Internet are on by default. A symbol the scan does not hold
  (an ETF, or any symbol while in DoomBot) is fetched when you name it, so its chart is still drawn.
- The globe's agent now also gets the series logged daily and searches the web when the app's figures lack the answer.

**Layout**
- The tabs, market picker and scan buttons moved into a left column that slides away.
- Screens: chips, filter boxes and export buttons fold under a **Filters** arrow.
- Search is part of Value's ticker lookup. OpenBB, Portfolio and DoomAI can be hidden in Settings → Tabs.
- The AI Agents tab is gone.

**DoomBot**
- Backtests run best with an AI agent working in the project folder: link the folder to Claude Cowork (or open it with
  Claude Code, Codex or another agent that works inside a folder) and ask it to backtest. `docs/AGENT.md` is its guide.
- Flows tab: outside series logged daily (ships through chokepoints, aircraft, earthquakes, news volume, Treasury
  holders, central-bank gold, futures positioning), "What stands out", and God's Eye View as an optional globe.
- Backtests on a point-in-time universe, stability checks, combined rules and "Compare the rules".
- Live trader for Hyperliquid with guard rails, 1-5% of capital per trade, and a browser-extension wallet.

**Fixes**
- macOS: restarting from the page no longer crashes Python.
- GDELT requests are paced, so the news feed stops hitting its rate limit.

**Not yet tested with real accounts**: the browser-extension wallet, Codex and OpenCode as agents. See `tests/NEXT.md`.
