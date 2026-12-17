// Records every scene of the video as 1920x1080 frames at 25 fps, to the lengths in
// timeline.json: title cards from cards.html, app scenes from the running app with a drawn
// cursor and highlight rings. Scene 1 (3D) and the clean-clone run come from their own
// scripts. Usage: node film.mjs [app URL, default http://localhost:8765] [out, default captures/film]
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.argv[2] || "http://localhost:8765";
const OUT = process.argv[3] || path.join(HERE, "captures/film");
const TL = JSON.parse(
  fs.readFileSync(path.join(HERE, "timeline.json"), "utf8"),
);
const FPS = TL.fps;
const DUR = Object.fromEntries(TL.scenes.map((s) => [s.id, s.dur]));
const CARDS = "file://" + path.join(HERE, "cards.html");
const only = (process.env.SCENES || "").split(",").filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 1.2,
});
await ctx.addInitScript(() => {
  try {
    localStorage.setItem("ventaja-theme", "dark");
  } catch (e) {}
  addEventListener("DOMContentLoaded", () => {
    const css = document.createElement("style");
    css.textContent = `#__cur{position:fixed;left:0;top:0;z-index:99999;pointer-events:none;display:none;
        filter:drop-shadow(0 2px 3px rgba(0,0,0,.6))}
      #__ring{position:fixed;z-index:99998;pointer-events:none;display:none;border-radius:10px;
        border:3px solid #f4c542;box-shadow:0 0 0 4px rgba(244,197,66,.18),0 0 24px rgba(244,197,66,.35)}
      #__click{position:fixed;z-index:99997;pointer-events:none;display:none;width:44px;height:44px;margin:-22px 0 0 -22px;
        border-radius:50%;border:3px solid #fff}`;
    document.head.appendChild(css);
    const cur = document.createElement("div");
    cur.id = "__cur";
    cur.innerHTML =
      '<svg width="28" height="34" viewBox="0 0 28 34"><path d="M2 2 L2 27 L8.5 21 L13 31 L17.5 29 L13 19.5 L22 19.5 Z" fill="#fff" stroke="#111" stroke-width="2" stroke-linejoin="round"/></svg>';
    const ring = document.createElement("div");
    ring.id = "__ring";
    const click = document.createElement("div");
    click.id = "__click";
    document.body.append(cur, ring, click);
  });
});
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("[pageerror]", e.message));

// ---------- frame writer ----------
let dir,
  n,
  want,
  pos = { x: 800, y: 450 };
function begin(id) {
  dir = path.join(OUT, id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  n = 0;
  want = Math.round(DUR[id] * FPS);
}
let last = null;
async function shot(repeat = 1) {
  last = await page.screenshot();
  for (let i = 0; i < repeat; i++)
    fs.writeFileSync(`${dir}/${String(n++).padStart(4, "0")}.png`, last);
}
const hold = (sec) => shot(Math.max(1, Math.round(sec * FPS)));
function end(id) {
  // pad with the last frame (or trim) to the scene's exact length
  while (n < want)
    fs.writeFileSync(`${dir}/${String(n++).padStart(4, "0")}.png`, last);
  if (n > want)
    console.log(`  ! ${id}: ${n} frames recorded, trimmed to ${want}`);
  execFileSync("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-framerate",
    String(FPS),
    "-i",
    `${dir}/%04d.png`,
    "-frames:v",
    String(want),
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-crf",
    "16",
    `${OUT}/${id}.mp4`,
  ]);
  console.log(`${id}.mp4: ${(want / FPS).toFixed(1)} s (${n} frames recorded)`);
}

