/** Tools this release shows: only ones that work, and Premium only when it can be bought. */
export function visibleTools<T extends { id: string; soon?: boolean }>(
  tools: T[],
  f: { plus: boolean; unfinishedTools: boolean }
): T[] {
  return tools.filter((t) => (f.unfinishedTools || !t.soon) && (f.plus || t.id !== "premium"));
}
