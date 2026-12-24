/** The Tools icons, drawn after the emerald, gold and glass design. */
import { ReactElement } from "react";
import { Circle, Defs, Ellipse, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { fonts } from "@/lib/ui";
import { C, crescent, Glass, Glow, goldStops, Layer, Lin, Mosque, Move, star } from "./kit";

export type ArtProps = { /** Qibla bearing in degrees, when known. */ bearing?: number | null };
type Art = (p: ArtProps) => ReactElement;

const ring = (n: number, f: (i: number, angle: number) => ReactElement) => Array.from({ length: n }, (_, i) => f(i, (i / n) * 2 * Math.PI));

function Tasbih() {
  // Beads on a tilted loop, with a gap at the lower left where the strands meet.
  const beads = Array.from({ length: 14 }, (_, i) => {
    const a = 2.62 + ((i + 0.5) / 14) * 2 * Math.PI;
    const [ex, ey] = [Math.cos(a) * 28, Math.sin(a) * 19];
    return { x: 54 + ex * 0.9 + ey * 0.43, y: 39 - ex * 0.43 + ey * 0.9 };
  });
  return (
    <>
      <Glass id="tasbih" />
      <Layer>
        <Defs>
          <Lin id="tasbih-bead" to={[0.8, 1]} stops={[C.mintLight, "#2FAE7E", "#084C35"]} />
          <Lin id="tasbih-gold" stops={goldStops} />
        </Defs>
        <Path d={`M${beads.map((b) => `${b.x} ${b.y}`).join("L")}Z`} stroke={C.gold} strokeWidth="1.2" fill="none" />
        {beads.map((b, i) => (
          <G key={i}>
            <Circle cx={b.x} cy={b.y} r="5.5" fill="url(#tasbih-bead)" />
            <Circle cx={b.x - 1.8} cy={b.y - 1.9} r="1.3" fill="#EFFFF8" opacity="0.85" />
          </G>
        ))}
      </Layer>
      <Move turn={9} period={3.6} at={[29, 58]}>
        <Layer>
          <Path d="M29 56V68" stroke={C.gold} strokeWidth="1.4" />
          <Circle cx="29" cy="62" r="4.6" fill="url(#tasbih-bead)" />
          <Circle cx="29" cy="69.5" r="3.2" fill="url(#tasbih-gold)" />
          <Path d="M26.5 72H31.5L36 88C32 90.5 26 90.5 22 88Z" fill="url(#tasbih-gold)" />
          <Path d="M27.5 74L25.5 88M29 74V89M30.5 74L32.5 88" stroke={C.goldDark} strokeWidth="0.7" />
        </Layer>
      </Move>
    </>
  );
}

function Qibla({ bearing }: ArtProps) {
  return (
    <>
      <Glass id="qibla" />
      <Layer>
        <Defs>
          <Lin id="qibla-gold" to={[1, 1]} stops={goldStops} />
          <Lin id="qibla-needle" to={[1, 1]} stops={[C.mintLight, "#1FA673"]} />
        </Defs>
        <Circle cx="50" cy="50" r="37" fill="#03100C" opacity="0.7" stroke="url(#qibla-gold)" strokeWidth="1.8" />
        {ring(48, (i, a) => {
          const r = i % 4 ? 32.5 : 30.5;
          return <Line key={i} x1={50 + Math.cos(a) * 34.5} y1={50 + Math.sin(a) * 34.5} x2={50 + Math.cos(a) * r} y2={50 + Math.sin(a) * r} stroke="#CFE9DD" strokeWidth={i % 12 ? 0.6 : 1.4} opacity="0.75" />;
        })}
        <Path d="M40 63L50 59.5L60 63V76L50 80L40 76Z" fill="#17191B" />
        <Path d="M40 63L50 66.5V80L40 76Z" fill="#0A0B0C" />
        <Path d="M40 63L50 59.5L60 63L50 66.5Z" fill="#33373A" />
        <Path d="M40 66.5L50 70L60 66.5V69L50 72.5L40 69Z" fill="url(#qibla-gold)" />
      </Layer>
      <Move turn={5} period={4.4} at={[50, 44]}>
        <Layer>
          <G transform={`rotate(${bearing ?? 38} 50 44)`}>
            <Path d="M50 18L58 47L50 42.5Z" fill="#1A9466" />
            <Path d="M50 18L42 47L50 42.5Z" fill="url(#qibla-needle)" />
          </G>
          <Circle cx="50" cy="44" r="2.6" fill="url(#qibla-gold)" />
        </Layer>
      </Move>
    </>
  );
}

function Quran() {
  const page = "M50 48C42 42 28 41 17 45L20 66C31 62 42 63 50 68Z";
  return (
    <>
      <Glass id="quran" />
      <Move dim={0.55} period={5}>
        <Layer>
          <Defs>
            <Lin id="quran-beam" stops={[["#8CF5CB", 0], ["#A9F7D8", 0.45], ["#FFF3C4", 0.75]]} />
            <Glow id="quran-halo" color="#FFE9A8" opacity={0.6} />
          </Defs>
          <Path d="M36 0H64L56 52H44Z" fill="url(#quran-beam)" />
          <Ellipse cx="50" cy="48" rx="34" ry="16" fill="url(#quran-halo)" />
        </Layer>
      </Move>
      <Layer>
        <Defs>
          <Lin id="quran-page" to={[1, 0.3]} stops={["#D9CDB0", "#FFFBEF"]} />
          <Lin id="quran-wood" to={[1, 1]} stops={["#B97A3E", "#6B3C16"]} />
        </Defs>
        <Path d="M22 62L30 60L78 88H68ZM78 62L70 60L22 88H32Z" fill="url(#quran-wood)" />
        <Path d="M50 52L14 47L18 69C31 65 42 66 50 71C58 66 69 65 82 69L86 47Z" fill="#0B4A33" />
        <Path d={page} fill="url(#quran-page)" />
        <G transform="translate(100 0) scale(-1 1)">
          <Path d={page} fill="url(#quran-page)" />
        </G>
        <Path
          d="M24 48.5C32 46.5 40 47.5 46 50.5M24.6 52.5C32 50.5 40 51.5 46 54.5M25.2 56.5C32 54.5 40 55.5 46 58.5M25.8 60.5C32 58.5 40 59.5 46 62.5M76 48.5C68 46.5 60 47.5 54 50.5M75.4 52.5C68 50.5 60 51.5 54 54.5M74.8 56.5C68 54.5 60 55.5 54 58.5M74.2 60.5C68 58.5 60 59.5 54 62.5"
          stroke="#7C6B4A"
          strokeWidth="0.9"
          fill="none"
          opacity="0.8"
        />
      </Layer>
    </>
  );
}

function Hand() {
  return (
    <>
      <Path d="M31 44L30 60M25.5 41L26.5 60M20 43L23 60M15.5 48L20 62" stroke="url(#dua-skin)" strokeWidth="5.2" strokeLinecap="round" />
      <Path d="M36.5 56L31 66" stroke="#EDBE99" strokeWidth="5.4" strokeLinecap="round" />
      <Path d="M17.5 57C22 54 30 54 33.5 57L34 68C33 74 31 78 31 83H20C20 76 16 70 17.5 57Z" fill="url(#dua-skin)" />
      <Path d="M20.5 63C24 67 29 67 31.5 62" stroke="#C98F68" strokeWidth="0.9" fill="none" />
      <Path d="M17 80C22 77 29 77 34 80L36 100H12Z" fill="#DCE5E4" />
      <Path d="M17 80C22 77 29 77 34 80" stroke="#A9B8B6" strokeWidth="1.2" fill="none" />
    </>
  );
}

function Dua() {
  return (
    <>
      <Layer>
        <Defs>
          <Lin id="dua-sky" stops={["#0C3B2B", "#1E7A55", "#3A5F38"]} />
          <Glow id="dua-mist" color="#D7F7A8" opacity={0.65} />
          <Lin id="dua-skin" stops={["#F9D9BC", "#E3AC84"]} />
        </Defs>
        <Rect width="100" height="100" fill="url(#dua-sky)" />
        <Mosque x={50} y={52} scale={0.8} fill="#0D4632" />
        <Ellipse cx="50" cy="48" rx="46" ry="30" fill="url(#dua-mist)" />
      </Layer>
      <Move dim={0.5} period={3.2}>
        <Layer>
          <Defs>
            <Glow id="dua-lamp" color="#FFCE6B" opacity={0.95} />
          </Defs>
          <Circle cx="16" cy="28" r="17" fill="url(#dua-lamp)" />
          <Circle cx="84" cy="28" r="17" fill="url(#dua-lamp)" />
        </Layer>
      </Move>
      <Layer>
        <Path d="M16 0V19M84 0V19" stroke={C.gold} strokeWidth="0.9" />
        <Path d="M12 22L16 18L20 22V34H12ZM80 22L84 18L88 22V34H80Z" fill="#FFE3A0" stroke="#7A4E12" strokeWidth="1.4" />
      </Layer>
      <Move bob={1.2} period={5}>
        <Layer>
          <G transform="translate(3 2)">
            <Hand />
          </G>
          <G transform="translate(97 2) scale(-1 1)">
            <Hand />
          </G>
        </Layer>
      </Move>
    </>
  );
}

function Hadith() {
  return (
    <>
      <Glass id="hadith" />
      <Layer>
        <Defs>
          <Lin id="hadith-gold" to={[0.6, 1]} stops={goldStops} />
        </Defs>
        <Path d="M27 27H67A6 6 0 0 1 73 33V69H27A6 6 0 0 1 21 63V33A6 6 0 0 1 27 27Z" fill="url(#hadith-gold)" />
        <Path d="M25 41H69V65H28A3 3 0 0 1 25 62Z" fill="#073325" />
        <Path d="M33 21V33M61 21V33" stroke={C.goldLight} strokeWidth="5" strokeLinecap="round" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Rect key={i} x={30 + (i % 4) * 9.6} y={i < 4 ? 45 : 54.5} width="6.2" height="6.2" rx="1.2" fill={C.ivory} />
        ))}
        <Circle cx="68" cy="66" r="16" fill="#073325" stroke="url(#hadith-gold)" strokeWidth="3.2" />
      </Layer>
      <Move turn="spin" period={24} at={[68, 66]}>
        <Layer>
          <Path d="M68 66V55" stroke={C.ivory} strokeWidth="2" strokeLinecap="round" />
        </Layer>
      </Move>
      <Layer>
        <Path d="M68 66H75" stroke={C.ivory} strokeWidth="2.4" strokeLinecap="round" />
        <Circle cx="68" cy="66" r="1.7" fill={C.goldLight} />
      </Layer>
    </>
  );
}

