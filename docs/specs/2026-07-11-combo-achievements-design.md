# RUSH — Combo Meter & Achievements Design

**Doc type:** Design Spec · **Version:** 1.0 · **Date:** 2026-07-11 · **Status:** Approved for planning

Two gamification features for RUSH: a **combo meter** (consecutive correct
words with visual + audio escalation during the test) and an **achievements
system** (badges checked at test end, backed by a lifetime stats accumulator,
displayed in the StatsDrawer). Neither changes WPM/accuracy math or the
existing persisted history/best shape.

---

## 01 · Decisions (locked)

| Question | Decision |
|---|---|
| Combo role | Pure feedback + records. No effect on WPM/accuracy; best combo saved per test (`TestResult.maxCombo`) and lifetime. |
| Combo rules | Per-word, forgiving: +1 per correct word commit; reset to 0 only on a wrong word commit. Backspace-fixing a typo before Space keeps the streak. |
| Unlock UX | Newly unlocked badges announced as a callout strip on the ResultsScreen. No toast system. |
| Badge integrity | Performance badges (speed/accuracy categories) require a minimum test length (§05). Combo/endurance/dedication badges always count. |
| Architecture | Approach A: combo state lives inside `useTypingEngine`; achievements are a pure module called from `settingsStore.saveResult`. |

## 02 · Combo — engine changes

File: `src/hooks/useTypingEngine.ts`

New state: `combo: number`, `maxCombo: number` (both start 0).

In the existing Space-commit branch:

- word correct → `combo = combo + 1`, `maxCombo = max(maxCombo, combo + 1)`
- word wrong → `combo = 0`

`reset()` clears both — so Escape reshuffle, Tab retry, mode/duration/lang
changes all reset for free. Sudden-death and last-word exits need no special
handling; `maxCombo` is already final when `endTest()` runs.

`TestResult` gains two fields:

- `maxCombo: number` — highest streak reached during the test.
- `wordsTyped: number` — count of words committed as `locked-correct`
  (correct words only), derived from `wordStates` at test end. Needed for
  lifetime word totals; nothing records this today.

Callback signature change: the engine calls `onCorrectChar?.(combo)`
(current streak as argument) instead of `onCorrectChar?.()`, so the sound
layer can escalate pitch without new wiring. The existing call site in
`useApp` is the only consumer.

## 03 · Combo — HUD display & escalation

Combo renders in the existing `LiveStats` strip (`src/components/TestHUD.tsx`)
as a fourth item: `wpm · acc · time · combo`.

**Data path:** direct engine prop — `engine.combo` flows
`App → TypingArena → LiveStats`, alongside the existing engine props
(`currentInput`, `wordStates`, …). It must NOT go through the typingStore
live-stats sync, which only updates once per second; combo updates per word.

**Escalation tiers** (existing STRATA utility classes only):

| Combo | Tier | Visual |
|---|---|---|
| 0–4 | 0 | hidden |
| 5–14 | 1 | shown, `text-text-muted` |
| 15–29 | 2 | `text-signal` |
| 30+ | 3 | `text-signal text-glow` + brief scale pulse on each increment |

A wrong commit drops combo to 0, which hides the meter (back under the
display threshold). That disappearance plus the existing `playError` sound IS
the combo-break feedback — no separate banner or sound.

## 04 · Sound escalation

File: `src/hooks/useSound.ts`

`playClick` gains an optional tier parameter (default 0). Click frequency
steps up one whole tone per tier:

| Tier | Combo | Frequency |
|---|---|---|
| 0 | 0–4 | 880 Hz (current) |
| 1 | 5–14 | ~988 Hz |
| 2 | 15–29 | ~1109 Hz |
| 3 | 30+ | ~1245 Hz |

The combo→tier mapping is one shared helper (used by both HUD and sound),
applied in `useApp` where `onCorrectChar(combo)` is wired to `playClick`.
Tone type/duration/gain unchanged. No new sounds.

## 05 · Achievements — pure module

New file: `src/utils/achievements.ts`. No React, no store imports; fully
unit-testable.

```ts
export interface LifetimeStats {
  tests: number;      // completed tests (any mode/length)
  words: number;      // lifetime correct words (sum of wordsTyped)
  timeSec: number;    // lifetime seconds typed (sum of result.duration)
  bestCombo: number;  // max of all maxCombo
}

export interface AchievementCtx {
  result: TestResult;
  lifetime: LifetimeStats;  // AFTER this test is accumulated
  eligible: boolean;        // min-length guard, computed by caller
  suddenDeath: boolean;     // was sudden death on for this test
}

export interface AchievementDef {
  id: string;               // stable, persisted — never rename
  name: string;
  description: string;
  category: "speed" | "accuracy" | "combo" | "endurance" | "dedication";
  perfGuarded: boolean;     // true → only unlockable when ctx.eligible
  check(ctx: AchievementCtx): boolean;
}

export const ACHIEVEMENTS: AchievementDef[];

// Returns ids newly unlocked by this test (already-unlocked ids never repeat).
export function checkAchievements(
  ctx: AchievementCtx,
  unlockedIds: ReadonlySet<string>
): string[];
```

