import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as controllers from '../src/controllers';
import computeStartingStats from '../src/characterBalance';
import { CharacterService } from '../src/db/CharacterService';

describe('createCharacter combinations', () => {
  const classes = [1,2,3,4,6,7,9,10];
  const races = [1,2,3,4,5];
  const genders = [1,2];

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(CharacterService.prototype, 'findByName').mockResolvedValue(null as any);
    vi.spyOn(CharacterService.prototype, 'create').mockImplementation(async (data: any) => ({ _id: 'created', ...data } as any));
  });

  it('creates characters for every class/race/gender combination', async () => {
    const createSpy = vi.spyOn(CharacterService.prototype, 'create');
    const total = classes.length * races.length * genders.length;

    for (const idClase of classes) {
      for (const idRaza of races) {
        for (const idGenero of genders) {
          const name = `test_${idClase}_${idRaza}_${idGenero}`;
          const req: any = { body: { name, idClase, idRaza, idGenero, idHead: 0, idBody: 0, idWeapon: 0, idShield: 0, idHelmet: 0 }, user: { accountId: 'acct1' } };
          let sent: any = null;
          const res: any = { json: (v: any) => { sent = v; } };
          const expected = computeStartingStats({ idClase, idRaza, idGenero });
          await controllers.createCharacter(req, res as any);
          expect(sent).not.toBeNull();
          expect(sent.name).toBe(name);
          // exact hp/mana values stored must match computeStartingStats exactly
          expect(sent.hp).toBe(expected.maxHp);
          expect(sent.maxHp).toBe(expected.maxHp);
          expect(sent.mana).toBe(expected.maxMana);
          expect(sent.maxMana).toBe(expected.maxMana);
        }
      }
    }

    expect(createSpy).toHaveBeenCalledTimes(total);
  }, 60_000);
});
