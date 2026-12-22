/** The backdrop of every screen but Today: emerald light, a slow drifting glow and faint mosques on the horizon. */
import { memo } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg from "react-native-svg";
import { Mosque } from "@/features/tools/art/kit";
import { Orb } from "./NightSky";
import { theme } from "./theme";

export const EmeraldSky = memo(function EmeraldSky() {
  const { width, height } = useWindowDimensions();
  const glow = Math.min(width, 700);
  return (
    <View style={s.fill}>
      <LinearGradient colors={["#0B4A36", "#05261D", theme.colors.bg]} locations={[0, 0.45, 1]} start={{ x: 1, y: 0 }} end={{ x: 0.3, y: 1 }} style={StyleSheet.absoluteFill} />
      <Orb color="#2BBF84" opacity={0.3} size={glow * 1.1} x={width * 0.9} y={height * 0.12} dx={-40} dy={28} period={16000} />
      <Orb color={theme.colors.gold} opacity={0.12} size={glow * 0.8} x={width * 0.08} y={height * 0.4} dx={30} dy={-26} period={20000} />
      <View style={s.skyline}>
        <Svg width="100%" height="100%" viewBox="0 0 400 100" preserveAspectRatio="xMidYMax slice">
          <Mosque x={70} y={100} scale={1.3} fill="#0A2C22" />
          <Mosque x={205} y={100} scale={1.9} fill="#082219" />
          <Mosque x={335} y={100} scale={1.4} fill="#0A2C22" />
        </Svg>
      </View>
    </View>
  );
});

const s = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, overflow: "hidden", pointerEvents: "none" },
  skyline: { position: "absolute", left: 0, right: 0, bottom: 0, height: 210 },
});