function SalatTimes() {
  return (
    <>
      <Layer>
        <Defs>
          <Lin id="salat-sky" stops={["#5E62B5", "#B79AC4", "#F6C98E", "#6E5A4A"]} />
          <Glow id="salat-sun" color="#FFE5A6" opacity={0.95} />
          <Lin id="salat-wall" stops={["#1B7A5A", "#0A3B2C"]} />
        </Defs>
        <Rect width="100" height="100" fill="url(#salat-sky)" />
      </Layer>
      <Move dim={0.45} period={7}>
        <Layer>
          <Circle cx="24" cy="58" r="30" fill="url(#salat-sun)" />
        </Layer>
      </Move>
      <Layer>
        <Mosque x={50} y={80} scale={1.15} fill="url(#salat-wall)" />
        <Rect y="80" width="100" height="20" fill="#0A2A21" />
      </Layer>
      <Move dim={0.4} period={3.4}>
        <Layer>
          <Path d="M46 80V71C46 67.5 50 66.5 50 65C50 66.5 54 67.5 54 71V80Z" fill="#FFD67A" />
          <Path d="M28 76V71A2 2 0 0 1 32 71V76ZM37 76V71A2 2 0 0 1 41 71V76ZM59 76V71A2 2 0 0 1 63 71V76ZM68 76V71A2 2 0 0 1 72 71V76Z" fill="#FFC75A" />
        </Layer>
      </Move>
    </>
  );
}

