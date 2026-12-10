# UI suggestions for DoomTerminal

Suggestions for the browser front end (the "terminal" UI served by `app.py`). Nothing here is implemented; this file is the input for the UI and theme tasks.

**Read:** `static/index.html`, `static/app.js` (all of it), `static/value.js`, `static/style.css`, `static/evilcharts.css`, `static/doomterminal.css`, and the layout rules in `static/options.css`. Line numbers refer to those files as they are in this worktree. Each suggestion gives the tab or component, the problem seen in the code, and the proposed change. Nothing was run in a browser, so measurements (widths, heights, overlaps) are read from CSS, not observed.

Components named here all exist in the front end. Where a change would need a new element, it is described as a rearrangement of existing ones.

---

## Navigation and tab layout

### S1. Tab bar: 18 flat tabs with no grouping
- **Where:** tab strip, `index.html:62-81`; `.tabs` in `style.css:62-67`.
- **Problem:** 18 buttons sit in one horizontally scrolling row. Nothing groups them, and nothing shows that more tabs exist off to the right. The order mixes market data (Screens, Market), stock research (Search, Insiders, Value, Credit), trading (Portfolio, Options), agent and bot tabs (Backtest, Live trader, Flows), tools (Television, Notes, OpenBB) and Settings.
- **Change:** Group the tabs under labelled sections: Markets, Stocks, Agents, Tools, and Settings pinned last. At 1100px and wider, show the groups as a left rail. Below 900px, keep the top bar and add a "More" menu for the overflow. Keep every `data-tab` id, so `showTab` (`app.js:66-82`) keeps working.

### S2. Two tabs are labelled "Screens"
- **Where:** `index.html:65` (`data-tab="screens"`) and `index.html:68` (`data-tab="bscreens"`).
- **Problem:** The bot market's screens tab carries the same visible label as the stock Screens tab. On the bot market the two are indistinguishable in the bar.
- **Change:** Label the bot one "Bot screens" (or "DoomBot screens"). When S1 is done, put it inside the Agents group, which removes the clash.

### S3. Sticky offsets are hard-coded and break when the header grows
- **Where:** `style.css:63` (`.tabs { top:57px }`), `evilcharts.css:45` (`top:72px !important`), `style.css:173` (`.top{position:static}.tabs{top:0}` below 760px).
- **Problem:** The header holds the scan progress block (`index.html:53`), which appears inside `.top` during a scan. The header's height then changes, and the fixed `top` value no longer matches it. The tab bar can overlap the header or leave a gap. The two themes also use different hard-coded values.
- **Change:** Measure the header with a ResizeObserver and write its height into a CSS variable (for example `--header-h`), then use that variable for `.tabs { top }` in both themes. Or wrap the header and tab bar in one sticky element, so only one offset exists.

### S4. Notes leaves the app and reloads the page
- **Where:** `index.html:64` (`data-href="/notes"`) and `app.js:65` (`location.href = b.dataset.href`).
- **Problem:** Notes is the only tab that navigates to another page. It loses the current tab, the filters and the scroll position, and Back has to be used to return. Television, by contrast, opens inside the page (`tv.js`, an iframe in `index.html:144`).
- **Change:** Load Notes into the tab area the same way Television is, or at minimum open it with `target="_blank"` and say so in the tooltip.

### S5. Tab buttons are not fully exposed to assistive technology
- **Where:** `index.html:62-81`; `showTab` in `app.js:66-70`.
- **Problem:** `role="tab"` is on 11 of the 18 buttons. Notes, Options, Volatility, Portfolio, OpenBB, Search and Settings have none. `showTab` toggles only the `active` class and never sets `aria-selected`. Panels have no `role="tabpanel"`, and the arrow keys do not move between tabs.
- **Change:** Give every tab button `role="tab"` with `aria-selected` kept in step with the active class, give each `<section class="tab">` `role="tabpanel"` with `aria-labelledby`, and add left and right arrow key handling inside the tab list.

---

## Screens and tables

### S6. Screens controls take three bars before the first row
- **Where:** `index.html:86-107`; `syncFilters` in `app.js:148-159`.
- **Problem:** Above the table sit three separate stacked blocks: the Ranks / Stage Analysis chips (`#presets`), the filter box (`#filters`) and the toolbar (`#count` and the three export buttons). Under the table, `#screensHint` adds a paragraph of method text. The chip row and the filter box are two controls that do one job, the choice of ranking.
- **Change:** Put the two chips into the start of the filter row as one segmented control. Keep the count and the export buttons on one line above the table. Move the method text in `#screensHint` into an info tooltip on the Ranks / Stage control, since it is read once and then only gets in the way.

