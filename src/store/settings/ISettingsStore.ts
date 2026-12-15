import type { TestResult } from "../../hooks/useTypingEngine";
import type { LifetimeStats } from "../../utils/achievements";
import type { Language } from "../../utils/generateWords";

export type VisualMode = "time" | "words" | "punct" | "nums" | "quotes";

export type CaretStyle = "line" | "underline";

export type KeyboardView = "showcase" | "off";
export type KeyboardModelId = "classic" | "slim";

export type ColorwayId = "carbon" | "retro" | "arctic";

export type SoundProfileId =
  | "thock"
  | "creamy"
  | "clacky"
  | "clicky"
  | "typewriter"
  | "retro"
  | "off";

export interface HistoryEntry {
  id: number;
  wpm: number;
  accuracy: number;
  errors: number;
  duration: number;
  mode: string;
  lang: string;
  timestamp: number;
}

export interface BestScore {
  wpm: number;
  accuracy: number;
  mode: string;
  lang: string;
  timestamp: number;
}

export interface ISettingsState {
  visualMode: VisualMode;
  duration: number;
  lang: Language;
  caretStyle: CaretStyle;
  suddenDeath: boolean;
  muted: boolean;
  keyboardView: KeyboardView;
  keyboardModel: KeyboardModelId;
  colorway: ColorwayId;
  soundProfile: SoundProfileId;
  volume: number;
  history: HistoryEntry[];
  best: BestScore | null;
  lifetime: LifetimeStats;
  unlocked: Record<string, number>;
}

export interface ISettingsStore extends ISettingsState {
  setVisualMode: (vm: VisualMode) => void;
  setDuration: (d: number) => void;
  setLang: (l: Language) => void;
  setCaretStyle: (s: CaretStyle) => void;
  toggleSuddenDeath: () => void;
  toggleMute: () => void;
  setKeyboardView: (v: KeyboardView) => void;
  setKeyboardModel: (m: KeyboardModelId) => void;
  setColorway: (c: ColorwayId) => void;
  setSoundProfile: (p: SoundProfileId) => void;
  setVolume: (v: number) => void;
  saveResult: (result: TestResult, lang: Language) => string[];
}
