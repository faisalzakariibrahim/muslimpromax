import { View, Text, StyleSheet, SectionList } from "react-native";
import { router } from "expo-router";
import { ContentHeader } from "@/features/content/ContentHeader";
import { listDuaCategories, listSourcedCollections, sourcedRouteId } from "@/features/content/dua";
import { theme } from "@/lib/theme";
import { EmeraldSky } from "@/lib/EmeraldSky";
import { GlassCard } from "@/lib/glass";
import { duaArt } from "@/features/content/duaArt";
import type { ToolId } from "@/features/tools/art";
import { ArtIcon } from "@/features/tools/ArtTile";
import { Eyebrow } from "@/lib/ui";
import { PressableScale } from "@/lib/motion";

type Row =
  | { kind: "sourced"; id: string; title: string; ar: string; n: number; art: ToolId }
  | { kind: "arabic"; id: string; title: string; ar: string | null; n: number };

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
        art: duaArt(c.slug),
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
      <EmeraldSky />
      <ContentHeader art="dua" title="Dua & Adhkar" subtitle={`${sourced.reduce((n, c) => n + c.items.length, 0)} translated · ${arabic.length} Arabic categories`} />
      <SectionList
        sections={sections}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ ...theme.column, padding: 16, paddingBottom: 48 }}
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
              <GlassCard solid style={s.big} radius={22}>
                <ArtIcon id={item.art} size={48} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.bigTitle}>{item.title}</Text>
                  <Text style={s.bigSub} numberOfLines={1}>
                    {item.n} du'as · with English
                  </Text>
                </View>
                <Text style={s.bigAr}>{item.ar}</Text>
              </GlassCard>
            </PressableScale>
          ) : (
            <PressableScale
              onPress={() => router.push(`/dua/${item.id}`)}
              accessibilityRole="button"
              scaleTo={0.98}
              style={{ marginBottom: 8 }}
            >
              <GlassCard solid style={s.row} radius={theme.radius.md}>
                <View style={{ flex: 1 }}>
                  <Text style={s.title}>{item.title}</Text>
                  {item.ar ? <Text style={s.ar}>{item.ar}</Text> : null}
                </View>
                <Text style={s.count}>{item.n}</Text>
              </GlassCard>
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
  bigTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "700" },
  bigSub: { color: "rgba(245,247,255,0.6)", fontSize: 12.5 },
  bigAr: { fontSize: 16, color: theme.colors.gold },
  row: { flexDirection: "row", alignItems: "center", padding: 15 },
  title: { color: theme.colors.text, fontSize: 15, fontWeight: "600" },
  ar: { color: theme.colors.gold, fontSize: 15, marginTop: 3, writingDirection: "rtl", textAlign: "right" },
  count: { color: theme.colors.textFaint, fontSize: 13, marginLeft: 10 },
  credit: { color: theme.colors.textFaint, fontSize: 11.5, lineHeight: 16, textAlign: "center", marginTop: 16, paddingHorizontal: 12 },
});
