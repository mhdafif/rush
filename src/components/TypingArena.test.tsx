import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { WordState } from "../hooks/useTypingEngine";
import useTypingStore from "../store/typing/typingStore";
import { TypingArena } from "./TypingArena";

const baseProps = {
  words: ["hello", "world"],
  wordStates: ["active", "pending"] as WordState[],
  currentInput: "he",
  currentIndex: 0,
  lockedInputs: {},
  combo: 0,
  handleKeyDown: () => {},
};

describe("TypingArena live keyboard", () => {
  it("shows typed keys on the live keyboard while running", () => {
    useTypingStore.getState().setState("isPaused", false);
    const { container } = render(
      <TypingArena {...baseProps} phase="running" />
    );

    expect(screen.getByLabelText("live typing keyboard")).toBeInTheDocument();
    expect(
      container.querySelector('[data-key="h"][data-active="true"]')
    ).toBeInTheDocument();
    expect(
      container.querySelector('[data-key="e"][data-active="true"]')
    ).toBeInTheDocument();
    expect(
      container.querySelector('[data-key="a"][data-active="true"]')
    ).not.toBeInTheDocument();
  });

  it("dims the live typing keyboard with the same pause transition timing", () => {
    useTypingStore.getState().setState("isPaused", true);
    render(<TypingArena {...baseProps} phase="running" />);

    const keyboard = screen.getByTestId("live-keyboard-wrap");
    expect(keyboard.className).toContain("transition-opacity");
    expect(keyboard.className).toContain("duration-300");
    expect(keyboard.className).toContain("opacity-10");
  });

  it("marks wrong live typed keys as red", () => {
    useTypingStore.getState().setState("isPaused", false);
    const { container } = render(
      <TypingArena {...baseProps} currentInput="ha" phase="running" />
    );

    expect(
      container.querySelector('[data-key="h"][data-tone="active"]')
    ).toBeInTheDocument();
    expect(
      container.querySelector('[data-key="a"][data-tone="wrong"]')
    ).toBeInTheDocument();
  });
});

describe("TypingArena combo meter", () => {
  it("hides combo below the display threshold", () => {
    useTypingStore.getState().setState("isPaused", false);
    render(<TypingArena {...baseProps} combo={4} phase="running" />);
    expect(screen.queryByText("combo")).not.toBeInTheDocument();
  });

  it("shows combo count once threshold reached", () => {
    useTypingStore.getState().setState("isPaused", false);
    render(<TypingArena {...baseProps} combo={5} phase="running" />);
    expect(screen.getByText("combo")).toBeInTheDocument();
    expect(screen.getByText("×5")).toBeInTheDocument();
  });

  it("applies signal styling at tier 2 and glow at tier 3", () => {
    useTypingStore.getState().setState("isPaused", false);
    const { rerender } = render(
      <TypingArena {...baseProps} combo={15} phase="running" />
    );
    expect(screen.getByText("×15").className).toContain("text-signal");
    rerender(<TypingArena {...baseProps} combo={30} phase="running" />);
    expect(screen.getByText("×30").className).toContain("text-glow");
  });
});
