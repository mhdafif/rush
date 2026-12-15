import type { TestResult } from "../hooks/useTypingEngine";

export interface LifetimeStats {
  tests: number;
  words: number;
  timeSec: number;
  bestCombo: number;
}

export interface AchievementCtx {
  result: TestResult;
  lifetime: LifetimeStats;
  eligible: boolean;
  suddenDeath: boolean;
}

export type AchievementCategory =
  | "speed"
  | "accuracy"
  | "combo"
  | "endurance"
  | "dedication";

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  category: AchievementCategory;
  perfGuarded: boolean;
  check: (ctx: AchievementCtx) => boolean;
}

const wpmBadge = (id: string, name: string, min: number): AchievementDef => ({
  id,
  name,
  description: `Reach ${min} WPM`,
  category: "speed",
  perfGuarded: true,
  check: ({ result }) => result.wpm >= min,
});

const comboBadge = (id: string, name: string, min: number): AchievementDef => ({
  id,
  name,
  description: `Hit a ${min}-word streak`,
  category: "combo",
  perfGuarded: false,
  check: ({ result }) => result.maxCombo >= min,
});

export const ACHIEVEMENTS: AchievementDef[] = [
  wpmBadge("wpm-60", "Signal Found", 60),
  wpmBadge("wpm-80", "High Frequency", 80),
  wpmBadge("wpm-100", "Three Digits", 100),
  wpmBadge("wpm-120", "Overclocked", 120),
  {
    id: "acc-100",
    name: "Zero Noise",
    description: "Finish a test at 100% accuracy",
    category: "accuracy",
    perfGuarded: true,
    check: ({ result }) => result.accuracy === 100,
  },
  {
    id: "consistency-90",
    name: "Steady Hand",
    description: "Score 90+ consistency",
    category: "accuracy",
    perfGuarded: true,
    check: ({ result }) => result.consistency >= 90,
  },
  comboBadge("combo-10", "Chain Reaction", 10),
  comboBadge("combo-25", "Unbroken", 25),
  comboBadge("combo-50", "Flow State", 50),
  {
    id: "deathproof",
    name: "Deathproof",
    description: "Survive sudden death for 30s or 25 words",
    category: "endurance",
    perfGuarded: false,
    check: ({ result, suddenDeath }) =>
      suddenDeath &&
      !result.terminated &&
      (result.duration >= 30 || result.wordsTyped >= 25),
  },
  {
    id: "tests-10",
    name: "Regular",
    description: "Complete 10 tests",
    category: "dedication",
    perfGuarded: false,
    check: ({ lifetime }) => lifetime.tests >= 10,
  },
  {
    id: "tests-100",
    name: "Resident",
    description: "Complete 100 tests",
    category: "dedication",
    perfGuarded: false,
    check: ({ lifetime }) => lifetime.tests >= 100,
  },
  {
    id: "words-10k",
    name: "Ten Thousand",
    description: "Type 10,000 correct words lifetime",
    category: "dedication",
    perfGuarded: false,
    check: ({ lifetime }) => lifetime.words >= 10000,
  },
];

export function checkAchievements(
  ctx: AchievementCtx,
  unlockedIds: ReadonlySet<string>
): string[] {
  return ACHIEVEMENTS.filter(
    (a) =>
      !unlockedIds.has(a.id) && (!a.perfGuarded || ctx.eligible) && a.check(ctx)
  ).map((a) => a.id);
}
