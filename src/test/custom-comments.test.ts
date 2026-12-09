import { describe, expect, it } from "vitest";
import { commentsForRuns, validateCustomComments } from "@/lib/custom-comments";
describe("reviewed custom comments", () => {
  it("requires one approved comment for each ordered comment", () => {
    expect(() => validateCustomComments("Custom Comments", ["one"], 2)).toThrow("exactly one");
    expect(() => validateCustomComments("Custom Comments", ["one", "two"], 2)).not.toThrow();
  });
  it("sends each reviewed line in only one scheduled batch", () =>
    expect(commentsForRuns("Custom Comments", ["A", "B", "C", "D", "E"], [2, 3])).toEqual([
      "A\nB",
      "C\nD\nE",
    ]));
  it("does not send custom comment text for a normal service", () =>
    expect(commentsForRuns("Default", ["A", "B"], [2])).toEqual([null]));
});
