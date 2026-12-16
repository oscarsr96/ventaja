# ADR-0004: value model, pass viability and decision cost

## Context

At the decision frame (ADR-0003), layer 1 compares the shot taken with the four possible passes. It needs (a) a value in expected points for each option, (b) a discount for how hard it is for the pass to arrive, and (c) a cost rule. The spec (5.3-5.4) calls for an interpretable probability model, regularized with the season profile, and a viability with visible parameters, not learned ones.

## Decision

**Value model.** `value = P(score | features) × points` (`value/model.py`). Logistic regression (`C = 1.0`) on standardized features; only coefficients, means, scales and imputations are saved, in JSON (`models/value_model.json`), never the sklearn object. Features (`OPTION_FEATURES`, `value/features.py`): distance to the hoop and its square, angle, whether it is a three, distance to the nearest defender, defender between player and hoop, the defender's closing speed, speed towards the hoop, `prior_zone` (the player's season rate in that zone, shrunk towards the league rate with `K_SHRINK = 20` pseudo-attempts), shot clock and a low-clock flag (< 4 s). Nulls (clock off) are imputed with the training mean. The shot row describes the shot that was actually attempted: its zone comes from the event's `region` (or, if that is null or unknown, from the shooter's position), its points and `is_three` from the event's `three` field (3 if it is a three, 2 otherwise) and `prior_zone` from that zone; the remaining features (distances, angle, defenders, speeds, clock) are measured on the state at the decision frame. The pass rows describe a catch-and-shoot at the receiver's projected position (velocity × flight time, capped at 10 ft). The `backcourt` and `far` zones are worth 3 points. Logistic regression is chosen over a GBM because with about 1,350 shots a GBM overfits easily, the logistic is interpretable coefficient by coefficient (odds ratios in `ventaja model report`) and its calibration is reasonable without post-processing.

Leave-one-game-out validation on 1,351 shots: logloss 0.6418, Brier 0.2256, AUC 0.6539 and Pearson correlation 0.5740 with SkillCorner's `shotQuality` (figure in `docs/figures/calibration.png`). 108 of the 1,459 shots are excluded: 81 without `touch_id`, 20 without type and 7 tip-ins. The features with the most weight are `prior_zone`, the distance to the defender and the squared distance to the hoop.

Comparison by zone (spec 5.3; `zone_table` in `models/value_model.json`, printed by `ventaja model report`): mean out-of-sample prediction, observed rate in the 10 games and league rate from the season aggregates.

| zone | n | mean prediction | observed | league |
|---|---:|---:|---:|---:|
| restricted_area | 337 | 0.600 | 0.567 | 0.678 |
| paint_non_ra | 349 | 0.389 | 0.421 | 0.493 |
| mid_range | 152 | 0.331 | 0.329 | 0.406 |
| corner_3 | 101 | 0.398 | 0.337 | 0.378 |
| above_break_3 | 401 | 0.324 | 0.342 | 0.351 |
| backcourt | 8 | 0.040 | 0.000 | 0.047 |
| far | 3 | 0.096 | 0.000 | 0.120 |

The model tracks the observed rate in mid-range and above-the-break threes; it overestimates the corner (0.398 vs 0.337) and the restricted area (0.600 vs 0.567) and underestimates the non-restricted paint. The league rates (293 season games) are higher than those observed in these 10 games at the rim, in the paint and in mid-range; with these samples the sample effect cannot be separated from the effect of the zone assignment.

**Honest note on `prior_zone`.** The profiles are built from the season aggregates, which include the 10 games with tracking. Therefore the LOGO validation is not strictly out-of-sample for that feature: the outcome of the evaluated shot is inside its own prior. The effect is small (one shot diluted across a whole season of attempts and shrunk with K = 20), but the metrics may be somewhat optimistic.

**Pass viability** (`decision/cost.py`, `viability`). The shot always has viability 1.0. For a pass: 0 if the shot clock is below `SHOT_CLOCK_MIN_PASS = 2.0 s` (there is no time to pass and shoot); otherwise, `d = 1 − clamp((distance − 30) / (60 − 30), 0, 1)` with `PASS_DISTANCE_SOFT = 30 ft` and `PASS_DISTANCE_HARD = 60 ft`, multiplied by `LANE_BLOCKED_FACTOR = 0.4` if there is a defender in the passing lane. An unknown clock does not penalize. `adjusted_value = value × viability`.

**Cost.** Best alternative = maximum `adjusted_value` among the four passes (on a tie, the first). `cost = max(0, best_alternative − shot_value)`; `good_read` if the best alternative does not beat the shot. If no pass is viable (best `adjusted_value` = 0, typically with clock < 2 s) there is no alternative: the `best_alt_*` columns are null, `coste = 0` and `good_read` is null, because there was no read to make; good-read proportions are computed only over the non-null rows. `confidence` is the fraction of the 10 players detected (not extrapolated) in the frame.

