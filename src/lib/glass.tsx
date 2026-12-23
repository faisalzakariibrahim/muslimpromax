/**
 * Frosted glass surfaces and buttons in the current prayer's colours.
 * iOS and the web blur what is behind; Android shows it unblurred.
 */
import { ReactNode } from "react";
import { Platform, StyleSheet, Text, View, ViewStyle, StyleProp, TextStyle } from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "./theme";
import { useTone } from "./tone";
import { PressableScale, HapticKind } from "./motion";

/** Blurs whatever is behind it. `amount` runs from 0 to 100. */
export function Frost({ amount }: { amount: number }) {
  if (Platform.OS === "ios") return <BlurView intensity={amount} tint="systemUltraThinMaterialDark" style={StyleSheet.absoluteFill} />;
  if (Platform.OS === "web") return <View style={[StyleSheet.absoluteFill, { backdropFilter: `blur(${amount * 0.35}px) saturate(150%)` } as ViewStyle]} />;
  return null;
}

export function GlassCard({
  children,
  style,
  tint,
  radius = theme.radius.lg,
  padded = true,
  solid,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Optional color wash over the glass, e.g. "rgba(244,205,126,0.12)". */
  tint?: string;
  radius?: number;
  padded?: boolean;
  /** Skips the blur. For rows in long lists. */
  solid?: boolean;
}) {
  const tone = useTone();
  return (
    <View style={[g.card, { borderRadius: radius, borderColor: tone.edge }, padded && g.pad, style]}>
      {/* zIndex keeps the glass behind icons placed straight in a card (web draws those underneath). */}
      <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden", zIndex: -1 }]} pointerEvents="none">
        {!solid && <Frost amount={16} />}
        <LinearGradient
          colors={tone.card}
          locations={[0, 0.4, 0.68, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {tint && <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />}
        {/* Gloss from the top left. */}
        <LinearGradient
          colors={["rgba(255,255,255,0.15)", "rgba(255,255,255,0.03)", "rgba(255,255,255,0)"]}
          locations={[0, 0.32, 0.5]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.7, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </View>
      {children}
    </View>
  );
}

/** Main button in the prayer's accent, or gold for Plus and celebrations. */
export function GradientButton({
  label,
  onPress,
  tone = "accent",
  disabled,
  style,
  textStyle,
  feedback = "light",
  accessibilityLabel,
  icon,
}: {
  label: string;
  onPress?: () => void;
  tone?: "accent" | "gold";
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  feedback?: HapticKind | null;
  accessibilityLabel?: string;
  icon?: ReactNode;
}) {
  const { accent } = useTone();
  // The accent lets a little of the background through.
  const colors = tone === "gold" ? (["#FBE3A6", "#F4CD7E", "#E3A85A"] as const) : ([`${accent}F5`, `${accent}E6`, `${accent}CC`] as const);
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      feedback={feedback}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={[g.btnShadow, { shadowColor: tone === "gold" ? "#F4CD7E" : accent }, style]}
    >
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={g.btn}>
        <LinearGradient colors={["rgba(255,255,255,0.42)", "rgba(255,255,255,0)"]} style={g.shine} />
        {icon}
        <Text style={[g.btnText, textStyle]}>{label}</Text>
      </LinearGradient>
    </PressableScale>
  );
}

/** Secondary glass button. */
export function GlassButton({
  label,
  onPress,
  disabled,
  style,
  textStyle,
  accessibilityLabel,
  icon,
}: {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  icon?: ReactNode;
}) {
  return (
    <PressableScale onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} style={style}>
      <GlassCard radius={999} padded={false} style={g.glassBtn}>
        {icon}
        <Text style={[g.glassText, textStyle]}>{label}</Text>
      </GlassCard>
    </PressableScale>
  );
}

const g = StyleSheet.create({
  card: { borderWidth: 1, overflow: "visible" },
  pad: { padding: 16 },
  btnShadow: { borderRadius: 999, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } },
  btn: { borderRadius: 999, paddingVertical: 17, paddingHorizontal: 22, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, overflow: "hidden" },
  shine: { position: "absolute", left: 0, right: 0, top: 0, height: "55%", pointerEvents: "none" },
  btnText: { color: theme.colors.bg, fontWeight: "700", fontSize: 17, letterSpacing: 0.2 },
  glassBtn: { paddingVertical: 16, paddingHorizontal: 22, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 },
  glassText: { color: theme.colors.text, fontWeight: "600", fontSize: 16 },
});
