import { Tabs } from "expo-router";
import { theme } from "@/lib/theme";
import { GlassTabBar } from "@/features/nav/GlassTabBar";

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <GlassTabBar {...(props as any)} />}
      screenOptions={{
        headerShown: false,
        animation: "shift",
        sceneStyle: { backgroundColor: theme.colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Today" }} />
      <Tabs.Screen name="circle" options={{ title: "Circle" }} />
      <Tabs.Screen name="tools" options={{ title: "Tools" }} />
      <Tabs.Screen name="more" options={{ title: "You" }} />
      {/* Reached from Tools and from Today's focus chip. */}
      <Tabs.Screen name="focus" options={{ title: "Focus", href: null }} />
    </Tabs>
  );
}
