/** Bottom bar pictures: gold when selected, the prayer's colour when not. */
import Svg, { Circle, Defs, G, Path, Rect } from "react-native-svg";
import { useTone } from "@/lib/tone";
import { useSvgId } from "@/lib/ui";
import { goldStops, Lin, Mosque } from "@/features/tools/art/kit";

export type TabName = "today" | "circle" | "tools" | "you";

export function TabGlyph({ name, active }: { name: TabName; active: boolean }) {
  const id = useSvgId("tab");
  const { accent } = useTone();
  const main = `url(#${id})`;
  const soft = active ? accent : main;
  return (
    <Svg width={28} height={28} viewBox="0 0 100 100" opacity={active ? 1 : 0.72}>
      <Defs>
        <Lin id={id} stops={active ? goldStops : ["#FFFFFF", accent]} />
      </Defs>
      {name === "today" && (
        <>
          <Mosque x={50} y={92} scale={1.14} fill={main} />
          <Circle cx="50" cy="17" r="9" fill={soft} />
        </>
      )}
      {name === "circle" && (
        <>
          <G fill={soft}>
            <Circle cx="21" cy="38" r="11" />
            <Circle cx="79" cy="38" r="11" />
            <Path d="M2 80C2 52 26 50 32 60L27 80ZM98 80C98 52 74 50 68 60L73 80Z" />
          </G>
          <Circle cx="50" cy="29" r="15" fill={main} />
          <Path d="M24 88C24 44 76 44 76 88Z" fill={main} />
        </>
      )}
      {name === "tools" && (
        <>
          <Rect x="10" y="10" width="36" height="36" rx="11" fill={main} />
          <Rect x="54" y="10" width="36" height="36" rx="11" fill={soft} />
          <Rect x="10" y="54" width="36" height="36" rx="11" fill={soft} />
          <Rect x="54" y="54" width="36" height="36" rx="11" fill={main} />
        </>
      )}
      {name === "you" && (
        <>
          <Circle cx="50" cy="30" r="19" fill={main} />
          <Path d="M14 92C14 44 86 44 86 92Z" fill={main} />
        </>
      )}
    </Svg>
  );
}
