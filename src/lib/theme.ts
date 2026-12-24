/**
 * Night sky glass. Deep midnight base, frosted glass surfaces, mint for
 * success/action and gold for light, streaks and Plus.
 */
export const theme = {
  colors: {
    bg: "#070B1C",
    surface: "#10173A",
    surface2: "#1B2450",
    primary: "#3DDC97", // mint: actions, done states
    primaryDark: "#070B1C",
    gold: "#F4CD7E", // light, streaks, highlights
    violet: "#A99BFF",
    text: "#F5F7FF",
    textDim: "rgba(245,247,255,0.68)",
    textFaint: "rgba(245,247,255,0.58)",
    danger: "#FF7A6B",
    glass: "rgba(255,255,255,0.06)",
    glassStrong: "rgba(255,255,255,0.1)",
    glassBorder: "rgba(255,255,255,0.12)",
    glassHighlight: "rgba(255,255,255,0.28)",
  },
  radius: { sm: 12, md: 18, lg: 26, pill: 999 },
  space: (n: number) => n * 4,
};
export type Theme = typeof theme;
