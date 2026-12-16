/**
 * Shared hi-fi UI primitives from the MuslimProMax Prototype design.
 * Everything renders with react-native-svg (no extra native deps).
 */
import { ReactNode, useRef } from "react";
import { Platform, Pressable, StyleSheet, Text, View, ViewStyle, StyleProp, ColorValue } from "react-native";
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

/** iOS-style switch drawn to the prototype's 51x31 spec. */
export function Toggle({
  value,
  onPress,
  activeColor = theme.colors.primary,
  disabled,
  accessibilityLabel,
}: {
  value: boolean;
  onPress: () => void;
  activeColor?: string;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel}
      style={[
        ui.track,
        { backgroundColor: value ? activeColor : theme.colors.surface2 },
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
  default: { bg: "rgba(10,23,19,0.45)", border: "rgba(242,246,244,0.14)", fg: theme.colors.text },
  gold: { bg: "rgba(10,23,19,0.45)", border: "rgba(230,193,120,0.4)", fg: theme.colors.gold },
  green: { bg: "rgba(107,199,158,0.14)", border: "rgba(107,199,158,0.4)", fg: theme.colors.primary },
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
    color: "rgba(242,246,244,0.7)",
    fontSize: 13,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
});
