"""Plain-text rendering of player and team cards for ``ventaja player`` (English or Spanish)."""

from ventaja.profile.card import PlayerCard, TeamCard
from ventaja.profile.phrase import Lang
from ventaja.profile.season import MAIN_ZONES
from ventaja.value.params import ADVANTAGE_TOLERANCE, SHOT_CLOCK_MIN_PASS

__all__ = [
    "ALT_LABELS_EN",
    "ALT_LABELS_ES",
    "ZONE_LABELS_EN",
    "ZONE_LABELS_ES",
    "render_card",
    "render_team",
]

ALT_LABELS_EN = {
    "rim_cut": "rim cut",
    "open_corner": "open corner",
    "extra_pass": "extra pass",
    "post": "post",
    "other": "other",
}
ALT_LABELS_ES = {
    "rim_cut": "corte al aro",
    "open_corner": "esquina abierta",
    "extra_pass": "pase extra",
    "post": "poste",
    "other": "otra",
}
# Zone labels of the season table (the phrase's zone names carry an article).
ZONE_LABELS_EN = {
    "restricted_area": "restricted area",
    "paint_non_ra": "paint",
    "mid_range": "mid-range",
    "corner_3": "corner",
    "above_break_3": "above the break",
}
ZONE_LABELS_ES = {
    "restricted_area": "zona restringida",
    "paint_non_ra": "pintura",
    "mid_range": "media distancia",
    "corner_3": "esquina",
    "above_break_3": "triple frontal",
}


def _num(value: float | int | None, spec: str = ".3f") -> str:
    return "-" if value is None else format(value, spec)


def _pct(value: float | int | None) -> str:
    return "-" if value is None else f"{value:.1%}"


def _plural(n: int, one: str, many: str) -> str:
    return f"{n} {one if n == 1 else many}"


def _es_num(value: float) -> str:
    """A threshold as the Spanish labels write it: shortest form, decimal comma."""
    return format(value, "g").replace(".", ",")


# Counted words of the cards, per language: (singular, plural).
_WORDS: dict[Lang, dict[str, tuple[str, str]]] = {
    "en": {
        "game": ("game", "games"),
        "shot": ("shot", "shots"),
        "readable": ("readable", "readable"),
        "player": ("player", "players"),
        "decision": ("decision", "decisions"),
    },
    "es": {
        "game": ("partido", "partidos"),
        "shot": ("tiro", "tiros"),
        "readable": ("legible", "legibles"),
        "player": ("jugador", "jugadores"),
        "decision": ("decisión", "decisiones"),
    },
}
# Every other label of the cards, per language.
_T: dict[Lang, dict[str, str]] = {
    "en": {
        "no_team": "no team",
        "value": "Value",
        "shot_vs": "  shot {shot} vs best alternative {alt}  [league {lshot} vs {lalt}]",
        "cost": "  mean cost {cost}  [league {lcost}]",
        "good": "  good read {good} of {n} readable  [league {lgood}]",
        "viability": "  alternative values discounted by pass viability "
        f"(lane, distance, shot clock under {SHOT_CLOCK_MIN_PASS:g} s)",
        "no_pass": "  no viable pass: {n} {word} (cost 0, left out of the means)",
        "by_clock": "By shot clock",
        "band": "band",
        "cost_col": "cost",
        "league_col": "league",
        "unknown_clock": "  unknown clock: {n} {word}",
        "alt_title": f"By alternative (decisions with cost > {ADVANTAGE_TOLERANCE:.2f})",
        "alt_col": "alternative",
        "lost": "Lost moments",
        "late": "  late with the ball in hand: {n} of {total} shots with a curve ({share}), "
        "mean lag {lag} s  [league {lshare}]",
        "during": "  shot during the advantage: {share}  [league {lshare}]",
        "season": "Season",
        "no_season": "  no season data",
        "season_line": "  {games}, {attempts} shots, FG {fg}, threes {threes}, "
        "mean distance {dist}",
        "season_line2": "  catch-and-shoot {cns} [league {lcns}], contested {cont} "
        "[league {lcont}], FG with no defender close {open}",
        "zone": "zone",
        "tracked": "tracked",
        "season_col": "season",
        "change": "change",
        "others": "others",
        "tracked_shots": "  ({n} tracked shots)",
        "no_drives": "  drives: no data",
        "drives": "  drives {n}: kick-out {kick}, pull-up {pull}, near the rim {rim}",
    },
    "es": {
        "no_team": "sin equipo",
        "value": "Valor",
        "shot_vs": "  tiro {shot} vs mejor alternativa {alt}  [liga {lshot} vs {lalt}]",
        "cost": "  coste medio {cost}  [liga {lcost}]",
        "good": "  buena lectura {good} de {n} legibles  [liga {lgood}]",
        "viability": "  valor de las alternativas descontado por la viabilidad del pase "
        f"(carril, distancia, reloj < {_es_num(SHOT_CLOCK_MIN_PASS)} s)",
        "no_pass": "  sin pase viable: {n} {word} (coste 0, fuera de las medias)",
        "by_clock": "Por reloj",
        "band": "tramo",
        "cost_col": "coste",
        "league_col": "liga",
        "unknown_clock": "  reloj desconocido: {n} {word}",
        "alt_title": f"Por alternativa (decisiones con coste > {ADVANTAGE_TOLERANCE:.2f})".replace(
            ".", ","
        ),
        "alt_col": "alternativa",
        "lost": "Momentos perdidos",
        "late": "  tarde con el balón en la mano: {n} de {total} tiros con curva ({share}), "
        "retraso medio {lag} s  [liga {lshare}]",
        "during": "  tiro durante la ventaja: {share}  [liga {lshare}]",
        "season": "Temporada",
        "no_season": "  sin datos de temporada",
        "season_line": "  {games}, {attempts} tiros, TC {fg}, triples {threes}, "
        "distancia media {dist}",
        "season_line2": "  tras recepción {cns} [liga {lcns}], con mano encima {cont} "
        "[liga {lcont}], TC sin defensor cerca {open}",
        "zone": "zona",
        "tracked": "seguidos",
        "season_col": "temporada",
        "change": "cambio",
        "others": "otras",
        "tracked_shots": "  ({n} tiros seguidos)",
        "no_drives": "  penetraciones: sin datos",
        "drives": "  penetraciones {n}: pase fuera {kick}, tiro tras bote {pull}, "
        "cerca del aro {rim}",
    },
}


