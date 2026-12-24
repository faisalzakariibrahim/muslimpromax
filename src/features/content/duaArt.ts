import type { ToolId } from "../tools/art";

const ART: Record<string, ToolId> = {
  "morning-dhikr": "fajr",
  "evening-dhikr": "evening",
  "dhikr-after-salah": "tasbih",
  "selected-dua": "library",
};

/** The illustrated icon for a du'a collection. */
export const duaArt = (slug: string): ToolId => ART[slug] ?? "dua";