### S7. The 20-column table has no sticky first column
- **Where:** `.tablewrap` in `style.css:92`; column definitions `app.js:114-139`. In the Ranks view the table has about 20 columns.
- **Problem:** On a window narrower than the table, the ticker scrolls off to the left and the reader loses which row is which. The rank bar in each Ranks cell is a fixed 36px maximum (`app.js:117`).
- **Change:** Make the `#` and ticker/name cells sticky on horizontal scroll, with a thin shadow edge. Keep the bar width tied to the column width rather than a constant.

### S8. Keyboard users cannot sort or open a stock
- **Where:** sortable headers in `app.js:198-201`; row handler `app.js:202`.
- **Problem:** Rows are `<tr>` elements with a click handler and no `tabindex`. Sort headers are `<th>` elements with `onclick`, so they cannot be reached by keyboard. Rows cannot be reached by Tab at all. Once the drawer is open, the arrow keys and `j` and `k` step through the list (`app.js:323-329`), but nothing on screen says so.
- **Change:** Put a `<button>` inside each sortable header with `aria-sort` on the active one. Give rows `tabindex="0"` and open the drawer on Enter. Show the j and k shortcut in the drawer header.

### S9. The table stops at 500 rows with a text note only
- **Where:** `app.js:191-192`; the note reads "showing the top 500".
- **Problem:** A filter that matches more than 500 stocks shows the first 500 and nothing else. The only sign is a short phrase in the count line. There is no way to see the rest, except by narrowing the filters.
- **Change:** Add a page-size control (100, 500, all) and a pager under the table. Keep the count line, but make it a link-style control that changes the page size.

### S10. Value tab: which checks a stock passed is only in a hover tooltip
- **Where:** `value.js:23-25`; the Checks column uses a `title` attribute with the reasons (`value.js:24`).
- **Problem:** The six checks are the core of the Value tab, and the per-stock result ("4 / 6") hides which checks passed in a `title` tooltip. Tooltips do not show on touch screens and cannot be read by keyboard.
- **Change:** Show the six checks as ✓ and ✗ columns, one per check, with the header naming each check. Keep the "4 / 6" total and make it sortable. This is a display change only; the checks themselves stay in `scanner/value.py`.

### S11. Insiders: empty-state text names a button that does not exist, and Congress is offered when it cannot be shown
- **Where:** `app.js:930` says "Press Update data to load them." The header button is "Update prices" (`index.html:47`). The Who menu offers "Congress (House members)" (`index.html:213`). The status line says "No Congress trades: neither source has a feed for them" (`app.js:853`) for real data.
- **Problem:** The empty state points the reader at a button with a different name. In real-data mode the Congress option is offered, but it can only return example data, and the table's Source column reads "example" for every Congress row (`app.js:889`).
- **Change:** Name the real button in the empty state. Hide the Congress option when the data is not demo data, and show it with a note only when example data is on.

---

## Drawer

### S12. The drawer covers the table it came from
- **Where:** `.drawer` in `style.css:147-149` (`width:min(760px,100vw)`, `position:fixed`, `z-index:50`); `openDrawer` in `app.js:331-352`.
- **Problem:** At 760px wide the drawer covers most of the Screens table. The reader cannot see the selected row's neighbours while reading its details, which is the point of stepping through the list with arrow keys or `j` and `k`. Those keys work but are not shown anywhere on screen, and there are no prev and next buttons.
- **Change:** At 1280px and wider, dock the drawer as a fixed-width column of about 500px so the table stays visible with the selected row marked (`.sel` already exists). Show a "3 of 120" counter in the drawer header with previous and next controls, and state the keys once in the header's tooltip.

---

## Charts

### S13. The drawer price chart is fixed in height, uses a hidden log scale and ignores the theme's colours
- **Where:** `#chart` at `style.css:159` (`height:380px`); `drawChart` in `app.js:380-413`.
- **Problem:** The chart is always 380px tall, whatever the drawer's height. The price axis is logarithmic (`app.js:392`), but no label says so. The axis labels use a hard-coded `11px sans-serif` (`app.js:394`), and the moving-average colours are constants (`MA_COL`, `app.js:379`). Only the grid and text colours read the theme (`app.js:393`), so under the DoomTerminal theme the MA lines keep their EvilCharts colours.
- **Change:** Add a "log scale" label next to the axis, with a linear switch. Size the canvas from the drawer's remaining height. Read the axis font and MA colours from the theme tokens (see S21), the same way the grid colour is read.

