import { useState, useMemo } from "react";
import { View, Text, Pressable, StyleSheet, FlatList, TextInput } from "react-native";
import { router } from "expo-router";
import { ContentHeader } from "@/features/content/ContentHeader";
import { listSurahs, searchSurahs } from "@/features/content/quran";
import { theme } from "@/lib/theme";
import { ScreenSky } from "@/lib/KaabaSky";
import { GlassCard } from "@/lib/glass";

export default function QuranList() {
  const [q, setQ] = useState("");
  const data = useMemo(() => searchSurahs(q), [q]);

  return (
    <View style={s.wrap}>
      <ScreenSky />
      <ContentHeader art="quran" title="Qur'an" subtitle={`${listSurahs().length} surahs · offline`} />
      <View style={s.searchWrap}>
        <TextInput
          style={s.search}
          placeholder="Search surah…"
          placeholderTextColor={theme.colors.textFaint}
          value={q}
          onChangeText={setQ}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
          accessibilityLabel="Search surahs by name, meaning or number"
        />
      </View>
      <FlatList
        data={data}
        keyExtractor={(x) => String(x.id)}
        contentContainerStyle={{ ...theme.column, padding: 16, paddingTop: 0 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListEmptyComponent={<Text style={s.empty}>No surah matches “{q}”.</Text>}
        renderItem={({ item }) => (
          <Pressable
            style={{ marginBottom: 8 }}
            onPress={() => router.push(`/quran/${item.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`Surah ${item.id}, ${item.transliteration}, ${item.translation}, ${item.total} ayahs`}
            accessibilityHint="Opens the surah"
          >
            <GlassCard solid style={s.row} radius={theme.radius.md}>
            <View style={s.num}><Text style={s.numText}>{item.id}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{item.transliteration}</Text>
              <Text style={s.meta}>{item.translation} · {item.total} ayahs · {item.type}</Text>
            </View>
            <Text style={s.ar}>{item.name}</Text>
            </GlassCard>
          </Pressable>
        )}
      />
    </View>
  );
}

const s = StyleSheet.create({
  empty: { color: theme.colors.textDim, textAlign: "center", marginTop: 40, fontSize: 15 },
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  searchWrap: { ...theme.column, paddingHorizontal: 16, paddingVertical: 12 },
  search: { backgroundColor: theme.colors.field, borderWidth: 1, borderColor: theme.colors.glassBorder, color: theme.colors.text, borderRadius: theme.radius.md, padding: 12, fontSize: 15 },
  row: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
  num: { width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(244,205,126,0.1)", borderWidth: 1, borderColor: "rgba(244,205,126,0.4)", alignItems: "center", justifyContent: "center" },
  numText: { color: theme.colors.gold, fontWeight: "700", fontSize: 13 },
  name: { color: theme.colors.text, fontSize: 16, fontWeight: "600" },
  meta: { color: theme.colors.textDim, fontSize: 12, marginTop: 2 },
  ar: { color: theme.colors.gold, fontSize: 20 },
});
