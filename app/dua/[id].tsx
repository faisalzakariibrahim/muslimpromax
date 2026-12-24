import { useMemo, useState } from "react";
import { View, Text, StyleSheet, FlatList } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ContentHeader } from "@/features/content/ContentHeader";
import { duaArt } from "@/features/content/duaArt";
import { getDuaCategory, getSourcedCollection, SourcedDua } from "@/features/content/dua";
import Animated, { FadeIn, LinearTransition, ZoomIn } from "react-native-reanimated";
import { GlassCard } from "@/lib/glass";
import { PressableScale, haptic } from "@/lib/motion";
import { theme } from "@/lib/theme";
import { AccentText } from "@/lib/ui";
import { ScreenSky } from "@/lib/KaabaSky";

export default function DuaCategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sourced = useMemo(() => getSourcedCollection(String(id)), [id]);
  const cat = useMemo(() => (sourced ? undefined : getDuaCategory(Number(id))), [id, sourced]);

  if (sourced) {
    return (
      <View style={s.wrap}>
        <ScreenSky />
        <ContentHeader art={duaArt(sourced.slug)} title={sourced.title} subtitle={`\u200E${sourced.items.length} du'as · ${sourced.titleAr}`} />
        <FlatList
          data={sourced.items}
          keyExtractor={(_, i) => String(i)}
          contentContainerStyle={{ ...theme.column, padding: 16, paddingBottom: 48 }}
          renderItem={({ item, index }) => <SourcedCard dua={item} index={index} />}
          ListHeaderComponent={<Text style={s.hint}>Tap a du'a for its source and benefit.</Text>}
        />
      </View>
    );
  }

  if (!cat) {
    return (
      <View style={s.wrap}>
        <ScreenSky />
        <ContentHeader art="dua" title="Dua" />
        <Text style={s.missing}>Category not found.</Text>
      </View>
    );
  }

  return (
    <View style={s.wrap}>
      <ScreenSky />
      <ContentHeader art="dua" title={cat.titleEn ?? cat.title} subtitle={cat.titleEn ? cat.title : undefined} />
      <FlatList
        data={cat.items}
        keyExtractor={(_, i) => String(i)}
        contentContainerStyle={{ ...theme.column, padding: 16 }}
        renderItem={({ item, index }) => (
          <GlassCard solid style={s.card} radius={theme.radius.md}>
            <View style={[s.head, { marginBottom: 10 }]}>
              <AccentText style={s.idx}>{index + 1}</AccentText>
              {item.count > 1 ? <Text style={s.count}>×{item.count}</Text> : null}
            </View>
            <Text style={s.ar}>{item.ar}</Text>
            {item.note ? <Text style={s.note}>{item.note}</Text> : null}
          </GlassCard>
        )}
      />
    </View>
  );
}

/** Arabic, transliteration, English; tap for source and benefit; counter for repeats. */
function SourcedCard({ dua, index }: { dua: SourcedDua; index: number }) {
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(0);
  const done = n >= dua.count;
  const tap = () => {
    if (done) return;
    const next = n + 1;
    setN(next);
    haptic(next >= dua.count ? "success" : "light");
  };
  return (
    <Animated.View layout={LinearTransition.springify().damping(18)} style={{ marginBottom: 10 }}>
      <PressableScale
        onPress={() => setOpen((o) => !o)}
        scaleTo={0.985}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${dua.title}. ${open ? "Hide" : "Show"} source and benefit`}
      >
        <GlassCard solid style={[{ gap: 12 }, done && { borderColor: "rgba(61,220,151,0.45)" }]}>
          <View style={s.head}>
            <AccentText style={s.idx}>{index + 1}</AccentText>
            <Text style={s.duaTitle} numberOfLines={2}>
              {dua.title}
            </Text>
            {dua.count > 1 ? (
              <PressableScale
                onPress={tap}
                onLongPress={() => setN(0)}
                scaleTo={0.88}
                feedback={null}
                accessibilityRole="button"
                accessibilityLabel={`Count ${n} of ${dua.count}. Long-press to reset`}
                style={[s.counter, done && s.counterDone]}
              >
                {done ? (
                  <Animated.Text entering={ZoomIn.springify().damping(10)} style={[s.counterText, { color: theme.colors.bg }]}>
                    ✓ {dua.count}
                  </Animated.Text>
                ) : (
                  <Text style={s.counterText}>
                    {n}/{dua.count}
                  </Text>
                )}
              </PressableScale>
            ) : null}
          </View>
          <Text style={s.ar}>{dua.ar}</Text>
          <Text style={s.tr}>{dua.tr}</Text>
          <Text style={s.en}>{dua.en}</Text>
          {open && (
            <Animated.View entering={FadeIn.duration(260)} style={s.details}>
              {dua.notes ? <AccentText style={s.detailNote}>{dua.notes}</AccentText> : null}
              {dua.benefit ? (
                <>
                  <Text style={s.detailLabel}>BENEFIT</Text>
                  <Text style={s.detailText}>{dua.benefit}</Text>
                </>
              ) : null}
              {dua.source ? (
                <>
                  <Text style={s.detailLabel}>SOURCE</Text>
                  <Text style={s.detailText}>{dua.source}</Text>
                </>
              ) : null}
            </Animated.View>
          )}
        </GlassCard>
      </PressableScale>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  missing: { color: theme.colors.textDim, padding: 24 },
  card: { marginBottom: 10 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  idx: { fontWeight: "700", fontSize: 13 },
  count: { color: theme.colors.gold, fontSize: 13, fontWeight: "700" },
  ar: { color: theme.colors.text, fontSize: 22, lineHeight: 44, textAlign: "right", writingDirection: "rtl" },
  hint: { color: theme.colors.textFaint, fontSize: 12.5, textAlign: "center", marginBottom: 12 },
  duaTitle: { flex: 1, color: theme.colors.text, fontSize: 15, fontWeight: "700", marginHorizontal: 10 },
  tr: { color: theme.colors.gold, fontSize: 14, fontStyle: "italic", lineHeight: 21 },
  en: { color: "rgba(245,247,255,0.85)", fontSize: 14.5, lineHeight: 21 },
  counter: {
    minWidth: 58,
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(244,205,126,0.12)",
    borderWidth: 1,
    borderColor: "rgba(244,205,126,0.4)",
  },
  counterDone: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  counterText: { color: theme.colors.gold, fontWeight: "800", fontSize: 13, fontVariant: ["tabular-nums"] },
  details: { gap: 4, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.14)" },
  detailNote: { fontSize: 13, fontWeight: "700", marginBottom: 6 },
  detailLabel: { color: theme.colors.gold, fontSize: 10.5, fontWeight: "800", letterSpacing: 1.4, marginTop: 6 },
  detailText: { color: "rgba(245,247,255,0.8)", fontSize: 13, lineHeight: 19 },
  note: { color: theme.colors.textDim, fontSize: 13, marginTop: 12, lineHeight: 19, writingDirection: "rtl", textAlign: "right" },
});