### S14. The daily-moves squares are coloured by strength with no key
- **Where:** `dailyMoves` in `app.js:354-365`; colours from `DM_COL` at `app.js:353`.
- **Problem:** Each square's brightness encodes the size of that day's move, relative to the average move. No legend says so, and the only detail comes from a `title` tooltip, which touch and keyboard users cannot reach. A bright square and a dim one can look alike at a glance.
- **Change:** Add a three-step key under the grid (for example: under 1x the average move, 1 to 2.5x, over 2.5x). Keep the up-and-down count and the biggest moves as text, which the card already has (`kv`), and treat the squares as a visual summary only.

### S15. Calendar impact is shown only by a dot's colour
- **Where:** `.imp` rules in `style.css:230-234`; the dot is written at `app.js:778`; the strip at `app.js:798-800`.
- **Problem:** Each event's impact is a coloured dot with only a `title` tooltip. The week header counts high-impact events as text (`app.js:773`), but the rows themselves encode medium and low impact by colour alone. This fails colour-blind readers and anyone who cannot hover.
- **Change:** Show the impact word ("High", "Med", "Low") next to each dot, in the same muted text as the time. Keep the dot as a colour cue, not the only cue.

---

## Settings

### S16. Settings save in four different ways
- **Where:** speed profile saves on change (`app.js:431`); tabs save on change (`app.js:452`); theme reloads the page on change (`app.js:458`); data source, AI, Telegram and the stock list each have their own Save button and status span (`app.js:453-470`, `app.js:473-474`, `app.js:485-517`).
- **Problem:** The reader cannot tell which changes take effect at once. A changed value that is not yet saved looks the same as one that is.
- **Change:** Pick one rule for every card. The simplest is: changes save at once and a status line in the card confirms it, with the theme switch as the stated exception because it reloads (the reload is needed for the charts, per the comment at `app.js:458`). Otherwise give each card one Save and one Revert, with an unsaved-changes marker.

### S17. Long hints and the log sit inside the same scroll as the controls
- **Where:** long hint paragraphs at `index.html:323-324`, `331`, `350`, `362` and `377`; the log card at `index.html:380-383`.
- **Problem:** The data source, Television, AI and Telegram cards each have a long hint paragraph above or beside their controls. The log, which is a diagnostic, sits at the bottom of the same long page. A reader who wants to change one key has to scroll past several paragraphs.
- **Change:** Show one sentence under each control and put the full text behind a disclosure (`details` and `summary`). Move the log to its own tab, or into the drawer, so Settings holds only settings.

### S18. Theme is in the middle of the data settings
- **Where:** `index.html:309-313`; the theme list `#s_theme` has two options.
- **Problem:** Theme sits between the Tabs card and the Data source card. It is the setting most readers change first, and it is easy to miss. It has no preview, so the reader must switch and reload to see a theme.
- **Change:** Move Theme to the top of Settings as its own card, with a small swatch of each theme's accent, page and surface colours beside its name. Add the new theme here (see the theme specification below).

---

## Density

### S19. Density is fixed, and the text sizes are small
- **Where:** body `13px` (`style.css:28`); label text `11.5px` (`style.css:78`); hints `12.5px` (`style.css:35`); table header `11.5px` in the base theme and `10.5px` in DoomTerminal (`doomterminal.css:77`); table cell padding `6px 8px` (`style.css:98`); card padding `14px 16px` (`style.css:120`).
- **Problem:** Much of the interface is set at 11.5px or smaller, and every table uses the same row height. A reader who wants more rows on screen has no choice, and one who wants larger text has no choice either.
- **Change:** Define one density token set with two values, "comfortable" (the current default) and "compact" (row padding about 4px by 8px, card padding 10px 12px). Set the minimum label size to 12px in both. Choose the setting in the Theme card (S18), so it applies to all themes.

---

## Typography

