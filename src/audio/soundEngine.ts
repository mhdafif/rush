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
  private samples = new Map<
    SoundProfileId,
    LoadedSamples | "loading" | "failed"
  >();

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
    if (phase === "press")
      recipe.press(
        audio.ctx,
        audio.master,
        audio.ctx.currentTime,
        rate,
        big,
        code
      );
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
      const Ctor =
        typeof window === "undefined" ? undefined : window.AudioContext;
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
    if (this.audio.ctx.state === "suspended")
      this.audio.ctx.resume().catch(() => undefined);
    return this.audio;
  }

  private applyGain() {
    if (!this.audio) return;
    this.audio.master.gain.value = this.muted
      ? 0
      : (this.volume / 100) ** 2 * 1.4;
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
      const [press, release, spacePress, spaceRelease, enterPress, bell] =
        await Promise.all([
          Promise.all(set.press.map(decode)),
          Promise.all(set.release.map(decode)),
          decode(set.spacePress),
          decode(set.spaceRelease),
          decode(set.enterPress),
          set.bell ? decode(set.bell) : Promise.resolve(undefined),
        ]);
      this.samples.set(id, {
        press,
        release,
        spacePress,
        spaceRelease,
        enterPress,
        bell,
      });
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
