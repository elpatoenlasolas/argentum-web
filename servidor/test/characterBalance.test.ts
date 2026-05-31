import { describe, it, expect } from 'vitest';
import computeStartingStats from '../src/characterBalance';

describe('computeStartingStats', () => {
  it('calculates maxMana as inteligencia * class modifier (mago)', () => {
    const res = computeStartingStats({ idClase: 1, idRaza: 1, idGenero: 1 });
    const expected = Math.round(res.finalAttrs.attrInteligencia * (res.cStats.manaInicial || 0));
    expect(res.maxMana).toBe(expected);
  });

  it('calculates maxMana as inteligencia * 2.5 for asesino', () => {
    const res = computeStartingStats({ idClase: 4, idRaza: 3, idGenero: 1 });
    const expected = Math.round(res.finalAttrs.attrInteligencia * 2.5);
    expect(res.maxMana).toBe(expected);
  });

  it('returns maxMana 0 for classes without mana (guerrero)', () => {
    const res = computeStartingStats({ idClase: 3, idRaza: 2, idGenero: 1 });
    expect(res.maxMana).toBe(0);
  });
});
