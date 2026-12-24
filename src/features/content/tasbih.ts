import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Tasbih — a bead-string dhikr counter. Pure logic lives here (dhikr list,
 * bead layout, phases) so the screen stays thin and this file stays testable.
 */

export type Phase = { to: number; n: number; ar: string; tr: string; m: string };
export type DhikrMode = "set" | "daily" | "open";
export type Dhikr = {
  id: string;
  label: string;
  ar: string;
  arShort?: string;
  tr: string;
  meaning: string;
  ref: string;
  rule: string;
  target: number;
  mode: DhikrMode;
  phases?: Phase[];
};

export const DHIKR: Dhikr[] = [
  {
    id: "fatimah",
    label: "Tasbih after salah",
    ar: "سُبْحَانَ ٱللَّٰهِ",
    arShort: "سبحان الله · الحمد لله · الله أكبر",
    tr: "SubhanAllah",
    meaning: "Glory be to Allah",
    ref: "Sahih Muslim 596",
    rule: "33 · 33 · 34, once after each prayer",
    target: 100,
    mode: "set",
    phases: [
      { to: 33, n: 33, ar: "سُبْحَانَ ٱللَّٰهِ", tr: "SubhanAllah", m: "Glory be to Allah" },
      { to: 66, n: 33, ar: "ٱلْحَمْدُ لِلَّٰهِ", tr: "Alhamdulillah", m: "All praise is for Allah" },
      { to: 100, n: 34, ar: "ٱللَّٰهُ أَكْبَرُ", tr: "Allahu Akbar", m: "Allah is the Greatest" },
    ],
  },
  {
    id: "istighfar",
    label: "Astaghfirullah",
    ar: "أَسْتَغْفِرُ ٱللَّٰهَ",
    tr: "Astaghfirullah",
    meaning: "I seek forgiveness from Allah",
    ref: "Sahih Muslim 2702",
    rule: "100 a day, more if you wish",
    target: 100,
    mode: "daily",
  },
  {
    id: "salawat",
    label: "Salawat",
    ar: "ٱللَّٰهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ",
    tr: "Allahumma salli ʿala Muhammad",
    meaning: "O Allah, send blessings upon Muhammad",
    ref: "Sahih Muslim 408",
    rule: "Open count, rounds of 100",
    target: 100,
    mode: "open",
  },
  {
    id: "bihamdihi",
    label: "SubhanAllahi wa bihamdihi",
    ar: "سُبْحَانَ ٱللَّٰهِ وَبِحَمْدِهِ",
    tr: "SubhanAllahi wa bihamdihi",
    meaning: "Glory be to Allah, and praise be to Him",
    ref: "Sahih al-Bukhari 6405",
    rule: "100 a day, more if you wish",
    target: 100,
    mode: "daily",
  },
  {
    id: "tahlil",
    label: "La ilaha illallah",
    ar: "لَا إِلَٰهَ إِلَّا ٱللَّٰهُ",
    tr: "La ilaha illallah",
    meaning: "There is no god but Allah",
    ref: "Jamiʿ at-Tirmidhi 3383",
    rule: "Open count, rounds of 100",
    target: 100,
    mode: "open",
  },
  {
    id: "hawqala",
    label: "La hawla wa la quwwata",
    ar: "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِٱللَّٰهِ",
    tr: "La hawla wa la quwwata illa billah",
    meaning: "There is no might nor power except with Allah",
    ref: "Sahih al-Bukhari 6384",
    rule: "Open count, rounds of 100",
    target: 100,
    mode: "open",
  },
];

export const CUSTOM_TARGETS = [33, 99, 100];
export const CUSTOM_MAX_LEN = 40;

/** A user-typed dhikr. Counted like a daily target; totals key on "custom". */
export function customDhikr(text: string, target: number): Dhikr {
  const t = text.trim().slice(0, CUSTOM_MAX_LEN);
  return {
    id: "custom",
    label: t || "Your dhikr",
    ar: t || "ذِكْر",
    tr: t ? "" : "Your own dhikr",
    meaning: "Your own dhikr",
    ref: "",
    rule: `Target ${target}`,
    target,
    mode: "daily",
  };
}

// ---------------------------------------------------------------------------
// Bead string geometry
// ---------------------------------------------------------------------------

