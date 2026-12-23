/**
 * Renders the tasbih pictures (beads, dividers, imam bead, tassel, cord) with a
 * small ray marcher, so they look like photos and belong to us.
 *
 *   node scripts/render-tasbih.mjs            # every material
 *   node scripts/render-tasbih.mjs amber      # one material
 *
 * Needs `cwebp`. Writes assets/tasbih/<material>/<part>.webp at 3x.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pngjs from "pngjs";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "../assets/tasbih");
const SCALE = 3; // pixels per point
const TILT = 0.36; // the top of every piece leans towards you, so its hole shows

/* ------------------------------------------------------------------ maths */
const { hypot, min, max, abs, sin, cos, pow, exp, floor, sqrt, atan2, PI } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const mul = (a, b) => (typeof b === "number" ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]]);
const hex = (h) => [1, 3, 5].map((i) => pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const reflect = (d, n) => add(d, n, -2 * dot(d, n));
const smax = (a, b, k) => { const h = clamp(0.5 + (0.5 * (a - b)) / k); return mix(b, a, h) + k * h * (1 - h); };
const ct = cos(TILT), st = sin(TILT);
const toObj = ([x, y, z]) => [x, y * ct + z * st, -y * st + z * ct];
const toView = ([x, y, z]) => [x, y * ct - z * st, y * st + z * ct];

const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const c = (a, b, d) => hash(i + a, j + b, k + d);
  return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const fbm = (x, y, z, o = 4) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); n += a; a *= 0.5; x = x * 2.03 + 7.1; y = y * 2.03 + 3.3; z = z * 2.03 + 5.7; } return s / n; };

/* --------------------------------------------------------------- lighting */
const KEY = norm([-0.55, 0.62, 0.6]);
const RIM = norm([0.92, 0.1, 0.12]);
const kr = norm([KEY[2], 0, -KEY[0]]);
const ku = norm([KEY[1] * kr[2] - KEY[2] * kr[1], KEY[2] * kr[0] - KEY[0] * kr[2], KEY[0] * kr[1] - KEY[1] * kr[0]]);
/** A softly lit room: a tall window up left, a strip light right, warm floor. */
function env(d) {
  const t = d[1] * 0.5 + 0.5;
  let c = mix3([0.05, 0.035, 0.025], [0.2, 0.22, 0.27], step(0.25, 0.95, t));
  const f = dot(d, KEY);
  if (f > 0) {
    const u = dot(d, kr) / f, v = dot(d, ku) / f;
    const w = step(0.4, 0.33, abs(u)) * step(0.52, 0.44, abs(v)) * (0.25 + 0.75 * step(0.012, 0.035, abs(u))) * (0.25 + 0.75 * step(0.012, 0.035, abs(v + 0.06)));
    c = add(c, [7.6, 7.2, 6.6], w);
    c = add(c, [0.5, 0.48, 0.45], pow(f, 6));
  }
  c = add(c, [1.7, 1.75, 2], step(0.86, 0.95, dot(norm([d[0], d[1] * 0.35, d[2]]), RIM)) * step(0.75, 0.4, abs(d[1])));
  return add(c, [0.34, 0.24, 0.15], pow(max(0, -d[1]), 2) * 0.7);
}

/* -------------------------------------------------------------- materials */
const F = (n, f0 = 0.045) => f0 + (1 - f0) * pow(1 - clamp(n[2]), 5);
const GOLD = [0.98, 0.68, 0.28], SILVER = [0.86, 0.87, 0.9];

