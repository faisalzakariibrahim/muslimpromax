type Input = {
  booting: boolean;
  signedIn: boolean;
  onboarded: boolean | null;
  /** First route segment: "auth" | "onboarding" | "join" | "(tabs)" | ... */
  section: string | undefined;
};

/** Screens a signed-out visitor may stay on. */
const PUBLIC = ["auth", "auth-callback", "join"];

/** Where the root layout must send the person, or null to leave them where they are. */
export function routeTarget({ booting, signedIn, onboarded, section }: Input): "/auth" | "/onboarding" | "/(tabs)" | null {
  if (booting) return null;
  if (!signedIn) return section && PUBLIC.includes(section) ? null : "/auth";
  if (onboarded === false) return section === "onboarding" ? null : "/onboarding";
  if (onboarded && (section === "auth" || section === "onboarding")) return "/(tabs)";
  return null;
}
