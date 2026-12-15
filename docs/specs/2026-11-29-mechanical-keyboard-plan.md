# Mechanical Keyboard — Implementation Plan

- Date: 2026-11-29
- Spec: `docs/specs/2026-11-29-mechanical-keyboard-design.md` (v1.4)
- Status: Tasks 1–7 implemented and reviewed; Task 8 waits for CC0 recordings. Section 13 lists every change made after the task text above, and wins where they differ.
- Reference mockup: `.superpowers/brainstorm/5927-1795951744/content/keyboard-3d-v4.html`
- For agentic workers: use the `subagent-driven-development` skill (recommended) or the `executing-plans` skill to run this plan task by task. Steps use `- [ ]` checkboxes.

---

## 01 · Overview

**Goal:** add a rotatable 3D mechanical keyboard with three colourways, seven typing-sound profiles with a volume control, and a Compact / Showcase / Off view setting to Rush.

**Architecture:**

- **Sound:** a singleton `soundEngine` (Web Audio) owns all sound. Each mechanical profile uses its synth recipe until verified CC0 samples are added.
- **3D keyboard:** a plain three.js `KeyboardScene` class renders the keyboard. It is mounted by a lazy `Keyboard3D` React component, and `KeyboardStage` falls back to the existing 2D `KeyboardHeatmap`.
- **Keystrokes:** `TypingArena` reaches the scene through `keyboardBus`, so keystrokes never trigger a React re-render and three.js stays out of the main bundle.

**Tech stack:**

- React 19, zustand 5 (persist), Tailwind 4
- three 0.169.0 (`OrbitControls`, `RoundedBoxGeometry`, `RoomEnvironment` addons)
- Web Audio API
- Vite 8, Vitest 4

---

## 02 · Global constraints

These come from the user's standing preferences and the spec. Every task follows them.

- No code comments of any kind (`//`, `/* */`, JSX `{/* */}`, `#` in scripts).
- No new tests and no TDD. Verify with the existing suite (`pnpm test`), `pnpm type:check`, `pnpm lint` and the checks listed in each task.
- No git commits unless the user asks in that message.
- Prefix shell commands with `rtk` (e.g. `rtk pnpm test`).
- three is pinned to exactly `0.169.0`, with `@types/three` at `0.169.0`.
- `WebGLRenderer` only; no WebGPU, no bloom/post-processing.
- No `console.*` calls; fallbacks are silent.
- The 2D fallback keeps `aria-label="live typing keyboard"`, `data-key`, `data-active`, `data-tone` and the wrapper's `data-testid="live-keyboard-wrap"`, so the existing `TypingArena.test.tsx` passes unchanged.
- No assets, models or audio copied from keyboard.jingfu.design or any brand. Audio files must be verified CC0 per file.
- Glow colours: correct `#F5A623`, wrong `#F43F5E`.
- Defaults: `keyboardView: "compact"`, `colorway: "carbon"`, `soundProfile: "thock"`, `volume: 60`.

---

## 03 · File map

```
src/store/settings/ISettingsStore.ts      modify  new unions, fields, actions
src/store/settings/settingsStore.ts       modify  defaults + actions
src/audio/synth.ts                        create  noise/tone voices, synth recipes, retro/error/complete cues
src/audio/profiles.ts                     create  profile metadata, sample manifests, order
src/audio/soundEngine.ts                  create  singleton engine (context, master gain, samples, fallback)
src/hooks/useSound.ts                     rewrite settings → engine sync, exposes correctChar/error/complete
src/useApp.tsx                            modify  new sound calls, mouse-move pause exemption
src/components/keyboard3d/keyboardBus.ts  create  active-scene registry, pressKey/releaseKey
src/components/useTypingArena.tsx         modify  key down/up → sound + bus, keyboardView
src/components/TypingArena.tsx            modify  onKeyUp, KeyboardStage in the live wrap
src/components/ConfigDrawer.tsx           modify  Keyboard + Sound sections
src/components/keyboard3d/layout.ts       create  75% layout data
src/components/keyboard3d/colorways.ts    create  Carbon/Retro/Arctic values
src/components/keyboard3d/legendAtlas.ts  create  shared legend canvas texture
src/components/keyboard3d/KeyboardScene.ts create imperative three.js scene
src/components/keyboard3d/capabilities.ts create  hasWebGL, prefersReducedMotion
src/components/keyboard3d/Keyboard3D.tsx  create  lazy React wrapper around KeyboardScene
src/components/keyboard3d/KeyboardStage.tsx create 3D vs 2D choice, Suspense, error boundary
.superpowers/verify/screens.mjs           create  headless Chrome screenshot driver (gitignored)
scripts/prepare-sound.sh                  create  ffmpeg slice/trim/normalise helper (Task 8)
public/sounds/LICENSES.md                 create  CC0 provenance table (Task 8)
```

Task order: 1 → 2 → 3 → 4 → 5 → 6 → 7. Task 8 runs whenever the user supplies recordings, once Task 2 is done.

---

## 04 · Task 1: Settings and dependencies

**Files:** modify `src/store/settings/ISettingsStore.ts`, `src/store/settings/settingsStore.ts`, `package.json` (via pnpm).

**Produces:** types `KeyboardView`, `ColorwayId`, `SoundProfileId`; state `keyboardView`, `colorway`, `soundProfile`, `volume`; actions `setKeyboardView(v: KeyboardView)`, `setColorway(c: ColorwayId)`, `setSoundProfile(p: SoundProfileId)`, `setVolume(v: number)`.

- [ ] **Step 1:** Install three.

```bash
rtk pnpm add three@0.169.0
rtk pnpm add -D @types/three@0.169.0
```

Expected: both appear in `package.json` with exact versions `0.169.0` (no caret). If pnpm writes `^0.169.0`, edit it to `0.169.0` and run `rtk pnpm install`.

- [ ] **Step 2:** In `src/store/settings/ISettingsStore.ts`, add after `export type CaretStyle = "line" | "underline";`:

```ts
export type KeyboardView = "compact" | "showcase" | "off";

export type ColorwayId = "carbon" | "retro" | "arctic";

export type SoundProfileId =
  | "thock"
  | "creamy"
  | "clacky"
  | "clicky"
  | "typewriter"
  | "retro"
  | "off";
```

- [ ] **Step 3:** In the same file, add four fields to `ISettingsState` directly after `muted: boolean;`:

```ts
  keyboardView: KeyboardView;
  colorway: ColorwayId;
  soundProfile: SoundProfileId;
  volume: number;
```

and four actions to `ISettingsStore` directly after `toggleMute: () => void;`:

```ts
  setKeyboardView: (v: KeyboardView) => void;
  setColorway: (c: ColorwayId) => void;
  setSoundProfile: (p: SoundProfileId) => void;
  setVolume: (v: number) => void;
```

- [ ] **Step 4:** In `src/store/settings/settingsStore.ts`, add to `initialState` directly after `muted: false,`:

```ts
  keyboardView: "compact",
  colorway: "carbon",
  soundProfile: "thock",
  volume: 60,
```

and add these actions directly after the `toggleMute` action:

```ts
        setKeyboardView: (v) =>
          set({ keyboardView: v }, false, "settings/setKeyboardView"),

        setColorway: (c) => set({ colorway: c }, false, "settings/setColorway"),

        setSoundProfile: (p) =>
          set({ soundProfile: p }, false, "settings/setSoundProfile"),

        setVolume: (v) =>
          set(
            { volume: Math.max(0, Math.min(100, Math.round(v))) },
            false,
            "settings/setVolume"
          ),
```

- [ ] **Step 5:** Verify.

```bash
rtk pnpm type:check && rtk pnpm test
```

Expected: no type errors; all existing tests pass, including `settingsStore.test.ts`.

---

## 05 · Task 2: Sound engine

**Files:** create `src/audio/synth.ts`, `src/audio/profiles.ts`, `src/audio/soundEngine.ts`; rewrite `src/hooks/useSound.ts`; modify `src/useApp.tsx`.

**Consumes:** `SoundProfileId` (Task 1), `ComboTier` from `src/utils/comboTier.ts`.

**Produces:**

- `soundEngine` singleton with:
  - `setProfile(id: SoundProfileId): void`
  - `setVolume(v: number): void`
  - `setMuted(m: boolean): void`
  - `key(phase: KeyPhase, code: string, tier: ComboTier): void`
  - `correctChar(tier: ComboTier): void`
  - `error(): void`
  - `complete(): void`
  - `preview(): void`
- Types `KeyPhase = "press" | "release"`, `SampleSet`, `SoundProfile`.
- `PROFILES: Record<SoundProfileId, SoundProfile>`, `PROFILE_ORDER: SoundProfileId[]`, `sampleSet(dir: string, withBell?: boolean): SampleSet`.
- `useSound(): { correctChar, error, complete }`.

- [ ] **Step 1:** Create `src/audio/synth.ts`:

