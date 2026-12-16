/**
 * Stylised horizon silhouettes: Makkah on the left (the clock tower and the
 * Haram's minarets) and Madinah on the right (the Prophet's Mosque with its
 * green dome). Drawn in SVG so they scale crisply and cost nothing to ship.
 */
import { G, Path, Rect, Circle } from "react-native-svg";
import Svg from "react-native-svg";

const INK = "#04071A";

/** A minaret: shaft, two balconies, a pointed cap and a crescent finial. */
function Minaret({ x, base, h, w = 5 }: { x: number; base: number; h: number; w?: number }) {
  const top = base - h;
  return (
    <G>
      <Rect x={x - w / 2} y={top + 10} width={w} height={h - 10} fill={INK} />
      <Rect x={x - w / 2 - 1.6} y={top + h * 0.38} width={w + 3.2} height={2.2} fill={INK} />
      <Rect x={x - w / 2 - 1.2} y={top + h * 0.18} width={w + 2.4} height={2} fill={INK} />
      <Path d={`M ${x - w / 2} ${top + 10} L ${x} ${top - 2} L ${x + w / 2} ${top + 10} Z`} fill={INK} />
      <Rect x={x - 0.4} y={top - 7} width={0.8} height={5} fill={INK} />
    </G>
  );
}

export function Skyline({ width, opacity = 0.9 }: { width: number; opacity?: number }) {
  const H = 130;
  const base = 128;
  return (
    <Svg width={width} height={(width * H) / 400} viewBox={`0 0 400 ${H}`} preserveAspectRatio="xMidYMax meet" opacity={opacity}>
      {/* Makkah: the clock tower */}
      <Rect x={44} y={46} width={30} height={base - 46} fill={INK} />
      <Rect x={50} y={22} width={18} height={26} fill={INK} />
      <Circle cx={59} cy={34} r={6.5} fill="#F4CD7E" opacity={0.35} />
      <Circle cx={59} cy={34} r={4.2} fill={INK} opacity={0.35} />
      <Path d="M 52 22 L 59 4 L 66 22 Z" fill={INK} />
      <Rect x={58.6} y={-2} width={0.8} height={8} fill={INK} />
      <Rect x={30} y={78} width={60} height={base - 78} fill={INK} />
      <Rect x={18} y={92} width={86} height={base - 92} fill={INK} />
      {/* The Haram's colonnade and minarets */}
      <Rect x={96} y={104} width={96} height={base - 104} fill={INK} />
      <Path d="M 110 104 Q 120 92 130 104 Z M 136 104 Q 146 92 156 104 Z M 162 104 Q 172 92 182 104 Z" fill={INK} />
      <Minaret x={104} base={base} h={66} />
      <Minaret x={118} base={base} h={58} w={4.4} />
      <Minaret x={176} base={base} h={58} w={4.4} />
      <Minaret x={190} base={base} h={66} />

      {/* Madinah: the Prophet's Mosque with the green dome */}
      <Rect x={232} y={100} width={150} height={base - 100} fill={INK} />
      <Path d="M 290 100 Q 290 74 306 70 Q 322 74 322 100 Z" fill="#0F5A3B" />
      <Rect x={305.4} y={60} width={1.2} height={11} fill="#0F5A3B" />
      <Path d="M 250 100 Q 258 88 266 100 Z M 338 100 Q 346 88 354 100 Z M 362 100 Q 369 90 376 100 Z" fill={INK} />
      <Minaret x={240} base={base} h={70} />
      <Minaret x={276} base={base} h={62} w={4.4} />
      <Minaret x={336} base={base} h={62} w={4.4} />
      <Minaret x={376} base={base} h={70} />
      {/* Ground line */}
      <Rect x={0} y={base - 2} width={400} height={4} fill={INK} />
    </Svg>
  );
}
