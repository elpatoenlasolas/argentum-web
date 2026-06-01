import { describe, it, expect } from 'vitest';
import protocol from '../protocol';
import pkg from '../packageBuffer';
import { vars } from '../vars';

describe('diag', () => {
  it('attackMele sets preparingRangeAt in vitest', () => {
    const ws: any = { id: 'diag2', readyState: 1, OPEN: 1 };
    vars.clients[ws.id] = ws;
    (vars as any).mapData[88] = Array.from({ length: 101 }, () => Array.from({ length: 101 }, () => ({ id: 0 })));
    vars.personajes[ws.id] = {
      id: ws.id, map: 88, pos: { x: 10, y: 10 },
      dead: 0, meditar: false, inv: {}, idItemWeapon: 1, idItemArrow: 2,
    } as any;
    const u = vars.personajes[ws.id] as any;
    u.inv[1] = { idItem: 9001, cant: 1, equipped: 1 };
    u.inv[2] = { idItem: 9002, cant: 500, equipped: 1 };
    (vars as any).datObj[9001] = { proyectil: 1 };
    (vars as any).datObj[9002] = { objType: 32 };

    protocol.handleData(ws, pkg.serverPacketID.attackMele);
    const after = (vars.personajes[ws.id] as any);
    console.log('preparingRangeAt after call:', after.preparingRangeAt);
    console.log('user dead?', after.dead);
    console.log('datObj[9001]:', (vars as any).datObj[9001]);
    expect(typeof after.preparingRangeAt).toBe('number');
  });
});
