import { useEffect, useState } from "react";
import { Alert, Linking, Platform, StyleSheet, Text } from "react-native";
import { GradientButton } from "./glass";
import { Sheet } from "./Sheet";
import { theme } from "./theme";

type Notice = { title: string; body: string };
let show: ((n: Notice) => void) | null = null;

/** Tells the person something. On the web Alert.alert does nothing, so a sheet says it there. */
export function notice(title: string, body: string) {
  if (Platform.OS === "web") show?.({ title, body });
  else Alert.alert(title, body);
}

/** How to switch location on after saying no, since neither browsers nor phones ask twice. */
export function locationHelp() {
  if (Platform.OS === "web") {
    notice(
      "Your location is off",
      "This browser isn't sharing your location with MuslimProMax. Tap the icon beside the address bar, set Location to Allow, then try again."
    );
  } else {
    Alert.alert("Your location is off", "Turn on Location for MuslimProMax in your phone's settings, then come back.", [
      { text: "Not now", style: "cancel" },
      { text: "Open settings", onPress: () => Linking.openSettings() },
    ]);
  }
}

/** Shows web notices. Sits once, in the root layout. */
export function NoticeHost() {
  const [n, setN] = useState<Notice | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    show = (next) => {
      setN(next);
      setOpen(true);
    };
    return () => {
      show = null;
    };
  }, []);
  if (Platform.OS !== "web") return null;
  return (
    <Sheet visible={open} title={n?.title ?? ""} onClose={() => setOpen(false)}>
      <Text style={s.body}>{n?.body}</Text>
      <GradientButton label="OK" onPress={() => setOpen(false)} />
    </Sheet>
  );
}

const s = StyleSheet.create({ body: { color: theme.colors.textDim, fontSize: 15, lineHeight: 22, marginBottom: 6 } });
