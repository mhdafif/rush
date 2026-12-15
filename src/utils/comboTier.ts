export type ComboTier = 0 | 1 | 2 | 3;

export const COMBO_DISPLAY_THRESHOLD = 5;

export function comboTier(combo: number): ComboTier {
  if (combo >= 30) return 3;
  if (combo >= 15) return 2;
  if (combo >= 5) return 1;
  return 0;
}