export type BeadKind = "bead" | "marker" | "imam";
export type BeadItem = { k: BeadKind; n?: number };

/** Width × length along the cord of each bead kind, in points. Neighbours touch. */
export const BEAD_SIZE: Record<BeadKind, [number, number]> = { bead: [48, 45], marker: [44, 29], imam: [36, 86] };
/** The gap the next bead is pulled through: uncounted above GAP_TOP, counted below GAP_BOTTOM. */
export const GAP_TOP = 136;
export const GAP_BOTTOM = 204;

/** t beads, the last one the imam, with a flat marker after every 33rd. */
export function beadItems(t: number): BeadItem[] {
  const a: BeadItem[] = [];
  for (let i = 1; i <= t; i++) {
    a.push({ k: i === t ? "imam" : "bead", n: i });
    if (i % 33 === 0 && t - i > 1) a.push({ k: "marker" });
  }
  return a;
}

/** Index of the first uncounted item (markers travel with the bead before them). */
export function splitIndex(items: BeadItem[], count: number): number {
  if (!count) return 0;
  let k = items.findIndex((it) => it.n === count) + 1;
  while (items[k] && items[k].k === "marker") k++;
  return k;
}

export type BeadGeometry = {
  tops: number[];
  split: number;
  /** First index that moves when dragging up to undo. */
  undoStart: number;
  /** Drag distance that pulls the next bead fully through the gap. */
  down: number;
  /** Drag distance that pushes the last counted bead fully back. */
  up: number;
  /** Where the imam that starts the round hangs, below every counted bead. */
  base: number;
};

export function layoutBeads(items: BeadItem[], count: number): BeadGeometry {
  const split = splitIndex(items, count);
  const tops = new Array<number>(items.length);
  let yb = GAP_TOP;
  for (let k = split; k < items.length; k++) {
    tops[k] = yb - BEAD_SIZE[items[k].k][1];
    yb = tops[k];
  }
  let yt = GAP_BOTTOM;
  for (let k = split - 1; k >= 0; k--) {
    tops[k] = yt;
    yt += BEAD_SIZE[items[k].k][1];
  }
  const undoStart = count > 0 ? items.findIndex((it) => it.n === count) : split;
  const gap = GAP_BOTTOM - GAP_TOP;
  return {
    tops,
    split,
    undoStart,
    down: gap + (items[split] ? BEAD_SIZE[items[split].k][1] : 0),
    up: gap + (count > 0 ? BEAD_SIZE[items[undoStart].k][1] : 0),
    base: yt,
  };
}

/**
 * How far each item moves while a finger drags the strand by dy. The pulled
 * bead slides alone until it touches the next one, then pushes the rest along.
 * Index -1 is the hanging imam.
 */
export function dragOffsets(g: BeadGeometry, dy: number): (k: number) => number {
  const gap = GAP_BOTTOM - GAP_TOP;
  if (dy > 0) {
    if (g.split >= g.tops.length) return () => 0;
    const d = Math.min(dy, g.down);
    const push = Math.max(0, d - gap);
    return (k) => (k === g.split ? d : k < g.split ? push : 0);
  }
  if (dy < 0 && g.undoStart < g.split) {
    const d = Math.max(dy, -g.up);
    const push = Math.min(0, d + gap);
    return (k) => (k >= g.split ? push : k >= g.undoStart ? d : 0);
  }
  return () => 0;
}

/**
 * After a count (dir 1) or an undo (dir -1), the moved bead first slides alone
 * until it taps its neighbour, then the whole strand moves on together.
 * Takes each item's offset from its resting place; returns the offsets at the
 * tap and how long the slide to it takes.
 */
export function settleStrand(from: Map<number, number>, split: number, dir: 1 | -1): { meet: Map<number, number>; ms: number } {
  const hit = from.get(dir === 1 ? -1 : Math.max(...from.keys())) ?? 0;
  const meet = new Map<number, number>();
  let slide = 0;
  from.forEach((d, k) => {
    const falling = dir === 1 ? k < split && d < hit : k >= split && d > hit;
    if (falling) slide = Math.max(slide, Math.abs(d - hit));
    meet.set(k, falling ? hit : d);
  });
  const behind = Math.max(0, Math.abs(hit) / BEAD_SIZE.bead[1] - 1);
  const full = 120 * Math.sqrt(Math.min(1, slide / (GAP_BOTTOM - GAP_TOP)));
  return { meet, ms: full * Math.max(0.3, 1 - behind) };
}