const wood = (p, s) => {
  const a = 0.5 + s * 1.3, x = p[0] * cos(a) - p[1] * sin(a), y = p[0] * sin(a) + p[1] * cos(a), z = p[2];
  const w1 = fbm(x * 1.1 + s * 9, y * 0.6 + 2, z * 1.1, 3), w2 = fbm(x * 1.3 + 5, y * 0.7 + s * 4, z * 1.3 + 8, 3);
  const r = hypot(x + 1.5 + (w1 - 0.5) * 1.5, z * 0.8 + 0.4 + (w2 - 0.5) * 1.5);
  const ring = 0.5 + 0.5 * sin(r * 17 + w2 * 5);
  let c = mix3(hex("#C28A4B"), hex("#8A5226"), clamp(w1 * 1.5 - 0.25));
  c = mix3(c, hex("#3A1C0A"), pow(ring, 6) * (0.3 + 0.65 * w2));
  c = mix3(c, hex("#2E1608"), step(0.62, 0.74, fbm(x * 2.2 + s, y * 0.45, z * 2.2 + 4, 3)) * 0.55);
  return mul(c, 0.78 + 0.3 * noise(x * 42, y * 3.2, z * 42) + 0.14 * noise(x * 90, y * 9, z * 90));
};
const jade = (p, s) => {
  const w = fbm(p[0] * 0.9 + s * 7, p[1] * 0.9, p[2] * 0.9, 3), v = fbm(p[0] * 1.5 + w * 2, p[1] * 1.5 + s * 5, p[2] * 1.5, 4);
  let c = mix3(hex("#175A3C"), hex("#4A9570"), step(0.3, 0.72, v));
  c = mix3(c, hex("#A5CDB3"), step(0.55, 0.85, w) * 0.55);
  return mix3(c, hex("#0D3B27"), step(0.05, 0, abs(v - 0.47)) * 0.22);
};
const onyx = (p, s) => {
  const y = p[1] * cos(s * 1.1) + p[0] * sin(s * 1.1) + (fbm(p[0] * 1.3 + s * 5, p[1] * 1.3, p[2] * 1.3, 3) - 0.5) * 0.75;
  const c = [0.012, 0.012, 0.015];
  const b = step(0.075, 0.03, abs(y - 0.24)) * 0.62 + step(0.03, 0.008, abs(y - 0.4)) * 0.4 + step(0.03, 0.006, abs(y + 0.48)) * 0.28;
  return mix3(c, [0.62, 0.6, 0.58], b * (0.6 + 0.4 * noise(p[0] * 9, p[1] * 9, p[2] * 9)));
};

/** Light that travels inside amber: honey deepens with distance, clouds glow. */
function amber(p, n, sdf, seed, cord) {
  const eta = 1 / 1.54, c = clamp(n[2]), k = 1 - eta * eta * (1 - c * c);
  let d = norm(add(mul([0, 0, -1], eta), n, eta * c - sqrt(k)));
  let q = add(p, d, 0.04), T = [1, 1, 1], out = [0, 0, 0];
  for (let i = 0; i < 70; i++) {
    const o = toObj(q);
    const core = hypot(o[0], o[2]), ds = 0.045;
    if (core < 0.085) return add(out, mul(mul(mix3(cord, [0.9, 0.3, 0.05], 0.3), T), (0.5 + 0.9 * pow(clamp(1 + (o[0] - 0.13) * 2.4), 2)) * (0.8 + 0.2 * sin(o[1] * 42 + o[0] * 14))));
    if (core < 0.19) { q = add(q, d, ds); continue; } // the drilled hole
    if (i > 1 && sdf(o)[0] > 0) break;
    const cl = fbm(o[0] * 1.5 + seed * 6, o[1] * 1.5 + seed, o[2] * 1.5, 4);
    const cloud = step(0.5, 0.7, cl) * 2.6 + 0.16, lit = pow(clamp(0.62 + 0.45 * dot(q, KEY)), 1.4) + 0.75 * pow(clamp(-dot(norm(q), KEY)), 3);
    out = add(out, mul(mul([1.45, 0.62, 0.12], T), cloud * lit * ds * 0.95));
    T = mul(T, [exp(-ds * (0.3 + cloud * 0.45)), exp(-ds * (1.15 + cloud * 0.6)), exp(-ds * (3.4 + cloud * 0.8))]);
    q = add(q, d, ds);
  }
  const back = env(norm([d[0] * 1.5, d[1] * 1.5, -1]));
  return add(out, mul(add(back, [1.3, 1.1, 0.9], 1.3 * pow(clamp(-dot(norm(q), KEY)), 4) + 0.12), T));
}

