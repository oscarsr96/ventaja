// Joins the scenes into the video, from timeline.json:
//   captures/ventaja-video.mp4   silent cut (the narration is added later)
//   captures/ventaja-guide.mp4   the same cut with a teleprompter band: what to say, and what comes next
//   captures/ventaja-narration.srt / .txt   the narration timed to the cut (subtitles, reading sheet)
// Needs film.mjs's scenes in captures/film, plano1-3d.mp4 and p8-clean-clone.mp4 in captures.
// Usage: node assemble.mjs [captures dir]
// With a voice track: node assemble.mjs captures voice.m4a  -> captures/ventaja-final.mp4
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CAP = path.resolve(process.argv[2] || path.join(HERE, "captures"));
const VOICE = process.argv[3];
const TL = JSON.parse(
  fs.readFileSync(path.join(HERE, "timeline.json"), "utf8"),
);
const FPS = TL.fps;
const FILM = path.join(CAP, "film");
const ff = (...a) =>
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...a], {
    stdio: "inherit",
  });
const enc = [
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-crf",
  "17",
  "-r",
  String(FPS),
];

// ---- narration timing: pinned lines start at 'at', the rest follow at ~145 words a minute ----
const WPS = 145 / 60;
const lines = [];
let t0 = 0;
for (const [k, s] of TL.scenes.entries()) {
  let cur = t0 + 0.3;
  for (const l of s.lines) {
    const start = l.at !== undefined ? t0 + l.at : cur;
    const words = l.text.split(/\s+/).length;
    lines.push({
      scene: k + 1,
      title: s.title,
      text: l.text,
      start,
      speak: words / WPS,
    });
    cur = start + words / WPS + 0.25;
  }
  if (cur - 0.25 > t0 + s.dur + 0.05)
    console.log(
      `! scene ${k + 1}: narration runs ${(cur - 0.25 - t0 - s.dur).toFixed(1)} s over`,
    );
  t0 += s.dur;
}
const TOTAL = t0;
lines.forEach(
  (l, i) => (l.end = i + 1 < lines.length ? lines[i + 1].start : TOTAL),
);
const stamp = (t, sep = ",") => {
  const ms = Math.round(t * 1000),
    h = Math.floor(ms / 3600000),
    m = Math.floor(ms / 60000) % 60,
    s = Math.floor(ms / 1000) % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${sep}${String(ms % 1000).padStart(3, "0")}`;
};
fs.writeFileSync(
  path.join(CAP, "ventaja-narration.srt"),
  lines
    .map(
      (l, i) =>
        `${i + 1}\n${stamp(l.start)} --> ${stamp(Math.min(l.end, l.start + l.speak + 0.6))}\n${l.text}\n`,
    )
    .join("\n"),
);
fs.writeFileSync(
  path.join(CAP, "ventaja-narration.txt"),
  TL.scenes
    .map(
      (s, k) =>
        `## ${k + 1}. ${s.title}\n` +
        lines
          .filter((l) => l.scene === k + 1)
          .map((l) => `[${stamp(l.start, ".").slice(3, 8)}] ${l.text}`)
          .join("\n"),
    )
    .join("\n\n") + "\n",
);

// ---- scene 8: the clean-clone run sped up to fill the scene before the end card ----
const s8 = TL.scenes.find((s) => s.id === "s8");
const endCard = 7,
  cloneSec = s8.dur - endCard;
const cloneLen = Number(
  execFileSync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "csv=p=0",
    path.join(CAP, "p8-clean-clone.mp4"),
  ]).toString(),
);
ff(
  "-i",
  path.join(CAP, "p8-clean-clone.mp4"),
  "-vf",
  `setpts=PTS*${(cloneSec / cloneLen).toFixed(5)},fps=${FPS}`,
  "-t",
  String(cloneSec),
  "-an",
  ...enc,
  path.join(FILM, "s8clone.mp4"),
);
ff(
  "-i",
  path.join(FILM, "s8clone.mp4"),
  "-i",
  path.join(FILM, "s8end.mp4"),
  "-filter_complex",
  "[0:v][1:v]concat=n=2:v=1[v]",
  "-map",
  "[v]",
  ...enc,
  path.join(FILM, "s8.mp4"),
);
ff("-i", path.join(CAP, "plano1-3d.mp4"), "-vf", `fps=${FPS},tpad=stop_mode=clone:stop_duration=5`,
  "-t", String(TL.scenes[0].dur), "-an", ...enc, path.join(FILM, "s1.mp4"));

// ---- silent cut ----
const parts = TL.scenes.map((s) => path.join(FILM, `${s.id}.mp4`));
const list = path.join(FILM, "list.txt");
fs.writeFileSync(list, parts.map((p) => `file '${p}'`).join("\n"));
const video = path.join(CAP, "ventaja-video.mp4");
ff("-f", "concat", "-safe", "0", "-i", list, ...enc, video);
const len = Number(
  execFileSync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "csv=p=0",
    video,
  ]).toString(),
);
console.log(`ventaja-video.mp4: ${len.toFixed(2)} s (timeline ${TOTAL} s)`);

