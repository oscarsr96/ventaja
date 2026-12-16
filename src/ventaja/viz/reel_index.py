"""The reel's ``index.md`` (English): a header, then one table and its GIFs per ranking."""

from collections.abc import Mapping
from datetime import date
from typing import Any

import polars as pl

from ventaja.value.params import LATE_MIN_CLOCK, MIN_RANK_ADVANTAGE, MIN_RANK_CONFIDENCE

__all__ = ["SECTIONS", "UNAVAILABLE", "write_index"]

UNAVAILABLE = "(clip not available"

# (ranking key, heading, metric column header)
SECTIONS = (
    ("worst", "Worst decisions", "Cost"),
    ("best", "Best reads", "Margin"),
    ("late", "Lost moments", "Lag"),
)

_INTRO = {
    "worst": (
        "The shots with the highest cost at the decision frame: the best passing alternative "
        "was worth more than the shot (cost = best alternative − shot)."
    ),
    "best": (
        "Good reads (the shot was worth at least as much as the best pass) sorted by margin "
        "= shot − best alternative."
    ),
    "late": (
        "Curve verdict `late`: the shooter had an advantage of at least "
        f"{MIN_RANK_ADVANTAGE:.1f} s, it closed and he kept the ball until the shot "
        "(`held_to_decision`). Decisions with less than "
        f"{LATE_MIN_CLOCK:.1f} s on the shot clock are left out: there the window is closed by "
        "the shot clock, not by the shooter. Sorted by the value lost (best pass of the window "
        "− shot) and, on ties, by the lag between the end of the advantage and the decision "
        "frame; the clip starts earlier so that the window can be seen."
    ),
}


def _num(value: float | None, spec: str = ".2f") -> str:
    return "—" if value is None else format(value, spec)


def _metric(kind: str, row: Mapping[str, Any]) -> str:
    if kind == "worst":
        return f"{_num(row['cost'])} pts"
    if kind == "best":
        return f"{_num(row['margin'])} pts"
    return (
        f"{_num(row['release_lag_seconds'], '.1f')} s "
        f"(advantage {_num(row['advantage_seconds'], '.1f')} s)"
    )


def _row(kind: str, row: Mapping[str, Any]) -> str:
    clock = "—" if row["shot_clock"] is None else f"{_num(row['shot_clock'], '.1f')} s"
    alt = (
        "—"
        if row["best_alt_value"] is None
        else f"{row['best_alt_player']} ({row['best_alt_type']}) {_num(row['best_alt_value'])}"
    )
    cells = [
        str(row["rank"]),
        row["game_label"],
        f"{row['shooter']} ({row['team']})",
        f"Q{row['period']} · {clock}",
        f"{_num(row['shot_value'])} ({row['rule']})",
        alt,
    ]
    if kind == "late":
        cells.append(f"{_num(row['lost_value'])} pts")
    cells.append(_metric(kind, row))
    if kind == "late":  # the value lost: the best pass inside the window, and whose it was
        peak = row["window_peak_value"]
        cells.append("—" if peak is None else f"{row['window_handler']} {_num(peak)}")
    cells.append(row["headline_en"] or "—")
    return "| " + " | ".join(c.replace("|", "/") for c in cells) + " |"


def _section(
    kind: str,
    heading: str,
    metric: str,
    table: pl.DataFrame,
    gifs: Mapping[tuple[str, str], str],
    failures: Mapping[tuple[str, str], str],
) -> list[str]:
    lines = [f"## {heading}", "", _INTRO[kind], ""]
    if table.height == 0:
        return [*lines, "No shot passes the filter.", ""]
    window = " Best pass in the window |" if kind == "late" else ""
    lost = " Value lost |" if kind == "late" else ""
    lines += [
        f"| # | Game | Player | Quarter and shot clock | Shot | Best alternative |{lost} {metric} "
        f"|{window} Headline |",
        "|---:|---|---|---|---|---|"
        + ("---|" if kind == "late" else "")
        + "---|"
        + ("---|" if kind == "late" else "")
        + "---|",
        *(_row(kind, r) for r in table.iter_rows(named=True)),
        "",
    ]
    for r in table.iter_rows(named=True):
        lines += [f"### {r['rank']}. {r['shot_id']} — {r['shooter']}", ""]
        gif = gifs.get((kind, r["shot_id"]))
        reason = failures.get((kind, r["shot_id"]), "no clip")
        lines += [f"![{r['shot_id']}]({gif})" if gif else f"{UNAVAILABLE}: {reason})", ""]
    return lines


def write_index(
    tables: Mapping[str, pl.DataFrame],
    gifs: Mapping[tuple[str, str], str],
    failures: Mapping[tuple[str, str], str],
    *,
    game_ids: list[int],
    game_labels: list[str],
    trained_at: str,
    n: int,
    excluded_low_confidence: int,
) -> str:
    """Markdown of the reel: header, then the three sections with their tables and GIFs."""
    games = ", ".join(f"{label} ({g})" for g, label in zip(game_ids, game_labels, strict=True))
    lines = [
        "# Decision reel — layer 2",
        "",
        f"- Date: {date.today().isoformat()}",
        f"- Games ({len(game_ids)}): {games}",
        f"- Model: trained on {trained_at}",
        f"- Top {n} per section. Common filter: rule not excluded and confidence ≥ "
        f"{_num(MIN_RANK_CONFIDENCE, '.1f')} (players detected at the decision frame); "
        f"{excluded_low_confidence} decisions were left out by confidence. Worst and best also "
        "need some viable pass at the decision frame; lost moments do not.",
        f"- Clips: {sum(t.height for t in tables.values()) - len(failures)} generated, "
        f"{len(failures)} clips not available.",
        "",
        "Each clip shows the court on top (attackers colored by the value of their option, "
        "red arrow to the best alternative at the decision frame) and the advantage curve "
        "below: in orange the window of the verdict, in gray the earlier advantages (of other "
        "ball handlers, or of the same one before the window). The clock is the shot clock.",
        "",
    ]
    for kind, heading, metric in SECTIONS:
        lines += _section(kind, heading, metric, tables[kind], gifs, failures)
    return "\n".join(lines)
