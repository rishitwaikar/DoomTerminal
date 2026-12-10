# Front-end stress findings

Offline suite: `node --test tests/stress/frontend` (Node 22+; no browser, no server, no network, no dependency). It loads each script under `static/` into a `node:vm` sandbox with a stub document, window, storage and fetch (`harness.js`), drives each tab with healthy, empty, null, missing, NaN, huge, very long, markup-carrying and failing replies (`fuzz.js`, `scenarios.js`), and flags: a thrown exception, an unhandled rejection, 'undefined' / 'NaN' / '[object Object]' in the page, and response text that reaches the page as raw HTML.

All 41 defects are now **fixed** under `static/` (none was intended behaviour, none needs a back-end change). Every defect below has one test in `defects.test.js` named `DEFECT-NN ...`. Each test asserts the *expected* behaviour and now passes; the `todo` marks are removed.

Latest run: 171 tests, 171 pass, 0 fail, 0 todo.

## Not a page defect, but it broke the existing tests

`static/app.js` now calls `window.TAB_VISIBILITY` (from the new `static/tab-visibility.js`), which the old harness never loaded, so every app.js test failed with `Cannot read properties of undefined (reading 'resolveTab')`. `harness.js` now loads `tab-visibility.js` before `app.js`; the existing tests pass again.

## Defects

