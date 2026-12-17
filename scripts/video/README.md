# Video opening shot (3D)

Renders the video's first shot: Spissu's possession (`shot-191313-1-31`) from behind the hoop, rewound to the decision frame, with the shot taken (0.45) against the open corner pass (1.57). The numbers come from the packaged artifacts via the app's API.

```bash
uv run python scripts/video/export_play.py shot-191313-1-31 scripts/video/play.json
cd scripts/video && npm install && npx playwright install chromium
python3 -m http.server 8931 &                       # the page loads play.json and three.js
node render.mjs http://localhost:8931/scene.html frames 30
ffmpeg -framerate 30 -i frames/%04d.png -c:v libx264 -pix_fmt yuv420p -crf 16 plano1-3d.mp4
```

`window.renderAt(seconds)` draws one deterministic frame, so the render does not depend on machine speed. `?cam=<json>` overrides the camera for exploring. The timeline (play, rewind, labels) is the `T` object in `scene.html`. Not part of the package or the CI.

## App captures (shots 3 to 6) and the clean-clone run (shot 8)

```bash
uv run ventaja app --no-open &                      # the app on :8765
cd scripts/video && node capture.mjs                # -> captures/: stills and MP4s at 1920x1080
vhs clean-clone.tape                                # -> captures/p8-clean-clone.mp4 (needs vhs and network)
```

`capture.mjs` scrubs the possession player frame by frame (Taylor, `shot-179612-1-7`) and drags Olinde (`shot-114243-3-108`) to (-40, -2.5) ft, where the cost falls from 1.53 to 0.70; it prints the cost line so the narration can be checked.

## The whole video (silent cut, teleprompter guide, subtitles)

```bash
uv run ventaja app --no-open &                      # the app on :8765, dark theme
cd scripts/video && node film.mjs                   # scenes 2-8 -> captures/film/ (drawn cursor and highlight rings)
node assemble.mjs                                   # -> captures/ventaja-video.mp4, ventaja-guide.mp4, ventaja-narration.srt/.txt
node assemble.mjs captures voice.m4a                # with the recorded narration -> captures/ventaja-final.mp4
```

`timeline.json` is the single source of the timing: each scene's length and its narration, sentence by sentence. `film.mjs` records each scene to its length from the running app and from the title cards in `cards.html`; `assemble.mjs` joins them with the 3D opening and the clean-clone run, and overlays a teleprompter band (the line to say and the next one) for recording the voice. `SCENES=s3,s5 node film.mjs` re-records only those scenes.
