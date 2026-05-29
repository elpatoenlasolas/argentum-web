import cloneDeep from 'lodash/cloneDeep.js';
import { vars } from './vars';
import type { Npc } from './serverTypes';
import jsonNpcs from './jsons/npcs.json';
import npcsInMap from './jsons/npcsInMap.json';

// Lazy import para evitar circular entre loadNpcs ↔ npcs ↔ game
function getNpcs() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  try { return require('./npcs') as { createNpc: () => Npc }; }
  catch (err) { try { return require('./npcs.ts'); } catch {} try { return require('./npcs.js'); } catch {} return {} as any; }
}
function getGame() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  try { return require('./game') as { legalPos: (x: number, y: number, map: number, water: boolean) => boolean }; }
  catch (err) { try { return require('./game.ts'); } catch {} try { return require('./game.js'); } catch {} return {} as any; }
}

let _npcIdCounter = 1;

export class LoadNpcs {
  async initialize(): Promise<void> {
    await this.load();
    console.log('NPCS Cargados.');
  }

  private load(): Promise<void> {
    return new Promise((resolve) => {
      vars.datNpc = jsonNpcs as Record<string, unknown>;

      (npcsInMap as Array<{ x: number; y: number; mapNum: number; npcIndex: number }>)
        .forEach((npc) => this.spawnNpc(npc));

      resolve();
    });
  }

  spawnNpc(npcData: { x: number; y: number; mapNum: number; npcIndex: number }): void {
    const { x, y, mapNum, npcIndex } = npcData;

    if (!vars.mapData[mapNum]) return;

    const npcsModule = getNpcs();
    const gameModule = getGame();

    const tmpNPC = cloneDeep(npcsModule.createNpc()) as Npc;
    tmpNPC.id = String(_npcIdCounter++);
    tmpNPC.map = mapNum;

    const datNpc = (vars.datNpc as Record<number, Record<string, unknown>>)[npcIndex];
    if (!datNpc) return;

    tmpNPC.pos.x = parseInt(String(x), 10);
    tmpNPC.pos.y = parseInt(String(y), 10);

    // Para NPCs agresivos, dispersar posición inicial ±5 tiles
    if (datNpc.movement == 3) {
      let scatterX = parseInt(String(x), 10) + Math.floor(Math.random() * 11) - 5;
      let scatterY = parseInt(String(y), 10) + Math.floor(Math.random() * 11) - 5;
      scatterX = Math.max(1, Math.min(100, scatterX));
      scatterY = Math.max(1, Math.min(100, scatterY));
      if (
        gameModule.legalPos(scatterX, scatterY, mapNum, Boolean(datNpc.aguaValida)) &&
        !vars.mapData[mapNum][scatterY]?.[scatterX]?.id
      ) {
        tmpNPC.pos.x = scatterX;
        tmpNPC.pos.y = scatterY;
      }
    }

    tmpNPC.nameCharacter = String(datNpc.name ?? '');
    tmpNPC.color = 'white';
    tmpNPC.isNpc = true;
    tmpNPC.idBody = Number(datNpc.idBody ?? 0);
    tmpNPC.idHead = Number(datNpc.idHead ?? 0);
    tmpNPC.movement = Number(datNpc.movement ?? 0);
    tmpNPC.npcType = parseInt(String(datNpc.npcType ?? 0), 10);
    tmpNPC.exp = Number(datNpc.exp ?? 0);
    if (datNpc.gold) tmpNPC.gold = Number(datNpc.gold);
    tmpNPC.hp = Number(datNpc.hp ?? 0);
    tmpNPC.maxHp = Number(datNpc.maxHp ?? 0);
    tmpNPC.minHit = Number(datNpc.minHit ?? 0);
    tmpNPC.maxHit = Number(datNpc.maxHit ?? 0);
    tmpNPC.def = Number(datNpc.def ?? 0);
    tmpNPC.poderAtaque = Number(datNpc.poderAtaque ?? 0);
    tmpNPC.poderEvasion = Number(datNpc.poderEvasion ?? 0);
    if (datNpc.drop) tmpNPC.drop = datNpc.drop as unknown[];
    if (datNpc.objs) tmpNPC.objs = datNpc.objs as unknown[];
    if (datNpc.spells && (datNpc.spells as unknown[]).length > 0) tmpNPC.spells = datNpc.spells as unknown[];
    tmpNPC.aguaValida = Boolean(datNpc.aguaValida);
    if (datNpc.desc) tmpNPC.desc = String(datNpc.desc);

    vars.npcs[tmpNPC.id] = tmpNPC;
    vars.npcs[tmpNPC.id].cooldownAtaque = +Date.now() + 4000;

    vars.areaNpc[tmpNPC.id] = [];

    if (vars.mapData[mapNum][tmpNPC.pos.y]?.[tmpNPC.pos.x]) {
      vars.mapData[mapNum][tmpNPC.pos.y][tmpNPC.pos.x].id = tmpNPC.id as unknown as number;
    }
  }
}

/** Spawns a single NPC by npcIndex at the given map coordinates. */
export function spawnNpcAt(npcIndex: number, mapNum: number, x: number, y: number): void {
  const loader = new LoadNpcs();
  loader.spawnNpc({ npcIndex, mapNum, x, y });
}