### S20. The big number in stat tiles has four different sizes
- **Where:** `.mstats .stat .v` at `evilcharts.css:145` (30px); `#tab-insiders .mstats .stat .v` at `style.css:319` (26px); `#tab-options .dz-stats .stat .v` at `options.css:7` (21px); `.big` at `style.css:123` (24px) for the Market and Credit cards.
- **Problem:** The same kind of figure is set at four sizes, so the Insiders stats look different from the Portfolio stats, and the Market cards differ from the Credit gauges.
- **Change:** Use one scale for figures, and use it in every tab: for example 13, 14, 16, 20 and 28px. Make `.stat .v` the only big-number style, and let `.big` alias to it.

### S21. DoomTerminal sets a font stack that probably does not condense
- **Where:** `doomterminal.css:20-21` (`font: 500 13px/1.4 "Helvetica Neue", ...` with `font-stretch:semi-condensed`).
- **Problem:** `font-stretch` only changes the result when the installed font has a matching width. Helvetica Neue is not normally installed with a semi-condensed face, so the stretch most likely does nothing on a typical computer. The Geist font bundled in `static/fonts` is used only by the EvilCharts theme, so the two themes do not share a typeface.
- **Change:** Remove `font-stretch` unless a condensed face is bundled. If DoomTerminal is meant to look condensed, bundle a face for it (as `static/fonts` does for Geist), or use the same bundled face in both themes. This is a suggestion to check on a Mac, which the author uses, not a confirmed bug.

---

## Colour

### S22. Red is both the primary action and the loss colour in DoomTerminal
- **Where:** `.btn.primary` uses `--dd-red` (`doomterminal.css:54`); `.regime.red` uses `--dd-red` (`doomterminal.css:99`); `.neg` uses `--bad` (`doomterminal.css:85`), which is `#ff4040`.
- **Problem:** The main call to action (Analyse, Save, Look up) is the same red as a loss, an error and a sell. A red button reads as a warning, and a red loss can read as a button.
- **Change:** Make primary actions the accent colour (amber in DoomTerminal), and keep red for losses, sells and errors only.

### S23. Colours are hard-coded outside the theme tokens
- **Where:** error banner `#c23131` (`index.html:23`); daily-move colours `DM_COL` (`app.js:353`); MA colours `MA_COL` (`app.js:379`); EvilCharts tag colours `#8ed891`, `#f48fb1`, `#f2dc8a`, `#bfdbfe` (`evilcharts.css:113-116`); DoomTerminal links `#5fa8ff` (`doomterminal.css:107`).
- **Problem:** A new theme cannot change these, so some text and chart colours stay the same whichever theme is chosen.
- **Change:** Route each of these through a token (for example `--error`, `--ma-1` to `--ma-4`, `--link`), and define those tokens in every theme. Read the chart colours with `cssVar`, which the code already uses for the grid.

### S24. The light palette in the base stylesheet is never shown
- **Where:** `style.css:2-25` (`:root` light values, and the `prefers-color-scheme: dark` block).
- **Problem:** Both theme sheets set every colour token again with `:root:root:root` and dark values, and both set `color-scheme: dark`. No Settings option selects light. So the light values are overridden in every case the app can reach.
- **Change:** Either delete the light values, or keep them and define a light theme as a deliberate third option. Do not leave them as dead code.

---

## Empty and error states

### S25. Error messages name different launchers and files
- **Where:** `app.js:316` ("Is app.py still running?"); `app.js:528`, `app.js:552` and `index.html:28` ("start it with python3 run.py"); `app.js:748` ("restart app.py to load the calendar").
- **Problem:** The same failure is described three ways. A reader cannot tell which command to run.
- **Change:** Use one sentence everywhere: "DoomTerminal is not answering. Start it with `python3 run.py`, then retry." Give that message a Retry button where the page can retry, which `index.html:28` already does by reloading.

### S26. Failures show raw error text or vanish after a few seconds
- **Where:** `app.js:565` ("Failed: " + e); `app.js:849` ("Couldn't load insider data: " + e); `app.js:637-638` (`String(e)`); `app.js:750`; errors shown as toasts at `app.js:523` (5 seconds) and `app.js:528` (15 seconds).
- **Problem:** Some failures show the JavaScript exception text, which means little to a reader. Others appear as a toast at the bottom of the screen that disappears before it is read. Where a failure is serious (the switch of market), the reader has no lasting note of it.
- **Change:** Show a short sentence next to the control that failed, and keep it until the next action on that control. The Settings pattern already does this with `#srcMsg` (`app.js:469`). Keep the raw exception in the Log (`#logbox`).

