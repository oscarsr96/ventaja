# ADR-0007: a shot clock at 0.0 means "off", not "zero"

## Context

During layer 2 (November 2, 2026) the shot clocks of the valued decisions in the 10 games were reviewed. 76 of the 1,351 valued shots had `shot_clock` at exactly 0.0. In 55 of them the game clock was below 24 s: at the end of a period the shot clock is switched off and the tracking reports it as 0.0. So 0.0 means shot clock off, mostly in end-of-period situations (55 of 76). In 50 shots the clock reads 0.0 for more than 1 s before the release (up to 19 s), which is impossible with a running clock.

Layer 1 treats `shot_clock < SHOT_CLOCK_MIN_PASS` (2 s) as "no viable pass" (ADR-0004), so 76 of its 116 decisions without a read were this artifact. The layer 2 curve inherited it: for example, in `shot-191313-4-132` the clock is at 0.0 for the last 3 s, the passes were voided and the curve counted a 4.6 s "lost moment" that was really the clock being off.

## Decision

In `Aligner._build` (`decision/align.py`), a raw `shot_clock` equal to `SHOT_CLOCK_OFF = 0.0` (new constant in `value/params.py`) is read as `None` (unknown). Everything else already knew how to handle an unknown clock:

- `viability(..., None)` does not apply the clock override: the pass is judged by distance and lane.
- The value model imputes the `shot_clock` feature with the training `fill` (the mean) and `shot_clock_low` is 0.
- The `cost_falls_with_clock` check ignores rows with a null clock.

A clock of 0.4 s is still 0.4 s: only the exact 0.0 changes. This rule was chosen over using the game clock (off if `game_clock < 24`) because it also covers the 21 shots with the clock at 0.0 outside that case and needs no other source.

**Amendment (2026-11-02, R18): a clock that runs out stays at 0.0.** The original version said that a buzzer-beater with the clock at 0.0 was harmless because at the decision frame the clock would still show a positive value. The data contradict this. We searched for the valued decisions with a null `shot_clock` whose raw clock, in the 25 frames before the decision frame, showed a positive value of 1 s or less. There are 8, and in all 8 the clock drops 0.04 per frame down to 0.0 between 2 and 14 frames before the decision and stays at 0.0 until the release. None of them is an end of period: the game clock reads between 51.8 and 333.6 s. Figures from the original rule (without the amendment):

| shot | rule | period | game clock at the decision | frames since the last positive reading | cost | `good_read` |
|---|---|---:|---:|---:|---:|---|
| `shot-178442-3-90` | gather | 3 | 262.2 s | 14 | 0.570 | no |
| `shot-178442-1-18` | gather | 1 | 284.7 s | 8 | 0.403 | no |
| `shot-178442-4-128` | last_dribble | 4 | 194.1 s | 5 | 0.393 | no |
| `shot-178442-4-119` | gather | 4 | 333.6 s | 11 | 0.161 | no |
| `shot-114243-3-111` | last_dribble | 3 | 79.9 s | 7 | 0.017 | no |
| `shot-114234-2-68` | gather | 2 | 51.8 s | 2 | 0 | yes |
| `shot-184439-4-124` | gather | 4 | 272.4 s | 5 | 0 | yes |
| `shot-188630-4-122` | gather | 4 | 181.8 s | 3 | 0 | yes |

These are clocks running out, not clocks switched off. `Aligner._build` now tells the two cases apart: a 0.0 reached by a countdown (some positive reading and no increase) within the `SHOT_CLOCK_EXPIRY_LOOKBACK` = 25 previous frames (1 s) stays 0.0, "expired", and voids the passes (ADR-0004). Only a 0.0 without that countdown is "off" (`None`). The velocity window already reads ±2 frames; for the clock, `snapshot` does a separate two-column read (`frame_idx`, `shot_clock`) over `[f − 25, f − 1]`, and only when the frame's reading is 0.0. `window` extends its single read 25 frames backward.

With a longer window, 6 more decisions appear that reach 0.0 by a countdown, between 33 and 88 frames before the decision: `shot-188630-1-1` (cost 0.80), `shot-178442-1-33` (0.59), `shot-178442-3-100` (0.55), `shot-184439-2-68` (0.35), `shot-191313-3-104` (0.10) and `shot-191313-4-132` (0.01). They are left as "off" on purpose. In all of them the game clock keeps running for more than 1 s with the shot clock at 0.0 before the release, which does not happen with a real violation (play stops): most likely the tracking did not record a clock reset. A clock that reached 0.0 more than 1 s earlier is not a reliable basis for voiding the passes. There are also doubtful cases within the one-second margin: even there the game clock keeps running until the release, so the amendment assumes the shot clock was a few tenths ahead of the real buzzer. With 0.5 s or less on the clock, there is no time for a pass anyway.

