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
