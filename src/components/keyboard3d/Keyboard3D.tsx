import { useEffect, useRef } from "react";

import { soundEngine } from "../../audio/soundEngine";
import useSettingsStore from "../../store/settings/settingsStore";
import { KeyboardScene, type StageMode } from "./KeyboardScene";
import { registerScene, unregisterScene } from "./keyboardBus";

interface Keyboard3DProps {
  mode: StageMode;
  onContextLost: () => void;
  onReady: () => void;
}

export default function Keyboard3D({
  mode,
  onContextLost,
  onReady,
}: Keyboard3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<KeyboardScene | null>(null);
  const initialMode = useRef(mode);
  const contextLostRef = useRef(onContextLost);
  const readyRef = useRef(onReady);
  const colorway = useSettingsStore((s) => s.colorway);
  const volume = useSettingsStore((s) => s.volume);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const settings = useSettingsStore.getState();
    const scene = new KeyboardScene(el, {
      colorway: settings.colorway,
      model: settings.keyboardModel,
      volume: settings.volume,
      mode: initialMode.current,
    });
    scene.onKnobWheel = (delta) => {
      const s = useSettingsStore.getState();
      s.setVolume(s.volume + delta);
      soundEngine.setVolume(useSettingsStore.getState().volume);
      soundEngine.preview();
    };
    scene.onContextLost = () => contextLostRef.current();
    const handleBlur = () => scene.releaseAll();
    window.addEventListener("blur", handleBlur);
    sceneRef.current = scene;
    registerScene(scene);
    let cancelled = false;
    let frame = 0;
    void document.fonts.ready.then(() => {
      if (cancelled) return;
      frame = requestAnimationFrame(() => {
        if (!cancelled) readyRef.current();
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.removeEventListener("blur", handleBlur);
      unregisterScene(scene);
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setMode(mode);
  }, [mode]);

  useEffect(() => {
    sceneRef.current?.setColorway(colorway);
  }, [colorway]);

  useEffect(() => {
    sceneRef.current?.setVolume(volume);
  }, [volume]);

  return <div ref={containerRef} className="h-full w-full" />;
}
