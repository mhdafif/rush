# Mechanical Keyboard — Design Spec

- Date: 2026-11-29
- Status: implemented (Tasks 1–7); recorded samples (Task 8) pending CC0 sourcing
- Version: v1.4 (start screen with the showcase keyboard; the camera keeps the keyboard in frame at every angle)
- Approach: A — plain three.js behind an imperative scene class
- Reference mockup: `.superpowers/brainstorm/5927-1795951744/content/keyboard-3d-v4.html`

---

## 01 · Overview

Rush gets a real 3D mechanical keyboard and mechanical typing sounds, inspired by keyboard.jingfu.design. No assets, models, logos or audio are copied from that site or from any brand.

Goals:

1. A 3D mechanical keyboard (75% layout, aluminium case, sculpted keycaps, volume knob) that reacts to every keystroke: the key travels down and glows amber when correct, red when wrong.
2. A Keyboard view setting: Compact, Showcase or Off. Showcase is the default: on first load the page is a start screen with a large **RUSH** title, the full-width 3D keyboard (rotatable) and "press enter to start". After that, the keyboard sits fixed under the words and cannot be rotated.
3. Three keycap colourways: Carbon, Retro, Arctic.
4. Seven typing-sound profiles, using CC0 recordings where verified, with synthesized fallbacks.
5. A volume control: slider, the existing mute button, and the 3D knob.

Non-goals are listed in section 11.

---

## 02 · Decisions

| Topic | Decision |
|---|---|
| Rendering | three.js `WebGLRenderer` (not WebGPU), no React Three Fiber |
| Code shape | Imperative `KeyboardScene` class + thin React wrapper; keystrokes bypass React |
| Glow | Emissive keycap + additive light planes under/around the key. No bloom post-processing (it washed out light colourways). |
| Exposure | Per-colourway tone-mapping exposure, environment intensity and sun intensity |
| Views | Compact / Showcase / Off, default Showcase |
| Rotation | Only on the start screen (rotate, zoom, double-click reset), with an auto-fit camera so the keyboard never clips; locked in a fixed framing everywhere else |
| Sounds | 7 profiles, default Thock; Retro beep reproduces today's behaviour exactly |
| Audio format | Mono WAV one-shots (no MP3/AAC encoder padding → no added latency) |
| Recordings | CC0 only, verified per file; each profile falls back to its synth recipe until verified |
| Fallback | Existing 2D `KeyboardHeatmap` (live variant) when WebGL is missing, reduced motion is on, or the 3D chunk fails to load |
| Loading | three.js lives in a lazy-loaded chunk |
| Git | No commits unless the user asks |

---

## 03 · Settings

New fields in `ISettingsState` (`src/store/settings/ISettingsStore.ts`), persisted by the existing zustand `persist` middleware. Old persisted state merges with the new defaults. The persist `version` is 1: a one-time `migrate` from version 0 turns a saved `keyboardView: "compact"` into `"showcase"`, so existing visitors see the new start page.

| Field | Type | Default |
|---|---|---|
| `keyboardView` | `"compact" \| "showcase" \| "off"` | `"showcase"` |
| `colorway` | `"carbon" \| "retro" \| "arctic"` | `"carbon"` |
| `soundProfile` | `"thock" \| "creamy" \| "clacky" \| "clicky" \| "typewriter" \| "retro" \| "off"` | `"thock"` |
| `volume` | `number` (0–100) | `60` |
| `muted` | `boolean` (existing) | `false` |

New actions: `setKeyboardView`, `setColorway`, `setSoundProfile`, `setVolume` (clamped to 0–100, rounded).

UI:

- `ConfigDrawer` gets a **Keyboard** section (view segmented control, colourway swatches) and a **Sound** section (profile list with name and one-line description, volume slider). Picking a profile plays a press + release preview.
- The Header mute button stays and keeps toggling `muted`.
- Scrolling over the 3D knob calls `setVolume(volume ± 4)` and plays a preview press.

Profile descriptions (UI copy):

| Profile | Description |
|---|---|
| Thock | deep, lubed linear switches |
| Creamy | soft, muted tactile bump |
| Clacky | bright, hard-plastic linear |
| Clicky | sharp click on every press |
| Typewriter | metal strike, bell on Enter |
| Retro beep | Rush's original synth click |
| Off | no typing sounds |

