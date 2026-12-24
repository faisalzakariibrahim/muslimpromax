/**
 * Floating glass tab bar: four tabs around a raised Proof Mode button.
 * The active pill slides between tabs with a spring; every tap has a haptic.
 */
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { theme } from "@/lib/theme";
import { useTone } from "@/lib/tone";
import { Frost } from "@/lib/glass";
import { Icon } from "@/lib/ui";
import { TabGlyph, TabName } from "./TabGlyph";
import { haptic, PressableScale, Pulse } from "@/lib/motion";
import { PlusBadge } from "@/features/plus/PlusBadge";
import { FEATURES } from "@/lib/features";

type Slot = { route: string; label: string; icon: TabName } | "proof";
const SLOTS: Slot[] = [
  { route: "index", label: "Today", icon: "today" },
  { route: "circle", label: "Circle", icon: "circle" },
  "proof",
  { route: "tools", label: "Tools", icon: "tools" },
  { route: "more", label: "You", icon: "you" },
];
const SPRING = { damping: 18, stiffness: 220, mass: 0.7 };

type BarProps = {
  state: { index: number; routes: { key: string; name: string }[] };
  emitter: { emit: (e: any) => { defaultPrevented: boolean } };
  navigateToTab: (key: string) => void;
};

export function GlassTabBar({ state, emitter, navigateToTab }: BarProps) {
  const insets = useSafeAreaInsets();
  const tone = useTone();
  const [w, setW] = useState(0);
  const slotW = w / SLOTS.length;
  const activeName = state.routes[state.index]?.name;
  // Hidden routes (Focus) light up the Tools tab they live under.
  const shown = activeName === "focus" ? "tools" : activeName;
  const activeSlot = SLOTS.findIndex((s) => s !== "proof" && s.route === shown);

  const x = useSharedValue(0);
  const o = useSharedValue(0);
  useEffect(() => {
    if (!slotW) return;
    if (activeSlot < 0) {
      o.value = withTiming(0);
      return;
    }
    x.value = o.value === 0 ? activeSlot * slotW : withSpring(activeSlot * slotW, SPRING);
    o.value = withTiming(1, { duration: 200 });
  }, [activeSlot, slotW, x, o]);
  const pill = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateX: x.value }] }));

  const go = (route: string) => {
    const r = state.routes.find((rt) => rt.name === route);
    if (!r) return;
    const ev = emitter.emit({ type: "tabPress", target: r.key, canPreventDefault: true });
    haptic("selection");
    if (activeName !== route && !ev.defaultPrevented) navigateToTab(r.key);
  };

  return (
    <View style={[s.outer, { bottom: Math.max(insets.bottom - 6, 12) }]} pointerEvents="box-none">
      <View style={[s.bar, { borderColor: tone.edge }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        <View style={[StyleSheet.absoluteFill, s.clip]} pointerEvents="none">
          {/* Android has no blur here, so pages scrolling underneath need more cover. */}
          {Platform.OS === "android" ? <View style={[StyleSheet.absoluteFill, { backgroundColor: tone.solid, opacity: 0.85 }]} /> : <Frost amount={60} />}
          <LinearGradient colors={tone.bar} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={["rgba(255,255,255,0.12)", "rgba(255,255,255,0)"]} locations={[0, 0.6]} style={StyleSheet.absoluteFill} />
        </View>
        {!!slotW && (
          <Animated.View style={[s.pillWrap, { width: slotW }, pill]} pointerEvents="none">
            <View style={s.pill} />
          </Animated.View>
        )}
        {SLOTS.map((slot, i) =>
          slot === "proof" ? (
            <View key="proof" style={s.slot} />
          ) : (
            <Pressable
              key={slot.route}
              onPress={() => go(slot.route)}
              accessibilityRole="tab"
              accessibilityState={{ selected: i === activeSlot }}
              accessibilityLabel={slot.label}
              style={s.slot}
            >
              <TabGlyph name={slot.icon} active={i === activeSlot} />
              <Text style={[s.label, { color: i === activeSlot ? theme.colors.gold : theme.colors.textDim }]}>{slot.label}</Text>
            </Pressable>
          )
        )}
      </View>
      {/* Raised Proof Mode button sits over the center slot. */}
      <View style={s.fabWrap} pointerEvents="box-none">
        <Pulse from={0.35} period={2600} style={s.fabGlow}>
          <View style={s.fabGlowInner} />
        </Pulse>
        <PressableScale
          onPress={() => router.push("/verify")}
          feedback="medium"
          scaleTo={0.9}
          accessibilityRole="button"
          accessibilityLabel={`Proof Mode${FEATURES.plus ? " (Plus)" : ""}: verify a prayer`}
        >
          <LinearGradient colors={["#FBE3A6", "#F4CD7E", "#D99A4E"]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={s.fab}>
            <Icon name="proof" size={28} color={theme.colors.bg} strokeWidth={2.1} />
          </LinearGradient>
        </PressableScale>
        <View pointerEvents="none" style={s.fabBadge}>
          <PlusBadge small style={{ borderWidth: 1.5, borderColor: theme.colors.bg }} />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  outer: { position: "absolute", left: 14, right: 14, alignItems: "center" },
  bar: {
    width: "100%",
    height: 68,
    borderRadius: 34,
    flexDirection: "row",
    borderWidth: 1,
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  clip: { borderRadius: 34, overflow: "hidden" },
  pillWrap: { position: "absolute", top: 7, bottom: 7, paddingHorizontal: 5 },
  pill: { flex: 1, borderRadius: 26, backgroundColor: "rgba(255,255,255,0.12)", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)" },
  slot: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2 },
  label: { fontSize: 10.5, fontWeight: "600", letterSpacing: 0.2 },
  fabWrap: { position: "absolute", top: -22, alignSelf: "center", alignItems: "center", justifyContent: "center" },
  fabGlow: { position: "absolute", width: 86, height: 86, borderRadius: 43 },
  fabBadge: { position: "absolute", top: -6, right: -8 },
  fabGlowInner: { flex: 1, borderRadius: 43, backgroundColor: "rgba(244,205,126,0.28)" },
  fab: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: theme.colors.bg,
  },
});
