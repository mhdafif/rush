# Combo Meter & Achievements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Doc type:** Implementation Plan · **Version:** 1.0 · **Date:** 2026-07-11
**Spec:** `docs/specs/2026-07-11-combo-achievements-design.md`

**Goal:** Add a combo meter (per-word streak with visual/audio escalation) and an achievements system (13 badges + lifetime stats) to RUSH without touching WPM/accuracy math.

**Architecture:** Combo state lives inside `useTypingEngine` (Approach A) and flows to the HUD as a direct engine prop. Achievements are a pure module (`src/utils/achievements.ts`) invoked from `settingsStore.saveResult`, which accumulates lifetime stats and returns newly unlocked ids; `useApp` mirrors those ids into a session-only `typingStore.lastUnlocked` for the ResultsScreen callout.

**Tech Stack:** React 19, TypeScript, Zustand 5 (persist), Tailwind v4 + STRATA tokens, Vitest + @testing-library/react (jsdom).

## Global Constraints

- **Do NOT `git commit` at any step.** The user commits manually (explicit user preference). Task boundaries are checkpoints, not commits.
- Run all commands through `rtk` (e.g. `rtk vitest`, `rtk tsc`).
- Badge ids are persisted — copy them exactly: `wpm-60`, `wpm-80`, `wpm-100`, `wpm-120`, `acc-100`, `consistency-90`, `combo-10`, `combo-25`, `combo-50`, `deathproof`, `tests-10`, `tests-100`, `words-10k`.
- Badge names verbatim: Signal Found, High Frequency, Three Digits, Overclocked, Zero Noise, Steady Hand, Chain Reaction, Unbroken, Flow State, Deathproof, Regular, Resident, Ten Thousand.
- Combo tiers: 0 = combo 0–4 (hidden), 1 = 5–14, 2 = 15–29, 3 = 30+.
- Click frequencies per tier: 880 / 988 / 1109 / 1245 Hz.
- Eligibility guard: time/punct/nums → configured `duration ≥ 15`; words → configured word count (`duration`) ≥ 25; quotes → `result.wordsTyped + result.errors ≥ 20`.
- Existing WPM/accuracy math, history (max 5), and `best` data shapes must not change.
- Style: match existing code (section comments like `/*=== Store ===*/`, STRATA utility classes, no new dependencies).

**File map (whole feature):**

```
Create: src/utils/comboTier.ts            tier mapping (shared HUD + sound)
Create: src/utils/comboTier.test.ts
Create: src/hooks/useTypingEngine.test.ts
Create: src/utils/achievements.ts          badge defs + checkAchievements
Create: src/utils/achievements.test.ts
Create: src/store/settings/settingsStore.test.ts
Modify: src/hooks/useTypingEngine.ts       combo/maxCombo/wordsTyped, endTest overrides, onCorrectChar(combo)
Modify: src/hooks/useSound.ts              playClick(tier)
Modify: src/useApp.tsx                     click wiring, lastUnlocked wiring
Modify: src/store/settings/ISettingsStore.ts   lifetime/unlocked/saveResult return
Modify: src/store/settings/settingsStore.ts
Modify: src/store/typing/ITypingStore.ts   lastUnlocked
Modify: src/store/typing/typingStore.ts
Modify: src/components/TestHUD.tsx         combo display
Modify: src/components/TypingArena.tsx     combo prop threading
Modify: src/components/useTypingArena.tsx  combo prop type
Modify: src/components/TypingArena.test.tsx  baseProps + combo tests
Modify: src/App.tsx                        pass engine.combo
Modify: src/index.css                      combo-pulse keyframes
Modify: src/components/useResultsScreen.tsx  lastUnlocked
Modify: src/components/ResultsScreen.tsx   unlocked callout
Modify: src/components/useStatsDrawer.tsx  lifetime/unlocked
Modify: src/components/StatsDrawer.tsx     Lifetime + Achievements sections
```

---

### Task 1: Combo tier helper

**Files:**
- Create: `src/utils/comboTier.ts`
- Test: `src/utils/comboTier.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `comboTier(combo: number): 0 | 1 | 2 | 3`, `COMBO_DISPLAY_THRESHOLD = 5`, `type ComboTier`. Used by Task 3 (sound) and Task 7 (HUD).

- [ ] **Step 1: Write the failing test**

```ts
// src/utils/comboTier.test.ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `rtk vitest run src/utils/comboTier.test.ts`
Expected: FAIL — cannot resolve `./comboTier`.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/utils/comboTier.ts
export type ComboTier = 0 | 1 | 2 | 3;