function Evening() {
  return (
    <>
      <Layer>
        <Defs>
          <Lin id="eve-sky" stops={["#0A1230", "#16264F", "#3B5488"]} />
          <Lin id="eve-moon" to={[1, 1]} stops={["#FFF1C4", "#EFC667", "#B07F2C"]} />
        </Defs>
        <Rect width="100" height="100" fill="url(#eve-sky)" />
        {[[12, 18], [30, 10], [86, 14], [78, 60], [14, 52], [90, 40], [46, 14]].map(([x, y], i) => (
          <Circle key={i} cx={x} cy={y} r={i % 2 ? 0.7 : 1} fill="#DDE6FF" opacity="0.8" />
        ))}
        <Path d={crescent(47, 46, 25)} fill="url(#eve-moon)" />
      </Layer>
      <Move dim={0.75} period={2.6}>
        <Layer>
          <Path d={star(62, 32, 5)} fill={C.goldLight} />
        </Layer>
      </Move>
      <Move dim={0.75} period={3.7}>
        <Layer>
          <Path d={star(71, 46, 3.8)} fill={C.goldLight} />
        </Layer>
      </Move>
      <Move drift={2.5} period={11}>
        <Layer>
          <Path d="M-8 100V82C-2 74 8 74 12 80C16 70 30 70 33 81C38 77 46 80 48 88C54 80 64 82 67 88C70 76 84 74 88 82C94 76 104 78 110 84V100Z" fill="#8FA5CE" opacity="0.55" />
          <Path d="M-8 100V91C2 84 12 86 17 91C24 84 36 86 40 94C50 88 62 90 68 95C76 86 92 86 110 93V100Z" fill="#C6D3EC" opacity="0.6" />
        </Layer>
      </Move>
    </>
  );
}

function AsmaulHusna() {
  // Eight petals: a pointed top, bottom and sides joined by round shoulders.
  const petal = "M50 14C54 21 58 23 64 24C72 25 75 28 76 36C77 42 79 46 86 50C79 54 77 58 76 64C75 72 72 75 64 76C58 77 54 79 50 86C46 79 42 77 36 76C28 75 25 72 24 64C23 58 21 54 14 50C21 46 23 42 24 36C25 28 28 25 36 24C42 23 46 21 50 14Z";
  return (
    <>
      <Glass id="asma" />
      <Move dim={0.6} period={4.6}>
        <Layer>
          <Defs>
            <Glow id="asma-glow" color="#F4CD7E" opacity={0.42} />
          </Defs>
          <Circle cx="50" cy="50" r="42" fill="url(#asma-glow)" />
        </Layer>
      </Move>
      <Layer>
        <Defs>
          <Lin id="asma-gold" to={[0.5, 1]} stops={goldStops} />
        </Defs>
        <Path d={petal} fill="#052A1E" fillOpacity="0.7" stroke="url(#asma-gold)" strokeWidth="2.2" />
        <G transform="translate(6.5 6.5) scale(0.87)">
          <Path d={petal} fill="none" stroke={C.gold} strokeWidth="0.8" opacity="0.7" />
        </G>
        <SvgText x="50" y="61" textAnchor="middle" fontFamily={fonts.display} fontWeight="700" fontSize="32" fill="url(#asma-gold)">
          99
        </SvgText>
      </Layer>
    </>
  );
}