// ---- teleprompter guide: one transparent band per line, overlaid while it is due ----
const bands = path.join(FILM, "bands");
fs.mkdirSync(bands, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 1.2,
});
await page.goto("file://" + path.join(HERE, "cards.html"));
for (const [i, l] of lines.entries()) {
  const next = lines[i + 1];
  await page.evaluate(
    ([m, a, b]) => window.sub(m, a, b),
    [
      `scene ${l.scene} · ${l.title} · ${stamp(l.start, ".").slice(3, 8)}`,
      l.text,
      next ? next.text : "",
    ],
  );
  await page.screenshot({
    path: path.join(bands, `${String(i).padStart(2, "0")}.png`),
    omitBackground: true,
  });
}
await browser.close();
const inputs = ["-i", video],
  chain = [];
let prev = "0:v";
lines.forEach((l, i) => {
  inputs.push("-i", path.join(bands, `${String(i).padStart(2, "0")}.png`));
  const out = i + 1 === lines.length ? "vout" : `v${i}`;
  chain.push(
    `[${prev}][${i + 1}:v]overlay=0:0:enable='between(t,${(l.start - 0.25).toFixed(2)},${l.end.toFixed(2)})'[${out}]`,
  );
  prev = out;
});
ff(
  ...inputs,
  "-filter_complex",
  chain.join(";"),
  "-map",
  "[vout]",
  ...enc,
  path.join(CAP, "ventaja-guide.mp4"),
);
console.log("ventaja-guide.mp4, ventaja-narration.srt, ventaja-narration.txt");

// ---- with a voice track: mux it (the video is padded with its last frame if the voice runs longer) ----
if (VOICE) {
  // cut the lead-in, clean and level the voice (EBU R128, -16 LUFS for YouTube), fade the tail
  const off = (TL.voice && TL.voice.offset) || 0;
  const af = `atrim=start=${off},asetpts=PTS-STARTPTS,highpass=f=80,afftdn=nf=-25,`
    + `loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,afade=t=out:st=${(len - 1.2).toFixed(2)}:d=1.2`;
  ff("-i", video, "-i", VOICE, "-filter_complex", `[1:a]${af}[a]`, "-map", "0:v", "-map", "[a]",
    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", String(len), path.join(CAP, "ventaja-final.mp4"));
  // subtitles at the recorded times, if the lines were aligned to the voice (voice-lines.json)
  const vl = path.join(CAP, "voice-lines.json");
  if (fs.existsSync(vl)) {
    const rec = JSON.parse(fs.readFileSync(vl, "utf8"));
    fs.writeFileSync(path.join(CAP, "ventaja-final.srt"),
      rec.map((l, i) => `${i + 1}\n${stamp(Math.max(0, l.start - 0.1))} --> ${stamp(Math.min(l.end + 0.3, i + 1 < rec.length ? rec[i + 1].start - 0.15 : len))}\n${l.text}\n`).join("\n"));
  }
  console.log("ventaja-final.mp4" + (fs.existsSync(vl) ? ", ventaja-final.srt" : ""));
  // the same cut with the narration burnt in as captions, at the recorded times
  if (fs.existsSync(vl)) {
    const rec = JSON.parse(fs.readFileSync(vl, "utf8"));
    const caps = path.join(FILM, "caps");
    fs.mkdirSync(caps, { recursive: true });
    const b = await chromium.launch();
    const pg = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.2 });
    await pg.goto("file://" + path.join(HERE, "cards.html"));
    for (const [i, l] of rec.entries()) {
      await pg.evaluate((s) => window.cap(s), l.text);
      await pg.screenshot({ path: path.join(caps, `${String(i).padStart(2, "0")}.png`), omitBackground: true });
    }
    await b.close();
    const ins = ["-i", path.join(CAP, "ventaja-final.mp4")], ch = [];
    let pv = "0:v";
    rec.forEach((l, i) => {
      const end = Math.min(l.end + 0.4, i + 1 < rec.length ? rec[i + 1].start - 0.1 : len);
      ins.push("-i", path.join(caps, `${String(i).padStart(2, "0")}.png`));
      const o = i + 1 === rec.length ? "vout" : `c${i}`;
      ch.push(`[${pv}][${i + 1}:v]overlay=0:0:enable='between(t,${Math.max(0, l.start - 0.15).toFixed(2)},${end.toFixed(2)})'[${o}]`);
      pv = o;
    });
    ff(...ins, "-filter_complex", ch.join(";"), "-map", "[vout]", "-map", "0:a", ...enc, "-c:a", "copy",
      path.join(CAP, "ventaja-final-captions.mp4"));
    console.log("ventaja-final-captions.mp4");
  }
}
