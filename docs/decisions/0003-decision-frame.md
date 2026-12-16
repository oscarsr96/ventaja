# ADR-0003: decision frame

## Context

Layer 1 values each shot at the moment it is decided, not at the release. Measuring it at `start_frame` (the release) distorts finishes: 44 % are already in the air at that instant, and for them the median time between the last dribble and the release is 1.2 s (p10 0.8 s, p90 2.4 s); 268 of the 682 finishes have no dribble at all. The median `releaseTime` is 1.8 s (1.12 s for jump shots, 2.2 s for layups). Across the 1,459 shots of the 10 games, the types are: layup 486, dribblePullUp 277, catchAndShoot 230, offMove 141, floater 71, hook 69, dunk 42, tip 38, stepback 30, no type 26, postFadeaway 16, lob 11, shakeAndRaise 10, heave 9 and leaner 3; 81 shots have no `touch_id`.

## Decision

Óscar (coach and project owner) decides to move the frame for layups and dunks back to the last dribble or the start of the touch, instead of always measuring them at the release. Rules, in `decision/frame.py`:

- No `touch_id`, no type, or type `tip`: `excluded` (`no_touch`, `no_type`, `tip`).
- Jump shots (`JUMP_SHOT_TYPES`): `max(start_frame - GATHER_FRAMES, touch.start_frame)`, rule `gather`. `GATHER_FRAMES = 10` (0.4 s) approximates the start of the gather, below the shooters' median of 1.12 s.
- Finishes (`FINISH_TYPES`: layup, dunk, hook, lob, floater): last dribble with `frame <= start_frame` (`last_dribble`); if there is none, `touch.start_frame` (`touch_start`). Since the November 2 amendment, never more than `FINISH_MAX_LAG_FRAMES = 60` frames before the release (see below).
- Unlisted type: `excluded` with `unknown_type:<type>`.
- If the chosen frame has no tracking, it moves forward up to `NO_TRACKING_LOOKAHEAD = 10` frames (0.4 s); if none has tracking, `excluded` with `no_tracking`.

All constants live in `value/params.py` and only change through an ADR. Rejected alternative: always measuring at the release frame; it is the simplest, but it evaluates the defense and the spacing when the finish can no longer be undone.

## Consequences

Each shot has its own decision frame, and excluded shots are counted with their reason instead of being silently dropped. `ventaja snapshot SHOT_ID --decision` lets you inspect it. The cost is that `GATHER_FRAMES` is a fixed approximation and that finishes without a dribble depend on the start of the touch, which may come before the real intention to shoot.

## Amendment 2026-11-02: lag cap on finishes

The original rule set no limit on the time between a finish's decision frame and its release. In the final review of layer 1, with the model of the time, 24 of the 649 valid finishes were judged more than 60 frames (2.4 s) before the release (12 with `last_dribble` and 12 with `touch_start`), with maximums of 4.1 s (102 frames, `last_dribble`) and 9.3 s (233 frames, `touch_start`). The highest-cost shot in the whole sample, `shot-114243-3-108`, was judged 100 frames before the ball was released: at that temporal distance it is no longer the decision to shoot that is being evaluated, but an earlier play (a distant dribble in transition or the catch in the other half).

Decision: for `FINISH_TYPES`, `frame = max(candidate, start_frame − FINISH_MAX_LAG_FRAMES)`, with `FINISH_MAX_LAG_FRAMES = 60` (2.4 s, the p90 of the time between last dribble and release cited in the context) in `value/params.py`. The candidate is still the last dribble or the start of the touch, and the rule name does not change (`last_dribble` / `touch_start`); afterwards the `NO_TRACKING_LOOKAHEAD`-frame search is applied as before if the frame has no tracking. Jump shots do not change: their lag is already bounded by `GATHER_FRAMES`. The cap is one more approximation to be reviewed in the live session (question 6 of `docs/review/README.md`).

Result after regenerating: no finish exceeds 60 frames any more (maximum 60 for both `last_dribble` and `touch_start`; medians of 30 and 25 frames) and the number of valid shots does not change (1,351). `shot-114243-3-108` is now judged 60 frames before the release and remains the highest-cost shot (1.539 points).
