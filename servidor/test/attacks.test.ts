import { describe, it, beforeEach, expect } from 'vitest';
import protocol from '../src/protocol';
import pkg from '../src/packageBuffer';
import { vars } from '../src/vars';
import gameModule from '../src/game';

describe('Attack handlers', () => {
  beforeEach(() => {
    // clear global state
    for (const k in vars.personajes) delete vars.personajes[k];
    for (const k in vars.npcs) delete vars.npcs[k];
    for (const k in vars.mapData) delete vars.mapData[k];
  });

  it('attackMele sets preparingRangeAt for projectile weapons', () => {
    const ws: any = { id: 'u1' };
    const mapId = 1;
    vars.mapData[mapId] = Array.from({ length: 101 }, () => Array.from({ length: 101 }, () => ({ id: 0 })));
    vars.personajes['u1'] = { id: 'u1', map: mapId, pos: { x: 10, y: 10 }, dead: 0, meditar: false, inv: {}, idItemWeapon: 1 } as any;
    // weapon item with proyectil flag
    const weaponItemId = 5000;
    const user1 = vars.personajes['u1'] as any;
    user1.inv[1] = { idItem: weaponItemId, cant: 1, equipped: 1 } as any;
    vars.datObj[weaponItemId] = { proyectil: 1 } as any;

    protocol.handleData(ws, pkg.serverPacketID.attackMele);
    const user = vars.personajes['u1'] as any;
    expect(typeof user.preparingRangeAt).toBe('number');
  });

  it('attackRange consumes arrow and damages NPC when prepared', () => {
    const ws: any = { id: 'u2' };
    const mapId = 2;
    vars.mapData[mapId] = Array.from({ length: 101 }, () => Array.from({ length: 101 }, () => ({ id: 0 })));
    // Setup user with weapon and arrow
    vars.personajes['u2'] = { id: 'u2', map: mapId, pos: { x: 10, y: 10 }, dead: 0, meditar: false, inv: {}, idItemWeapon: 1, idItemArrow: 2 } as any;
    const weaponItemId = 5001; const arrowItemId = 6000;
    const user2 = vars.personajes['u2'] as any;
    user2.inv[1] = { idItem: weaponItemId, cant: 1, equipped: 1 } as any;
    user2.inv[2] = { idItem: arrowItemId, cant: 1, equipped: 1 } as any;
    vars.datObj[weaponItemId] = { proyectil: 1 } as any;
    vars.datObj[arrowItemId] = { objType: vars.objType.flechas } as any;

    // Create NPC target at (12,10)
    const nid = 'npc1';
    vars.npcs[nid] = { id: nid, map: mapId, pos: { x: 12, y: 10 }, hp: 50, maxHp: 50, movement: 3 } as any;
    vars.mapData[mapId][10][12] = { id: nid } as any;

    // mark prepared
    vars.personajes['u2'].preparingRangeAt = +Date.now();

    // build packet payload for attackRange: x=12,y=10
    pkg.setData(Buffer.from([12, 10]));
    protocol.handleData(ws, pkg.serverPacketID.attackRange);

    // arrow should be consumed
    const user = vars.personajes['u2'] as any;
    expect(user.inv[2] === undefined || user.idItemArrow === 0).toBeTruthy();
    // npc should have taken damage (hp less than max)
    expect(vars.npcs[nid].hp).toBeLessThan(50);
  });

  it('can shoot while moving and has fixed range cooldown', () => {
    const ws: any = { id: 'u3' };
    const mapId = 3;
    vars.mapData[mapId] = Array.from({ length: 101 }, () => Array.from({ length: 101 }, () => ({ id: 0 })));
    vars.personajes['u3'] = { id: 'u3', map: mapId, pos: { x: 20, y: 20 }, dead: 0, meditar: false, inv: {}, idItemWeapon: 1, idItemArrow: 2, moving: true, attrAgilidad: 50 } as any;
    const weaponItemId = 5002; const arrowItemId = 6001;
    const user3 = vars.personajes['u3'] as any;
    user3.inv[1] = { idItem: weaponItemId, cant: 1, equipped: 1 } as any;
    user3.inv[2] = { idItem: arrowItemId, cant: 1, equipped: 1 } as any;
    vars.datObj[weaponItemId] = { proyectil: 1 } as any;

    const nid = 'npc2';
    vars.npcs[nid] = { id: nid, map: mapId, pos: { x: 22, y: 20 }, hp: 40, maxHp: 40, movement: 3 } as any;
    vars.mapData[mapId][20][22] = { id: nid } as any;

    vars.personajes['u3'].preparingRangeAt = +Date.now();
    pkg.setData(Buffer.from([22, 20]));
    protocol.handleData(ws, pkg.serverPacketID.attackRange);

    // should have the fixed cooldown value recorded
    const user = vars.personajes['u3'] as any;
    expect(user.rangeCooldownMs).toBe(600);
    // and NPC got hit
    expect(vars.npcs[nid].hp).toBeLessThan(40);
  });
});
