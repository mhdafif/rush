import type { KeyboardModelId } from "../../store/settings/ISettingsStore";
import { LAYOUT, type RowItem, SLIM_LAYOUT } from "./layout";

export interface KeyboardModel {
  name: string;
  layout: RowItem[][];
  margin: number;
  baseHeight: number;
  baseRadius: number;
  ringDepth: number;
  boardTilt: number;
  groundY: number;
  capLift: number;
  capRadius: number;
  capTaperX: number;
  capTaperZ: number;
  rowHeight: number[];
  rowTilt: number[];
  travel: number;
  sideLights: boolean;
}

export const MODEL_ORDER: KeyboardModelId[] = ["classic", "slim"];

export const MODELS: Record<KeyboardModelId, KeyboardModel> = {
  classic: {
    name: "classic",
    layout: LAYOUT,
    margin: 0.6,
    baseHeight: 0.95,
    baseRadius: 0.28,
    ringDepth: 0.36,
    boardTilt: 0.07,
    groundY: -0.96,
    capLift: 0.14,
    capRadius: 0.075,
    capTaperX: 0.11,
    capTaperZ: 0.12,
    rowHeight: [0.52, 0.52, 0.48, 0.45, 0.48, 0.5],
    rowTilt: [0.16, 0.12, 0.05, 0, -0.06, -0.1],
    travel: 0.16,
    sideLights: false,
  },
  slim: {
    name: "low-profile",
    layout: SLIM_LAYOUT,
    margin: 0.42,
    baseHeight: 0.4,
    baseRadius: 0.18,
    ringDepth: 0.1,
    boardTilt: 0.05,
    groundY: -0.5,
    capLift: 0.12,
    capRadius: 0.06,
    capTaperX: 0.05,
    capTaperZ: 0.05,
    rowHeight: [0.22, 0.23, 0.22, 0.21, 0.22, 0.23],
    rowTilt: [0.05, 0.03, 0.01, 0, -0.02, -0.03],
    travel: 0.09,
    sideLights: true,
  },
};