### S27. The Market tab's empty state is a line of grey text
- **Where:** `app.js:259` ("Run a scan first."), `app.js:268` and `app.js:282`.
- **Problem:** Before the first scan, the Market tab shows three bare text lines and no action. The Screens tab has a proper empty state (`index.html:108-111`) with the scan buttons described, and the Market tab does not.
- **Change:** Reuse the Screens empty-state pattern in the Market tab, with a button for Full scan and a one-line explanation of what it adds.

---

## New UI theme specification

This section is for the theme task. It describes an entirely new look for the whole terminal, offered as a third option under Settings > Theme. It keeps every tab, every control and every data path. Only the look and the arrangement change. The working name is **Desk**; the theme task may rename it. The identifier used below is `desk`.

### Concept
A dark, dense, grid-based workstation. Panels are flat, edged with 1px lines, and laid out in a left rail and a content area. Figures are set in tabular numerals. Colour carries meaning (gain, loss, warning, selection) and is never the only cue.

### Layout
- **Header (48px tall):** brand on the left; the market select, the scan status line and the scan buttons on the right. The progress block sits under the status line, not beside it, so the header keeps one height (S3).
- **Left rail (220px at 1100px and wider):** the navigation groups from the next section. At 900 to 1100px it narrows to 56px and shows icons only, with the label as a tooltip. Below 900px it becomes the top scroll bar with a More menu (S1).
- **Content area:** full width up to 1600px, then centred. Each tab is a stack of panels: one header row per panel (title left, actions right), then the content. Panels have no shadow and no rounded corners.
- **Drawer:** docked on the right at 500px when the window is 1280px or wider, so the table stays visible (S12). Below 1280px it overlays as the drawer does now.
- **Density:** "comfortable" by default, with a "compact" option (S19).

### Navigation
- **Groups, in order:**
  - Markets: Screens, Market, Calendar, Flows, Volatility.
  - Stocks: Search, Insiders, Value, Credit, Portfolio, Options.
  - Agents: Backtest, Bot screens, Live trader. Keep a slot here for the planned AI agents tab.
  - Tools: Television, Notes, OpenBB.
  - Settings: pinned to the bottom of the rail.
- **Active item:** a 2px accent bar on the left edge, with accent-coloured text. Do not fill the item.
- **Groups hidden by market:** a group with no visible tab in the current market is removed, not greyed out, which fits the existing `MKT.tabs` filtering (`app.js:67`, `app.js:450-451`).
- **Keyboard:** arrow keys move between tabs in the rail (S5). The Notes tab opens in-tab (S4).

### Palette
Dark only. Hex values are proposals; the theme task checks contrast before use.

| Token | Value | Use |
|---|---|---|
| `--page` | `#0c0e12` | Page background |
| `--surface` | `#14171d` | Panels, tables, drawer |
| `--surface-2` | `#1c2029` | Hover, table header, inputs |
| `--line` | `#262b35` | Panel and row borders |
| `--line-2` | `#353c48` | Input and button borders |
| `--ink` | `#e7eaf0` | Primary text and tickers |
| `--ink-2` | `#a9b0bd` | Secondary text, hints |
| `--muted` | `#7b8494` | Captions, sources |
| `--accent` | `#6ea8fe` | Active nav bar, links, focus ring, sort arrows |
| `--accent-ink` | `#0c0e12` | Text on the accent |
| `--primary` | `#6ea8fe` | Primary buttons (S22) |
| `--good` | `#4ade80` | Gains, buys (text) |
| `--good-mark` | `#22c55e` | Gains, fills and bars |
| `--bad` | `#f87171` | Losses, sells, errors (text) |
| `--bad-mark` | `#ef4444` | Losses, fills and bars |
| `--warn` | `#fbbf24` | Warnings, elevated, stage 3 |
| `--s1` to `--s7` | `#6ea8fe`, `#fb923c`, `#4ade80`, `#fbbf24`, `#2dd4bf`, `#f472b6`, `#c084fc` | Chart series, MA lines (S23) |
| `--ma-50` ... `--ma-200` | the `--s` series, in order | Moving-average lines in the drawer chart |
| `--*-soft` | the same hue at 12 to 14% alpha | Tag and badge backgrounds |

The palette uses blue for interaction and green and red only for gain and loss. Amber is used for warnings, not for the primary action. Target: every text token at 4.5:1 or more against `--surface`. Not yet measured; confirm each pair when the theme is built.

