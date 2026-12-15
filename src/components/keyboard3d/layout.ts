export type KeyClass = "alpha" | "mod" | "acc";

export interface KeyDef {
  kind: "key";
  code: string;
  label: string;
  units: number;
  cls: KeyClass;
  shift?: string;
}

export interface SpacerDef {
  kind: "spacer";
  units: number;
}

export interface KnobDef {
  kind: "knob";
}

export type RowItem = KeyDef | SpacerDef | KnobDef;

const k = (
  code: string,
  label: string,
  units = 1,
  cls: KeyClass = "alpha",
  shift?: string
): KeyDef => ({ kind: "key", code, label, units, cls, shift });

const sp = (units: number): SpacerDef => ({ kind: "spacer", units });

const knob: KnobDef = { kind: "knob" };

export const LAYOUT: RowItem[][] = [
  [
    k("Escape", "Esc", 1, "acc"),
    sp(0.35),
    k("F1", "F1", 1, "mod"),
    k("F2", "F2", 1, "mod"),
    k("F3", "F3", 1, "mod"),
    k("F4", "F4", 1, "mod"),
    sp(0.25),
    k("F5", "F5"),
    k("F6", "F6"),
    k("F7", "F7"),
    k("F8", "F8"),
    sp(0.25),
    k("F9", "F9", 1, "mod"),
    k("F10", "F10", 1, "mod"),
    k("F11", "F11", 1, "mod"),
    k("F12", "F12", 1, "mod"),
    sp(0.15),
    k("Delete", "Del", 1, "mod"),
    knob,
  ],
  [
    k("Backquote", "`", 1, "alpha", "~"),
    k("Digit1", "1", 1, "alpha", "!"),
    k("Digit2", "2", 1, "alpha", "@"),
    k("Digit3", "3", 1, "alpha", "#"),
    k("Digit4", "4", 1, "alpha", "$"),
    k("Digit5", "5", 1, "alpha", "%"),
    k("Digit6", "6", 1, "alpha", "^"),
    k("Digit7", "7", 1, "alpha", "&"),
    k("Digit8", "8", 1, "alpha", "*"),
    k("Digit9", "9", 1, "alpha", "("),
    k("Digit0", "0", 1, "alpha", ")"),
    k("Minus", "-", 1, "alpha", "_"),
    k("Equal", "=", 1, "alpha", "+"),
    k("Backspace", "⌫", 2, "mod"),
    k("PageUp", "PgUp", 1, "mod"),
  ],
  [
    k("Tab", "Tab", 1.5, "mod"),
    k("KeyQ", "Q"),
    k("KeyW", "W"),
    k("KeyE", "E"),
    k("KeyR", "R"),
    k("KeyT", "T"),
    k("KeyY", "Y"),
    k("KeyU", "U"),
    k("KeyI", "I"),
    k("KeyO", "O"),
    k("KeyP", "P"),
    k("BracketLeft", "[", 1, "alpha", "{"),
    k("BracketRight", "]", 1, "alpha", "}"),
    k("Backslash", "\\", 1.5, "alpha", "|"),
    k("PageDown", "PgDn", 1, "mod"),
  ],
  [
    k("CapsLock", "Caps", 1.75, "mod"),
    k("KeyA", "A"),
    k("KeyS", "S"),
    k("KeyD", "D"),
    k("KeyF", "F"),
    k("KeyG", "G"),
    k("KeyH", "H"),
    k("KeyJ", "J"),
    k("KeyK", "K"),
    k("KeyL", "L"),
    k("Semicolon", ";", 1, "alpha", ":"),
    k("Quote", "'", 1, "alpha", '"'),
    k("Enter", "Enter", 2.25, "acc"),
    k("Home", "Home", 1, "mod"),
  ],
  [
    k("ShiftLeft", "Shift", 2.25, "mod"),
    k("KeyZ", "Z"),
    k("KeyX", "X"),
    k("KeyC", "C"),
    k("KeyV", "V"),
    k("KeyB", "B"),
    k("KeyN", "N"),
    k("KeyM", "M"),
    k("Comma", ",", 1, "alpha", "<"),
    k("Period", ".", 1, "alpha", ">"),
    k("Slash", "/", 1, "alpha", "?"),
    k("ShiftRight", "Shift", 1.75, "mod"),
    k("ArrowUp", "↑", 1, "mod"),
    k("End", "End", 1, "mod"),
  ],
  [
    k("ControlLeft", "Ctrl", 1.25, "mod"),
    k("AltLeft", "Opt", 1.25, "mod"),
    k("MetaLeft", "Cmd", 1.25, "mod"),
    k("Space", "", 6.25),
    k("MetaRight", "Cmd", 1, "mod"),
    k("Fn", "Fn", 1, "mod"),
    k("ControlRight", "Ctrl", 1, "mod"),
    k("ArrowLeft", "←", 1, "mod"),
    k("ArrowDown", "↓", 1, "mod"),
    k("ArrowRight", "→", 1, "mod"),
  ],
];

export const SLIM_LAYOUT: RowItem[][] = [
  [
    k("Escape", "Esc", 1, "acc"),
    k("F1", "F1", 1, "mod"),
    k("F2", "F2", 1, "mod"),
    k("F3", "F3", 1, "mod"),
    k("F4", "F4", 1, "mod"),
    k("F5", "F5"),
    k("F6", "F6"),
    k("F7", "F7"),
    k("F8", "F8"),
    k("F9", "F9", 1, "mod"),
    k("F10", "F10", 1, "mod"),
    k("F11", "F11", 1, "mod"),
    k("F12", "F12", 1, "mod"),
    k("PrintScreen", "Prt", 1, "mod"),
    k("Delete", "Del", 1, "mod"),
    k("Insert", "Ins", 1, "mod"),
  ],
  ...LAYOUT.slice(1),
];
