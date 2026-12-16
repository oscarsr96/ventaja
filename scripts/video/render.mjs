// Usage: node render.mjs <url> <outdir> [fps] [onlyFrames comma-separated seconds]
import { chromium } from 'playwright';
import fs from 'node:fs';
const [url, out, fpsArg, only] = process.argv.slice(2);
const fps = Number(fpsArg || 30);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('console', m => console.log('[page]', m.text()));
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto(url);
await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 });
const dur = await page.evaluate(() => window.DURATION);
const times = only ? only.split(',').map(Number) : Array.from({ length: Math.round(dur * fps) }, (_, i) => i / fps);
for (let i = 0; i < times.length; i++) {
  await page.evaluate(s => window.renderAt(s), times[i]);
  const name = only ? `still-${times[i]}.png` : `${String(i).padStart(4, '0')}.png`;
  await page.screenshot({ path: `${out}/${name}` });
  if (i % 60 === 0) console.log(`frame ${i}/${times.length}`);
}
await browser.close();