## Consequences

Everything was regenerated, in this order: model (`ventaja model train --all`), decisions (`artifacts/decisions/` and the build), checks, curves (`artifacts/curves/` and the build), review kit (`docs/review/2026-11-sample/review.md`, with the coach's answers copied over) and reel (`docs/reel/2026-11/index.md`).

| figure | before | after |
|---|---:|---:|
| valued shots with null clock | 20 | 96 |
| logloss / Brier / AUC (LOGO) | 0.6418 / 0.2256 / 0.6539 | 0.6417 / 0.2256 / 0.6540 |
| correlation with `shotQuality` | 0.5740 | 0.5756 |
| no viable pass (`good_read` null) | 116 | 40 |
| good reads | 41.9 % of 1,235 | 41.4 % of 1,311 |
| mean cost (median) | 0.178 (0.032) | 0.193 (0.071) |
| cost by clock 24-14 / 14-6 / 6-0 s | 0.161 / 0.204 / 0.146 (n 402 / 638 / 291) | 0.163 / 0.204 / 0.193 (n 402 / 638 / 215) |
| verdicts `during` / `late` / `none` / `no_window` | 521 / 529 / 269 / 32 | 558 / 528 / 233 / 32 |
| `late` with `held_to_decision` | 213 | 216 |
| advantage: median / p90 | 1.0 / 3.4 s | 1.0 / 3.6 s |
| `late` delay: median / p90 | 0.8 / 3.8 s | 0.8 / 3.5 s |

The 40 shots still without a viable pass have a real clock between 0 and 2 s. The model barely changes (the 76 rows go from clock 0 to the imputed mean). `lane_blocked` does not change (47.4 % of passes). The best alternative is `extra_pass` in 759 shots, `open_corner` in 242, `other` in 177, `post` in 80 and `rim_cut` in 53.

`cost_falls_with_clock` still fails, and now more clearly: the 6-0 s band no longer has the artifact's 76 zero costs. The drop at the end of the possession that ADR-0004 pointed out was largely the clock being off. It is kept as a diagnostic (CI with `--allow-fail`, `xfail` in the test with real data).

The four shots from the November 2 session read the same way the coach judged them: Kurucs, Andric and González with the best alternative at the indicated receiver (cost 0.794 / 0.342 / 0.133, `good_read` false) and Spagnolo blocked (cost 0, `good_read` true). `shot-191313-4-132` is no longer a 4.6 s lost moment (it is now a `late` with a 0.2 s delay) and drops out of the reel's top 3; `shot-114099-4-117` comes in. That change does not come from the clock but from the retraining: one row of its curve was 0.001 points below the tolerance and now exceeds it, so two streaks merge and the advantage goes from 0.2 to 4.0 s. The window length is sensitive to small model changes near `ADVANTAGE_TOLERANCE`.

The provisional figure 2 (`docs/figures/curve-shot-191313-4-132.png`) counted the artifact and is replaced.

**Consequences of amendment R18 (expired clock).** Everything was regenerated again in the same order (model, decisions, checks, curves, review kit with the copied answers, and reel). The curves were regenerated together with the sampling change of ADR-0006 (the decision frame always in the curve), so their verdicts mix the two effects.

| figure | ADR-0007 | after R18 |
|---|---:|---:|
| valued shots with null clock | 96 | 88 (8 with clock 0.0, expired) |
| logloss / Brier / AUC (LOGO) | 0.6417 / 0.2256 / 0.6540 | 0.6416 / 0.2256 / 0.6541 |
| correlation with `shotQuality` | 0.5756 | 0.5760 |
| no viable pass (`good_read` null) | 40 | 48 |
| good reads | 41.4 % of 1,311 | 41.4 % of 1,303 |
| mean cost (median) | 0.193 (0.071) | 0.192 (0.070) |
| cost by clock 24-14 / 14-6 / 6-0 s | 0.163 / 0.204 / 0.193 (n 402 / 638 / 215) | 0.164 / 0.205 / 0.184 (n 402 / 638 / 223) |
| verdicts `during` / `late` / `none` / `no_window` (with R16) | 558 / 528 / 233 / 32 | 621 / 486 / 217 / 27 |
| `late` with `held_to_decision` (with R16) | 216 | 208 |

The 8 shots with the expired clock lose the read (`good_read` null, cost 0). Among them are the three high costs from the table above (0.57, 0.40 and 0.39). In the curves, rows with the clock at 0.0 after a countdown no longer "revive" the passes right after the buzzer. In exchange, several of those shots enter the lost-moment ranking with windows that close when the clock drops below 2 s (ADR-0006). The four session shots read the same (cost 0.797 / 0.342 / 0.134; Spagnolo 0). `cost_falls_with_clock` still fails.
