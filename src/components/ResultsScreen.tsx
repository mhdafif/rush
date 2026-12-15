import type { TestResult } from "../hooks/useTypingEngine";
import type { BestScore, HistoryEntry } from "../store/settings/ISettingsStore";
import { ACHIEVEMENTS } from "../utils/achievements";
import { KeyboardHeatmap } from "./KeyboardHeatmap";
import { WpmLineChart } from "./WpmLineChart";
import { useResultsScreen } from "./useResultsScreen";

interface StatCardProps {
  label: string;
  value: string | number;
  valueClass?: string;
}

function StatCard({
  label,
  value,
  valueClass = "text-text-primary",
}: StatCardProps) {
  return (
    <div className="border-line bg-panel-raised rounded-xl border p-5">
      <div className="text-text-muted mb-1 font-mono text-xs tracking-widest uppercase">
        {label}
      </div>
      <div className={`font-mono text-2xl font-bold ${valueClass}`}>
        {value}
      </div>
    </div>
  );
}

function formatDate(ts: number) {
  return new Date(ts).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface ResultsScreenProps {
  result?: TestResult;
  history?: HistoryEntry[];
  best?: BestScore | null;
  onRetry?: () => void;
  onNew?: () => void;
}

export function ResultsScreen(_props: ResultsScreenProps = {}) {
  /*=== Store ===*/

  const { testResult, history, best, lastUnlocked, onRetry, onNew } =
    useResultsScreen();
  const result = _props.result ?? testResult;
  // Injected result props (tests) don't own the store's lastUnlocked
  const unlockedDefs = (_props.result ? [] : lastUnlocked)
    .map((id) => ACHIEVEMENTS.find((a) => a.id === id))
    .filter((a) => a !== undefined);
  const _history = _props.history ?? history;
  const _best = _props.best !== undefined ? _props.best : best;
  const _onRetry = _props.onRetry ?? onRetry ?? (() => {});
  const _onNew = _props.onNew ?? onNew ?? (() => {});

  if (!result) return null;

  const {
    wpm,
    rawWpm,
    accuracy,
    consistency,
    errors,
    duration,
    wpmHistory,
    mode,
    terminated,
    keyErrors,
  } = result;
  const isNewBest =
    _best?.wpm === wpm && (_best?.timestamp ?? 0) >= Date.now() - 3000;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      {/* Terminated banner */}
      {terminated && (
        <div className="border-danger/40 bg-danger/10 text-danger mb-6 rounded-lg border px-4 py-3 font-mono text-sm tracking-widest uppercase">
          ☠ terminated — sudden death
        </div>
      )}

      {/* Achievement unlocks */}
      {unlockedDefs.length > 0 && (
        <div className="border-signal/40 bg-signal/10 mb-6 space-y-1.5 rounded-lg border px-4 py-3">
          {unlockedDefs.map((a) => (
            <div key={a.id} className="flex items-baseline gap-3 font-mono">
              <span className="text-signal text-xs tracking-widest uppercase">
                unlocked
              </span>
              <span className="text-glow text-signal text-sm font-bold">
                {a.name}
              </span>
              <span className="text-text-muted text-xs">{a.description}</span>
            </div>
          ))}
        </div>
      )}

      {/* Primary WPM */}
      <div className="mb-8 flex items-end gap-4">
        <div>
          <div className="text-signal mb-1 font-mono text-xs tracking-widest uppercase">
            wpm
          </div>
          <div className="text-glow text-signal font-mono text-7xl leading-none font-bold">
            {wpm}
          </div>
        </div>
        {isNewBest && (
          <div className="text-success mb-2 animate-pulse font-mono text-xs tracking-widest uppercase">
            new best!
          </div>
        )}
      </div>

      {/* Secondary stats */}
      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <StatCard label="accuracy" value={`${accuracy}%`} />
        <StatCard
          label="consistency"
          value={`${consistency}%`}
          valueClass="text-info"
        />
        <StatCard label="errors" value={errors} valueClass="text-danger" />
        <StatCard label="raw wpm" value={rawWpm} />
        <StatCard
          label={mode === "time" ? "duration" : "time"}
          value={`${duration}s`}
        />
      </div>

      {/* WPM Chart */}
      {wpmHistory.length > 1 && (
        <div className="border-line bg-panel mb-8 rounded-xl border p-4">
          <div className="text-text-muted mb-3 font-mono text-xs tracking-widest uppercase">
            wpm over time
          </div>
          <WpmLineChart data={wpmHistory} history={_history} />
        </div>
      )}

      {/* Keyboard Heatmap */}
      {Object.keys(keyErrors).length > 0 && (
        <div className="border-line bg-panel mb-8 flex flex-col items-center rounded-xl border p-4">
          <div className="text-text-muted mb-4 self-start font-mono text-xs tracking-widest uppercase">
            key errors
          </div>
          <KeyboardHeatmap keyErrors={keyErrors} />
        </div>
      )}

      {/* Best + History */}
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Best score */}
        {_best && (
          <div className="border-line bg-panel rounded-xl border p-4">
            <div className="text-signal mb-3 font-mono text-xs tracking-widest uppercase">
              personal best
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-signal font-mono text-3xl font-bold">
                {_best.wpm}
              </span>
              <span className="text-text-muted font-mono text-xs">wpm</span>
              <span className="text-text-muted ml-auto font-mono text-xs">
                {_best.accuracy}% acc
              </span>
            </div>
            <div className="text-text-muted mt-1 font-mono text-xs">
              {_best.mode} · {_best.lang.toUpperCase()} ·{" "}
              {formatDate(_best.timestamp)}
            </div>
          </div>
        )}

        {/* History */}
        {_history.length > 0 && (
          <div className="border-line bg-panel rounded-xl border p-4">
            <div className="text-text-muted mb-3 font-mono text-xs tracking-widest uppercase">
              recent
            </div>
            <div className="flex flex-col gap-1.5">
              {_history.map((h) => (
                <div key={h.id} className="flex items-center font-mono text-xs">
                  <span className="text-text-primary w-10 tabular-nums">
                    {h.wpm}
                  </span>
                  <span className="text-text-muted mr-3">wpm</span>
                  <span className="text-text-muted w-10 tabular-nums">
                    {h.accuracy}%
                  </span>
                  <span className="text-text-muted ml-auto">
                    {formatDate(h.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <button
          onClick={_onRetry}
          className="bg-signal text-on-signal rounded-lg px-6 py-2.5 font-mono text-sm transition-all hover:brightness-95"
        >
          retry same
        </button>
        <button
          onClick={_onNew}
          className="border-line bg-panel-raised text-text-primary hover:bg-line rounded-lg border px-6 py-2.5 font-mono text-sm transition-colors"
        >
          new test
        </button>
      </div>
    </div>
  );
}
