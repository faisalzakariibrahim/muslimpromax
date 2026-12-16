/**
 * Frosted glass surfaces and buttons for the night-sky design.
 * iOS gets a real blur; Android/web get a tinted translucent fill.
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
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
  /** Optional color wash over the glass, e.g. "rgba(244,205,126,0.12)". */
  tint?: string;
  radius?: number;
  padded?: boolean;
}) {
  return (
    <View style={[g.card, { borderRadius: radius }, padded && g.pad, style]}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden" }]} pointerEvents="none">
        {BLUR ? (
          <BlurView intensity={intensity} tint="dark" style={StyleSheet.absoluteFill} />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(16,23,58,0.72)" }]} />
        )}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: tint ?? theme.colors.glass }]} />
        {/* Light catching the top edge. */}
        <LinearGradient
          colors={["rgba(255,255,255,0.10)", "rgba(255,255,255,0)"]}
          locations={[0, 0.5]}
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
  card: { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: theme.colors.glassBorder, overflow: "visible" },
  pad: { padding: 16 },
  btnShadow: { borderRadius: 999, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } },
  btn: { borderRadius: 999, paddingVertical: 17, paddingHorizontal: 22, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 },
  btnText: { color: theme.colors.bg, fontWeight: "700", fontSize: 17, letterSpacing: 0.2 },
  glassBtn: { paddingVertical: 16, paddingHorizontal: 22, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 },
  glassText: { color: theme.colors.text, fontWeight: "600", fontSize: 16 },
});
