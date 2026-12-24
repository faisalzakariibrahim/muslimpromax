import { StyleSheet, Text, View, ViewStyle, StyleProp } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/lib/theme";
import { FEATURES } from "@/lib/features";
import { PLAN_FEATURES, EARLY_ACCESS, usePlus } from "./plus";

/** Small gold "PLUS" tag for features that belong to MuslimProMax Plus. */
export function PlusBadge({ style, small }: { style?: StyleProp<ViewStyle>; small?: boolean }) {
  if (!FEATURES.plus) return null;
  return (
    <LinearGradient
      colors={["#FBE3A6", "#F4CD7E", "#E3A85A"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[b.badge, small && b.small, style]}
      accessible
      accessibilityLabel="Plus feature"
    >
      <Text style={[b.text, small && { fontSize: 11, letterSpacing: 0.5 }]}>PLUS</Text>
    </LinearGradient>
  );
}

/** Free vs Plus table. */
export function PlanCompare() {
  return (
    <View style={b.table} accessibilityRole="summary">
      <View style={[b.row, b.headRow]}>
        <Text style={[b.cell, b.headLabel]}>What you get</Text>
        <Text style={[b.col, b.headCol]}>Free</Text>
        <Text style={[b.col, b.headCol, { color: theme.colors.gold }]}>Plus</Text>
      </View>
      {PLAN_FEATURES.map((f, i) => (
        <View
          key={f.label}
          style={[b.row, i % 2 === 0 && b.zebra]}
          accessible
          accessibilityLabel={`${f.label}: ${f.free ? "free" : "Plus only"}`}
        >
          <View style={[b.cell, { flexDirection: "row", alignItems: "center", gap: 6 }]}>
            <Text style={b.label}>{f.label}</Text>
            {!f.free && <PlusBadge small />}
          </View>
          <Text style={[b.col, f.free ? b.yes : b.no]}>{f.free ? "✓" : "—"}</Text>
          <Text style={[b.col, b.yes, !f.free && { color: theme.colors.gold }]}>✓</Text>
        </View>
      ))}
    </View>
  );
}

/** "Early access" note while Plus isn't enforced; hidden once it is, and for subscribers. */
export function EarlyAccessNote({ style }: { style?: StyleProp<ViewStyle> }) {
  const plus = usePlus();
  if (plus.enforced || plus.isPlus) return null;
  return (
    <View style={[b.early, style]}>
      <Text style={b.earlyText}>✦ {EARLY_ACCESS}</Text>
    </View>
  );
}

const b = StyleSheet.create({
  badge: { paddingHorizontal: 6, paddingVertical: 2.5, borderRadius: 6, alignSelf: "center" },
  small: { paddingHorizontal: 4.5, paddingVertical: 1.5, borderRadius: 5 },
  text: { color: theme.colors.bg, fontWeight: "900", fontSize: 11, letterSpacing: 0.8 },
  table: { borderRadius: 18, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 8, paddingHorizontal: 12 },
  headRow: { backgroundColor: "rgba(255,255,255,0.08)" },
  zebra: { backgroundColor: "rgba(255,255,255,0.03)" },
  cell: { flex: 1 },
  headLabel: { color: "rgba(245,247,255,0.6)", fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  headCol: { color: theme.colors.text, fontSize: 12, fontWeight: "800" },
  label: { color: theme.colors.text, fontSize: 13.5, flexShrink: 1 },
  col: { width: 48, textAlign: "center", fontSize: 15, fontWeight: "800" },
  yes: { color: theme.colors.primary },
  no: { color: "rgba(245,247,255,0.6)" },
  early: {
    alignSelf: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(244,205,126,0.1)",
    borderWidth: 1,
    borderColor: "rgba(244,205,126,0.35)",
  },
  earlyText: { color: theme.colors.gold, fontSize: 12.5, fontWeight: "700" },
});
