import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { ArtClock, ArtIcon } from "../tools/ArtTile";
import type { ToolId } from "../tools/art";
import { theme } from "../../lib/theme";
import { fonts, Icon } from "../../lib/ui";

/** Round glass back button. */
export function BackButton() {
  return (
    <Pressable style={s.back} onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back">
      <View style={s.chevron}>
        <Icon name="chevron" size={18} color={theme.colors.text} strokeWidth={2.2} />
      </View>
    </Pressable>
  );
}

export function ContentHeader({ title, subtitle, art }: { title: string; subtitle?: string; art: ToolId }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.wrap, { paddingTop: insets.top + 8 }]}>
      <View style={[s.row, theme.column]}>
        <BackButton />
        <ArtClock>
          <ArtIcon id={art} size={44} />
        </ArtClock>
        <View style={{ flex: 1 }}>
          <Text style={s.title} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={s.sub} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: "rgba(178,255,224,0.14)" },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  back: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(178,255,224,0.1)",
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  chevron: { transform: [{ rotate: "180deg" }] },
  title: { fontFamily: fonts.display, color: theme.colors.text, fontSize: 21, lineHeight: 26 },
  sub: { color: theme.colors.gold, fontSize: 12, marginTop: 1 },
});
