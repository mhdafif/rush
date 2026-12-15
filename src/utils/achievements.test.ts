import { describe, expect, it } from "vitest";

import type { TestResult } from "../hooks/useTypingEngine";
import {
  ACHIEVEMENTS,
  type AchievementCtx,
  type LifetimeStats,
  checkAchievements,
} from "./achievements";

const result = (over: Partial<TestResult> = {}): TestResult => ({
  wpm: 40,
  rawWpm: 45,
  accuracy: 95,
  consistency: 70,
  errors: 1,
  duration: 30,
  wpmHistory: [],
  mode: "time",
  keyErrors: {},
  maxCombo: 4,
  wordsTyped: 20,
  ...over,
});

const lifetime = (over: Partial<LifetimeStats> = {}): LifetimeStats => ({
  tests: 1,
  words: 20,
  timeSec: 30,
  bestCombo: 4,
  ...over,
});

const ctx = (over: Partial<AchievementCtx> = {}): AchievementCtx => ({
  result: result(),
  lifetime: lifetime(),
  eligible: true,
  suddenDeath: false,
  ...over,
});

const none = new Set<string>();

describe("checkAchievements", () => {
  it("has 13 badges with unique ids", () => {
    expect(ACHIEVEMENTS).toHaveLength(13);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(13);
  });

  it("unlocks wpm-60 at exactly 60 wpm", () => {
    expect(
      checkAchievements(ctx({ result: result({ wpm: 59 }) }), none)
    ).not.toContain("wpm-60");
    expect(
      checkAchievements(ctx({ result: result({ wpm: 60 }) }), none)
    ).toContain("wpm-60");
  });

  it("blocks guarded badges when ineligible but combo badges still unlock", () => {
    const c = ctx({
      eligible: false,
      result: result({ wpm: 100, accuracy: 100, maxCombo: 12 }),
    });
    const ids = checkAchievements(c, none);
    expect(ids).not.toContain("wpm-100");
    expect(ids).not.toContain("acc-100");
    expect(ids).toContain("combo-10");
  });

  it("never returns already-unlocked ids", () => {
    const c = ctx({ result: result({ wpm: 80 }) });
    const ids = checkAchievements(c, new Set(["wpm-60", "wpm-80"]));
    expect(ids).not.toContain("wpm-60");
    expect(ids).not.toContain("wpm-80");
  });

  it("returns multiple new unlocks from one test", () => {
    const c = ctx({ result: result({ wpm: 65, maxCombo: 10 }) });
    const ids = checkAchievements(c, none);
    expect(ids).toEqual(expect.arrayContaining(["wpm-60", "combo-10"]));
  });

  it("unlocks dedication badges from accumulated lifetime", () => {
    expect(
      checkAchievements(ctx({ lifetime: lifetime({ tests: 10 }) }), none)
    ).toContain("tests-10");
    expect(
      checkAchievements(ctx({ lifetime: lifetime({ words: 10000 }) }), none)
    ).toContain("words-10k");
  });

  it("deathproof needs sudden death on, survival, and length", () => {
    const survived = result({ duration: 30 });
    expect(
      checkAchievements(ctx({ suddenDeath: true, result: survived }), none)
    ).toContain("deathproof");
    expect(
      checkAchievements(ctx({ suddenDeath: false, result: survived }), none)
    ).not.toContain("deathproof");
    expect(
      checkAchievements(
        ctx({
          suddenDeath: true,
          result: result({ duration: 30, terminated: true }),
        }),
        none
      )
    ).not.toContain("deathproof");
    expect(
      checkAchievements(
        ctx({
          suddenDeath: true,
          result: result({ duration: 20, wordsTyped: 24 }),
        }),
        none
      )
    ).not.toContain("deathproof");
    expect(
      checkAchievements(
        ctx({
          suddenDeath: true,
          result: result({ duration: 20, wordsTyped: 25 }),
        }),
        none
      )
    ).toContain("deathproof");
  });
});
