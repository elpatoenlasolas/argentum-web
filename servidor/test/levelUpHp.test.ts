import { describe, it, expect } from 'vitest';
import computeStartingStats from '../src/characterBalance';

const CLASSES = [1, 2, 3, 4, 6, 7, 9, 10];

describe('HP per-level bounds from class modVida', () => {
  CLASSES.forEach((idClase) => {
    it(`class ${idClase} modVida -> min/max bounds valid`, () => {
      const res = computeStartingStats({ idClase, idRaza: 1, idGenero: 1 });
      const modVida = res.cStats.modVida;
      const minInc = Math.max(1, Math.round(modVida - 2));
      const maxInc = Math.round(modVida + 2);

      expect(minInc).toBeGreaterThanOrEqual(1);
      expect(minInc).toBeLessThanOrEqual(maxInc);

      // Concrete expectations based on current table in characterBalance.ts
      if (idClase === 1) { expect(minInc).toBe(6);  expect(maxInc).toBe(10); }  // Mago (7.5)
      if (idClase === 2) { expect(minInc).toBe(7);  expect(maxInc).toBe(11); }  // Clérigo (8.5)
      if (idClase === 3) { expect(minInc).toBe(9);  expect(maxInc).toBe(13); }  // Guerrero (10.5)
      if (idClase === 4) { expect(minInc).toBe(7);  expect(maxInc).toBe(11); }  // Asesino (9.0)
      if (idClase === 6) { expect(minInc).toBe(7);  expect(maxInc).toBe(11); }  // Bardo (8.5)
      if (idClase === 7) { expect(minInc).toBe(7);  expect(maxInc).toBe(11); }  // Druida (8.5)
      if (idClase === 9) { expect(minInc).toBe(8);  expect(maxInc).toBe(12); }  // Paladín (10.0)
      if (idClase === 10){ expect(minInc).toBe(8);  expect(maxInc).toBe(12); }  // Cazador (10.0)
    });
  });
});
