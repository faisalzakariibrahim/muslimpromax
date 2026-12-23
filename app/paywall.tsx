import { leave } from "@/lib/leave";
import { useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView, Alert } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { theme } from "@/lib/theme";
import { FEATURES } from "@/lib/features";
import { AccentText, fonts } from "@/lib/ui";
import { ScreenSky } from "@/lib/KaabaSky";
import { GradientButton } from "@/lib/glass";
import { PlanCompare, EarlyAccessNote } from "@/features/plus/PlusBadge";
import { Breathe } from "@/lib/motion";
import { NoorLantern } from "@/features/companion/NoorLantern";
import {
  PLANS,
  ALWAYS_FREE,
  PlanId,
  purchase,
  restorePurchases,
  PurchasesUnavailable,
  purchasesEnabled,
} from "@/features/plus/plus";

// Apple requires working Terms and Privacy links on subscription screens.
const LINKS = [["Terms", "/terms"], ["Privacy", "/privacy"]] as const;

/** Hidden in this release (see src/lib/features.ts); old links go to Tools. */
export default function PaywallRoute() {
  return FEATURES.plus ? <Paywall /> : <Redirect href="/tools" />;
}

function Paywall() {
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const [plan, setPlan] = useState<PlanId>("year");
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<boolean>) => {
    setBusy(true);
    try {
      const ok = await fn();
      if (ok) leave();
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
      <ScreenSky />

      <View style={s.closeRow}>
        <Pressable onPress={() => leave()} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12}>
          <Text style={s.close}>×</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={s.body} bounces={false}>
        <View style={s.head}>
          <Breathe amount={0.05} period={3600}>
            <NoorLantern state={{ glow: 0.95 }} size={84} rays />
          </Breathe>
          <Text style={s.title}>
            MuslimProMax <Text style={{ color: theme.colors.gold }}>Plus</Text>
          </Text>
          <Text style={s.reason}>{reason || "Guard every salah, together."}</Text>
        </View>

        <EarlyAccessNote />
        <PlanCompare />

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
        <AccentText style={s.free}>{ALWAYS_FREE}</AccentText>
        <GradientButton tone="gold" label={busy ? "One moment…" : cta} onPress={() => run(() => purchase(plan))} disabled={busy} feedback="medium" />
        {!purchasesEnabled && <Text style={s.note}>Subscriptions open soon. Until then, Plus features are unlocked for everyone.</Text>}
        <View style={s.links}>
          <Pressable onPress={() => run(restorePurchases)} accessibilityRole="button">
            <Text style={s.link}>Restore</Text>
          </Pressable>
          {LINKS.map(([label, href]) => (
            <Pressable key={href} onPress={() => router.push(href)} accessibilityRole="link">
              <Text style={s.link}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  closeRow: { position: "absolute", top: 46, left: 0, right: 0, zIndex: 1, paddingHorizontal: 24, alignItems: "flex-end", pointerEvents: "box-none" },
  close: { fontSize: 28, color: "rgba(245,247,255,0.65)", paddingHorizontal: 8 },
  body: { ...theme.column, maxWidth: 560, paddingHorizontal: 22, gap: 14, paddingTop: 42, paddingBottom: 12 },
  head: { alignItems: "center", gap: 4 },
  title: { fontFamily: fonts.display, fontSize: 32, color: theme.colors.text, textAlign: "center" },
  reason: { fontSize: 14, color: "rgba(245,247,255,0.75)", textAlign: "center" },
  plan: { borderRadius: 22, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  planOn: { borderWidth: 2, borderColor: theme.colors.gold, backgroundColor: "rgba(244,205,126,0.14)" },
  planOff: { borderWidth: 1, borderColor: theme.colors.glassBorder, backgroundColor: theme.colors.field },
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
  radioOff: { borderWidth: 1.5, borderColor: "rgba(245,247,255,0.3)" },
  planName: { fontWeight: "700", color: theme.colors.text, fontSize: 15 },
  planSub: { fontSize: 12, color: "rgba(245,247,255,0.68)" },
  price: { fontFamily: fonts.display, fontSize: 20, color: theme.colors.text },
  foot: { ...theme.column, maxWidth: 560, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 34, gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.glassBorder },
  free: { textAlign: "center", fontSize: 13, fontWeight: "600" },
  note: { textAlign: "center", fontSize: 12, color: "rgba(245,247,255,0.6)" },
  links: { flexDirection: "row", justifyContent: "center", gap: 18 },
  link: { fontSize: 12, color: "rgba(245,247,255,0.6)", padding: 4 },
});
