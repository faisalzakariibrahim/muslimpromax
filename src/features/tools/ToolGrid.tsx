import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityActionEvent, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { haptic } from "@/lib/motion";
import { theme } from "@/lib/theme";
import { ART, ArtProps, ToolId } from "./art";
import { Clock, Gloss } from "./art/kit";
import { Grid, moveTo, slotAt, slotPosition } from "./order";

export type Tool = {
  id: ToolId;
  label: string;
  /** Live detail under the name, such as the next prayer. */
  info?: string | null;
  soon?: boolean;
  onPress: () => void;
};

type Props = {
  tools: Tool[];
  order: string[];
  onReorder: (order: string[]) => void;
  editing: boolean;
  onEdit: () => void;
  /** False while the screen is hidden, so nothing animates unseen. */
  active: boolean;
  art: ArtProps;
};

const SPRING = { damping: 20, stiffness: 240, mass: 0.7 };
const LABEL_H = 44;

export function ToolGrid({ tools, order, onReorder, editing, onEdit, active, art }: Props) {
  const [width, setWidth] = useState(0);
  const cols = Math.max(3, Math.min(7, Math.floor(width / 84)));
  const cellW = width / cols;
  const icon = Math.min(92, cellW - 14);
  const grid = useMemo<Grid>(() => ({ cols, cellW, cellH: icon + LABEL_H, count: tools.length }), [cols, cellW, icon, tools.length]);

  // One clock drives every icon's moving parts.
  const still = useReducedMotion();
  const clock = useSharedValue(0);
  const ticker = useFrameCallback((f) => {
    clock.value += (f.timeSincePreviousFrame ?? 0) / 1000;
  }, false);
  useEffect(() => {
    ticker.setActive(active && !still);
  }, [ticker, active, still]);

  const live = useSharedValue(order);
  const held = useSharedValue<string | null>(null);
  useEffect(() => {
    live.value = order;
  }, [live, order]);

  // In a phone browser, stop the page from scrolling away with a held icon.
  const box = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node = box.current as unknown as HTMLElement | null;
    const stay = (e: TouchEvent) => {
      if (held.value !== null && e.cancelable) e.preventDefault();
    };
    node?.addEventListener("touchmove", stay, { passive: false });
    return () => node?.removeEventListener("touchmove", stay);
  }, [held]);

  return (
    <Clock.Provider value={clock}>
      <View ref={box} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: width ? Math.ceil(tools.length / cols) * grid.cellH : undefined }}>
        {width > 0 &&
          // Rendered in the saved order, so screen readers and the Tab key follow it.
          order.map((id) => {
            const tool = tools.find((t) => t.id === id);
            return (
              tool && (
                <Tile key={id} {...{ tool, order, onReorder, editing, onEdit, grid, icon, live, held, clock, art }} index={order.indexOf(id)} still={still} />
              )
            );
          })}
      </View>
    </Clock.Provider>
  );
}

type TileProps = Omit<Props, "tools" | "active"> & {
  tool: Tool;
  index: number;
  grid: Grid;
  icon: number;
  still: boolean;
  live: SharedValue<string[]>;
  held: SharedValue<string | null>;
  clock: SharedValue<number>;
};

