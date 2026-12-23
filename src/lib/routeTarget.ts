type Input = {
  booting: boolean;
  signedIn: boolean;
  onboarded: boolean | null;
  /** First route segment: "auth" | "onboarding" | "join" | "(tabs)" | ... */
  section: string | undefined;
};

/** Screens a signed-out visitor may stay on. */
const PUBLIC = ["auth", "auth-callback", "join"];

/** Pages anyone may read at any time: the app stores link straight to them. */
const OPEN = ["privacy", "terms", "delete-account"];

/** Where the root layout must send the person, or null to leave them where they are. */
export function routeTarget({ booting, signedIn, onboarded, section }: Input): "/auth" | "/onboarding" | "/(tabs)" | null {
  if (booting || (section && OPEN.includes(section))) return null;
  if (!signedIn) return section && PUBLIC.includes(section) ? null : "/auth";
  if (onboarded === false) return section === "onboarding" ? null : "/onboarding";
  if (onboarded && (section === "auth" || section === "onboarding")) return "/(tabs)";
  return null;
}