const MATERIALS = {
  olive: { cord: "#CDB894", metal: GOLD, tex: wood, gloss: 0.55, blur: 0.09 },
  amber: { cord: "#8A2E22", metal: GOLD, gloss: 1, blur: 0.012 },
  green: { cord: "#E9BE68", metal: GOLD, tex: jade, gloss: 0.8, blur: 0.05, wrap: 0.45 },
  white: { cord: "#E9EAF0", metal: SILVER, gloss: 0.85, blur: 0.035, wrap: 0.12 },
  onyx: { cord: "#7D838E", metal: SILVER, tex: onyx, gloss: 1.15, blur: 0.012 },
};

/* ----------------------------------------------------------------- shapes */
// Each returns [distance, part]: 0 body, 1 metal, 2 thread. Axis is y.
const TWIST = 7.0566; // six turns of the thread in exactly 40 points, so cord pictures join
const cordSdf = (o, a, b, r = 0.105) => {
  const th = atan2(o[2], o[0]);
  return max((hypot(o[0], o[2]) - r * (0.86 + 0.2 * abs(cos(1.5 * (th + o[1] * TWIST))))) * 0.6, a - o[1], o[1] - b);
};
const pick = (...xs) => xs.reduce((a, b) => (b[0] < a[0] ? b : a));

const beadSdf = (o) => {
  const ball = hypot(o[0], o[1] * 1.03, o[2]) - 1;
  const body = smax(ball, 0.175 - hypot(o[0], o[2]), 0.07);
  return pick([body, 0], [cordSdf(o, -0.3, 9), 2]);
};
const dividerSdf = (o) => {
  const r = hypot(o[0], o[2]), th = atan2(o[2], o[0]), y = abs(o[1]);
  const body = smax((hypot(r * 0.62, o[1] * 1.42) - 0.62) * 0.8, 0.16 - r, 0.05);
  const ring = hypot(max(0, r - 0.6), y - 0.44) - 0.075 - 0.018 * cos(th * 26);
  return pick([body, 0], [max(ring, 0.15 - r) * 0.7, 1], [cordSdf(o, -0.3, 9, 0.115), 2]);
};
const IMAM_H = 2.55;
const imamSdf = (o) => {
  const r = hypot(o[0], o[2]), th = atan2(o[2], o[0]), y = o[1];
  const t = clamp((y + 2.05) / 3.95);
  let R = 0.5 + 0.48 * pow(sin(PI * pow(t, 0.8)), 0.85);
  const carve = step(0.08, 0.2, t) * step(0.93, 0.82, t);
  const g1 = abs(sin(3 * th + y * 2.9)), g2 = abs(sin(3 * th - y * 2.9));
  R -= 0.055 * carve * (step(0.2, 0.03, g1) + step(0.2, 0.03, g2) * (g1 > 0.2 ? 1 : 0));
  R -= 0.05 * (step(0.055, 0.02, abs(t - 0.09)) + step(0.055, 0.02, abs(t - 0.92)) * 0.8);
  const body = max((r - R) * 0.55, -2.08 - y, y - 1.92);
  const capR = (c, a, f) => hypot(max(0, r - c), max(0, abs(y - a) - f));
  const caps = min(capR(0.5, -2.1, 0.1) - 0.07 - 0.012 * cos(th * 22), capR(0.34, -2.34, 0.08) - 0.07, capR(0.5, 1.95, 0.07) - 0.07 - 0.012 * cos(th * 22), hypot(r, y - 2.24) - 0.29);
  const hole = 0.17 - r;
  return pick([max(body, hole), 0], [max(caps, hole) * 0.75, 1], [cordSdf(o, 0, 9, 0.14), 2]);
};
/** The tassel's silver or gold bell, its loop and the thread wound under it. */
const bellSdf = (o) => {
  const r = hypot(o[0], o[2]), th = atan2(o[2], o[0]), y = o[1];
  const bell = max((r - (0.34 + 0.4 * pow(clamp((0.95 - y) / 0.95), 0.55)) + 0.02 * cos(th * 14) * step(0.7, 0.1, y)) * 0.6, -y, y - 0.95);
  const lip = hypot(max(0, r - 0.72), y - 0.02) - 0.075;
  const knob = hypot(r, y - 1.12) - 0.25;
  const wrap = max((r - 0.6 - 0.035 * abs(sin(y * 26 + th * 0.5))) * 0.7, y, -0.55 - y);
  return pick([min(bell, lip, knob), 1], [wrap, 2], [cordSdf(o, 1, 9, 0.18), 2]);
};
const cordOnly = (o) => [cordSdf(o, -99, 99), 2];