function Library() {
  return (
    <>
      <Glass id="lib" />
      <Layer>
        <Defs>
          <Lin id="lib-cover" to={[1, 1]} stops={["#1F9C6D", "#0A5239"]} />
          <Lin id="lib-gold" to={[1, 1]} stops={goldStops} />
        </Defs>
        <Path d="M16 58L56 80L88 48V58L56 91L18 70Z" fill="#063626" />
        <Path d="M18 57L56 77.5L86 47V55L56 87L19 66.5Z" fill="#EFE3C6" />
        <Path d="M18.5 60L56 80.5L86 50M18.8 63.3L56 83.8L86 53" stroke="#B9A67C" strokeWidth="0.8" fill="none" />
        <Path d="M14 54L48 20L90 42L56 77Z" fill="url(#lib-cover)" />
        <Path d="M20.5 53.5L48.5 25.5L83.5 43.5L55.5 71.5Z" fill="none" stroke="url(#lib-gold)" strokeWidth="1.5" />
        <G transform="matrix(0.62 0.33 -0.5 0.5 52 48.5)" stroke="url(#lib-gold)" strokeWidth="1.8" fill="none">
          <Circle r="6" />
          <Rect x="-11" y="-11" width="22" height="22" />
          <Rect x="-11" y="-11" width="22" height="22" transform="rotate(45)" />
        </G>
      </Layer>
      <Move turn={6} period={3.8} at={[29, 66]}>
        <Layer>
          <Path d="M26 64L32 67V84L29 80L26 81Z" fill="url(#lib-gold)" />
        </Layer>
      </Move>
    </>
  );
}

function Hajj() {
  const crowd = Array.from({ length: 84 }, (_, i) => {
    const row = Math.floor(i / 14);
    return { x: (i % 14) * 7.6 + (row % 2) * 3.8 - 1, y: 77 + row * 4.4, tone: (i * 7) % 5 };
  });
  return (
    <>
      <Layer>
        <Defs>
          <Lin id="hajj-sky" stops={["#3E7FC4", "#A9D0EC", "#F3EBDC"]} />
          <Lin id="hajj-gold" to={[1, 0]} stops={goldStops} />
        </Defs>
        <Rect width="100" height="100" fill="url(#hajj-sky)" />
      </Layer>
      <Move drift={5} period={16}>
        <Layer>
          <Path d="M4 22C8 14 18 16 20 21C26 17 34 21 33 27H3C0 26 1 22 4 22ZM66 14C70 8 78 10 80 14C85 12 92 15 91 20H65C62 19 63 14 66 14Z" fill="#FFFFFF" opacity="0.85" />
        </Layer>
      </Move>
      <Layer>
        <Path d="M12 60V27L15 20L18 27V60ZM82 60V27L85 20L88 27V60Z" fill="#F2ECDD" />
        <Path d="M10.5 36H19.5V38.5H10.5ZM80.5 36H89.5V38.5H80.5Z" fill="#D2C5A6" />
        <Rect y="52" width="100" height="26" fill="#E9DFC9" />
        {ring(9, (i) => (
          <Path key={i} d={`M${i * 11.6 + 1.5} 76V64A4 4 0 0 1 ${i * 11.6 + 9.5} 64V76Z`} fill="#A58F68" opacity="0.7" />
        ))}
        <Path d="M30 40L52 35L72 41V76H30Z" fill="#17191C" />
        <Path d="M30 40L52 44V78L30 76Z" fill="#0B0C0E" />
        <Path d="M30 40L52 35L72 41L52 44Z" fill="#2C2F33" />
        <Path d="M30 48L52 52L72 48.5V53L52 57L30 52.5Z" fill="url(#hajj-gold)" />
        <Path d="M58 62L65 60.8V76L58 77Z" fill="url(#hajj-gold)" />
        <Rect y="75" width="100" height="25" fill="#C9C2B4" />
        {crowd.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r="2.5" fill={["#FFFFFF", "#F4F1EA", "#DDE3E6", "#FFFFFF", "#8E8578"][p.tone]} />
        ))}
      </Layer>
    </>
  );
}

function Fasting() {
  const date = (x: number, y: number, r: number, i: number) => (
    <G key={i} transform={`translate(${x} ${y}) rotate(${r})`}>
      <Ellipse rx="6.5" ry="3.9" fill="url(#fast-date)" />
      <Path d="M-4 -1.2C-1 -2.6 2 -2.4 4 -1" stroke="#E9A06B" strokeWidth="0.9" fill="none" opacity="0.8" />
    </G>
  );
  return (
    <>
      <Glass id="fast" />
      <Layer>
        <Defs>
          <Lin id="fast-date" stops={["#A6502A", "#4A1A0C"]} />
          <Lin id="fast-table" stops={["#8A5A2E", "#4B2C12"]} />
          <Lin id="fast-glass" to={[1, 0]} stops={[["#FFFFFF", 0.5], ["#CFEFE6", 0.15], ["#FFFFFF", 0.45]]} />
        </Defs>
        <Mosque x={48} y={76} scale={0.72} fill="#0C4431" />
        <Path d="M22 78V44C22 30 42 28 49 14C56 28 76 30 76 44V78" fill="none" stroke={C.gold} strokeWidth="1.4" />
        <Rect y="78" width="100" height="22" fill="url(#fast-table)" />
        <Path d="M10 74H58C57 82 46 85 34 85S11 82 10 74Z" fill="#D9C892" />
        <Ellipse cx="34" cy="74" rx="24" ry="4" fill="#A08D55" />
        {date(21, 71, -12, 0)}
        {date(34, 72, 6, 1)}
        {date(47, 71, 14, 2)}
        {date(27, 65, 10, 3)}
        {date(40, 65, -10, 4)}
        {date(34, 59, 4, 5)}
        <Path d="M63 44H87L84 86H66Z" fill="url(#fast-glass)" stroke="#E6FFF6" strokeWidth="0.9" />
      </Layer>
      <Move bob={0.8} period={3}>
        <Layer>
          <Path d="M64.3 57C69 55.5 73 58.5 78 57C81 56 84 56.5 86 57L84 84H66.3Z" fill="#BDEBDD" opacity="0.5" />
          <Path d="M64.3 57C69 55.5 73 58.5 78 57C81 56 84 56.5 86 57" stroke="#FFFFFF" strokeWidth="1.2" fill="none" />
        </Layer>
      </Move>
    </>
  );
}

