/**
 * Frosted glass over the Kaaba. The prayer's own colours live in tone.ts;
 * fills here are plain see-through white or black, so they take on whatever
 * colour is behind them. Gold is for light, streaks and Plus; mint means done.
 */
export const theme = {
  colors: {
    /** Near-black: text on light buttons, and what shows before a screen paints. */
    bg: "#070A12",
    surface2: "rgba(255,255,255,0.13)",
    /** Text boxes and wells. */
    field: "rgba(0,0,0,0.28)",
    primary: "#3DDC97", // mint: done states only
    gold: "#F4CD7E", // light, streaks, highlights
    text: "#F5F7FF",
    textDim: "rgba(245,247,255,0.72)",
    textFaint: "rgba(245,247,255,0.45)",
    danger: "#FF7A6B",
    glassBorder: "rgba(255,255,255,0.2)",
  },
  /** Keeps a page readable on wide screens. */
  column: { width: "100%", maxWidth: 760, alignSelf: "center" } as const,
  radius: { sm: 12, md: 18, lg: 26, pill: 999 },
  space: (n: number) => n * 4,
};
export type Theme = typeof theme;