**Alternative type** (`classify_alternative`), with `CUT_SPEED = 4 ft/s` and `OPEN_DEF_DIST = 6 ft`: `rim_cut` if in the restricted area or paint and moving towards the hoop at ≥ 4 ft/s; `open_corner` if in the corner three with the defender at ≥ 6 ft; `post` if in the paint without cutting; `extra_pass` if at an above-the-break three or mid-range and open; otherwise, `other`.

**Observation on `lane_blocked`.** With `LANE_END_MARGIN = 2 ft` (less than a typical guarding distance), the lane is marked as blocked in 59 % of pass options, so the 0.4 factor weighs heavily on the result. It is not tuned now: it will be reviewed in the live validation session (spec 5.5) with the animated possessions.

**Versioned artifacts.** `models/value_model.json` (model trained on the 10 games) and `artifacts/decisions/` with 20 parquet files: `{game_id}.parquet` (one row per shot, with `rule = "excluded"` and `reason` for the excluded ones) and `{game_id}.options.parquet` (one row per option of the valid shots, with the features in columns). `load_decisions`, `load_decision_options` and the DuckDB views `decisions` / `decision_options` read a single directory, chosen once by `decisions_dir`: `{build}/decisions/` if it contains any decision parquet, and otherwise these artifacts. They are never mixed: with a single-game build, the other games raise `DataNotFoundError` instead of being read from the package. This way `ventaja decisions show` and `ventaja sql` work in a freshly downloaded clone. To regenerate: `ventaja model train --all` and then `ventaja decisions build --all --out artifacts/decisions`.

All constants live in `value/params.py` and only change through an ADR.

## Consequences

The `lane_blocked` rule described here was modified after the live session of November 2, 2026: see [ADR-0005](0005-passing-lane-after-review.md).

**ADR-0007 amendment (2026-11-02).** A raw shot clock of 0.0 is the clock off and is read as unknown ([ADR-0007](0007-shot-clock-off.md)). The figures in this ADR predate that rule and are kept as history. After retraining: logloss 0.6417, Brier 0.2256, AUC 0.6540, correlation 0.5756; 40 shots without a viable pass (previously 116, 76 of them with the clock off); 41.4 % of the 1,311 with a read are good reads; mean cost 0.193; cost by clock 0.163 / 0.204 / 0.193 (24-14 / 14-6 / 6-0 s), so the drop at the end of the possession described below was largely the artifact. The zone table changes in the third decimal place. With the R18 amendment of ADR-0007 (a 0.0 reached by a countdown in the previous second is an expired clock and stays at 0.0), 8 decisions get their clock back at 0: logloss 0.6416, Brier 0.2256, AUC 0.6541, correlation 0.5760; 48 shots without a viable pass; 41.4 % of the 1,303 with a read are good reads; mean cost 0.192; cost by clock 0.164 / 0.205 / 0.184.

Every shot in the 10 games has a cost that can be explained option by option (`ventaja decisions show SHOT_ID`). Over the 1,351 valid shots the mean cost is 0.159 points (median 0). In 116 shots, all with less than 2 s of possession left, no pass is viable and they do not count as a read; of the remaining 1,235, 48 % are good reads. By clock band the mean cost is 0.148 (24-14 s), 0.184 (14-6 s) and 0.122 (6-0 s): it falls at the end of the possession (partly because the 116 shots without a viable pass have cost 0), but not monotonically, so the `cost_falls_with_clock` check fails. It is not tuned to make it pass: it is a diagnostic for the live session and CI allows it with `--allow-fail` (the other three checks are blocking). The best alternative is an `extra_pass` in 694 shots, `open_corner` in 205, `other` in 198, `post` in 79 and `rim_cut` in 59.

**Correction on the far zones.** An earlier version of this ADR attributed the 16 valid shots in the `far`/`backcourt` zone to finishes judged at a distant last dribble. That was not the case: 11 of the 16 were jump shots (`gather`), 8 of them heaves, and their zone was taken from the shooter's position at the decision frame. With the zone and points taken from the event, 11 shots remain in those zones (8 `backcourt` and 3 `far`), all jump shots (8 heaves, one catchAndShoot, one dribblePullUp and one shakeAndRaise) and all valued as threes; no finish falls in them any more.

**Declared biases.** (1) The best alternative is the maximum of four noisy pass values: even if each value were unbiased, their maximum is not, so the mean cost is biased upwards. (2) The model is fitted on shots that were actually taken and applied to teammates who did not shoot: the receivers' situations (a hypothetical catch-and-shoot at a projected position) need not resemble those of the training shots, and their probability is an extrapolation.

Accepted risks: viability is a heuristic with no learning, `lane_blocked` is probably over-triggered (59 % of passes) and the model has modest discrimination (AUC 0.65).