### Typography
- **Faces:** Geist (already bundled in `static/fonts`) for all UI text, and Geist Mono for tickers and code. No new font, so the theme adds no dependency.
- **Figures:** `font-variant-numeric: tabular-nums` on every table and every stat.
- **Scale:** 11px for table headers (caps, 0.04em letter-spacing); 12px for hints and captions; 13px for body and table cells; 14px for panel titles; 20px for the drawer ticker; 28px for stat values only (S20).
- **Weights:** 400 for body; 600 for labels and panel titles; 700 for tickers only.

### Per-tab appearance
- **Screens:** the Ranks and Stage Analysis choice is one segmented control at the start of the filter row (S6). Stage shows as a text chip, not only a colour. The table has a sticky ticker column (S7). Empty state as now, with the scan buttons.
- **Market:** the index cards sit in one row. Each card shows the price, day change and the four moving-average states as a short tick list. VIX and breadth charts sit side by side at 1280px and wider. The Industries table keeps sortable headers with arrows, and its method text moves to a hint line.
- **Backtest:** the three stages (DoomBT, backtest report, NautilusTrader) form a vertical numbered stepper. Results sit in stat tiles at the top of each step.
- **Bot screens:** the configuration form is a fixed column on the left; the output sits on the right.
- **Live trader:** the guard-rail status is a strip across the top. The strip turns red when a guard rail trips. Orders are a table; the approve control is in the last column. The real-money warning stays as a fixed banner above the table.
- **Flows:** the series list sits on the left, and the selected series' chart fills the right. The globe keeps its own panel.
- **Calendar:** one table per week, with columns Date, Time (ET), Event, Impact (text, S15) and My stock. The week header is sticky.
- **Insiders:** the four headline stats form one row of tiles (S20). Cluster buys and Biggest buyers stack as full-width tables. The ticker panel docks above them. The Congress option appears only with example data (S11).
- **Value:** the ticker input is a chip list, with the sample portfolio labelled by a banner. Summary medians form one strip. The table shows six ✓ and ✗ columns, one per check (S10).
- **Credit:** each gauge shows a horizontal bar with the reading's label as text ("Cheap", "Fair", "Rich") next to it, not colour alone.
- **Options:** the payoff chart spans the full width. The position controls sit in a column on the left.
- **Volatility:** the surface chart spans the full width. The ticker field sits in the panel header.
- **Television:** the iframe fills the area under the header, and the chat box is docked at the bottom.
- **Notes:** the graph fills the tab area (S4). The assistant sits in a side panel that can be closed.
- **Search:** the research sections keep their two-column grid, each with its source line at the foot of the panel. Headlines keep three columns.
- **Portfolio:** the stat tiles run in one row. The positions table groups its exposure columns (delta, delta in shares, acts like) under one "Exposure" header.
- **OpenBB:** the command list has a search field above it, and each command group is collapsible.
- **Settings:** a sub-navigation on the left with General, Data, Assistant, Integrations and Log. Theme is the first card in General, with its swatch preview (S18). Each card has the one-save rule from S16, and long hints sit behind disclosures (S17).
- **Drawer:** the ticker and price sit large at the top, with the day change beside them. The price chart fills the drawer width and uses the log-scale label (S13). The daily-moves card and the fundamentals card sit beneath, as now.

### How it plugs in
- Add `<option value="desk">` to `#s_theme` in `static/index.html:311`.
- Extend the head script in `static/index.html:11-15` so that `desk` sets `dataset.theme` and loads a new `static/desk.css`. Keep the rule that exactly one theme sheet loads, and keep the favicon swap for the theme that needs it (`index.html:14`).
- `desk.css` overrides the same token set as `doomterminal.css` does. Layout changes (the left rail, the docked drawer) need small markup changes in `index.html`. Keep every `data-tab` id, `id` and `#tab-*` section, so `showTab` and the tests that select them keep working.
- The chart colour constants (`DM_COL`, `MA_COL`) must read tokens before this theme can change chart colours (S13, S23).
- Do not edit `style.css`, `evilcharts.css` or `doomterminal.css` to add it. The existing themes stay as they are.

---

Not checked: the rendering in a browser, the `options.js`, `bot.js`, `live.js`, `flows.js`, `obb.js`, `vol.js` and `tv.js` modules (only their use from `app.js` and `index.html` was read), and the stress tests under `tests/`. Risk: S21 and the S13 log-scale reading come from the code and have not been seen on screen.
