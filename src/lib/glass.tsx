/**
 * Emerald glass surfaces and buttons, matching the Tools icons.
 * iOS gets a real blur; Android/web get a more solid fill.
 */
import { ReactNode } from "react";
import { Platform, StyleSheet, Text, View, ViewStyle, StyleProp, TextStyle } from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "./theme";
import { PressableScale, HapticKind } from "./motion";

const BLUR = Platform.OS === "ios";

export function GlassCard({
  children,
  style,
  intensity = 28,
  tint,
  radius = theme.radius.lg,
  padded = true,
  solid,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
  /** Optional color wash over the glass, e.g. "rgba(244,205,126,0.12)". */
  tint?: string;
  radius?: number;
  padded?: boolean;
  /** Skips the blur. For rows in long lists. */
  solid?: boolean;
}) {
  const blur = BLUR && !solid;
  return (
    <View style={[g.card, { borderRadius: radius }, padded && g.pad, style]}>
      {/* zIndex keeps the glass behind icons placed straight in a card (web draws those underneath). */}
      <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden", zIndex: -1 }]} pointerEvents="none">
        {blur && <BlurView intensity={intensity} tint="dark" style={StyleSheet.absoluteFill} />}
        {/* Dark glass with green light pooling in the bottom corner. */}
        <LinearGradient
          colors={["rgb(24,52,48)", "rgb(6,30,24)", "rgb(6,40,29)", "rgb(13,92,63)"]}
          locations={[0, 0.4, 0.68, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { opacity: blur ? 0.72 : 0.94 }]}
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

/** Mint-to-teal gradient primary button (or gold for Plus/celebration). */
export function GradientButton({
  label,
  onPress,
  tone = "mint",
  disabled,
  style,
  textStyle,
  feedback = "light",
  accessibilityLabel,
  icon,
}: {
  label: string;
  onPress?: () => void;
  tone?: "mint" | "gold";
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  feedback?: HapticKind | null;
  accessibilityLabel?: string;
  icon?: ReactNode;
}) {
  const colors = tone === "gold" ? (["#FBE3A6", "#F4CD7E", "#E3A85A"] as const) : (["#8BF0C0", "#3DDC97", "#1FA876"] as const);
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      feedback={feedback}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={[g.btnShadow, { shadowColor: colors[1] }, style]}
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
  card: { borderWidth: 1, borderColor: theme.colors.glassBorder, overflow: "visible" },
  pad: { padding: 16 },
  btnShadow: { borderRadius: 999, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } },
  btn: { borderRadius: 999, paddingVertical: 17, paddingHorizontal: 22, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, overflow: "hidden" },
  shine: { position: "absolute", left: 0, right: 0, top: 0, height: "55%", pointerEvents: "none" },
  btnText: { color: theme.colors.bg, fontWeight: "700", fontSize: 17, letterSpacing: 0.2 },
  glassBtn: { paddingVertical: 16, paddingHorizontal: 22, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 },
  glassText: { color: theme.colors.text, fontWeight: "600", fontSize: 16 },
});