/* --------------------------------------------------------------- renderer */
function shade(p, n, part, sdf, m, seed, rnd, neighbours) {
  const o = toObj(p);
  let ao = 1;
  for (let i = 1; i < 5; i++) { const h = i * 0.07; ao -= max(0, h - sdf(toObj(add(p, n, h)))[0]) * (0.95 / i); }
  ao = clamp(ao, 0.08, 1);
  if (neighbours) for (const c of [2, -2]) { const v = add(toView([0, c, 0]), p, -1), l = hypot(...v); ao *= 1 - 0.85 * max(0, dot(n, v) / l) / (l * l); }
  let sh = 1;
  for (let t = 0.05, i = 0; i < 22 && t < 2.4; i++) { const d = sdf(toObj(add(p, KEY, t)))[0]; sh = min(sh, 9 * d / t); if (sh < 0.02) break; t += clamp(d, 0.03, 0.2); }
  sh = clamp(sh);
  const w = m.wrap && part === 0 ? m.wrap : 0;
  const kd = max(0, (dot(n, KEY) + w) / (1 + w)) * mix(1, sh, 1 - w), rd = max(0, dot(n, RIM));
  const light = add(add(mul([2.05, 1.92, 1.74], kd), mul([0.24, 0.255, 0.32], (0.55 + 0.45 * n[1]) * ao)), add([0, 0, 0], [0.55, 0.57, 0.66], rd * ao));
  const jit = (b) => norm([n[0] + (rnd() - 0.5) * b * 2, n[1] + (rnd() - 0.5) * b * 2, n[2] + (rnd() - 0.5) * b * 2]);
  const V = [0, 0, -1], occ = mix(ao, 1, 0.15);

  if (part === 1) return mul(mul(add(env(reflect(V, jit(0.07))), [0.22, 0.22, 0.24]), m.metal), 0.15 + 0.85 * ao);
  if (part === 2) {
    const th = atan2(o[2], o[0]), ph = th + o[1] * TWIST, fibre = 0.72 + 0.5 * noise(cos(ph) * 6 + 9, sin(ph) * 6 + 9, 3 + 2 * sin(o[1] * TWIST * 0.5));
    return mul(mul(hex(m.cord), light), fibre * (0.35 + 0.65 * ao) * 0.72);
  }
  const spec = mul(env(reflect(V, jit(m.blur))), F(n) * m.gloss * occ);
  if (m === MATERIALS.amber) return add(mul(amber(p, n, sdf, seed, hex(m.cord)), 0.55 + 0.45 * ao), spec);
  if (m === MATERIALS.white) {
    const f = 1 - clamp(n[2]), irid = [0, 2.1, 4.2].map((k) => 1 + 0.075 * cos(f * 7 + n[1] * 1.8 + k + seed));
    const soft = env(reflect(V, jit(0.32)));
    return add(add(mul(mul(mul([0.66, 0.635, 0.6], irid), light), (0.3 + 0.7 * ao) * (0.5 + 0.38 * n[2])), mul(mul(soft, irid), 0.13 * occ)), spec);
  }
  let c = m.tex(o, seed);
  c = mul(mul(c, light), 0.35 + 0.65 * ao);
  if (m === MATERIALS.green) c = add(c, mul(m.tex(o, seed), [0.35, 0.6, 0.42]), 0.55 * pow(clamp(-dot(n, KEY) * 0.7 + 0.35), 2) * ao);
  return add(c, spec);
}

const tone = (x) => { x *= 0.92; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)); };
const srgb = (x) => pow(clamp(x), 1 / 2.2);