| # | Script | Function | Input | Observed | Expected | Test | Status |
|---|---|---|---|---|---|---|---|
| 1 | `static/value.js` | `load` | /api/value answers {} (no rows, median, checks or sample) | TypeError (reading 'map' / 'join' / 'pe' / 'length') escapes as an unhandled rejection; the tab keeps the old table or nothing | a readable message in #valMsg and no exception | `defects.test.js`: DEFECT-01 | **fixed**: `static/value.js` `load` |
| 2 | `static/value.js` | `load` | /api/value answers null | TypeError: Cannot read properties of null (reading 'error') escapes as an unhandled rejection | a readable message in #valMsg and no exception | `defects.test.js`: DEFECT-02 | **fixed**: `static/value.js` `load` |
| 3 | `static/value.js` | `load (row tooltip)` | /api/value row without the 'why' list | TypeError reading 'join' of undefined aborts the whole table | that row's tooltip reads 'No check passed' and the table is drawn | `defects.test.js`: DEFECT-03 | **fixed**: `static/value.js` `load (row tooltip)` |
| 4 | `static/value.js` | `load (Checks cell)` | /api/value row with 'known' > 0 and 'passed' missing (or NaN) | the Checks cell prints 'undefined / 6' (or 'NaN / 6') | a dash | `defects.test.js`: DEFECT-04 | **fixed**: `static/value.js` `load (Checks cell)` |
| 5 | `static/value.js` | `runScreen` | /api/value/screen answers {} or null | TypeError thrown out of the Screen button handler; the 'Screening…' message stays | a readable message in #vsMsg and no exception | `defects.test.js`: DEFECT-05 | **fixed**: `static/value.js` `runScreen` |
| 6 | `static/value.js` | `runScreen` | /api/value/screen without 'count' (or count NaN) | the summary line reads 'p: undefined of 10 stocks passed.' | a dash or zero, never 'undefined' or 'NaN' | `defects.test.js`: DEFECT-06 | **fixed**: `static/value.js` `runScreen` |
| 7 | `static/value.js` | `lookup` | /api/value/analyze answers null | TypeError reading 'error' of null as an unhandled rejection; 'Loading…' is left in #vlMsg | a readable message in #vlOut and no exception | `defects.test.js`: DEFECT-07 | **fixed**: `static/value.js` `lookup` |
| 8 | `static/value.js` | `cashFlowCard` | cash_flow.annual.years[0] is NaN (a statement year that did not parse) | the table row label reads NaN | a dash | `defects.test.js`: DEFECT-08 | **fixed**: `static/value.js` `cashFlowCard` |
| 9 | `static/live.js` | `draw` | /api/live without sheet (same for state, config, batches, limits, log, or sheet.problems / sheet.rows / batches[].orders null) | TypeError (reading 'rows', 'halted', 'mode', 'filter', 'map', 'length' ...) escapes as an unhandled rejection and the page stays blank or stale | a readable notice and no exception; the poll continues | `defects.test.js`: DEFECT-09 | **fixed**: `static/live.js` `draw` |
| 10 | `static/live.js` | `draw` | /api/bot/info without 'kinds' (or 'markets'): bot.js repairs these, live.js does not | TypeError reading 'map' / 'filter' as an unhandled rejection; the Live trader tab never draws | the settings card is drawn with no rules listed, or a readable message | `defects.test.js`: DEFECT-10 | **fixed**: `static/live.js` `draw` |
| 11 | `static/live.js` | `draw (order sheet side)` | sheet.rows[0].side is the text <i id="xss">BUY | the text is placed in the order sheet as raw HTML (the tag becomes an element) | escaped, as every other field of this table is | `defects.test.js`: DEFECT-11 | **fixed**: `static/live.js` `draw` |
| 12 | `static/live.js` | `draw (guard-rail inputs, stats)` | config.capital NaN (or config.max_orders_day missing, or a number in config.params NaN) | 'NaN' in the guard-rail and rule-setting fields (missing max_orders_day: 'limit undefined' in the Orders today stat) | a dash or blank field, never 'NaN' / 'undefined' | `defects.test.js`: DEFECT-12 | **fixed**: `static/live.js` `draw (guard-rail inputs, stats)` |
| 13 | `static/flows.js` | `draw / drawGlobe` | /api/flows answers {} or an {error} object without the 'globe' key | TypeError reading 'cloned' / 'starting' of undefined as an unhandled rejection; the redraw timer is never set so the tab stops refreshing | an error line and the redraw timer still set | `defects.test.js`: DEFECT-13 | **fixed**: `static/flows.js` `draw` |
| 14 | `static/flows.js` | `drawSeries` | /api/flows without 'feeds' (same for 'series', or series[0].name missing) | TypeError reading 'map' / 'filter' / 'includes' as an unhandled rejection | 'No series yet.' and an empty feed list | `defects.test.js`: DEFECT-14 | **fixed**: `static/flows.js` `drawSeries` |
| 15 | `static/flows.js` | `drawSeries` | series[0].points NaN | 'NaN readings' in the Covers column | a dash | `defects.test.js`: DEFECT-15 | **fixed**: `static/flows.js` `drawSeries` |
| 16 | `static/flows.js` | `drawSeries (layer buttons, news list)` | a layer without a title (same for 'news' missing) | TypeError reading 'split' of undefined / Object.entries(undefined) as an unhandled rejection | that layer is skipped; no news searches listed | `defects.test.js`: DEFECT-16 | **fixed**: `static/flows.js` `drawSeries (layer buttons, news list)` |
| 17 | `static/obb.js` | `show / draw` | /api/obb/catalog answers {} (no groups, featured or total), or null | TypeError out of OBBTAB.show(), so showTab('obb') throws | a readable message in #obbOut | `defects.test.js`: DEFECT-17 | **fixed**: `static/obb.js` `show / draw` |
| 18 | `static/obb.js` | `fill / draw` | a catalog group without 'commands' (or an empty groups list) | TypeError reading 'length' / 'commands' of undefined | the group is listed with 0 commands | `defects.test.js`: DEFECT-18 | **fixed**: `static/obb.js` `fill / draw` |
| 19 | `static/obb.js` | `draw (header)` | catalog.total NaN (missing: TypeError reading toLocaleString) | 'NaN commands from 1 sources' | a count taken from the groups, or a dash | `defects.test.js`: DEFECT-19 | **fixed**: `static/obb.js` `draw (header)` |
| 20 | `static/obb.js` | `pick` | /api/obb/describe answers {} (no params) or null, or a param without 'choices' | TypeError reading 'map' / 'length' / 'error'; the form is not drawn and the Run button is never wired | a toast with a readable message | `defects.test.js`: DEFECT-20 | **fixed**: `static/obb.js` `pick` |
| 21 | `static/vol.js` | `load` | /api/options answers null (same for an expiry without 'rows') | TypeError reading 'exps' of null as an unhandled rejection; 'Reading the option chains…' stays and the Go button stays disabled | an error card and the button re-enabled | `defects.test.js`: DEFECT-21 | **fixed**: `static/vol.js` `load` |
| 22 | `static/vol.js` | `load (expiry labels)` | exps[0].dte missing or NaN | 'undefined' / 'NaN' appears in the page (the term-structure axis label) | that expiry is skipped | `defects.test.js`: DEFECT-22 | **fixed**: `static/vol.js` `load (expiry labels)` |
| 23 | `static/vol.js` | `loadMap` | /api/volmap answers {} or null, rows null, or a row without 't' | TypeError reading 'length' / 'rows' / 'replace' as an unhandled rejection; the map card is never drawn | 'The volatility map needs a scan first.' | `defects.test.js`: DEFECT-23 | **fixed**: `static/vol.js` `loadMap` |
| 24 | `static/vol.js` | `loadMap (sector heading)` | a map row without 'sector' | a group headed 'undefined' | a group headed 'Other' | `defects.test.js`: DEFECT-24 | **fixed**: `static/vol.js` `loadMap (sector heading)` |
| 25 | `static/tv.js` | `show (and app.js tvState)` | /api/television answers null | TypeError reading 'healthy' of null out of TVTAB.show() and out of app.js tvState() | treated like an unreachable Television | `defects.test.js`: DEFECT-25 | **fixed**: `static/tv.js` `show`, `ask`; `static/app.js` `tvState` |
| 26 | `static/tv.js` | `ask` | /api/notes/ask answers null | TypeError reading 'error' of null out of the Ask handler; the Ask button stays disabled for good | an Assistant error line and the button re-enabled | `defects.test.js`: DEFECT-26 | **fixed**: `static/tv.js` `ask` |
| 27 | `static/app.js` | `loadCredit` | /api/credit answers null | TypeError reading 'demo' of null as an unhandled rejection | 'Failed: ...' in #crMsg | `defects.test.js`: DEFECT-27 | **fixed**: `static/app.js` `loadCredit` |
| 28 | `static/app.js` | `loadCredit (gauge bar)` | gauges[0].pct NaN | 'Higher than NaN% of days' and style="width:NaN%" | the percentile line and bar omitted | `defects.test.js`: DEFECT-28 | **fixed**: `static/app.js` `loadCredit (gauge bar)` |
| 29 | `static/app.js` | `loadPortfolio / pfShow` | /api/portfolio answers null (a network error rejects the same way) | TypeError reading 'positions' of null as an unhandled rejection; the tab stays empty with no message | a readable message on the tab | `defects.test.js`: DEFECT-29 | **fixed**: `static/app.js` `loadPortfolio`, `pfSave` handler |
| 30 | `static/app.js` | `loadCalendar` | /api/events without 'verified' | #calInfo reads 'official dates checked undefined' | the line without the date | `defects.test.js`: DEFECT-30 | **fixed**: `static/app.js` `loadCalendar` |
| 31 | `static/app.js` | `loadInsiders` | /api/insiders answers null | TypeError reading 'status' of null as an unhandled rejection after 'Loading…' was shown | 'Couldn't load insider data' in #insStatus | `defects.test.js`: DEFECT-31 | **fixed**: `static/app.js` `loadInsiders` |
| 32 | `static/options.js` | `fetchT / load` | /api/options answers null | TypeError reading 'error' of null; 'Loading SPY…' stays in #dzMsg | a readable message in #dzMsg | `defects.test.js`: DEFECT-32 | **fixed**: `static/options.js` `fetchT / load` |
| 33 | `static/options.js` | `pageDes / applyTpl / nearest` | an expiry with no 'rows' (null, or an empty list) | TypeError reading 'filter' / 'k' of undefined while drawing the position designer | 'No option chain' card | `defects.test.js`: DEFECT-33 | **fixed**: `static/options.js` `fetchT` (drops expiries without rows) |
| 34 | `static/options.js` | `pageDes / legs table` | exps[0].exp is <i id="xss">2030-01-01 (missing: 'undefined') | the expiry is put into <option value> and cell text without escaping | escaped, or the expiry skipped | `defects.test.js`: DEFECT-34 | **fixed**: `static/options.js` `fetchT`, `pageDes` (escapes the expiry) |
| 35 | `static/options.js` | `legs table` | a chain row with strike NaN | 'NaN' as a strike option in the legs table | that row skipped | `defects.test.js`: DEFECT-35 | **fixed**: `static/options.js` `fetchT` (drops NaN strikes) |
| 36 | `static/agents.js` | `$('#agStart').onclick / poll / decide` | /api/agents/start, /api/agents/state or /api/agents/confirm answers null (the code only guards a missing 'stages', and the .catch only covers a rejected fetch) | TypeError reading 'stages' of null thrown out of the Start button (Start stays disabled, 'Starting…' stays), out of poll() and out of decide() (Confirm and Cancel stay disabled) | the readable error line in #agMsg and the buttons enabled again | `defects.test.js`: DEFECT-36 | **fixed**: `static/agents.js` Start handler, `poll`, `decide` |
| 37 | `static/live.js` | `draw` | /api/bot/info request fails (network error) while the Live trader tab opens: `INFO = await api(...)` has no catch | unhandled rejection; the tab never draws and is not retried until the next 5-second poll fails the same way | a readable message in #blOut | `defects.test.js`: DEFECT-37 | **fixed**: `static/live.js` `draw` |
| 38 | `static/live.js` | `draw` | /api/live with config.params missing | TypeError: Cannot convert undefined or null to object (Object.keys) as an unhandled rejection | no rule settings listed | `defects.test.js`: DEFECT-38 | **fixed**: `static/live.js` `draw` |
| 39 | `static/obb.js` | `pick / run` | /api/obb/describe with a param that has no 'name' | pressing Run toasts 'Fill in "undefined" first' and the field is wired to data-a="undefined" | the nameless param is left out of the form | `defects.test.js`: DEFECT-39 | **fixed**: `static/obb.js` `pick` |
| 40 | `static/obb.js` | `result` | /api/obb/run reply without 'args' (the header builds Object.keys(r.args)) | TypeError: Cannot convert undefined or null to object out of the Run handler; no result is drawn | the result drawn without the argument list | `defects.test.js`: DEFECT-40 | **fixed**: `static/obb.js` `result` |
| 41 | `static/obb.js` | `result (header)` | /api/obb/run reply with total NaN (missing: TypeError reading toLocaleString) | 'NaN rows' in the result header | the number of rows returned | `defects.test.js`: DEFECT-41 | **fixed**: `static/obb.js` `result (header)` |

