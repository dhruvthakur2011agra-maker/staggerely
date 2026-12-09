import { describe, expect, it } from "vitest";
import { marginPercent, priceWithMarkup } from "@/lib/pricing";

describe("retail pricing", () => {
  it("applies the default 40% markup to provider cost", () => {
    expect(priceWithMarkup(10, 40)).toBe(14);
  });

  it("rounds fractional selling rates to four decimals", () => {
    expect(priceWithMarkup(0.12345, 40)).toBe(0.1728);
  });

  it("calculates negative margin when a selling rate is below cost", () => {
    expect(marginPercent(10, 8)).toBe(-20);
  });

  it("rejects a negative markup", () => {
    expect(() => priceWithMarkup(10, -1)).toThrow("Markup must be non-negative");
  });
});