function Translation() {
  return (
    <>
      <Glass id="tr" />
      <Move bob={1.6} period={4}>
        <Layer>
          <Defs>
            <Lin id="tr-green" to={[1, 1]} stops={["#2BA578", "#0B4F38"]} />
          </Defs>
          <Path d="M49 18H83A7 7 0 0 1 90 25V49A7 7 0 0 1 83 56H64L54 65V56H49A7 7 0 0 1 42 49V25A7 7 0 0 1 49 18Z" fill="url(#tr-green)" stroke="#8FF0C8" strokeWidth="0.9" />
          <SvgText x="66" y="45" textAnchor="middle" fontSize="23" fontWeight="600" fill="#F4FFFA">
            ض
          </SvgText>
        </Layer>
      </Move>
      <Move bob={-1.6} period={4}>
        <Layer>
          <Defs>
            <Lin id="tr-silver" to={[1, 1]} stops={["#F1F6F5", "#98ACA9"]} />
          </Defs>
          <Path d="M17 42H41A6 6 0 0 1 47 48V70A6 6 0 0 1 41 76H33L28 83L24 76H17A6 6 0 0 1 11 70V48A6 6 0 0 1 17 42Z" fill="url(#tr-silver)" />
          <SvgText x="29" y="68" textAnchor="middle" fontSize="25" fontWeight="800" fill="#0A3D2B">
            A
          </SvgText>
        </Layer>
      </Move>
    </>
  );
}

function NightMode() {
  return (
    <>
      <Glass id="night" />
      <Layer>
        <Defs>
          <Lin id="night-gold" to={[1, 1]} stops={goldStops} />
        </Defs>
        <Path d="M0 0H92L8 100H0Z" fill="#0B1024" opacity="0.6" />
        <Path d="M86 8L14 93" stroke="#DDEFE8" strokeWidth="0.8" opacity="0.7" />
        <Path d={crescent(31, 35, 15)} fill="url(#night-gold)" />
        <Circle cx="67" cy="63" r="9.5" fill="url(#night-gold)" />
      </Layer>
      <Move turn="spin" period={30} at={[67, 63]}>
        <Layer>
          {ring(8, (i, a) => (
            <Line key={i} x1={67 + Math.cos(a) * 13.5} y1={63 + Math.sin(a) * 13.5} x2={67 + Math.cos(a) * 19} y2={63 + Math.sin(a) * 19} stroke={C.gold} strokeWidth="2.2" strokeLinecap="round" />
          ))}
        </Layer>
      </Move>
    </>
  );
}

function Settings() {
  const teeth = ring(8, (i) => <Rect key={i} x="43.5" y="17" width="13" height="16" rx="3" fill="url(#set-steel)" transform={`rotate(${i * 45} 50 50)`} />);
  return (
    <>
      <Glass id="set" />
      <Move turn="spin" period={40}>
        <Layer>
          <Defs>
            <Lin id="set-steel" to={[1, 1]} stops={["#EEF4F3", "#A9B9B7", "#6B7D7B"]} />
          </Defs>
          {teeth}
          <Circle cx="50" cy="50" r="19" fill="none" stroke="url(#set-steel)" strokeWidth="12" />
          <Path d="M36 50H64" stroke="#8FA3A0" strokeWidth="2.4" transform="rotate(-45 50 50)" />
        </Layer>
      </Move>
      <Layer>
        <Circle cx="50" cy="50" r="5" fill="#7FA39A" stroke="#D5E5E1" strokeWidth="1" />
      </Layer>
    </>
  );
}

function Mosques() {
  return (
    <>
      <Glass id="mosq" />
      <Layer>
        <Defs>
          <Lin id="mosq-mint" stops={["#8FEBC5", "#2E9B72"]} />
          <Lin id="mosq-pin" to={[1, 1]} stops={["#FFFFFF", "#9DB3AF"]} />
        </Defs>
        <Mosque x={50} y={84} scale={0.92} fill="url(#mosq-mint)" window="#0A4631" />
        <Path d="M14 85.5H86" stroke="#8FEBC5" strokeWidth="1.6" strokeLinecap="round" />
      </Layer>
      <Move bob={2.4} period={2.8}>
        <Layer>
          <Path d="M50 50C42 39 37.5 33 37.5 26A12.5 12.5 0 0 1 62.5 26C62.5 33 58 39 50 50Z" fill="url(#mosq-pin)" />
          <Circle cx="50" cy="26" r="5.2" fill="#0A4631" />
        </Layer>
      </Move>
    </>
  );
}