/** w × h points; `unit` points per shape unit; (cx, cy) is the shape's centre in the picture. */
function render({ w, h, unit, cx, cy, sdf, m, seed = 0, spp = 4, zr = 1.6, neighbours }) {
  const W = w * SCALE, H = h * SCALE, buf = new Float32Array(W * H * 4);
  let s = 1234567 + floor(seed * 99);
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    let c = [0, 0, 0], a = 0;
    for (let i = 0; i < spp * spp; i++) {
      const x = ((px + ((i % spp) + rnd()) / spp) / SCALE - cx) / unit, y = -((py + (floor(i / spp) + rnd()) / spp) / SCALE - cy) / unit;
      let z = zr, hit = null;
      for (let k = 0; k < 90 && z > -zr; k++) { const r = sdf(toObj([x, y, z])); if (r[0] < 0.0025) { hit = r; break; } z -= max(r[0], 0.004); }
      if (!hit) continue;
      const p = [x, y, z], e = 0.006, g = (d) => sdf(toObj(add(p, d, e)))[0] - sdf(toObj(add(p, d, -e)))[0];
      const n = norm([g([1, 0, 0]), g([0, 1, 0]), g([0, 0, 1])]);
      c = add(c, shade(p, n, hit[1], sdf, m, seed, rnd, neighbours).map(tone)); a++;
    }
    const q = (py * W + px) * 4;
    if (a) { buf[q] = c[0] / a; buf[q + 1] = c[1] / a; buf[q + 2] = c[2] / a; buf[q + 3] = a / (spp * spp); }
  }
  return { W, H, buf };
}

/** A soft shadow under the shape, which also falls on the bead below. */
function shadowed({ W, H, buf }, dx, dy, blur, strength) {
  const a = new Float32Array(W * H), R = Math.round(blur * SCALE);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const sx = x - Math.round(dx * SCALE), sy = y - Math.round(dy * SCALE); if (sx >= 0 && sy >= 0 && sx < W && sy < H) a[y * W + x] = buf[(sy * W + sx) * 4 + 3]; }
  for (let pass = 0; pass < 3; pass++) for (const [n, m2, st1, st2] of [[H, W, W, 1], [W, H, 1, W]]) for (let i = 0; i < n; i++) {
    const line = Float32Array.from({ length: m2 }, (_, j) => a[i * st1 + j * st2]); let sum = 0;
    for (let j = -R; j < m2; j++) { if (j + R < m2) sum += line[j + R]; if (j - R - 1 >= 0) sum -= line[j - R - 1]; if (j >= 0) a[i * st1 + j * st2] = sum / (2 * R + 1); }
  }
  for (let i = 0; i < W * H; i++) { const sa = a[i] * strength, fa = buf[i * 4 + 3], out = fa + sa * (1 - fa); for (let k = 0; k < 3; k++) buf[i * 4 + k] = out ? (buf[i * 4 + k] * fa) / out : 0; buf[i * 4 + 3] = out; }
  return { W, H, buf };
}

