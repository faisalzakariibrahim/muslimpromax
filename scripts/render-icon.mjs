/**
 * Draws the app icon, the Android layers and the opening-screen mark from the
 * same shapes as the logo in Tools.
 *
 *   node scripts/render-icon.mjs
 *
 * Needs Google Chrome (set CHROME to its path if it isn't in Applications).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "../assets/icon");
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const crescent = (x, y, r) => {
  const tip = r * 0.62;
  return `M${x + tip} ${y - r * 0.78}A${r} ${r} 0 1 0 ${x + r * 0.98} ${y + r * 0.2}A${r * 0.8} ${r * 0.8} 0 1 1 ${x + tip} ${y - r * 0.78}Z`;
};
const defs = `<defs>
  <radialGradient id="bg" cx="50" cy="58" r="72" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#1F9469"/><stop offset=".45" stop-color="#0C5A40"/><stop offset="1" stop-color="#04251C"/></radialGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#FFF0BF"/><stop offset=".5" stop-color="#F4CD7E"/><stop offset="1" stop-color="#C98B3C"/></linearGradient>
  <linearGradient id="dome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6D8"/><stop offset="1" stop-color="#F0BE68"/></linearGradient>
  <radialGradient id="light" cx="50" cy="66" r="34" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#7BF0BF" stop-opacity=".75"/><stop offset="1" stop-color="#2FC48A" stop-opacity="0"/></radialGradient>
</defs>`;
/** A gold prayer niche with the dome standing in its light. One colour when \`flat\`. */
const mark = (flat) => {
  const line = flat ?? "url(#gold)", fill = flat ?? "url(#dome)";
  const arch = "M20 82V49C20 30 41 29 50 12C59 29 80 30 80 49V82Z";
  return `${flat ? "" : `<path d="${arch}" fill="#032019" opacity=".5"/><path d="${arch}" fill="url(#light)"/>`}
  <path d="${arch}" fill="none" stroke="${line}" stroke-width="4.4" stroke-linejoin="round"/>
  <path d="${crescent(49, 36, 7.6)}" fill="${line}"/>
  <path d="M35 69C29 58 45 57 50 50C55 57 71 58 65 69Z" fill="${fill}"/>
  <path fill-rule="evenodd" d="M31 71H69V80H31ZM46 80V77C46 74 49 73.6 50 72.2C51 73.6 54 74 54 77V80Z" fill="${fill}"/>`;
};
const at = (scale, inner) => `<g transform="translate(50 50) scale(${scale}) translate(-50 -48)">${inner}</g>`;
const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%">${defs}${inner}</svg>`;
const BG = `<rect width="100" height="100" fill="url(#bg)"/>`;

const files = {
  "icon.png": [1024, svg(BG + at(1, mark()))],
  "android-background.png": [1024, svg(BG)],
  // Android crops to the middle two thirds and may cut a circle from it.
  "android-foreground.png": [1024, svg(at(0.62, mark()))],
  "android-monochrome.png": [1024, svg(at(0.62, mark("#FFFFFF")))],
  "splash.png": [1024, svg(at(1.05, mark()))],
  "favicon.png": [64, svg(`<clipPath id="r"><rect width="100" height="100" rx="23"/></clipPath><g clip-path="url(#r)">${BG}${at(1.08, mark())}</g>`)],
};
mkdirSync(OUT, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), "icon-"));
for (const [name, [px, art]] of Object.entries(files)) {
  const page = join(tmp, `${name}.html`);
  writeFileSync(page, `<style>*{margin:0}body{width:${px}px;height:${px}px;overflow:hidden;background:transparent}svg{display:block}</style>${art}`);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--default-background-color=00000000", `--user-data-dir=${tmp}/profile`, `--window-size=${px},${px}`, `--screenshot=${join(OUT, name)}`, `file://${page}`], { stdio: "ignore", timeout: 60000 });
  console.log(name);
}
rmSync(tmp, { recursive: true, force: true });
