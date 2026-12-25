import { leave } from "@/lib/leave";
import { useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView, Linking, Platform, ActivityIndicator } from "react-native";
import { Redirect, useLocalSearchParams } from "expo-router";
import { theme } from "@/lib/theme";
import { FEATURES } from "@/lib/features";
import { AccentText, fonts } from "@/lib/ui";
import { ScreenSky } from "@/lib/KaabaSky";
import { GradientButton } from "@/lib/glass";
import { PlanCompare, EarlyAccessNote } from "@/features/plus/PlusBadge";
import { Breathe } from "@/lib/motion";
import { NoorLantern } from "@/features/companion/NoorLantern";
import { ALWAYS_FREE, usePlus } from "@/features/plus/plus";
import {
  FALLBACK_PRICES,
  PlanPeriod,
  PlusPackage,
  StorePlatform,
  TRIAL_DAYS,
  ctaLabel,
  perMonthLabel,
  planSubtitle,
  renewalDisclosure,
  yearlySavingsPercent,
} from "@/features/plus/pricing";

// The stores require working Terms and Privacy links on subscription screens.
const LINKS = [
  ["Terms", "https://app.muslimpromax.app/terms"],
  ["Privacy", "https://muslimpromax.app/privacy"],
] as const;

const MANAGE_URL: Partial<Record<StorePlatform, string>> = {
  android: "https://play.google.com/store/account/subscriptions?package=com.flicktek.muslimpromax",
  ios: "https://apps.apple.com/account/subscriptions",
};

const STORE_NAME: Partial<Record<StorePlatform, string>> = { android: "Google Play", ios: "App Store" };

/** Hidden in this release (see src/lib/features.ts); old links go to Tools. */
export default function PaywallRoute() {
  return FEATURES.plus ? <Paywall /> : <Redirect href="/tools" />;
}

type Note = { tone: "error" | "info"; text: string } | null;

/** A plan row. `pkg` is null while prices load or when this build can't sell. */
type Row = { period: PlanPeriod; name: string; pkg: PlusPackage | null };

