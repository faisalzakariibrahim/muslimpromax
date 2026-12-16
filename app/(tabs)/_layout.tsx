import { Tabs } from "expo-router";
import type { ColorValue } from "react-native";
import { theme } from "@/lib/theme";
import { Icon, IconName } from "@/lib/ui";

const tabIcon =
  (name: IconName) =>
  ({ color }: { color: ColorValue }) =>
    <Icon name={name} color={color} size={22} />;

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: "rgba(242,246,244,0.5)",
        tabBarLabelStyle: { fontSize: 10, fontWeight: "600", marginBottom: 6 },
        // Floating glass pill from the prototype.
        tabBarStyle: {
          position: "absolute",
          left: 16,
          right: 16,
          bottom: 26,
          height: 64,
          borderRadius: 32,
          backgroundColor: "rgba(16,33,27,0.92)",
          borderTopWidth: 1,
          borderWidth: 1,
          borderColor: "rgba(242,246,244,0.1)",
          borderTopColor: "rgba(242,246,244,0.1)",
          paddingTop: 8,
          paddingBottom: 0,
          elevation: 0,
        },
        sceneStyle: { backgroundColor: theme.colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: tabIcon("today") }} />
      <Tabs.Screen name="focus" options={{ title: "Focus", tabBarIcon: tabIcon("focus") }} />
      <Tabs.Screen name="circle" options={{ title: "Circle", tabBarIcon: tabIcon("circle") }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: tabIcon("more") }} />
    </Tabs>
  );
}
