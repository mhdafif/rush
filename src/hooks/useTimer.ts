import { useEffect, useRef, useState } from "react";

interface UseTimerOptions {
  mode: string;
  duration: number;
  isRunning: boolean;
  isPaused: boolean;
  onEnd: () => void;
  resetKey: number;
}

export function useTimer({
  mode,
  duration,
  isRunning,
  isPaused,
  onEnd,
  resetKey,
}: UseTimerOptions) {
  const [elapsed, setElapsed] = useState(0);
  const [remaining, setRemaining] = useState(duration);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  useEffect(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setElapsed(0);
    setRemaining(duration);
  }, [duration, mode, resetKey]);

  useEffect(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (!isRunning || isPaused) return;

    intervalRef.current = setInterval(() => {
      // Updaters must stay pure (StrictMode double-invokes them in dev);
      // onEnd fires from the effect below instead.
      if (mode === "time") setRemaining((prev) => Math.max(0, prev - 1));
      setElapsed((prev) => prev + 1);
    }, 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isRunning, isPaused, mode]);

  useEffect(() => {
    if (mode !== "time" || !isRunning || remaining > 0) return;
    if (intervalRef.current) clearInterval(intervalRef.current);
    onEndRef.current();
  }, [remaining, mode, isRunning]);

  return { elapsed, remaining };
}