// The cord hangs as if draped over a finger: a soft bow, straight at the gap.
const BOW = 26;
const BOW_SPAN = 330;
const MID = (GAP_TOP + GAP_BOTTOM) / 2;

/** Sideways position of the cord at height y, in points from the centre. */
export function strandX(y: number): number {
  return BOW * Math.cos((y - MID) / (BOW_SPAN / 2)) - BOW / 2;
}

/** Degrees to turn a piece at height y so it follows the cord. */
export function strandTilt(y: number): number {
  const slope = (-BOW / (BOW_SPAN / 2)) * Math.sin((y - MID) / (BOW_SPAN / 2));
  return (-Math.atan(slope) * 180) / Math.PI;
}

/** Which of the four bead pictures bead n uses, so neighbours never match. */
export function beadPicture(n: number): number {
  return [0, 2, 1, 3, 0, 3, 1, 2][n % 8];
}

/** Release outcome of a drag: pull past half counts, a slow push past half undoes. */
export function releaseAction(dy: number, ms: number, g: Pick<BeadGeometry, "down" | "up">): "count" | "undo" | null {
  if (dy >= g.down * 0.5) return "count";
  if (dy <= -g.up * 0.5 && ms > 260) return "undo";
  return null;
}

/** Current phase of a 33·33·34 set, or null for single-phrase dhikr. */
export function phaseFor(d: Dhikr, count: number): { phase: Phase; index: number; inPhase: number } | null {
  if (!d.phases) return null;
  const found = d.phases.findIndex((p) => count < p.to);
  const i = found === -1 ? d.phases.length - 1 : found;
  const phase = d.phases[i];
  return { phase, index: i, inPhase: Math.min(phase.n, count - (phase.to - phase.n)) };
}

// ---------------------------------------------------------------------------
// Bead materials (their pictures are in tasbihArt.ts)
// ---------------------------------------------------------------------------

export type Material = { label: string; accent: string };

export const MATERIALS = {
  olive: { label: "Olive wood", accent: "#E1BE8A" },
  amber: { label: "Amber", accent: "#F4B860" },
  green: { label: "Green jade", accent: "#8FDDB8" },
  white: { label: "White pearl", accent: "#F4F1EA" },
  onyx: { label: "Onyx", accent: "#D5DAE2" },
} satisfies Record<string, Material>;

export type MaterialId = keyof typeof MATERIALS;
export const MATERIAL_IDS = Object.keys(MATERIALS) as MaterialId[];

// ---------------------------------------------------------------------------
// Persistence (device-local)
// ---------------------------------------------------------------------------

const KEY = "mpm.tasbihTotals";
const DAY_KEY = "mpm.tasbihToday";
const MAT_KEY = "mpm.tasbihMaterial";

export async function loadTotals(): Promise<Record<string, number>> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** Every dhikr counted today, across all kinds. Starts again at midnight. */
export async function loadToday(now = new Date()): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(DAY_KEY);
    const saved = raw ? JSON.parse(raw) : null;
    return saved?.day === now.toDateString() ? saved.count : 0;
  } catch {
    return 0;
  }
}

/** Adds delta (may be negative for undo) and returns the new total, never below 0. */
export async function addToTotal(id: string, delta = 1, now = new Date()): Promise<number> {
  const [totals, today] = await Promise.all([loadTotals(), loadToday(now)]);
  totals[id] = Math.max(0, (totals[id] ?? 0) + delta);
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(totals));
    await AsyncStorage.setItem(DAY_KEY, JSON.stringify({ day: now.toDateString(), count: Math.max(0, today + delta) }));
  } catch {
    /* non-fatal */
  }
  return totals[id];
}

export async function loadMaterial(): Promise<MaterialId> {
  try {
    const v = await AsyncStorage.getItem(MAT_KEY);
    return v && v in MATERIALS ? (v as MaterialId) : "olive";
  } catch {
    return "olive";
  }
}

export async function saveMaterial(id: MaterialId): Promise<void> {
  await AsyncStorage.setItem(MAT_KEY, id).catch(() => {});
}
