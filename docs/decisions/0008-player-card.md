# ADR-0008: player and team card, with season cross-reference

## Context

The spec (§2, "Player card") asks, for each player, for the value of his shots against that of the best option, the decision cost by clock, the alternative he ignores most and a profile phrase, cross-referencing what is seen in the tracking with his season profile from the SkillCorner aggregates. §5.4 sets how the cost is aggregated: by player, team, clock band (24-14, 14-6, 6-0 s) and type of ignored alternative. §9 warns of the main risk: that "there was something better" is read as an unfair judgment of the player. The card must always show the breakdown and the sample size, and the phrase must describe, not accuse.

The 10 games give 1,351 valued shots from 190 shooters, with a median of 6 shots per player. Óscar decided (November 2, 2026) that **the card exists from 1 valued shot**: nobody is hidden, but nothing is claimed that the sample does not support.

## Decision

**Who gets a card.** Every shooter with at least one valued decision (`rule != "excluded"`) in the games with built decisions. The name ("First Last") and the team come from `meta/players`, which is the team he played the tracked games with (in these 10 games nobody appears with two teams), and the team name comes from `meta/games`. Without `meta/players`, the name is the id and the team is null.

**Metrics** (`profile/aggregate.py`, over the non-excluded decisions):

- `n_shots`, `n_readable` (`good_read` not null) and `n_low_confidence` (confidence < `MIN_RANK_CONFIDENCE`).
- Mean value of the shot against that of the best alternative, `mean_cost` and `good_read_share`. All are computed **only over the readable decisions**. A decision without a viable pass has cost 0 by construction, so including it in the mean would lower the cost without any read having taken place. `total_cost` does sum all decisions.
- Mean cost by clock band (`CLOCK_BUCKETS`, membership in `value/clock.py`, shared with the `cost_falls_with_clock` diagnostic). The first band has no ceiling, because a clock somewhat above 24 also opens the possession, and the last one includes 0.0. A null clock (off, ADR-0007) falls in no band; the card counts it separately.
- By alternative type (`ALT_TYPES`), the number of decisions with cost greater than `ADVANTAGE_TOLERANCE` whose best alternative is of that type, and their mean cost. `ignored_alt` is the most frequent type; ties are broken by the order of `ALT_TYPES`.
- Lost moments, from the curves (ADR-0006): `n_late_held` (`late` verdict with `held_to_decision`), its share over the shots with a curve, the mean delay and the share of `during` verdicts. After review R7, `n_late_held`, `late_held_share` and `mean_lag_held` apply the same clock floor as the reel (layer 3 amendment of ADR-0006): only decisions with a null clock or ≥ `LATE_MIN_CLOCK` = 2.5 s count, because below that it is the clock, not the shooter, that closes the window. `n_with_summary` still counts all shots with a curve.
- **Nulls, never zeros.** A mean or share with an empty denominator stays null. A player with 1 shot has nulls in the bands and alternatives he has not touched.

**Season** (`profile/season.py`). The per-team rows of the `shots` and `drives` aggregates are summed. The `total` row (`team_id` null) is never used, so as not to double-count a traded player. Computed: games, attempts, FG, share of threes, of catch-and-shoot shots and of contested shots, FG with no defender nearby, the mix of the five main zones, the mean distance and the drives block (pass out, shot off the dribble, near the rim). They are **raw rates, not shrunk** toward the mean as `Priors` does. The card describes that player's season, it does not estimate his talent, and with hundreds of attempts per player shrinkage would barely change anything. The zone mix of the tracked games comes from the shot options of the decisions (`backcourt` and `far` go to "other"), and `shift_{zone}` is the tracked share minus the season share. `drives` is optional: without that table, the drives block stays null.

**LIGA (league) row.** `players.parquet` carries a row with `player_id = 0`, `name = "LIGA"` and a null team, with the same metrics over all decisions. It also carries two league season keys weighted by attempts over the per-team rows: `season_cns_share = Σ cns_attempts / Σ attempts` (0.456) and `season_contested_share = Σ contested_attempts / Σ attempts` (0.684). The phrase and the ranking thus have the reference at hand, in the same table. `find_player` never returns it, `player rank` excludes it and it has no phrase. A separate `league.parquet` table was ruled out because it forced every reader to open two files to compare.

**Phrase** (`profile/phrase.py`, in es and en). The rules and their thresholds (in `value/params.py`) are:

