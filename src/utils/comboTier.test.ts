import { describe, expect, it } from "vitest";

import { COMBO_DISPLAY_THRESHOLD, comboTier } from "./comboTier";

describe("comboTier", () => {
  it("maps combo counts to tiers at 5/15/30 boundaries", () => {
    expect(comboTier(0)).toBe(0);
    expect(comboTier(4)).toBe(0);
    expect(comboTier(5)).toBe(1);
    expect(comboTier(14)).toBe(1);
    expect(comboTier(15)).toBe(2);
    expect(comboTier(29)).toBe(2);
    expect(comboTier(30)).toBe(3);
    expect(comboTier(120)).toBe(3);
  });

  it("display threshold matches tier 1 start", () => {
    expect(COMBO_DISPLAY_THRESHOLD).toBe(5);
  });
});