---

## 04 · Sound behaviour

Today: `useApp` wires `onCorrectChar(combo)` to `playClick(comboTier(combo))` (pitch steps up per combo tier), `onWordError` to `playError`, and `onTestEnd` to `playComplete`.

New behaviour per profile:

| Profile | Key down | Key up | Correct char | Word error | Test complete |
|---|---|---|---|---|---|
| Retro beep | — | — | `playClick(tier)` exactly as today | `playError` | `playComplete` |
| Thock / Creamy / Clacky / Clicky / Typewriter | press sample (or synth) | release sample (or synth) | — (replaced by key down) | `playError` | `playComplete` |
| Off | — | — | — | — | `playComplete` |

Rules:

- Mechanical press/release fires for every physical key while the arena is focused, including Space, Backspace, Enter, Tab and Esc.
- Auto-repeat is ignored: skip when `e.repeat` is true.
- Combo tier still matters for mechanical profiles: playback rate is multiplied by `1 + 0.015 × tier` (tiers 0–3), on top of a random ±3% jitter.
- "Big" keys (Space, Enter, Backspace, Shift, Tab, CapsLock) use their dedicated samples when present, otherwise the regular sample at 0.85× playback rate.
- Typewriter plays a bell on Enter.
- All sounds, including error and complete, go through the master gain, so volume and mute apply to everything.
- Mute is honoured immediately (master gain = 0) without unloading anything.

---

## 05 · Sound engine and recordings

### Engine

New module `src/audio/soundEngine.ts`, a singleton outside React:

```ts
type KeyPhase = "press" | "release";

interface SoundEngine {
  setProfile(id: SoundProfileId): void;   // triggers lazy sample load for that profile
  setVolume(v: number): void;             // 0–100, master gain = (v/100)^2 × 1.4
  setMuted(m: boolean): void;
  key(phase: KeyPhase, code: string, tier: ComboTier): void; // mechanical profiles only
  correctChar(tier: ComboTier): void;     // retro profile only
  error(): void;
  complete(): void;
  preview(): void;                        // plays the current profile once (drawer / knob feedback)
}
```

- The `AudioContext` is created lazily on the first user gesture and resumed if suspended.
- Graph: every voice → master `GainNode` → destination.
- Samples are fetched and decoded with `decodeAudioData` the first time a profile is selected, then cached per profile.
- If a profile's samples are missing or fail to load or decode, that profile plays its synth recipe silently. Nothing is logged, because the lint config warns on `console`.

Supporting files:

- `src/audio/profiles.ts`: profile metadata (id, name, description), synth recipe, and an optional sample manifest.
- `src/audio/synth.ts`: the `noise()`/`tone()` voice builders and the synth recipes, ported from the v4 mockup.
- `src/hooks/useSound.ts`: refactored into a thin hook that pushes `soundProfile`, `volume` and `muted` from the settings store into the engine and exposes `correctChar`, `error` and `complete` to `useApp`. The `playClick(tier)` synth stays as the Retro recipe.

### Sample layout

```
public/sounds/
  LICENSES.md
  thock/       press-1..4.wav  release-1..2.wav  space-press.wav  space-release.wav  enter-press.wav
  creamy/      (same set)
  clacky/      (same set)
  clicky/      (same set)
  typewriter/  (same set) + bell.wav
```

File rules:

- Mono, 44.1 kHz, 16-bit WAV.
- Trimmed so the transient starts within 2 ms of the file start.
- Each file ≤ 150 ms, except `bell.wav` ≤ 1 s.
- Peak-normalised to −3 dBFS.
- About 90 KB per profile, loaded only when that profile is selected.

### Sourcing process

1. Search Freesound with the licence filter set to Creative Commons 0, plus OpenGameArt CC0. Starting candidates are grcekh's HHKB Pro Hybrid recording and eklee's key presses.
2. Open each file's own page and confirm the licence field says CC0. A search snippet or a third-party write-up is not proof.
3. The user downloads the files, since Freesound requires a login.
4. Slice, trim, normalise and convert with `ffmpeg`, which is not installed yet (`brew install ffmpeg`).
5. Add one row per file to `public/sounds/LICENSES.md`: profile, file, source URL, author, licence, date verified.

