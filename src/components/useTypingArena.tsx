import { useEffect, useRef, useState } from "react";

import { soundEngine } from "../audio/soundEngine";
import type { Phase, WordState } from "../hooks/useTypingEngine";
import type { CaretStyle } from "../store/settings/ISettingsStore";
import useSettingsStore from "../store/settings/settingsStore";
import useTypingStore from "../store/typing/typingStore";
import { comboTier } from "../utils/comboTier";
import {
  type BusTone,
  pressKey,
  releaseAllKeys,
  releaseKey,
} from "./keyboard3d/keyboardBus";

/*=== Props ===*/

export interface TypingArenaProps {
  words: string[];
  wordStates: WordState[];
  currentInput: string;
  currentIndex: number;
  lockedInputs: Record<number, string>;
  combo: number;
  handleKeyDown: (e: React.KeyboardEvent) => void;
  phase: Phase;
}

export function useTypingArena({
  words,
  wordStates: _wordStates,
  currentInput,
  currentIndex,
  lockedInputs: _lockedInputs,
  combo,
  handleKeyDown,
  phase,
}: TypingArenaProps) {
  /*=== Store ===*/

  const isPaused = useTypingStore((s) => s.isPaused);
  const wpm = useTypingStore((s) => s.wpm);
  const accuracy = useTypingStore((s) => s.accuracy);
  const timeDisplay = useTypingStore((s) => s.timeDisplay);
  const quoteAuthor = useTypingStore((s) => s.quoteAuthor);
  const caretStyle = useSettingsStore((s) => s.caretStyle) as CaretStyle;
  const keyboardView = useSettingsStore((s) => s.keyboardView);
  const intro = useTypingStore((s) => s.intro);
  const showIntro = intro && keyboardView === "showcase" && phase === "idle";

  const onTabReset = useTypingStore((s) => s._onRetry);
  const onNew = useTypingStore((s) => s._onNew);

  /*=== UseState ===*/

  const inputRef = useRef<HTMLInputElement>(null);
  const [mounted, setMounted] = useState(false);

  /*=== UseEffect ===*/

  useEffect(() => {
    inputRef.current?.focus();
    const t = setTimeout(() => setMounted(true), 150);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (intro && keyboardView !== "showcase")
      useTypingStore.getState().setState("intro", false);
  }, [intro, keyboardView]);

  /*=== Handler ===*/

  const setIsPaused = (v: boolean) =>
    useTypingStore.getState().setState("isPaused", v);

  const handleResume = () => {
    setIsPaused(false);
    inputRef.current?.focus();
  };

  const dismissIntro = () => {
    useTypingStore.getState().setState("intro", false);
    inputRef.current?.focus();
  };

  const handleArenaClick = () => {
    if (isPaused) {
      handleResume();
    } else {
      inputRef.current?.focus();
    }
  };

  const handleKeyDownWrapper = (e: React.KeyboardEvent) => {
    if (showIntro) {
      if (!e.repeat) {
        soundEngine.key("press", e.code, 0);
        pressKey(e.code, "ok");
      }
      if (e.key === "Enter" || e.key === "Tab" || e.key === " ")
        e.preventDefault();
      if (e.key === "Enter" && !e.repeat) dismissIntro();
      return;
    }
    if (!e.repeat) {
      const expected = words[currentIndex] ?? "";
      const tone: BusTone =
        e.key.length === 1 &&
        e.key !== " " &&
        e.key !== expected[currentInput.length]
          ? "bad"
          : "ok";
      soundEngine.key("press", e.code, comboTier(combo));
      pressKey(e.code, tone);
    }
    if (e.key === "Tab") {
      e.preventDefault();
      if (isPaused) onTabReset?.();
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      onNew?.();
      return;
    }
    if (isPaused) {
      setIsPaused(false);
      return;
    }
    handleKeyDown(e);
  };

  const handleKeyUpWrapper = (e: React.KeyboardEvent) => {
    soundEngine.key("release", e.code, comboTier(combo));
    releaseKey(e.code);
    if (e.key === "Meta") releaseAllKeys();
  };

  const expectedWord = words[currentIndex] ?? "";
  const activeKeys = Array.from(
    new Set(
      currentInput
        .toLowerCase()
        .split("")
        .filter((char) => char !== " ")
    )
  );
  const wrongKeys = Array.from(
    new Set(
      currentInput
        .toLowerCase()
        .split("")
        .flatMap((char, index) =>
          char !== " " && char !== (expectedWord[index] ?? "") ? [char] : []
        )
    )
  );

  /*=== Return ===*/

  return {
    inputRef,
    mounted,
    isPaused,
    wpm,
    accuracy,
    timeDisplay,
    quoteAuthor,
    caretStyle,
    keyboardView,
    showIntro,
    dismissIntro,
    activeKeys,
    wrongKeys,
    onTabReset,
    onNew,
    handleResume,
    handleArenaClick,
    handleKeyDownWrapper,
    handleKeyUpWrapper,
    setIsPaused,
  };
}
