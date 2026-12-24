import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { useTopPad } from "@/lib/insets";
import { View, Text, StyleSheet, ScrollView, Pressable } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { theme } from "@/lib/theme";
import { useTone } from "@/lib/tone";
import { MARKS, PRAYER_LABEL } from "@/lib/skin";
import { Eyebrow, Icon, fonts } from "@/lib/ui";
import Animated, { FadeInDown, FadeOutDown, ZoomIn } from "react-native-reanimated";
import { ScreenSky } from "@/lib/KaabaSky";
import { GlassCard } from "@/lib/glass";
import { Sheet } from "@/lib/Sheet";
import { Appear, PressableScale, haptic } from "@/lib/motion";
import { supabase } from "@/lib/supabase";
import {
  Circle,
  LeaderRow,
  FeedItem,
  myCircles,
  leaderboard,
  getFeed,
  subscribeFeed,
  nudge,
  ReactionKind,
  ReactionRow,
  tallyReactions,
  getReactions,
  addReaction,
  removeReaction,
  subscribeReactions,
} from "@/features/circle/circle";
import { ArtClock, ArtIcon } from "@/features/tools/ArtTile";
import { AddCircle } from "@/features/circle/AddCircle";
import { InviteSheet } from "@/features/circle/InviteSheet";
import { MemberSheet, Member } from "@/features/circle/MemberSheet";
import { CircleOptions } from "@/features/circle/CircleOptions";
import { myHidden } from "@/features/circle/safety";

/** Days the whole circle needs to pray on time for this week's challenge. */
const CHALLENGE_NEED = 5;
/** Feed posts rendered (and fetched reactions for). */
const FEED_SHOWN = 30;
const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

