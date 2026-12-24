/** The current prayer's colours, shared by every screen. */
import { useEffect } from "react";
import { AppState } from "react-native";
import { whereAmI } from "./whereAmI";
import { create } from "zustand";
import { getPrayerConfig, usePrayerSettings } from "@/features/prayer/prayerSettings";
import { PrayerName, prayerTimesFor } from "./prayerTimes";
import { TONES, tonePrayer } from "./skin";

type Times = Record<PrayerName, Date>;

const useStore = create<{ prayer: PrayerName; times: Times | null }>(() => ({ prayer: tonePrayer(new Date(), null), times: null }));

function refresh() {
  const { prayer, times } = useStore.getState();
  const next = tonePrayer(new Date(), times);
  if (next !== prayer) useStore.setState({ prayer: next });
}

/** Today calls this with the times it shows, so the colours always agree with them. */
export function setToneTimes(times: Times) {
  useStore.setState({ times });
  refresh();
}

export const useTonePrayer = () => useStore((s) => s.prayer);
export const useTone = () => TONES[useTonePrayer()];

/** Keeps the colours on time. Mounted once, at the root. Never asks for location itself. */
export function useToneClock() {
  const settings = usePrayerSettings();
  useEffect(() => {
    let alive = true;
    let day = "";
    const tick = async () => {
      refresh();
      const today = new Date().toDateString();
      if (day === today) return;
      const at = await whereAmI({ ask: false });
      if (!at || !alive) return;
      day = today;
      setToneTimes(prayerTimesFor(at.lat, at.lng, new Date(), await getPrayerConfig()));
    };
    const run = () => void tick().catch(() => {});
    run();
    const iv = setInterval(run, 30_000);
    const sub = AppState.addEventListener("change", (st) => st === "active" && run());
    return () => {
      alive = false;
      clearInterval(iv);
      sub.remove();
    };
  }, [settings]);
}
