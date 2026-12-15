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
      noise(ctx, out, t, {
        f: 850 * v * (big ? 0.7 : 1),
        q: 1.1,
        g: 0.55,
        len: 0.045,
      });
      tone(ctx, out, t, {
        f: 150 * v * (big ? 0.75 : 1),
        f2: 60,
        g: 0.4,
        len: 0.09,
      });
    },
    release: (ctx, out, t, v) => {
      noise(ctx, out, t, { f: 1300 * v, q: 1, g: 0.12, len: 0.03 });
    },
  },
  creamy: {
    press: (ctx, out, t, v, big) => {
      noise(ctx, out, t, {
        f: 1500 * v * (big ? 0.75 : 1),
        q: 0.7,
        g: 0.38,
        len: 0.04,
        type: "lowpass",
      });
      tone(ctx, out, t, { f: 200 * v, f2: 90, g: 0.18, len: 0.06 });
    },
    release: (ctx, out, t, v) => {
      noise(ctx, out, t, {
        f: 1800 * v,
        q: 0.7,
        g: 0.08,
        len: 0.025,
        type: "lowpass",
      });
    },
  },
  clacky: {
    press: (ctx, out, t, v, big) => {
      noise(ctx, out, t, {
        f: 3300 * v * (big ? 0.7 : 1),
        q: 1.6,
        g: 0.5,
        len: 0.03,
      });
      tone(ctx, out, t, {
        f: 320 * v,
        f2: 180,
        g: 0.12,
        len: 0.04,
        type: "triangle",
      });
    },
    release: (ctx, out, t, v) => {
      noise(ctx, out, t, { f: 3800 * v, q: 1.4, g: 0.2, len: 0.02 });
    },
  },
  clicky: {
    press: (ctx, out, t, v, big) => {
      noise(ctx, out, t, { f: 5200 * v, q: 3, g: 0.55, len: 0.012 });
      tone(ctx, out, t, { f: 2600 * v, g: 0.06, len: 0.012, type: "square" });
      noise(ctx, out, t + 0.02, {
        f: 2200 * v * (big ? 0.7 : 1),
        q: 1.2,
        g: 0.35,
        len: 0.035,
      });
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

export function retroClick(
  ctx: AudioContext,
  out: AudioNode,
  t: number,
  tier: ComboTier
) {
  tone(ctx, out, t, {
    f: CLICK_FREQ[tier],
    g: 0.04,
    len: 0.04,
    type: "square",
  });
}

export function errorBuzz(ctx: AudioContext, out: AudioNode, t: number) {
  tone(ctx, out, t, { f: 220, g: 0.06, len: 0.08, type: "sawtooth" });
}

export function completeArpeggio(ctx: AudioContext, out: AudioNode, t: number) {
  [523, 659, 784].forEach((f, i) => {
    tone(ctx, out, t + i * 0.08, { f, g: 0.08, len: 0.12 });
  });
}
