import type { Phase, WordState } from "../hooks/useTypingEngine";
import { cn } from "../utils/utils";
import { KeyboardOptions } from "./KeyboardOptions";
import { PauseOverlay } from "./PauseOverlay";
import { LiveStats } from "./TestHUD";
import { WordDisplay } from "./WordDisplay";
import { RushMark } from "./icons";
import { KeyboardStage } from "./keyboard3d/KeyboardStage";
import { releaseAllKeys } from "./keyboard3d/keyboardBus";
import { useTypingArena } from "./useTypingArena";

function IconShuffle() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="16 3 21 3 21 8" />
      <line x1="4" y1="20" x2="21" y2="3" />
      <polyline points="21 16 21 21 16 21" />
      <line x1="15" y1="15" x2="21" y2="21" />
    </svg>
  );
}

function IconRestart() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="1 4 1 10 7 10" />
      <path d="M3.51 15a9 9 0 1 0 .49-4.95" />
    </svg>
  );
}

interface IconBtnProps {
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}

function IconBtn({ onClick, icon, label }: IconBtnProps) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={label}
      className="text-text-muted hover:bg-panel-raised hover:text-text-primary flex h-8 w-8 cursor-pointer items-center justify-center rounded transition-colors"
    >
      {icon}
    </button>
  );
}

interface ShortcutHintsProps {
  phase: Phase;
  isPaused: boolean;
  onReshuffle: () => void;
  onRestart: () => void;
  visible: boolean;
}

function ShortcutHints({
  phase,
  isPaused,
  onReshuffle,
  onRestart,
  visible,
}: ShortcutHintsProps) {
  const base =
    "transition-opacity duration-300 absolute z-20 -translate-x-1/2 left-1/2";
  const opacity = visible ? "opacity-100" : "opacity-0";

  if (phase === "idle") {
    return (
      <div className={`mt-5 flex justify-center ${base} ${opacity}`}>
        <IconBtn
          onClick={onReshuffle}
          icon={<IconShuffle />}
          label="reshuffle words (esc)"
        />
      </div>
    );
  }

  if (isPaused) {
    return (
      <div
        className={`mt-5 flex items-center justify-center gap-2 ${base} ${opacity}`}
      >
        <IconBtn
          onClick={onRestart}
          icon={<IconRestart />}
          label="restart test (tab)"
        />
        <IconBtn
          onClick={onReshuffle}
          icon={<IconShuffle />}
          label="reshuffle words (esc)"
        />
      </div>
    );
  }

  if (phase === "running") {
    return null;
  }

  return null;
}

interface TypingArenaProps {
  words: string[];
  wordStates: WordState[];
  currentInput: string;
  currentIndex: number;
  lockedInputs: Record<number, string>;
  combo: number;
  handleKeyDown: (e: React.KeyboardEvent) => void;
  phase: Phase;
}

export function TypingArena(props: TypingArenaProps) {
  /*=== Store ===*/

  const {
    inputRef,
    mounted,
    isPaused,
    wpm,
    accuracy,
    timeDisplay,
    quoteAuthor,
    caretStyle,
    activeKeys,
    wrongKeys,
    onTabReset,
    onNew,
    handleResume,
    handleArenaClick,
    handleKeyDownWrapper,
    handleKeyUpWrapper,
    keyboardView,
    showIntro,
    dismissIntro,
  } = useTypingArena(props);

  const {
    words,
    wordStates,
    currentInput,
    currentIndex,
    lockedInputs,
    combo,
    phase,
  } = props;

  const keyboardVisible =
    keyboardView !== "off" && (phase === "running" || phase === "idle");

  /*=== Return ===*/

  return (
    <div className="mx-auto w-full max-w-3xl px-4">
      <div className="relative cursor-text pt-9" onClick={handleArenaClick}>
        <LiveStats
          wpm={wpm}
          accuracy={accuracy}
          timeDisplay={timeDisplay}
          mode={caretStyle}
          isPaused={isPaused}
          visible={phase === "running"}
          combo={combo}
        />
        <input
          ref={inputRef}
          className="pointer-events-none absolute h-0 w-0 opacity-0"
          onKeyDown={handleKeyDownWrapper}
          onKeyUp={handleKeyUpWrapper}
          onChange={() => {}}
          onBlur={() => {
            releaseAllKeys();
            if (!isPaused && !document.querySelector("[data-modal]"))
              inputRef.current?.focus();
          }}
          value={currentInput}
          aria-label="typing input"
        />
        <div
          className={cn(
            "transition-[filter] duration-300",
            showIntro && "invisible"
          )}
          aria-hidden={showIntro || undefined}
          style={{ filter: isPaused ? "blur(5px)" : "none" }}
        >
          <WordDisplay
            words={words}
            wordStates={wordStates}
            currentInput={currentInput}
            currentIndex={currentIndex}
            lockedInputs={lockedInputs}
            caretStyle={caretStyle}
          />
          {quoteAuthor && (
            <div className="text-text-muted mt-3 text-right font-mono text-xs italic">
              {quoteAuthor}
            </div>
          )}
        </div>
        {isPaused && <PauseOverlay onResume={handleResume} />}
        <ShortcutHints
          phase={phase}
          isPaused={isPaused}
          onRestart={() => {
            onTabReset?.();
            inputRef.current?.focus();
          }}
          onReshuffle={() => {
            onNew?.();
            inputRef.current?.focus();
          }}
          visible={mounted && !showIntro}
        />
        <div
          className={cn(
            "pointer-events-none flex flex-col items-center",
            showIntro
              ? "fixed inset-x-0 top-10 bottom-14 gap-4 px-4 sm:top-14"
              : cn(
                  "relative w-full",
                  keyboardView !== "off" ? "mt-16" : "mt-10"
                )
          )}
        >
          {showIntro && (
            <h1 className="text-signal flex items-center gap-[0.15em] font-mono text-5xl font-bold tracking-tight sm:text-7xl">
              <RushMark size="1em" />
              RUSH
            </h1>
          )}
          <KeyboardOptions
            visible={phase === "idle" && !isPaused}
            intro={showIntro}
          />
          <div
            className={cn(
              "flex w-full justify-center opacity-0 transition-opacity duration-300",
              showIntro && "pointer-events-auto min-h-0 flex-1",
              keyboardVisible && "opacity-100",
              isPaused && "opacity-10"
            )}
            data-testid="live-keyboard-wrap"
          >
            {keyboardView !== "off" && (
              <KeyboardStage
                intro={showIntro}
                activeKeys={activeKeys}
                wrongKeys={wrongKeys}
              />
            )}
          </div>
          {showIntro && (
            <div className="flex flex-col items-center gap-2 font-mono text-xs">
              <button
                type="button"
                onClick={dismissIntro}
                className="text-text-muted hover:text-text-primary pointer-events-auto animate-pulse cursor-pointer"
              >
                press{" "}
                <kbd className="border-line text-text-primary rounded border px-1.5 py-0.5">
                  enter
                </kbd>{" "}
                to start
              </button>
              <span className="text-line hidden sm:block">
                drag to rotate · scroll to zoom · double-click to reset
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
