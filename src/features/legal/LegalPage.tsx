import { ReactNode } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { theme } from "@/lib/theme";
import { AccentText, fonts } from "@/lib/ui";
import { ScreenSky } from "@/lib/KaabaSky";
import { GlassCard } from "@/lib/glass";
import { CONTACT_EMAIL, Section, UPDATED } from "./content";

/** Back, or home when the page was opened from a link and there is nothing behind it. */
export const leavePage = () => (router.canGoBack() ? router.back() : router.replace("/"));

/** Title bar and scrolling body for pages anyone can open. */
export function OpenPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={s.wrap}>
      <ScreenSky />
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.header}>
          <Text style={s.title} accessibilityRole="header">
            {title}
          </Text>
          <Pressable onPress={leavePage} hitSlop={12} accessibilityRole="button">
            <AccentText style={s.done}>Done</AccentText>
          </Pressable>
        </View>
        {children}
      </ScrollView>
    </View>
  );
}

export function LegalPage({ title, sections }: { title: string; sections: Section[] }) {
  return (
    <OpenPage title={title}>
      <Text style={s.updated}>Last updated {UPDATED}</Text>
      <GlassCard style={s.card} radius={24}>
        {sections.map((x) => (
          <View key={x.title} style={s.section}>
            <Text style={s.heading} accessibilityRole="header">
              {x.title}
            </Text>
            {x.body.map((p) => (
              <Text key={p} style={s.text}>
                {p}
              </Text>
            ))}
          </View>
        ))}
        {CONTACT_EMAIL && (
          <View style={s.section}>
            <Text style={s.heading} accessibilityRole="header">
              Contact us
            </Text>
            <Pressable onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)} accessibilityRole="link">
              <AccentText style={s.text}>{CONTACT_EMAIL}</AccentText>
            </Pressable>
          </View>
        )}
      </GlassCard>
    </OpenPage>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  content: { ...theme.column, padding: 18, paddingTop: 52, paddingBottom: 60, gap: 14 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 30, lineHeight: 36, color: theme.colors.text },
  done: { fontWeight: "700", fontSize: 16 },
  updated: { fontSize: 13, color: theme.colors.textDim },
  card: { padding: 20, gap: 24 },
  section: { gap: 8 },
  heading: { fontFamily: fonts.display, fontSize: 20, lineHeight: 26, color: theme.colors.text },
  text: { fontSize: 15, lineHeight: 22, color: "rgba(245,247,255,0.86)" },
});