```ts
import type { ComboTier } from "../utils/comboTier";

export interface NoiseOpts {
  f: number;
  q?: number;
  g: number;
  len: number;
  type?: BiquadFilterType;
}

export interface ToneOpts {
  f: number;
  f2?: number;
  g: number;
  len: number;
  type?: OscillatorType;
}

export interface SynthRecipe {
  press: (
    ctx: AudioContext,
    out: AudioNode,
    t: number,
    rate: number,
    big: boolean,
    code: string
  ) => void;
  release: (ctx: AudioContext, out: AudioNode, t: number, rate: number) => void;
}

const noiseCache = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>();

function noiseBuffer(ctx: AudioContext, len: number): AudioBuffer {
  let byLen = noiseCache.get(ctx);
  if (!byLen) {
    byLen = new Map();
    noiseCache.set(ctx, byLen);
  }
  const cached = byLen.get(len);
  if (cached) return cached;
  const frames = Math.max(1, Math.floor(ctx.sampleRate * len));
  const buf = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < frames; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / frames, 4);
  }
  byLen.set(len, buf);
  return buf;
}

export function noise(
  ctx: AudioContext,
  out: AudioNode,
  t: number,
  { f, q = 1, g, len, type = "bandpass" }: NoiseOpts
) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, len);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = f;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.value = g;
  src.connect(filter).connect(gain).connect(out);
  src.start(t);
}

export function tone(
  ctx: AudioContext,
  out: AudioNode,
  t: number,
  { f, f2, g, len, type = "sine" }: ToneOpts
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f, t);
  if (f2) osc.frequency.exponentialRampToValueAtTime(f2, t + len);
  gain.gain.setValueAtTime(g, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + len + 0.01);
}

export type MechanicalProfileId =
  | "thock"
  | "creamy"
  | "clacky"
  | "clicky"
  | "typewriter";

export const SYNTH: Record<MechanicalProfileId, SynthRecipe> = {
  thock: {
    press: (ctx, out, t, v, big) => {
      noise(ctx, out, t, { f: 850 * v * (big ? 0.7 : 1), q: 1.1, g: 0.55, len: 0.045 });
      tone(ctx, out, t, { f: 150 * v * (big ? 0.75 : 1), f2: 60, g: 0.4, len: 0.09 });
    },
    release: (ctx, out, t, v) => {
      noise(ctx, out, t, { f: 1300 * v, q: 1, g: 0.12, len: 0.03 });
    },
  },
  creamy: {
    press: (ctx, out, t, v, big) => {
      noise(ctx, out, t, { f: 1500 * v * (big ? 0.75 : 1), q: 0.7, g: 0.38, len: 0.04, type: "lowpass" });
      tone(ctx, out, t, { f: 200 * v, f2: 90, g: 0.18, len: 0.06 });
    },
    release: (ctx, out, t, v) => {
      noise(ctx, out, t, { f: 1800 * v, q: 0.7, g: 0.08, len: 0.025, type: "lowpass" });
    },
  },
  clacky: {
    press: (ctx, out, t, v, big) => {
      noise(ctx, out, t, { f: 3300 * v * (big ? 0.7 : 1), q: 1.6, g: 0.5, len: 0.03 });
      tone(ctx, out, t, { f: 320 * v, f2: 180, g: 0.12, len: 0.04, type: "triangle" });
    },
    release: (ctx, out, t, v) => {
      noise(ctx, out, t, { f: 3800 * v, q: 1.4, g: 0.2, len: 0.02 });
    },
  },
  clicky: {
    press: (ctx, out, t, v, big) => {
      noise(ctx, out, t, { f: 5200 * v, q: 3, g: 0.55, len: 0.012 });
      tone(ctx, out, t, { f: 2600 * v, g: 0.06, len: 0.012, type: "square" });
      noise(ctx, out, t + 0.02, { f: 2200 * v * (big ? 0.7 : 1), q: 1.2, g: 0.35, len: 0.035 });
    },
    release: (ctx, out, t, v) => {
      noise(ctx, out, t, { f: 4800 * v, q: 3, g: 0.22, len: 0.01 });
    },
  },
  typewriter: {
    press: (ctx, out, t, v, _big, code) => {
      noise(ctx, out, t, { f: 2600 * v, q: 2, g: 0.5, len: 0.06 });
      tone(ctx, out, t, { f: 1800 * v, g: 0.045, len: 0.14 });
      tone(ctx, out, t, { f: 110, f2: 60, g: 0.3, len: 0.07 });
      if (code === "Enter") {
        tone(ctx, out, t + 0.03, { f: 2093, g: 0.12, len: 0.9 });
        tone(ctx, out, t + 0.03, { f: 4186, g: 0.04, len: 0.6 });
      }
    },
    release: (ctx, out, t, v) => {
      noise(ctx, out, t, { f: 900 * v, q: 1, g: 0.08, len: 0.03 });
    },
  },
};

const CLICK_FREQ: Record<ComboTier, number> = {
  0: 880,
  1: 988,
  2: 1109,
  3: 1245,
};

export function retroClick(ctx: AudioContext, out: AudioNode, t: number, tier: ComboTier) {
  tone(ctx, out, t, { f: CLICK_FREQ[tier], g: 0.04, len: 0.04, type: "square" });
}

export function errorBuzz(ctx: AudioContext, out: AudioNode, t: number) {
  tone(ctx, out, t, { f: 220, g: 0.06, len: 0.08, type: "sawtooth" });
}

export function completeArpeggio(ctx: AudioContext, out: AudioNode, t: number) {
  [523, 659, 784].forEach((f, i) => {
    tone(ctx, out, t + i * 0.08, { f, g: 0.08, len: 0.12 });
  });
}
```

- [ ] **Step 2:** Create `src/audio/profiles.ts`:

```ts
import type { SoundProfileId } from "../store/settings/ISettingsStore";
import { SYNTH, type SynthRecipe } from "./synth";

export interface SampleSet {
  press: string[];
  release: string[];
  spacePress: string;
  spaceRelease: string;
  enterPress: string;
  bell?: string;
}

export interface SoundProfile {
  id: SoundProfileId;
  name: string;
  description: string;
  recipe: SynthRecipe | null;
  samples?: SampleSet;
}

export function sampleSet(dir: string, withBell = false): SampleSet {
  const base = `${import.meta.env.BASE_URL}sounds/${dir}/`;
  return {
    press: [1, 2, 3, 4].map((n) => `${base}press-${n}.wav`),
    release: [1, 2].map((n) => `${base}release-${n}.wav`),
    spacePress: `${base}space-press.wav`,
    spaceRelease: `${base}space-release.wav`,
    enterPress: `${base}enter-press.wav`,
    bell: withBell ? `${base}bell.wav` : undefined,
  };
}

export const PROFILES: Record<SoundProfileId, SoundProfile> = {
  thock: { id: "thock", name: "Thock", description: "deep, lubed linear switches", recipe: SYNTH.thock },
  creamy: { id: "creamy", name: "Creamy", description: "soft, muted tactile bump", recipe: SYNTH.creamy },
  clacky: { id: "clacky", name: "Clacky", description: "bright, hard-plastic linear", recipe: SYNTH.clacky },
  clicky: { id: "clicky", name: "Clicky", description: "sharp click on every press", recipe: SYNTH.clicky },
  typewriter: { id: "typewriter", name: "Typewriter", description: "metal strike, bell on Enter", recipe: SYNTH.typewriter },
  retro: { id: "retro", name: "Retro beep", description: "Rush's current synth click", recipe: null },
  off: { id: "off", name: "Off", description: "no typing sounds", recipe: null },
};

export const PROFILE_ORDER: SoundProfileId[] = [
  "thock",
  "creamy",
  "clacky",
  "clicky",
  "typewriter",
  "retro",
  "off",
];
```

- [ ] **Step 3:** Create `src/audio/soundEngine.ts`:

```ts
import type { SoundProfileId } from "../store/settings/ISettingsStore";
import type { ComboTier } from "../utils/comboTier";
import { PROFILES, type SampleSet } from "./profiles";
import { completeArpeggio, errorBuzz, retroClick } from "./synth";

export type KeyPhase = "press" | "release";

interface LoadedSamples {
  press: AudioBuffer[];
  release: AudioBuffer[];
  spacePress: AudioBuffer;
  spaceRelease: AudioBuffer;
  enterPress: AudioBuffer;
  bell?: AudioBuffer;
}

interface AudioGraph {
  ctx: AudioContext;
  master: GainNode;
}

const BIG_KEYS = new Set([
  "Space",
  "Enter",
  "Backspace",
  "ShiftLeft",
  "ShiftRight",
  "Tab",
  "CapsLock",
]);

class SoundEngine {
  private audio: AudioGraph | null = null;
  private unavailable = false;
  private profile: SoundProfileId = "thock";
  private volume = 60;
  private muted = false;
  private samples = new Map<SoundProfileId, LoadedSamples | "loading" | "failed">();

  setProfile = (id: SoundProfileId) => {
    this.profile = id;
    this.loadIfNeeded(id);
  };

  setVolume = (v: number) => {
    this.volume = Math.max(0, Math.min(100, v));
    this.applyGain();
  };

  setMuted = (m: boolean) => {
    this.muted = m;
    this.applyGain();
  };

  key = (phase: KeyPhase, code: string, tier: ComboTier) => {
    const recipe = PROFILES[this.profile].recipe;
    if (!recipe || this.muted) return;
    const audio = this.ensure();
    if (!audio) return;
    const rate = (1 + (Math.random() - 0.5) * 0.06) * (1 + 0.015 * tier);
    const big = BIG_KEYS.has(code);
    const loaded = this.samples.get(this.profile);
    if (loaded && loaded !== "loading" && loaded !== "failed") {
      this.playSample(audio, loaded, phase, code, big, rate);
      return;
    }
    if (phase === "press") recipe.press(audio.ctx, audio.master, audio.ctx.currentTime, rate, big, code);
    else recipe.release(audio.ctx, audio.master, audio.ctx.currentTime, rate);
  };

  correctChar = (tier: ComboTier) => {
    if (this.profile !== "retro" || this.muted) return;
    const audio = this.ensure();
    if (audio) retroClick(audio.ctx, audio.master, audio.ctx.currentTime, tier);
  };

  error = () => {
    if (this.profile === "off" || this.muted) return;
    const audio = this.ensure();
    if (audio) errorBuzz(audio.ctx, audio.master, audio.ctx.currentTime);
  };

  complete = () => {
    if (this.muted) return;
    const audio = this.ensure();
    if (audio) completeArpeggio(audio.ctx, audio.master, audio.ctx.currentTime);
  };

  preview = () => {
    if (PROFILES[this.profile].recipe) {
      this.key("press", "KeyA", 0);
      window.setTimeout(() => this.key("release", "KeyA", 0), 90);
    } else if (this.profile === "retro") {
      this.correctChar(0);
    }
  };

  private ensure(): AudioGraph | null {
    if (this.unavailable) return null;
    if (!this.audio) {
      const Ctor = typeof window === "undefined" ? undefined : window.AudioContext;
      if (!Ctor) {
        this.unavailable = true;
        return null;
      }
      try {
        const ctx = new Ctor();
        const master = ctx.createGain();
        master.connect(ctx.destination);
        this.audio = { ctx, master };
        this.applyGain();
        this.loadIfNeeded(this.profile);
      } catch {
        this.unavailable = true;
        return null;
      }
    }
    if (this.audio.ctx.state === "suspended") void this.audio.ctx.resume();
    return this.audio;
  }

  private applyGain() {
    if (!this.audio) return;
    this.audio.master.gain.value = this.muted ? 0 : (this.volume / 100) ** 2 * 1.4;
  }

  private loadIfNeeded(id: SoundProfileId) {
    const set = PROFILES[id].samples;
    if (!set || !this.audio || this.samples.has(id)) return;
    this.samples.set(id, "loading");
    void this.load(id, set, this.audio.ctx);
  }

  private async load(id: SoundProfileId, set: SampleSet, ctx: AudioContext) {
    const decode = async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(url);
      return ctx.decodeAudioData(await res.arrayBuffer());
    };
    try {
      const [press, release, spacePress, spaceRelease, enterPress, bell] = await Promise.all([
        Promise.all(set.press.map(decode)),
        Promise.all(set.release.map(decode)),
        decode(set.spacePress),
        decode(set.spaceRelease),
        decode(set.enterPress),
        set.bell ? decode(set.bell) : Promise.resolve(undefined),
      ]);
      this.samples.set(id, { press, release, spacePress, spaceRelease, enterPress, bell });
    } catch {
      this.samples.set(id, "failed");
    }
  }

  private playSample(
    { ctx, master }: AudioGraph,
    s: LoadedSamples,
    phase: KeyPhase,
    code: string,
    big: boolean,
    rate: number
  ) {
    let buffer: AudioBuffer;
    let playbackRate = rate;
    if (code === "Space") {
      buffer = phase === "press" ? s.spacePress : s.spaceRelease;
    } else if (code === "Enter" && phase === "press") {
      buffer = s.enterPress;
    } else {
      const pool = phase === "press" ? s.press : s.release;
      buffer = pool[Math.floor(Math.random() * pool.length)];
      if (big) playbackRate *= 0.85;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = playbackRate;
    src.connect(master);
    src.start();
    if (phase === "press" && code === "Enter" && s.bell) {
      const bell = ctx.createBufferSource();
      bell.buffer = s.bell;
      bell.connect(master);
      bell.start(ctx.currentTime + 0.03);
    }
  }
}

export const soundEngine = new SoundEngine();
```

- [ ] **Step 4:** Replace the whole of `src/hooks/useSound.ts` with:

