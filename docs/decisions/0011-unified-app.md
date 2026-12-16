# ADR-0011: a local app that brings together shot, whiteboard, curve, players, games and MCP

## Context

Each `ventaja` surface opened from a different place: the whiteboard in the browser (ADR-0009), the cards and rankings in the terminal, the curves as PNG, the clips as GIF in `docs/reel/` and the MCP from Claude (ADR-0010). For the jury to open a single thing, and to record the video on a single screen, a single entry point was needed that works from a clean clone, without tracking, without an API key and without a JavaScript build.

## Decision

**One app, not several pages.** `ventaja app [--host] [--port 8765] [--game ID ...] [--no-open]` serves a page with five views: Shot, Players, Games, Ask and About, with hash routing (`#shot=...`, `#player=...`, `#game=...`, `#ask=...`) so that a URL opens a specific view. `ventaja board` remains as an alias of the same server, so as not to break the README or anyone already using it. `--game` filters the whiteboard's shot list, the default shot and the Games view (which only shows those games, via `games_filter` in `/api/about`); Players and Ask see the ten games. The link forms that work are `#shot=ID`, `#player=ID`, `#game=ID`, `#ask=tool` (scrolls to its card) and `#players&player=ID` / `#games&game=ID`.

**FastAPI and ES modules, no build.** `web/app.py` (`create_app`) mounts `web/static/` at `/static`: `index.html` (shell with the nav and one `<section data-view>` per view), `app.css`, `app.js` (routing and shared `fetch`) and one module per view (`shot.js`, `players.js`, `games.js`, `ask.js`, `about.js`) plus `board.js` and `curve.js`. No framework, no bundler, no npm packages and no new runtime dependencies. The 600-line rule of ADR-0009 moves from "the page" to **each served file**, and a structure test checks it. Visibility is decided only in CSS (`section[data-view]:not([hidden])` with the column layout, and `section[data-view][hidden]{display:none}`); no module sets `display` on a `<section>`. `/static` is served with `Cache-Control: no-cache` so the browser revalidates the modules after an update.

**Page, CLI and MCP answer the same.** All three call the same `AskService` (layer 5) and, for the whiteboard, its `Board` (`AskService.board`, a public, lazy property). `create_app` builds a single `AskService` and shares it. `POST /api/ask/{tool}` goes through `call_tool`, the same dispatcher as `ventaja mcp call`. The input schema of the six tools (`GET /api/ask/schema`) is taken once, at startup, from the `MCPServer` itself (`create_server(settings, service=...)` accepts the already-built service and `tool_schemas(server)` evaluates `list_tools()`), so the page publishes exactly what the MCP publishes and the data are not loaded twice. The Ask view generates its forms from that schema. `GET /api/ask/glossary` returns `render_glossary()`, the text of the MCP resource. Any visible number comes from an API response: the page does not compute values, rankings or phrases.

**Startup shot by the reel rule.** The Shot view opens with `?shot=`/`#shot=` if given; otherwise, with the first of the "worst decisions" from `AskService.featured(n)`, which wraps `reel.rank_tables` (confidence ≥ `MIN_RANK_CONFIDENCE`, and the other layer 2 rules) over the already-loaded tables. Today it is `shot-191313-1-31`. Being a rule and not a fixed id, it stays correct if the model is retrained.

**`featured()` is not an MCP tool.** The six tools do not change. `find_shots` cannot reproduce the reel lists (it does not filter by confidence or sort by margin), and `featured` is a presentation view of the app, not a question an AI client needs. `GET /api/featured` exposes it; the service remains the only source.

**The whiteboard, extracted untouched.** `board.js` comes out of `board/static/index.html` by moving the code, not rewriting it, and the whiteboard routes (`/api/court`, `/api/shots`, `/api/shot/{id}`, `POST /api/shot/{id}/evaluate`) move as they are to `web/app.py`, with their status codes. `board/app.py` disappears; `board/engine.py` does not change. The advantage curve (`curve.js`, SVG without libraries) is read from `GET /api/curve/{shot_id}`: the rows of `artifacts/curves/`, the summary, the decision frame (joined with the decisions), the window converted from frames to seconds with `(frame − release_frame) / FPS` and the jersey numbers of the players with the ball. When players are moved the curve does not change, because it values the real possession and not the modified frame.

