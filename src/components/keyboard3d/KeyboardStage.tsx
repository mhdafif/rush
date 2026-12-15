import {
  Component,
  type ReactNode,
  Suspense,
  lazy,
  useCallback,
  useState,
} from "react";

import useSettingsStore from "../../store/settings/settingsStore";
import { cn } from "../../utils/utils";
import { KeyboardHeatmap } from "../KeyboardHeatmap";
import { KeyboardLoader } from "./KeyboardLoader";
import type { StageMode } from "./KeyboardScene";
import { hasWebGL, prefersReducedMotion } from "./capabilities";

const Keyboard3D = lazy(() => import("./Keyboard3D"));

let sessionFailed = false;

interface BoundaryProps {
  onError: () => void;
  children: ReactNode;
}

class Boundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface KeyboardStageProps {
  intro: boolean;
  activeKeys: string[];
  wrongKeys: string[];
}

export function KeyboardStage({
  intro,
  activeKeys,
  wrongKeys,
}: KeyboardStageProps) {
  const [can3D] = useState(() => hasWebGL() && !prefersReducedMotion());
  const [failed, setFailed] = useState(() => sessionFailed);
  const [ready, setReady] = useState(false);
  const model = useSettingsStore((s) => s.keyboardModel);
  const handleFail = useCallback(() => {
    sessionFailed = true;
    setFailed(true);
  }, []);
  const handleReady = useCallback(() => setReady(true), []);

  const mode: StageMode = intro ? "showcase-idle" : "showcase-running";

  const fallback = (
    <KeyboardHeatmap
      activeKeys={activeKeys}
      wrongKeys={wrongKeys}
      label="live typing keyboard"
      variant="live"
      classProps={{ className: "opacity-80" }}
    />
  );

  if (!can3D || failed) return fallback;

  return (
    <div
      data-keyboard3d
      aria-label="live typing keyboard"
      className={cn(
        "relative w-full",
        intro ? "h-full cursor-grab active:cursor-grabbing" : "h-64"
      )}
    >
      {!ready && <KeyboardLoader />}
      <div
        className={cn(
          "h-full w-full transition-opacity duration-300",
          ready ? "opacity-100" : "opacity-0"
        )}
      >
        <Boundary onError={handleFail}>
          <Suspense fallback={null}>
            <Keyboard3D
              key={model}
              mode={mode}
              onContextLost={handleFail}
              onReady={handleReady}
            />
          </Suspense>
        </Boundary>
      </div>
    </div>
  );
}