// ---------- cursor, rings, clicks ----------
const ease = (u) => u * u * (3 - 2 * u);
async function cursor(x, y, visible = true) {
  pos = { x, y };
  await page.evaluate(
    ([x, y, v]) => {
      const c = document.getElementById("__cur");
      if (!c) return;
      c.style.display = v ? "block" : "none";
      c.style.transform = `translate(${x - 2}px, ${y - 2}px)`;
    },
    [x, y, visible],
  );
}
async function glide(to, sec, each) {
  const from = { ...pos },
    k = Math.max(1, Math.round(sec * FPS));
  for (let i = 1; i <= k; i++) {
    const e = ease(i / k);
    const x = from.x + (to.x - from.x) * e,
      y = from.y + (to.y - from.y) * e;
    if (each) await each(x, y, i / k);
    await cursor(x, y);
    await shot();
  }
}
async function ring(r) {
  await page.evaluate((r) => {
    const g = document.getElementById("__ring");
    if (!r) {
      g.style.display = "none";
      return;
    }
    const p = 8;
    Object.assign(g.style, {
      display: "block",
      left: r.x - p + "px",
      top: r.y - p + "px",
      width: r.w + 2 * p + "px",
      height: r.h + 2 * p + "px",
    });
  }, r);
}
async function clickFx(x, y) {
  for (let i = 0; i < 8; i++) {
    await page.evaluate(
      ([x, y, s]) => {
        const c = document.getElementById("__click");
        Object.assign(c.style, {
          display: s < 1 ? "block" : "none",
          left: x + "px",
          top: y + "px",
          opacity: 1 - s,
          transform: `scale(${0.5 + s})`,
        });
      },
      [x, y, i / 8],
    );
    await shot();
  }
  await page.evaluate(
    () => (document.getElementById("__click").style.display = "none"),
  );
}
// bounding box of a piece of text on the page (smallest element, or the exact text range)
async function textBox(text, { within = "body", up = 0, exact = false } = {}) {
  return page.evaluate(
    ([text, within, up, exact]) => {
      const root = document.querySelector(within);
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = w.nextNode())) {
        const s = node.textContent;
        const i = exact
          ? s.trim() === text
            ? s.indexOf(text)
            : -1
          : s.indexOf(text);
        if (i < 0) continue;
        let el = node.parentElement;
        if (el.getClientRects().length === 0) continue;
        let r;
        if (up > 0) {
          for (let k = 0; k < up; k++) el = el.parentElement;
          r = el.getBoundingClientRect();
        } else {
          const rg = document.createRange();
          rg.setStart(node, i);
          rg.setEnd(node, i + text.length);
          r = rg.getBoundingClientRect();
        }
        if (r.width === 0) continue;
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      }
      return null;
    },
    [text, within, up, exact],
  );
}
const mid = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
async function rowBox(...cells) {
  return page.evaluate((cells) => {
    const tr = [...document.querySelectorAll("tr")].find((t) => {
      const c = [...t.cells].map((x) => x.textContent.trim());
      return t.getClientRects().length && cells.every((v) => c.includes(v));
    });
    if (!tr) return null;
    const r = tr.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }, cells);
}
async function open(hash) {
  await page.goto(BASE + "/" + hash);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
  await cursor(pos.x, pos.y, false);
  await ring(null); // a hash change keeps the page (and the last ring)
}
async function smoothScroll(toY, sec) {
  const from = await page.evaluate(() => scrollY),
    k = Math.round(sec * FPS);
  for (let i = 1; i <= k; i++) {
    await page.evaluate(
      (y) => scrollTo(0, y),
      from + (toY - from) * ease(i / k),
    );
    await shot();
  }
}
async function cardScene(id, card, sec = DUR[id], t0 = 0) {
  await page.goto(CARDS);
  for (let i = 0; i < Math.round(sec * FPS); i++) {
    await page.evaluate(([c, t]) => window.show(c, t), [card, t0 + i / FPS]);
    await shot();
  }
}
const run = (id) => !only.length || only.includes(id);

// ---------- s2: why (title card over the board) ----------
if (run("s2")) {
  begin("s2");
  await cardScene("s2", "intro");
  end("s2");
}