function Notes() {
  return (
    <>
      <Glass id="note" />
      <Layer>
        <Defs>
          <Lin id="note-paper" to={[1, 1]} stops={["#FFFBF0", "#D8CBAE"]} />
          <Lin id="note-pen" to={[1, 0]} stops={["#2DAA7B", "#07402C"]} />
          <Lin id="note-gold" to={[1, 0]} stops={goldStops} />
        </Defs>
        <Rect x="25" y="20" width="44" height="58" rx="6" fill="url(#note-paper)" />
        <Path d="M33 32H61M33 40H61M33 48H57M33 56H51M33 64H46" stroke="#2F6B54" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
      </Layer>
      <Move turn={4} drift={1.2} period={2.6} at={[52, 70]}>
        <Layer>
          <G transform="rotate(36 52 70)">
            <Rect x="47.5" y="18" width="9" height="38" rx="3" fill="url(#note-pen)" />
            <Rect x="47.5" y="26" width="9" height="2.4" fill="url(#note-gold)" />
            <Path d="M47.5 56H56.5L52 70Z" fill="url(#note-gold)" />
          </G>
        </Layer>
      </Move>
    </>
  );
}

function Premium() {
  return (
    <>
      <Glass id="plus" />
      <Move dim={0.7} period={3.4}>
        <Layer>
          <Defs>
            <Glow id="plus-glow" color="#FFD97A" opacity={0.5} />
          </Defs>
          <Circle cx="50" cy="42" r="36" fill="url(#plus-glow)" />
        </Layer>
      </Move>
      <Layer>
        <Defs>
          <Lin id="plus-gold" to={[0.4, 1]} stops={goldStops} />
          <Lin id="plus-dark" stops={["#A87420", "#6E4810"]} />
        </Defs>
        <Path d="M50 11C58 19 68 22 79 23V54C79 70 66 82 50 90C34 82 21 70 21 54V23C32 22 42 19 50 11Z" fill="#052A1E" fillOpacity="0.75" stroke="url(#plus-gold)" strokeWidth="2.2" />
        <Path d="M35 50L31 31L42 39L50 26L58 39L69 31L65 50Z" fill="url(#plus-gold)" />
        <Circle cx="31" cy="29.5" r="2.3" fill={C.goldLight} />
        <Circle cx="50" cy="24" r="2.6" fill={C.goldLight} />
        <Circle cx="69" cy="29.5" r="2.3" fill={C.goldLight} />
        <Path d="M10 62L24 59V74L10 77L15 69ZM90 62L76 59V74L90 77L85 69Z" fill="url(#plus-dark)" />
        <Path d="M18 57C38 61 62 61 82 57V72C62 76 38 76 18 72Z" fill="url(#plus-gold)" />
        <SvgText x="50" y="71.5" textAnchor="middle" fontSize="14" fontWeight="800" fill="#2A1A04">
          PLUS
        </SvgText>
      </Layer>
    </>
  );
}

function Share() {
  const node = (x: number, y: number, phase: number) => (
    <Move key={y} dim={0.4} period={2.4 + phase}>
      <Layer>
        <Defs>
          <Lin id={`share-${y}`} to={[1, 1]} stops={["#B4F7DA", "#35B484"]} />
        </Defs>
        <Circle cx={x} cy={y} r="9.5" fill={`url(#share-${y})`} />
      </Layer>
    </Move>
  );
  return (
    <>
      <Glass id="share" />
      <Layer>
        <Path d="M65 29L34 50L65 71" stroke="#5ECFA3" strokeWidth="4.4" fill="none" />
      </Layer>
      {node(66, 28, 0)}
      {node(33, 50, 0.5)}
      {node(66, 72, 1)}
    </>
  );
}

function Support() {
  return (
    <>
      <Glass id="sup" />
      <Move turn={3} period={4.2} at={[50, 26]}>
        <Layer>
          <Defs>
            <Lin id="sup-gold" to={[0.7, 1]} stops={goldStops} />
          </Defs>
          <Path d="M28 52V46A22 22 0 0 1 72 46V52" stroke="url(#sup-gold)" strokeWidth="4" fill="none" />
          <Rect x="22" y="45" width="12" height="21" rx="5" fill="url(#sup-gold)" />
          <Rect x="66" y="45" width="12" height="21" rx="5" fill="url(#sup-gold)" />
          <Path d="M72 65C72 74 65 78 56 78" stroke="url(#sup-gold)" strokeWidth="2.6" fill="none" />
          <Ellipse cx="53" cy="78" rx="5" ry="3.6" fill={C.goldLight} />
        </Layer>
      </Move>
    </>
  );
}

function Proof() {
  return (
    <>
      <Glass id="proof" />
      <Layer>
        <Defs>
          <Lin id="proof-gold" to={[1, 1]} stops={goldStops} />
          <Lin id="proof-rug" stops={["#23A074", "#0B553B"]} />
          <Lin id="proof-check" to={[1, 1]} stops={[C.mintLight, "#1FA673"]} />
        </Defs>
        <Path d="M36 22H64V76H36Z" fill="url(#proof-rug)" stroke="url(#proof-gold)" strokeWidth="1.8" />
        <Path d="M41 71V42C41 34 48 33 50 27C52 33 59 34 59 42V71Z" fill="#06291D" stroke={C.gold} strokeWidth="1.2" />
        <Path d="M50 41V48M46 52A4 4 0 0 0 54 52Z" stroke={C.goldLight} strokeWidth="1.2" fill={C.goldLight} />
        <Path d="M37 76V80M41 76V80M45 76V80M50 76V80M55 76V80M59 76V80M63 76V80M37 22V18M41 22V18M45 22V18M50 22V18M55 22V18M59 22V18M63 22V18" stroke={C.goldLight} strokeWidth="1.1" />
        <Path d="M17 31V22A6 6 0 0 1 23 16H29M71 16H77A6 6 0 0 1 83 22V31M83 67V76A6 6 0 0 1 77 82H71M29 82H23A6 6 0 0 1 17 76V67" stroke="url(#proof-gold)" strokeWidth="4" strokeLinecap="round" fill="none" />
      </Layer>
      <Move bob={18} period={5}>
        <Layer>
          <Path d="M22 49H78" stroke={C.mintLight} strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
        </Layer>
      </Move>
      <Layer>
        <Circle cx="70" cy="70" r="12" fill="url(#proof-check)" stroke="#06291D" strokeWidth="2.4" />
        <Path d="M64.500 70.500L68.500 74.500L75.500 66.500" stroke="#04140F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Layer>
    </>
  );
}

