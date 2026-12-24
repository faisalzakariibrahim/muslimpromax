import { routeTarget } from "../routeTarget";

const out = { booting: false, signedIn: false, onboarded: null };
const fresh = { booting: false, signedIn: true, onboarded: false };
const ready = { booting: false, signedIn: true, onboarded: true };

describe("routeTarget", () => {
  it("waits while the app is starting", () => {
    expect(routeTarget({ ...out, booting: true, section: "(tabs)" })).toBeNull();
  });

  it("sends signed-out visitors to sign in", () => {
    expect(routeTarget({ ...out, section: "(tabs)" })).toBe("/auth");
    expect(routeTarget({ ...out, section: undefined })).toBe("/auth");
  });

  it("leaves signed-out visitors on sign-in, its callback and an invite", () => {
    for (const section of ["auth", "auth-callback", "join"]) expect(routeTarget({ ...out, section })).toBeNull();
  });

  it("sends new people through setup, even from an invite", () => {
    expect(routeTarget({ ...fresh, section: "(tabs)" })).toBe("/onboarding");
    expect(routeTarget({ ...fresh, section: "join" })).toBe("/onboarding");
    expect(routeTarget({ ...fresh, section: "onboarding" })).toBeNull();
  });

  it("moves finished people off sign-in and setup, and nowhere else", () => {
    expect(routeTarget({ ...ready, section: "auth" })).toBe("/(tabs)");
    expect(routeTarget({ ...ready, section: "onboarding" })).toBe("/(tabs)");
    for (const section of ["(tabs)", "join", "quran"]) expect(routeTarget({ ...ready, section })).toBeNull();
  });

  it("keeps privacy, terms and account deletion open to everyone, as the app stores need", () => {
    for (const section of ["privacy", "terms", "delete-account"]) {
      for (const who of [out, fresh, ready]) expect(routeTarget({ ...who, section })).toBeNull();
    }
  });
});
