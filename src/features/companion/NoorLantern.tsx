import { View } from "react-native";
import { Circle, Defs, Ellipse, G, Line, Path, Rect } from "react-native-svg";
import type { NoorState } from "./noor";
import { theme } from "../../lib/theme";
import { useSvgId } from "../../lib/ui";
import { C, crescent, Glow, goldStops, Layer, Lin, Move } from "../tools/art/kit";

const RAYS = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6);

/**
 * The lantern: gold frame, emerald glass, and a flame that sways inside an ArtClock.
 * Brightness and halo scale with Noor's glow (0..1).
 * `rays` adds the celebratory burst used on "You're set" and after a prayer.
 */
export function NoorLantern({
  state,
  size = 180,
  rays = false,
}: {
  state: Pick<NoorState, "glow">;
  size?: number;
  rays?: boolean;
}) {
  const id = useSvgId("noor"); // unique: several lanterns can be mounted at once
  const glow = Math.max(0.12, state.glow);
  const light = 0.35 + glow * 0.65;
  const flame = 0.62 + glow * 0.5;
  return (
    <View style={{ width: size, height: size }} accessibilityRole="image" accessibilityLabel="Noor lantern">
      <Layer>
        <Defs>
          <Glow id={`${id}-halo`} color={theme.colors.gold} opacity={light} />
        </Defs>
        {rays && (
          <G opacity={0.55}>
            {RAYS.map((a, i) => (
              <Line
                key={i}
                x1={50 + Math.cos(a) * 34}
                y1={50 + Math.sin(a) * 34}
                x2={50 + Math.cos(a) * (i % 2 ? 42 : 48)}
                y2={50 + Math.sin(a) * (i % 2 ? 42 : 48)}
                stroke={theme.colors.gold}
                strokeWidth={i % 2 ? 0.8 : 1.4}
                strokeLinecap="round"
              />
            ))}
          </G>
        )}
        <Circle cx="50" cy="50" r="49" fill={`url(#${id}-halo)`} />
      </Layer>
      <Layer>
        <Defs>
          <Lin id={`${id}-gold`} to={[1, 0.4]} stops={goldStops} />
          <Lin id={`${id}-glass`} stops={["#1C6B50", "#0A3527"]} />
          <Glow id={`${id}-inner`} color="#FFD98A" opacity={light} />
        </Defs>
        {/* Six-sided glass body */}
        <Path d="M36 38H64L70 74H30Z" fill={`url(#${id}-glass)`} />
        <Ellipse cx="50" cy="59" rx="19" ry="17" fill={`url(#${id}-inner)`} />
      </Layer>
      <Move turn={3} period={2.6} at={[50, 70]}>
        <Layer>
          <G transform={`translate(50 70) scale(${flame})`} opacity={light}>
            <Path d="M0 0C-9 0 -10 -9 -5 -15C-3 -18 -1 -21 0 -26C1 -21 3 -18 5 -15C10 -9 9 0 0 0Z" fill={theme.colors.gold} />
            <Path d="M0 0C-5 0 -5.5 -5 -3 -9C-1.500 -11 -0.500 -13 0 -16C0.500 -13 1.500 -11 3 -9C5.500 -5 5 0 0 0Z" fill="#FFF6DC" />
          </G>
        </Layer>
      </Move>
      <Layer>
        {/* Frame: arched panes, dome, finial and foot */}
        <G stroke={`url(#${id}-gold)`} strokeWidth="1.6" fill="none" strokeLinejoin="round">
          <Path d="M36 38H64L70 74H30Z" />
          <Path d="M44 38L41 74M56 38L59 74" strokeWidth="1.1" />
          <Path d="M42.700 53C43.500 46 49 45 50 41C51 45 56.500 46 57.300 53" strokeWidth="1.1" />
        </G>
        <Path d="M38 41L40 41L35 71L33 71Z" fill="#FFFFFF" opacity="0.22" />
        <G fill={`url(#${id}-gold)`}>
          <Path d="M34 38C35 29 46 27 50 18C54 27 65 29 66 38Z" />
          <Rect x="32" y="36" width="36" height="3.6" rx="1.8" />
          <Rect x="27" y="73" width="46" height="4" rx="2" />
          <Path d="M31 77H69L64 84H36Z" />
          <Path d={crescent(49.5, 12.5, 4)} />
        </G>
        <Path d="M50 21C48 28 42 31 40 36" stroke={C.goldLight} strokeWidth="1" fill="none" opacity="0.8" />
      </Layer>
    </View>
  );
}
