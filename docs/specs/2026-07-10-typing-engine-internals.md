# RUSH — Typing Engine Internals

**Doc type:** Technical Reference · **Version:** 1.0 · **Date:** 2026-07-10

How RUSH actually works under the hood: keystroke handling, character/word
correctness checking, the countdown timer, scoring math, and the supporting
systems (pause, sound, heatmap, persistence).

---

## 01 · Overview

RUSH is a Monkeytype-style typing test. One test = one array of target words.
The user types into a **hidden `<input>`**; every keystroke is intercepted via
`onKeyDown`, never via the input's value change. The visible words are pure
render output — there is no contenteditable, no per-word inputs.

Three cooperating layers:

| Layer | File | Responsibility |
|---|---|---|
| Orchestrator | `src/useApp.tsx` | Wires engine + timer + stores + sounds; owns mode/word generation handlers |
| Engine | `src/hooks/useTypingEngine.ts` | Pure typing state machine: input, word states, char counts, end-of-test |
| Timer | `src/hooks/useTimer.ts` | 1-second tick; countdown in `time` mode, elapsed in all modes |

Plus two Zustand stores:

- **`typingStore`** (`src/store/typing/typingStore.ts`) — ephemeral session state: current `words`, `view` (`typing`/`results`), `phase`, `isPaused`, live `wpm`/`accuracy`/`timeDisplay`, `testResult`, and registered handler callbacks (`_onRetry`, `_onNew`, …) so deep children can trigger app-level actions without prop drilling.
- **`settingsStore`** (`src/store/settings/settingsStore.ts`) — persisted to `localStorage` under key `rush_settings`: visual mode, duration, language, caret style, sudden death, mute, last-5 history, best score.

---

## 02 · Modes & word generation

`VisualMode` = `time | words | punct | nums | quotes`. Internally these
collapse into just two engine modes (`visualModeToMode` in `useApp.tsx`):

- **`time`** — test ends when the countdown hits 0 (visual modes `time`, `punct`, `nums`)
- **`words`** — test ends when the last word is committed (visual modes `words`, `quotes`)

Word generation (`src/utils/generateWords.ts` via `generateWordsForMode` in `useApp.tsx`):

- **time-based modes** generate a fixed buffer of `TIME_WORD_BUFFER = 200` words — enough that nobody finishes them within a timed test. (There is no top-up if someone did; see Quirks.)
- **words mode** generates exactly `duration` words (here `duration` is reused as *word count*, default 25).
- **quotes mode** picks a random quote for the language (`getRandomQuote`) and splits its text on whitespace; the author is shown under the arena.
- Generation shuffles the language word list (`wordList.ts` / `wordListId.ts`, en/id), repeats it until `count` is reached, then per word: ~15% chance to become a random 1–4 digit number (if `nums`), else ~25% chance to get one of `, . ! ? ; :` appended (if `punct`).

Changing mode / duration / language regenerates words and resets the engine
(`handleVisualModeChange`, `handleDurationChange`, `handleLangChange`).
Switching to `words` mode also forces duration→25, other modes →30.

---

## 03 · Test lifecycle (phases)

`Phase` = `idle → running → finished`, owned by the engine.

1. **idle** — fresh words displayed, timer at full duration, nothing counted.
2. **running** — starts on the *first printable, non-space keystroke*. That same keystroke becomes the first character of input (`setCurrentInput(key)`).
3. **finished** — set by `endTest()`, triggered by: countdown reaching 0 (`time` mode), committing the last word (`words` mode), or a word error with sudden death on.

On finish, `onTestEnd` (wired in `useApp`) stores the `TestResult` in
`typingStore`, flips `view` to `results`, plays the completion arpeggio, and
persists the result to history/best.

`reset(newWords)` returns everything to idle: word 0 becomes `active`, all
counters/inputs/history cleared. The timer resets separately via a `resetKey`
counter bumped in `handleReset`.

---

## 04 · Keystroke handling — the core loop

All keys arrive at `handleKeyDownWrapper` (`src/components/useTypingArena.tsx`),
which handles app-level keys **before** the engine ever sees them:

