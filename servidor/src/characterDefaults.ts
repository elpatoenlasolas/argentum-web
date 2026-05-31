export const CLASES_CON_MANA = [1, 2, 4, 6, 7, 9];

export const CLASE_HP_MANA: Record<number, { minHit: number; maxHit: number; hpBonus: number; manaBase: number }> = {
  1:  { minHit: 1, maxHit: 2, hpBonus:  0, manaBase: 70 }, // Mago
  2:  { minHit: 1, maxHit: 2, hpBonus: 14, manaBase: 50 }, // Clérigo
  3:  { minHit: 2, maxHit: 5, hpBonus: 30, manaBase:  0 }, // Guerrero
  4:  { minHit: 2, maxHit: 4, hpBonus:  6, manaBase: 50 }, // Asesino
  6:  { minHit: 1, maxHit: 3, hpBonus: 10, manaBase: 50 }, // Bardo
  7:  { minHit: 1, maxHit: 2, hpBonus: 12, manaBase: 50 }, // Druida
  9:  { minHit: 2, maxHit: 4, hpBonus: 22, manaBase:  0 }, // Paladín
  10: { minHit: 2, maxHit: 4, hpBonus: 12, manaBase:  0 }, // Cazador
};

export function getManaBaseForClass(clase: number): number {
  return CLASE_HP_MANA[clase]?.manaBase ?? 0;
}

export const DEFAULT_ATTRS: Record<string, number> = {
  fuerza: 18,
  agilidad: 18,
  inteligencia: 18,
  constitucion: 18,
  carisma: 18,
};

export function getClassHpMana(clase: number) {
  return CLASE_HP_MANA[clase] ?? CLASE_HP_MANA[3];
}
