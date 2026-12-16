# ADR-0001: tracking orientation

## Context

SkillCorner tracking arrives in camera orientation, while events already come in attacking orientation (offensive hoop at negative x). This was verified on the 156 shots with `location` in game 114243: when the tracking is rotated 180° (`x, y → -x, -y`) whenever `possessions.left_hoop` is `False`, all 156 match the event position to within 4 ft.

## Decision

All project geometry is done in attacking orientation, with the offensive hoop at `HOOP = (-40.7, 0.0)` (fitted on 1,433 shots with a mean error of 0.03 ft). The rotation is applied only once, when the `Snapshot` is built in `decision/align.py`, via `geometry.court.orient_to_offense` / `orient_frame`.

## Consequences

Nothing upstream of `align.py` reads `left_hoop`; downstream modules always assume the same frame of reference and need no branches for attacking direction. The cost is that any consumer that reads raw tracking outside `align.py` must orient it explicitly.
