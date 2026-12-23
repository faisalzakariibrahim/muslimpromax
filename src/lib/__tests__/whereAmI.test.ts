const loc = {
  requestForegroundPermissionsAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
};
jest.mock("expo-location", () => ({
  requestForegroundPermissionsAsync: () => loc.requestForegroundPermissionsAsync(),
  getForegroundPermissionsAsync: () => loc.getForegroundPermissionsAsync(),
  getLastKnownPositionAsync: () => loc.getLastKnownPositionAsync(),
  getCurrentPositionAsync: () => loc.getCurrentPositionAsync(),
}));
import { whereAmI, withTimeout } from "../whereAmI";

const at = (latitude: number, longitude: number) => ({ coords: { latitude, longitude } });
beforeEach(() => {
  loc.requestForegroundPermissionsAsync.mockResolvedValue({ status: "granted" });
  loc.getForegroundPermissionsAsync.mockResolvedValue({ status: "granted" });
  loc.getLastKnownPositionAsync.mockResolvedValue(null);
  loc.getCurrentPositionAsync.mockResolvedValue(at(1, 2));
});

it("finds the person", async () => expect(await whereAmI()).toEqual({ lat: 1, lng: 2 }));
it("uses the last known place first", async () => {
  loc.getLastKnownPositionAsync.mockResolvedValue(at(3, 4));
  expect(await whereAmI()).toEqual({ lat: 3, lng: 4 });
});
it("says null when location is off", async () => {
  loc.requestForegroundPermissionsAsync.mockResolvedValue({ status: "denied" });
  expect(await whereAmI()).toBeNull();
});
it("says null, and doesn't break the screen, when the search fails", async () => {
  loc.getCurrentPositionAsync.mockRejectedValue(new Error("no signal"));
  expect(await whereAmI()).toBeNull();
  loc.requestForegroundPermissionsAsync.mockRejectedValue(new Error("old browser"));
  expect(await whereAmI()).toBeNull();
});
it("gives up on a search that never ends", async () => {
  loc.getCurrentPositionAsync.mockReturnValue(new Promise(() => {}));
  expect(await whereAmI({ ms: 10 })).toBeNull();
});
it("can look without asking", async () => {
  loc.requestForegroundPermissionsAsync.mockClear();
  await whereAmI({ ask: false });
  expect(loc.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
});
it("withTimeout passes a quick answer on", async () => expect(await withTimeout(Promise.resolve(3), 50)).toBe(3));
