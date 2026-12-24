/**
 * Building blocks for the Tools artwork. Every icon is a stack of layers on a
 * 100 x 100 canvas; `Move` makes a layer swing, bob, glow or turn from one
 * shared clock, so nineteen icons cost one animation.
 */
import { createContext, ReactNode, useContext } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { useTone } from "@/lib/tone";
import Animated, { SharedValue, useAnimatedStyle } from "react-native-reanimated";

/** Seconds since the grid came to life. Stays 0 when motion is off. */
export const Clock = createContext<SharedValue<number> | null>(null);

export const C = {
  gold: "#E9B84C",
  goldLight: "#FFE7A3",
  goldDark: "#A87420",
  mint: "#4FD3A0",
  mintLight: "#A5F3D2",
  mintDark: "#0F7A53",
  ink: "#04140F",
  ivory: "#F5EFE0",
};

export function Layer({ children }: { children: ReactNode }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 100 100">
      {children}
    </Svg>
  );
}

type MoveProps = {
  children: ReactNode;
  /** Degrees to swing either side, or "spin" for a full turn each period. */
  turn?: number | "spin";
  /** Canvas units to rise and fall. */
  bob?: number;
  /** Canvas units to drift sideways. */
  drift?: number;
  /** How far opacity dips (0 to 1). */
  dim?: number;
  /** Seconds for one full cycle. */
  period?: number;
  /** Offset in the cycle (0 to 1), so neighbours don't move together. */
  phase?: number;
  /** Pivot on the 100 x 100 canvas. */
  at?: [number, number];
};

export function Move({ children, turn = 0, bob = 0, drift = 0, dim = 0, period = 4, phase = 0, at = [50, 50] }: MoveProps) {
  const clock = useContext(Clock);
  const style = useAnimatedStyle(() => {
    const t = clock ? clock.value : 0;
    // Subtracting the starting value keeps the resting pose exactly as drawn.
    const wave = Math.sin((t / period + phase) * 2 * Math.PI) - Math.sin(phase * 2 * Math.PI);
    const deg = turn === "spin" ? (t / period) * 360 : wave * turn;
    return {
      opacity: 1 - (dim * (1 - Math.cos((t / period) * 2 * Math.PI))) / 2,
      transform: [{ translateX: `${wave * drift}%` }, { translateY: `${wave * bob}%` }, { rotate: `${deg}deg` }],
    };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: `${at[0]}% ${at[1]}%`, pointerEvents: "none" }, style]}>{children}</Animated.View>
  );
}

/** Straight gradient. Direction defaults to top to bottom. */
export function Lin({ id, stops, to = [0, 1] }: { id: string; stops: (string | [string, number])[]; to?: [number, number] }) {
  return (
    <LinearGradient id={id} x1="0" y1="0" x2={to[0]} y2={to[1]}>
      {stops.map((s, i) => {
        const [color, opacity] = Array.isArray(s) ? s : [s, 1];
        return <Stop key={i} offset={i / (stops.length - 1)} stopColor={color} stopOpacity={opacity} />;
      })}
    </LinearGradient>
  );
}

export function Glow({ id, color, opacity = 0.8 }: { id: string; color: string; opacity?: number }) {
  return (
    <RadialGradient id={id} cx="0.5" cy="0.5" r="0.5">
      <Stop offset={0} stopColor={color} stopOpacity={opacity} />
      <Stop offset={1} stopColor={color} stopOpacity={0} />
    </RadialGradient>
  );
}

export const goldStops = [C.goldLight, C.gold, C.goldDark];

/** Frosted glass in the prayer's colours, with light pooling bottom right. */
export function Glass({ id }: { id: string }) {
  const { card, accent } = useTone();
  return (
    <Layer>
      <Defs>
        <Lin id={`${id}-base`} to={[1, 1]} stops={card} />
        <Glow id={`${id}-pool`} color={accent} opacity={0.3} />
      </Defs>
      <Rect width="100" height="100" fill={`url(#${id}-base)`} />
      <Circle cx="88" cy="100" r="52" fill={`url(#${id}-pool)`} />
      <Path d="M0 88C22 74 40 96 62 80S92 62 100 66V100H0Z" fill={accent} opacity="0.06" />
      <Path d="M20 100C44 84 62 100 100 78V100Z" fill={accent} opacity="0.09" />
    </Layer>
  );
}

/** The gloss and rim that sit over every icon. */
export function Gloss({ id }: { id: string }) {
  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}>
      <Layer>
        <Defs>
          <Lin id={`${id}-gloss`} to={[0.7, 1]} stops={[["#FFFFFF", 0.26], ["#FFFFFF", 0.04], ["#FFFFFF", 0]]} />
        </Defs>
        <Path d="M0 0H78C52 10 18 28 0 62Z" fill={`url(#${id}-gloss)`} />
      </Layer>
    </View>
  );
}

/** Mosque with one large dome, two small ones and two minarets, standing on y = 0, 80 wide. */
export function Mosque({ x, y, scale = 1, fill, window: lit }: { x: number; y: number; scale?: number; fill: string; window?: string }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${scale})`}>
      <Path fill={fill} d="M-32 0V-15H-24C-24 -21 -19 -22 -18 -26C-17 -22 -12 -21 -12 -15H-13V-18H13V-15H12C12 -21 17 -22 18 -26C19 -22 24 -21 24 -15H32V0Z" />
      <Path fill={fill} d="M-14 -18C-19 -29 -5 -34 0 -42C5 -34 19 -29 14 -18Z" />
      <Path fill={fill} d="M-39 0V-33H-40.5V-35.5H-39V-41L-36 -48L-33 -41V-35.5H-31.5V-33H-33V0ZM39 0V-33H40.5V-35.5H39V-41L36 -48L33 -41V-35.5H31.5V-33H33V0Z" />
      <Path stroke={fill} strokeWidth="1" d="M0 -42V-47M-18 -26V-29M18 -26V-29" />
      {lit && (
        <Path
          fill={lit}
          d="M-4 0V-8C-4 -11 0 -12 0 -13C0 -12 4 -11 4 -8V0ZM-20 -3V-8A2 2 0 0 1 -16 -8V-3ZM-12 -3V-8A2 2 0 0 1 -8 -8V-3ZM8 -3V-8A2 2 0 0 1 12 -8V-3ZM16 -3V-8A2 2 0 0 1 20 -8V-3ZM-28 -3V-8A2 2 0 0 1 -24 -8V-3ZM24 -3V-8A2 2 0 0 1 28 -8V-3Z"
        />
      )}
    </G>
  );
}

/** Crescent opening to the right, centred on x, y. */
export function crescent(x: number, y: number, r: number): string {
  const tip = r * 0.62;
  return `M${x + tip} ${y - r * 0.78}A${r} ${r} 0 1 0 ${x + r * 0.98} ${y + r * 0.2}A${r * 0.8} ${r * 0.8} 0 1 1 ${x + tip} ${y - r * 0.78}Z`;
}

/** Five-point star. */
export function star(x: number, y: number, r: number): string {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const d = i % 2 ? r * 0.42 : r;
    return `${(x + Math.cos(a) * d).toFixed(2)} ${(y + Math.sin(a) * d).toFixed(2)}`;
  });
  return `M${pts.join("L")}Z`;
}