```ts
import { useEffect } from "react";

import { soundEngine } from "../audio/soundEngine";
import useSettingsStore from "../store/settings/settingsStore";

export function useSound() {
  const soundProfile = useSettingsStore((s) => s.soundProfile);
  const volume = useSettingsStore((s) => s.volume);
  const muted = useSettingsStore((s) => s.muted);

  useEffect(() => {
    soundEngine.setProfile(soundProfile);
  }, [soundProfile]);

  useEffect(() => {
    soundEngine.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    soundEngine.setMuted(muted);
  }, [muted]);

  return {
    correctChar: soundEngine.correctChar,
    error: soundEngine.error,
    complete: soundEngine.complete,
  };
}
```

- [ ] **Step 5:** In `src/useApp.tsx`:
  - Delete the line `  const muted = useSettingsStore((s) => s.muted);`.
  - Replace `  const { playClick, playError, playComplete } = useSound(muted);` with `  const { correctChar, error, complete } = useSound();`.
  - In `onTestEnd`, replace `playComplete();` with `complete();` and the dependency array `[playComplete, saveResult, lang, setTyping]` with `[complete, saveResult, lang, setTyping]`.
  - Replace the `onCorrectChar` / `onWordError` block with:

```ts
    onCorrectChar: useCallback(
      (combo: number) => correctChar(comboTier(combo)),
      [correctChar]
    ),
    onWordError: error,
```

- [ ] **Step 6:** Verify.

```bash
rtk pnpm type:check && rtk pnpm lint && rtk pnpm test
```

Expected: clean, and all tests pass. Then run `rtk pnpm dev`, open http://localhost:5181, set `soundProfile` to `"retro"` in DevTools with `localStorage` key `rush_settings` and reload, type a few words, and check that the click with combo pitch-up, the error buzz and the completion arpeggio sound the same as before. No mechanical key sounds yet; those come in Task 3.

---

## 06 · Task 3: Keystroke wiring

**Files:** create `src/components/keyboard3d/keyboardBus.ts`; modify `src/components/useTypingArena.tsx`, `src/components/TypingArena.tsx`.

**Consumes:** `soundEngine.key` (Task 2), `comboTier`.

**Produces:** type `BusTone = "ok" | "bad"`; `registerScene(s)`, `unregisterScene(s)`, `pressKey(code: string, tone: BusTone)`, `releaseKey(code: string)`; `useTypingArena` returns `handleKeyUpWrapper` and `keyboardView`.

- [ ] **Step 1:** Create `src/components/keyboard3d/keyboardBus.ts`:

```ts
export type BusTone = "ok" | "bad";

interface PressTarget {
  press: (code: string, tone: BusTone) => void;
  release: (code: string) => void;
}

let active: PressTarget | null = null;

export function registerScene(scene: PressTarget) {
  active = scene;
}

export function unregisterScene(scene: PressTarget) {
  if (active === scene) active = null;
}

export function pressKey(code: string, tone: BusTone) {
  active?.press(code, tone);
}

export function releaseKey(code: string) {
  active?.release(code);
}
```

The bus is typed structurally (`PressTarget`), so it has no import from the scene at all and three.js can never leak into the main bundle. `KeyboardScene` (Task 5) satisfies `PressTarget` because its `KeyTone` is the same `"ok" | "bad"` union.

- [ ] **Step 2:** In `src/components/useTypingArena.tsx`, add these imports below the existing ones:

```ts
import { soundEngine } from "../audio/soundEngine";
import { comboTier } from "../utils/comboTier";
import { type BusTone, pressKey, releaseKey } from "./keyboard3d/keyboardBus";
```

Add `combo,` to the destructured parameter list of `useTypingArena` (after `lockedInputs: _lockedInputs,`). Under the existing `caretStyle` selector, add:

```ts
  const keyboardView = useSettingsStore((s) => s.keyboardView);
```

- [ ] **Step 3:** In the same file, replace the first line of `handleKeyDownWrapper`'s body with a feedback block, so the function starts like this:

```ts
  const handleKeyDownWrapper = (e: React.KeyboardEvent) => {
    if (!e.repeat) {
      const expected = words[currentIndex] ?? "";
      const tone: BusTone =
        e.key.length === 1 && e.key !== " " && e.key !== expected[currentInput.length]
          ? "bad"
          : "ok";
      soundEngine.key("press", e.code, comboTier(combo));
      pressKey(e.code, tone);
    }
    if (e.key === "Tab") {
```

Keep everything after `if (e.key === "Tab") {` unchanged. Below `handleKeyDownWrapper`, add:

```ts
  const handleKeyUpWrapper = (e: React.KeyboardEvent) => {
    soundEngine.key("release", e.code, comboTier(combo));
    releaseKey(e.code);
  };
```

Add `keyboardView,` and `handleKeyUpWrapper,` to the returned object.

- [ ] **Step 4:** In `src/components/TypingArena.tsx`, add `handleKeyUpWrapper,` to the destructuring of `useTypingArena(props)`. On the hidden `<input>`, add `onKeyUp={handleKeyUpWrapper}` directly after `onKeyDown={handleKeyDownWrapper}`. Don't destructure `keyboardView` here yet; the lint rule rejects unused variables, and Task 6 adds it when it's used.

- [ ] **Step 5:** Verify.

```bash
rtk pnpm type:check && rtk pnpm lint && rtk pnpm test
```

Expected: clean, and all tests pass. In `pnpm dev`, the default profile is Thock: every key down makes a thock and every key up a soft release; holding a key does not repeat the sound; the error buzz still fires on a wrong word; the Header mute button silences everything.

---

## 07 · Task 4: Config drawer controls

**Files:** modify `src/components/ConfigDrawer.tsx`.

**Consumes:** settings actions (Task 1), `PROFILES`, `PROFILE_ORDER`, `soundEngine` (Task 2), `COLORWAYS`, `COLORWAY_ORDER` (created in this task, used again by Task 5).

- [ ] **Step 1:** Create `src/components/keyboard3d/colorways.ts`. Task 5 uses the same file.

```ts
import type { ColorwayId } from "../../store/settings/ISettingsStore";

export interface Colorway {
  name: string;
  light: boolean;
  exposure: number;
  env: number;
  sun: number;
  case: number;
  caseMetal: number;
  caseRough: number;
  plate: number;
  alpha: number;
  mod: number;
  acc: number;
  legendAlpha: string;
  legendMod: string;
  legendAcc: string;
  swatch: [string, string, string];
}

export const COLORWAY_ORDER: ColorwayId[] = ["carbon", "retro", "arctic"];

export const COLORWAYS: Record<ColorwayId, Colorway> = {
  carbon: {
    name: "Carbon",
    light: false,
    exposure: 1.05,
    env: 0.8,
    sun: 2.4,
    case: 0x4a515c,
    caseMetal: 0.9,
    caseRough: 0.32,
    plate: 0x0a0c0f,
    alpha: 0x2a3038,
    mod: 0x4a525e,
    acc: 0xf5a623,
    legendAlpha: "#b8c2cf",
    legendMod: "#dde3ea",
    legendAcc: "#2a1a05",
    swatch: ["#2a3038", "#4a525e", "#f5a623"],
  },
  retro: {
    name: "Retro",
    light: true,
    exposure: 0.72,
    env: 0.45,
    sun: 1.6,
    case: 0xbdb5a2,
    caseMetal: 0.25,
    caseRough: 0.5,
    plate: 0x2d2a24,
    alpha: 0xece6d8,
    mod: 0xa6a292,
    acc: 0xe1622a,
    legendAlpha: "#4a4438",
    legendMod: "#2e2c25",
    legendAcc: "#fff5ec",
    swatch: ["#ece6d8", "#a6a292", "#e1622a"],
  },
  arctic: {
    name: "Arctic",
    light: true,
    exposure: 0.7,
    env: 0.45,
    sun: 1.6,
    case: 0xc4cad3,
    caseMetal: 0.75,
    caseRough: 0.28,
    plate: 0x1d2229,
    alpha: 0xf5f7fa,
    mod: 0xc5ccd6,
    acc: 0x2dd4bf,
    legendAlpha: "#5b6574",
    legendMod: "#2f3743",
    legendAcc: "#05322c",
    swatch: ["#f5f7fa", "#c5ccd6", "#2dd4bf"],
  },
};
```

- [ ] **Step 2:** In `ConfigDrawer.tsx`, extend the settings type import and add new imports:

```ts
import { PROFILES, PROFILE_ORDER } from "../audio/profiles";
import { soundEngine } from "../audio/soundEngine";
import type {
  CaretStyle,
  KeyboardView,
  SoundProfileId,
  VisualMode,
} from "../store/settings/ISettingsStore";
import { COLORWAYS, COLORWAY_ORDER } from "./keyboard3d/colorways";
```

(Replace the existing `import type { CaretStyle, VisualMode } ...` line with the multi-name import above.)

Add a constant under `WORD_OPTIONS`:

```ts
const KEYBOARD_VIEWS: KeyboardView[] = ["compact", "showcase", "off"];
```

- [ ] **Step 3:** Add selectors under the existing ones in the Store block:

```ts
  const keyboardView = useSettingsStore((s) => s.keyboardView);
  const colorway = useSettingsStore((s) => s.colorway);
  const soundProfile = useSettingsStore((s) => s.soundProfile);
  const volume = useSettingsStore((s) => s.volume);
  const setKeyboardView = useSettingsStore((s) => s.setKeyboardView);
  const setColorway = useSettingsStore((s) => s.setColorway);
  const setSoundProfile = useSettingsStore((s) => s.setSoundProfile);
  const setVolume = useSettingsStore((s) => s.setVolume);
```

Add handlers after `handleCaretStyleChange`:

```ts
  const handleSoundProfileChange = useCallback(
    (id: SoundProfileId) => {
      setSoundProfile(id);
      soundEngine.setProfile(id);
      soundEngine.preview();
    },
    [setSoundProfile]
  );

  const handleVolumeChange = useCallback(
    (v: number) => {
      setVolume(v);
      soundEngine.setVolume(v);
    },
    [setVolume]
  );
```

- [ ] **Step 4:** Insert the following JSX directly before the existing `{/* Sudden death */}` line (do not add any JSX comments of your own):