Common cause: the tab scripts trust the shape of the server's reply (`r.rows.map`, `v.sheet.rows`, `CAT.groups.filter` ...) and only guard against a rejected fetch, not against `null`, `{}` or a missing field. `bot.js` and the screens in `app.js` already repair their replies and survive the same inputs.

## Checked and clean (no defect)

- AI Agents (`agents.js`): every field of a healthy run replaced by missing, null, NaN, huge, long, markup text: no exception, no 'undefined'/'NaN', all text escaped. The one exception is a `null` reply (#36).
- AI Agents tab visibility: the button and panel are hidden under US, UK, India, Crypto, Commodities and Forex, even when a market's tab list names `agents`, and shown under Doombot; opening it elsewhere falls back and never starts the poll.
- Backtest tab: no Agents section in `index.html` or `bot.js`, and no `/api/agents` or `/api/bot/lab` request while it opens.
- Live Trader Clear / Delete: both buttons on every batch in every status; confirm declined sends nothing; confirm accepted sends one `clear_batch` / `delete_batch` with the id; ids with markup are escaped; error replies are toasted; 40 rapid presses and 3000 batches are fine.
- Every theme (evil, doomterminal, desk, an unknown value, none): all tab scenarios run clean; the picker shows the saved theme and reloads on change.
- 2000 rapid tab switches across all tabs with every script loaded, and 50 rapid market switches: no errors, bounded timers.
- Huge and infinite numbers and 1500-item lists on every tab: no defect beyond the above, each draw under 8 s.

## Coverage

| Script | Exercised by |
|---|---|
| `static/app.js` | every test (boot); `app.test.js`; credit, portfolio, calendar, insiders scenarios; theme, visibility, market-switch tests |
| `static/bot.js` | `bot.test.js`; backtest-without-Agents test; rapid tab switching |
| `static/live.js` | live scenario; batch Clear/Delete tests |
| `static/agents.js` | agents scenario; visibility under all 7 markets |
| `static/value.js` | value scenario (Value tab, US market, with ticker lookup and screen) |
| `static/flows.js` | flows scenario |
| `static/obb.js` | obb scenario |
| `static/vol.js` | vol scenario |
| `static/tv.js` | tv scenario |
| `static/options.js` | options scenario |
| `static/deschart.js` | options scenario (candles under the designer) |
| `static/tab-visibility.js` | `tab-visibility.test.js`; visibility tests |

`every script under static/ is loaded by the suite` fails if a script is added to `static/` without being listed here.

## Not covered

- A real browser: layout, canvas pixels, real `<select>` behaviour and CSS (the stub `select.value` is set by the tests). A pass through the running terminal by a person would add to this suite.
- Back-end behaviour (the stale-prices error and the Value tab float error are Python-side and tested under `tests/`).