**Eligibility rule** (computed inside `saveResult` — settingsStore already
owns `visualMode`, `duration`, `suddenDeath`):

- time modes (`time` / `punct` / `nums`): configured duration ≥ 15 s
- `words` mode: configured word count ≥ 25
- `quotes` mode: total committed words ≥ 20, computed as
  `result.wordsTyped + result.errors` (a quote test only ends after every
  word is committed, so this equals the quote length)

**Launch badge set (13):**

| id | Name | Category | Guarded | Unlock condition |
|---|---|---|---|---|
| `wpm-60` | Signal Found | speed | yes | `result.wpm ≥ 60` |
| `wpm-80` | High Frequency | speed | yes | `result.wpm ≥ 80` |
| `wpm-100` | Three Digits | speed | yes | `result.wpm ≥ 100` |
| `wpm-120` | Overclocked | speed | yes | `result.wpm ≥ 120` |
| `acc-100` | Zero Noise | accuracy | yes | `result.accuracy === 100` |
| `consistency-90` | Steady Hand | accuracy | yes | `result.consistency ≥ 90` |
| `combo-10` | Chain Reaction | combo | no | `result.maxCombo ≥ 10` |
| `combo-25` | Unbroken | combo | no | `result.maxCombo ≥ 25` |
| `combo-50` | Flow State | combo | no | `result.maxCombo ≥ 50` |
| `deathproof` | Deathproof | endurance | no | `suddenDeath && !result.terminated && (result.duration ≥ 30 || result.wordsTyped ≥ 25)` |
| `tests-10` | Regular | dedication | no | `lifetime.tests ≥ 10` |
| `tests-100` | Resident | dedication | no | `lifetime.tests ≥ 100` |
| `words-10k` | Ten Thousand | dedication | no | `lifetime.words ≥ 10000` |

Multiple badges may unlock on one test (e.g. first great run hits `wpm-60`
and `combo-10` together); all are returned and all render in the callout.

## 06 · Persistence — settingsStore additions

File: `src/store/settings/settingsStore.ts` (+ `ISettingsStore.ts`)

Two new persisted fields (Zustand `persist` shallow-merge fills defaults for
existing users — no migration):

- `lifetime: LifetimeStats` — default all zeros
- `unlocked: Record<string, number>` — badge id → unlock timestamp, default `{}`

`saveResult(result, lang)` additionally:

1. Accumulates `lifetime` (tests +1, words += `result.wordsTyped`,
   timeSec += `result.duration`, bestCombo = max).
2. Computes `eligible` from its own settings state + result (§05).
3. Runs `checkAchievements` against the post-accumulation lifetime and the
   current unlocked set; merges new ids (with `Date.now()`) into `unlocked`.
4. **Returns the newly unlocked ids** (`string[]`, previously `void`).

Session-side: `typingStore` gains `lastUnlocked: string[]` (not persisted).
`useApp.onTestEnd` sets it from `saveResult`'s return value;
`handleRetry`/`handleNew` clear it to `[]`.

## 07 · Display — ResultsScreen callout & StatsDrawer

**ResultsScreen** (`src/components/ResultsScreen.tsx`): when `lastUnlocked`
is non-empty, render an unlocked strip above the stats — one row per badge:
"UNLOCKED" label + badge name (signal color, `text-glow`) + description
(muted). The existing completion arpeggio already plays at this moment; no
extra sound.

**StatsDrawer** (`src/components/StatsDrawer.tsx`): two new sections
following the drawer's existing section pattern (mono uppercase 10px label +
`border-line bg-panel` rounded cards):

- **Lifetime** — compact stat row: tests · words · time typed · best combo.
- **Achievements** — all 13 badges listed in definition order. Unlocked:
  name in signal color + unlock date. Locked: dimmed, with the description
  visible as the "how to get it" hint. No hidden/secret badges.

## 08 · Testing

Vitest, following the existing `TypingArena.test.tsx` pattern.

- **Engine:** combo increments on correct commit; resets on wrong commit;
  backspace-fixed word still increments; `maxCombo` survives a late streak
  break; `maxCombo`/`wordsTyped` present in `TestResult` for all three end
  paths (timer end, last word, sudden death); `reset()` zeroes both.
- **Achievements module:** threshold edges (exactly 60 WPM unlocks
  `wpm-60`); `perfGuarded` badges blocked when `eligible: false` while combo
  badges still unlock; already-unlocked ids never returned again; dedication
  badges unlock when the accumulated lifetime crosses the threshold;
  `deathproof` requires sudden death on, not terminated, and the length gate.
- **Store:** `saveResult` accumulates lifetime stats, merges unlocks with
  timestamps, returns only new ids; existing history/best behavior unchanged.

## 09 · Out of scope (explicitly)

- XP / levels / rank tiers (future; achievements lay the groundwork)
- Daily challenge / seeded word generation
- Toast/notification system
- Per-mode personal bests (separate feature)
- Any change to WPM/accuracy scoring or history/best data shapes
