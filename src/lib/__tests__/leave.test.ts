const mock = { can: true, back: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => ({
  router: { canGoBack: () => mock.can, back: () => mock.back(), replace: (h: string) => mock.replace(h) },
}));
import { leave } from "../leave";

beforeEach(() => { mock.back.mockClear(); mock.replace.mockClear(); });

it("goes back when there is a screen to go back to", () => {
  mock.can = true;
  leave();
  expect(mock.back).toHaveBeenCalled();
  expect(mock.replace).not.toHaveBeenCalled();
});
it("goes to Today after a refresh or a direct link", () => {
  mock.can = false;
  leave();
  expect(mock.back).not.toHaveBeenCalled();
  expect(mock.replace).toHaveBeenCalledWith("/");
});
it("can fall back to another screen", () => {
  mock.can = false;
  leave("/tools");
  expect(mock.replace).toHaveBeenCalledWith("/tools");
});