- **Tab** → `preventDefault`; if paused, retry the same word set (`_onRetry`).
- **Escape** → `preventDefault`; reshuffle with brand-new words (`_onNew`). *(The engine has its own Escape branch that resets in place, but the wrapper intercepts Escape first, so that branch is effectively dead.)*
- **any key while paused** → just un-pauses; the keystroke is swallowed.
- everything else → `engine.handleKeyDown(e)`.

Inside the engine (`useTypingEngine.ts` → `handleKeyDown`), in order:

```
if paused or finished        → ignore
if phase === idle:
    printable non-space char → phase = running, currentInput = key   (test starts)
    anything else            → ignore
if key === " "               → COMMIT WORD (see §05)
if key === "Backspace"       → delete last char of currentInput (never crosses into previous words)
if key.length === 1          → per-char check (see below), then append to currentInput
```

**Per-character check (live, as you type):** for each printable key, the
engine compares it against the expected character at the caret position:

```ts
const expected = words[currentIndex];
const nextPos = currentInput.length;
if (nextPos < expected.length && key === expected[nextPos]) onCorrectChar();  // click sound
else setKeyErrors(prev => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));        // heatmap tally
```

Important: this live check only drives **feedback** — the click sound and the
`keyErrors` map (which key you pressed when wrong, used by the results
keyboard heatmap). It does **not** affect scoring. Typing past the end of the
word ("overflow") is always counted as an error press. The character is
appended to `currentInput` regardless of correctness — mistakes stay visible
until backspaced or committed.

---

## 05 · Word commit — where correctness is actually scored

