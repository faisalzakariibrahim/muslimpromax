/**
 * The living backdrop: a sky gradient that follows the prayer window, slow
 * drifting light (aurora orbs), twinkling stars, a crescent at night and the
 * occasional shooting star after Isha. Pure Reanimated + SVG, runs in Expo Go.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";
import { useFocusEffect } from "expo-router";
import Animated, {
  cancelAnimation,
  SharedValue,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import type { PrayerName } from "./prayerTimes";
import { SKY, STARS, WELCOME_SKY, GradientStop } from "./skin";
import { useSvgId } from "./ui";
import { Skyline } from "./Skyline";

type Mode = PrayerName | "welcome" | "night";

const NIGHT: GradientStop[] = [
  { offset: 0, color: "#050826" },
  { offset: 0.5, color: "#0C1342" },
  { offset: 1, color: "#070B1C" },
];

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Star = {
  x: number;
  y: number;
  r: number;
  /** Peak brightness, 0.5..1. */
  peak: number;
  /** Whole twinkles per sky clock loop (keeps the loop seamless). */
  cycles: number;
  phase: number;
  bright: boolean;
};

const STAR_COUNT = 120;
/** One sky clock loop; each star twinkles a whole number of times per loop. */
const LOOP_MS = 60_000;

function makeStars(w: number, h: number): Star[] {
  const r = rng(1447);
  const out: Star[] = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    const bright = i % 12 === 0;
    out.push({
      x: r() * w,
      // Denser toward the top of the sky.
      y: Math.pow(r(), 1.6) * h * 0.75,
      r: bright ? 1.5 + r() * 0.7 : 0.5 + r() * 0.9,
      peak: bright ? 1 : 0.5 + r() * 0.5,
      // 15..40 cycles per minute = one twinkle every 1.5–4 s.
      cycles: 15 + Math.floor(r() * 26),
      phase: r() * Math.PI * 2,
      bright,
    });
  }
  return out;
}

/** One star with its own rhythm: dims to about a third, then back. */
function TwinkleStar({ star, clock, max }: { star: Star; clock: SharedValue<number>; max: number }) {
  const a = useAnimatedStyle(() => {
    const wave = 0.5 + 0.5 * Math.sin(clock.value * Math.PI * 2 * star.cycles + star.phase);
    return { opacity: star.peak * max * (0.33 + 0.67 * wave) };
  });
  const d = star.r * 2;
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: star.x - star.r,
          top: star.y - star.r,
          width: d,
          height: d,
          borderRadius: star.r,
          backgroundColor: "#FFFFFF",
        },
        star.bright && { shadowColor: "#DDE6FF", shadowOpacity: 1, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } },
        a,
      ]}
    />
  );
}

const GLINT = 30; // size of the sparkle cross

/** A 4-point glint: grows, turns 45° and fades in about a second. */
function Glint({ x, y, onDone }: { x: number; y: number; onDone: () => void }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) });
    const t = setTimeout(onDone, 1150);
    return () => clearTimeout(t);
  }, [p, onDone]);
  const a = useAnimatedStyle(() => {
    const k = Math.sin(p.value * Math.PI);
    return { opacity: k, transform: [{ scale: 0.25 + k * 0.9 }, { rotate: `${p.value * 45}deg` }] };
  });
  const bar = ["rgba(255,255,255,0)", "#FFFFFF", "rgba(255,255,255,0)"] as const;
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: "absolute", left: x - GLINT / 2, top: y - GLINT / 2, width: GLINT, height: GLINT, alignItems: "center", justifyContent: "center" }, a]}
    >
      <LinearGradient colors={bar} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ position: "absolute", width: GLINT, height: 1.6, borderRadius: 1 }} />
      <LinearGradient colors={bar} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={{ position: "absolute", width: 1.6, height: GLINT, borderRadius: 1 }} />
      <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: "#FFFFFF", shadowColor: "#DDE6FF", shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } }} />
    </Animated.View>
  );
}

