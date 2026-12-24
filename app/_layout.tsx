import { NoticeHost } from "@/lib/notice";
import { useEffect } from "react";
import { Stack, router, useRootNavigationState, useSegments } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StatusBar } from "expo-status-bar";
import { AppState, View, StyleSheet } from "react-native";
import { useSession } from "@/features/auth/useSession";
import { useAppStore } from "@/lib/store";
import { routeTarget } from "@/lib/routeTarget";
import { takePendingInvite } from "@/features/circle/invite";
import { consumePrayedFromShield, armForToday } from "@/features/blocking/salahFocus";
import { recomputeStreak } from "@/features/prayer/prayerLog";
import {
  configureNotificationHandler,
  refreshPrayerNotifications,
  registerPrayerCategory,
  schedulePrayerNotifications,
} from "@/features/notifications/prayerNotifications";
import { useNotificationRouting } from "@/features/notifications/useNotificationRouting";
import { usePrayerMoment } from "@/features/notifications/usePrayerMoment";
import { ensureVoiceClips } from "@/features/notifications/voice";
import { getNotificationPrefs } from "@/features/notifications/prefs";
import { theme } from "@/lib/theme";
import { useToneClock } from "@/lib/tone";
import { Spinner } from "@/lib/ui";
import { startPurchases } from "@/features/plus/purchases";

// Install the foreground-notification handler once, before any component mounts.
configureNotificationHandler();

export default function RootLayout() {
  const { session, loading } = useSession();
  const segments = useSegments();
  const onboarded = useAppStore((s) => s.onboarded);
  const loadOnboarded = useAppStore((s) => s.loadOnboarded);

  // Every screen wears the current prayer's colours.
  useToneClock();

  // RevenueCat: configure once, then follow sign-in/sign-out.
  useEffect(() => {
    startPurchases();
  }, []);

  // Register the prayer notification category/actions once.
  useEffect(() => {
    registerPrayerCategory().catch(() => {});
  }, []);

  // Route taps on prayer notifications ("I prayed" / "Verify now").
  useNotificationRouting();

  // When signed in: learn onboarding state, credit any shield "I prayed" tap,
  // re-arm today's windows and re-schedule notifications (both drift daily),
  // refresh the streak.
  useEffect(() => {
    if (!session) return;
    loadOnboarded(session.user.id);
    if (consumePrayedFromShield()) recomputeStreak().catch(() => {});
    armForToday().catch(() => {});
    schedulePrayerNotifications().catch(() => {});
    // Fetch spoken alerts if missing (new phone, reinstall), then reschedule.
    getNotificationPrefs()
      .then((p) => (p.alertSound === "voice" ? ensureVoiceClips() : Promise.resolve(false)))
      .then((made) => (made ? schedulePrayerNotifications() : 0))
      .catch(() => {});
    // An app left open for days must keep its alerts topped up too.
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") refreshPrayerNotifications().catch(() => {});
    });
    return () => sub.remove();
  }, [session, loadOnboarded]);

  const booting = loading || (!!session && onboarded === null);
  const section: string | undefined = segments[0];
  const target = routeTarget({ booting, signedIn: !!session, onboarded, section });

  // Navigate only once the root navigator exists. Returning <Redirect> before
  // the Stack mounts makes expo-router throw and leaves a blank screen (seen on
  // a signed-out first launch).
  const navReady = !!useRootNavigationState()?.key;
  useEffect(() => {
    if (navReady && target) router.replace(target);
  }, [navReady, target]);

  // The greeting and adhan while the app is open.
  usePrayerMoment(section, !!session && onboarded === true);

  // An invite opened before sign-up waits until the person reaches the app.
  const settled = navReady && !!session && onboarded === true && section === "(tabs)";
  useEffect(() => {
    if (!settled) return;
    takePendingInvite().then((code) => {
      if (code) router.push({ pathname: "/join/[code]", params: { code } });
    });
  }, [settled]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="auth" />
        <Stack.Screen name="auth-callback" options={{ animation: "fade" }} />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="join/[code]" options={{ animation: "fade" }} />
        <Stack.Screen name="verify" options={{ presentation: "modal" }} />
        {/* Moments: no swipe-dismiss, so the Share choice is always made deliberately. */}
        <Stack.Screen name="celebrate" options={{ presentation: "fullScreenModal", gestureEnabled: false, animation: "fade" }} />
        <Stack.Screen name="paywall" options={{ presentation: "modal" }} />
        <Stack.Screen name="prayer-time" options={{ presentation: "fullScreenModal", animation: "fade" }} />
        <Stack.Screen name="prayer-settings" options={{ presentation: "modal" }} />
        <Stack.Screen name="credits" options={{ presentation: "modal" }} />
        <Stack.Screen name="privacy" options={{ presentation: "modal" }} />
        <Stack.Screen name="terms" options={{ presentation: "modal" }} />
        <Stack.Screen name="delete-account" options={{ presentation: "modal" }} />
        <Stack.Screen name="milestone" options={{ presentation: "fullScreenModal", gestureEnabled: false, animation: "fade" }} />
      </Stack>
      {/* Cover the screen while booting or mid-redirect so nothing flashes. */}
      {(booting || target) && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.bg, justifyContent: "center" }]}>
          <Spinner />
        </View>
      )}
      <NoticeHost />
    </GestureHandlerRootView>
  );
}
