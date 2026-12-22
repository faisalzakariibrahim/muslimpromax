import AsyncStorage from "@react-native-async-storage/async-storage";

/** Where each icon sits in the Tools grid, and remembering it on this device. */

const KEY = "mpm.toolOrder";

export type Grid = { cols: number; cellW: number; cellH: number; count: number };

/** Saved order, minus icons that are gone, plus new ones at the end. */
export function mergeOrder(saved: unknown, all: string[]): string[] {
  const known = Array.isArray(saved) ? saved.filter((id, i) => all.includes(id) && saved.indexOf(id) === i) : [];
  return [...known, ...all.filter((id) => !known.includes(id))];
}

/** A copy of the order with one icon moved; the others slide along. */
export function moveTo(order: string[], id: string, index: number): string[] {
  "worklet";
  const rest = order.filter((x) => x !== id);
  const at = Math.max(0, Math.min(rest.length, index));
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}

export function slotPosition(index: number, g: Grid): { x: number; y: number } {
  "worklet";
  return { x: (index % g.cols) * g.cellW, y: Math.floor(index / g.cols) * g.cellH };
}

/** The slot nearest to an icon whose top-left corner is at x, y. */
export function slotAt(x: number, y: number, g: Grid): number {
  "worklet";
  const col = Math.max(0, Math.min(g.cols - 1, Math.round(x / g.cellW)));
  const row = Math.max(0, Math.round(y / g.cellH));
  return Math.min(g.count - 1, row * g.cols + col);
}

export async function loadOrder(all: string[]): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return mergeOrder(raw ? JSON.parse(raw) : null, all);
  } catch {
    return [...all];
  }
}

export async function saveOrder(order: string[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(order)).catch(() => {});
}

export async function resetOrder(): Promise<void> {
  await AsyncStorage.removeItem(KEY).catch(() => {});
}
