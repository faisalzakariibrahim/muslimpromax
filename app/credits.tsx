import { leave } from "@/lib/leave";
import { View, Text, StyleSheet, ScrollView, Pressable, Linking } from "react-native";
import { theme } from "@/lib/theme";
import { AccentText, Eyebrow, fonts } from "@/lib/ui";
import { ScreenSky } from "@/lib/KaabaSky";
import { ArtClock, ArtIcon } from "@/features/tools/ArtTile";
import { GlassCard } from "@/lib/glass";

type Credit = { title: string; by: string; license: string; url?: string; note?: string };

const CREDITS: { section: string; items: Credit[] }[] = [
  {
    section: "Prayer times",
    items: [
      { title: "adhan-js", by: "Batoul Apps", license: "MIT License", url: "https://github.com/batoulapps/adhan-js", note: "On-device prayer times and Qibla." },
      { title: "AlAdhan API", by: "aladhan.com", license: "Free public API", url: "https://aladhan.com/prayer-times-api", note: "Optional fallback and time check." },
    ],
  },
  {
    section: "Qur'an",
    items: [
      { title: "Quran API · transliteration", by: "fawazahmed0 (originally quran411.com)", license: "Public domain (Unlicense)", url: "https://github.com/fawazahmed0/quran-api", note: "Read-along transliteration of every ayah." },
    ],
  },
  {
    section: "Du'a & Adhkar",
    items: [
      { title: "Dua & Dhikr", by: "Fitrahive", license: "MIT License", url: "https://github.com/fitrahive/dua-dhikr", note: "Translations, transliterations and sources." },
    ],
  },
  {
    section: "Adhan recordings",
    items: [
      { title: "Nasser al-Qatami · Adhan", by: "via Internet Archive", license: "Public Domain Mark (uploader)", url: "https://archive.org/details/adhan.notifications" },
      { title: "Ahmed al-Imadi · Adhan", by: "via Internet Archive", license: "Public Domain Mark (uploader)", url: "https://archive.org/details/adhan.notifications" },
      { title: "Mishary Alafasy · Fajr Adhan", by: "via Internet Archive", license: "Public Domain Mark (uploader)", url: "https://archive.org/details/adhan.notifications" },
    ],
  },
  {
    section: "Voice & AI",
    items: [
      { title: "Spoken prayer alerts", by: "ElevenLabs", license: "Per plan terms" },
      { title: "Proof Mode checks", by: "Claude by Anthropic", license: "Anthropic API" },
    ],
  },
];

export default function Credits() {
  return (
    <View style={s.wrap}>
      <ScreenSky />
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.header}>
          <ArtClock>
            <ArtIcon id="notes" size={44} />
          </ArtClock>
          <Text style={s.title}>Credits & licenses</Text>
          <Pressable onPress={() => leave()} hitSlop={12} accessibilityRole="button">
            <AccentText style={s.done}>Done</AccentText>
          </Pressable>
        </View>
        <Text style={s.intro}>MuslimProMax is built on the generous work of others. JazakAllahu khayran.</Text>
        {CREDITS.map((c) => (
          <View key={c.section} style={{ gap: 8 }}>
            <Eyebrow style={{ marginTop: 6 }}>{c.section}</Eyebrow>
            <GlassCard padded={false}>
              {c.items.map((it, i) => (
                <Pressable
                  key={it.title}
                  disabled={!it.url}
                  onPress={() => it.url && Linking.openURL(it.url)}
                  accessibilityRole={it.url ? "link" : undefined}
                  style={[s.row, i > 0 && s.border]}
                >
                  <Text style={s.itemTitle}>{it.title}</Text>
                  <Text style={s.itemSub}>
                    {it.by} · {it.license}
                  </Text>
                  {it.note ? <Text style={s.itemNote}>{it.note}</Text> : null}
                </Pressable>
              ))}
            </GlassCard>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  content: { ...theme.column, padding: 18, paddingTop: 28, paddingBottom: 60, gap: 14 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 26, color: theme.colors.text },
  done: { fontWeight: "700", fontSize: 16 },
  intro: { color: "rgba(245,247,255,0.7)", fontSize: 14, lineHeight: 20 },
  row: { paddingVertical: 12, paddingHorizontal: 16, gap: 2 },
  border: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.1)" },
  itemTitle: { color: theme.colors.text, fontWeight: "700", fontSize: 14.5 },
  itemSub: { color: "rgba(245,247,255,0.6)", fontSize: 12.5 },
  itemNote: { color: "rgba(245,247,255,0.6)", fontSize: 12 },
});
