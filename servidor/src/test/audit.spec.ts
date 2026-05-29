import { describe, test, expect, beforeEach } from 'vitest';
import game from '../game';
import { vars } from '../vars';
import pkg from '../packageBuffer';

function ensureMapHasWater(mapId: number, y: number, x: number) {
  vars.mapa[mapId] = vars.mapa[mapId] || {};
  vars.mapa[mapId][y] = vars.mapa[mapId][y] || {};
  vars.mapa[mapId][y][x] = vars.mapa[mapId][y][x] || { blocked: false, graphics: [0, 1505, 0] };

  vars.mapData[mapId] = vars.mapData[mapId] || {};
  vars.mapData[mapId][y] = vars.mapData[mapId][y] || {};
  vars.mapData[mapId][y][x] = vars.mapData[mapId][y][x] || { id: 0 };
}

beforeEach(() => {
  vars.mapData = {};
  vars.mapa = {};
  vars.personajes = {};
  vars.clients = {};
  vars.npcs = {};
});

describe('Audit reproducer tests', () => {
  test('navegar should set idLast* when equip fields are numeric', () => {
    const idUser = 'u_test';
    vars.personajes[idUser] = {
      pos: { x: 2, y: 2 },
      map: 1,
      idHead: 10,
      idBody: 20,
      idHelmet: 30,
      idWeapon: 40,
      idShield: 50,
      dead: false,
      navegando: 0,
      inv: {},
      idItemWeapon: 0,
    } as any;

    ensureMapHasWater(1, 2, 1);

    vars.clients[idUser] = { readyState: -1 } as any;

      // Verify helper: legalPos should detect adjacent water
      const canSail = game.legalPos(1, 2, 1, true) || game.legalPos(2, 1, 1, true) || game.legalPos(3, 2, 1, true) || game.legalPos(2, 3, 1, true);
      expect(canSail).toBe(true);

      try {
        game.navegar(idUser);
      } catch (err) {
        // swallow — we want the test to assert expected state (and therefore fail)
      }

    expect(vars.personajes[idUser].idLastHead).toEqual(10);
    expect(vars.personajes[idUser].idLastBody).toEqual(20);
    expect(vars.personajes[idUser].idLastHelmet).toEqual(30);
    expect(vars.personajes[idUser].idLastWeapon).toEqual(40);
    expect(vars.personajes[idUser].idLastShield).toEqual(50);
  });

  test('packageBuffer.getPackageID should not throw on empty buffer', () => {
    pkg.setData(Buffer.alloc(0));
    expect(() => {
      pkg.getPackageID();
    }).not.toThrow();
  });
});
