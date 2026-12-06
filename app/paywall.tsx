import { useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView, Alert, Linking } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { theme } from "@/lib/theme";
import { SkyGradient, TilePattern, fonts } from "@/lib/ui";
import { NoorLantern } from "@/features/companion/NoorLantern";
import {
  PLANS,
  PERKS,
  ALWAYS_FREE,
  PlanId,
  purchase,
  restorePurchases,
  PurchasesUnavailable,
  purchasesEnabled,
} from "@/features/plus/plus";

const GLOW = [
  { offset: 0, color: "#3A3A26" },
  { offset: 0.55, color: theme.colors.surface },
  { offset: 1, color: theme.colors.bg },
];

// Apple requires working Terms and Privacy links on subscription screens.
const TERMS_URL = process.env.EXPO_PUBLIC_TERMS_URL;
const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL;

export default function Paywall() {
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const [plan, setPlan] = useState<PlanId>("year");
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<boolean>) => {
    setBusy(true);
    try {
      const ok = await fn();
      if (ok) router.back();
    } catch (e: any) {
      if (e instanceof PurchasesUnavailable) {
        Alert.alert("Plus isn't available yet", "Purchases aren't set up in this build. Every feature is unlocked for now.");
      } else {
        Alert.alert("Something went wrong", e?.message ?? "Try again in a moment.");
      }
    } finally {
      setBusy(false);
    }
  };

  const cta = plan === "year" ? "Start 7-day free trial" : "Subscribe for $5.99/mo";

  return (
    <View style={s.wrap}>
      <SkyGradient stops={GLOW} style={s.glow} />
      <TilePattern opacity={0.12} style={s.glow} />

      <View style={s.closeRow}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12}>
          <Text style={s.close}>×</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={s.body} bounces={false}>
        <View style={s.head}>
          <NoorLantern state={{ glow: 0.9 }} size={96} />
          <Text style={s.title}>
            MuslimProMax <Text style={{ color: theme.colors.gold }}>Plus</Text>
          </Text>
          <Text style={s.reason}>{reason || "Guard every salah, together."}</Text>
        </View>

        <View style={s.perks}>
          {PERKS.map((p) => (
            <View key={p} style={s.perk}>
              <View style={s.tick}>
                <Text style={s.tickText}>✓</Text>
              </View>
              <Text style={s.perkText}>{p}</Text>
            </View>
          ))}
        </View>

        {PLANS.map((p) => {
          const on = plan === p.id;
          return (
            <Pressable
              key={p.id}
              onPress={() => setPlan(p.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[s.plan, on ? s.planOn : s.planOff]}
            >
              {p.badge && (
                <View style={s.badge}>
                  <Text style={s.badgeText}>{p.badge}</Text>
                </View>
              )}
              <View style={[s.radio, on ? s.radioOn : s.radioOff]} />
              <View style={{ flex: 1 }}>
                <Text style={s.planName}>{p.name}</Text>
                <Text style={s.planSub}>{p.sub}</Text>
              </View>
              <Text style={s.price}>{p.price}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={s.foot}>
        <Text style={s.free}>{ALWAYS_FREE}</Text>
        <Pressable
          style={({ pressed }) => [s.cta, busy && { opacity: 0.6 }, pressed && { transform: [{ scale: 0.98 }] }]}
          onPress={() => run(() => purchase(plan))}
          disabled={busy}
          accessibilityRole="button"
        >
          <Text style={s.ctaText}>{busy ? "One moment…" : cta}</Text>
        </Pressable>
        {!purchasesEnabled && <Text style={s.note}>Purchases aren't set up in this build. Everything is unlocked for now.</Text>}
        <View style={s.links}>
          <Pressable onPress={() => run(restorePurchases)} accessibilityRole="button">
            <Text style={s.link}>Restore</Text>
          </Pressable>
          {TERMS_URL && (
            <Pressable onPress={() => Linking.openURL(TERMS_URL)} accessibilityRole="link">
              <Text style={s.link}>Terms</Text>
            </Pressable>
          )}
          {PRIVACY_URL && (
            <Pressable onPress={() => Linking.openURL(PRIVACY_URL)} accessibilityRole="link">
              <Text style={s.link}>Privacy</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  glow: { position: "absolute", left: 0, right: 0, top: 0, height: 380 },
  closeRow: { paddingTop: 54, paddingHorizontal: 24, alignItems: "flex-end" },
  close: { fontSize: 28, color: "rgba(242,246,244,0.65)", paddingHorizontal: 8 },
  body: { paddingHorizontal: 22, gap: 14, paddingBottom: 12 },
  head: { alignItems: "center", gap: 4 },
  title: { fontFamily: fonts.display, fontSize: 32, color: theme.colors.text, textAlign: "center" },
  reason: { fontSize: 14, color: "rgba(242,246,244,0.75)", textAlign: "center" },
  perks: { gap: 10, paddingHorizontal: 6, paddingVertical: 4 },
  perk: { flexDirection: "row", alignItems: "center", gap: 12 },
  tick: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(107,199,158,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  tickText: { color: theme.colors.primary, fontSize: 12, fontWeight: "800" },
  perkText: { fontSize: 15, color: theme.colors.text },
  plan: { borderRadius: 22, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  planOn: { borderWidth: 2, borderColor: theme.colors.gold, backgroundColor: "rgba(230,193,120,0.08)" },
  planOff: { borderWidth: 1, borderColor: "rgba(242,246,244,0.15)" },
  badge: {
    position: "absolute",
    top: -11,
    right: 16,
    backgroundColor: theme.colors.gold,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 10,
  },
  badgeText: { color: theme.colors.bg, fontSize: 11, fontWeight: "800" },
  radio: { width: 22, height: 22, borderRadius: 11 },
  radioOn: { borderWidth: 6, borderColor: theme.colors.gold },
  radioOff: { borderWidth: 1.5, borderColor: "rgba(242,246,244,0.3)" },
  planName: { fontWeight: "700", color: theme.colors.text, fontSize: 15 },
  planSub: { fontSize: 12, color: "rgba(242,246,244,0.68)" },
  price: { fontFamily: fonts.display, fontSize: 20, color: theme.colors.text },
  foot: { paddingHorizontal: 22, paddingBottom: 34, gap: 10 },
  free: { textAlign: "center", fontSize: 13, color: theme.colors.primary, fontWeight: "600" },
  cta: { backgroundColor: theme.colors.gold, borderRadius: 999, padding: 17, alignItems: "center" },
  ctaText: { color: theme.colors.bg, fontWeight: "700", fontSize: 17 },
  note: { textAlign: "center", fontSize: 12, color: "rgba(242,246,244,0.6)" },
  links: { flexDirection: "row", justifyContent: "center", gap: 18 },
  link: { fontSize: 12, color: "rgba(242,246,244,0.6)", padding: 4 },
});
