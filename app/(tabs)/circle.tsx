import { useEffect, useState, useCallback, useRef } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView, TextInput, Alert, Share } from "react-native";
import { theme } from "@/lib/theme";
import { MARKS, PRAYER_LABEL } from "@/lib/skin";
import { TilePattern, Eyebrow, fonts } from "@/lib/ui";
import { supabase } from "@/lib/supabase";
import {
  Circle,
  LeaderRow,
  FeedItem,
  myCircles,
  createCircle,
  joinByCode,
  leaderboard,
  getFeed,
  subscribeFeed,
  nudge,
} from "@/features/circle/circle";

/** Days the whole circle needs to pray on time for this week's challenge. */
const CHALLENGE_NEED = 5;
const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

type Reaction = "ameen" | "masha";
const REACTION_AR: Record<Reaction, string> = { ameen: "آمين", masha: "ما شاء الله" };

/** Stable mark color per member so avatars don't shuffle between renders. */
function colorFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return MARKS[h % (MARKS.length - 1)]; // skip the white mark for avatars
}

function feedText(f: FeedItem): string {
  const p = f.payload as Record<string, any>;
  const prayer = typeof p.prayer === "string" ? PRAYER_LABEL[p.prayer as keyof typeof PRAYER_LABEL] ?? p.prayer : "";
  switch (f.kind) {
    case "prayed_on_time":
      return `prayed ${prayer} on time${p.verified ? ", verified" : ""}`;
    case "prayed_late":
      return `prayed ${prayer} late`;
    case "streak_milestone":
      return `hit a ${p.days}-day streak`;
    case "join":
      return "joined the circle";
    case "nudge":
      return `sent ${p.to} a gentle nudge`;
    default:
      return f.kind.replace(/_/g, " ");
  }
}

/** Milestones earn MashaAllah; everything worth a du'a earns Ameen. */
function reactionFor(kind: string): Reaction | null {
  if (kind === "streak_milestone" || kind === "prayed_on_time" || kind === "prayed_late") return "masha";
  if (kind === "dua_request") return "ameen";
  return null;
}

function weekStart(d = new Date()): Date {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  s.setDate(s.getDate() - s.getDay()); // resets Sunday
  return s;
}