Acceptance rule: a profile switches from synth to samples only when all of its files exist **and** all of its `LICENSES.md` rows are filled in. Until then it ships with its synth recipe, so implementation is not blocked by sourcing.

---

## 06 · 3D keyboard architecture

### Files

```
src/components/keyboard3d/
  KeyboardScene.ts       imperative three.js scene (no React)
  Keyboard3D.tsx         React wrapper: mounts/disposes the scene, syncs settings (lazy chunk)
  KeyboardStage.tsx      chooses 3D vs 2D fallback, handles lazy load + Suspense + error boundary
  keyboardBus.ts         holds the active scene so TypingArena can call press/release without importing three
  layout.ts              75% layout rows: [code, label, units, class, shiftLabel]
  colorways.ts           Carbon / Retro / Arctic material + lighting values
  legendAtlas.ts         draws all legends into one 2048² canvas texture (128 px cells)
  capabilities.ts        hasWebGL(), prefersReducedMotion()
```

Dependencies: `three` (pinned exact version) and `@types/three` (dev). Addons used: `OrbitControls`, `RoundedBoxGeometry`, `RoomEnvironment`.

### Scene API

```ts
type KeyTone = "ok" | "bad";
type StageMode = "compact" | "showcase-idle" | "showcase-running";

class KeyboardScene {
  constructor(container: HTMLElement, opts: { colorway: ColorwayId; volume: number; mode: StageMode });
  press(code: string, tone: KeyTone): void;
  release(code: string): void;
  setMode(mode: StageMode): void;        // animates the camera to the framing for that mode
  setColorway(id: ColorwayId): void;
  setVolume(v: number): void;            // turns the knob
  releaseAll(): void;                    // lifts every key (window blur, input blur, Meta keyup)
  onKnobWheel: ((delta: number) => void) | null;
  onContextLost: (() => void) | null;
  resize(): void;
  dispose(): void;                        // frees geometries, materials, textures, renderer, listeners
}
```

Keys are addressed by `KeyboardEvent.code`, which doesn't depend on the OS keyboard layout. Legends are QWERTY.

### Geometry and look (from mockup v4)

- **Layout:** 75%. Function row with Esc, F1–F12, Del and the knob. Nav column with PgUp, PgDn, Home, End. Arrow cluster. 6.25u space bar.
- **Case:** a `RoundedBoxGeometry` base plus an extruded rounded-rect ring (with a hole and bevel) forming the raised bezel, and a dark recessed plate.
- **Keycaps:** `RoundedBoxGeometry`, with top vertices scaled inward (taper). Height per row is `[.52, .52, .48, .45, .48, .5]` and tilt per row is `[.16, .12, .05, 0, -.06, -.1]` rad. Geometry is cached per (width, height).
- **Legends:** one plane per key using a UV region of the shared atlas. Redrawn on colourway change.
- **Knob:** a metal cylinder with an amber indicator. Rotation = `135° − volume × 2.7°`.
- **Lighting:** hemisphere light, a key directional light with PCF soft shadows onto a shadow-only ground plane, a cool rim light, and `RoomEnvironment` through PMREM. Tone mapping is ACES Filmic.
- **Feedback:**
  - Key down: the key moves down 0.16 units, fast.
  - Key up: it springs back.
  - Glow: starts at 1 and decays at 2.2/s after release, or 0.3/s while the key is held.
  - Correct keys glow amber `#F5A623`; wrong keys glow red `#F43F5E`.
  - Light colourways switch the glow planes to normal blending and lower the emissive strength.
- **Showcase idle ripple:** keys within 3.2 units of a pressed key get a delayed, weaker amber glow.

### Colourways

| Id | Case | Alphas / Mods / Accent | Exposure / Env / Sun |
|---|---|---|---|
| carbon | `#4a515c`, metal 0.9 | `#2a3038` / `#4a525e` / `#F5A623` | 1.05 / 0.8 / 2.4 |
| retro | `#bdb5a2`, metal 0.25 | `#ece6d8` / `#a6a292` / `#e1622a` | 0.72 / 0.45 / 1.6 |
| arctic | `#c4cad3`, metal 0.75 | `#f5f7fa` / `#c5ccd6` / `#2DD4BF` | 0.70 / 0.45 / 1.6 |