```tsx
            <div className="mb-5">
              <div className="text-text-muted mb-2 text-[10px] tracking-widest uppercase">
                Keyboard
              </div>
              <div className="flex flex-wrap gap-2">
                {KEYBOARD_VIEWS.map((v) => (
                  <button
                    key={v}
                    onClick={() => setKeyboardView(v)}
                    className={cn(
                      "cursor-pointer rounded-lg border px-4 py-1.5 text-xs transition-colors",
                      keyboardView === v
                        ? "border-signal bg-signal-soft text-signal"
                        : "border-line text-text-muted hover:text-text-primary"
                    )}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {COLORWAY_ORDER.map((id) => (
                  <button
                    key={id}
                    onClick={() => setColorway(id)}
                    title={COLORWAYS[id].name}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors",
                      colorway === id
                        ? "border-signal bg-signal-soft text-signal"
                        : "border-line text-text-muted hover:text-text-primary"
                    )}
                  >
                    <span className="flex gap-0.5">
                      {COLORWAYS[id].swatch.map((c) => (
                        <span
                          key={c}
                          className="h-2.5 w-2.5 rounded-sm"
                          style={{ background: c }}
                        />
                      ))}
                    </span>
                    {COLORWAYS[id].name.toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-5">
              <div className="text-text-muted mb-2 text-[10px] tracking-widest uppercase">
                Sound
              </div>
              <div className="flex flex-wrap gap-2">
                {PROFILE_ORDER.map((id) => (
                  <button
                    key={id}
                    onClick={() => handleSoundProfileChange(id)}
                    title={PROFILES[id].description}
                    className={cn(
                      "cursor-pointer rounded-lg border px-4 py-1.5 text-xs transition-colors",
                      soundProfile === id
                        ? "border-signal bg-signal-soft text-signal"
                        : "border-line text-text-muted hover:text-text-primary"
                    )}
                  >
                    {PROFILES[id].name.toLowerCase()}
                  </button>
                ))}
              </div>
              <div className="text-text-muted mt-2 text-[11px]">
                {PROFILES[soundProfile].description}
              </div>
              <div className="mt-3 flex items-center gap-3">
                <span className="text-text-muted text-[10px] tracking-widest uppercase">
                  Volume
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  onPointerUp={() => soundEngine.preview()}
                  aria-label="Volume"
                  className="accent-signal w-40 cursor-pointer"
                />
                <span className="text-signal w-8 text-right text-xs tabular-nums">
                  {volume}
                </span>
              </div>
            </div>

```

- [ ] **Step 5:** Verify.

```bash
rtk pnpm type:check && rtk pnpm lint && rtk pnpm test
```

Expected: clean. In `pnpm dev`, open the config drawer and check:
- Each sound chip previews a press and release (Retro previews one beep; Off is silent), and the description line updates.
- The volume slider changes loudness and previews on release.
- The view and colourway chips highlight. They have no visible effect until Task 6.
- Reloading keeps all four settings.

---

## 08 · Task 5: 3D scene

**Files:** create `src/components/keyboard3d/layout.ts`, `src/components/keyboard3d/legendAtlas.ts`, `src/components/keyboard3d/KeyboardScene.ts`. (`colorways.ts` already exists from Task 4.)

**Consumes:** `ColorwayId` (Task 1), `COLORWAYS` (Task 4).

**Produces:** `KeyboardScene` with:

- **Constructor:** `new KeyboardScene(container: HTMLElement, opts: KeyboardSceneOptions)`
- **Methods:** `press(code, tone: KeyTone)`, `release(code)`, `releaseAll()`, `setMode(mode: StageMode)`, `setColorway(id)`, `setVolume(v)`, `resize()`, `dispose()`
- **Callbacks:** `onKnobWheel: ((delta: number) => void) | null`, `onContextLost: (() => void) | null`
- **Types:** `KeyTone = "ok" | "bad"`, `StageMode = "compact" | "showcase-idle" | "showcase-running"`, `KeyboardSceneOptions = { colorway; volume; mode }`

- [ ] **Step 1:** Create `src/components/keyboard3d/layout.ts`:

```ts
export type KeyClass = "alpha" | "mod" | "acc";

export interface KeyDef {
  kind: "key";
  code: string;
  label: string;
  units: number;
  cls: KeyClass;
  shift?: string;
}

export interface SpacerDef {
  kind: "spacer";
  units: number;
}

export interface KnobDef {
  kind: "knob";
}

export type RowItem = KeyDef | SpacerDef | KnobDef;

const k = (
  code: string,
  label: string,
  units = 1,
  cls: KeyClass = "alpha",
  shift?: string
): KeyDef => ({ kind: "key", code, label, units, cls, shift });

const sp = (units: number): SpacerDef => ({ kind: "spacer", units });

const knob: KnobDef = { kind: "knob" };

export const LAYOUT: RowItem[][] = [
  [
    k("Escape", "Esc", 1, "acc"),
    sp(0.35),
    k("F1", "F1", 1, "mod"),
    k("F2", "F2", 1, "mod"),
    k("F3", "F3", 1, "mod"),
    k("F4", "F4", 1, "mod"),
    sp(0.25),
    k("F5", "F5"),
    k("F6", "F6"),
    k("F7", "F7"),
    k("F8", "F8"),
    sp(0.25),
    k("F9", "F9", 1, "mod"),
    k("F10", "F10", 1, "mod"),
    k("F11", "F11", 1, "mod"),
    k("F12", "F12", 1, "mod"),
    sp(0.15),
    k("Delete", "Del", 1, "mod"),
    knob,
  ],
  [
    k("Backquote", "`", 1, "alpha", "~"),
    k("Digit1", "1", 1, "alpha", "!"),
    k("Digit2", "2", 1, "alpha", "@"),
    k("Digit3", "3", 1, "alpha", "#"),
    k("Digit4", "4", 1, "alpha", "$"),
    k("Digit5", "5", 1, "alpha", "%"),
    k("Digit6", "6", 1, "alpha", "^"),
    k("Digit7", "7", 1, "alpha", "&"),
    k("Digit8", "8", 1, "alpha", "*"),
    k("Digit9", "9", 1, "alpha", "("),
    k("Digit0", "0", 1, "alpha", ")"),
    k("Minus", "-", 1, "alpha", "_"),
    k("Equal", "=", 1, "alpha", "+"),
    k("Backspace", "⌫", 2, "mod"),
    k("PageUp", "PgUp", 1, "mod"),
  ],
  [
    k("Tab", "Tab", 1.5, "mod"),
    k("KeyQ", "Q"),
    k("KeyW", "W"),
    k("KeyE", "E"),
    k("KeyR", "R"),
    k("KeyT", "T"),
    k("KeyY", "Y"),
    k("KeyU", "U"),
    k("KeyI", "I"),
    k("KeyO", "O"),
    k("KeyP", "P"),
    k("BracketLeft", "[", 1, "alpha", "{"),
    k("BracketRight", "]", 1, "alpha", "}"),
    k("Backslash", "\\", 1.5, "alpha", "|"),
    k("PageDown", "PgDn", 1, "mod"),
  ],
  [
    k("CapsLock", "Caps", 1.75, "mod"),
    k("KeyA", "A"),
    k("KeyS", "S"),
    k("KeyD", "D"),
    k("KeyF", "F"),
    k("KeyG", "G"),
    k("KeyH", "H"),
    k("KeyJ", "J"),
    k("KeyK", "K"),
    k("KeyL", "L"),
    k("Semicolon", ";", 1, "alpha", ":"),
    k("Quote", "'", 1, "alpha", '"'),
    k("Enter", "Enter", 2.25, "acc"),
    k("Home", "Home", 1, "mod"),
  ],
  [
    k("ShiftLeft", "Shift", 2.25, "mod"),
    k("KeyZ", "Z"),
    k("KeyX", "X"),
    k("KeyC", "C"),
    k("KeyV", "V"),
    k("KeyB", "B"),
    k("KeyN", "N"),
    k("KeyM", "M"),
    k("Comma", ",", 1, "alpha", "<"),
    k("Period", ".", 1, "alpha", ">"),
    k("Slash", "/", 1, "alpha", "?"),
    k("ShiftRight", "Shift", 1.75, "mod"),
    k("ArrowUp", "↑", 1, "mod"),
    k("End", "End", 1, "mod"),
  ],
  [
    k("ControlLeft", "Ctrl", 1.25, "mod"),
    k("AltLeft", "Opt", 1.25, "mod"),
    k("MetaLeft", "Cmd", 1.25, "mod"),
    k("Space", "", 6.25),
    k("MetaRight", "Cmd", 1, "mod"),
    k("Fn", "Fn", 1, "mod"),
    k("ControlRight", "Ctrl", 1, "mod"),
    k("ArrowLeft", "←", 1, "mod"),
    k("ArrowDown", "↓", 1, "mod"),
    k("ArrowRight", "→", 1, "mod"),
  ],
];
```

Every row sums to 16 units (row 0: 1 + 0.35 + 4 + 0.25 + 4 + 0.25 + 4 + 0.15 + 1 + knob 1).

- [ ] **Step 2:** Create `src/components/keyboard3d/legendAtlas.ts`:

```ts
import * as THREE from "three";

import type { KeyClass } from "./layout";

export interface LegendColors {
  alpha: string;
  mod: string;
  acc: string;
}

interface LegendEntry {
  label: string;
  shift?: string;
  cls: KeyClass;
}

const SIZE = 2048;
const CELL = 128;
const PER_ROW = SIZE / CELL;
const FONT = "'Geist Variable', Inter, system-ui, sans-serif";

export class LegendAtlas {
  readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly entries: LegendEntry[] = [];
  private colors: LegendColors | null = null;
  private readonly onRedraw: () => void;
  private disposed = false;

  constructor(onRedraw: () => void) {
    this.onRedraw = onRedraw;
    this.canvas = document.createElement("canvas");
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    void document.fonts.ready.then(() => {
      if (this.disposed || !this.colors) return;
      this.draw(this.colors);
      this.onRedraw();
    });
  }

  register(entry: LegendEntry): number {
    this.entries.push(entry);
    return this.entries.length - 1;
  }

  applyUv(geometry: THREE.PlaneGeometry, cell: number) {
    const col = cell % PER_ROW;
    const row = Math.floor(cell / PER_ROW);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        (col + uv.getX(i)) / PER_ROW,
        1 - (row + 1) / PER_ROW + uv.getY(i) / PER_ROW
      );
    }
    uv.needsUpdate = true;
  }

  draw(colors: LegendColors) {
    this.colors = colors;
    const g = this.canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, SIZE, SIZE);
    g.textAlign = "center";
    g.textBaseline = "middle";
    this.entries.forEach((e, i) => {
      const cx = (i % PER_ROW) * CELL + CELL / 2;
      const cy = Math.floor(i / PER_ROW) * CELL + CELL / 2;
      g.fillStyle = e.cls === "acc" ? colors.acc : e.cls === "mod" ? colors.mod : colors.alpha;
      if (e.shift) {
        g.font = `600 40px ${FONT}`;
        g.fillText(e.shift, cx, cy - 24);
        g.font = `600 46px ${FONT}`;
        g.fillText(e.label, cx, cy + 22);
      } else if (e.label.length === 1) {
        g.font = `600 62px ${FONT}`;
        g.fillText(e.label, cx, cy);
      } else {
        g.font = `600 38px ${FONT}`;
        g.fillText(e.label, cx, cy);
      }
    });
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.disposed = true;
    this.texture.dispose();
  }
}
```

- [ ] **Step 3:** Create `src/components/keyboard3d/KeyboardScene.ts`:

```ts
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import type { ColorwayId } from "../../store/settings/ISettingsStore";
import { COLORWAYS } from "./colorways";
import { type KeyClass, LAYOUT } from "./layout";
import { LegendAtlas } from "./legendAtlas";

export type KeyTone = "ok" | "bad";

export type StageMode = "compact" | "showcase-idle" | "showcase-running";

export interface KeyboardSceneOptions {
  colorway: ColorwayId;
  volume: number;
  mode: StageMode;
}

interface KeyEntry {
  cls: KeyClass;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  under: THREE.MeshBasicMaterial;
  halo: THREE.MeshBasicMaterial;
  baseY: number;
  down: boolean;
  glow: number;
}

