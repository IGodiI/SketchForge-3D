import { describe, expect, it } from "vitest";
import { straightenAngle } from "@/lib/straighten";

describe("straightenAngle", () => {
  it("fixes small slips", () => {
    expect(straightenAngle(89.7)).toBe(90);
    expect(straightenAngle(-90.4)).toBe(-90);
    expect(straightenAngle(179.9)).toBe(180);
    expect(straightenAngle(0.3)).toBe(0);
  });
  it("leaves deliberate angles alone", () => {
    expect(straightenAngle(45)).toBe(45);
    expect(straightenAngle(60)).toBe(60);
    expect(straightenAngle(undefined)).toBe(0);
  });
});
