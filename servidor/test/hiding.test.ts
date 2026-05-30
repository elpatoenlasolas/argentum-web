import { describe, it, beforeEach, afterEach, expect } from 'vitest';
import gameModule from '../src/game';
import { vars } from '../src/vars';

describe('Hiding (ocultar) behaviour', () => {
  beforeEach(() => {
    // reset globals
    for (const k in vars.personajes) delete vars.personajes[k];
    for (const k in vars.npcs) delete vars.npcs[k];
    for (const k in vars.mapData) delete vars.mapData[k];
    for (const k in vars.areaNpc) delete vars.areaNpc[k];
  });

  afterEach(() => {
    // restore Math.random
    (Math as any).random = Math.random;
  });

  it('hides the user and removes them from NPC areas', () => {
    const game: any = gameModule;
    // Create a map and positions
    const mapId = 1;
    vars.mapData[mapId] = Array.from({ length: 101 }, () => Array.from({ length: 101 }, () => ({ id: 0 })));

    // Prepare user
    const uid = 'u1';
    vars.personajes[uid] = {
      id: uid, map: mapId, pos: { x: 50, y: 50 }, idClase: vars.clases.cazador,
      skills: { ocultar: 100 }, oculto: 0, hidingState: 'idle'
    } as any;
    // minimal client object required by loopArea
    vars.clients[uid] = { id: uid, readyState: 1, send: () => {} } as any;

    // Place an NPC nearby and add the user to its area tracking
    const nid = 'n1';
    vars.npcs[nid] = { id: nid, map: mapId, pos: { x: 51, y: 50 }, movement: 3 } as any;
    vars.mapData[mapId][51][50] = { id: nid } as any;
    vars.areaNpc[nid] = [uid];

    // Force success by patching Math.random to 0
    (Math as any).random = () => 0;

    game.startHideAttempt(uid);

    const user = vars.personajes[uid] as any;
    expect(user.oculto).toBe(1);
    // user should have been removed from NPC area lists
    expect(vars.areaNpc[nid].indexOf(uid)).toBe(-1);
  });
});
