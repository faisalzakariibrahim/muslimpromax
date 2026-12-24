const store = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
  },
}));

import { addToTotal, loadToday } from "../tasbih";

const mon = new Date(2026, 11, 21, 23, 59);
const tue = new Date(2026, 11, 22, 0, 1);
beforeEach(() => store.clear());

describe("today's tasbih count", () => {
  it("adds every dhikr counted today", async () => {
    await addToTotal("a", 1, mon);
    await addToTotal("b", 1, mon);
    expect(await loadToday(mon)).toBe(2);
  });
  it("starts again after midnight without touching the lifetime total", async () => {
    await addToTotal("a", 1, mon);
    expect(await loadToday(tue)).toBe(0);
    expect(await addToTotal("a", 1, tue)).toBe(2);
    expect(await loadToday(tue)).toBe(1);
  });
  it("follows undo and never drops below zero", async () => {
    await addToTotal("a", 1, mon);
    await addToTotal("a", -1, mon);
    await addToTotal("a", -1, mon);
    expect(await loadToday(mon)).toBe(0);
  });
});