// ---------- s3: Spissu on the whiteboard ----------
if (run("s3")) {
  begin("s3");
  await open("#shot=shot-191313-1-31");
  await cursor(700, 700, true);
  await hold(1.5);
  const shotLbl = await textBox("0.45", { within: "#court", exact: true });
  await glide(
    { x: shotLbl.x + shotLbl.w + 6, y: shotLbl.y + shotLbl.h + 4 },
    1.4,
  );
  await ring(shotLbl);
  await hold(3.2);
  const passLbl = await textBox("1.57", { within: "#court", exact: true });
  await glide(
    { x: passLbl.x + passLbl.w + 6, y: passLbl.y + passLbl.h + 4 },
    1.6,
    async () => ring(null),
  );
  await ring(passLbl);
  await hold(3.4);
  const row = await rowBox("corner_3", "1.571");
  await glide(
    { x: row.x + row.w * 0.55, y: row.y + row.h * 0.6 },
    1.6,
    async () => ring(null),
  );
  await ring(row);
  await hold(4.5);
  const cost = await textBox("Cost: original", { up: 1 });
  await glide(
    { x: cost.x + cost.w * 0.6, y: cost.y + cost.h + 6 },
    1.4,
    async () => ring(null),
  );
  await ring(cost);
  await hold(5);
  await ring(null);
  await hold(2);
  end("s3");
}

