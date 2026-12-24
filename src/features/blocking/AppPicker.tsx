/**
 * Android's app picker for Salah Focus. iOS uses Apple's private picker; on
 * Android we list apps with a home-screen icon (never phone, messages,
 * settings or this app) and save the chosen package names on the phone.
 */
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Image, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { InstalledApp } from "@modules/screen-time";
import { theme } from "@/lib/theme";
import { fonts } from "@/lib/ui";
import { useTone } from "@/lib/tone";
import { ScreenSky } from "@/lib/KaabaSky";
import { GlassButton, GradientButton } from "@/lib/glass";
import { useReduceMotion } from "@/lib/motion";
import { filterApps, selectionLabel, toggleSelection } from "./androidSchedule";
import { getBlockedApps, listPickableApps, saveBlockedApps } from "./salahFocus";

export function AppPicker({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: (count: number) => void;
}) {
  const reduce = useReduceMotion();
  const [apps, setApps] = useState<InstalledApp[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    setSelected(getBlockedApps());
    setQuery("");
    setFailed(false);
    listPickableApps(true)
      .then((list) => live && setApps(list))
      .catch(() => live && (setApps([]), setFailed(true)));
    return () => {
      live = false;
    };
  }, [visible]);

  const chosen = useMemo(() => new Set(selected), [selected]);
  // Sort chosen-first only when the list opens, so rows don't jump while tapping.
  const [order, setOrder] = useState<InstalledApp[]>([]);
  useEffect(() => {
    if (apps) setOrder(filterApps(apps, "", new Set(getBlockedApps())));
  }, [apps]);
  const rows = useMemo(() => (query ? filterApps(order, query) : order), [order, query]);

  const save = () => {
    const sum = saveBlockedApps(selected);
    onSaved(sum.applications);
    onClose();
  };

  return (
    <Modal visible={visible} animationType={reduce ? "none" : "slide"} onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={s.wrap}>
        <ScreenSky />
        <View style={s.header}>
          <Text style={s.h1} accessibilityRole="header">
            Apps to pause
          </Text>
          <Text style={s.p}>They pause during each prayer window. Phone, messages and settings always stay open.</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search apps"
            placeholderTextColor={theme.colors.textFaint}
            style={s.search}
            accessibilityLabel="Search apps"
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
          />
        </View>

        {apps === null ? (
          <View style={s.center}>
            <ActivityIndicator color={theme.colors.text} accessibilityLabel="Loading your apps" />
          </View>
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(a) => a.packageName}
            contentContainerStyle={s.list}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={14}
            ListEmptyComponent={
              <Text style={[s.p, { textAlign: "center", marginTop: 24 }]}>
                {failed ? "Couldn't load your apps. Close and try again." : query ? "No apps match." : "No apps to show."}
              </Text>
            }
            renderItem={({ item }) => (
              <AppRow app={item} checked={chosen.has(item.packageName)} onToggle={() => setSelected((sel) => toggleSelection(sel, item.packageName))} />
            )}
          />
        )}

        <View style={s.footer}>
          <GradientButton label={`Save · ${selectionLabel(selected.length)}`} onPress={save} style={s.btn} />
          <GlassButton label="Cancel" onPress={onClose} style={s.btn} />
        </View>
      </View>
    </Modal>
  );
}

function AppRow({ app, checked, onToggle }: { app: InstalledApp; checked: boolean; onToggle: () => void }) {
  const { accent } = useTone();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={app.label}
      accessibilityHint={checked ? "Will pause at prayer time. Tap to keep it open." : "Tap to pause it at prayer time."}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: theme.colors.surface2 }]}
    >
      {app.icon ? (
        <Image source={{ uri: `data:image/png;base64,${app.icon}` }} style={s.icon} accessibilityIgnoresInvertColors />
      ) : (
        <View style={[s.icon, s.iconFallback]}>
          <Text style={s.iconLetter}>{app.label.slice(0, 1).toUpperCase()}</Text>
        </View>
      )}
      <Text style={s.label} numberOfLines={1}>
        {app.label}
      </Text>
      <View style={[s.box, checked && { backgroundColor: accent, borderColor: accent }]}>
        {checked && <Text style={s.tick}>✓</Text>}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  header: { ...theme.column, paddingHorizontal: 20, paddingTop: 64, gap: 8 },
  h1: { fontFamily: fonts.display, fontSize: 30, color: theme.colors.text },
  p: { color: theme.colors.textDim, fontSize: 14, lineHeight: 20 },
  search: {
    marginTop: 6,
    minHeight: 48,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.field,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    color: theme.colors.text,
    paddingHorizontal: 16,
    fontSize: 16,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { ...theme.column, paddingHorizontal: 12, paddingVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 56, paddingHorizontal: 8, borderRadius: theme.radius.sm },
  icon: { width: 36, height: 36, borderRadius: 9 },
  iconFallback: { backgroundColor: theme.colors.surface2, alignItems: "center", justifyContent: "center" },
  iconLetter: { color: theme.colors.text, fontWeight: "700" },
  label: { flex: 1, color: theme.colors.text, fontSize: 16 },
  box: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: theme.colors.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  tick: { color: theme.colors.bg, fontWeight: "900", fontSize: 15 },
  footer: { ...theme.column, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 34, gap: 10 },
  btn: { minHeight: 48 },
});
