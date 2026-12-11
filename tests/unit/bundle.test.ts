import { describe, expect, it } from "vitest";
import { expandBundles, renewBundleIds } from "@/lib/bundle";
import type { WorkplaneShape } from "@/types/sketchforge";

const shapes = [{ id: "a", bundleId: "1" }, { id: "b", bundleId: "1" }, { id: "c" }] as WorkplaneShape[];

describe("bundle group", () => {
  it("selects the whole bundle", () => {
    expect(expandBundles(shapes, ["b"])).toEqual(["b", "a"]);
    expect(expandBundles(shapes, ["c"])).toEqual(["c"]);
  });
  it("separates copies from originals", () => {
    const copies = renewBundleIds(shapes, () => "2");
    expect(copies.map((shape) => shape.bundleId)).toEqual(["2", "2", undefined]);
  });
});
