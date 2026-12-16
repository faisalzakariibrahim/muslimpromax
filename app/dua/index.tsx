import { View, Text, StyleSheet, SectionList } from "react-native";
import { router } from "expo-router";
import { ContentHeader } from "@/features/content/ContentHeader";
import { listDuaCategories, listSourcedCollections, sourcedRouteId } from "@/features/content/dua";
import { theme } from "@/lib/theme";
import { NightSky } from "@/lib/NightSky";
import { GlassCard } from "@/lib/glass";
import { Icon, IconName, Eyebrow } from "@/lib/ui";
import { PressableScale } from "@/lib/motion";

type Row =
  | { kind: "sourced"; id: string; title: string; ar: string; n: number; icon: IconName; tint: string }
  | { kind: "arabic"; id: string; title: string; ar: string | null; n: number };

const LOOK: Record<string, { icon: IconName; tint: string }> = {
  "morning-dhikr": { icon: "sparkle", tint: "#F4CD7E" },
  "evening-dhikr": { icon: "moon", tint: "#A99BFF" },
  "dhikr-after-salah": { icon: "beads", tint: "#7FE0C2" },
  "daily-dua": { icon: "hands", tint: "#8EC5FF" },
  "selected-dua": { icon: "book", tint: "#C9A0DC" },
};

export default function DuaList() {
  const sourced = listSourcedCollections();
  const arabic = listDuaCategories();
  const sections: { title: string; data: Row[] }[] = [
    {
      title: "With translation",
      data: sourced.map((c) => ({
        kind: "sourced" as const,
        id: sourcedRouteId(c.slug),
        title: c.title,
        ar: c.titleAr,
        n: c.items.length,
        ...(LOOK[c.slug] ?? { icon: "hands" as IconName, tint: theme.colors.gold }),
      })),
    },
    {
      title: "Full Hisnul Muslim · Arabic",
      data: arabic.map((c) => ({
        kind: "arabic" as const,
        id: String(c.id),
        title: c.titleEn ?? c.title,
        ar: c.titleEn ? c.title : null,
        n: c.items.length,
      })),
    },
  ];

  return (
    <View style={s.wrap}>
      <NightSky mode="night" />
      <ContentHeader title="Dua & Adhkar" subtitle={`${sourced.reduce((n, c) => n + c.items.length, 0)} translated · ${arabic.length} Arabic categories`} />
      <SectionList
        sections={sections}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => <Eyebrow style={s.section}>{section.title}</Eyebrow>}
        renderItem={({ item }) =>
          item.kind === "sourced" ? (
            <PressableScale
              onPress={() => router.push(`/dua/${item.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}, ${item.n} du'as with translation`}
              style={{ marginBottom: 10 }}
            >
              <GlassCard style={s.big} radius={22}>
                <View style={[s.icon, { backgroundColor: item.tint + "22", borderColor: item.tint + "55" }]}>
                  <Icon name={item.icon} size={21} color={item.tint} strokeWidth={1.9} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.bigTitle}>{item.title}</Text>
                  <Text style={s.bigSub} numberOfLines={1}>
                    {item.n} du'as · with English
                  </Text>
                </View>
                <Text style={[s.bigAr, { color: item.tint }]}>{item.ar}</Text>
              </GlassCard>
            </PressableScale>
          ) : (
            <PressableScale
              onPress={() => router.push(`/dua/${item.id}`)}
              accessibilityRole="button"
              scaleTo={0.98}
              style={s.row}
            >
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{item.title}</Text>
                {item.ar ? <Text style={s.ar}>{item.ar}</Text> : null}
              </View>
              <Text style={s.count}>{item.n}</Text>
            </PressableScale>
          )
        }
        ListFooterComponent={
          <Text style={s.credit}>
            Translations and transliterations: "Dua & Dhikr" by Fitrahive (MIT License), with hadith sources. Arabic
            categories: Hisnul Muslim.
          </Text>
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  section: { marginTop: 8, marginBottom: 10 },
  big: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  bigTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "700" },
  bigSub: { color: "rgba(245,247,255,0.6)", fontSize: 12.5 },
  bigAr: { fontSize: 16, opacity: 0.85 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.11)",
    borderRadius: theme.radius.md,
    padding: 15,
    marginBottom: 8,
  },
  title: { color: theme.colors.text, fontSize: 15, fontWeight: "600" },
  ar: { color: theme.colors.gold, fontSize: 15, marginTop: 3, writingDirection: "rtl", textAlign: "right" },
  count: { color: theme.colors.textFaint, fontSize: 13, marginLeft: 10 },
  credit: { color: theme.colors.textFaint, fontSize: 11.5, lineHeight: 16, textAlign: "center", marginTop: 16, paddingHorizontal: 12 },
});
