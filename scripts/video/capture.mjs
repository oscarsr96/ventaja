// Screen captures of the running app for the video (shots 3 to 6).
// Usage: node capture.mjs [base URL, default http://localhost:8765] [out dir, default captures]
// Needs `uv run ventaja app --no-open` running. Each sequence is written as numbered PNGs
// (1920x1080) and encoded to MP4 with ffmpeg; stills are single PNGs.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const BASE = process.argv[2] || "http://localhost:8765";
const OUT = process.argv[3] || "captures";
const FPS = 25;
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 1.2,
});
page.on("pageerror", (e) => console.log("[pageerror]", e.message));

async function open(hash) {
  await page.goto(BASE + "/" + hash);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200);
}
function seq(name) {
  const dir = `${OUT}/${name}`;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  let n = 0;
  return {
    async shot(repeat = 1) {
      const buf = await page.screenshot();
      for (let i = 0; i < repeat; i++)
        fs.writeFileSync(`${dir}/${String(n++).padStart(4, "0")}.png`, buf);
    },
    encode() {
      execFileSync("ffmpeg", [
        "-y",
        "-loglevel",
        "error",
        "-framerate",
        String(FPS),
        "-i",
        `${dir}/%04d.png`,
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-crf",
        "16",
        `${OUT}/${name}.mp4`,
      ]);
      console.log(`${name}.mp4: ${n} frames, ${(n / FPS).toFixed(1)} s`);
    },
  };
}
// Court feet -> page pixels through the board's ground transform (2.5D or 2D).
async function courtToScreen(x, y) {
  return page.evaluate(
    ([x, y]) => {
      const svg = document.getElementById("court"),
        g = document.getElementById("ground");
      const pt = svg.createSVGPoint();
      pt.x = x;
      pt.y = -y;
      const q = pt.matrixTransform(g.getScreenCTM());
      return { x: q.x, y: q.y };
    },
    [x, y],
  );
}

// ---- Shot 3: Spissu's decision on the board, values and options table ----
await open("#shot=shot-191313-1-31");
await page.screenshot({ path: `${OUT}/p3-spissu-board.png` });

// ---- Shot 4: Kameron Taylor's possession played on the board with the curve cursor ----
await open("#shot=shot-179612-1-7");
{
  const s = seq("p4-taylor-play");
  const [t0, t1, dec] = await page.evaluate(() => {
    const r = document.querySelector(".playbar input[type=range]");
    return [Number(r.min), Number(r.max), Number(r.value)];
  });
  const scrub = (t) =>
    page.evaluate((t) => {
      const r = document.querySelector(".playbar input[type=range]");
      r.value = String(t);
      r.dispatchEvent(new Event("input"));
    }, t);
  await scrub(t0);
  await page.waitForTimeout(150);
  await s.shot(FPS); // hold 1 s on the first frame
  for (let t = t0; t <= t1 + 1e-6; t += 1 / FPS) {
    await scrub(t);
    await s.shot();
  }
  await s.shot(FPS);
  await page.click(".playbar button:nth-of-type(2)"); // back to the decision
  await page.waitForTimeout(300);
  await s.shot(2 * FPS);
  s.encode();
  console.log(`taylor play: t0 ${t0} t1 ${t1} decision ${dec}`);
}

// ---- Shot 5: Louis Olinde dragged into the restricted area (cost 1.53 -> 0.70) ----
await open("#shot=shot-114243-3-108");
{
  const s = seq("p5-olinde-drag");
  const shot = await page.evaluate(() =>
    fetch("/api/shot/shot-114243-3-108").then((r) => r.json()),
  );
  const me = shot.players.find((p) => p.is_shooter);
  const target = { x: -40, y: -2.5 }; // cost 0.70 at this spot
  await s.shot(FPS);
  const a = await courtToScreen(me.x, me.y);
  // grab the silhouette's body (the figure stands above its court point)
  const box = await page.evaluate(() => {
    const g = [...document.querySelectorAll("#figures g.player")].find(
      (e) =>
        e.querySelector("path[stroke-width]") &&
        e.getBoundingClientRect().width > 0 &&
        e.outerHTML.includes('stroke="#000"'),
    );
    const r = g.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height * 0.55 };
  });
  const dx = box.x - a.x,
    dy = box.y - a.y;
  const b = await courtToScreen(target.x, target.y);
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  const steps = 60;
  for (let i = 1; i <= steps; i++) {
    const u = i / steps,
      e = u * u * (3 - 2 * u);
    await page.mouse.move(
      a.x + (b.x - a.x) * e + dx,
      a.y + (b.y - a.y) * e + dy,
    );
    await page.waitForTimeout(170); // let the debounced evaluate land
    await s.shot();
  }
  await page.mouse.up();
  await page.waitForTimeout(600);
  await s.shot(3 * FPS);
  s.encode();
  const cost = await page.evaluate(
    () =>
      document.body.innerText.match(
        /Cost: original → current \(delta\)\s*([^\n]+)/,
      )?.[1],
  );
  console.log("olinde cost line:", cost);
}

// ---- Shot 6: ask the court (rank_players form) and DeWayne Russell's card ----
await open("#ask=rank_players");
{
  const card = page.locator('.card[data-tool="rank_players"]');
  await card.scrollIntoViewIfNeeded();
  await card.locator("input[type=text]").first().fill("Breogan");
  await card.locator("select").first().selectOption("6-0");
  await card.locator("button[type=submit]").click();
  await page.waitForTimeout(1200);
  await card.locator("details").evaluate((d) => {
    d.open = true;
  });
  await card.evaluate((c) => c.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: `${OUT}/p6-ask-breogan.png` });
}
// the Players view filtered like the question: Breogan, last 6 s of the shot clock
await open("#players");
{
  const bar = page.locator("select:visible");
  await bar.nth(0).selectOption({ label: "Leche Rio Breogan" });
  await bar.nth(1).selectOption("6-0");
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/p6-players-breogan-6-0.png` });
}
// DeWayne Russell's card sits under the ranking
await open("#player=58474");
await page
  .getByText("Player profile")
  .first()
  .evaluate((e) => e.scrollIntoView({ block: "start" }));
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/p6-russell-card.png` });

await browser.close();
