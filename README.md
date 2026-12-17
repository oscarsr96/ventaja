# ventaja

**Measuring the decision, not the shot.** SkillCorner x PySport Analytics Cup 2.0, Liga Endesa ACB 2025-26. Video (2:55): [youtu.be/8UrfYz1XAUA](https://youtu.be/8UrfYz1XAUA)

Shot-quality models grade the shot that was taken. As a coach, I care about the shot that wasn't: the pass to the open corner, the cutter who was free a second earlier. *ventaja* (Spanish for *advantage*) values every shot against the best alternative the shooter had, follows that advantage along the possession, and gives coaches an app to see it, drag players around and ask questions.

## Quick start (clean environment)

Needs [uv](https://docs.astral.sh/uv/) and Python 3.12 or later. The derived artifacts ship with the repo, so no data download is needed.

```bash
git clone https://github.com/oscarsr96/ventaja && cd ventaja
uv sync
uv run ventaja app        # http://127.0.0.1:8765
uv run pytest             # test suite
```

## Method

**Decision frame.** For each shot, the moment the shooter commits: 0.4 s before release for jump shots; the last dribble or the start of the touch for finishes, capped at 2.4 s ([ADR-0003](docs/decisions/0003-decision-frame.md)).

**Value.** A logistic model, trained only on the tracked games, gives the make probability of the shot and of every teammate as a receiver (distance, angle, nearest defenders, shot clock, player priors). An option's value is points × probability, discounted by the pass's viability: lane, distance, shot clock ([ADR-0004](docs/decisions/0004-value-model-and-viability.md), [ADR-0005](docs/decisions/0005-passing-lane-after-review.md)). Leave-one-game-out validation: logloss 0.642, AUC 0.654, Pearson 0.58 against SkillCorner's `shotQuality`.

**Cost.** `max(0, best alternative − shot)`, in expected points. A good read is a shot that was the best option.

**Advantage curve.** The valuation is replayed every 0.2 s along the possession. An advantage exists while the best pass beats the shot finally taken by at least 0.10 points; the verdict says whether the last window had closed before the decision (`late`), was still open (`during`) or never existed (`none`) ([ADR-0006](docs/decisions/0006-advantage-curve-and-reel.md)).

![Advantage curve of a lost moment](docs/figures/curve-shot-179612-1-7.png)

*Kameron Taylor (Valencia): a pass worth 1.41 points was open for 1.6 s and closed 2.2 s before his decision; he then shot a 1.07.*

I checked the method by eye on 20 random possessions as a coach. The decision frame was right in 19 and the ranking of options in 17; the three misses came from the passing-lane rule, which I then changed ([review](docs/review/README.md)).

## Findings

Across the 10 tracked games, 1,351 of 1,459 shots are valued. In 48 no pass is viable (under 2 s of shot clock); of the other 1,303, **41% are good reads** and the mean cost is **0.199 points per shot**.

- **Timing matters as much as the choice.** In 36% of shots the advantage had already closed at the decision; in 208 of 217 such windows owned by the shooter, he held the ball while it closed.
- **Decisions get worse as the clock runs down**, from 0.164 points (24-14 s) to 0.205 (14-6 s) and 0.234 (6-0 s). I expected the opposite.
- **Player cards set this beside each player's season profile** from SkillCorner's aggregates. DeWayne Russell (Breogán) loses 0.50 points per shot in the last 6 seconds over 7 shots, against 0.37 over his 30 ([ADR-0008](docs/decisions/0008-player-card.md)).

## The tool

`uv run ventaja app` opens one local page. The Shot view plays the whole possession at 25 fps with a cursor on the advantage curve. At the decision frame, any player can be dragged: every option is revalued at once, so the question becomes *where should he have been?* Players, Games, Ask and About complete it ([ADR-0011](docs/decisions/0011-unified-app.md), [ADR-0012](docs/decisions/0012-full-possessions.md)).

![Whiteboard with the shooter dragged into the restricted area](docs/figures/board-shot-114243-3-108.jpg)

*Louis Olinde (Manresa) dragged into the restricted area: the decision cost falls from 1.53 to 0.70.*

An MCP server exposes six tools (`list_games`, `rank_players`, `player_profile`, `find_shots`, `explain_shot`, `what_if`) to Claude or any MCP client, with no API key ([ADR-0010](docs/decisions/0010-mcp.md)):

```bash
claude mcp add ventaja -- uv run --directory /path/to/ventaja ventaja mcp serve
uv run ventaja mcp call rank_players '{"team": "Breogan", "clock": "6-0"}'
```

The same is available on the command line (`ventaja decisions show`, `curves show`, `player show "Russell"`, `reel rankings`, `clip`).

## Rebuild from the raw data

Raw SkillCorner data goes to `VENTAJA_DATA_DIR` (default `~/.cache/ventaja/raw`; a clone of [SkillCorner/opendata-basketball](https://github.com/SkillCorner/opendata-basketball) works) and the parquet build to `VENTAJA_BUILD_DIR` ([ADR-0002](docs/decisions/0002-raw-build-and-artifacts.md)). Then regenerate, in order:

```bash
uv run ventaja data pull --all && uv run ventaja data build --all   # ~380 MB
uv run ventaja model train --all
uv run ventaja decisions build --all --out artifacts/decisions
uv run ventaja curves build --all --out artifacts/curves
uv run ventaja player build --out artifacts
uv run ventaja frames build --all --out artifacts/frames
```

## Limits

Ten games is a small sample, so every ranking shows `n` and the player phrase only claims tendencies with at least 8 readable shots. The model does not know the passer's field of vision or the risk of long passes. On the whiteboard the defence does not react. The constants live in one file and change only through a decision record ([docs/decisions](docs/decisions)).

## Open source

MIT-licensed. Everything runs locally with open-source tools; the video's 3D shot and captures are reproducible from [scripts/video](scripts/video). Next steps: a Python package any team can point at its own tracking data, more games, and a defensive version that values the options a defence took away.
