# ADR-0012: full possessions at 25 fps in the Shot view

## Context

The Shot view (ADR-0011) showed a single frame, the decision frame, with the advantage curve next to it. Óscar asked to see the whole play, with the movement of the ten players and the ball, and to move through it with a cursor on the curve. The reel GIF clips (`ventaja clip`) cover a short window, need tracking and are not packaged; for the app to work from a clean clone, the play had to be packaged as one more artifact.

## Decision

**25 fps and the full possession, by Óscar's choice.** Sizes were measured for the ten games: 25 fps is about 25 MB (the actual figure is 22.7 MB), 12.5 fps about 13 MB and 5 fps about 5 MB. Measured over the generated plays, the average play lasts 8.5 s and the longest 28.8 s. The size is accepted in exchange for reproducing every tracked frame, without subsampling.

**`PLAY_SCHEMA`** (`decision/frames.py`): one row per entity and frame, with `shot_id`, `frame_idx`, `t` (seconds from the release frame, negative before), `shot_clock` (null if unknown), `side` (`offense`, `defense` or `ball`), `player_id` (null for the ball), `x`, `y` and `z` (ball height; null for players). `t`, `shot_clock`, `x`, `y` and `z` are Float32. Coordinates are in attacking orientation, like the rest of the artifacts (ADR-0001).

**Window and possession.** `build_plays` goes through each valued shot (rule other than `excluded` and with a curve) from the first frame of its curve to `release_frame + FPS` (one second after the release) and writes all tracked frames, at 25 fps. Ruling R1: only the frames of the shot's own possession are kept; the tail after the release can fall into the next possession, with the orientation flipped, and is discarded. The decision frame is always part of the play (the start is the earlier of the curve's first frame and `decision_frame`, and the frame itself is added if it falls outside the possession), so the Decision button can always bring back drag mode. The file is `artifacts/plays/{game}.parquet`, compressed with zstd (22.7 MB in total for the ten games).

**A single command.** `ventaja frames build` writes the decision frames and the plays; `--no-plays` skips the latter. With `--out DIR`, the plays go to `DIR.parent/plays` if `DIR.name == "frames"` and to `DIR/plays` otherwise. They depend on the decisions, the curves and the tracking, so they are regenerated in the same step as `frames/`. `load_plays` and `play_files` (`data/load.py`) read them.

**The route.** `GET /api/play/{shot_id}` returns `{shot_id, fps, t0, t1, decision_t, release_t, frames: [{t, clock, players: [[id, x, y]], ball: [x, y, z] | null}]}`, with frames sorted by time and players in offense, defense order. `decision_t` is `(decision_frame − release_frame) / FPS`. A shot without a play (excluded, without a curve window, or a game without `artifacts/plays/`) gives 404 with `{"error": message}`, like the rest of the API (ADR-0011). The server loads a game's parquet and partitions it by shot the first time it is requested.

**The player** (`play.js`, new module; `shot.js` only mounts it). A bar with Play/Pause, a Decision button, a slider with a 0.04 s step (one frame) and the time and shot clock labels. Playback uses `requestAnimationFrame` in real time, and the curve cursor (`curve.setCursor`) follows the frame. The changes in `board.js` are limited to `showFrame(frame)` (draws a frame of the play, or with `null` returns to drag mode), `isPlayback()` and the last frame shown. Ruling R2: `render()` reapplies the last frame shown for as long as playback lasts, so the 2D/2.5D switch keeps the frame chosen on the slider. The `app.js` routing gains a `leave()` hook per view: on leaving Shot the animation loop stops.

**Drag rule.** Players can only be dragged at the decision frame. On any other frame of the play dragging is rejected (`board.isPlayback()`). Placing the slider within half a frame of `decision_t`, or pressing the Decision button, calls `board.showFrame(null)`, which restores the decision board and drag mode. On leaving the view, the router calls `leave()`, which calls `stop()`; on opening another shot within the view, `shot.js` calls `stop()` before loading it, so the new shot does not inherit the scrubbed frame or the playback mode. In the bar, a mark at `decision_t` indicates the decision frame and, while a recorded frame is shown, a notice says `Press Decision to move players`. Playback values nothing: the visible numbers still come from the API (ADR-0009).

## Consequences

The jury sees the full play without downloading tracking. In CI, the `pipeline` job builds frames and plays for game 114243, and the app smoke block runs `curl --fail` against `/api/play/shot-114243-1-0`. `/static` is served with `no-cache`, so after a `git pull` a reload is enough. `decide_snapshot` remains the single valuation point; the constants and the other artifacts do not change.

**Known limits.**

- Gaps in the tracking are not interpolated: an entity with no data keeps its last position.
- There is no per-frame valuation: the curve is sampled every 5 frames, and the cursor moves along it.
- About 23 MB more in git (`artifacts/plays/`), regenerated from the tracking.
- Excluded shots have no play.
- The window ends one second after the release: the rebound and the next possession are not shown.
- The possession filter (R1) costs more than expected: of the 1,334 plays, 306 lose part of the second after the release and two (`shot-191313-4-140`, `shot-188630-3-97`) end before the release. Of the 1,351 valued shots, 17 have no play, because they are missing from the curves table (or have no tracked frame in their possession); `/api/play` responds 404 for them.

**Rejected alternatives.**

- *12.5 fps or 5 fps.* They save 12 or 20 MB, but jerky movement hides precisely the passes and cuts the curve is trying to explain; Óscar chose 25 fps.
- *Only the last 8 seconds.* It cuts the start of the possession, where the curve already shows advantages; the window follows the curve.
- *GIF clips in the repo.* They cannot be scrubbed frame by frame or linked to the curve cursor, and the reel already keeps them out of the repo (ADR-0011).
- *Serving the tracking live.* It would require downloading about 380 MB and break the rule that the app works from a clean clone (ADR-0011).