def _s(lang: Lang, key: str) -> str:
    return _T[lang][key]


def _count(lang: Lang, n: int, key: str) -> str:
    one, many = _WORDS[lang][key]
    return _plural(n, one, many)


def _games(games: list[int], lang: Lang) -> str:
    return f"{_count(lang, len(games), 'game')} ({', '.join(map(str, games))})"


def _decision_blocks(
    card: PlayerCard | TeamCard, league: PlayerCard, lang: Lang = "en"
) -> list[str]:
    """Value, clock, alternatives and lost moments: what player and team cards share.

    The value block always says that alternatives are discounted by viability and how many
    decisions had no viable pass (spec section 9). The clock table ends with the readable
    decisions that fall in no bucket because their shot clock is unknown.
    """
    words = _WORDS[lang]["decision"]
    alt_labels = ALT_LABELS_EN if lang == "en" else ALT_LABELS_ES
    n_no_pass = card.n_shots - card.n_readable
    lines = [
        "",
        _s(lang, "value"),
        _s(lang, "shot_vs").format(
            shot=_num(card.mean_shot_value),
            alt=_num(card.mean_best_alt_value),
            lshot=_num(league.mean_shot_value),
            lalt=_num(league.mean_best_alt_value),
        ),
        _s(lang, "cost").format(cost=_num(card.mean_cost), lcost=_num(league.mean_cost)),
        _s(lang, "good").format(
            good=_pct(card.good_read_share),
            n=card.n_readable,
            lgood=_pct(league.good_read_share),
        ),
        _s(lang, "viability"),
        _s(lang, "no_pass").format(n=n_no_pass, word=words[n_no_pass != 1]),
        "",
        _s(lang, "by_clock"),
        f"  {_s(lang, 'band'):<7}{'n':>4}{_s(lang, 'cost_col'):>8}{_s(lang, 'league_col'):>8}",
    ]
    for bucket, (n, cost) in card.clock.items():
        lines.append(f"  {bucket:<7}{n:>4}{_num(cost):>8}{_num(league.clock[bucket][1]):>8}")
    n_unknown = card.n_readable - sum(n for n, _ in card.clock.values())
    lines.append(_s(lang, "unknown_clock").format(n=n_unknown, word=words[n_unknown != 1]))
    lines += [
        "",
        _s(lang, "alt_title"),
        f"  {_s(lang, 'alt_col'):<16}{'n':>4}{_s(lang, 'cost_col'):>8}",
    ]
    for alt, (n, cost) in card.alternatives.items():
        lines.append(f"  {alt_labels[alt]:<16}{n:>4}{_num(cost):>8}")
    lines += [
        "",
        _s(lang, "lost"),
        _s(lang, "late").format(
            n=card.n_late_held,
            total=card.n_with_summary,
            share=_pct(card.late_held_share),
            lag=_num(card.mean_lag_held, ".1f"),
            lshare=_pct(league.late_held_share),
        ),
        _s(lang, "during").format(share=_pct(card.during_share), lshare=_pct(league.during_share)),
    ]
    return lines


