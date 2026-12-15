import type { ColorwayId } from "../../store/settings/ISettingsStore";

export interface Colorway {
  name: string;
  light: boolean;
  exposure: number;
  env: number;
  sun: number;
  case: number;
  caseMetal: number;
  caseRough: number;
  plate: number;
  alpha: number;
  mod: number;
  acc: number;
  legendAlpha: string;
  legendMod: string;
  legendAcc: string;
  swatch: [string, string, string];
}

export const COLORWAY_ORDER: ColorwayId[] = ["carbon", "retro", "arctic"];

export const COLORWAYS: Record<ColorwayId, Colorway> = {
  carbon: {
    name: "Carbon",
    light: false,
    exposure: 1.05,
    env: 0.8,
    sun: 2.4,
    case: 0x4a515c,
    caseMetal: 0.9,
    caseRough: 0.32,
    plate: 0x0a0c0f,
    alpha: 0x2a3038,
    mod: 0x4a525e,
    acc: 0xf5a623,
    legendAlpha: "#b8c2cf",
    legendMod: "#dde3ea",
    legendAcc: "#2a1a05",
    swatch: ["#2a3038", "#4a525e", "#f5a623"],
  },
  retro: {
    name: "Retro",
    light: true,
    exposure: 0.72,
    env: 0.45,
    sun: 1.6,
    case: 0xbdb5a2,
    caseMetal: 0.25,
    caseRough: 0.5,
    plate: 0x2d2a24,
    alpha: 0xece6d8,
    mod: 0xa6a292,
    acc: 0xe1622a,
    legendAlpha: "#4a4438",
    legendMod: "#2e2c25",
    legendAcc: "#fff5ec",
    swatch: ["#ece6d8", "#a6a292", "#e1622a"],
  },
  arctic: {
    name: "Arctic",
    light: true,
    exposure: 0.7,
    env: 0.45,
    sun: 1.6,
    case: 0xc4cad3,
    caseMetal: 0.75,
    caseRough: 0.28,
    plate: 0x1d2229,
    alpha: 0xf5f7fa,
    mod: 0xc5ccd6,
    acc: 0x2dd4bf,
    legendAlpha: "#5b6574",
    legendMod: "#2f3743",
    legendAcc: "#05322c",
    swatch: ["#f5f7fa", "#c5ccd6", "#2dd4bf"],
  },
};