Pressing **Space** commits the current word (empty input = space ignored, so
you can't skip words):

```ts
const expected = words[currentIndex];
const isCorrect = currentInput === expected;        // exact whole-string match
newStates[currentIndex] = isCorrect ? "locked-correct" : "locked-error";

setTotalTypedChars(prev => prev + currentInput.length);
setCorrectChars(prev => prev + (isCorrect ? expected.length : 0));
setLockedInputs(prev => ({ ...prev, [currentIndex]: currentInput }));
```

Key consequences of this design:

- **Scoring is word-granular.** A word only credits `correctChars` if the *entire* typed string equals the target. One wrong letter in a 9-letter word ⇒ 0 correct chars for that word, even though 8 letters matched. WPM and accuracy are therefore stricter than per-char scoring.
- `totalTypedChars` counts whatever you actually typed (including overflow chars); the space itself is never counted.
- The exact typed string is frozen in `lockedInputs[index]` so error words can be rendered with per-char red/green + red underline afterwards.
- `errors` in the final result = number of words in `locked-error` state.

After commit, three exits:

1. **Sudden death** (setting on + word wrong): word states are finalized and `endTest(terminated: true)` fires immediately.
2. **Last word in `words` mode**: `endTest(false)` — the test ends on the space after the final word.
3. **Otherwise**: next word becomes `active`, `currentIndex++`, `currentInput` cleared.

Word state machine per word:

```
pending → active → locked-correct
                 ↘ locked-error
```

---

## 06 · Timer & countdown

`useTimer.ts` runs a single `setInterval(…, 1000)` while
`isRunning && !isPaused` (isRunning = engine phase === `running`). Each tick:

- `elapsed + 1` (all modes) — this is the test clock used for WPM math.
- In `time` mode additionally `remaining − 1`; when it reaches 0 the interval self-clears and calls `onEnd()` → `engine.endTest()`.

Details worth knowing:

- Pausing tears the interval down (effect cleanup); resuming creates a fresh one. Elapsed simply stops advancing — pause time is never counted.
- Resets happen when `duration`, `mode`, or `resetKey` change (elapsed→0, remaining→duration). `resetKey` is a counter in `typingStore` bumped by `handleReset`.
- The engine never reads the timer state directly. `useApp` mirrors `elapsed` into a ref (`elapsedRef`) and hands the engine a stable `getElapsed()` — this avoids rebuilding engine callbacks every second while still letting `endTest`/snapshots read fresh time.
- Resolution is 1 second and interval-based, so it can drift slightly vs wall-clock under heavy load; there is no `Date.now()` anchoring.
- The header display flips meaning by mode: `time` shows `remaining`s (countdown), other modes show `elapsed`s (count-up).

**WPM sampling:** an effect in `useApp` runs on every `elapsed` change and
calls `engine.recordWpmSnapshot()`, appending `{ second, wpm }` (cumulative
WPM at that second) to `wpmHistory` — this becomes the results line chart and
the consistency input.

---

## 07 · Pause & focus system

The arena input must stay focused for keystrokes to register, so:

- The hidden input **refocuses itself on blur**, unless a modal is open (`document.querySelector("[data-modal]")`).
- Clicking anywhere in the arena focuses the input (or resumes if paused).

Auto-pause (both in `useApp`, only while `running`):

- **window blur** → pause.
- **any mouse movement** → pause. This is deliberate "hands on keyboard" enforcement — touching the mouse mid-test freezes the timer and blurs the words (5px blur + `PauseOverlay`).

Resume paths: click the arena, press any key (swallowed), or the overlay
button. While paused, <kbd>Tab</kbd> restarts with the same words and
<kbd>Esc</kbd> reshuffles new words.

---

## 08 · Stats math

`src/utils/calcStats.ts`:

```
minutes  = elapsedSeconds / 60
wpm      = round( correctChars / 5 / minutes )     // only fully-correct words count
rawWpm   = round( totalTypedChars / 5 / minutes )  // everything typed
accuracy = round( correctChars / totalTypedChars × 100 )   // 100 if nothing typed
```

The standard "5 chars = 1 word" convention. `elapsed` is clamped to ≥1s at
call sites (`elapsed || 1`) to avoid divide-by-zero in the first second.

**Consistency** (`calcConsistency`) = how steady your pace was, from the
per-second WPM snapshots: `100 − (stdDev / mean) × 100`, clamped to 0–100.
Fewer than 2 snapshots ⇒ 100. Because early snapshots use cumulative WPM
(which ramps up from the first second), consistency is naturally penalized a
little at test start.

---

## 09 · Test end & persistence

`endTest(terminated?)` assembles the `TestResult`:

| Field | Source |
|---|---|
| `wpm` / `rawWpm` / `accuracy` | `calcStats(correctChars, totalTypedChars, elapsed)` |
| `consistency` | `calcConsistency(wpmHistory)` |
| `errors` | count of `locked-error` words |
| `duration` | elapsed seconds at end |
| `wpmHistory` | per-second snapshots (line chart) |
| `keyErrors` | wrong-key press counts (results heatmap) |
| `terminated` | `true` only for sudden-death kills |
| `mode` | engine mode string |

`saveResult` (settingsStore) prepends a `HistoryEntry` to `history` (capped
at `MAX_HISTORY = 5`) and replaces `best` if the new WPM beats it. Both
persist through the Zustand `persist` middleware → `localStorage`. Note that
the current word in progress when time runs out is **not** counted at all —
only committed (spaced) words score.

---

## 10 · Rendering: WordDisplay, caret, scrolling window

`src/components/WordDisplay.tsx` renders each word by its state:

- **active** → `ActiveWord`: per-char live coloring — chars before the caret compare `currentInput[ci] === chars[ci]` (green `text-signal` / red `text-danger`), untyped chars dim, overflow chars (typed beyond word length) rendered in red after the word. The caret sits at `currentInput.length`.
- **locked-error** → `LockedErrorWord`: re-renders the word against the frozen `lockedInputs[wi]` string with per-char coloring plus a red underline across the word; overflow chars shown too.
- **locked-correct** → whole word in green with glow.
- **pending** → memoized `StaticWord`, dim.

So: **the red/green you see while typing is per-character; the score is
per-word.** Both comparisons are strict `===` on characters, so case and
punctuation matter.

**3-line scrolling window:** the container measures real line height by
comparing the first word's `top` to later words (fallback 44px), clips the
viewport to exactly 3 lines, and translates the word flow upward so the
active word's row stays on the middle line (`rowOffset = (activeRow − 1) ×
lineHeight`), with a 150ms ease transition. Line height is re-measured
whenever the word set changes.

---

## 11 · Sound & live heatmap

**Sound** (`src/hooks/useSound.ts`) — no audio files; tones are synthesized
with the Web Audio API (oscillator + exponential gain decay), lazily creating
one shared `AudioContext`:

| Event | Trigger | Tone |
|---|---|---|
| `playClick` | correct char (engine `onCorrectChar`) | square 880Hz, 40ms |
| `playError` | word committed wrong (`onWordError`) | sawtooth 220Hz, 80ms |
| `playComplete` | test end | sine arpeggio C5–E5–G5 |

Mute is a persisted setting checked at call time.

**Live heatmap** (`useTypingArena.tsx` → `KeyboardHeatmap`): derived on every
render from the current input only — `activeKeys` = unique chars typed in the
current word; `wrongKeys` = those that mismatch the expected char at their
position. Resets naturally each word. The *results* heatmap instead uses the
accumulated `keyErrors` map from the whole test.

---

## 12 · Quirks & edge cases (intentional or notable)

- **First keystroke is special-cased.** The keypress that starts the test goes through the `idle` branch: it becomes input but fires no click sound and is never tallied into `keyErrors`, even if wrong.
- **Engine's Escape/Tab branches are shadowed.** `handleKeyDownWrapper` intercepts both before the engine, so the engine's `reset(words)`-on-Escape never runs in the real app (it still matters for direct engine tests).
- **Word-granular accuracy** can feel harsh: `accuracy` drops by a whole word's chars for one typo that's committed. Backspacing and fixing before Space keeps full credit.
- **Backspace never crosses word boundaries.** Once a word is committed it is immutable (`lockedInputs` is the permanent record).
- **No word top-up in time mode.** 200 buffered words ≈ 400 WPM × 30s headroom; typing past the buffer in an extreme custom duration would run out of words.
- **`keyErrors` records the key you pressed**, not the character you missed — the heatmap shows *where your fingers went wrong*, not which targets were missed.
- **Mouse movement pauses the test** — surprising the first time, deliberate design.
- **Timer is second-granular**, so a test ended by countdown has `duration === configured duration` exactly; WPM in the first second uses the `|| 1` clamp.

---

## 13 · File map

```
src/
  useApp.tsx                    orchestrator hook: wiring, handlers, effects
  App.tsx                       view switch: TypingArena ↔ ResultsScreen
  hooks/
    useTypingEngine.ts          ★ core state machine (keys, words, scoring counters)
    useTimer.ts                 ★ 1s tick, countdown + elapsed
    useSound.ts                 WebAudio synth (click/error/complete)
    usePunctuation.ts           punct/nums option wrapper over generateWords
  store/
    typing/typingStore.ts       session state + registered handlers
    settings/settingsStore.ts   persisted settings, history(5), best
  utils/
    calcStats.ts                ★ WPM / raw / accuracy / consistency
    generateWords.ts            ★ shuffle + punct/nums mutation
    quotes.ts                   quote bank (en/id)
    wordList.ts, wordListId.ts  language word banks
  components/
    TypingArena.tsx             arena layout, hidden input, overlays
    useTypingArena.tsx          ★ key wrapper (Tab/Esc/pause), focus, live heatmap keys
    WordDisplay.tsx             ★ per-char rendering + 3-line scroll window
    Caret.tsx                   line/underline caret
    TestHUD.tsx                 live WPM/acc/time readout
    PauseOverlay.tsx            paused blur overlay
    ResultsScreen.tsx           final stats, chart, heatmap
    WpmLineChart.tsx            recharts WPM-over-time
    KeyboardHeatmap.tsx         live + results keyboard visualization
    ConfigDrawer.tsx            mode/duration/lang/settings UI
    StatsDrawer.tsx             history + best scores
```

★ = the files that define the core behavior documented here.
