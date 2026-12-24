/** An illustrated glass icon that sinks and glows, and the clock that moves the artwork. */
import { memo, ReactNode, useCallback, useEffect, useState } from "react";
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { useFocusEffect } from "expo-router";
import Animated, { SharedValue, useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { haptic } from "@/lib/motion";
import { theme } from "@/lib/theme";
import { useTone } from "@/lib/tone";
import { ART, ArtProps, ToolId } from "./art";
import { Clock, Gloss } from "./art/kit";

/** Runs the artwork inside it, only while the screen is in front and motion is allowed. */
export function ArtClock({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(false);
  const still = useReducedMotion();
  const clock = useSharedValue(0);
  const ticker = useFrameCallback((f) => {
    clock.value += (f.timeSincePreviousFrame ?? 0) / 1000;
  }, false);
  useFocusEffect(
    useCallback(() => {
      setActive(true);
      return () => setActive(false);
    }, [])
  );
  useEffect(() => {
    ticker.setActive(active && !still);
  }, [ticker, active, still]);
  return <Clock.Provider value={clock}>{children}</Clock.Provider>;
}

type IconProps = ArtProps & {
  id: ToolId;
  size: number;
  /** 0 at rest, 1 while pressed. */
  press?: SharedValue<number>;
  dimmed?: boolean;
};

export const ArtIcon = memo(function ArtIcon({ id, size, press, dimmed, ...art }: IconProps) {
  const Art = ART[id];
  const radius = size * 0.25;
  const tone = useTone();
  const sink = useAnimatedStyle(() => ({ transform: [{ scale: 1 - (press ? press.value : 0) * 0.08 }] }));
  const glow = useAnimatedStyle(() => ({ opacity: press ? press.value : 0 }));
  return (
    <Animated.View style={[{ width: size, height: size }, sink]}>
      <Animated.View style={[StyleSheet.absoluteFill, s.halo, { borderRadius: radius, boxShadow: `0 0 26px 5px ${tone.accent}BF` }, glow]} />
      <View style={[s.icon, { borderRadius: radius, borderColor: tone.edge }]}>
        <View style={[StyleSheet.absoluteFill, dimmed && s.dimmed]}>
          <Art {...art} />
        </View>
        <Gloss id={id} />
        <Animated.View style={[StyleSheet.absoluteFill, s.flash, glow]} />
      </View>
    </Animated.View>
  );
});

export function usePressGlow(quiet = false) {
  const press = useSharedValue(0);
  return {
    press,
    onPressIn: () => {
      press.value = withTiming(1, { duration: 90 });
      if (!quiet) haptic("light");
    },
    onPressOut: () => {
      press.value = withTiming(0, { duration: 420 });
    },
  };
}

/** An illustrated icon with its name underneath. */
export function ArtButton({
  label,
  badge,
  style,
  onPress,
  accessibilityLabel = label,
  ...icon
}: Omit<IconProps, "press"> & { label: string; badge?: ReactNode; style?: StyleProp<ViewStyle>; onPress: () => void; accessibilityLabel?: string }) {
  const { press, ...handlers } = usePressGlow();
  return (
    <Pressable {...handlers} onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={[s.button, style]}>
      <View>
        <ArtIcon {...icon} press={press} />
        {badge && <View style={s.badge}>{badge}</View>}
      </View>
      <Text style={s.label} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  icon: { flex: 1, overflow: "hidden", borderWidth: 1 },
  dimmed: { opacity: 0.62 },
  halo: { pointerEvents: "none" },
  flash: { backgroundColor: "rgba(255,255,255,0.18)", pointerEvents: "none" },
  button: { alignItems: "center", gap: 7 },
  badge: { position: "absolute", top: -6, right: -8, pointerEvents: "none" },
  label: { fontSize: 12.5, lineHeight: 16, fontWeight: "700", color: theme.colors.text },
});
