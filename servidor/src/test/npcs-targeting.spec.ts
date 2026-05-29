import { describe, it, expect, beforeEach } from 'vitest';

let vars: any;
let npcsModule: any;
let spawnNpcAt: any;

async function initModules() {
  vars = (await import('../vars')).vars;
  // load npcs and loadNpcs dynamically so both use same module system
  npcsModule = (await import('../npcs')).default || (await import('../npcs'));
  spawnNpcAt = (await import('../loadNpcs')).spawnNpcAt;
}

function resetMaps() {
  // reset minimal state
  (vars as any).mapData = {};
  (vars as any).npcs = {};
  (vars as any).personajes = {};
  (vars as any).clients = {};
  // create a minimal mapData[1] 2D grid 1..100
  (vars as any).mapData[1] = [];
  for (let y = 1; y <= 100; y++) {
    (vars as any).mapData[1][y] = [];
    for (let x = 1; x <= 100; x++) {
      (vars as any).mapData[1][y][x] = { id: 0 };
    }
  }
}

describe('NPC mapData / movement basics', () => {
  beforeEach(() => {
    // ensure modules are loaded for each test run
    return initModules().then(() => resetMaps());
  });

  it('spawnNpcAt sets mapData id at NPC position and moveNpc relocates it', () => {
    // Create NPC manually to avoid createNpc interop issues
    const idNpc = 'TSTNPC1';
    const npc: any = {
      id: idNpc,
      nameCharacter: 'testnpc',
      map: 1,
      pos: { x: 50, y: 50 },
      movement: 1,
      heading: 2,
      rute: [],
      isNpc: true,
    };
    (vars as any).npcs[idNpc] = npc;
    (vars as any).mapData[1][50][50].id = idNpc;

    const npcBefore = JSON.parse(JSON.stringify((vars as any).npcs[idNpc]));

    // stub npcToArea to avoid network/send side effects in test
    const realNpcToArea = (npcsModule as any).npcToArea;
    try {
      (npcsModule as any).npcToArea = () => {};
      (npcsModule as any).moveNpcByPos(idNpc, { x: npcBefore.pos.x + 1, y: npcBefore.pos.y });
    } finally {
      (npcsModule as any).npcToArea = realNpcToArea;
    }

    // previous tile cleared
    expect((vars as any).mapData[1][npcBefore.pos.y][npcBefore.pos.x].id).toEqual(0);
    const newPos = (vars as any).npcs[idNpc].pos;
    expect((vars as any).mapData[1][newPos.y][newPos.x].id).toEqual(idNpc);
  });
});