type Reaction = ReactionKind;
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
    case "dua_request":
      return typeof p.text === "string" && p.text ? `asked for du'a: “${p.text}”` : "asked for du'a";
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
  const topPad = useTopPad(64);
  const tone = useTone();
  const [circles, setCircles] = useState<Circle[]>([]);
  const [active, setActive] = useState<Circle | null>(null);
  const [board, setBoard] = useState<LeaderRow[]>([]);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [options, setOptions] = useState(false);
  const [member, setMember] = useState<Member | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const { id: openId } = useLocalSearchParams<{ id?: string }>();
  const [reactions, setReactions] = useState<ReactionRow[]>([]);
  const [nudged, setNudged] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flash = (msg: string) => {
    clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  };

  const refresh = useCallback(async () => {
    const cs = await myCircles().catch(() => []);
    setCircles(cs);
    setActive((a) => cs.find((c) => c.id === openId) ?? cs.find((c) => c.id === a?.id) ?? cs[0] ?? null);
    setLoaded(true);
  }, [openId]);

  useEffect(() => {
    refresh();
    myHidden().then(setHidden);
    supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null));
    return () => clearTimeout(toastTimer.current);
  }, [refresh]);

  useEffect(() => {
    if (!active) return;
    let alive = true;
    setReactions([]);
    leaderboard(active.id).then(setBoard).catch(() => {});
    getFeed(active.id, 200)
      .then(async (items) => {
        if (!alive) return;
        setFeed(items);
        // Only the posts we render need counts.
        const rows = await getReactions(active.id, items.slice(0, FEED_SHOWN).map((f) => f.id));
        if (alive) setReactions(rows);
      })
      .catch(() => {});
    const sub = subscribeFeed(active.id, (item) => setFeed((f) => [item, ...f]));
    const rsub = subscribeReactions(active.id, (row) =>
      setReactions((rs) => (rs.some((r) => r.feed_id === row.feed_id && r.user_id === row.user_id) ? rs : [...rs, row]))
    );
    return () => {
      alive = false;
      sub.unsubscribe();
      rsub.unsubscribe();
    };
  }, [active]);

  const tally = useMemo(() => tallyReactions(reactions, me), [reactions, me]);

  const toggleReaction = async (f: FeedItem, kind: Reaction) => {
    if (!active || !me) return;
    const mine = !!tally[f.id]?.mine;
    const without = (rs: ReactionRow[]) => rs.filter((r) => !(r.feed_id === f.id && r.user_id === me));
    // Optimistic, then reconcile on failure.
    setReactions((rs) => (mine ? without(rs) : [...without(rs), { feed_id: f.id, user_id: me, kind }]));
    try {
      mine ? await removeReaction(f.id) : await addReaction(active.id, f.id, kind);
    } catch (e: any) {
      setReactions((rs) => (mine ? [...without(rs), { feed_id: f.id, user_id: me, kind }] : without(rs)));
      const missing = e?.code === "42P01" || e?.code === "PGRST205";
      flash(missing ? "Reactions need the latest database update" : "Couldn't save your reaction");
    }
  };

  const added = (c: Circle) => {
    setAdding(false);
    setCircles((cs) => [c, ...cs.filter((x) => x.id !== c.id)]);
    setActive(c);
    flash(`You're in ${c.name}`);
  };

  const left = () => {
    const rest = circles.filter((c) => c.id !== active?.id);
    setOptions(false);
    flash(`You left ${active?.name}`);
    setCircles(rest);
    setActive(rest[0] ?? null);
    setBoard([]);
    setFeed([]);
  };
  const people = board.filter((r) => !hidden.includes(r.user_id));
  const posts = feed.filter((f) => !hidden.includes(f.user_id));

  const sendNudge = async (row: LeaderRow) => {
    if (!active || nudged[row.user_id]) return;
    try {
      await nudge(active.id, row.display_name ?? row.username);
      setNudged((n) => ({ ...n, [row.user_id]: true }));
      flash(`Gentle nudge sent to ${row.display_name ?? row.username}`);
    } catch {
      flash("Couldn't send the nudge. Try again.");
    }
  };

  /* ---------------------------------------------------------- empty state */
  if (!loaded) {
    return (
      <View style={s.wrap}>
        <ScreenSky />
      </View>
    );
  }
  if (!circles.length) {
    return (
      <View style={s.wrap}>
      <ScreenSky />
      <ScrollView contentContainerStyle={[s.content, { paddingTop: topPad }]} keyboardShouldPersistTaps="handled">
        <Appear i={0}>
          <ArtClock>
            <ArtIcon id="circle" size={84} />
          </ArtClock>
        </Appear>
        <Text style={s.h1}>Prayer Circle</Text>
        <Text style={s.p}>
          Pray together, stay accountable. Start a circle with family or friends, or join one with an invite.
        </Text>
        <AddCircle onAdded={added} />
      </ScrollView>
      </View>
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
      <ScreenSky />
      <ScrollView contentContainerStyle={[s.content, { paddingTop: topPad }]} showsVerticalScrollIndicator={false}>
        <Appear i={0}>
        <View style={[s.between, { gap: 12 }]}>
          <ArtClock>
            <ArtIcon id="circle" size={52} />
          </ArtClock>
          <View style={{ flex: 1 }}>
            <Text style={s.kicker}>PRAYER CIRCLE</Text>
            <Text style={s.h1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {active?.name ?? "Circle"}
            </Text>
          </View>
          {active && (
            <PressableScale
              onPress={() => setInviting(true)}
              accessibilityRole="button"
              accessibilityLabel={`Invite people, code ${active.invite_code}`}
            >
              <GlassCard radius={18} style={s.codeChip} tint="rgba(244,205,126,0.08)">
                <Text style={s.codeLabel}>INVITE</Text>
                <Text style={s.code}>{active.invite_code}</Text>
              </GlassCard>
            </PressableScale>
          )}
        </View>
        </Appear>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {circles.length > 1 && circles.map((c) => {
            const on = active?.id === c.id;
            return (
              <PressableScale
                key={c.id}
                onPress={() => setActive(c)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[s.tab, on ? { backgroundColor: tone.accent } : s.tabOff]}
              >
                <Text style={[s.tabText, { color: on ? theme.colors.bg : theme.colors.text }]}>{c.name}</Text>
              </PressableScale>
            );
          })}
          <PressableScale onPress={() => setOptions(true)} accessibilityRole="button" style={[s.tab, s.tabOff]}>
            <Text style={[s.tabText, { color: theme.colors.text }]}>Circle options</Text>
          </PressableScale>
          <PressableScale onPress={() => setAdding(true)} accessibilityRole="button" style={[s.tab, s.tabOff]}>
            <Text style={[s.tabText, { color: tone.accent }]}>+ Join or create another</Text>
          </PressableScale>
        </ScrollView>

        {/* This week's challenge */}
        <Appear i={1}>
        <GlassCard style={s.challenge} tint="rgba(244,205,126,0.08)">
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
                  <Animated.View
                    entering={done ? ZoomIn.delay(300 + i * 60).springify().damping(12) : undefined}
                    style={[
                      s.dayCell,
                      {
                        backgroundColor: done
                          ? theme.colors.primary
                          : missed
                            ? "rgba(226,114,91,0.35)"
                            : "rgba(245,247,255,0.06)",
                        borderColor: isToday && !done ? "rgba(244,205,126,0.7)" : "transparent",
                      },
                    ]}
                  >
                    {done && <Text style={s.dayCheck}>✓</Text>}
                  </Animated.View>
                  <Text style={[s.dayLetter, { color: isToday ? theme.colors.gold : "rgba(245,247,255,0.6)" }]}>
                    {l}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text style={s.chNote}>{chNote}</Text>
        </GlassCard>
        </Appear>

        {/* Leaderboard */}
        <View style={[s.between, { alignItems: "baseline" }]}>
          <Eyebrow>Leaderboard</Eyebrow>
          <Text style={s.faint}>
            Resets Sunday · {daysLeft}d
          </Text>
        </View>
        <GlassCard padded={false} style={s.board}>
          {people.map((r, i) => {
            const isMe = r.user_id === me;
            const first = i === 0;
            return (
              <View key={r.user_id} style={[s.boardRow, i === people.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={[s.medal, { backgroundColor: first ? theme.colors.gold : i === 1 ? "#C9D3E6" : i === 2 ? "#D9A47A" : "rgba(255,255,255,0.1)" }]}>
                  <Text style={[s.medalText, { color: i < 3 ? theme.colors.bg : theme.colors.text }]}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      s.boardName,
                      { fontWeight: isMe ? "800" : "600", color: isMe ? tone.accent : theme.colors.text },
                    ]}
                  >
                    {isMe ? "You" : r.display_name ?? r.username}
                  </Text>
                  <Text style={s.boardStreak}>{r.current_streak}-day streak</Text>
                </View>
                {!isMe && (
                  <PressableScale
                    scaleTo={0.9}
                    onPress={() => sendNudge(r)}
                    accessibilityRole="button"
                    accessibilityLabel={`Nudge ${r.display_name ?? r.username}`}
                    style={[s.nudge, nudged[r.user_id] && { backgroundColor: "transparent" }]}
                  >
                    <Text style={[s.nudgeText, nudged[r.user_id] && { color: "rgba(245,247,255,0.6)" }]}>
                      {nudged[r.user_id] ? "Nudged ✓" : "Nudge"}
                    </Text>
                  </PressableScale>
                )}
                <Text style={s.pts}>{r.noor_score}</Text>
                {isMe ? (
                  <View style={s.dots} />
                ) : (
                  <Pressable
                    onPress={() => setMember({ id: r.user_id, name: r.display_name ?? r.username })}
                    hitSlop={{ top: 12, bottom: 12, left: 4, right: 12 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Hide or report ${r.display_name ?? r.username}`}
                    style={s.dots}
                  >
                    {[0, 1, 2].map((d) => (
                      <View key={d} style={s.dot} />
                    ))}
                  </Pressable>
                )}
              </View>
            );
          })}
        </GlassCard>

        {/* Activity */}
        <Eyebrow>Activity</Eyebrow>
        <View style={{ gap: 10 }}>
          {posts.length === 0 && <Text style={s.faint}>Quiet so far. Log a prayer and your circle will see it.</Text>}
          {posts.slice(0, FEED_SHOWN).map((f, idx) => {
            const who = f.user_id === me ? "You" : f.profiles?.display_name ?? f.profiles?.username ?? "Someone";
            const r = reactionFor(f.kind);
            const t = tally[f.id];
            const on = !!t?.mine;
            const mineOwn = f.user_id === me;
            return (
              <Appear key={f.id} i={Math.min(idx, 8)}>
              <GlassCard radius={20} style={s.feedRow}>
                <View style={[s.feedAvatar, { backgroundColor: colorFor(f.user_id) }]}>
                  <Text style={s.feedInitial}>{who[0].toUpperCase()}</Text>
                </View>
                <Text style={s.feedText}>
                  <Text style={{ fontWeight: "700", color: theme.colors.text }}>{who}</Text> {feedText(f)}
                </Text>
                {r && mineOwn && !!t?.count && (
                  <View
                    style={[s.react, { backgroundColor: "rgba(244,205,126,0.12)" }]}
                    accessible
                    accessibilityLabel={`${t.count} ${r === "ameen" ? "Ameen" : "MashaAllah"} from your circle`}
                  >
                    <Text style={[s.reactText, { color: theme.colors.gold }]}>
                      {REACTION_AR[r]} · {t.count}
                    </Text>
                  </View>
                )}
                {r && !mineOwn && (
                  <PressableScale
                    scaleTo={0.84}
                    feedback={on ? "selection" : "light"}
                    onPress={() => toggleReaction(f, r)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${r === "ameen" ? "Ameen" : "MashaAllah"}${t?.count ? `, ${t.count}` : ""}`}
                    style={[s.react, { backgroundColor: on ? tone.accent : "rgba(244,205,126,0.12)" }]}
                  >
                    <Animated.Text
                      key={on ? "on" : "off"}
                      entering={on ? ZoomIn.springify().damping(9) : undefined}
                      style={[s.reactText, { color: on ? theme.colors.bg : theme.colors.gold }]}
                    >
                      {REACTION_AR[r]}
                      {t?.count ? ` · ${t.count}` : ""}
                    </Animated.Text>
                  </PressableScale>
                )}
              </GlassCard>
              </Appear>
            );
          })}
        </View>
      </ScrollView>

      {active && <InviteSheet circle={active} visible={inviting} onClose={() => setInviting(false)} />}
      {active && (
        <MemberSheet
          circleId={active.id}
          member={member}
          onClose={() => setMember(null)}
          onDone={(message, nowHidden) => {
            if (nowHidden && member) setHidden((h) => [...h, member.id]);
            setMember(null);
            flash(message);
          }}
        />
      )}
      {active && (
        <CircleOptions
          circle={active}
          mine={active.owner_id === me}
          others={board.filter((r) => r.user_id !== me).length}
          hidden={board.filter((r) => hidden.includes(r.user_id)).map((r) => ({ id: r.user_id, name: r.display_name ?? r.username }))}
          visible={options}
          onClose={() => setOptions(false)}
          onUnhide={(id) => setHidden((h) => h.filter((x) => x !== id))}
          onLeft={left}
        />
      )}
      <Sheet visible={adding} title="Add a circle" onClose={() => setAdding(false)}>
        <AddCircle onAdded={added} />
      </Sheet>

      {toast && (
        <Animated.View entering={FadeInDown.springify().damping(16)} exiting={FadeOutDown.duration(200)} style={s.toastWrap} pointerEvents="none">
          <GlassCard radius={999} style={{ paddingVertical: 12, paddingHorizontal: 18 }} tint="rgba(255,255,255,0.12)">
            <Text style={s.toast}>{toast}</Text>
          </GlassCard>
        </Animated.View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  content: { ...theme.column, paddingHorizontal: 18, paddingTop: 64, paddingBottom: 130, gap: 14 },
  kicker: { fontSize: 11.5, fontWeight: "700", letterSpacing: 1.6, color: theme.colors.gold },
  h1: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, color: theme.colors.text },
  p: { color: "rgba(245,247,255,0.7)", fontSize: 14, lineHeight: 20 },
  faint: { fontSize: 12, color: "rgba(245,247,255,0.55)" },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },

  codeChip: { paddingVertical: 8, paddingHorizontal: 14, alignItems: "center", borderColor: "rgba(244,205,126,0.35)" },
  codeLabel: { fontSize: 11, fontWeight: "800", letterSpacing: 1.2, color: "rgba(244,205,126,0.9)" },
  code: { fontWeight: "800", letterSpacing: 3, color: theme.colors.gold, fontSize: 16 },
  tab: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
  tabOff: { backgroundColor: "rgba(255,255,255,0.07)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  tabText: { fontWeight: "600", fontSize: 14 },

  challenge: {
    padding: 18,
    gap: 12,
    borderColor: "rgba(244,205,126,0.35)",
  },
  chEyebrow: { fontSize: 12, textTransform: "uppercase", letterSpacing: 1, color: theme.colors.gold },
  chTitle: { fontFamily: fonts.display, fontSize: 24, color: theme.colors.text },
  chSub: { fontSize: 13, color: "rgba(245,247,255,0.72)" },
  chScore: { fontFamily: fonts.display, fontSize: 28, color: theme.colors.gold },
  days: { flexDirection: "row", gap: 6 },
  dayCol: { flex: 1, alignItems: "center", gap: 4 },
  dayCell: { height: 32, width: "100%", borderRadius: 10, borderWidth: 1.5, borderStyle: "dashed", alignItems: "center", justifyContent: "center" },
  dayCheck: { color: theme.colors.bg, fontWeight: "900", fontSize: 13 },
  dayLetter: { fontSize: 11, fontWeight: "700" },
  chNote: { fontSize: 13, color: "rgba(245,247,255,0.82)" },

  board: { paddingVertical: 4, paddingHorizontal: 14 },
  boardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.1)",
  },
  medal: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  medalText: { fontWeight: "800", fontSize: 13 },
  boardName: { fontSize: 15 },
  boardStreak: { fontSize: 12, color: "rgba(245,247,255,0.55)" },
  dots: { width: 14, height: 28, alignItems: "center", justifyContent: "center", gap: 3 },
  dot: { width: 3.5, height: 3.5, borderRadius: 2, backgroundColor: "rgba(245,247,255,0.6)" },
  pts: { fontFamily: fonts.display, fontSize: 18, width: 34, textAlign: "right", color: theme.colors.text },
  nudge: { backgroundColor: theme.colors.surface2, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  nudgeText: { fontSize: 13, fontWeight: "600", color: theme.colors.text },

  feedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  feedAvatar: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  feedInitial: { color: theme.colors.bg, fontWeight: "800", fontSize: 12 },
  feedText: { flex: 1, fontSize: 14, lineHeight: 19, color: "rgba(245,247,255,0.82)" },
  react: { borderRadius: 999, paddingVertical: 4, paddingHorizontal: 12, borderWidth: 1, borderColor: "rgba(244,205,126,0.3)" },
  reactText: { fontSize: 15 },

  toastWrap: { position: "absolute", left: 24, right: 24, bottom: 120, alignItems: "center" },
  toast: { color: theme.colors.text, fontWeight: "600", fontSize: 14, textAlign: "center" },
});
