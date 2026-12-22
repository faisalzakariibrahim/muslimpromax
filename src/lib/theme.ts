/**
 * Emerald glass. Deep green base, glossy glass surfaces, mint for
 * success/action and gold for light, streaks and Plus.
 */
export const theme = {
  colors: {
    bg: "#03130F",
    surface: "#0A2A20",
    surface2: "#124031",
    primary: "#3DDC97", // mint: actions, done states
    primaryDark: "#03130F",
    gold: "#F4CD7E", // light, streaks, highlights
    text: "#F5F7FF",
    textDim: "rgba(245,247,255,0.68)",
    textFaint: "rgba(245,247,255,0.4)",
    danger: "#FF7A6B",
    glass: "rgba(255,255,255,0.06)",
    glassStrong: "rgba(255,255,255,0.1)",
    glassBorder: "rgba(178,255,224,0.24)",
    glassHighlight: "rgba(255,255,255,0.28)",
  },
  /** Keeps a page readable on wide screens. */
  column: { width: "100%", maxWidth: 760, alignSelf: "center" } as const,
  radius: { sm: 12, md: 18, lg: 26, pill: 999 },
  space: (n: number) => n * 4,
};
export type Theme = typeof theme;