function Paywall() {
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const plus = usePlus();
  const platform: StorePlatform = Platform.OS === "android" || Platform.OS === "ios" || Platform.OS === "web" ? Platform.OS : "other";
  const [period, setPeriod] = useState<PlanPeriod>("yearly");
  const [busy, setBusy] = useState<"buy" | "restore" | null>(null);
  const [note, setNote] = useState<Note>(null);

  const rows: Row[] = [
    { period: "yearly", name: "Yearly", pkg: plus.offerings?.yearly ?? null },
    { period: "monthly", name: "Monthly", pkg: plus.offerings?.monthly ?? null },
  ];
  const savings = yearlySavingsPercent(plus.offerings?.monthly ?? null, plus.offerings?.yearly ?? null);
  const selected = rows.find((r) => r.period === period)?.pkg ?? null;
  const store = STORE_NAME[platform] ?? "the store";

  const buy = async () => {
    if (!selected) return;
    setBusy("buy");
    setNote(null);
    try {
      const r = await plus.purchase(selected);
      switch (r.kind) {
        case "success":
          if (r.isPlus) return leave();
          return setNote({ tone: "info", text: `Payment received. Plus unlocks as soon as ${store} confirms it.` });
        case "cancelled":
          return; // They changed their mind: say nothing.
        case "pending":
          return setNote({ tone: "info", text: `Your payment is pending. Plus unlocks as soon as ${store} confirms it.` });
        case "already":
          return setNote({ tone: "info", text: `This ${store} account already has Plus. Tap Restore purchases to use it here.` });
        case "unavailable":
        case "error":
          return setNote({ tone: "error", text: r.message });
      }
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setBusy("restore");
    setNote(null);
    try {
      const r = await plus.restore();
      if (r.kind === "restored") return leave();
      if (r.kind === "nothing") return setNote({ tone: "info", text: `No active Plus subscription on this ${store} account.` });
      setNote({ tone: "error", text: r.message });
    } finally {
      setBusy(null);
    }
  };

  const priceLoading = plus.available && plus.loading && !plus.offerings;
  const cta = plus.isPlus
    ? "Done"
    : busy === "buy"
      ? "One moment…"
      : priceLoading
        ? "Loading prices…"
        : ctaLabel(selected);
  const canBuy = plus.isPlus || (!!selected && plus.available && !busy);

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
          <Text style={s.reason}>{plus.isPlus ? "You're a Plus member. Jazak Allahu khayran." : reason || "Guard every salah, together."}</Text>
        </View>

        <EarlyAccessNote />
        <PlanCompare />

        {!plus.isPlus &&
          rows.map((r) => {
            const on = period === r.period;
            const badge = r.period === "yearly" && savings ? `SAVE ${savings}%` : null;
            const sub = r.pkg
              ? planSubtitle(r.pkg)
              : `${TRIAL_DAYS} days free, then ${FALLBACK_PRICES[r.period]}${r.period === "yearly" ? "/yr" : "/mo"}`;
            const price = r.pkg ? perMonthLabel(r.pkg) : `${FALLBACK_PRICES[r.period]}${r.period === "yearly" ? "/yr" : "/mo"}`;
            return (
              <Pressable
                key={r.period}
                onPress={() => setPeriod(r.period)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${r.name}. ${sub}`}
                style={[s.plan, on ? s.planOn : s.planOff]}
              >
                {badge && (
                  <View style={s.badge}>
                    <Text style={s.badgeText}>{badge}</Text>
                  </View>
                )}
                <View style={[s.radio, on ? s.radioOn : s.radioOff]} />
                <View style={{ flex: 1 }}>
                  <Text style={s.planName}>{r.name}</Text>
                  <Text style={s.planSub}>{sub}</Text>
                </View>
                {priceLoading ? <ActivityIndicator color={theme.colors.gold} /> : <Text style={s.price}>{price}</Text>}
              </Pressable>
            );
          })}
      </ScrollView>

      <View style={s.foot}>
        <AccentText style={s.free}>{ALWAYS_FREE}</AccentText>
        {note && (
          <Text style={[s.note, note.tone === "error" && s.noteError]} accessibilityLiveRegion="polite">
            {note.text}
          </Text>
        )}
        {!plus.available && !plus.isPlus && <Text style={s.note}>{plus.unavailableReason}</Text>}
        <GradientButton
          tone="gold"
          label={cta}
          onPress={plus.isPlus ? () => leave() : buy}
          disabled={!canBuy}
          feedback="medium"
        />
        {!plus.isPlus && plus.available && <Text style={s.legal}>{renewalDisclosure(platform, selected)}</Text>}
        <View style={s.links}>
          {plus.isPlus && MANAGE_URL[platform] ? (
            <Pressable onPress={() => Linking.openURL(MANAGE_URL[platform]!)} accessibilityRole="link">
              <Text style={s.link}>Manage subscription</Text>
            </Pressable>
          ) : (
            <Pressable onPress={restore} disabled={!!busy || !plus.available} accessibilityRole="button">
              <Text style={s.link}>{busy === "restore" ? "Restoring…" : "Restore purchases"}</Text>
            </Pressable>
          )}
          {LINKS.map(([label, href]) => (
            <Pressable key={href} onPress={() => Linking.openURL(href)} accessibilityRole="link">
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
  note: { textAlign: "center", fontSize: 12.5, color: "rgba(245,247,255,0.75)" },
  noteError: { color: theme.colors.danger, fontWeight: "600" },
  legal: { textAlign: "center", fontSize: 10.5, lineHeight: 14, color: "rgba(245,247,255,0.5)" },
  links: { flexDirection: "row", justifyContent: "center", gap: 18 },
  link: { fontSize: 12, color: "rgba(245,247,255,0.6)", padding: 4 },
});