function PrayerCircle() {
  const person = (x: number, y: number, r: number, fill: string) => (
    <G key={fill} fill={fill}>
      <Circle cx={x} cy={y} r={r} />
      <Path d={`M${x - r * 1.9} ${y + r * 3.5}C${x - r * 1.9} ${y + r * 0.9} ${x + r * 1.9} ${y + r * 0.9} ${x + r * 1.9} ${y + r * 3.5}Z`} />
    </G>
  );
  return (
    <>
      <Glass id="circle" />
      <Move turn="spin" period={36}>
        <Layer>
          <Circle cx="50" cy="50" r="38" fill="none" stroke={C.gold} strokeWidth="1.8" strokeDasharray="1 7" strokeLinecap="round" />
        </Layer>
      </Move>
      <Layer>
        <Defs>
          <Lin id="circle-gold" stops={goldStops} />
          <Lin id="circle-mint" stops={["#8FEBC5", "#23855F"]} />
          <Lin id="circle-ivory" stops={["#FFFFFF", "#A9BDB6"]} />
        </Defs>
        {person(31, 43, 7, "url(#circle-mint)")}
        {person(69, 43, 7, "url(#circle-ivory)")}
        {person(50, 43, 9, "url(#circle-gold)")}
      </Layer>
    </>
  );
}

function Focus() {
  return (
    <>
      <Glass id="focus" />
      <Move dim={0.6} period={3.8}>
        <Layer>
          <Defs>
            <Glow id="focus-glow" color="#4FE3A6" opacity={0.5} />
          </Defs>
          <Circle cx="50" cy="48" r="38" fill="url(#focus-glow)" />
        </Layer>
      </Move>
      <Layer>
        <Defs>
          <Lin id="focus-gold" to={[0.6, 1]} stops={goldStops} />
          <Lin id="focus-shield" to={[0.6, 1]} stops={["#2FB886", "#0A4B35"]} />
        </Defs>
        <Path d="M50 14C59 22 69 25 80 26V50C80 68 67 80 50 88C33 80 20 68 20 50V26C31 25 41 22 50 14Z" fill="url(#focus-shield)" stroke="url(#focus-gold)" strokeWidth="3" />
        <Path d="M50 14V88C33 80 20 68 20 50V26C31 25 41 22 50 14Z" fill="#FFFFFF" opacity="0.08" />
      </Layer>
      <Move turn={5} period={5} at={[50, 50]}>
        <Layer>
          <Path d={crescent(47, 51, 17)} fill="url(#focus-gold)" />
          <Path d={star(60, 47, 6)} fill={C.goldLight} />
        </Layer>
      </Move>
    </>
  );
}

function Bell() {
  return (
    <>
      <Glass id="bell" />
      <Move turn={7} period={2.6} at={[50, 20]}>
        <Layer>
          <Defs>
            <Lin id="bell-gold" to={[0.7, 1]} stops={goldStops} />
          </Defs>
          <Circle cx="50" cy="76" r="7" fill="url(#bell-gold)" />
          <Path d="M50 18C52.500 18 54 20 54 22C66 25 71 35 71 46C71 59 74 63 79 69H21C26 63 29 59 29 46C29 35 34 25 46 22C46 20 47.500 18 50 18Z" fill="url(#bell-gold)" />
          <Path d="M39 34C36 38 35 43 35 49" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="3" strokeLinecap="round" fill="none" />
          <Path d="M27 63H73" stroke="#7A5213" strokeOpacity="0.5" strokeWidth="1.6" />
        </Layer>
      </Move>
      <Move dim={0.8} period={2.6}>
        <Layer>
          <Path d="M20 30C16 36 15 42 16 48M80 30C84 36 85 42 84 48" stroke={C.mintLight} strokeWidth="2.6" strokeLinecap="round" fill="none" />
        </Layer>
      </Move>
    </>
  );
}

function Hourglass() {
  return (
    <>
      <Glass id="hour" />
      <Layer>
        <Defs>
          <Lin id="hour-gold" to={[0.7, 1]} stops={goldStops} />
          <Lin id="hour-glass" to={[1, 1]} stops={[["#C9FFE8", 0.5], ["#4FD3A0", 0.16]]} />
        </Defs>
        <Path d="M32 24H68V32C68 42 56 45 55 50C56 55 68 58 68 68V76H32V68C32 58 44 55 45 50C44 45 32 42 32 32Z" fill="url(#hour-glass)" stroke={C.mintLight} strokeOpacity="0.7" strokeWidth="1.4" />
        <Path d="M38 36H62C59 42 53 45 50 48C47 45 41 42 38 36ZM36 74C37 66 45 64 50 61C55 64 63 66 64 74Z" fill="url(#hour-gold)" />
        <Path d="M27 18H73V25H27ZM27 75H73V82H27Z" fill="url(#hour-gold)" />
      </Layer>
      <Move dim={0.8} period={1.8}>
        <Layer>
          <Path d="M50 48V62" stroke={C.goldLight} strokeWidth="1.6" strokeLinecap="round" />
        </Layer>
      </Move>
    </>
  );
}