export default function CircleTab() {
  const [circles, setCircles] = useState<Circle[]>([]);
  const [active, setActive] = useState<Circle | null>(null);
  const [board, setBoard] = useState<LeaderRow[]>([]);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [reacted, setReacted] = useState<Record<string, boolean>>({});
  const [nudged, setNudged] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();

  const flash = (msg: string) => {
    clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  };

  const refresh = useCallback(async () => {
    const cs = await myCircles().catch(() => []);
    setCircles(cs);
    setActive((a) => a ?? cs[0] ?? null);
  }, []);

  useEffect(() => {
    refresh();
    supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null));
    return () => clearTimeout(toastTimer.current);
  }, [refresh]);

  useEffect(() => {
    if (!active) return;
    leaderboard(active.id).then(setBoard).catch(() => {});
    getFeed(active.id, 200).then(setFeed).catch(() => {});
    const sub = subscribeFeed(active.id, (item) => setFeed((f) => [item, ...f]));
    return () => {
      sub.unsubscribe();
    };
  }, [active]);

  const create = async () => {
    if (!name.trim()) return;
    try {
      const c = await createCircle(name.trim());
      setName("");
      setActive(c);
      refresh();
    } catch (e: any) {
      Alert.alert("Error", e.message);
    }
  };
  const join = async () => {
    try {
      const c = await joinByCode(code.trim());
      setCode("");
      setActive(c);
      refresh();
    } catch (e: any) {
      Alert.alert("Couldn't join", e.message);
    }
  };

  const shareCode = () => {
    if (!active) return;
    Share.share({
      message: `Join my Prayer Circle "${active.name}" on MuslimProMax. Invite code: ${active.invite_code}`,
    }).catch(() => {});
  };

  const sendNudge = async (row: LeaderRow) => {
    if (!active || nudged[row.user_id]) return;
    try {
      await nudge(active.id, row.display_name ?? row.username);
      setNudged((n) => ({ ...n, [row.user_id]: true }));
      flash(`Gentle nudge sent to ${row.display_name ?? row.username}`);
    } catch (e: any) {
      Alert.alert("Couldn't nudge", e.message);
    }
  };

  /* ---------------------------------------------------------- empty state */
  if (!circles.length) {
    return (
      <ScrollView style={s.wrap} contentContainerStyle={s.content}>
        <Text style={s.h1}>Prayer Circle</Text>
        <Text style={s.p}>
          Pray together, stay accountable. Start a circle with family or friends, or join one with a code.
        </Text>
        <View style={[s.card, { gap: 10 }]}>
          <Text style={s.cardTitle}>Start a circle</Text>
          <TextInput
            style={s.input}
            placeholder="Circle name"
            placeholderTextColor="rgba(242,246,244,0.4)"
            value={name}
            onChangeText={setName}
            accessibilityLabel="Circle name"
          />
          <Pressable style={s.btn} onPress={create} accessibilityRole="button">
            <Text style={s.btnText}>Create circle</Text>
          </Pressable>
        </View>
        <View style={[s.card, { gap: 10 }]}>
          <Text style={s.cardTitle}>Join with a code</Text>
          <TextInput
            style={[s.input, { letterSpacing: 3 }]}
            placeholder="6-letter invite code"
            autoCapitalize="characters"
            placeholderTextColor="rgba(242,246,244,0.4)"
            value={code}
            onChangeText={setCode}
            accessibilityLabel="Invite code"
          />
          <Pressable style={[s.btn, s.btnGhost]} onPress={join} accessibilityRole="button">
            <Text style={[s.btnText, { color: theme.colors.text }]}>Join circle</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  /* ------------------------------------------- weekly challenge, from feed */
  // A day counts when anyone in the circle logged an on-time prayer.
  const start = weekStart();
  const todayIdx = new Date().getDay();
  const litDays = new Set<number>();
  for (const f of feed) {
    if (f.kind !== "prayed_on_time") continue;
    const t = new Date(f.created_at);
    if (t >= start) litDays.add(t.getDay());
  }
  const chDone = litDays.size;
  const chNote =
    chDone >= CHALLENGE_NEED
      ? "Challenge complete. MashaAllah, the circle kept the light this week."
      : `${CHALLENGE_NEED - chDone} more ${CHALLENGE_NEED - chDone === 1 ? "day" : "days"} and the whole circle completes the week.`;
  const daysLeft = 7 - todayIdx;

  return (
    <View style={s.wrap}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.between}>
          <Text style={s.h1}>Circle</Text>
          {active && (
            <Pressable
              onPress={shareCode}
              accessibilityRole="button"
              accessibilityLabel={`Share invite code ${active.invite_code}`}
              style={{ alignItems: "flex-end" }}
            >
              <Text style={s.codeLabel}>Invite code</Text>
              <Text style={s.code}>{active.invite_code}</Text>
            </Pressable>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {circles.map((c) => {
            const on = active?.id === c.id;
            return (
              <Pressable
                key={c.id}
                onPress={() => setActive(c)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[s.tab, { backgroundColor: on ? theme.colors.primary : theme.colors.surface2 }]}
              >
                <Text style={[s.tabText, { color: on ? theme.colors.bg : theme.colors.text }]}>{c.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* This week's challenge */}
        <View style={s.challenge}>
          <TilePattern opacity={0.16} />
          <View style={s.between}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.chEyebrow}>This week's challenge</Text>
              <Text style={s.chTitle}>Pray on time together</Text>
              <Text style={s.chSub}>Someone on time, {CHALLENGE_NEED} of 7 days</Text>
            </View>
            <Text style={s.chScore}>
              {chDone}/{CHALLENGE_NEED}
            </Text>
          </View>
          <View style={s.days}>
            {DAY_LETTERS.map((l, i) => {
              const done = litDays.has(i);
              const isToday = i === todayIdx;
              const missed = !done && i < todayIdx;
              return (
                <View key={i} style={s.dayCol}>
                  <View
                    style={[
                      s.dayCell,
                      {
                        backgroundColor: done
                          ? theme.colors.primary
                          : missed
                            ? "rgba(226,114,91,0.35)"
                            : "rgba(242,246,244,0.06)",
                        borderColor: isToday && !done ? "rgba(230,193,120,0.7)" : "transparent",
                      },
                    ]}
                  />
                  <Text style={[s.dayLetter, { color: isToday ? theme.colors.gold : "rgba(242,246,244,0.6)" }]}>
                    {l}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text style={s.chNote}>{chNote}</Text>
        </View>

        {/* Leaderboard */}
        <View style={[s.between, { alignItems: "baseline" }]}>
          <Eyebrow>Leaderboard</Eyebrow>
          <Text style={s.faint}>
            Resets Sunday · {daysLeft}d
          </Text>
        </View>
        <View style={s.board}>
          {board.map((r, i) => {
            const isMe = r.user_id === me;
            const first = i === 0;
            return (
              <View key={r.user_id} style={[s.boardRow, i === board.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={[s.medal, { backgroundColor: first ? "#E0BA77" : theme.colors.surface2 }]}>
                  <Text style={[s.medalText, { color: first ? theme.colors.bg : theme.colors.text }]}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      s.boardName,
                      { fontWeight: isMe ? "800" : "600", color: isMe ? theme.colors.primary : theme.colors.text },
                    ]}
                  >
                    {isMe ? "You" : r.display_name ?? r.username}
                  </Text>
                  <Text style={s.boardStreak}>{r.current_streak}-day streak</Text>
                </View>
                {!isMe && (
                  <Pressable
                    onPress={() => sendNudge(r)}
                    accessibilityRole="button"
                    accessibilityLabel={`Nudge ${r.display_name ?? r.username}`}
                    style={[s.nudge, nudged[r.user_id] && { backgroundColor: "transparent" }]}
                  >
                    <Text style={[s.nudgeText, nudged[r.user_id] && { color: "rgba(242,246,244,0.5)" }]}>
                      {nudged[r.user_id] ? "Nudged" : "Nudge"}
                    </Text>
                  </Pressable>
                )}
                <Text style={s.pts}>{r.noor_score}</Text>
              </View>
            );
          })}
        </View>

        {/* Activity */}
        <Eyebrow>Activity</Eyebrow>
        <View style={{ gap: 10 }}>
          {feed.length === 0 && <Text style={s.faint}>Quiet so far. Log a prayer and your circle will see it.</Text>}
          {feed.slice(0, 30).map((f) => {
            const who = f.user_id === me ? "You" : f.profiles?.display_name ?? f.profiles?.username ?? "Someone";
            const r = reactionFor(f.kind);
            const on = !!reacted[f.id];
            return (
              <View key={f.id} style={s.feedRow}>
                <View style={[s.feedAvatar, { backgroundColor: colorFor(f.user_id) }]}>
                  <Text style={s.feedInitial}>{who[0].toUpperCase()}</Text>
                </View>
                <Text style={s.feedText}>
                  <Text style={{ fontWeight: "700", color: theme.colors.text }}>{who}</Text> {feedText(f)}
                </Text>
                {r && f.user_id !== me && (
                  <Pressable
                    onPress={() => setReacted((m) => ({ ...m, [f.id]: !m[f.id] }))}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={r === "ameen" ? "Ameen" : "MashaAllah"}
                    style={[s.react, { backgroundColor: on ? theme.colors.primary : "rgba(230,193,120,0.12)" }]}
                  >
                    <Text style={[s.reactText, { color: on ? theme.colors.bg : theme.colors.gold }]}>
                      {REACTION_AR[r]}
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>

      {toast && (
        <View style={s.toastWrap} pointerEvents="none">
          <Text style={s.toast}>{toast}</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  content: { paddingHorizontal: 20, paddingTop: 62, paddingBottom: 120, gap: 14 },
  h1: { fontFamily: fonts.display, fontSize: 32, color: theme.colors.text },
  p: { color: "rgba(242,246,244,0.7)", fontSize: 14, lineHeight: 20 },
  faint: { fontSize: 12, color: "rgba(242,246,244,0.55)" },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },

  card: { backgroundColor: theme.colors.surface, borderRadius: 24, padding: 16 },
  cardTitle: { fontWeight: "700", color: theme.colors.text, fontSize: 16 },
  input: {
    backgroundColor: theme.colors.bg,
    color: theme.colors.text,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.colors.surface2,
    padding: 14,
    fontSize: 16,
  },
  btn: { backgroundColor: theme.colors.primary, borderRadius: 999, padding: 14, alignItems: "center" },
  btnGhost: { backgroundColor: theme.colors.surface2 },
  btnText: { color: theme.colors.bg, fontWeight: "700" },

  codeLabel: { fontSize: 11, color: "rgba(242,246,244,0.55)" },
  code: { fontWeight: "800", letterSpacing: 3, color: theme.colors.gold },
  tab: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  tabText: { fontWeight: "600", fontSize: 14 },

  challenge: {
    overflow: "hidden",
    borderRadius: 26,
    padding: 18,
    gap: 12,
    backgroundColor: "#173A31",
    borderWidth: 1,
    borderColor: "rgba(230,193,120,0.25)",
  },
  chEyebrow: { fontSize: 12, textTransform: "uppercase", letterSpacing: 1, color: theme.colors.gold },
  chTitle: { fontFamily: fonts.display, fontSize: 24, color: theme.colors.text },
  chSub: { fontSize: 13, color: "rgba(242,246,244,0.72)" },
  chScore: { fontFamily: fonts.display, fontSize: 28, color: theme.colors.gold },
  days: { flexDirection: "row", gap: 6 },
  dayCol: { flex: 1, alignItems: "center", gap: 4 },
  dayCell: { height: 28, width: "100%", borderRadius: 8, borderWidth: 1.5, borderStyle: "dashed" },
  dayLetter: { fontSize: 11, fontWeight: "700" },
  chNote: { fontSize: 13, color: "rgba(242,246,244,0.82)" },

  board: { backgroundColor: theme.colors.surface, borderRadius: 22, paddingVertical: 4, paddingHorizontal: 14 },
  boardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surface2,
  },
  medal: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  medalText: { fontWeight: "800", fontSize: 13 },
  boardName: { fontSize: 15 },
  boardStreak: { fontSize: 12, color: "rgba(242,246,244,0.55)" },
  pts: { fontFamily: fonts.display, fontSize: 18, width: 44, textAlign: "right", color: theme.colors.text },
  nudge: { backgroundColor: theme.colors.surface2, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  nudgeText: { fontSize: 13, fontWeight: "600", color: theme.colors.text },

  feedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: theme.colors.surface,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  feedAvatar: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  feedInitial: { color: theme.colors.bg, fontWeight: "800", fontSize: 12 },
  feedText: { flex: 1, fontSize: 14, lineHeight: 19, color: "rgba(242,246,244,0.82)" },
  react: { borderRadius: 999, paddingVertical: 3, paddingHorizontal: 12 },
  reactText: { fontSize: 15 },

  toastWrap: { position: "absolute", left: 24, right: 24, bottom: 104, alignItems: "center" },
  toast: {
    backgroundColor: theme.colors.text,
    color: theme.colors.bg,
    fontWeight: "600",
    fontSize: 14,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 999,
    overflow: "hidden",
    textAlign: "center",
  },
});
