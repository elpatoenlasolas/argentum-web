export const CLASES_CON_MANA = [1, 2, 4, 6, 7, 9];

export const CLASE_HP_MANA: Record<number, { 
  minHit: number; 
  maxHit: number; 
  hpBonus: number; 
  manaBase: number;
}> = {
  1:  { minHit: 1, maxHit: 2, hpBonus:  5, manaBase: 85 },   // Mago
  2:  { minHit: 1, maxHit: 3, hpBonus: 22, manaBase: 58 },   // Clérigo
  3:  { minHit: 3, maxHit: 6, hpBonus: 38, manaBase:  0 },   // Guerrero
  4:  { minHit: 2, maxHit: 5, hpBonus: 18, manaBase: 55 },   // Asesino      ← Mejorado
  6:  { minHit: 1, maxHit: 3, hpBonus: 18, manaBase: 55 },   // Bardo
  7:  { minHit: 1, maxHit: 3, hpBonus: 20, manaBase: 60 },   // Druida
  9:  { minHit: 2, maxHit: 5, hpBonus: 30, manaBase:  0 },   // Paladín
  10: { minHit: 2, maxHit: 5, hpBonus: 25, manaBase:  0 },   // Cazador
};

export function getManaBaseForClass(clase: number): number {
  return CLASE_HP_MANA[clase]?.manaBase ?? 0;
}

export function getClassHpMana(clase: number) {
  return CLASE_HP_MANA[clase] ?? CLASE_HP_MANA[3];
}