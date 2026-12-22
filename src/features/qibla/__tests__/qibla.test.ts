import { distanceToKaabaKm, cardinal, turnDelta, guidance, formatCoords } from "../qibla";
import { qiblaDirection } from "../../../lib/prayerTimes";

describe("qibla", () => {
  it("matches the prototype's Toronto figures", () => {
    const bearing = Math.round(qiblaDirection(43.6532, -79.3832));
    expect(bearing).toBe(55);
    expect(cardinal(bearing)).toBe("NE");
    expect(Math.round(distanceToKaabaKm(43.6532, -79.3832))).toBeGreaterThan(10_300);
    expect(Math.round(distanceToKaabaKm(43.6532, -79.3832))).toBeLessThan(10_500);
  });

  it("is ~0 km at the Kaaba", () => {
    expect(distanceToKaabaKm(21.4225, 39.8262)).toBeCloseTo(0, 5);
  });

  it("takes the short way round", () => {
    expect(turnDelta(10, 350)).toBe(20);
    expect(turnDelta(350, 10)).toBe(-20);
    expect(turnDelta(180, 0)).toBe(-180);
  });

  it("guides the user", () => {
    expect(guidance(55, 53).aligned).toBe(true);
    expect(guidance(55, 12).text).toBe("Turn right 43°");
    expect(guidance(55, 100).text).toBe("Turn left 45°");
  });

  it("formats coordinates", () => {
    expect(formatCoords(43.6532, -79.3832)).toBe("43.6532° N, 79.3832° W");
  });
});