---

## 07 · App integration

### Where the keyboard appears

| `keyboardView` | Idle (phase `idle`) | Running | Paused | Results |
|---|---|---|---|---|
| compact | hidden (opacity-0, as today) | 3D compact under the words | dimmed (opacity-10) | not shown |
| showcase | first load: start screen (title, full-width keyboard, "press enter to start"); after that: fixed compact keyboard under the words | fixed compact framing; no rotation | dimmed | not shown |
| off | none | none | none | not shown |

The results screen keeps the 2D error heatmap.

### Start screen

- Shown once per page load, only when `keyboardView` is Showcase and the phase is idle. State: `intro` in the typing store (initially `true`, not persisted). Switching to Compact or Off clears it.
- Layout: the header is hidden (it fades out like it does while typing, and comes back after Enter). The keyboard wrap becomes `fixed` from the top of the page to just above the footer. A large title sits on top: the header's logo (the `RushMark` icon plus **RUSH**, amber `text-signal`, mono bold) scaled to `text-5xl`/`sm:text-7xl`, the keyboard stage fills the middle (full viewport width), and a "press enter to start" button plus a "drag to rotate · scroll to zoom · double-click to reset" hint (hidden on small screens) sit at the bottom. The words, quote author and shortcut hints stay in the layout but are `invisible`.
- Keys: every key presses the matching 3D key with its sound and ripple, but nothing is typed. Enter (or clicking the button) clears `intro`; the words appear and the keyboard animates to the fixed compact framing. Tab, Space and Enter have their default prevented.
- After a test, returning to the typing view never shows the start screen again until the page reloads.

### Keystroke flow

`TypingArena`'s hidden input gets an `onKeyUp` handler next to the existing `onKeyDown`.

On key down, before any React state work:

1. Skip if `e.repeat`.
2. Work out the tone. For a printable key, `bad` if `e.key !== expectedWord[currentInput.length]`, otherwise `ok`. Non-printable keys are `ok`.
3. Call `soundEngine.key("press", e.code, comboTier(combo))`.
4. Call `sceneRef.current?.press(e.code, tone)`.
5. Then run the existing `handleKeyDownWrapper` logic unchanged.

On key up: `soundEngine.key("release", e.code, tier)` and `sceneRef.current?.release(e.code)`.

`useApp` changes `onCorrectChar` to call `correctChar(tier)` (Retro only) instead of `playClick`. `onWordError` and `onTestEnd` keep calling `error()` and `complete()`.

`KeyboardStage` replaces the direct `KeyboardHeatmap` render inside the existing `data-testid="live-keyboard-wrap"` container. The mounted scene registers itself in `keyboardBus`, and `TypingArena` calls `pressKey`/`releaseKey` from the bus. The bus only has a type import from the scene, so the main bundle never pulls in three.js.

The keyboard stage gets `pointer-events-auto` only on the start screen. In every other state the wrap is `pointer-events-none`, so the canvas never catches drags. The scene also sets `controls.enabled = false` outside `showcase-idle`, so a drag in progress stops when the start screen closes.

---

## 08 · Performance and focus