/** Silk threads hanging from (cx, y0), sorted back to front. */
function threads(img, { cx, y0, y1, r0, r1, cord }) {
  const ss = 3, { W, H, buf } = img, w = W * ss, h = H * ss, col = new Float32Array(w * h * 3), al = new Uint8Array(w * h);
  const base = hex(cord), P = SCALE * ss;
  let s = 42; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  const all = Array.from({ length: 620 }, () => { const f = rnd() * 2 * PI, q = sqrt(rnd()); return { x: cos(f) * q, z: sin(f) * q, len: 1 - rnd() * 0.075, v: 0.72 + rnd() * 0.5, a: rnd() * 6, b: (rnd() - 0.5) * 1.7, c: rnd() * 6 }; }).sort((a, b) => a.z - b.z);
  for (const t of all) {
    const yEnd = y0 + (y1 - y0) * t.len;
    for (let y = y0 * P; y < yEnd * P && y < h; y++) {
      const u = (y / P - y0) / (y1 - y0), sp = mix(r0, r1, pow(u, 0.55) * 0.86 + u * u * 0.14);
      const x = cx + t.x * sp + sin(u * 5 + t.a) * t.b * u + sin(u * 13 + t.c) * 0.25 * u;
      const side = clamp(0.62 - t.x * 0.42 + t.z * 0.22, 0.12, 1.1), sheen = pow(clamp(1 - abs(u - 0.2 - t.x * 0.05) * 3.4), 2) * 0.85 + pow(clamp(1 - abs(u - 0.72) * 4), 2) * 0.3;
      const depth = clamp(0.3 + 0.7 * (t.z * 0.5 + 0.5)), b = t.v * depth * (0.34 + 1.15 * side + sheen * side) * (0.55 + 0.45 * step(0, 0.09, u));
      const xi = Math.round(x * P), yi = floor(y);
      for (let k = -1; k <= 1; k++) { const X = xi + k; if (X < 0 || X >= w) continue; const i = yi * w + X, f = k === 0 ? 1.12 : k < 0 ? 0.95 : 0.66; for (let j = 0; j < 3; j++) col[i * 3 + j] = tone(base[j] * b * f * 1.15 + sheen * side * 0.05); al[i] = 1; }
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = [0, 0, 0], a = 0;
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) { const q = (y * ss + j) * w + x * ss + i; if (al[q]) { a++; for (let k = 0; k < 3; k++) c[k] += col[q * 3 + k]; } }
    if (!a) continue;
    const q = (y * W + x) * 4, fa = buf[q + 3], ta = a / (ss * ss), out = fa + ta * (1 - fa);
    for (let k = 0; k < 3; k++) buf[q + k] = (buf[q + k] * fa + (c[k] / a) * ta * (1 - fa)) / out;
    buf[q + 3] = out;
  }
  return img;
}

function save({ W, H, buf }, dir, name) {
  const png = new pngjs.PNG({ width: W, height: H });
  for (let i = 0; i < W * H; i++) { for (let k = 0; k < 3; k++) png.data[i * 4 + k] = Math.round(srgb(buf[i * 4 + k]) * 255); png.data[i * 4 + 3] = Math.round(clamp(buf[i * 4 + 3]) * 255); }
  const tmp = join(dir, `${name}.png`);
  writeFileSync(tmp, pngjs.PNG.sync.write(png));
  execFileSync("cwebp", ["-quiet", "-q", "90", "-alpha_q", "95", "-m", "6", tmp, "-o", join(dir, `${name}.webp`)]);
  rmSync(tmp);
}

/* ------------------------------------------------------------- the pieces */
// Picture sizes and centres must match SPRITE in src/features/content/tasbihArt.ts.
const ids = process.argv[2] ? [process.argv[2]] : Object.keys(MATERIALS);
for (const id of ids) {
  const m = MATERIALS[id], dir = join(OUT, id);
  mkdirSync(dir, { recursive: true });
  for (let v = 0; v < 4; v++) save(shadowed(render({ w: 68, h: 76, unit: 24, cx: 34, cy: 34, sdf: beadSdf, m, seed: v + 0.37, neighbours: true }), 1.5, 6, 3, 0.55), dir, `bead${v + 1}`);
  save(shadowed(render({ w: 64, h: 52, unit: 22, cx: 32, cy: 23, sdf: dividerSdf, m, seed: 5.2, zr: 1.4 }), 1.5, 5, 3, 0.5), dir, "divider");
  save(shadowed(render({ w: 60, h: 128, unit: 18, cx: 30, cy: 62, sdf: imamSdf, m, seed: 7.4, zr: 2.6 }), 1.5, 5, 3, 0.5), dir, "imam");
  save(shadowed(threads(render({ w: 72, h: 136, unit: 13, cx: 36, cy: 28, sdf: bellSdf, m, zr: 1.8 }), { cx: 36, y0: 32, y1: 122, r0: 7.5, r1: 17, cord: m.cord }), 2, 5, 4, 0.4), dir, "tassel");
  save(render({ w: 12, h: 40, unit: 24, cx: 6, cy: 20, sdf: cordOnly, m, zr: 1.6 }), dir, "cord");
  console.log(id, "done");
}
