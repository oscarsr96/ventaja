# ADR-0009: interactive whiteboard over packaged decision frames

## Context

The spec (§2, option B) asks for a whiteboard: drag the players at a shot's decision frame and instantly see how its valuation changes. The goal is that it can be tried from a clean clone, without downloading the tracking.

The problem is that the option tables (`artifacts/decisions/`) store the value of each pass, but not the defenders or the velocities. With them a `Snapshot` cannot be rebuilt, and without a `Snapshot` nothing can be revalued. The tracking does have everything, but it weighs about 380 MB and is exactly what the whiteboard must not require.

## Decision

**A frames artifact.** `ventaja frames build [--game ID ... | --all] [--out PATH]` writes `artifacts/frames/{game}.parquet`: the decision frame of each valued shot, with the 10 players and the ball (position, velocity and possession context: clock, team on offense, side). That is 1,351 shots × 11 rows = 14,861 rows, ≈ 640 KB for the ten games. `snapshot_from_frame` rebuilds the `Snapshot` without tracking and fails if the frame does not have 5 + 5 players and a ball. It is regenerated after the decisions and needs the tracking.

**Roster.** `artifacts/frames/roster.parquet` (205 players: id, name, jersey number, team, 5 KB) comes from the same `frames build` from `meta/`. That way the whiteboard shows real names and jersey numbers from a clean clone (ruling R5). The name order is roster, then `meta/` and then player cards, and each source only fills in what is missing.

**Packaged priors.** The value of a pass uses the per-player priors, which come from the aggregated shots table, and that table is not versioned. `ventaja model train` now writes `models/priors.parquet` next to the model (the per-player shots aggregate, 310,805 bytes) and `Priors.default()` reads it (ruling R4). The priors are an input of the versioned model and travel with it. If there are aggregates in the build, they take precedence.

**The engine reuses layer 1.** `decide` is split in two: `decide_snapshot(snapshot, shot, priors, model, ...)` values a `Snapshot` and returns a `Decision`, and `decide` only builds it from the tracking. `board/engine.py` (`Board`: `shots`, `load`, `move`, `evaluate`, `payload`) calls that function and nothing else. With zero moves it reproduces the `decisions` row exactly (test at 1e-6). `decide_snapshot` is also the single entry point that the layer 5 MCP server will reuse.

**Whiteboard rules.**

- A dragged player is placed, not running: `vx = vy = BOARD_MOVED_VELOCITY = 0` and speed 0.
- The ball follows the shooter if the shooter moves.
- A moved shooter is valued from his new position: zone and points by geometry. If he is not moved, the shot's real zone and points are used.
- Positions are clipped to the offensive half court (`x ∈ [−HALF_LENGTH, 0]`, `|y| ≤ COURT_WIDTH/2`). The backcourt strip is drawn, but not modeled: anything dropped there stays on the half-court line.
- At most `BOARD_MAX_MOVES = 10` moves per request.

**Server and page.** FastAPI with a single HTML page (`board/static/index.html`, SVG and JavaScript with no dependencies, 402 lines). Routes: `GET /`, `/api/court`, `/api/shots?game=`, `/api/shot/{id}` and `POST /api/shot/{id}/evaluate`. `ventaja board [--host] [--port 8765] [--game ...] [--no-open]` starts it locally (`BOARD_PORT = 8765`). New dependencies: `fastapi` and `uvicorn` (runtime) and `httpx2` (development, starlette test client). The server is tested with pytest in the `quality` job.

**It is not a product frontend.** It is a tool for looking at and discussing a shot. There is no JavaScript build, no framework, no user state, and the page must not exceed 600 lines.

## Consequences

The repository grows by about 0.65 MB (frames and roster) plus 0.3 MB (priors). In exchange, `uv run ventaja board` works from a clean clone, without `data pull` or `data build`.

Regeneration order: `model train` (model and priors), `decisions build`, `curves build`, `player build` and `frames build`, which depends on the decisions and the tracking. They are never edited by hand. The new constants (`BOARD_MAX_MOVES`, `BOARD_MOVED_VELOCITY`, `BOARD_PORT`) live in `value/params.py` and change only with an ADR.

**Known limits.**

- The advantage curve and the decision frame are not recomputed on moves: the whiteboard values the fixed frame, not the possession.
- The defense does not react. Moving an attacker does not move his defender.
- The ball in the frame is often undetected tracking noise, so it is drawn on the shooter.
- A placed player has speed 0, which is not the same as the run he was making. A pass from a standing player is valued differently from one from a player on the move.
- The option table is computed with a model trained on 10 games (ADR-0004), and moves far from the observed positions extrapolate.

**Rejected alternatives.**

- *Reading the tracking on each request.* It requires downloading about 380 MB and makes every drag slow.
- *Extending the option tables with defenders and velocities.* It mixes two artifacts with different lifecycles and is not enough to rebuild the full `Snapshot`.
- *A frontend with a framework (React, Vite).* It adds a build and dependencies to an inspection tool; the spec excludes it as a non-goal.
- *Deriving the priors on every startup.* It needs the season aggregates, which are not packaged.

## Amendment 2026-11-05: 2.5D view

The whiteboard draws a 2.5D view of the half court by default, with a 2D / 2.5D toggle (remembered in `localStorage`).

- **Parallel isometric projection, not perspective.** Distances and dragging stay exact: a fixed affine matrix converts feet to screen and its inverse maps the pointer back to feet.
- **Two SVG groups.** `#ground` contains everything on the floor (court, arrow, shadow and moved ring), always in feet and with a single matrix (`matrix(0.25 -0.55 -1 0 ...)` in 2.5D, identity in 2D). `#figures` contains the silhouettes and the ball in screen space, placed with the same projection and sorted by depth. Dragging uses `ground.getScreenCTM().inverse()`, so the geometry sent to the API does not change.
- **The silhouettes are a visual convention.** Height is not data: the tracking is 2D, and the legend says so.
- **No dependencies.** The page is still a single HTML file with SVG and JS and no build, of 600 lines or fewer.