- **Render on demand:** the animation loop runs only while something is moving: a key not at rest, any glow above 0, a camera move, OrbitControls damping, or auto-rotate (Showcase idle only). Otherwise the loop stops, and the next `press`, a pointer drag or a mode change restarts it. It also stops while `document.hidden`.
- **Pixel ratio:** capped at 1.5 in Compact and 2 in Showcase. The shadow map is 1024² in Compact and 2048² in Showcase.
- **Resize:** `resize()` renders synchronously after `setSize`, because `setSize` clears the canvas and waiting for the next frame shows a blank flash during the stage's height transition.
- **Stage size:** on the start screen the stage fills the space between the title and the hint (`h-full` in a `flex-1` box); everywhere else it is 240 px tall (`h-60`).
- **Auto-fit camera (start screen):** the scene stores the 8 corners of the board's bounding box around its centre, which is also the orbit target. Each frame (after any camera animation) it computes the distance at which every corner fits the view for the current polar and azimuth angles, takes the larger of that and 0.8 × the worst case over 36 azimuths at the same polar angle, adds an 8% margin, multiplies by the user's zoom (0.8–1.8, wheel steps of 1.1×) and eases the camera toward it. Rotating up, down or around therefore never clips the keyboard, and its size changes by at most 25% during auto-rotate. OrbitControls' own zoom is off; double-click and mode changes reset zoom to 1. Resizing on the start screen refits the distance without resetting the angle.
- **Glow planes:** hidden (`visible = false`) while a key's glow is 0, so idle frames skip them.
- **WebGL probe:** `hasWebGL()` runs once per session and releases its probe context.
- **Lazy loading:** `Keyboard3D` is loaded with `React.lazy`. The chunk starts loading when the typing arena mounts with `keyboardView !== "off"`. While it loads, the 2D keyboard is shown.
- **Latency:** sound and scene calls run synchronously on key down, before React state updates. Target: no measurable increase in keydown-to-render time compared with today.
- **Focus:**
  - The canvas has `tabIndex=-1`.
  - Clicking or dragging the canvas bubbles to the arena's existing click handler, which refocuses the hidden input (and resumes a paused test).
  - The existing `onBlur` refocus stays as a safety net.
- **Mouse-move pause:** any mouse movement during a running test pauses it (`useApp`), including over the keyboard, which is not interactive while typing. Clicking the arena resumes.
- **Scroll:** the wheel zooms only on the start screen; over the knob it changes the volume instead. Everywhere else the canvas ignores pointer input, so the page scrolls normally.

---

## 09 · Fallbacks

| Condition | Result |
|---|---|
| No WebGL (`hasWebGL()` false) | 2D `KeyboardHeatmap` live variant; Showcase behaves like Compact |
| `prefers-reduced-motion: reduce` | 2D `KeyboardHeatmap`; sounds unaffected |
| 3D chunk fails to load | 2D keyboard for the rest of the session. The app adds no log, though React's default error reporting may still print the caught error |
| WebGL context lost | dispose the scene, switch to 2D for the session (module-level flag survives typing ↔ results remounts) |
| A key's keyup never arrives (Cmd held on macOS, focus moved to a modal) | all keys are released on hidden-input blur, on Meta keyup and on window blur |
| Persisted settings hold an unknown value | the store's persist `merge` resets that field to its default |
| Samples missing or undecodable | that profile uses its synth recipe |
| `AudioContext` unavailable | silent; no errors thrown |

The 2D fallback keeps its current `aria-label="live typing keyboard"`, `data-key`, `data-active` and `data-tone` attributes. jsdom has no WebGL, so the existing `TypingArena.test.tsx` tests run against the fallback and keep passing.

---

## 10 · Verification

- `pnpm test`: the existing suite passes. No new tests unless the user asks.
- `pnpm type:check`, `pnpm lint` and `pnpm prettier:check` are clean.
- Headless Chrome screenshots (SwiftShader) of the start screen (default, top-down, low and side angles, at 1400×900 and 390×844), the view after Enter, and typing, in all three colourways. Check the light colourways for washout and that no angle clips the keyboard.
- Manual checks:
  - Each sound profile, volume, mute and the knob wheel.
  - Rotating and double-click reset work on the start page; the keyboard ignores the mouse while typing.
  - Page scroll works during a test.
  - Reduced-motion and no-WebGL fallbacks.
- Bundle: confirm three.js is in a separate lazy chunk and record its gzipped size.

---

## 11 · Out of scope and risks

Out of scope:

- RGB lighting modes beyond the reactive glow
- Exploded case view and switch inspection
- Other layouts (ISO, 60%, full-size) and non-QWERTY legends
- A 3D version of the results-screen heatmap
- WebGPU

Risks:

| Risk | Mitigation |
|---|---|
| Not enough verified CC0 recordings | Synth fallback per profile; profiles switch individually |
| GPU cost on low-end machines | Render on demand, capped pixel ratio, Off view, 2D fallback |
| Input latency regression | Synchronous calls before React work; no React re-render per keystroke |
| three.js bundle size | Lazy chunk, loaded only when the keyboard is shown |
