import { headingFrom } from "../webCompass";

it("reads an iPhone browser's compass", () => expect(headingFrom({ webkitCompassHeading: 90, alpha: 10, absolute: false })).toBe(90));
it("turns an Android browser's angle into a compass heading", () => {
  expect(headingFrom({ alpha: 90, absolute: true })).toBe(270);
  expect(headingFrom({ alpha: 0, absolute: true })).toBe(0);
});
it("ignores an angle that isn't tied to north", () => {
  expect(headingFrom({ alpha: 90, absolute: false })).toBeNull();
  expect(headingFrom({ alpha: null, absolute: true })).toBeNull();
});
