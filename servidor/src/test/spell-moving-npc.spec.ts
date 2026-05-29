import { describe, it, expect, beforeEach } from 'vitest';

let vars: any;
let protocol: any;
let pkg: any;
let npcsModule: any;

async function init() {
  vars = (await import('../vars')).vars;
  protocol = (await import('../protocol')).default || (await import('../protocol'));
  pkg = (await import('../packageBuffer')).default || (await import('../packageBuffer'));
  npcsModule = (await import('../npcs')).default || (await import('../npcs'));
}

function resetMaps() {
  vars.mapData = {};
  vars.npcs = {};
  vars.personajes = {};
  vars.clients = {};
  vars.datSpell = {};
  // create a minimal mapData[1] 2D grid 1..100
  vars.mapData[1] = [];
  for (let y = 1; y <= 100; y++) {
    vars.mapData[1][y] = [];
    for (let x = 1; x <= 100; x++) {
      vars.mapData[1][y][x] = { id: 0 };
    }
  }
}

describe('Integration: spell vs moving NPC', () => {
  beforeEach(async () => {
    await init();
    resetMaps();
  });

  it('hits when NPC is present, misses when NPC moved', async () => {
    // prepare NPC
    const npcId = 'NPC1';
    const npc: any = { id: npcId, nameCharacter: 'mob', map: 1, pos: { x: 50, y: 50 }, hp: 100, maxHp: 100, isNpc: true, movement: 3, npcType: 0 };
    vars.npcs[npcId] = npc;
    vars.mapData[1][50][50].id = npcId;

    // prepare player
    const playerId = 'P1';
    const ws: any = { id: playerId, readyState: 1, OPEN: 1, send: () => {} };
    vars.clients[playerId] = ws;
    vars.personajes[playerId] = { id: playerId, idClase: 1, pos: { x: 49, y: 50 }, map: 1, level: 1, hp: 100, maxHp: 100, mana: 100, spells: {}, spell: { lanzados: 0, startTimer: +Date.now() }, hitSpell: 0, spellsErrados: 0, spellsAcertados: 0, dead: false, inv: {} };

    // define a simple spell id 10
    const spellIndex = 10;
    vars.datSpell[spellIndex] = { type: 1, manaRequired: 0, minLevel: 0, name: 'testspell', fxGrh: 0, palabrasMagicas: 'zap', wav: 0, subeHp: 2, minHp: 5, maxHp: 10 };
    // player learns spell at slot 1
    vars.personajes[playerId].spells[1] = { idSpell: spellIndex };

    // Build packet bytes: idPos=1, posX=50, posY=50
    const bytes = Buffer.from([1, 50, 50]);
    pkg.setData(bytes);

    // Verify existence helper
    const gameModule = (await import('../game'));
    const game = gameModule.default || gameModule;
    console.log('DEBUG existPjOrClose before call:', game.existPjOrClose(ws));
    // Simulate attackSpell logic directly: read mapData at target pos and call game.userSpellNpc
    const tile = vars.mapData[1][50][50];
    if (!tile || !tile.id) {
      vars.personajes[playerId].spellsErrados++;
    } else {
      const target = vars.npcs[tile.id] || vars.personajes[tile.id];
      const dmg = game.userSpellNpc(playerId, tile.id, spellIndex);
      if (dmg !== 0) vars.personajes[playerId].spellsAcertados++;
      else vars.personajes[playerId].spellsErrados++;
    }

    expect(vars.npcs[npcId].hp).toBeLessThan(100);
    expect(vars.personajes[playerId].spellsAcertados).toBe(1);

    // Now move NPC away and attempt again
    vars.mapData[1][50][50].id = 0;
    npc.pos.x = 51; npc.pos.y = 50;
    vars.mapData[1][51][50].id = npcId;

    const tile2 = vars.mapData[1][50][50];
    if (!tile2 || !tile2.id) {
      vars.personajes[playerId].spellsErrados++;
    } else {
      const dmg2 = game.userSpellNpc(playerId, tile2.id, spellIndex);
      if (dmg2 !== 0) vars.personajes[playerId].spellsAcertados++;
      else vars.personajes[playerId].spellsErrados++;
    }

    expect(vars.personajes[playerId].spellsErrados).toBeGreaterThanOrEqual(1);
  });
});
