import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";

import type { TestResult } from "../../hooks/useTypingEngine";
import { checkAchievements } from "../../utils/achievements";
import type {
  BestScore,
  ColorwayId,
  HistoryEntry,
  ISettingsState,
  ISettingsStore,
  KeyboardModelId,
  KeyboardView,
  SoundProfileId,
} from "./ISettingsStore";

const MAX_HISTORY = 5;

const KEYBOARD_VIEWS: readonly KeyboardView[] = ["showcase", "off"];
const KEYBOARD_MODELS: readonly KeyboardModelId[] = ["classic", "slim"];
const COLORWAYS: readonly ColorwayId[] = ["carbon", "retro", "arctic"];
const SOUND_PROFILES: readonly SoundProfileId[] = [
  "thock",
  "creamy",
  "clacky",
  "clicky",
  "typewriter",
  "retro",
  "off",
];

const initialState: ISettingsState = {
  visualMode: "time",
  duration: 30,
  lang: "en",
  caretStyle: "line",
  suddenDeath: false,
  muted: false,
  keyboardView: "showcase",
  keyboardModel: "classic",
  colorway: "carbon",
  soundProfile: "thock",
  volume: 60,
  history: [],
  best: null,
  lifetime: { tests: 0, words: 0, timeSec: 0, bestCombo: 0 },
  unlocked: {},
};

const useSettingsStore = create<ISettingsStore>()(
  devtools(
    persist(
      (set, get) => ({
        ...initialState,

        setVisualMode: (vm) =>
          set({ visualMode: vm }, false, "settings/setVisualMode"),

        setDuration: (d) => set({ duration: d }, false, "settings/setDuration"),

        setLang: (l) => set({ lang: l }, false, "settings/setLang"),

        setCaretStyle: (s) =>
          set({ caretStyle: s }, false, "settings/setCaretStyle"),

        toggleSuddenDeath: () =>
          set(
            (s) => ({ suddenDeath: !s.suddenDeath }),
            false,
            "settings/toggleSuddenDeath"
          ),

        toggleMute: () =>
          set((s) => ({ muted: !s.muted }), false, "settings/toggleMute"),

        setKeyboardView: (v) =>
          set({ keyboardView: v }, false, "settings/setKeyboardView"),

        setKeyboardModel: (m) =>
          set({ keyboardModel: m }, false, "settings/setKeyboardModel"),

        setColorway: (c) => set({ colorway: c }, false, "settings/setColorway"),

        setSoundProfile: (p) =>
          set({ soundProfile: p }, false, "settings/setSoundProfile"),

        setVolume: (v) =>
          set(
            { volume: Math.max(0, Math.min(100, Math.round(v))) },
            false,
            "settings/setVolume"
          ),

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
      }),
      {
        name: "rush_settings",
        version: 1,
        migrate: (persisted, version) => {
          if (
            version < 1 &&
            typeof persisted === "object" &&
            persisted !== null &&
            (persisted as Record<string, unknown>).keyboardView === "compact"
          ) {
            return { ...persisted, keyboardView: "showcase" };
          }
          return persisted;
        },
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
            keyboardModel: pick(
              raw.keyboardModel,
              KEYBOARD_MODELS,
              current.keyboardModel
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
      }
    ),
    { name: "settings-store" }
  )
);

export default useSettingsStore;
