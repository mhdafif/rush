import { useEffect, useRef, useState } from "react";

import type { KeyboardView } from "../store/settings/ISettingsStore";
import useSettingsStore from "../store/settings/settingsStore";
import { cn } from "../utils/utils";
import { COLORWAYS, COLORWAY_ORDER } from "./keyboard3d/colorways";
import { MODELS, MODEL_ORDER } from "./keyboard3d/models";

const KEYBOARD_VIEWS: KeyboardView[] = ["showcase", "off"];

function IconGear() {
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
      aria-hidden="true"
    >
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

interface KeyboardOptionsProps {
  visible: boolean;
  intro?: boolean;
}

export function KeyboardOptions({ visible, intro }: KeyboardOptionsProps) {
  const keyboardView = useSettingsStore((s) => s.keyboardView);
  const colorway = useSettingsStore((s) => s.colorway);
  const keyboardModel = useSettingsStore((s) => s.keyboardModel);
  const setKeyboardModel = useSettingsStore((s) => s.setKeyboardModel);
  const setKeyboardView = useSettingsStore((s) => s.setKeyboardView);
  const setColorway = useSettingsStore((s) => s.setColorway);
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const expanded = open && visible;

  useEffect(() => {
    if (!expanded) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [expanded]);

  return (
    <div
      className={cn(
        "flex transition-opacity duration-300",
        intro ? "absolute top-0 right-4" : "w-full justify-end",
        visible ? "pointer-events-auto opacity-100" : "opacity-0"
      )}
      inert={!visible || undefined}
    >
      <div ref={rootRef} className="relative font-mono text-xs">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={expanded}
          aria-controls="keyboard-options"
          aria-label="keyboard settings"
          title="keyboard settings"
          className={cn(
            "hover:bg-panel-raised flex h-8 w-8 cursor-pointer items-center justify-center rounded transition-colors",
            expanded ? "text-signal" : "text-text-muted hover:text-text-primary"
          )}
        >
          <IconGear />
        </button>
        {expanded && (
          <div
            id="keyboard-options"
            role="dialog"
            aria-label="keyboard settings"
            className={cn(
              "border-line bg-panel absolute right-0 z-20 flex w-max max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-lg border p-3 shadow-lg",
              intro ? "top-full mt-2" : "bottom-full mb-2"
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-text-muted w-16 text-[10px] tracking-widest uppercase">
                Keyboard
              </span>
              {KEYBOARD_VIEWS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setKeyboardView(v)}
                  className={cn(
                    "cursor-pointer rounded-lg border px-3 py-1 text-xs transition-colors",
                    keyboardView === v
                      ? "border-signal bg-signal-soft text-signal"
                      : "border-line text-text-muted hover:text-text-primary"
                  )}
                >
                  {v === "showcase" ? "on" : "off"}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-text-muted w-16 text-[10px] tracking-widest uppercase">
                Model
              </span>
              {MODEL_ORDER.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setKeyboardModel(id)}
                  className={cn(
                    "cursor-pointer rounded-lg border px-3 py-1 text-xs transition-colors",
                    keyboardModel === id
                      ? "border-signal bg-signal-soft text-signal"
                      : "border-line text-text-muted hover:text-text-primary"
                  )}
                >
                  {MODELS[id].name}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-text-muted w-16 text-[10px] tracking-widest uppercase">
                Colorway
              </span>
              {COLORWAY_ORDER.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setColorway(id)}
                  title={COLORWAYS[id].name}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1 text-xs transition-colors",
                    colorway === id
                      ? "border-signal bg-signal-soft text-signal"
                      : "border-line text-text-muted hover:text-text-primary"
                  )}
                >
                  <span className="flex gap-0.5">
                    {COLORWAYS[id].swatch.map((c) => (
                      <span
                        key={c}
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{ background: c }}
                      />
                    ))}
                  </span>
                  {COLORWAYS[id].name.toLowerCase()}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