def _season_block(card: PlayerCard, league: PlayerCard, lang: Lang = "en") -> list[str]:
    s = card.season
    if s.get("season_attempts") is None:
        return ["", _s(lang, "season"), _s(lang, "no_season")]
    zone_labels = ZONE_LABELS_EN if lang == "en" else ZONE_LABELS_ES
    lines = [
        "",
        _s(lang, "season"),
        _s(lang, "season_line").format(
            games=_count(lang, int(s["season_games"] or 0), "game"),
            attempts=s["season_attempts"],
            fg=_pct(s["season_fg"]),
            threes=_pct(s["season_three_share"]),
            dist=_num(s["season_avg_distance"], ".1f"),
        ),
        _s(lang, "season_line2").format(
            cns=_pct(s["season_cns_share"]),
            lcns=_pct(league.season["season_cns_share"]),
            cont=_pct(s["season_contested_share"]),
            lcont=_pct(league.season["season_contested_share"]),
            open=_pct(s["season_open_fg"]),
        ),
        f"  {_s(lang, 'zone'):<18}{_s(lang, 'tracked'):>10}{_s(lang, 'season_col'):>11}"
        f"{_s(lang, 'change'):>8}",
    ]
    for z in MAIN_ZONES:
        tracked = card.tracked_zone.get(f"tracked_zone_share_{z}")
        shift = card.zone_shift.get(f"shift_{z}")
        shift = None if shift is None else round(shift, 2) + 0.0  # no "-0.00"
        lines.append(
            f"  {zone_labels[z]:<18}{_pct(tracked):>10}"
            f"{_pct(s[f'season_zone_share_{z}']):>11}{_num(shift, '+.2f'):>8}"
        )
    lines.append(
        f"  {_s(lang, 'others'):<18}"
        f"{_pct(card.tracked_zone.get('tracked_zone_share_other')):>10}"
        + _s(lang, "tracked_shots").format(n=card.tracked_zone.get("tracked_attempts"))
    )
    if s.get("season_drives") is None:
        lines.append(_s(lang, "no_drives"))
    else:
        lines.append(
            _s(lang, "drives").format(
                n=s["season_drives"],
                kick=_pct(s["season_drive_kickout_share"]),
                pull=_pct(s["season_drive_pullup_share"]),
                rim=_pct(s["season_drive_rim_share"]),
            )
        )
    return lines


def render_card(card: PlayerCard, league: PlayerCard, *, lang: Lang = "en") -> str:
    """The text card of a player against the league row, every label and the phrase in
    ``lang``."""
    header = (
        f"{card.name} · {card.team or _s(lang, 'no_team')} · "
        f"{_count(lang, card.n_shots, 'shot')} "
        f"({_count(lang, card.n_readable, 'readable')}) · "
        f"{_games(card.games, lang)}"
    )
    phrase = card.phrase_es if lang == "es" else card.phrase_en
    lines = [
        header,
        *_decision_blocks(card, league, lang),
        *_season_block(card, league, lang),
    ]
    return "\n".join([*lines, "", phrase or "-"])


def render_team(team: TeamCard, league: PlayerCard, *, lang: Lang = "en") -> str:
    """The text card of a team against the league row (no season, no phrase)."""
    header = (
        f"{team.team or team.team_id} · {_count(lang, team.n_players, 'player')} · "
        f"{_count(lang, team.n_shots, 'shot')} "
        f"({_count(lang, team.n_readable, 'readable')}) · "
        f"{_games(team.games, lang)}"
    )
    return "\n".join([header, *_decision_blocks(team, league, lang)])
