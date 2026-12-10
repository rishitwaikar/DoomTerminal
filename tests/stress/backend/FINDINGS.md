# Backend stress findings

No new defects were confirmed by the executed offline stress tests, so there are no numbered findings or expected failures.

## Run

`python3 -m unittest discover -s tests/stress/backend`

Result: 13 tests passed, 0 failures, 0 expected failures.

## Coverage inventory

| Surface | Exercised |
| --- | --- |
| `scanner/*.py` (30 importable modules) | Import smoke check for each module, offline. Behavioral edge-case coverage is limited to existing backend stress tests for `bots`/`doombt`, `breadth`, and `vault`. |
| `app.Handler` GET and POST routes | Route inventory is derived in `test_surface_inventory.py`; only the unknown GET fallback is dispatched. The app is based on `BaseHTTPRequestHandler` and has no framework test client. |

The route inventory currently found in `app.py` is:

| Method | Paths |
| --- | --- |
| GET | `/`, `/index.html`, `/notes`, `/notes/`, `/api/market.js`, `/api/status`, `/api/results`, `/api/settings`, `/api/notes/graph`, `/api/notes/watchlist`, `/api/notes/note`, `/api/insiders`, `/api/television`, `/api/volmap`, `/api/credit`, `/api/options`, `/api/candles`, `/api/portfolio`, `/api/bot/info`, `/api/live`, `/api/agents/state`, `/api/flows`, `/api/bot/lab`, `/api/bot/doombt`, `/api/obb/catalog`, `/api/obb/describe` (plus `/static/*`). |
| POST | `/api/scan`, `/api/go_live`, `/api/market`, `/api/stop`, `/api/settings`, `/api/telegram`, `/api/notes/new`, `/api/notes/ask`, `/api/research`, `/api/events`, `/api/stock`, `/api/fund`, `/api/portfolio`, `/api/television`, `/api/obb/run`, `/api/value`, `/api/value/backtest`, `/api/value/analyze`, `/api/value/screen`, `/api/agents/start`, `/api/agents/confirm`, `/api/agents/cancel`, `/api/live`, `/api/flows`, `/api/bot/screen`, `/api/bot/history`, `/api/bot/replay`, `/api/bot/lab`, `/api/bot/doombt`, `/api/bot/compare`, `/api/bot/backtest`. |

This is an initial smoke suite, not complete behavioral stress coverage of every public function or route requested. Routes and modules are inventoried so remaining coverage can be expanded without a live server, but only the modules and routes described above as exercised have test evidence. No network or broker calls were made by the tests.