// ---------- s4: Taylor's possession replayed, then figure 1 ----------
if (run("s4")) {
  begin("s4");
  await open("#shot=shot-179612-1-7");
  const [t0, t1] = await page.evaluate(() => {
    const r = document.querySelector(".playbar input[type=range]");
    return [Number(r.min), Number(r.max)];
  });
  const bar = await page.evaluate(() => {
    const r = document
      .querySelector(".playbar input[type=range]")
      .getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  const scrub = (t) =>
    page.evaluate((t) => {
      const r = document.querySelector(".playbar input[type=range]");
      r.value = String(t);
      r.dispatchEvent(new Event("input"));
    }, t);
  const thumb = (t) => ({
    x: bar.x + 8 + ((bar.w - 16) * (t - t0)) / (t1 - t0),
    y: bar.y + bar.h / 2 + 4,
  });
  await scrub(t0);
  await page.waitForTimeout(200);
  await cursor(thumb(t0).x + 60, thumb(t0).y + 60, true);
  await glide(thumb(t0), 0.8);
  await clickFx(thumb(t0).x, thumb(t0).y);
  const playSec = 13.2,
    k = Math.round(playSec * FPS);
  for (let i = 0; i <= k; i++) {
    const t = t0 + (t1 - t0) * (i / k);
    await scrub(t);
    await cursor(thumb(t).x, thumb(t).y);
    await shot();
  }
  await hold(0.6);
  const used = n;
  // figure 1 (the README's curve figure) for the rest of the scene
  await page.goto(CARDS);
  const rest = want - used;
  for (let i = 0; i < rest; i++) {
    await page.evaluate((t) => window.show("figure", t), i / FPS);
    await shot();
  }
  end("s4");
}

// ---------- s5: drag Olinde into the restricted area ----------
if (run("s5")) {
  begin("s5");
  await open("#shot=shot-114243-3-108");
  const court = async (x, y) =>
    page.evaluate(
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
  const shotJson = await page.evaluate(() =>
    fetch("/api/shot/shot-114243-3-108").then((r) => r.json()),
  );
  const me = shotJson.players.find((p) => p.is_shooter);
  const cost = await textBox("Cost: original", { up: 1 });
  await cursor(1000, 650, true);
  await ring(cost);
  await hold(2.4);
  await ring(null);
  const a = await court(me.x, me.y);
  const body = await page.evaluate(() => {
    const g = [...document.querySelectorAll("#figures g.player")].find(
      (e) =>
        e.querySelector("path[stroke-width]") &&
        e.getBoundingClientRect().width > 0 &&
        e.outerHTML.includes('stroke="#000"'),
    );
    const r = g.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height * 0.55 };
  });
  const dx = body.x - a.x,
    dy = body.y - a.y;
  const b = await court(-40, -2.5); // cost 0.70 here
  await glide(body, 1.2);
  await page.mouse.move(body.x, body.y);
  await page.mouse.down();
  await hold(0.3);
  const steps = Math.round(5.5 * FPS);
  for (let i = 1; i <= steps; i++) {
    const e = ease(i / steps);
    const x = a.x + (b.x - a.x) * e + dx,
      y = a.y + (b.y - a.y) * e + dy;
    await page.mouse.move(x, y);
    await page.waitForTimeout(150); // let the debounced evaluation land
    await cursor(x, y);
    await shot();
  }
  await page.mouse.up();
  await page.waitForTimeout(700);
  await hold(0.8);
  const after = await textBox("Cost: original", { up: 1 });
  await glide({ x: after.x + after.w * 0.6, y: after.y + after.h + 6 }, 1.2);
  await ring(after);
  const line = await page.evaluate(
    () =>
      document.body.innerText.match(
        /Cost: original → current \(delta\)\s*([^\n]+)/,
      )?.[1],
  );
  console.log("  olinde cost line:", line);
  await hold(6);
  end("s5");
}

// ---------- s6: ask (rank_players) and Russell's card ----------
if (run("s6")) {
  begin("s6");
  await open("#ask=rank_players");
  const card = page.locator('.card[data-tool="rank_players"]');
  await card.evaluate((c) => c.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, -16));
  await cursor(900, 600, true);
  await hold(1.0);
  const input = card.locator("input[type=text]").first();
  const ib = await input.boundingBox();
  await glide({ x: ib.x + 30, y: ib.y + ib.height / 2 }, 0.8);
  await clickFx(ib.x + 30, ib.y + ib.height / 2);
  for (const pre of ["B", "Br", "Bre", "Breo", "Breog", "Breoga", "Breogan"]) {
    await input.fill(pre);
    await shot(3);
  }
  const sel = card.locator("select").first();
  const sb = await sel.boundingBox();
  await glide({ x: sb.x + sb.width / 2, y: sb.y + sb.height / 2 }, 0.7);
  await clickFx(sb.x + sb.width / 2, sb.y + sb.height / 2);
  await sel.selectOption("6-0");
  await hold(0.5);
  const btn = card.locator("button[type=submit]");
  const bb = await btn.boundingBox();
  await glide({ x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 }, 0.7);
  await btn.click();
  await clickFx(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(1200);
  await card.locator("details").evaluate((d) => (d.open = true));
  const name = await textBox('"name": "DeWayne Russell"', {
    within: `.card[data-tool="rank_players"]`,
  });
  await smoothScroll(
    await page.evaluate((y) => scrollY + y - 260, name.y),
    1.2,
  );
  const nb = await textBox('"name": "DeWayne Russell"', {
    within: `.card[data-tool="rank_players"]`,
  });
  const cb = await textBox('"cost": 0.502', {
    within: `.card[data-tool="rank_players"]`,
  });
  await glide({ x: nb.x + nb.w + 20, y: nb.y + nb.h }, 0.8);
  await ring({
    x: nb.x,
    y: nb.y,
    w: Math.max(nb.w, cb ? cb.x + cb.w - nb.x : 0),
    h: cb ? cb.y + cb.h - nb.y : nb.h,
  });
  await hold(3.4);
  await ring(null);
  // Russell's card
  await open("#player=58474");
  await cursor(1100, 500, true);
  const prof = await textBox("Player profile");
  await hold(0.4);
  await smoothScroll(await page.evaluate((y) => scrollY + y - 30, prof.y), 1.4);
  const r60 = await rowBox("6-0", "7", "0.502");
  await glide({ x: r60.x + r60.w * 0.7, y: r60.y + r60.h + 4 }, 0.8);
  await ring(r60);
  await hold(4.0);
  await ring(null);
  const season = await textBox("Season vs league", { exact: false });
  if (season)
    await smoothScroll(
      await page.evaluate((y) => scrollY + y - 120, season.y),
      1.6,
    );
  await hold(6);
  end("s6");
}

// ---------- s7: league finding ----------
if (run("s7")) {
  begin("s7");
  await cardScene("s7", "league");
  end("s7");
}

// ---------- s8 tail: end card (the clean-clone clip is cut in by assemble.mjs) ----------
if (run("s8end")) {
  DUR.s8end = 7;
  begin("s8end");
  await cardScene("s8end", "end", 7);
  end("s8end");
}

await browser.close();
