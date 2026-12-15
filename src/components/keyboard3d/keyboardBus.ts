export type BusTone = "ok" | "bad";

interface PressTarget {
  press: (code: string, tone: BusTone) => void;
  release: (code: string) => void;
  releaseAll: () => void;
}

let active: PressTarget | null = null;

export function registerScene(scene: PressTarget) {
  active = scene;
}

export function unregisterScene(scene: PressTarget) {
  if (active === scene) active = null;
}

export function pressKey(code: string, tone: BusTone) {
  active?.press(code, tone);
}

export function releaseKey(code: string) {
  active?.release(code);
}

export function releaseAllKeys() {
  active?.releaseAll();
}
