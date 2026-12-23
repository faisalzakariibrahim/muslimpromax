/**
 * Shared hi-fi UI primitives from the MuslimProMax Prototype design.
 * Everything renders with react-native-svg (no extra native deps).
 */
import { ReactNode, useRef } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextProps, View, ViewStyle, StyleProp, ColorValue } from "react-native";
import Svg, {
  Defs,
  LinearGradient,
  Stop,
  Rect,
  Path,
  Pattern,
  G,
  Circle,
} from "react-native-svg";
import type { GradientStop } from "./skin";
import { theme } from "./theme";
import { useTone } from "./tone";

/* ------------------------------------------------------------------ fonts */

/**
 * Display serif for headings and numerals. The prototype uses Young Serif;
 * until that font is bundled we fall back to the platform's serif.
 */
export const fonts = {
  display: Platform.select({ ios: "Georgia", android: "serif", default: "serif" }) as string,
};

/* ------------------------------------------------------------------ icons */

/** Line icon paths (24x24, stroke). Tab icons are the prototype's own. */
export const ICON = {
  today:
    "M9 3h6M8 6h8v11a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2zM10 21h4M12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
  focus: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z",
  circle:
    "M9 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16.5 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5M15 14.6c2.6-.3 4.6 1 5.4 4.4",
  more: "M12 6c-2-1.5-5-2-8-1.5V19c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5C17 4 14 4.5 12 6zM12 6v14.5",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0",
  location:
    "M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11zM12 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z",
  tools: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6M14 17h6",
  you: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6",
  proof: "M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8.5 12.2l2.4 2.4 4.6-5",
  beads: "M12 3.5a2 2 0 1 0 0 .01M6.5 6a2 2 0 1 0 0 .01M17.5 6a2 2 0 1 0 0 .01M4.5 12a2 2 0 1 0 0 .01M19.5 12a2 2 0 1 0 0 .01M6.5 18a2 2 0 1 0 0 .01M17.5 18a2 2 0 1 0 0 .01M12 20.5v-3",
  compass: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z",
  book: "M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 7h6",
  hands: "M8 20v-5l-3-4.5a1.3 1.3 0 0 1 2-1.6L9 11V5a1.2 1.2 0 0 1 2.4 0v7M16 20v-5l3-4.5a1.3 1.3 0 0 0-2-1.6L15 11V5a1.2 1.2 0 0 0-2.4 0v7",
  scroll: "M7 4h11a2 2 0 0 1 0 4H7M7 4a2 2 0 0 0 0 4v10a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8M11 12h5M11 15.5h5",
  flame: "M12 21c-3.5 0-6-2.4-6-5.6 0-3.2 2.4-4.9 3.4-7.9.9 1.4 1.4 2.4 1.6 3.6 1.6-1.6 2.5-4 2.3-7.1 3 2.4 4.7 6.2 4.7 10.1 0 4.1-2.5 6.9-6 6.9z",
  chevron: "M9 5l7 7-7 7",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
  sparkle: "M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
} as const;

export type IconName = keyof typeof ICON;

export function Icon({
  name,
  color,
  size = 22,
  strokeWidth = 1.8,
}: {
  name: IconName;
  color: ColorValue;
  size?: number;
  strokeWidth?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d={ICON[name]}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/* -------------------------------------------------------------- gradients */

let nextId = 0;
/** An SVG def id that stays the same for the life of the component. */
export function useSvgId(prefix: string): string {
  const ref = useRef<string | null>(null);
  if (ref.current === null) ref.current = `${prefix}${++nextId}`;
  return ref.current;
}

/** A vertical gradient filling its box. Put it absolutely behind content. */
export function SkyGradient({
  stops,
  style,
}: {
  stops: GradientStop[];
  style?: StyleProp<ViewStyle>;
}) {
  // Stable id per instance so multiple gradients on screen don't collide.
  const id = useSvgId("sky");
  return (
    <View style={style} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            {stops.map((s) => (
              <Stop key={s.offset} offset={s.offset} stopColor={s.color} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/**
 * The prototype's geometric tile (8-point star from two squares, a ring and
 * crosshair ticks), repeated at 56px. Fades out toward the bottom.
 */
export function TilePattern({
  color = theme.colors.gold,
  opacity = 0.12,
  style,
}: {
  color?: string;
  opacity?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const id = useSvgId("tile");
  const fade = `${id}f`;
  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Svg width="100%" height="100%" opacity={opacity}>
        <Defs>
          <Pattern id={id} width="56" height="56" patternUnits="userSpaceOnUse">
            <G fill="none" stroke={color} strokeWidth="1">
              <Rect x="16" y="16" width="24" height="24" />
              <Rect x="16" y="16" width="24" height="24" transform="rotate(45 28 28)" />
              <Circle cx="28" cy="28" r="5" />
              <Path d="M0 28h8.5M47.5 28H56M28 0v8.5M28 47.5V56" />
            </G>
          </Pattern>
          <LinearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000" stopOpacity="0" />
            <Stop offset="1" stopColor={theme.colors.bg} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
        <Rect width="100%" height="100%" fill={`url(#${fade})`} />
      </Svg>
    </View>
  );
}

/* --------------------------------------------------------------- controls */

/** Text in the prayer's accent: links, and whatever is selected. */
export function AccentText({ style, ...props }: TextProps) {
  return <Text {...props} style={[style, { color: useTone().accent }]} />;
}

export function Spinner() {
  return <ActivityIndicator color={useTone().accent} />;
}

/** iOS-style switch drawn to the prototype's 51x31 spec. */
export function Toggle({
  value,
  onPress,
  activeColor,
  disabled,
  accessibilityLabel,
}: {
  value: boolean;
  onPress: () => void;
  activeColor?: string;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { accent } = useTone();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel}
      style={[
        ui.track,
        { backgroundColor: value ? activeColor ?? accent : theme.colors.surface2 },
        { justifyContent: value ? "flex-end" : "flex-start", opacity: disabled ? 0.5 : 1 },
      ]}
    >
      <View style={ui.knob} />
    </Pressable>
  );
}

export function Pill({
  children,
  tone = "default",
  style,
}: {
  children: ReactNode;
  tone?: "default" | "gold" | "green";
  style?: StyleProp<ViewStyle>;
}) {
  const t = PILL[tone];
  return (
    <View style={[ui.pill, { backgroundColor: t.bg, borderColor: t.border }, style]}>
      <Text style={[ui.pillText, { color: t.fg }]}>{children}</Text>
    </View>
  );
}

const PILL = {
  default: { bg: theme.colors.field, border: "rgba(245,247,255,0.14)", fg: theme.colors.text },
  gold: { bg: theme.colors.field, border: "rgba(244,205,126,0.4)", fg: theme.colors.gold },
  green: { bg: "rgba(61,220,151,0.14)", border: "rgba(61,220,151,0.4)", fg: theme.colors.primary },
};

/** Uppercase section eyebrow used above lists. */
export function Eyebrow({ children, style }: { children: ReactNode; style?: StyleProp<any> }) {
  return <Text style={[ui.eyebrow, style]}>{children}</Text>;
}

const ui = StyleSheet.create({
  track: { width: 51, height: 31, borderRadius: 16, padding: 2, flexDirection: "row" },
  knob: { width: 27, height: 27, borderRadius: 14, backgroundColor: theme.colors.text },
  pill: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6, borderRadius: theme.radius.pill },
  pillText: { fontWeight: "700", fontSize: 13 },
  eyebrow: {
    color: "rgba(244,205,126,0.92)",
    fontSize: 13,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
});
