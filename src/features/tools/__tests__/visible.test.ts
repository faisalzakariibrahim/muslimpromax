import { visibleTools } from "../visible";

const tools = [{ id: "tasbih" }, { id: "hadith", soon: true }, { id: "premium" }, { id: "share" }];
const ids = (f: { plus: boolean; unfinishedTools: boolean }) => visibleTools(tools, f).map((t) => t.id);

describe("visibleTools", () => {
  it("shows only tools that work", () => {
    expect(ids({ plus: false, unfinishedTools: false })).toEqual(["tasbih", "share"]);
  });
  it("brings each group back with its own switch", () => {
    expect(ids({ plus: true, unfinishedTools: false })).toEqual(["tasbih", "premium", "share"]);
    expect(ids({ plus: false, unfinishedTools: true })).toEqual(["tasbih", "hadith", "share"]);
  });
});
