# Live review session of layer 1

Script for the face-validation session of layer 1 (spec 5.5), planned for the **week of November 9 to 15, 2026**: one or two hours, live, watching 20 animated possessions one by one with Óscar as coach.

## Goal

The spec (5.5) requires, before opening the next layer, animating at least 20 randomly chosen possessions and checking with a coach that **the valued options match what he sees**. It does not measure model accuracy (the leave-one-game-out validation of ADR-0004 already does that); it judges whether the method makes basketball sense: whether the decision frame (ADR-0003) really is the moment of deciding and whether the value of each option (ADR-0004) ranks the options the way a coach would. Discrepancies are recorded and, if they are systematic, they change the method before going on.

## How the sample was generated

```bash
uv run ventaja review sample --all --n 20 --seed 7 --out docs/review/2026-11-sample
```

- Population: the non-excluded shots from the 10 games (those with a decision frame and a valuation in `decisions`).
- Sample stratified by decision-frame rule (`gather`, `last_dribble`, `touch_start`) in proportion to their frequency (largest-remainder rounding, at least one shot per rule), without replacement within each rule, with `random.Random(7)`. The allocation and the starting totals are in the header of `review.md`.
- For each shot there is a GIF (`{shot_id}.gif`) from 3 s before the decision frame to 1 s after the release, at 12 fps, with only the frames of the shot's possession. The GIFs are not versioned: they are regenerated with the command above (about 45 s). What is versioned is `review.md`.

How to read the GIF: attackers colored by the **adjusted value** of their option (fixed scale 0.6-1.5 points, `viridis`: purple low, yellow high), defenders in gray, ball in orange, shooter with a black outline, jersey number above each player. At the decision frame the animation freezes for 1 s and shows the **projected** position of each receiver (hollow circle, joined by dots to his current position) and a red arrow from the shooter to the best alternative. The title carries the shot, rule, shot clock and cost. Below each GIF, in `review.md`, is the options table (`*` shooter, `>` best alternative) with probability, value, viability and adjusted value. If no pass is viable (clock < 2 s), there is no best alternative and no `>`, the cost is 0 and `good_read` shows as "— (no viable pass)".

## What to look at in each possession

1. **Is the frame the moment of deciding?** On jump shots it is 0.4 s before the release (`gather`); on finishes, the last dribble (`last_dribble`) or the start of the touch (`touch_start`), capped at 2.4 s before the release. Does it match the instant at which you would say the player has already decided to shoot? Is it late (the decision came earlier, at the catch or at the last pass) or early?
2. **Do the highest-valued options match what a coach sees?** Is the order in the table (and the colors) reasonable? Is there a clearly open teammate the model gives no value to, or a covered one it overvalues?
3. **Is the cutter's projection reasonable?** The receiver is valued where he would be when the pass arrives (velocity × flight time, capped at 10 ft). Does the hollow circle land where the ball would go, or does the projection take the player to absurd places (out of bounds, behind the basket)?
4. **Is the `lane_blocked` flag credible?** It fires on 59% of passes (with a 2 ft margin at the ends of the line) and multiplies viability by 0.4. In the table it shows as `viab 0.40`. Was there really a defender in the passing line, or was the pass playable?
5. **Does it make sense to value the shot by what it was rather than by where the shooter was?** The shot row takes the zone and points from the event (a layup is worth 2 even if the last dribble was behind the arc), but distance, angle and defenders are measured at the decision frame. On finishes, does that mix describe the decision well? The 11 valid shots in the `far`/`backcourt` zone are now all jump shots (8 heaves), valued as threes.

6. **Is the 2.4 s cap on finishes reasonable?** Since the ADR-0003 amendment, a layup, dunk, hook, lob or floater is never judged more than 60 frames (2.4 s) before the release, even if the last dribble or the start of the touch came earlier. On the affected shots, does the frozen frame already fall on the decision to attack the rim, or does the cap cut too early (or too late)?

## How discrepancies are recorded

In `docs/review/2026-11-sample/review.md`, each shot ends with three blank lines. During the session they are filled in like this:

```text
Decision frame: ok / wrong → wrong: the decision is at the catch, 1 s earlier
Valued options: ok / wrong → ok
Comment: the cut by 23 is well projected; lane_blocked doubtful on the pass to 5
```

Keep `ok` or `wrong` (deleting the other) and, after the arrow, the reason. At the end the `wrong` entries are counted by type of problem and the filled-in `review.md` is versioned.

## What happens next

- If a discrepancy is **systematic** (it repeats across several possessions with the same cause), the method is fixed: constants in `value/params.py` (for example `LANE_END_MARGIN`, `LANE_BLOCKED_FACTOR`, `PROJECTION_CAP`, `GATHER_FRAMES`) or rules in `decision/frame.py`, always through a **new ADR**, and the model and the decisions are regenerated. This happens **before opening layer 2**.
- If the discrepancies are isolated, they are noted as known limits in the layer 1 documentation and nothing changes.

## Outcome of the November 2, 2026 session

The 20 possessions of the sample were reviewed with Óscar as coach. Decision frame: 19 `ok` and 1 `wrong`. Valued options: 17 `ok` and 3 `wrong`; the three `wrong` were passes penalized by `lane_blocked` with a defender in the middle of the lane. The answers are in [`2026-11-sample/answers-2026-11-02.json`](2026-11-sample/answers-2026-11-02.json) and copied into `2026-11-sample/review.md`. The rule change (passing lane) is decided in [ADR-0005](../decisions/0005-passing-lane-after-review.md).

After [ADR-0007](../decisions/0007-shot-clock-off.md) (a shot clock at 0.0 is the clock switched off, unknown), `review.md` was regenerated with the retrained model and the answers were copied again. The sample is the same (seed 7) and the four shots that motivated ADR-0005 read the same: Kurucs, Andric and Gonzalez with the best alternative on the flagged receiver and `good_read` false; Spagnolo with the pass covered and `good_read` true. The "no viable pass" cases drop from 116 to 40 across the 10 games. The R18 amendment to ADR-0007 (a clock that runs out in the second before the decision stays at 0.0) regenerated `review.md` again with the answers copied: the sample and the reading of the four shots do not change (costs 0.797 / 0.342 / 0.134 and Spagnolo 0), and the "no viable pass" cases go from 40 to 48.