function Tile({ tool, index, order, onReorder, editing, onEdit, grid, icon, still, live, held, clock, art }: TileProps) {
  const id = tool.id;
  const Art = ART[id];
  const start = slotPosition(index, grid);
  const x = useSharedValue(start.x);
  const y = useSharedValue(start.y);
  const from = useSharedValue(start);
  const lift = useSharedValue(0);
  const press = useSharedValue(0);
  const dragged = useRef(false);

  // Slide to the current slot whenever the order or the grid size changes.
  useAnimatedReaction(
    () => ({ slot: live.value.indexOf(id), mine: held.value === id }),
    ({ slot, mine }, before) => {
      if (mine || slot < 0) return;
      const to = slotPosition(slot, grid);
      const jump = still || !before;
      x.value = jump ? to.x : withSpring(to.x, SPRING);
      y.value = jump ? to.y : withSpring(to.y, SPRING);
    },
    [grid, still]
  );

  const begin = useCallback(() => {
    dragged.current = true;
    haptic("medium");
  }, []);
  const settle = useCallback(
    (next: string[]) => {
      onReorder(next);
      // Only now: switching modes mid-drag would drop the icon.
      onEdit();
      // The press that ends a drag must not also open the tool.
      setTimeout(() => (dragged.current = false), 80);
    },
    [onReorder, onEdit]
  );

  const pan = useMemo(() => {
    const g = Gesture.Pan()
      .onStart(() => {
        held.value = id;
        from.value = { x: x.value, y: y.value };
        lift.value = withTiming(1, { duration: 140 });
        scheduleOnRN(begin);
      })
      .onUpdate((e) => {
        if (held.value !== id) return;
        x.value = from.value.x + e.translationX;
        y.value = from.value.y + e.translationY;
        const slot = slotAt(x.value, y.value, grid);
        if (slot !== live.value.indexOf(id)) {
          live.value = moveTo(live.value, id, slot);
          scheduleOnRN(haptic, "selection");
        }
      })
      .onFinalize(() => {
        if (held.value !== id) return;
        held.value = null;
        lift.value = withTiming(0, { duration: 180 });
        scheduleOnRN(settle, live.value);
      });
    // The out-of-reach distance leaves the hold timer as the only way to start. Without it,
    // a scroll that passes through exactly 15 px (the library's default) picks up an icon.
    return editing ? g.minDistance(4) : g.minDistance(100_000).activateAfterLongPress(380);
  }, [editing, grid, id, begin, settle, held, from, x, y, lift, live]);

  const place = useAnimatedStyle(() => {
    const wobble = editing && !still && held.value !== id ? Math.sin(clock.value * 9 + index * 1.7) * 1.3 : 0;
    return {
      zIndex: held.value === id ? 10 : 0,
      transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${wobble}deg` }, { scale: 1 + lift.value * 0.1 }],
    };
  });
  const sink = useAnimatedStyle(() => ({ transform: [{ scale: 1 - press.value * 0.08 }] }));
  const glow = useAnimatedStyle(() => ({ opacity: press.value }));

  const nudge = (by: number) => onReorder(moveTo(order, id, index + by));
  const open = () => {
    if (!editing && !dragged.current) tool.onPress();
  };

  // Rearranging without dragging: arrow keys on a computer, actions for screen readers.
  const keys =
    Platform.OS === "web" && editing
      ? {
          onKeyDown: (e: any) => {
            const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -grid.cols, ArrowDown: grid.cols }[e.nativeEvent?.key as string];
            if (!by) return;
            e.preventDefault();
            nudge(by);
          },
        }
      : {};

  const detail = tool.soon ? "Soon" : tool.info;
  return (
    <GestureDetector gesture={pan} touchAction={editing ? "none" : "auto"} userSelect="none">
      <Animated.View style={[s.cell, { width: grid.cellW, height: grid.cellH }, place]}>
        <Pressable
          {...keys}
          onPress={open}
          onPressIn={() => {
            press.value = withTiming(1, { duration: 90 });
            if (!editing) haptic("light");
          }}
          onPressOut={() => {
            press.value = withTiming(0, { duration: 420 });
          }}
          accessibilityRole="button"
          accessibilityLabel={[tool.label, tool.soon ? "Coming soon" : tool.info].filter(Boolean).join(". ")}
          accessibilityHint={editing ? `Position ${index + 1} of ${grid.count}. Move with the arrow keys.` : undefined}
          accessibilityActions={[
            { name: "earlier", label: "Move earlier" },
            { name: "later", label: "Move later" },
          ]}
          onAccessibilityAction={(e: AccessibilityActionEvent) => nudge(e.nativeEvent.actionName === "earlier" ? -1 : 1)}
          style={s.press}
        >
          <Animated.View style={[{ width: icon, height: icon }, sink]}>
            <Animated.View style={[StyleSheet.absoluteFill, s.halo, { borderRadius: icon * 0.25 }, glow]} />
            <View style={[s.icon, { borderRadius: icon * 0.25 }]}>
              <View style={[StyleSheet.absoluteFill, tool.soon && s.dimmed]}>
                <Art {...art} />
              </View>
              <Gloss id={id} />
              <Animated.View style={[StyleSheet.absoluteFill, s.flash, glow]} />
            </View>
          </Animated.View>
          <Text style={[s.label, tool.soon && s.labelSoon]} numberOfLines={1}>
            {tool.label}
          </Text>
          {!!detail && (
            <Text style={[s.info, tool.soon && s.infoSoon]} numberOfLines={1}>
              {detail}
            </Text>
          )}
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

const s = StyleSheet.create({
  cell: { position: "absolute", left: 0, top: 0 },
  press: { alignItems: "center" },
  icon: { flex: 1, overflow: "hidden", borderWidth: 1, borderColor: "rgba(178,255,224,0.38)", backgroundColor: "#062019" },
  dimmed: { opacity: 0.62 },
  halo: { boxShadow: "0 0 26px 5px rgba(79,227,166,0.75)" },
  flash: { backgroundColor: "rgba(190,255,228,0.2)", pointerEvents: "none" },
  label: { marginTop: 7, fontSize: 12, lineHeight: 15, fontWeight: "600", color: theme.colors.text, textAlign: "center" },
  labelSoon: { color: "rgba(245,247,255,0.72)" },
  info: { fontSize: 11, lineHeight: 14, color: theme.colors.gold, textAlign: "center" },
  infoSoon: { color: "rgba(214,240,229,0.7)" },
});