/** A small mosque under the sky of one prayer: its colors, and where the sun or moon sits. */
const HOUR = {
  fajr: { sky: ["#1B1F5C", "#6A5394", "#E79C93"], sun: [50, 74, 0], glow: "#FFC9A8" },
  dhuhr: { sky: ["#1F6FC0", "#5AA6DE", "#BDE3F2"], sun: [50, 25, 9], glow: "#FFF3BF" },
  asr: { sky: ["#3E76B4", "#9DB4BE", "#F2CF8D"], sun: [74, 36, 9], glow: "#FFE09A" },
  maghrib: { sky: ["#3C2C73", "#B5557A", "#F7A35E"], sun: [27, 64, 11], glow: "#FFB46A" },
  isha: { sky: ["#050A26", "#101C4B", "#22417A"], sun: [72, 27, 0], glow: "#9FB8F0" },
} as const;

const prayerHour = (name: keyof typeof HOUR): Art =>
  function PrayerHour() {
    const { sky, sun, glow } = HOUR[name];
    const [x, y, r] = sun;
    return (
      <>
        <Layer>
          <Defs>
            <Lin id={`${name}-sky`} stops={[...sky]} />
            <Glow id={`${name}-glow`} color={glow} opacity={0.9} />
          </Defs>
          <Rect width="100" height="100" fill={`url(#${name}-sky)`} />
        </Layer>
        <Move dim={0.45} period={5}>
          <Layer>
            <Circle cx={x} cy={y} r={name === "fajr" ? 42 : 26} fill={`url(#${name}-glow)`} />
            {(name === "fajr" || name === "isha") && <Path d={star(24, 24, 6)} fill="#FFF6D8" />}
          </Layer>
        </Move>
        <Layer>
          {r > 0 && <Circle cx={x} cy={y} r={r} fill="#FFF1B8" />}
          {name === "isha" && <Path d={crescent(72, 27, 12)} fill={C.goldLight} />}
          <Mosque x={50} y={88} scale={1.02} fill={name === "isha" ? "#041713" : "#0B4031"} window={name === "dhuhr" || name === "asr" ? undefined : "#FFD67A"} />
          <Rect y="87" width="100" height="13" fill={name === "isha" ? "#041713" : "#0B4031"} />
        </Layer>
      </>
    );
  };

/** The app's own mark, shown larger than the tools. */
export function LogoArt() {
  return (
    <>
      <Glass id="logo" />
      <Layer>
        <Defs>
          <Lin id="logo-gold" to={[1, 1]} stops={goldStops} />
          <Lin id="logo-mint" stops={["#7FE3BA", "#1B6E4E"]} />
          <Glow id="logo-glow" color="#2FC48A" opacity={0.6} />
        </Defs>
        <Ellipse cx="50" cy="56" rx="42" ry="26" fill="url(#logo-glow)" />
        <Path d="M14 66V48C14 28 40 26 50 9C60 26 86 28 86 48V66" fill="none" stroke="url(#logo-gold)" strokeWidth="2.4" />
        <Mosque x={50} y={68} scale={0.62} fill="url(#logo-mint)" />
        <Path d={crescent(47, 30, 7)} fill="url(#logo-gold)" />
        <Rect y="66" width="100" height="34" fill="#05211A" opacity="0.85" />
        <SvgText x="50" y="79" textAnchor="middle" fontFamily={fonts.display} fontWeight="700" fontSize="12.5" fill="#FFFFFF">
          Muslim Pro
        </SvgText>
        <SvgText x="50" y="91.5" textAnchor="middle" fontFamily={fonts.display} fontWeight="700" fontSize="12.5" fill="url(#logo-gold)">
          Max
        </SvgText>
      </Layer>
      <Move dim={0.7} period={2.8}>
        <Layer>
          <Path d={star(58, 27, 3)} fill={C.goldLight} />
        </Layer>
      </Move>
    </>
  );
}

export const ART = {
  tasbih: Tasbih,
  qibla: Qibla,
  quran: Quran,
  dua: Dua,
  hadith: Hadith,
  salat: SalatTimes,
  evening: Evening,
  names: AsmaulHusna,
  library: Library,
  hajj: Hajj,
  fasting: Fasting,
  translation: Translation,
  night: NightMode,
  settings: Settings,
  mosques: Mosques,
  notes: Notes,
  premium: Premium,
  share: Share,
  support: Support,
  proof: Proof,
  circle: PrayerCircle,
  focus: Focus,
  bell: Bell,
  hourglass: Hourglass,
  fajr: prayerHour("fajr"),
  dhuhr: prayerHour("dhuhr"),
  asr: prayerHour("asr"),
  maghrib: prayerHour("maghrib"),
  isha: prayerHour("isha"),
} satisfies Record<string, Art>;

export type ToolId = keyof typeof ART;