**Clips only if they exist.** The reel GIFs are not packaged (they are in `.gitignore`, and tracking data are needed to generate them). `GET /api/reel` lists the GIFs of the last `docs/reel/` directory that has them and the Shot view shows them under the curve; if not, it points to the `ventaja clip` command. The GIFs are served at `/reel/`.

**ADRs and GIFs from the repo root.** `GET /docs/decisions/{name}` and `/reel` read from `REPO_ROOT = ARTIFACTS_DIR.parent`, the same clone assumption the packaged artifacts already make. The ADR name is validated with a regular expression and its parent folder is checked to be `docs/decisions/`, so there is no directory traversal. With the package installed without `docs/`, those two routes return 404 and the app says so.

**Error codes.** `POST /api/ask/{tool}`: an unknown tool and `DataNotFoundError` give 404; any other `VentajaError` (ambiguity included), `ValueError` or `ValidationError` gives 400; always `{"error": message}`, never a traceback. `GET /api/curve/{id}` without a curve gives 404 and `GET /api/featured` with `n` out of range gives 400. The whiteboard routes keep theirs (404 and 422). `GET /api/about` gives the version, the number of games, valued shots and players with a card, and the `model_trained_at` and `built_at` stamps, read from the already-loaded cards table.

## Consequences

`uv run ventaja app` works from a clean clone with `uv sync`, like the whiteboard and the MCP. In CI, the `pipeline` job starts the app with an empty `VENTAJA_BUILD_DIR` and runs `curl --fail` against `/`, `/api/featured`, `/api/ask/schema` and `/api/curve/shot-191313-1-31`; the API tests run in `quality`. The constants, the artifacts and their regeneration order do not change. `decide_snapshot` remains the single valuation point.

**Known limits.**

- The curve is not reactive: dragging players does not change it (the view says so in one line).
- There is no chat or language model in the page. The chat is Claude Desktop or Claude Code with the MCP; the Ask view offers the six tools as forms and explains how to connect a client.
- There is no server-side user state, no authentication and no public deployment: it is a local app.
- Clips are not generated from the page (they need tracking) and are not packaged.
- The ADRs and GIFs require `docs/` to be next to `artifacts/`; in an installed package without it they return 404.

**Rejected alternatives.**

- *One page per surface.* That is what there was: the jury would have to open five things and the video could not be recorded on one screen.
- *A published static showcase.* An HTML page with precomputed results does not allow dragging players or asking questions, and the numbers would no longer come from the API.
- *A JavaScript framework (React, Vite).* It adds a build and dependencies to an inspection tool; ADR-0009 and the spec exclude it.
- *A language model inside the page.* It would require an API key, which the repo cannot ask for.

**Amendment (2026-12-16): dark theme and team monograms.** The app opens in a dark theme; a button in the navigation bar switches to the light one, and the choice is remembered in `localStorage` (`ventaja-theme`), like the board's 2D/2.5D view. `static/theme.js`, a classic script in `<head>`, applies it before the first paint, so the page never flashes light. Every page colour is a CSS variable with a dark override (`:root[data-theme=dark]`); the curve draws its lines with those variables through `style`, since SVG presentation attributes do not accept `var()`. The court keeps its wood colours in both themes. The reel clips (`viz/clip.py`) are drawn on the same dark card colours by default (`render_clip(dark=False)` gives the light figure); the README curve figure stays light. Teams are shown with a generated monogram (`static/crest.js`: three letters and a fixed colour per team, golden-angle hues over the 17 teams, other names hashed) in the Shot header, the Players ranking and card, and the Games tables. Club crests were ruled out: they are the clubs' trademarks, cannot be published under the MIT licence, and are not part of the SkillCorner data the competition allows.
