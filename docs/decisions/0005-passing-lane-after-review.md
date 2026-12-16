# ADR-0005: passing lane rule after the live session

## Context

On November 2, 2026 Óscar, as coach, reviewed 20 possessions live from the `docs/review/2026-11-sample` sample (seed 7). His answers are in [`answers-2026-11-02.json`](../review/2026-11-sample/answers-2026-11-02.json). Result: decision frame 19 `ok` and 1 `mal`; valued options 17 `ok` and 3 `mal`.

The three `wrong` on the options are passes that the model penalized for `lane_blocked` (ADR-0004: a defender less than `LANE_WIDTH` = 3 ft from the passer→projected receiver segment and more than `LANE_END_MARGIN` = 2 ft from both ends, viability × 0.4):

- `shot-191313-2-46`, pass to jersey 47 (Kurucs).
- `shot-191313-4-127`, pass to jersey 37 (Andric).
- `shot-191313-4-137`, pass to jersey 7 (Gonzalez); the coach's comment is "rushed shot".

In all three, the defender was in the MIDDLE of a 20-25 ft pass (8-9 ft from both ends), the receiver was free and the passer was stationary: a stationary passer beats him with a lob pass. The distance from the nearest defender to the receiver was 17.3 / 10.5 / 7.1 ft and the passer's `moving_to_hoop` was 3.6 / −1.1 / 1.3 ft/s.

The counterexample is `shot-114086-4-102` (Spagnolo): the coach writes "the pass outside is covered by the passing lane" and rates the options as `ok`. There the receiver had a defender at 11.6 ft, but the passer (Omoruyi) was moving towards the hoop at 13.5 ft/s (the `moving_to_hoop` of the shot row of `shot-114086-4-102` in `114086.options.parquet`, 13.54; the one in the receiver's row is the receiver's): with the passer at full speed there is no time to get past the lane defender.

Sensitivity of `lane_blocked` (percentage of passes blocked):

| Rule | Passes blocked | Base |
|---|---|---|
| Current (ADR-0004) | 59.0 % | the 5,404 pass rows in `artifacts/decisions/` |
| Current, session measurement | 56 % | only passes with some defender between the ends of the segment |
| Ends only | 25 % | session measurement |
| Rule B (this decision) | 47.4 % | the 5,404 pass rows after rebuilding |

## Decision

Rule B. A defender in the lane (same criterion: `perp < LANE_WIDTH` and `LANE_END_MARGIN < along < length − LANE_END_MARGIN`) blocks the pass if:

1. they are within `LANE_END_ZONE` = 6.0 ft of either end (close to the passer's or the receiver's hands: no lob pass helps there), or
2. they are in the middle and the receiver is not open: the receiver's nearest defender, at the projected position, is less than `LANE_OPEN_RECEIVER` = 6.0 ft away (the same threshold as `OPEN_DEF_DIST`), or
3. they are in the middle and the passer is driving: the passer's `moving_to_hoop` is `LANE_DRIVING_SPEED` = 4.0 ft/s or more.

If the defender is in the middle, the receiver is open and the passer is stationary, the pass is not blocked. `LANE_WIDTH`, `LANE_END_MARGIN` and `LANE_BLOCKED_FACTOR` do not change. The three new constants live in `value/params.py`.

This rule is chosen over the alternative of counting only the ends (25 %) because it keeps the two situations the coach distinguishes (receiver covered, passer at full speed) and only releases the case he considered playable. `lane_blocked` is not a model feature (it only enters `viability`), so the model is not retrained; the decisions are rebuilt.

## Consequences

Over the 5,404 pass rows, `lane_blocked` drops from 59.0 % to 47.4 %. Over the 1,351 valid shots, the mean cost rises from 0.159 to 0.178 points (more viable passes, higher best alternative), the proportion of good reads drops from 48.0 % to 41.9 % (of the 1,235 with a read; the 116 without a viable pass do not change) and the mean cost by clock is 0.161 (>14 s), 0.204 (14-6 s) and 0.146 (≤6 s); `cost_falls_with_clock` still does not hold and is not tuned. The best alternative is `extra_pass` in 714 shots, `open_corner` in 231, `other` in 162, `post` in 79 and `rim_cut` in 49.

The four shots from the session: Kurucs, Andric and Gonzalez switch to `lane_blocked` false (cost 0.793 / 0.345 / 0.131; `good_read` false in all three; best alternative `open_corner` / `extra_pass` / `extra_pass`; previously all three had cost 0 and `good_read` true); Spagnolo stays blocked (cost 0, `good_read` true, `open_corner`).

**ADR-0007 amendment (2026-11-02).** The cost figures in this section predate the clock-off rule ([ADR-0007](0007-shot-clock-off.md)). Afterwards: mean cost 0.193, good reads 41.4 % of 1,311 (40 without a viable pass), cost by clock 0.163 / 0.204 / 0.193; best alternative `extra_pass` 759, `open_corner` 242, `other` 177, `post` 80, `rim_cut` 53. `lane_blocked` stays at 47.4 %. The four shots from the session read the same: Kurucs, Andric and Gonzalez with cost 0.794 / 0.342 / 0.133 and `good_read` false; Spagnolo blocked, cost 0. After the R18 amendment of ADR-0007 (expired clock): mean cost 0.192, good reads 41.4 % of 1,303 (48 without a viable pass), cost by clock 0.164 / 0.205 / 0.184; best alternative `extra_pass` 757, `open_corner` 242, `other` 173, `post` 78, `rim_cut` 53; the four shots from the session, with cost 0.797 / 0.342 / 0.134 and Spagnolo 0, read the same.

The reduction is smaller than expected in the session (it was expected to fall below 45 %; it ends at 47.4 %). The real-data test requires less than 0.50.

Two observations remain for layer 2, without touching layer 1: (1) the passer's field of vision, "ball handler can't see the open teammate arriving at the three" (`shot-114234-1-25`); (2) long, risky passes, "the pass is risky" (`shot-114243-4-140`, 37 ft with viability 0.77).

There is also the only `wrong` on the frame (`shot-114086-3-68`, "when he takes his steps on the layup"): a layup that the frame judges at the last dribble, 1.8 s before the release, while the coach places the decision at the gather steps. It is not changed on a single case; it will be monitored in case it recurs.
