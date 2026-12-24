/**
 * Motion primitives: spring press feedback, staggered entrances, haptics.
 * Calm by design: short springs, no bounce past ~4%.
 */
import { ReactNode, useEffect } from "react";
import { Platform, Pressable, PressableProps, StyleProp, ViewStyle } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  FadeIn,
  FadeInDown,
  useReducedMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  Easing,
  useReducedMotion,
} from "react-native-reanimated";

/** True when the user asked the system to reduce motion: skip slides, springs and loops. */
export function useReduceMotion(): boolean {
  return useReducedMotion();
}

export type HapticKind = "selection" | "light" | "medium" | "heavy" | "success" | "warning";

/** Fire-and-forget haptic. Silent where unsupported (web, simulators). */
export function haptic(kind: HapticKind = "selection") {
  if (Platform.OS === "web") return;
  try {
    if (kind === "selection") Haptics.selectionAsync();
    else if (kind === "success") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else if (kind === "warning") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    else
      Haptics.impactAsync(
        kind === "light"
          ? Haptics.ImpactFeedbackStyle.Light
          : kind === "medium"
            ? Haptics.ImpactFeedbackStyle.Medium
            : Haptics.ImpactFeedbackStyle.Heavy
      );
  } catch {}
}

/**
 * True when the person has turned on Reduce Motion (Settings › Accessibility › Motion).
 * Looping and travelling animations must stay still then; short fades are fine.
 */
export function useReduceMotion() {
  return useReducedMotion();
}

const SPRING = { damping: 16, stiffness: 320, mass: 0.6 };

type ScaleProps = Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** How far the press sinks (default 0.96). */
  scaleTo?: number;
  /** Haptic on press-in; pass null for none. */
  feedback?: HapticKind | null;
  /** Layout for the touch target itself (e.g. flex: 1 in a row). */
  outerStyle?: StyleProp<ViewStyle>;
};

/** A Pressable that sinks on touch with a spring and a light haptic. */
export function PressableScale({ style, outerStyle, children, scaleTo = 0.96, feedback = "selection", onPressIn, onPressOut, disabled, ...rest }: ScaleProps) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      {...rest}
      style={outerStyle}
      disabled={disabled}
      onPressIn={(e) => {
        s.value = withSpring(scaleTo, SPRING);
        if (feedback && !disabled) haptic(feedback);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.value = withSpring(1, SPRING);
        onPressOut?.(e);
      }}
    >
      <Animated.View style={[style, a, disabled && { opacity: 0.5 }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Content that rises in on mount; `i` staggers siblings. */
export function Appear({ i = 0, children, style }: { i?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  return (
    <Animated.View
      entering={reduce ? FadeIn.duration(200) : FadeInDown.delay(60 + i * 70).duration(520).easing(Easing.out(Easing.cubic))}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

/** Slow, endless "breathing" scale for living elements (the lantern, live rows). */
export function Breathe({ children, amount = 0.04, period = 3200, style }: { children: ReactNode; amount?: number; period?: number; style?: StyleProp<ViewStyle> }) {
  const v = useSharedValue(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) {
      v.value = 0;
      return;
    }
    v.value = withRepeat(withTiming(1, { duration: period / 2, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [period, v, reduce]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: 1 + v.value * amount }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** Pulse an opacity between `from` and 1 forever. */
export function Pulse({ children, from = 0.45, period = 1800, style }: { children?: ReactNode; from?: number; period?: number; style?: StyleProp<ViewStyle> }) {
  const v = useSharedValue(from);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) {
      v.value = 1;
      return;
    }
    v.value = withRepeat(withSequence(withTiming(1, { duration: period / 2 }), withTiming(from, { duration: period / 2 })), -1);
  }, [from, period, v, reduce]);
  const a = useAnimatedStyle(() => ({ opacity: v.value }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}