1. **Sample.** With fewer than `PROFILE_MIN_SHOTS` = 8 readable shots, the phrase is only "With {n} valued shots the sample is small" (singular with 1). After review R6 it no longer adds rule 5: previously, 28 of the 124 small-sample phrases carried a clock clause based on 2 to 4 shots. The threshold is measured in readable shots: when there are non-readable shots (`n_readable < n_shots`), the opening states both figures (review R5, which refines R4): Jordan Walker, with 2 shots and 1 readable, reads "With 1 readable shot of 2 valued the sample is small"; when they match, the short form remains. No trend is claimed below 8. It is the minimum support for claiming anything; the minimum for having a card is still 1.
2. **Read versus the league.** "Picks the shot well" if `good_read_share` ≥ the league's + `PROFILE_READ_DELTA` (0.08). Otherwise, "usually has a better pass available" if `mean_cost` ≥ the league's + `PROFILE_COST_DELTA` (0.05). Otherwise, "decides at the league average".
3. **Alternative.** "The option he most often leaves is {alternative}", if `ignored_alt` has at least `PROFILE_ALT_MIN` = 3 decisions.
4. **Lost moments.** "Tends to shoot once the advantage has faded" if `late_held_share` ≥ `PROFILE_LATE_SHARE` (0.25).
5. **Clock** (review R6, relative to the league). For each band with at least `CLOCK_MIN_SHOTS` = 2 readable shots, the excess over the league is computed, `band_cost − league cost for the band`. With two or more bands, the phrase says "his cost is highest with {plenty of clock / mid clock / the clock running out}" (es: «su coste es más alto con {mucho reloj / el reloj medio / el reloj agotándose}») and names the band with the largest excess if it exceeds the smallest excess by `PROFILE_COST_DELTA` or more. Comparing the player's bands against each other did not work: the league cost already rises 0.07 from the first band to the last (more than `PROFILE_COST_DELTA`), so a player who exactly followed the league "rose with the clock running out". And "rises with plenty of clock" made no sense for the first band.
6. **Season** (second sentence, only if there is a season block). "In these games he shoots more from {zone} than over his season" if the largest `shift` is ≥ `PROFILE_ZONE_SHIFT` (0.15). After review R3, the catch-and-shoot clauses ("most of his season shots come off the catch", review R8: before it said "is mainly a catch-and-shoot shooter", which labeled as shooters centers who barely shoot from outside) and the contested clause are **relative to the league**: they appear only if the player's share is ≥ the league's + `PROFILE_SEASON_DELTA` (0.10). With an absolute threshold, "most of his shots are contested" described almost everyone, because the league mean is 0.684.

**Breakdown and viability on the card** (§9). Besides the tables by clock and by alternative, the "Value" block of `player show` and `player team` always says that the value of the alternatives is discounted by the viability of the pass (lane, distance, clock below 2 s), and how many of the player's decisions had no viable pass (`n_shots − n_readable`): they count with cost 0 and are left out of the means. The card is in English by default; `--lang es` prints the whole card in Spanish (amendment of 2026-12-16; before, only the note and the phrase switched language and the labels were Spanish).

The "By shot clock" block ends with `unknown clock: {n} decisions` (`n_readable` minus the sum of the bands: the readable decisions with a null clock), and the title of the alternatives block says what it counts: "By alternative (decisions with cost > 0.10)". The clock threshold in the viability note is written from `SHOT_CLOCK_MIN_PASS`, not as a literal (review R9). In the phrase, the article is part of the zone or band name ("from above the break", "from the restricted area", "with mid clock"); the season zone table uses the labels without the article.

The vocabulary is descriptive ("usually has a better pass", "the option he most often leaves"). It never uses "misses", "gets it wrong" or "bad decision".

**Artifacts.** `players.parquet` and `teams.parquet` have explicit schemas (`PLAYERS_SCHEMA`, `TEAMS_SCHEMA`) and are written atomically. Each scalar of the card is a column. The blocks are flattened with prefixes (`clock_{band}_{n,cost}`, `alt_{type}_{n,cost}`, `season_*`, `tracked_*`, `shift_*`), `games` is a list, and they carry `built_at` (ISO UTC) and `model_trained_at`. They are built in the build (`players/`) or in `artifacts/` with `--out artifacts`. Since they are not per-game files, `artifact_dir("players")` resolves to `artifacts/` and not `artifacts/players/`. DuckDB exposes them as `player_cards` and `team_cards`. CLI: `ventaja player build | show | rank | team`.

## Consequences

Real figures (`ventaja player build`, November 2, 2026):

| figure | value |
|---|---:|
| players with a card | 190 (17 teams) |
| shots per player: min / p25 / median / p75 / max | 1 / 4 / 6 / 10 / 30 |
| players with ≥ 8 shots / ≥ 15 / with 1 shot | 67 / 18 / 19 |
| LEAGUE: shots (readable) | 1,351 (1,303) |
| LEAGUE: shot value vs. best alternative | 0.959 vs. 1.017 |
| LEAGUE: mean cost over readable / good reads | 0.199 / 41.4 % |
| LEAGUE: late with the ball (with clock floor, R7) / during the advantage | 13.5 % (182 of 1,351; before 15.4 %, 208) / 46.0 % |
| LEAGUE: cost by clock 24-14 / 14-6 / 6-0 (n) | 0.164 / 0.205 / 0.234 (402 / 638 / 175) |
| LEAGUE: readable with unknown clock | 88 |
| team with lowest / highest mean cost | Real Madrid 0.107 / Basquet Girona 0.255 |

Team cards, by mean cost. **14 of the 17 teams have a single tracked game** (only Leche Rio Breogan, Casademont Zaragoza and Dreamland Gran Canaria have two), so a team card describes one or two games, not a season:

