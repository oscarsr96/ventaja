# ADR-0002: separate raw data and build, and version derived artifacts

## Context

The raw SkillCorner data weighs about 380 MB for the 10 games (≈343 MB of tracking, 32-43 MB gzipped per game, and ≈35 MB of events) and is hosted on a third party's GitHub LFS, whose bandwidth quota we do not control. The competition rules exclude "the data" from the repository, and the dataset is MIT.

Measured on game 114243: building the full tracking takes 2.48 s wall time and about 422 MB peak RSS; the resulting parquet takes 19.0 MB and has 847,253 rows (77,023 non-empty frames x 11 rows). 47.6 % of the 146,870 frames are empty (dead time, broadcast cuts) and generate no rows. The writer accumulates batches of 50,000 frames in columns, concatenates them with `pl.concat` and writes once with `write_parquet` (pyarrow is not installed, so there is no `ParquetWriter`); a batched sink remains a possible improvement. Events are dumped to 20 parquet tables per game, in snake_case and with canonical player ids.

## Decision

Raw data (`VENTAJA_DATA_DIR`, SkillCorner layout, never versioned) is separated from the build (`VENTAJA_BUILD_DIR`, tidy parquet). `ventaja data build` is idempotent and is the way to recompute from scratch. Events and tracking are always read from parquet, never from the JSON/JSONL. The metadata (each game's `game_data.json` and `matches.json`) are small files and, for now, the loaders read them directly as JSON; for the next layer a `build_meta` is planned that dumps them to parquet (tables `games`, `players` and `matches`) with their DuckDB views.

Later layers will version the **derived artifacts** in the repo (trained model, per-shot decision tables, player cards; a few MB) so that the jury can use the tool without downloading the ~380 MB.

Rejected alternatives: (a) reading the JSON/JSONL directly every time (reparsing it on each access is slow and does not allow SQL; for reference, the full build of the 10 games with tracking takes about 23 s and is done only once); (b) versioning the raw data (forbidden by the rules and too large); (c) a DuckDB file instead of parquet (less portable, and Polars does not read it directly).

## Consequences

The build is fast and reproducible, and the repo stays small. CI runs the real pipeline on one game, with the raw data cached, and weekly on all 10.

Shell note: in zsh, `VAR=... time cmd` does not parse; use `env VAR=... time cmd` or run under bash.
