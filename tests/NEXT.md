# To check next

Things the automated suites cannot reach. Tick them off by hand, on a computer with the real programs signed in.

Run first: `python3 -m unittest discover -s tests -t .`, `node tests/stress/frontend/index.js`, `bash tests/selfcheck.sh`.

## AI agents (need a signed-in agent)
- [ ] DoomAI: ask Claude Code a question with each model; the answer names figures from the scan and its web sources.
- [ ] DoomAI: "Run as task" and `@claude ...` start a task; it shows running, then done, and the report opens. Stop ends it.
- [ ] DoomAI with Codex and with OpenCode installed: both answer, and OpenCode cannot read a file (ask it to list the folder).
- [ ] Television chat, in a stock market and in DoomBot: "plot TQQQ and how it looks" puts a page with a price chart on
      Television, and the answer does not say it cannot plot. Same for a symbol that is in the scan.
- [ ] Television chat with an API key saved: the picker lists "API key" and that choice answers through the key.
- [ ] Globe: "where are flights stalled most" searches the web, names a source, flies there and turns on the flights layer.
- [ ] Globe: the picker's choice is the agent named in front of the answer.

## Layout
- [ ] Screens: the Filters arrow on the page and under the Screens tab both open and close it; the choice survives a reload.
- [ ] Left column on a phone-width window and with the keyboard only (Tab in, Escape out).
- [ ] Value on UK and India: the ticker lookup with Refresh and Chart.

## Live trader (never with real money first)
- [ ] Browser-extension wallet on Hyperliquid testnet: connect, approve the agent key, propose, approve a batch, flatten.

## Known and not fixed
- DoomBT is about 3 times slower on the point-in-time universe.
- Background tasks are forgotten when the app restarts.
- [ ] With the app running on real data: open every tab in every market and watch for the red "Page error" bar (the built-in browser could not reach the running app on 12 Dec, so this was only done on demo data).
