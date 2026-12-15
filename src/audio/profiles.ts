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
  thock: {
    id: "thock",
    name: "Thock",
    description: "deep, lubed linear switches",
    recipe: SYNTH.thock,
  },
  creamy: {
    id: "creamy",
    name: "Creamy",
    description: "soft, muted tactile bump",
    recipe: SYNTH.creamy,
  },
  clacky: {
    id: "clacky",
    name: "Clacky",
    description: "bright, hard-plastic linear",
    recipe: SYNTH.clacky,
  },
  clicky: {
    id: "clicky",
    name: "Clicky",
    description: "sharp click on every press",
    recipe: SYNTH.clicky,
  },
  typewriter: {
    id: "typewriter",
    name: "Typewriter",
    description: "metal strike, bell on Enter",
    recipe: SYNTH.typewriter,
  },
  retro: {
    id: "retro",
    name: "Retro beep",
    description: "Rush's original synth click",
    recipe: null,
  },
  off: {
    id: "off",
    name: "Off",
    description: "no typing sounds",
    recipe: null,
  },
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
