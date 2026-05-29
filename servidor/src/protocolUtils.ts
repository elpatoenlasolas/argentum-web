/**
 * protocolUtils.ts — small helpers for validating packet values
 */

export function isValidSlot(id: unknown, max: number): boolean {
  const n = Number(id);
  return Number.isInteger(n) && n >= 1 && n <= max;
}

export function isValidCoord(x: unknown, y: unknown): boolean {
  const xi = Number(x), yi = Number(y);
  return Number.isInteger(xi) && Number.isInteger(yi) && xi >= 1 && xi <= 100 && yi >= 1 && yi <= 100;
}

export function isPositiveInt(n: unknown): boolean {
  const v = Number(n);
  return Number.isInteger(v) && v > 0;
}

export function isOneOf(value: unknown, allowed: unknown[]): boolean {
  return allowed.includes(value);
}
