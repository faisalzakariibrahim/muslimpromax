import { WEB_URL } from "../webUrl";

it("sends invite and share links to our own domain", () => {
  expect(WEB_URL).toBe("https://app.muslimpromax.app");
});