function Stars({ stars, max }: { stars: Star[]; max: number }) {
  const clock = useSharedValue(0);
  const bright = useMemo(() => stars.filter((s) => s.bright), [stars]);
  const [glint, setGlint] = useState<{ key: number; x: number; y: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const last = useRef(-1);
  const clear = useCallback(() => setGlint(null), []);
  const reduce = useReducedMotion();

  // Run only while this screen is in front, so hidden tabs don't spend battery.
  useFocusEffect(
    useCallback(() => {
      // Reduce Motion: stars stay still and nothing sparkles.
      if (reduce) return;
      clock.value = withRepeat(withTiming(clock.value + 1, { duration: LOOP_MS, easing: Easing.linear }), -1, false);
      // Every 3–6 s a random bright star (never the same twice in a row) sparkles.
      const schedule = () => {
        timer.current = setTimeout(() => {
          if (bright.length) {
            let i = Math.floor(Math.random() * bright.length);
            if (i === last.current && bright.length > 1) i = (i + 1) % bright.length;
            last.current = i;
            setGlint({ key: Date.now(), x: bright[i].x, y: bright[i].y });
          }
          schedule();
        }, 3000 + Math.random() * 3000);
      };
      schedule();
      return () => {
        cancelAnimation(clock);
        clearTimeout(timer.current);
        setGlint(null);
      };
    }, [clock, bright, reduce])
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {stars.map((s, i) => (
        <TwinkleStar key={i} star={s} clock={clock} max={max} />
      ))}
      {glint && <Glint key={glint.key} x={glint.x} y={glint.y} onDone={clear} />}
    </View>
  );
}

function Orb({ color, size, x, y, dx, dy, period }: { color: string; size: number; x: number; y: number; dx: number; dy: number; period: number }) {
  const id = useSvgId("orb");
  const v = useSharedValue(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) {
      v.value = 0;
      return;
    }
    v.value = withRepeat(withTiming(1, { duration: period, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [period, v, reduce]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: v.value * dx }, { translateY: v.value * dy }] }));
  return (
    <Animated.View style={[{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size }, a]} pointerEvents="none">
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.55} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

function Crescent({ x, y, r }: { x: number; y: number; r: number }) {
  const glow = useSvgId("moon");
  const size = r * 6;
  return (
    <View style={{ position: "absolute", left: x - size / 2, top: y - size / 2 }} pointerEvents="none">
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={glow} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFE9B8" stopOpacity={0.35} />
            <Stop offset="1" stopColor="#FFE9B8" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${glow})`} />
        <Path
          d={`M ${size / 2 + r * 0.2} ${size / 2 - r} A ${r} ${r} 0 1 0 ${size / 2 + r * 0.2} ${size / 2 + r} A ${r * 0.8} ${r * 0.8} 0 1 1 ${size / 2 + r * 0.2} ${size / 2 - r} Z`}
          fill="#FFEFC7"
        />
      </Svg>
    </View>
  );
}

function ShootingStar({ w }: { w: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withRepeat(
      withSequence(withTiming(0, { duration: 0 }), withDelay(6500, withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) }))),
      -1
    );
  }, [p]);
  const a = useAnimatedStyle(() => ({
    opacity: Math.sin(p.value * Math.PI),
    transform: [{ translateX: -p.value * w * 0.45 }, { translateY: p.value * 150 }, { rotate: "-34deg" }],
  }));
  return (
    <Animated.View style={[{ position: "absolute", left: w * 0.82, top: 70 }, a]} pointerEvents="none">
      <LinearGradient colors={["#FFFFFF", "rgba(255,255,255,0)"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ width: 90, height: 1.6, borderRadius: 1 }} />
    </Animated.View>
  );
}

export function NightSky({ mode = "night", height, skyline = false }: { mode?: Mode; height?: number; skyline?: boolean }) {
  const win = useWindowDimensions();
  const w = win.width;
  const h = height ?? win.height;
  const stops = mode === "welcome" ? WELCOME_SKY : mode === "night" ? NIGHT : SKY[mode];
  const density = mode === "welcome" ? 0.7 : mode === "night" ? 1 : STARS[mode];
  const stars = useMemo(() => makeStars(w, h), [w, h]);
  const moon = mode === "isha" || mode === "fajr" || mode === "maghrib" || mode === "night" || mode === "welcome";
  const warm = mode === "maghrib" || mode === "asr" || mode === "fajr" || mode === "welcome";
  const reduce = useReducedMotion();

  return (
    <View style={[StyleSheet.absoluteFill, { height, bottom: height ? undefined : 0 }]} pointerEvents="none">
      <LinearGradient
        colors={stops.map((s) => s.color) as unknown as [string, string, ...string[]]}
        locations={stops.map((s) => s.offset) as unknown as [number, number, ...number[]]}
        style={StyleSheet.absoluteFill}
      />
      <Orb color={warm ? "#F4A77E" : "#7C6CFF"} size={w * 1.1} x={w * 0.15} y={h * 0.18} dx={40} dy={24} period={14000} />
      <Orb color="#2BBF84" size={w * 0.9} x={w * 0.95} y={h * 0.42} dx={-36} dy={-30} period={18000} />
      {density > 0.05 && <Stars stars={stars.slice(0, Math.ceil(stars.length * density))} max={0.6 + density * 0.4} />}
      {moon && <Crescent x={w - 64} y={96} r={14} />}
      {!reduce && (mode === "isha" || mode === "night") && <ShootingStar w={w} />}
      {skyline && (
        <View style={{ position: "absolute", left: 0, right: 0, top: h * 0.74 - (w * 130) / 400 }} pointerEvents="none">
          <Skyline width={w} opacity={0.8} />
        </View>
      )}
      {/* Fade into the base so content below reads cleanly. */}
      <LinearGradient colors={["rgba(7,11,28,0)", "#070B1C"]} locations={[0.55, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}
