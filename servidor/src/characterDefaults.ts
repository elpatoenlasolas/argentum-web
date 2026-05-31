export const CLASES_CON_MANA = [1, 2, 4, 6, 7, 9];

export const CLASE_HP_MANA: Record<number, { 
  minHit: number; 
  maxHit: number; 
}> = {
  1:  { minHit: 1, maxHit: 2 },   // Mago
  2:  { minHit: 1, maxHit: 3 },   // Clérigo
  3:  { minHit: 3, maxHit: 6 },   // Guerrero
  4:  { minHit: 2, maxHit: 5 },   // Asesino
  6:  { minHit: 1, maxHit: 3 },   // Bardo
  7:  { minHit: 1, maxHit: 3 },   // Druida
  9:  { minHit: 2, maxHit: 5 },   // Paladín
  10: { minHit: 2, maxHit: 5 },   // Cazador
};

export function getClassHpMana(clase: number) {
  return CLASE_HP_MANA[clase] ?? CLASE_HP_MANA[3] ?? CLASE_HP_MANA[10];
}