import { beforeEach, describe, expect, it } from "vitest";

import type { TestResult } from "../../hooks/useTypingEngine";
import useSettingsStore from "./settingsStore";

const result = (over: Partial<TestResult> = {}): TestResult => ({
  wpm: 50,
  rawWpm: 55,
  accuracy: 95,
  consistency: 80,
  errors: 1,
  duration: 30,
  wpmHistory: [],
  mode: "time",
  keyErrors: {},
  maxCombo: 8,
  wordsTyped: 25,
  ...over,
});

beforeEach(() => {
  useSettingsStore.setState({
    visualMode: "time",
    duration: 30,
    suddenDeath: false,
    history: [],
    best: null,
    lifetime: { tests: 0, words: 0, timeSec: 0, bestCombo: 0 },
    unlocked: {},
  });
});

describe("saveResult lifetime + achievements", () => {
  it("accumulates lifetime stats across tests", () => {
    const { saveResult } = useSettingsStore.getState();
    saveResult(result(), "en");
    saveResult(result({ wordsTyped: 30, duration: 60, maxCombo: 12 }), "en");
    expect(useSettingsStore.getState().lifetime).toEqual({
      tests: 2,
      words: 55,
      timeSec: 90,
      bestCombo: 12,
    });
  });

  it("returns newly unlocked ids and stores timestamps", () => {
    const { saveResult } = useSettingsStore.getState();
    const ids = saveResult(result({ wpm: 65, maxCombo: 10 }), "en");
    expect(ids).toEqual(expect.arrayContaining(["wpm-60", "combo-10"]));
    expect(useSettingsStore.getState().unlocked["wpm-60"]).toBeTypeOf("number");
  });

  it("does not re-return already unlocked ids", () => {
    const { saveResult } = useSettingsStore.getState();
    saveResult(result({ wpm: 65 }), "en");
    const second = useSettingsStore
      .getState()
      .saveResult(result({ wpm: 65 }), "en");
    expect(second).not.toContain("wpm-60");
  });

  it("blocks guarded badges on short tests but not combo badges", () => {
    useSettingsStore.setState({ duration: 10 });
    const ids = useSettingsStore
      .getState()
      .saveResult(result({ wpm: 100, maxCombo: 10 }), "en");
    expect(ids).not.toContain("wpm-100");
    expect(ids).toContain("combo-10");
  });

  it("keeps existing history/best behavior", () => {
    useSettingsStore.getState().saveResult(result({ wpm: 70 }), "en");
    const s = useSettingsStore.getState();
    expect(s.history).toHaveLength(1);
    expect(s.best?.wpm).toBe(70);
  });
});