| team | games | players | shots (readable) | mean cost | late with the ball |
|---|---:|---:|---:|---:|---:|
| Real Madrid | 1 | 11 | 68 (68) | 0.107 | 22.1 % |
| Bitci Baskonia | 1 | 10 | 67 (65) | 0.159 | 11.9 % |
| Valencia BC | 1 | 10 | 70 (66) | 0.175 | 12.9 % |
| Lenovo Tenerife | 1 | 11 | 65 (62) | 0.178 | 12.3 % |
| San Pablo Burgos | 1 | 10 | 76 (76) | 0.183 | 10.5 % |
| Leche Rio Breogan | 2 | 12 | 134 (130) | 0.188 | 9.7 % |
| CB UCAM Murcia | 1 | 11 | 65 (63) | 0.190 | 18.5 % |
| Coviran Granada | 1 | 11 | 75 (73) | 0.193 | 16.0 % |
| Casademont Zaragoza | 2 | 13 | 130 (128) | 0.194 | 15.4 % |
| Club Joventut Badalona | 1 | 9 | 73 (72) | 0.209 | 17.8 % |
| BC Barcelona | 1 | 11 | 62 (58) | 0.215 | 14.5 % |
| BC MoraBanc Andorra | 1 | 12 | 77 (76) | 0.216 | 22.1 % |
| Malaga | 1 | 12 | 65 (58) | 0.218 | 7.7 % |
| Dreamland Gran Canaria | 2 | 16 | 119 (113) | 0.221 | 7.6 % |
| Bilbao Basket | 1 | 10 | 72 (65) | 0.233 | 12.5 % |
| BAXI Manresa | 1 | 10 | 66 (64) | 0.251 | 16.7 % |
| Basquet Girona | 1 | 11 | 67 (66) | 0.255 | 6.0 % |

**Finding: over the readable decisions, the league cost rises as the clock runs out** (0.164, 0.205 and 0.234). It is the opposite of what the layer 1 diagnostic expected (`cost_falls_with_clock`, ADR-0004). The "drop" in the 6-0 band seen before (0.184 in ADR-0007, after R18) came from the rows without a viable pass: they have cost 0 by construction and all 48 are in that band (223 valid decisions versus 175 readable), because a clock below 2 s voids the passes. Without them, the trend is monotonic and increasing. The `cost_falls_with_clock` diagnostic keeps its own convention (all valid rows) and stays as `xfail`. The card uses the readable convention, which is the one that answers "how much does he leave on the table when there was a read?".

The phrases over 190 players (after reviews R6 to R8): 124 are only the small-sample note, none with a clock clause (before 28). Of the 66 with 8 or more readable shots, the read versus the league gives "picks well" in 21, "usually has a better pass" in 20 and "at the average" in 25. The alternative appears in 50, lost moments in 17 (before 20) and the clock, now relative to the league, in 57 (before 50, and 78 counting the small-sample ones). In the season phrase, the zone shift appears in 27, catch-and-shoot in 17 and contested in 5. All players have a season block and 184 have drives.

The three players who lose rule 4 with the clock floor are Chris Duarte, Kevin Punter and Dylan Ennis. Duarte is the clear case: his 4 lost moments (`shot-179612-1-37`, `-3-89`, `-3-104`, `-4-108`) had between 0.92 and 1.92 s on the clock, none readable (no viable pass), so his share goes from 28.6 % to 0. Ennis drops from 5 to 3 (27.8 % to 16.7 %) and Punter from 4 to 3 (28.6 % to 21.4 %). His phrase is now "Usually has a better pass available; the option he most often leaves is the open corner; his cost is highest with mid clock. In these games he shoots more from above the break than over his season."

**Honesty about `n`.** The card header always shows the shots and the readable ones, and `player rank` shows `n` on every row. `--min-shots` counts valued shots (`n_shots`), while the phrase threshold counts readable shots. With `--min-shots 1` (the default) the first by mean cost is a player with 1 readable shot (Jordan Walker, 0.968). With `--min-shots 8` the top three are Grant Golden (0.447, n 10), Marco Spissu (0.412, n 12) and DeWayne Russell (0.367, n 30). The difference between the two lists is the reason for showing `n` and for the phrase not claiming trends below 8.

**What the card does NOT claim.** It does not say that a player decides badly: it says how much expected value the best viable alternative had according to a model trained on 10 games (ADR-0004), at the chosen decision frame (ADR-0003). It does not correct for tactical context (a play designed for him, the score, the expected defense). Season rates are raw and do not adjust for opponent or minutes. The phrase with fewer than 8 readable shots only states the sample (since R6, without a clock clause), and there is no team phrase: a team is the sum of its shooters over one or two games.

**Maintenance.** `artifacts/players.parquet` and `artifacts/teams.parquet` depend on the decisions, the curves, `meta/` and the aggregates. They are regenerated after the curves with `ventaja player build --out artifacts`, and are never edited by hand.
