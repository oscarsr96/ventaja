# Guion del vídeo (Analytics Cup 2.0): borrador 1

Duración objetivo: **2:50** (máximo 3:00). Narración en inglés, a unos 145 palabras por minuto, ≈ 410 palabras.
Estructura que piden las reglas: qué hiciste, por qué este problema, cómo lo resolviste, y cierre con las implicaciones y el potencial open source.
Todas las cifras salen de los artefactos del repo (comprobadas el 2026-12-15 con `ventaja mcp call`).

| # | Tiempo | Imagen | Narración |
|---|---|---|---|
| 1 | 0:00–0:15 | **Render 3D** (`scripts/video/`, 15 s): la jugada de Spissu a velocidad real desde detrás del aro (0–7 s), rebobinado al frame de decisión (7–8 s), rótulo rojo del tiro con 0,45 (8,4 s) y rótulo verde del pase a González con 1,57 (10,4 s). | "Marco Spissu catches the ball with four seconds on the shot clock, drives and takes a two. That shot is worth 0.45 points. Miguel González was alone in the corner. That pass was worth 1.57." |
| 2 | 0:15–0:35 | Tú a cámara o la pizarra en pausa. Rótulo: *shot quality → decision quality*. | "Shot-quality models grade the shot that was taken. As a coach, I care about the shot that wasn't. So I built **ventaja**, Spanish for *advantage*: it measures the decision, not the shot, and gives coaches a way to see it." |
| 3 | 0:35–1:05 | App, vista Tiro: la pizarra 2.5D en el frame de decisión, con las opciones y sus valores; después la tabla de opciones. | "For each of the 1,351 valued shots in the ten tracked ACB games, ventaja finds the decision frame: the last dribble, or the first touch on a catch. A logistic model, validated by leaving one game out, values the shot and every pass the shooter could have made. Each pass is discounted by how viable it is: passing lane, distance, shot clock. The cost of a decision is how much the best alternative beats the shot." |
| 4 | 1:05–1:30 | Reproductor de jugada a 25 fps con el cursor avanzando por la curva; la banda de ventaja se abre y se cierra. Corte a la figura 1 (Kameron Taylor). | "A decision is not a frame, though. ventaja replays the valuation every 0.2 seconds along the possession. Here, a pass worth 1.41 was open for 1.6 seconds and closed 2.2 seconds before Kameron Taylor shot. In 36% of shots the advantage had already closed, and in 208 of 217 such windows owned by the shooter, he held the ball while it closed." |
| 5 | 1:30–1:55 | Arrastre en la pizarra: Louis Olinde llevado a la zona restringida, con el coste bajando en directo de 1.53 a 0.70. | "Coaches think in positions, so the whiteboard is live. Drag a player and every value recomputes. Move Louis Olinde into the restricted area and the cost of that decision falls from 1.53 to 0.70. It becomes a teaching tool: *where should he have been?*" |
| 6 | 1:55–2:20 | Claude Code (o la vista Preguntar) con la pregunta de Breogán; ficha de Russell con la tabla por reloj. | "And you can just ask. An MCP server exposes six tools to any AI assistant. *Who decides worst at Breogán with the clock running out?* DeWayne Russell: 0.50 points lost per shot in the last six seconds, against a league average of 0.23. Every player card sets this beside his season profile from SkillCorner's aggregates." |
| 7 | 2:20–2:35 | Rótulo con dos cifras: la liga, 0.16 con 24–14 s y 0.23 con 6–0 s; validación de las 20 posesiones. | "One finding surprised me: across the league, decisions get *worse* as the clock runs down, from 0.16 to 0.23 points. I checked the method against twenty possessions by eye, and changed a rule where the model and I disagreed." |
| 8 | 2:35–2:50 | Terminal: `git clone` → `uv sync` → `uv run ventaja app`; logo, URL del repo y licencia MIT. | "Ten games is a small sample and the defence never reacts on the whiteboard, so every number shows its sample size. Everything is MIT-licensed, runs from a clean clone with one command, and every constant has a decision record. Next: more games, a defensive version, and a Python package any team can point at its own tracking data." |

## Notas de producción

- **Capturas que hacen falta:** el render 3D del plano 1 ya está (`scripts/video/README.md`); faltan capturas de pantalla de la app para los planos 3–6, 8; la figura 1 ya existe (`docs/figures/curve-shot-179612-1-7.png`).
- **Comprobar antes de grabar:** que `what_if` y la pizarra den 1.53 → 0.70 para Olinde (`shot-114243-3-108`), y la cifra de Russell en la vista Preguntar.
- **README:** tiene que contar la misma historia; la frase del plano 7 (el coste sube con el reloj) y el enlace al vídeo deben entrar sin pasar de 1 000 palabras.
- **Subtítulos:** se pueden subir a YouTube en inglés y en español.