const BOARD_W = 16;
const MARGIN = 0.6;
const PLATE_Y = 0.02;
const CAP_DEPTH = 0.9;
const KEY_GAP = 0.1;
const TRAVEL = 0.16;
const ROW_HEIGHT = [0.52, 0.52, 0.48, 0.45, 0.48, 0.5];
const ROW_TILT = [0.16, 0.12, 0.05, 0, -0.06, -0.1];
const rowZ = (r: number) => r + (r > 0 ? 0.3 : 0);
const BOARD_D = rowZ(5) + 1;
const LOOK_AT = new THREE.Vector3(0, -0.2, 0.4);
const AMBER = new THREE.Color(0xf5a623);
const RED = new THREE.Color(0xf43f5e);

function roundedRect(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function makeGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  if (g) {
    const grd = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.5, "rgba(255,255,255,.45)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

export class KeyboardScene {
  onKnobWheel: ((delta: number) => void) | null = null;
  onContextLost: (() => void) | null = null;

  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(28, 2, 0.1, 200);
  private readonly controls: OrbitControls;
  private readonly sun: THREE.DirectionalLight;
  private readonly caseMat = new THREE.MeshStandardMaterial();
  private readonly plateMat = new THREE.MeshStandardMaterial({ metalness: 0.5, roughness: 0.6 });
  private readonly atlas = new LegendAtlas(() => this.wake());
  private readonly legendMat: THREE.MeshStandardMaterial;
  private readonly glowTex = makeGlowTexture();
  private readonly capCache = new Map<string, RoundedBoxGeometry>();
  private readonly keys: KeyEntry[] = [];
  private readonly byCode = new Map<string, KeyEntry>();
  private readonly knob = new THREE.Group();
  private readonly clock = new THREE.Clock();
  private readonly raycaster = new THREE.Raycaster();
  private readonly camGoal = new THREE.Vector3();
  private readonly timers = new Set<number>();
  private readonly resizeObserver: ResizeObserver;
  private colorway: ColorwayId;
  private mode: StageMode;
  private knobTarget = 0;
  private camAnim = 0;
  private raf = 0;
  private framed = false;
  private disposed = false;

  constructor(container: HTMLElement, opts: KeyboardSceneOptions) {
    this.container = container;
    this.colorway = opts.colorway;
    this.mode = opts.mode;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setClearColor(0x000000, 0);
    const canvas = this.renderer.domElement;
    canvas.tabIndex = -1;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.outline = "none";
    container.appendChild(canvas);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    room.dispose();

    this.scene.add(new THREE.HemisphereLight(0xdfe7f2, 0x0b0f14, 0.55));
    this.sun = new THREE.DirectionalLight(0xfff4e6, 2.4);
    this.sun.position.set(-7, 14, 9);
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, { left: -13, right: 13, top: 10, bottom: -10, near: 1, far: 50 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 5;
    this.scene.add(this.sun);
    const rim = new THREE.DirectionalLight(0x9fc6ff, 0.6);
    rim.position.set(9, 5, -10);
    this.scene.add(rim);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShadowMaterial({ opacity: 0.55 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.96;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const board = new THREE.Group();
    board.rotation.x = 0.07;
    this.scene.add(board);

    this.legendMat = new THREE.MeshStandardMaterial({
      map: this.atlas.texture,
      transparent: true,
      roughness: 0.6,
      depthWrite: false,
    });
    this.buildCase(board);
    this.buildKeys(board);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = 1.25;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 60;
    this.controls.autoRotateSpeed = 0.6;
    this.controls.addEventListener("start", this.onControlsStart);
    this.controls.addEventListener("change", this.onControlsChange);

    canvas.addEventListener("wheel", this.onWheel, { capture: true, passive: false });
    canvas.addEventListener("dblclick", this.onDoubleClick);
    canvas.addEventListener("webglcontextlost", this.onContextLostEvent);
    document.addEventListener("visibilitychange", this.onVisibility);

    this.applyQuality();
    this.setColorway(opts.colorway);
    this.setVolume(opts.volume);
    this.knob.rotation.y = this.knobTarget;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  press(code: string, tone: KeyTone) {
    const k = this.byCode.get(code);
    if (!k) return;
    k.down = true;
    this.light(k, tone, 1);
    if (this.mode === "showcase-idle") this.ripple(k);
    this.wake();
  }

  release(code: string) {
    const k = this.byCode.get(code);
    if (!k) return;
    k.down = false;
    this.wake();
  }

  releaseAll() {
    for (const k of this.keys) k.down = false;
    this.wake();
  }

  setMode(mode: StageMode) {
    this.mode = mode;
    this.applyQuality();
    this.frameCamera(false);
    this.wake();
  }

  setColorway(id: ColorwayId) {
    this.colorway = id;
    const c = COLORWAYS[id];
    this.caseMat.color.setHex(c.case);
    this.caseMat.metalness = c.caseMetal;
    this.caseMat.roughness = c.caseRough;
    this.plateMat.color.setHex(c.plate);
    this.renderer.toneMappingExposure = c.exposure;
    this.scene.environmentIntensity = c.env;
    this.sun.intensity = c.sun;
    const blending = c.light ? THREE.NormalBlending : THREE.AdditiveBlending;
    for (const k of this.keys) {
      k.mat.color.setHex(k.cls === "acc" ? c.acc : k.cls === "mod" ? c.mod : c.alpha);
      k.under.blending = blending;
      k.halo.blending = blending;
      k.under.needsUpdate = true;
      k.halo.needsUpdate = true;
    }
    this.atlas.draw({ alpha: c.legendAlpha, mod: c.legendMod, acc: c.legendAcc });
    this.wake();
  }

  setVolume(v: number) {
    this.knobTarget = THREE.MathUtils.degToRad(135 - v * 2.7);
    this.wake();
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.frameCamera(!this.framed);
    this.framed = true;
    this.wake();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers.clear();
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("wheel", this.onWheel, { capture: true });
    canvas.removeEventListener("dblclick", this.onDoubleClick);
    canvas.removeEventListener("webglcontextlost", this.onContextLostEvent);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.controls.removeEventListener("start", this.onControlsStart);
    this.controls.removeEventListener("change", this.onControlsChange);
    this.controls.dispose();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        geometries.add(o.geometry);
        const list: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
        list.forEach((m) => materials.add(m));
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    this.atlas.dispose();
    this.glowTex.dispose();
    this.scene.environment?.dispose();
    this.sun.shadow.dispose();
    this.renderer.forceContextLoss();
    this.renderer.dispose();
    canvas.remove();
  }

  private readonly onControlsStart = () => {
    this.controls.autoRotate = false;
    this.camAnim = 0;
    this.wake();
  };

  private readonly onControlsChange = () => this.wake();

  private readonly onDoubleClick = () => {
    this.frameCamera(false);
    this.wake();
  };

  private readonly onVisibility = () => {
    if (!document.hidden) this.wake();
  };

  private readonly onContextLostEvent = (e: Event) => {
    e.preventDefault();
    this.onContextLost?.();
  };

  private readonly onWheel = (e: WheelEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    if (this.raycaster.intersectObject(this.knob, true).length === 0) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.onKnobWheel?.(e.deltaY < 0 ? 4 : -4);
  };

  private readonly tick = () => {
    this.raf = 0;
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const emissive = COLORWAYS[this.colorway].light ? 0.55 : 0.9;
    let busy = false;
    for (const k of this.keys) {
      const target = k.baseY - (k.down ? TRAVEL : 0);
      const y = k.mesh.position.y;
      if (Math.abs(target - y) > 0.0005) {
        k.mesh.position.y = y + (target - y) * Math.min(1, dt * (k.down ? 70 : 20));
        busy = true;
      } else {
        k.mesh.position.y = target;
      }
      if (k.glow > 0) {
        k.glow = Math.max(0, k.glow - dt * (k.down ? 0.3 : 2.2));
        busy = true;
      }
      k.mat.emissiveIntensity = k.glow * emissive;
      k.under.opacity = k.glow;
      k.halo.opacity = k.glow * 0.4;
    }
    const kr = this.knob.rotation.y;
    if (Math.abs(this.knobTarget - kr) > 0.001) {
      this.knob.rotation.y = kr + (this.knobTarget - kr) * Math.min(1, dt * 12);
      busy = true;
    }
    if (this.camAnim > 0) {
      this.camAnim -= dt;
      this.camera.position.lerp(this.camGoal, Math.min(1, dt * 4));
      this.camera.lookAt(LOOK_AT);
      busy = true;
    }
    if (this.controls.update() || this.controls.autoRotate) busy = true;
    this.renderer.render(this.scene, this.camera);
    if (busy && !document.hidden && !this.raf) this.raf = requestAnimationFrame(this.tick);
  };

  private wake() {
    if (this.raf || this.disposed) return;
    this.clock.getDelta();
    this.raf = requestAnimationFrame(this.tick);
  }

  private applyQuality() {
    const showcase = this.mode === "showcase-idle";
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, showcase ? 2 : 1.5));
    const size = showcase ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  private fitDistance(width: number) {
    const v = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(v / 2) * this.camera.aspect);
    return Math.max(width / 2 / Math.tan(hfov / 2), (7.8 / Math.tan(v / 2) / 2) * 1.1);
  }

  private frameCamera(instant: boolean) {
    const idle = this.mode === "showcase-idle";
    const polar = THREE.MathUtils.degToRad(idle ? 54 : 44);
    const az = THREE.MathUtils.degToRad(idle ? -22 : -6);
    const d = this.fitDistance(idle ? 23 : 21);
    this.camGoal
      .set(d * Math.sin(polar) * Math.sin(az), d * Math.cos(polar), d * Math.sin(polar) * Math.cos(az))
      .add(LOOK_AT);
    this.controls.target.copy(LOOK_AT);
    this.controls.autoRotate = idle;
    this.controls.enableZoom = idle;
    if (instant) {
      this.camera.position.copy(this.camGoal);
      this.camera.lookAt(LOOK_AT);
      this.camAnim = 0;
    } else {
      this.camAnim = 1.2;
    }
  }

  private light(k: KeyEntry, tone: KeyTone, strength: number) {
    const c = tone === "bad" ? RED : AMBER;
    k.mat.emissive.copy(c);
    k.under.color.copy(c);
    k.halo.color.copy(c);
    k.glow = Math.max(k.glow, strength);
  }

  private ripple(src: KeyEntry) {
    const p = src.mesh.position;
    for (const k of this.keys) {
      if (k === src) continue;
      const d = Math.hypot(k.mesh.position.x - p.x, k.mesh.position.z - p.z);
      if (d > 3.2) continue;
      const id = window.setTimeout(() => {
        this.timers.delete(id);
        this.light(k, "ok", 0.55 * (1 - d / 3.2));
        this.wake();
      }, d * 70);
      this.timers.add(id);
    }
  }

  private capGeometry(w: number, h: number): RoundedBoxGeometry {
    const id = `${w}_${h}`;
    const cached = this.capCache.get(id);
    if (cached) return cached;
    const g = new RoundedBoxGeometry(w, h, CAP_DEPTH, 3, 0.075);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getY(i) + h / 2) / h;
      pos.setX(i, pos.getX(i) * (1 - t * ((2 * 0.11) / w)));
      pos.setZ(i, pos.getZ(i) * (1 - t * ((2 * 0.12) / CAP_DEPTH)));
    }
    pos.needsUpdate = true;
    this.capCache.set(id, g);
    return g;
  }

  private buildCase(board: THREE.Group) {
    const base = new THREE.Mesh(
      new RoundedBoxGeometry(BOARD_W + 2 * MARGIN, 0.95, BOARD_D + 2 * MARGIN, 6, 0.28),
      this.caseMat
    );
    base.position.y = -0.475;
    base.castShadow = true;
    base.receiveShadow = true;
    board.add(base);

    const outer = roundedRect(BOARD_W + 2 * MARGIN - 0.12, BOARD_D + 2 * MARGIN - 0.12, 0.26);
    outer.holes.push(roundedRect(BOARD_W + 0.22, BOARD_D + 0.22, 0.12));
    const ringGeo = new THREE.ExtrudeGeometry(outer, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 4,
      curveSegments: 12,
    });
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, this.caseMat);
    ring.position.y = -0.02;
    ring.castShadow = true;
    ring.receiveShadow = true;
    board.add(ring);

    const plate = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W + 0.2, 0.04, BOARD_D + 0.2), this.plateMat);
    plate.position.y = PLATE_Y - 0.02;
    plate.receiveShadow = true;
    board.add(plate);
  }

  private buildKnob(board: THREE.Group, x: number, z: number) {
    this.knob.position.set(x, PLATE_Y, z);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.42, 0.62, 64),
      new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 1, roughness: 0.22 })
    );
    body.position.y = 0.31;
    body.castShadow = true;
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.4, 0.04, 64),
      new THREE.MeshStandardMaterial({ color: 0xaeb4bd, metalness: 1, roughness: 0.35 })
    );
    top.position.y = 0.64;
    const indicator = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.02, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xf5a623, emissive: 0xf5a623, emissiveIntensity: 2.2 })
    );
    indicator.position.set(0, 0.665, -0.2);
    this.knob.add(body, top, indicator);
    board.add(this.knob);
  }

  private buildKeys(board: THREE.Group) {
    LAYOUT.forEach((row, r) => {
      let cursor = 0;
      for (const item of row) {
        if (item.kind === "spacer") {
          cursor += item.units;
          continue;
        }
        const units = item.kind === "knob" ? 1 : item.units;
        const x = cursor + units / 2 - BOARD_W / 2;
        const z = rowZ(r) + 0.5 - BOARD_D / 2;
        cursor += units;
        if (item.kind === "knob") {
          this.buildKnob(board, x, z);
          continue;
        }
        const w = units - KEY_GAP;
        const h = ROW_HEIGHT[r];
        const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, emissive: 0x000000 });
        const mesh = new THREE.Mesh(this.capGeometry(w, h), mat);
        const baseY = PLATE_Y + 0.14 + h / 2;
        mesh.position.set(x, baseY, z);
        mesh.rotation.x = ROW_TILT[r];
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        board.add(mesh);

        const cell = this.atlas.register({ label: item.label, shift: item.shift, cls: item.cls });
        const legendGeo = new THREE.PlaneGeometry(0.5, 0.5);
        this.atlas.applyUv(legendGeo, cell);
        const legend = new THREE.Mesh(legendGeo, this.legendMat);
        legend.rotation.x = -Math.PI / 2;
        legend.position.set(units > 1.3 ? -(w / 2 - 0.11) + 0.27 : 0, h / 2 + 0.003, -0.02);
        mesh.add(legend);

        const under = new THREE.MeshBasicMaterial({
          map: this.glowTex,
          color: AMBER,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const underMesh = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.7, 1.6), under);
        underMesh.rotation.x = -Math.PI / 2;
        underMesh.position.set(x, PLATE_Y + 0.006, z);
        board.add(underMesh);

        const halo = new THREE.MeshBasicMaterial({
          map: this.glowTex,
          color: AMBER,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
        });
        const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(w + 1.1, 1.9), halo);
        haloMesh.rotation.x = -Math.PI / 2;
        haloMesh.position.set(x, baseY + h / 2 + 0.05, z);
        haloMesh.renderOrder = 10;
        board.add(haloMesh);

        const entry: KeyEntry = { cls: item.cls, mesh, mat, under, halo, baseY, down: false, glow: 0 };
        this.keys.push(entry);
        this.byCode.set(item.code, entry);
      }
    });
  }
}
```

Three notes for the implementer:

- `tick` reschedules only when `this.raf` is still 0. `controls.update()` fires `change` synchronously, and `onControlsChange` calls `wake()`; without the guard, each moving frame would start a second animation-frame chain.

- `capCache` geometries are shared by many keys. `dispose()` collects geometries into a `Set` before disposing, so shared ones are disposed once.
- The arrow-function handlers are class fields. They read `this.controls` only when called, after the constructor has assigned it.

- [ ] **Step 4:** Verify.

```bash
rtk pnpm type:check && rtk pnpm lint
```

Expected: clean. Nothing renders the scene yet. If `three/addons/...` imports fail to resolve in `tsc`, switch them to `three/examples/jsm/...` with the same file names.

---

## 09 · Task 6: Stage integration

**Files:** create `src/components/keyboard3d/capabilities.ts`, `src/components/keyboard3d/Keyboard3D.tsx`, `src/components/keyboard3d/KeyboardStage.tsx`; modify `src/components/TypingArena.tsx`, `src/useApp.tsx`.

**Consumes:** `KeyboardScene`, `StageMode` (Task 5); `registerScene`/`unregisterScene` (Task 3); `soundEngine` (Task 2); `keyboardView` from `useTypingArena` (Task 3).

**Produces:** `KeyboardStage` props `{ view: "compact" | "showcase"; phase: Phase; activeKeys: string[]; wrongKeys: string[] }`; a default-exported `Keyboard3D` with props `{ mode: StageMode; onContextLost: () => void }`.

- [ ] **Step 1:** Create `src/components/keyboard3d/capabilities.ts`:

```ts
export function hasWebGL(): boolean {
  if (typeof window === "undefined" || typeof window.WebGLRenderingContext === "undefined") {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
```

jsdom has no `WebGLRenderingContext`, so `hasWebGL()` returns `false` there without calling `getContext`, which avoids jsdom's "not implemented" console noise.

- [ ] **Step 2:** Create `src/components/keyboard3d/Keyboard3D.tsx`:

```tsx
import { useEffect, useRef } from "react";

import { soundEngine } from "../../audio/soundEngine";
import useSettingsStore from "../../store/settings/settingsStore";
import { KeyboardScene, type StageMode } from "./KeyboardScene";
import { registerScene, unregisterScene } from "./keyboardBus";

interface Keyboard3DProps {
  mode: StageMode;
  onContextLost: () => void;
}

export default function Keyboard3D({ mode, onContextLost }: Keyboard3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<KeyboardScene | null>(null);
  const initialMode = useRef(mode);
  const contextLostRef = useRef(onContextLost);
  const colorway = useSettingsStore((s) => s.colorway);
  const volume = useSettingsStore((s) => s.volume);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const settings = useSettingsStore.getState();
    const scene = new KeyboardScene(el, {
      colorway: settings.colorway,
      volume: settings.volume,
      mode: initialMode.current,
    });
    scene.onKnobWheel = (delta) => {
      const s = useSettingsStore.getState();
      s.setVolume(s.volume + delta);
      soundEngine.setVolume(useSettingsStore.getState().volume);
      soundEngine.preview();
    };
    scene.onContextLost = () => contextLostRef.current();
    const handleBlur = () => scene.releaseAll();
    window.addEventListener("blur", handleBlur);
    sceneRef.current = scene;
    registerScene(scene);
    return () => {
      window.removeEventListener("blur", handleBlur);
      unregisterScene(scene);
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setMode(mode);
  }, [mode]);

  useEffect(() => {
    sceneRef.current?.setColorway(colorway);
  }, [colorway]);

  useEffect(() => {
    sceneRef.current?.setVolume(volume);
  }, [volume]);

  return <div ref={containerRef} className="h-full w-full" />;
}
```

- [ ] **Step 3:** Create `src/components/keyboard3d/KeyboardStage.tsx`:

```tsx
import {
  Component,
  type ReactNode,
  Suspense,
  lazy,
  useCallback,
  useState,
} from "react";

import type { Phase } from "../../hooks/useTypingEngine";
import { KeyboardHeatmap } from "../KeyboardHeatmap";
import type { StageMode } from "./KeyboardScene";
import { hasWebGL, prefersReducedMotion } from "./capabilities";

const Keyboard3D = lazy(() => import("./Keyboard3D"));

interface BoundaryProps {
  onError: () => void;
  children: ReactNode;
}

class Boundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface KeyboardStageProps {
  view: "compact" | "showcase";
  phase: Phase;
  activeKeys: string[];
  wrongKeys: string[];
}

export function KeyboardStage({ view, phase, activeKeys, wrongKeys }: KeyboardStageProps) {
  const [can3D] = useState(() => hasWebGL() && !prefersReducedMotion());
  const [failed, setFailed] = useState(false);
  const handleFail = useCallback(() => setFailed(true), []);

  const fallback = (
    <KeyboardHeatmap
      activeKeys={activeKeys}
      wrongKeys={wrongKeys}
      label="live typing keyboard"
      variant="live"
      classProps={{ className: "opacity-80" }}
    />
  );

  if (!can3D || failed) return fallback;

  const mode: StageMode =
    view === "showcase" ? (phase === "running" ? "showcase-running" : "showcase-idle") : "compact";

  return (
    <div
      data-keyboard3d
      aria-label="live typing keyboard"
      className="w-full transition-[height] duration-500"
      style={{ height: mode === "showcase-idle" ? 420 : 240 }}
    >
      <Boundary onError={handleFail}>
        <Suspense fallback={fallback}>
          <Keyboard3D mode={mode} onContextLost={handleFail} />
        </Suspense>
      </Boundary>
    </div>
  );
}
```

- [ ] **Step 4:** In `src/components/TypingArena.tsx`:
  - Replace `import { KeyboardHeatmap } from "./KeyboardHeatmap";` with `import { KeyboardStage } from "./keyboard3d/KeyboardStage";`.
  - Add `keyboardView,` to the destructuring of `useTypingArena(props)`.
  - Above `/*=== Return ===*/`, add:

```tsx
  const keyboardVisible =
    keyboardView !== "off" &&
    (phase === "running" || (keyboardView === "showcase" && phase === "idle"));
```

  - Replace the whole `data-testid="live-keyboard-wrap"` block (the `<div className={cn("absolute mt-16 ...` through its closing `</div>`) with:

```tsx
        <div
          className={cn(
            "pointer-events-none absolute mt-16 flex w-full justify-center opacity-0 transition-opacity duration-300",
            keyboardVisible && "pointer-events-auto opacity-100",
            isPaused && "opacity-10"
          )}
          data-testid="live-keyboard-wrap"
        >
          {keyboardView !== "off" && (
            <KeyboardStage
              view={keyboardView}
              phase={phase}
              activeKeys={activeKeys}
              wrongKeys={wrongKeys}
            />
          )}
        </div>
```

- [ ] **Step 5:** In `src/useApp.tsx`, replace the mouse-move handler body:

```ts
    const handleMouseMove = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest("[data-keyboard3d]")) return;
      if (engine.phase === "running" && !isPaused) setTyping("isPaused", true);
    };
```

- [ ] **Step 6:** Format and verify.

```bash
rtk pnpm prettier:fix && rtk pnpm type:check && rtk pnpm lint && rtk pnpm test && rtk pnpm build
```

Expected:
- All clean, and all 4 `TypingArena live keyboard` tests pass, because jsdom takes the 2D fallback.
- `pnpm build` shows a separate `Keyboard3D-*.js` chunk.
- `grep -l WebGLRenderer dist/assets/*.js` lists only that chunk.

- [ ] **Step 7:** Manual check in `rtk pnpm dev` (http://localhost:5181):
  - **Compact:** the keyboard is hidden at idle and appears when you start typing. Keys sink and glow amber (red on a mistake). Dragging rotates it without pausing the test, typing continues straight after, and double-click resets the view.
  - **Showcase:** at idle, a big auto-rotating keyboard sits below the visible words, and the scroll wheel zooms. The first keypress shrinks it to compact framing.
  - **Off:** no keyboard at all.
  - **Colourways:** switching in the drawer updates the keyboard live, with no washout on Retro or Arctic.
  - **Knob:** scrolling over it changes the volume and the drawer slider follows.
  - **Pause:** pausing (mouse moved elsewhere) dims the keyboard to 10%.

---

## 10 · Task 7: Verification pass

**Files:** create `.superpowers/verify/screens.mjs` (gitignored, not shipped).

- [ ] **Step 1:** Create `.superpowers/verify/screens.mjs`:

```js
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const [url, outDir] = process.argv.slice(2);
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const port = 9333;
mkdirSync(outDir, { recursive: true });
const proc = spawn(
  chrome,
  [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${outDir}/profile`,
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--window-size=1400,1000",
    "about:blank",
  ],
  { stdio: "ignore" }
);

let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    target = list.find((t) => t.type === "page");
  } catch {
    target = undefined;
  }
}

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let seq = 0;
const pending = new Map();
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg.result);
    pending.delete(msg.id);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    seq += 1;
    pending.set(seq, resolve);
    ws.send(JSON.stringify({ id: seq, method, params }));
  });
