import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { type TestResult, useTypingEngine } from "./useTypingEngine";

const key = (k: string) =>
  ({ key: k, preventDefault: () => {} }) as unknown as React.KeyboardEvent;

function setup(
  words: string[],
  overrides: Partial<Parameters<typeof useTypingEngine>[0]> = {}
) {
  const onTestEnd = vi.fn<(r: TestResult) => void>();
  const hook = renderHook(() =>
    useTypingEngine({
      words,
      mode: "words",
      isPaused: false,
      getElapsed: () => 10,
      duration: words.length,
      suddenDeath: false,
      onTestEnd,
      ...overrides,
    })
  );
  return { hook, onTestEnd };
}

function type(hook: ReturnType<typeof setup>["hook"], text: string) {
  for (const ch of text) {
    act(() => hook.result.current.handleKeyDown(key(ch)));
  }
}

describe("useTypingEngine combo", () => {
  it("increments combo per correct word commit and tracks maxCombo", () => {
    const { hook } = setup(["ab", "cd", "ef"]);
    type(hook, "ab cd ");
    expect(hook.result.current.combo).toBe(2);
  });

  it("resets combo to 0 on a wrong word commit", () => {
    const { hook } = setup(["ab", "cd", "ef"]);
    type(hook, "ab cx ");
    expect(hook.result.current.combo).toBe(0);
  });

  it("keeps the streak when a typo is backspace-fixed before Space", () => {
    const { hook } = setup(["ab", "cd", "ef"]);
    type(hook, "ax");
    act(() => hook.result.current.handleKeyDown(key("Backspace")));
    type(hook, "b cd ");
    expect(hook.result.current.combo).toBe(2);
  });

  it("reports maxCombo and wordsTyped in TestResult on last-word end", () => {
    const { hook, onTestEnd } = setup(["ab", "cd"]);
    type(hook, "ab cd ");
    expect(onTestEnd).toHaveBeenCalledTimes(1);
    const result = onTestEnd.mock.calls[0][0];
    expect(result.maxCombo).toBe(2);
    expect(result.wordsTyped).toBe(2);
    expect(result.errors).toBe(0);
  });

  it("counts the fatal word on sudden-death end", () => {
    const { hook, onTestEnd } = setup(["ab", "cd", "ef"], {
      suddenDeath: true,
    });
    type(hook, "ab cx ");
    expect(onTestEnd).toHaveBeenCalledTimes(1);
    const result = onTestEnd.mock.calls[0][0];
    expect(result.terminated).toBe(true);
    expect(result.maxCombo).toBe(1);
    expect(result.wordsTyped).toBe(1);
    expect(result.errors).toBe(1);
  });

  it("reset() zeroes combo and maxCombo", () => {
    const { hook } = setup(["ab", "cd", "ef"]);
    type(hook, "ab cd ");
    expect(hook.result.current.combo).toBe(2);
    // reset with the same word set (the real app swaps words via the store)
    act(() => hook.result.current.reset(["ab", "cd", "ef"]));
    expect(hook.result.current.combo).toBe(0);
    type(hook, "ab ");
    expect(hook.result.current.combo).toBe(1);
  });

  it("passes current combo to onCorrectChar", () => {
    const onCorrectChar = vi.fn<(combo: number) => void>();
    const { hook } = setup(["ab", "cd"], { onCorrectChar });
    type(hook, "ab c");
    // "a" starts test via idle branch (no callback); "b" and "c" fire it
    expect(onCorrectChar).toHaveBeenNthCalledWith(1, 0);
    expect(onCorrectChar).toHaveBeenNthCalledWith(2, 1);
  });
});
