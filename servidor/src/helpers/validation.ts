/**
 * Validation helper functions
 */

// Validate gold amount before operations
export function validateGoldAmount(amount: unknown): number | null {
  const gold = Number(amount);
  if (!Number.isFinite(gold) || gold < 0 || gold > 2000000000) {
    return null;
  }
  return Math.floor(gold);
}

// Validate damage amount
export function validateDamage(damage: unknown): number {
  const dmg = Number(damage);
  if (!Number.isFinite(dmg) || dmg < 0) {
    return 0;
  }
  return Math.floor(dmg);
}

// Validate position coordinates
export function validatePosition(x: unknown, y: unknown): { valid: boolean; x: number; y: number } {
  const posX = Number(x);
  const posY = Number(y);

  if (!Number.isInteger(posX) || posX < 1 || posX > 100) {
    return { valid: false, x: 50, y: 50 };
  }
  if (!Number.isInteger(posY) || posY < 1 || posY > 100) {
    return { valid: false, x: 50, y: 50 };
  }

  return { valid: true, x: posX, y: posY };
}