export const COMBO_DISPLAY_THRESHOLD = 5;

export function comboTier(combo: number): ComboTier {
  if (combo >= 30) return 3;
  if (combo >= 15) return 2;
  if (combo >= 5) return 1;
  return 0;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `rtk vitest run src/utils/comboTier.test.ts`
Expected: PASS (2 tests).

---

### Task 2: Engine — combo, maxCombo, wordsTyped

**Files:**
- Modify: `src/hooks/useTypingEngine.ts`
- Test: `src/hooks/useTypingEngine.test.ts` (new)

**Interfaces:**
- Consumes: nothing new.
- Produces (used by Tasks 3–8):
  - `TestResult` gains `maxCombo: number` and `wordsTyped: number` (count of `locked-correct` words).
  - Engine return gains `combo: number` (current streak).
  - `onCorrectChar?: (combo: number) => void` (was `() => void`).
  - `endTest(terminated?: boolean, finals?: { states?: WordState[]; maxCombo?: number })` — commit paths pass `finals` so the just-committed word is counted (this also fixes the existing bug where `errors` missed the final word on sudden-death/last-word endings).

- [ ] **Step 1: Write the failing tests**

```tsx
// src/hooks/useTypingEngine.test.ts
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { type TestResult, useTypingEngine } from "./useTypingEngine";

const key = (k: string) =>
  ({ key: k, preventDefault: () => {} }) as unknown as React.KeyboardEvent;

function setup(
  words: string[],
  overrides: Partial<Parameters<typeof useTypingEngine>[0]> = {}
) {
  const onTestEnd = vi.fn<(r: TestResult) => void>();
  const hook = renderHook(() =>
    useTypingEngine({
      words,
      mode: "words",
      isPaused: false,
      getElapsed: () => 10,
      duration: words.length,
      suddenDeath: false,
      onTestEnd,
      ...overrides,
    })
  );
  return { hook, onTestEnd };
}

function type(hook: ReturnType<typeof setup>["hook"], text: string) {
  for (const ch of text) {
    act(() => hook.result.current.handleKeyDown(key(ch)));
  }
}

describe("useTypingEngine combo", () => {
  it("increments combo per correct word commit and tracks maxCombo", () => {
    const { hook } = setup(["ab", "cd", "ef"]);
    type(hook, "ab cd ");
    expect(hook.result.current.combo).toBe(2);
  });

  it("resets combo to 0 on a wrong word commit", () => {
    const { hook } = setup(["ab", "cd", "ef"]);
    type(hook, "ab cx ");
    expect(hook.result.current.combo).toBe(0);
  });

  it("keeps the streak when a typo is backspace-fixed before Space", () => {
    const { hook } = setup(["ab", "cd", "ef"]);
    type(hook, "ax");
    act(() => hook.result.current.handleKeyDown(key("Backspace")));
    type(hook, "b cd ");
    expect(hook.result.current.combo).toBe(2);
  });

  it("reports maxCombo and wordsTyped in TestResult on last-word end", () => {
    const { hook, onTestEnd } = setup(["ab", "cd"]);
    type(hook, "ab cd ");
    expect(onTestEnd).toHaveBeenCalledTimes(1);
    const result = onTestEnd.mock.calls[0][0];
    expect(result.maxCombo).toBe(2);
    expect(result.wordsTyped).toBe(2);
    expect(result.errors).toBe(0);
  });

  it("counts the fatal word on sudden-death end", () => {
    const { hook, onTestEnd } = setup(["ab", "cd", "ef"], {
      suddenDeath: true,
    });
    type(hook, "ab cx ");
    expect(onTestEnd).toHaveBeenCalledTimes(1);
    const result = onTestEnd.mock.calls[0][0];
    expect(result.terminated).toBe(true);
    expect(result.maxCombo).toBe(1);
    expect(result.wordsTyped).toBe(1);
    expect(result.errors).toBe(1);
  });

  it("reset() zeroes combo and maxCombo", () => {
    const { hook } = setup(["ab", "cd", "ef"]);
    type(hook, "ab cd ");
    act(() => hook.result.current.reset(["xy"]));
    expect(hook.result.current.combo).toBe(0);
    type(hook, "xy");
    act(() =>
      hook.result.current.handleKeyDown({
        key: " ",
        preventDefault: () => {},
      } as unknown as React.KeyboardEvent)
    );
    expect(hook.result.current.combo).toBe(1);
  });

  it("passes current combo to onCorrectChar", () => {
    const onCorrectChar = vi.fn<(combo: number) => void>();
    const { hook } = setup(["ab", "cd"], { onCorrectChar });
    type(hook, "ab c");
    // "a" starts test via idle branch (no callback); "b" and "c" fire it
    expect(onCorrectChar).toHaveBeenNthCalledWith(1, 0); // "b", streak 0
    expect(onCorrectChar).toHaveBeenNthCalledWith(2, 1); // "c", streak 1
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `rtk vitest run src/hooks/useTypingEngine.test.ts`
Expected: FAIL — `combo` undefined on engine return, `maxCombo`/`wordsTyped` undefined on result.

- [ ] **Step 3: Implement engine changes**

In `src/hooks/useTypingEngine.ts`:

3a. Extend `TestResult`:

```ts
export interface TestResult {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  errors: number;
  duration: number;
  wpmHistory: WpmSnapshot[];
  mode: string;
  terminated?: boolean;
  keyErrors: Record<string, number>;
  maxCombo: number;
  wordsTyped: number;
}
```

3b. Change the callback type in `UseTypingEngineOptions`:

```ts
  onCorrectChar?: (combo: number) => void;
```

3c. Add state after `keyErrors` state and clear it in `reset`:

```ts
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
```

In `reset`, after `setKeyErrors({});`:

```ts
    setCombo(0);
    setMaxCombo(0);
```

3d. Rewrite `endTest` to accept finals (fixes stale-closure undercount):

```ts
  const endTest = useCallback(
    (
      terminated = false,
      finals?: { states?: WordState[]; maxCombo?: number }
    ) => {
      setPhase("finished");
      const states = finals?.states ?? wordStates;
      const currentElapsed = getElapsed();
      const { wpm, rawWpm, accuracy } = calcStats(
        correctChars,
        totalTypedChars,
        currentElapsed || 1
      );
      const consistency = calcConsistency(wpmHistory.map((s) => s.wpm));
      onTestEnd({
        wpm,
        rawWpm,
        accuracy,
        consistency,
        errors: states.filter((s) => s === "locked-error").length,
        duration: currentElapsed,
        wpmHistory,
        mode,
        terminated,
        keyErrors,
        maxCombo: finals?.maxCombo ?? maxCombo,
        wordsTyped: states.filter((s) => s === "locked-correct").length,
      });
    },
    [
      getElapsed,
      correctChars,
      totalTypedChars,
      wpmHistory,
      wordStates,
      onTestEnd,
      mode,
      keyErrors,
      maxCombo,
    ]
  );
```

Note: the sudden-death and last-word paths' char counters (`correctChars`/`totalTypedChars`) still read pre-commit values, matching current behavior — this plan only fixes the word-state counts, which the new fields depend on.

3e. In the Space-commit branch, after `setLockedInputs(...)`:

```ts
      const nextCombo = isCorrect ? combo + 1 : 0;
      const nextMax = Math.max(maxCombo, nextCombo);
      setCombo(nextCombo);
      setMaxCombo(nextMax);
```

Change the sudden-death exit to:

```ts
        if (!isCorrect && suddenDeath) {
          setWordStates(newStates);
          setCurrentInput("");
          endTest(true, { states: newStates, maxCombo: nextMax });
          return;
        }
```

Change the last-word exit to:

```ts
        if (isLast && mode === "words") {
          setWordStates(newStates);
          setCurrentInput("");
          endTest(false, { states: newStates, maxCombo: nextMax });
          return;
        }
```

3f. In the printable-char branch, pass the streak:

```ts
        if (nextPos < expected.length && key === expected[nextPos]) {
          onCorrectChar?.(combo);
        }
```

3g. Add `combo` and `maxCombo` to the `handleKeyDown` dependency array, and add `combo` to the returned object:

```ts
  return {
    wordStates,
    currentInput,
    currentIndex,
    lockedInputs,
    phase,
    wpmHistory,
    correctChars,
    totalTypedChars,
    keyErrors,
    combo,
    handleKeyDown,
    recordWpmSnapshot,
    endTest,
    reset,
  };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `rtk vitest run src/hooks/useTypingEngine.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Full test suite + typecheck (temporary break expected)**

Run: `rtk vitest run && rtk tsc`
Expected: vitest PASS. `tsc` may fail in `useApp.tsx` (`onCorrectChar: playClick` — signature mismatch `(combo: number) => void` vs `() => void`). That is fixed in Task 3; if `tsc` fails only there, proceed.

---

### Task 3: Sound escalation + click wiring

**Files:**
- Modify: `src/hooks/useSound.ts`
- Modify: `src/useApp.tsx`

**Interfaces:**
- Consumes: `comboTier` (Task 1), `onCorrectChar(combo)` (Task 2).
- Produces: `playClick(tier?: ComboTier)` — frequency per tier, default tier 0 keeps current behavior.

- [ ] **Step 1: Change `playClick` in `src/hooks/useSound.ts`**

Add import at top:

```ts
import type { ComboTier } from "../utils/comboTier";
```

Replace `playClick`:

```ts
  const CLICK_FREQ: Record<ComboTier, number> = {
    0: 880,
    1: 988,
    2: 1109,
    3: 1245,
  };

  const playClick = useCallback(
    (tier: ComboTier = 0) => {
      if (muted) return;
      const ctx = getCtx();
      if (!ctx) return;
      playTone(ctx, "square", CLICK_FREQ[tier], 0.04, 40);
    },
    [muted, getCtx]
  );
```

(Place `CLICK_FREQ` as a module-level constant above `useSound`, not inside the hook — it never changes.)

- [ ] **Step 2: Wire combo→tier in `src/useApp.tsx`**

Add import:

```ts
import { comboTier } from "./utils/comboTier";
```

Replace `onCorrectChar: playClick,` in the `useTypingEngine` options with:

```ts
    onCorrectChar: useCallback(
      (combo: number) => playClick(comboTier(combo)),
      [playClick]
    ),
```

- [ ] **Step 3: Verify**

Run: `rtk vitest run && rtk tsc`
Expected: both PASS (Task 2's temporary `tsc` failure is now resolved).

---

### Task 4: Achievements module

**Files:**
- Create: `src/utils/achievements.ts`
- Test: `src/utils/achievements.test.ts`

**Interfaces:**
- Consumes: `TestResult` (Task 2 shape, incl. `maxCombo`/`wordsTyped`).
- Produces (used by Tasks 5, 8, 9): `LifetimeStats`, `AchievementCtx`, `AchievementDef`, `ACHIEVEMENTS: AchievementDef[]` (13 entries, definition order = display order), `checkAchievements(ctx, unlockedIds: ReadonlySet<string>): string[]`.

- [ ] **Step 1: Write the failing tests**

```ts
// src/utils/achievements.test.ts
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `rtk vitest run src/utils/achievements.test.ts`
Expected: FAIL — cannot resolve `./achievements`.

- [ ] **Step 3: Write the module**

```ts
// src/utils/achievements.ts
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
      !unlockedIds.has(a.id) &&
      (!a.perfGuarded || ctx.eligible) &&
      a.check(ctx)
  ).map((a) => a.id);
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `rtk vitest run src/utils/achievements.test.ts`
Expected: PASS (7 tests).

---

### Task 5: Settings store — lifetime, unlocked, saveResult return

**Files:**
- Modify: `src/store/settings/ISettingsStore.ts`
- Modify: `src/store/settings/settingsStore.ts`
- Test: `src/store/settings/settingsStore.test.ts` (new)

**Interfaces:**
- Consumes: `LifetimeStats`, `checkAchievements`, `AchievementCtx` (Task 4); `TestResult` (Task 2).
- Produces (used by Tasks 6, 9): persisted `lifetime: LifetimeStats`, `unlocked: Record<string, number>`; `saveResult(result, lang): string[]` (newly unlocked ids).

- [ ] **Step 1: Write the failing tests**

```ts
// src/store/settings/settingsStore.test.ts
import { beforeEach, describe, expect, it } from "vitest";

import type { TestResult } from "../../hooks/useTypingEngine";
import useSettingsStore from "./settingsStore";

const result = (over: Partial<TestResult> = {}): TestResult => ({
  wpm: 50,
  rawWpm: 55,
  accuracy: 95,
  consistency: 80,
  errors: 1,
  duration: 30,
  wpmHistory: [],
  mode: "time",
  keyErrors: {},
  maxCombo: 8,
  wordsTyped: 25,
  ...over,
});

beforeEach(() => {
  useSettingsStore.setState({
    visualMode: "time",
    duration: 30,
    suddenDeath: false,
    history: [],
    best: null,
    lifetime: { tests: 0, words: 0, timeSec: 0, bestCombo: 0 },
    unlocked: {},
  });
});

describe("saveResult lifetime + achievements", () => {
  it("accumulates lifetime stats across tests", () => {
    const { saveResult } = useSettingsStore.getState();
    saveResult(result(), "en");
    saveResult(result({ wordsTyped: 30, duration: 60, maxCombo: 12 }), "en");
    expect(useSettingsStore.getState().lifetime).toEqual({
      tests: 2,
      words: 55,
      timeSec: 90,
      bestCombo: 12,
    });
  });

  it("returns newly unlocked ids and stores timestamps", () => {
    const { saveResult } = useSettingsStore.getState();
    const ids = saveResult(result({ wpm: 65, maxCombo: 10 }), "en");
    expect(ids).toEqual(expect.arrayContaining(["wpm-60", "combo-10"]));
    expect(useSettingsStore.getState().unlocked["wpm-60"]).toBeTypeOf(
      "number"
    );
  });

  it("does not re-return already unlocked ids", () => {
    const { saveResult } = useSettingsStore.getState();
    saveResult(result({ wpm: 65 }), "en");
    const second = useSettingsStore
      .getState()
      .saveResult(result({ wpm: 65 }), "en");
    expect(second).not.toContain("wpm-60");
  });

  it("blocks guarded badges on short tests but not combo badges", () => {
    useSettingsStore.setState({ duration: 10 });
    const ids = useSettingsStore
      .getState()
      .saveResult(result({ wpm: 100, maxCombo: 10 }), "en");
    expect(ids).not.toContain("wpm-100");
    expect(ids).toContain("combo-10");
  });

  it("keeps existing history/best behavior", () => {
    useSettingsStore.getState().saveResult(result({ wpm: 70 }), "en");
    const s = useSettingsStore.getState();
    expect(s.history).toHaveLength(1);
    expect(s.best?.wpm).toBe(70);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `rtk vitest run src/store/settings/settingsStore.test.ts`
Expected: FAIL — `lifetime`/`unlocked` not in store state; `saveResult` returns void.

- [ ] **Step 3: Update the interface**

In `src/store/settings/ISettingsStore.ts`, add import and fields:

```ts
import type { LifetimeStats } from "../../utils/achievements";
```

In `ISettingsState`, add:

```ts
  lifetime: LifetimeStats;
  unlocked: Record<string, number>;
```

In `ISettingsStore`, change:

```ts
  saveResult: (result: TestResult, lang: Language) => string[];
```

- [ ] **Step 4: Update the store**

In `src/store/settings/settingsStore.ts`:

Add import:

```ts
import { checkAchievements } from "../../utils/achievements";
```

Add to `initialState`:

```ts
  lifetime: { tests: 0, words: 0, timeSec: 0, bestCombo: 0 },
  unlocked: {},
```

Change the create callback to receive `get` — `(set, get) => ({ ... })` — and replace `saveResult` with:

```ts
        saveResult: (result: TestResult, lang: string): string[] => {
          const s = get();

          const entry: HistoryEntry = {
            id: Date.now(),
            wpm: result.wpm,
            accuracy: result.accuracy,
            errors: result.errors,
            duration: result.duration,
            mode: result.mode,
            lang,
            timestamp: Date.now(),
          };
          const nextHistory = [entry, ...s.history].slice(0, MAX_HISTORY);

          const prevBest = s.best;
          const nextBest: BestScore =
            !prevBest || result.wpm > prevBest.wpm
              ? {
                  wpm: result.wpm,
                  accuracy: result.accuracy,
                  mode: result.mode,
                  lang,
                  timestamp: Date.now(),
                }
              : prevBest;

          const nextLifetime = {
            tests: s.lifetime.tests + 1,
            words: s.lifetime.words + result.wordsTyped,
            timeSec: s.lifetime.timeSec + result.duration,
            bestCombo: Math.max(s.lifetime.bestCombo, result.maxCombo),
          };

          const eligible =
            s.visualMode === "quotes"
              ? result.wordsTyped + result.errors >= 20
              : s.visualMode === "words"
                ? s.duration >= 25
                : s.duration >= 15;

          const newIds = checkAchievements(
            {
              result,
              lifetime: nextLifetime,
              eligible,
              suddenDeath: s.suddenDeath,
            },
            new Set(Object.keys(s.unlocked))
          );

          const now = Date.now();
          const nextUnlocked = { ...s.unlocked };
          for (const id of newIds) nextUnlocked[id] = now;

          set(
            {
              history: nextHistory,
              best: nextBest,
              lifetime: nextLifetime,
              unlocked: nextUnlocked,
            },
            false,
            "settings/saveResult"
          );

          return newIds;
        },
```

(The old `set((s) => …)` functional form moves to `get()` + plain `set` so `saveResult` can return the new ids. `HistoryEntry`/`BestScore` imports already exist.)

- [ ] **Step 5: Run tests to verify they pass**

Run: `rtk vitest run src/store/settings/settingsStore.test.ts && rtk tsc`
Expected: vitest PASS (5 tests). `tsc` PASS — `useApp.tsx` ignores `saveResult`'s new return value, which is legal.

---

### Task 6: Session wiring — lastUnlocked

**Files:**
- Modify: `src/store/typing/ITypingStore.ts`
- Modify: `src/store/typing/typingStore.ts`
- Modify: `src/useApp.tsx`

**Interfaces:**
- Consumes: `saveResult(...): string[]` (Task 5).
- Produces (used by Task 8): `typingStore.lastUnlocked: string[]` — newly unlocked ids for the result currently displayed; `[]` otherwise.

- [ ] **Step 1: Add the field**

`src/store/typing/ITypingStore.ts` — add to `ITypingState`:

```ts
  lastUnlocked: string[];
```

`src/store/typing/typingStore.ts` — add to `initialState`:

```ts
  lastUnlocked: [],
```

- [ ] **Step 2: Wire in `src/useApp.tsx`**

Replace the `onTestEnd` callback body:

```ts
    onTestEnd: useCallback(
      (result: TestResult) => {
        setTyping("testResult", result);
        setTyping("view", "results");
        playComplete();
        const newlyUnlocked = saveResult(result, lang);
        setTyping("lastUnlocked", newlyUnlocked);
      },
      [playComplete, saveResult, lang, setTyping]
    ),
```

In `handleRetry`, add before `handleReset(words);`:

```ts
    setTyping("lastUnlocked", []);
```

In `handleNew`, add before `handleReset(newWords);`:

```ts
    setTyping("lastUnlocked", []);
```

- [ ] **Step 3: Verify**

Run: `rtk vitest run && rtk tsc`
Expected: both PASS.

---

### Task 7: HUD combo display

**Files:**
- Modify: `src/components/TestHUD.tsx`
- Modify: `src/components/TypingArena.tsx`
- Modify: `src/components/useTypingArena.tsx`
- Modify: `src/App.tsx`
- Modify: `src/index.css`
- Test: `src/components/TypingArena.test.tsx` (extend)

**Interfaces:**
- Consumes: `engine.combo` (Task 2), `comboTier`/`COMBO_DISPLAY_THRESHOLD` (Task 1).
- Produces: `TypingArenaProps` gains `combo: number` (both prop interfaces); `LiveStats` gains `combo: number` prop.

- [ ] **Step 1: Write the failing tests** (append to `TypingArena.test.tsx`)

```tsx
describe("TypingArena combo meter", () => {
  it("hides combo below the display threshold", () => {
    useTypingStore.getState().setState("isPaused", false);
    render(<TypingArena {...baseProps} combo={4} phase="running" />);
    expect(screen.queryByText("combo")).not.toBeInTheDocument();
  });

  it("shows combo count once threshold reached", () => {
    useTypingStore.getState().setState("isPaused", false);
    render(<TypingArena {...baseProps} combo={5} phase="running" />);
    expect(screen.getByText("combo")).toBeInTheDocument();
    expect(screen.getByText("×5")).toBeInTheDocument();
  });

  it("applies signal styling at tier 2 and glow at tier 3", () => {
    useTypingStore.getState().setState("isPaused", false);
    const { rerender } = render(
      <TypingArena {...baseProps} combo={15} phase="running" />
    );
    expect(screen.getByText("×15").className).toContain("text-signal");
    rerender(<TypingArena {...baseProps} combo={30} phase="running" />);
    expect(screen.getByText("×30").className).toContain("text-glow");
  });
});
```

Also add `combo: 0,` to `baseProps`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `rtk vitest run src/components/TypingArena.test.tsx`
Expected: FAIL — `combo` not a valid prop / combo text absent.

- [ ] **Step 3: Implement**

3a. `src/index.css` — append:

```css
@keyframes combo-pulse {
  from {
    transform: scale(1.25);
  }
  to {
    transform: scale(1);
  }
}
.combo-pulse {
  animation: combo-pulse 150ms ease-out;
}
```

3b. `src/components/TestHUD.tsx` — add import, prop, and block:

```tsx
import { COMBO_DISPLAY_THRESHOLD, comboTier } from "../utils/comboTier";
```

Add `combo: number;` to `LiveStatsProps` and `combo,` to the destructured params. Inside the root div, after the time block:

```tsx
      {combo >= COMBO_DISPLAY_THRESHOLD && (
        <div className="flex items-center">
          <span className="text-text-muted mr-2 text-xs tracking-widest uppercase">
            combo
          </span>
          <span
            key={combo}
            className={`inline-block w-10 text-right font-bold tabular-nums ${
              comboTier(combo) >= 3
                ? "text-signal text-glow combo-pulse"
                : comboTier(combo) === 2
                  ? "text-signal"
                  : "text-text-muted"
            }`}
          >
            ×{combo}
          </span>
        </div>
      )}
```

(`key={combo}` remounts the span per increment so the pulse animation replays.)

3c. `src/components/useTypingArena.tsx` — add `combo: number;` to its `TypingArenaProps` interface.

3d. `src/components/TypingArena.tsx` — add `combo: number;` to its `TypingArenaProps`, destructure `combo` from `props` alongside `words, wordStates, …`, and pass `combo={combo}` to `<LiveStats … />`.

3e. `src/App.tsx` — add `combo={engine.combo}` to the `<TypingArena … />` props.

- [ ] **Step 4: Run tests to verify they pass**

Run: `rtk vitest run src/components/TypingArena.test.tsx && rtk tsc`
Expected: PASS (7 tests in file), `tsc` PASS.

---

### Task 8: ResultsScreen unlocked callout

**Files:**
- Modify: `src/components/useResultsScreen.tsx`
- Modify: `src/components/ResultsScreen.tsx`

**Interfaces:**
- Consumes: `typingStore.lastUnlocked` (Task 6), `ACHIEVEMENTS` (Task 4).
- Produces: nothing downstream.

- [ ] **Step 1: Expose `lastUnlocked` in `useResultsScreen.tsx`**

```ts
  const lastUnlocked = useTypingStore((s) => s.lastUnlocked);
```

Add `lastUnlocked` to the returned object.

- [ ] **Step 2: Render the callout in `ResultsScreen.tsx`**

Add import:

```ts
import { ACHIEVEMENTS } from "../utils/achievements";
```

Destructure `lastUnlocked` from `useResultsScreen()` and resolve defs before the `return`:

```tsx
  const unlockedDefs = (_props.result ? [] : lastUnlocked)
    .map((id) => ACHIEVEMENTS.find((a) => a.id === id))
    .filter((a) => a !== undefined);
```

(When a `result` prop is injected — test/storybook usage — the store's `lastUnlocked` doesn't belong to it, so show nothing.)

Insert after the terminated banner, before the primary WPM block:

```tsx
      {unlockedDefs.length > 0 && (
        <div className="border-signal/40 bg-signal/10 mb-6 space-y-1.5 rounded-lg border px-4 py-3">
          {unlockedDefs.map((a) => (
            <div key={a.id} className="flex items-baseline gap-3 font-mono">
              <span className="text-signal text-xs tracking-widest uppercase">
                unlocked
              </span>
              <span className="text-glow text-signal text-sm font-bold">
                {a.name}
              </span>
              <span className="text-text-muted text-xs">{a.description}</span>
            </div>
          ))}
        </div>
      )}
```

- [ ] **Step 3: Verify**

Run: `rtk vitest run && rtk tsc`
Expected: both PASS.

---

### Task 9: StatsDrawer — Lifetime + Achievements sections

**Files:**
- Modify: `src/components/useStatsDrawer.tsx`
- Modify: `src/components/StatsDrawer.tsx`

**Interfaces:**
- Consumes: `settingsStore.lifetime` / `settingsStore.unlocked` (Task 5), `ACHIEVEMENTS` (Task 4).
- Produces: nothing downstream.

- [ ] **Step 1: Expose store fields in `useStatsDrawer.tsx`**

```ts
  const lifetime = useSettingsStore((s) => s.lifetime);
  const unlocked = useSettingsStore((s) => s.unlocked);
```

Add both to the returned object.

- [ ] **Step 2: Render sections in `StatsDrawer.tsx`**

Add import:

```ts
import { ACHIEVEMENTS } from "../utils/achievements";
```

Add helpers above the `StatsDrawer` component:

```tsx
function formatTime(sec: number) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function LifetimeStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-baseline justify-between">
      <span className="text-text-muted font-mono text-[10px] tracking-wider uppercase">
        {label}
      </span>
      <span className="text-text-primary font-mono text-sm font-bold tabular-nums">
        {value}
      </span>
    </div>
  );
}
```

Destructure `lifetime, unlocked` from `useStatsDrawer()`. Insert the two sections between "Personal Best" and "Trend Chart":

```tsx
            {/* Lifetime */}
            <div>
              <div className="text-text-muted mb-3 font-mono text-[10px] tracking-widest uppercase">
                Lifetime
              </div>
              <div className="border-line bg-panel grid grid-cols-2 gap-x-5 gap-y-2 rounded-lg border px-4 py-3">
                <LifetimeStat label="tests" value={lifetime.tests} />
                <LifetimeStat label="words" value={lifetime.words} />
                <LifetimeStat label="time" value={formatTime(lifetime.timeSec)} />
                <LifetimeStat label="combo" value={`×${lifetime.bestCombo}`} />
              </div>
            </div>

            {/* Achievements */}
            <div>
              <div className="text-text-muted mb-3 font-mono text-[10px] tracking-widest uppercase">
                Achievements · {Object.keys(unlocked).length}/{ACHIEVEMENTS.length}
              </div>
              <div className="space-y-2">
                {ACHIEVEMENTS.map((a) => {
                  const ts = unlocked[a.id];
                  return (
                    <div
                      key={a.id}
                      className={`border-line/60 bg-panel rounded-lg border px-3 py-2.5 ${
                        ts ? "" : "opacity-50"
                      }`}
                    >
                      <div className="flex items-baseline justify-between">
                        <span
                          className={`font-mono text-xs font-bold ${
                            ts ? "text-signal" : "text-text-muted"
                          }`}
                        >
                          {a.name}
                        </span>
                        {ts && (
                          <span className="text-text-muted font-mono text-[10px]">
                            {new Date(ts).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      <div className="text-text-muted mt-0.5 font-mono text-[10px]">
                        {a.description}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
```

- [ ] **Step 3: Verify**

Run: `rtk vitest run && rtk tsc`
Expected: both PASS.

---

### Task 10: Full validation + live verify

**Files:** none new.

- [ ] **Step 1: Full validate**

Run: `pnpm validate`
(= prettier:fix, lint, tsc -b, type:check, prettier:check)
Expected: all green. Fix any lint/format fallout from Tasks 1–9.

- [ ] **Step 2: Full test suite**

Run: `rtk vitest run`
Expected: all suites PASS (comboTier, useTypingEngine, achievements, settingsStore, TypingArena).

- [ ] **Step 3: Live verify (dev server)**

Run `pnpm dev` (port 5181) and check:
1. Type 5 correct words → `combo ×5` appears muted in HUD; wrong commit → disappears.
2. Click pitch rises after combo 5/15/30.
3. Finish a 15s+ test at 60+ WPM → ResultsScreen shows "UNLOCKED Signal Found" strip.
4. StatsDrawer shows Lifetime numbers and Achievements 1/13 with unlock date.
5. Retry/new test → callout gone; localStorage `rush_settings` contains `lifetime` + `unlocked`.

- [ ] **Step 4: Report** — summarize results to user; user decides on commit.