const keyDown = (code, key) =>
  send("Input.dispatchKeyEvent", { type: "keyDown", code, key, text: key });
const keyUp = (code, key) => send("Input.dispatchKeyEvent", { type: "keyUp", code, key });
const shot = async (name) => {
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${outDir}/${name}.png`, Buffer.from(data, "base64"));
};
const applySettings = async (patch) => {
  await send("Runtime.evaluate", {
    expression: `(() => { const raw = JSON.parse(localStorage.getItem("rush_settings") || '{"state":{},"version":0}'); Object.assign(raw.state, ${JSON.stringify(patch)}); localStorage.setItem("rush_settings", JSON.stringify(raw)); })()`,
  });
  await send("Page.reload");
  await sleep(4000);
};
const typeSome = async () => {
  for (const [code, key] of [["KeyT", "t"], ["KeyH", "h"], ["KeyQ", "q"]]) {
    await keyDown(code, key);
    await keyUp(code, key);
  }
  await keyDown("KeyE", "e");
  await sleep(150);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Page.navigate", { url });
await sleep(4000);

for (const colorway of ["carbon", "retro", "arctic"]) {
  await applySettings({ keyboardView: "showcase", colorway });
  await shot(`showcase-idle-${colorway}`);
  await typeSome();
  await shot(`showcase-running-${colorway}`);
  await keyUp("KeyE", "e");
  await applySettings({ keyboardView: "compact", colorway });
  await typeSome();
  await shot(`compact-running-${colorway}`);
  await keyUp("KeyE", "e");
}

ws.close();
proc.kill();
```

- [ ] **Step 2:** Run it against the dev server (keep `rtk pnpm dev` running in another terminal):

```bash
node .superpowers/verify/screens.mjs http://localhost:5181 .superpowers/verify/out
```

Expected: 9 PNGs in `.superpowers/verify/out`. Open each with the Read tool and check:
- Every colourway renders a solid 3D keyboard, with no white haze on Retro or Arctic.
- In the running shots, the `E` key is sunk and glowing, and at least one key glows red (the `q` is likely wrong for the first word).
- Showcase idle shows the words above the large keyboard.

- [ ] **Step 3:** Full static checks:

```bash
rtk pnpm prettier:check && rtk pnpm lint && rtk pnpm type:check && rtk pnpm test && rtk pnpm build
```

Expected: all clean. Write down the gzipped size of the `Keyboard3D-*.js` chunk from the build output and report it to the user.

- [ ] **Step 4:** Manual checklist in a real browser:
  - [ ] All 7 sound profiles, volume slider, Header mute, knob wheel.
  - [ ] Retro beep: combo pitch-up identical to before.
  - [ ] Holding a key: one press sound, no repeats; release sound on key up.
  - [ ] Rotating during a running test never drops typed characters or pauses the test.
  - [ ] Page scroll works over the compact keyboard during a test.
  - [ ] macOS System Settings → Accessibility → Display → Reduce motion: the 2D keyboard is used.
  - [ ] Chrome with `--disable-webgl` (or `chrome://flags` WebGL off): the 2D keyboard is used, with no errors in the console.
  - [ ] Switching tabs stops rendering (Performance panel shows no frames while hidden).

---

## 11 · Task 8: Recorded samples (per profile, repeatable)

Run this once per profile, after the user has downloaded candidate recordings. Until a profile passes Step 5, it keeps its synth recipe and nothing else changes.

**Files:** create `scripts/prepare-sound.sh` and `public/sounds/LICENSES.md` (first run only); add `public/sounds/<profile>/*.wav`; modify `src/audio/profiles.ts`.

- [ ] **Step 1:** Install ffmpeg (first run only, with the user's OK): `brew install ffmpeg`.

- [ ] **Step 2:** Create `scripts/prepare-sound.sh` (first run only) and `chmod +x` it:

```bash
#!/usr/bin/env bash
set -euo pipefail
input="$1"
start="$2"
output="$3"
length="${4:-0.15}"
fade_start=$(awk "BEGIN { print $length - 0.02 }")
tmp="$(mktemp -t rushsound).wav"
ffmpeg -hide_banner -loglevel error -y -ss "$start" -t "$length" -i "$input" -ac 1 -ar 44100 \
  -af "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.002,afade=t=out:st=${fade_start}:d=0.02" \
  -c:a pcm_s16le "$tmp"
peak=$(ffmpeg -hide_banner -i "$tmp" -af volumedetect -f null - 2>&1 | awk '/max_volume/ { print $5 }')
gain=$(awk "BEGIN { print -3 - ($peak) }")
ffmpeg -hide_banner -loglevel error -y -i "$tmp" -af "volume=${gain}dB" -c:a pcm_s16le "$output"
rm -f "$tmp"
```

Usage: `scripts/prepare-sound.sh <input> <start_seconds> <output.wav> [length_seconds]`. Use length `1.0` for `bell.wav`.

- [ ] **Step 3:** Find keystroke onsets in a recording:

```bash
ffmpeg -hide_banner -i <recording> -af silencedetect=noise=-40dB:d=0.05 -f null - 2>&1 | grep silence_end
```

Each `silence_end` value is a keystroke onset. Pick clean ones, and listen to confirm press vs release. Then produce, under `public/sounds/<profile>/`:
- `press-1.wav` … `press-4.wav`
- `release-1.wav`, `release-2.wav`
- `space-press.wav`, `space-release.wav`
- `enter-press.wav`
- for typewriter only, `bell.wav`

If a recording has no separate space or enter strike, use a deeper press for those files.

- [ ] **Step 4:** Create `public/sounds/LICENSES.md` on the first run:

```markdown
# Sound licences

Every file below is CC0 1.0 and was checked on the file's own page, not a search snippet or third-party list.

| Profile | File | Source URL | Author | Licence | Verified |
|---|---|---|---|---|---|
```

Add one row per produced file, e.g. `| thock | press-1.wav | https://freesound.org/s/<id>/ | <author> | CC0 1.0 | 2026-12-01 |`.

- [ ] **Step 5:** Acceptance gate. All files from Step 3 must exist for the profile, and every one of them must have a filled `LICENSES.md` row. Only then edit that profile's entry in `src/audio/profiles.ts`, adding `samples`:

```ts
  thock: {
    id: "thock",
    name: "Thock",
    description: "deep, lubed linear switches",
    recipe: SYNTH.thock,
    samples: sampleSet("thock"),
  },
```

For typewriter use `samples: sampleSet("typewriter", true)`.

- [ ] **Step 6:** Verify.

```bash
rtk pnpm type:check && rtk pnpm build && ls -la public/sounds/<profile>
```

Expected:
- The profile folder holds 9 files (10 for typewriter), each under 15 KB.
- In `pnpm dev`, picking the profile plays the recordings; the Network tab shows the WAVs loading only after the profile is selected.
- Renaming one file temporarily makes the profile fall back to its synth with no console errors. Rename it back afterwards.

---

## 12 · Spec coverage

| Spec section | Task |
|---|---|
| 01 Overview goals 1–5 | 3, 4, 5, 6 (keyboard, view, colourways); 2, 3, 4 (sounds, volume) |
| 02 Decisions | 5 (WebGL, no bloom, per-colourway exposure), 6 (lazy, fallback), 2 (WAV, synth fallback) |
| 03 Settings | 1 (state), 4 (drawer UI, preview), 6 (knob → setVolume) |
| 04 Sound behaviour | 2 (retro/error/complete/off rules), 3 (press/release, `e.repeat`, combo-tier rate) |
| 05 Sound engine and recordings | 2 (engine, profiles, synth), 8 (layout, sourcing, LICENSES, acceptance gate) |
| 06 3D keyboard architecture | 5 (layout, colourways, atlas, scene), 3 (keyboardBus) |
| 07 App integration | 3 (key down/up flow), 6 (visibility table, wrap, KeyboardStage) |
| 08 Performance and focus | 5 (render on demand, pixel ratio, shadow size, hidden tab), 6 (lazy chunk, mouse-move exemption, pointer-events), existing arena click refocus |
| 09 Fallbacks | 6 (WebGL, reduced motion, chunk failure, context loss), 2 (samples, AudioContext) |
| 10 Verification | 7 |
| 11 Out of scope and risks | no task by design |

---

## 13 · Post-implementation changes

These changes came out of the task reviews, the verification run and the final whole-branch review. The code below is the shipped code.

### Task 5 review: render loop and disposal

- `tick` reschedules only when nothing else did: `if (busy && !document.hidden && !this.raf) this.raf = requestAnimationFrame(this.tick);`. `controls.update()` fires `change` synchronously, `onControlsChange` calls `wake()`, and without this guard every moving frame started a second chain.
- `dispose()` also calls `this.sun.shadow.dispose()` and `this.renderer.forceContextLoss()` before `this.renderer.dispose()`.
- `RoomEnvironment` is disposed right after PMREM baking.
- `LegendAtlas` takes an `onRedraw` callback (the scene passes `() => this.wake()`), so the legends redraw after web fonts load even on an idle scene. The redraw is skipped once disposed.

### Verification run: resize flicker and showcase height

- `resize()` ends with `this.renderer.render(this.scene, this.camera);` before `this.wake();`. `setSize` clears the canvas, and the ResizeObserver callback runs before paint, so waiting for the next frame painted a blank canvas during the stage's 500 ms height transition.
- Showcase idle measures the available space instead of a fixed 420 px (see `KeyboardStage.tsx` below).

### Final review fixes

- **WebGL probe:** cached per session, and the probe context is released.
- **Session-level 2D fallback:** a module-level `sessionFailed` flag survives the typing ↔ results remount.
- **Stuck keys:** the bus gained `releaseAllKeys()`. `useTypingArena`'s key-up handler calls it on `e.key === "Meta"` (macOS sends no keyup for keys pressed while Cmd is held), and the hidden input's `onBlur` calls it first.
- **Persisted settings validation:** an unknown stored enum or a non-finite volume falls back to the default.
- **Glow planes:** each key keeps `underMesh` and `haloMesh` on its entry; they start `visible = false`, and `tick` sets `visible = k.glow > 0`.
- **Audio resume:** `this.audio.ctx.resume().catch(() => undefined);`
- **Lint:** `.superpowers` is in `globalIgnores` in `eslint.config.js`.
- **Copy:** the Retro beep description is now "Rush's original synth click".
- **Verification script:** `.superpowers/verify/screens.mjs` puts its Chrome profile in `os.tmpdir()` (the profile inside the repo broke `eslint .`).

`src/components/keyboard3d/capabilities.ts`:

```ts
let webglSupport: boolean | null = null;

export function hasWebGL(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.WebGLRenderingContext === "undefined"
  ) {
    return false;
  }
  if (webglSupport !== null) return webglSupport;
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    webglSupport = Boolean(context);
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webglSupport = false;
  }
  return webglSupport;
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
```

`src/components/keyboard3d/keyboardBus.ts`:

```ts
export type BusTone = "ok" | "bad";

interface PressTarget {
  press: (code: string, tone: BusTone) => void;
  release: (code: string) => void;
  releaseAll: () => void;
}

let active: PressTarget | null = null;

export function registerScene(scene: PressTarget) {
  active = scene;
}

export function unregisterScene(scene: PressTarget) {
  if (active === scene) active = null;
}

export function pressKey(code: string, tone: BusTone) {
  active?.press(code, tone);
}

export function releaseKey(code: string) {
  active?.release(code);
}

export function releaseAllKeys() {
  active?.releaseAll();
}
```

`src/components/keyboard3d/KeyboardStage.tsx`:

```tsx
import {
  Component,
  type ReactNode,
  Suspense,
  lazy,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import type { Phase } from "../../hooks/useTypingEngine";
import { KeyboardHeatmap } from "../KeyboardHeatmap";
import type { StageMode } from "./KeyboardScene";
import { hasWebGL, prefersReducedMotion } from "./capabilities";

const Keyboard3D = lazy(() => import("./Keyboard3D"));

const FOOTER_CLEARANCE = 64;

let sessionFailed = false;

interface BoundaryProps {
  onError: () => void;
  children: ReactNode;
}

class Boundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface KeyboardStageProps {
  view: "compact" | "showcase";
  phase: Phase;
  activeKeys: string[];
  wrongKeys: string[];
}

export function KeyboardStage({
  view,
  phase,
  activeKeys,
  wrongKeys,
}: KeyboardStageProps) {
  const [can3D] = useState(() => hasWebGL() && !prefersReducedMotion());
  const [failed, setFailed] = useState(() => sessionFailed);
  const handleFail = useCallback(() => {
    sessionFailed = true;
    setFailed(true);
  }, []);
  const stageRef = useRef<HTMLDivElement>(null);
  const [idleHeight, setIdleHeight] = useState(420);

  const mode: StageMode =
    view === "showcase"
      ? phase === "running"
        ? "showcase-running"
        : "showcase-idle"
      : "compact";

  useLayoutEffect(() => {
    const measure = () => {
      const el = stageRef.current;
      if (!el) return;
      const available =
        window.innerHeight - el.getBoundingClientRect().top - FOOTER_CLEARANCE;
      setIdleHeight(Math.round(Math.max(240, Math.min(420, available))));
    };
    measure();
    window.addEventListener("resize", measure);
    const arena = stageRef.current?.parentElement?.parentElement;
    let observer: ResizeObserver | null = null;
    if (arena && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measure);
      observer.observe(arena);
    }
    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [mode]);

  const fallback = (
    <KeyboardHeatmap
      activeKeys={activeKeys}
      wrongKeys={wrongKeys}
      label="live typing keyboard"
      variant="live"
      classProps={{ className: "opacity-80" }}
    />
  );

  if (!can3D || failed) return fallback;

  return (
    <div
      ref={stageRef}
      data-keyboard3d
      aria-label="live typing keyboard"
      className="w-full transition-[height] duration-500"
      style={{ height: mode === "showcase-idle" ? idleHeight : 240 }}
    >
      <Boundary onError={handleFail}>
        <Suspense fallback={fallback}>
          <Keyboard3D mode={mode} onContextLost={handleFail} />
        </Suspense>
      </Boundary>
    </div>
  );
}
```

`src/store/settings/settingsStore.ts`, module constants and the `merge` option added to the `persist` config:

```ts
const KEYBOARD_VIEWS: readonly KeyboardView[] = ["compact", "showcase", "off"];
const COLORWAYS: readonly ColorwayId[] = ["carbon", "retro", "arctic"];
const COLORWAYS: readonly ColorwayId[] = ["carbon", "retro", "arctic"];
const SOUND_PROFILES: readonly SoundProfileId[] = [
const SOUND_PROFILES: readonly SoundProfileId[] = [
const SOUND_PROFILES: readonly SoundProfileId[] = [
  "thock",
  "thock",
  "thock",
  "creamy",
  "creamy",
  "creamy",
  "clacky",
  "clacky",
  "clacky",
  "clicky",
  "clicky",
  "clicky",
  "typewriter",
  "typewriter",
  "typewriter",
  "retro",
  "retro",
  "retro",
  "off",
  "off",
  "off",
];
];
];
```

```ts
        merge: (persisted, current) => {
          const merged: ISettingsStore = {
            ...current,
            ...(typeof persisted === "object" && persisted !== null
              ? (persisted as Partial<ISettingsStore>)
              : {}),
          };
          const raw: Record<string, unknown> =
            typeof persisted === "object" && persisted !== null
              ? (persisted as Record<string, unknown>)
              : {};
          const pick = <T extends string>(
            value: unknown,
            allowed: readonly T[],
            fallback: T
          ): T => allowed.find((option) => option === value) ?? fallback;
          const volume = raw.volume;
          return {
            ...merged,
            keyboardView: pick(
              raw.keyboardView,
              KEYBOARD_VIEWS,
              current.keyboardView
            ),
            colorway: pick(raw.colorway, COLORWAYS, current.colorway),
            soundProfile: pick(
              raw.soundProfile,
              SOUND_PROFILES,
              current.soundProfile
            ),
            volume:
              typeof volume === "number" && Number.isFinite(volume)
                ? Math.max(0, Math.min(100, Math.round(volume)))
                : current.volume,
          };
        },
```

### User feedback: Showcase start page, locked keyboard while typing

- Showcase is the default `keyboardView`, so the start page shows the large 3D keyboard. `settingsStore` persists with `version: 1`, and a one-time `migrate` from version 0 turns a saved `"compact"` into `"showcase"`.
- Rotation, zoom and double-click reset work only in Showcase idle. `frameCamera` sets `this.controls.enabled = idle` next to `autoRotate` and `enableZoom`.
- `TypingArena` gives the keyboard wrap `pointer-events-auto` only when `keyboardView === "showcase" && phase === "idle"`. While typing, the keyboard sits fixed under the words and ignores the mouse.
- The `[data-keyboard3d]` exemption in the `useApp` mouse-move pause is removed: the keyboard is never interactive while a test runs, so mouse movement over it pauses the test like anywhere else.
- `TypingArena.test.tsx` sets the view to Compact in the "fades the keyboard out outside the running phase" test, because that behaviour now belongs to Compact only.

### User feedback: start screen and auto-fit camera

- Typing store: new `intro: boolean` (initially `true`). `useTypingArena` derives `showIntro = intro && keyboardView === "showcase" && phase === "idle"`, clears `intro` when the view is not Showcase, and returns `showIntro` and `dismissIntro`.
- `handleKeyDownWrapper`: while `showIntro`, keys only call `soundEngine.key("press", code, 0)` and `pressKey(code, "ok")`; Enter, Tab and Space have their default prevented; Enter calls `dismissIntro()`. Nothing reaches the typing engine.
- `useHeader`: `hideChrome` also includes the start screen (`intro && keyboardView === "showcase" && phase === "idle"`), so the header is hidden there.
- `RushMark` takes optional `size` and `className` props (default 18).
- `TypingArena`: on the start screen the keyboard wrap is `fixed inset-x-0 top-10 bottom-14` (`sm:top-14`) with the title (`RushMark size="1em"` + RUSH, `text-signal font-mono font-bold tracking-tight text-5xl sm:text-7xl`), a `flex-1` stage box (`pointer-events-auto`) and the start button and hint. The words block gets `invisible` and `aria-hidden`, and the shortcut hints are hidden. The children keep stable positions, so the scene is not rebuilt when the start screen closes.
- `KeyboardStage`: props are now `view`, `intro`, `activeKeys`, `wrongKeys` (no `phase`). Mode is `showcase-idle` when `intro`, `showcase-running` for Showcase otherwise, and `compact` for Compact. The measured height (`FOOTER_CLEARANCE`, `useLayoutEffect`, `ResizeObserver`) is gone: the stage is `h-full` on the start screen and `h-60` elsewhere.
- `KeyboardScene`: `fitCorners`/`fitCenter` come from `Box3.setFromObject(board)`. `fitAt(polar, az, tanV, tanH)` returns the distance that fits all corners from one direction; `fitRadius(polar, az)` returns `max(fitAt(current), FIT_FLOOR × max over FIT_STEPS azimuths) × FIT_MARGIN` with `FIT_STEPS = 36`, `FIT_FLOOR = 0.8`, `FIT_MARGIN = 1.08`. `fitToView(dt)` eases the camera distance to `fitRadius × zoom` in `showcase-idle` once `camAnim` is done. `frameCamera` animates both the camera and `controls.target` (toward `fitCenter` on the start screen, `LOOK_AT` elsewhere) and snaps both when the animation ends. The wheel zooms (`ZOOM_MIN = 0.8`, `ZOOM_MAX = 1.8`) on the start screen when the pointer is not over the knob. OrbitControls zoom is off, and its distance limits are widened to 5–200 so they never fight the fit. `resize()` on the start screen refits without reframing.

### Still open (decided to leave, from the review triage)

- Retro beep, error and completion cues go through the master gain, so at the default volume of 60 they play about 6 dB quieter than before. This needs the user's decision.
- No limiter: very fast typing at high volume can clip.
- The scene is rebuilt on every typing ↔ results cycle. Measure it on the target hardware before hoisting the stage.
- First-keystroke resize work during the showcase height transition; shadow map `autoUpdate` while only the camera moves.
- On touch devices, OrbitControls sets `touch-action: none`, so on the start page the page can't be scrolled over the canvas.
- The human checklist in Task 7 Step 4 is still pending.
