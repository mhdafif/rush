import { useEffect } from "react";

import { soundEngine } from "../audio/soundEngine";
import useSettingsStore from "../store/settings/settingsStore";

export function useSound() {
  const soundProfile = useSettingsStore((s) => s.soundProfile);
  const volume = useSettingsStore((s) => s.volume);
  const muted = useSettingsStore((s) => s.muted);

  useEffect(() => {
    soundEngine.setProfile(soundProfile);
  }, [soundProfile]);

  useEffect(() => {
    soundEngine.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    soundEngine.setMuted(muted);
  }, [muted]);

  return {
    correctChar: soundEngine.correctChar,
    error: soundEngine.error,
    complete: soundEngine.complete,
  };
}
