/**
 * login.ts — Lógica de conexión/autenticación de jugadores
 * Migrado desde login.js
 */
import cloneDeep from 'lodash/cloneDeep.js';
import type { WebSocket } from 'ws';
import { vars } from './vars';
import { dumpError, sendTelegramMessage } from './functions';
import { AccountService } from './db/AccountService';
import { CharacterService } from './db/CharacterService';
import type { Personaje } from './serverTypes';
import { SKILL_KEYS } from './vars';
import { getManaBaseForClass, DEFAULT_ATTRS, getClassHpMana } from './characterDefaults';

const accountService = new AccountService();
const characterService = new CharacterService();

// Lazy imports para evitar circulares
function getGame() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
    try { return require('./game') as {
    closeForce: (id: string) => void;
    getFreeSpace: (ws: WebSocket, map: number, x: number, y: number) => { x: number; y: number };
    setNewAreas: (ws: WebSocket) => void;
    limpiarItemsNewbie: (idUser: string, sendPackets?: boolean) => void;
  };
    } catch (err) {
      try { return require('./game.ts'); } catch {}
      try { return require('./game.js'); } catch {}
      return {} as any;
    }
  }
function getSocket() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
    try { return require('./socket') as { send: (ws: WebSocket) => void; getIp: (ws: WebSocket) => string }; }
    catch (err) { try { return require('./socket.ts'); } catch {} try { return require('./socket.js'); } catch {} return {} as any; }
  }
  
function getHandleProtocol() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
    try { return require('./handleProtocol') as {
    console: (msg: string, color: string, bold: number, italica: number, client: WebSocket | any, isPrivate?: boolean) => void;
    error: (msg: string, ws: WebSocket) => void;
    sendMyCharacter: (pj: Personaje) => void;
    actOnline: (n: number) => void;
  };
    } catch (err) {
      try { return require('./handleProtocol.ts'); } catch {}
      try { return require('./handleProtocol.js'); } catch {}
      return {} as any;
    }
  }

function disconnectAllCharacters(ws: WebSocket, account: { _id: string }): void {
  const game = getGame();
  for (const i in vars.personajes) {
    if (vars.clients[i] && vars.personajes[i].idAccount === String(account._id)) {
      game.closeForce(i);
    }
  }
}

export async function connect(
  ws: WebSocket & { id?: string },
  idAccount: string,
  idCharacter: string,
  email: string,
  typeGame: number,
  _idChar: string,
): Promise<void> {
  try {
    if (!idAccount || !email) return;

    const account = await accountService.findById(idAccount) as { _id: string } | null;
    const character = idCharacter ? await characterService.getById(idCharacter) as Record<string, unknown> | null : null;

    if (!account?._id || (typeGame === 1 && !(character as { _id?: string } | null)?._id)) {
      ws.close();
      return;
    }

    disconnectAllCharacters(ws, account);

    const game = getGame();
    const socket = getSocket();
    const handleProtocol = getHandleProtocol();

    let personaje = cloneDeep(character) as unknown as Personaje;

    if (personaje.banned && new Date(personaje.banned) > new Date()) {
      handleProtocol.error('Tu personaje se encuentra baneado.', ws);
      return;
    }

    ws.id = String(createId());

    personaje.id = ws.id;
    personaje.nameCharacter = personaje.name;

    if (!personaje.posX) personaje.posX = 50;
    if (!personaje.posY) personaje.posY = 50;
    if (!personaje.map)  personaje.map  = 1;

    personaje.pos = { x: personaje.posX, y: personaje.posY };
    personaje.heading = 2;
    personaje.moveOffsetX = 0;
    personaje.moveOffsetY = 0;
    personaje.dialogTimer  = 0;
    personaje.hitTimer     = 0;
    personaje.hitSpell     = 0;
    personaje.hitUseItem   = 0;
    personaje.cooldownFuerza   = 0;
    personaje.cooldownAgilidad = 0;

    // Fallback para personajes viejos: usar defaults centralizados
    const classHp = getClassHpMana(personaje.idClase as number);
    if (!personaje.attrFuerza)       personaje.attrFuerza       = DEFAULT_ATTRS.fuerza;
    if (!personaje.attrAgilidad)     personaje.attrAgilidad     = DEFAULT_ATTRS.agilidad;
    if (!personaje.attrInteligencia) personaje.attrInteligencia = DEFAULT_ATTRS.inteligencia;
    if (!personaje.attrConstitucion) personaje.attrConstitucion = DEFAULT_ATTRS.constitucion;
    if (!personaje.attrCarisma)      personaje.attrCarisma      = DEFAULT_ATTRS.carisma;
    if (!personaje.minHit) personaje.minHit = classHp.minHit;
    if (!personaje.maxHit) personaje.maxHit = classHp.maxHit;
    if (!personaje.maxMana) personaje.maxMana = classHp.manaBase > 0 ? classHp.manaBase : 0;
    if (!personaje.mana || personaje.mana > personaje.maxMana) personaje.mana = personaje.maxMana;

    // Normalizar expNextLevel para chars viejos usando tabla v3
    if (!personaje.expNextLevel) {
      const XP_NORM: Record<number, number> = {
        1:400,2:700,3:1100,4:1600,5:2200,6:3000,7:4000,8:5200,9:6600,10:8200,
        11:10000,12:12200,13:14700,14:17500,15:21000,16:25000,17:29500,18:34500,19:40000,20:50000,
        21:62000,22:76000,23:92000,24:110000,25:132000,26:157000,27:186000,28:219000,29:256000,30:298000,
        31:345000,32:397000,33:455000,34:520000,35:620000,36:735000,37:870000,38:1020000,39:1190000,40:1390000,
        41:1610000,42:1870000,43:2170000,44:2520000,45:3100000,46:3800000,47:4650000,48:5650000,49:6850000,50:0,
      };
      personaje.expNextLevel = XP_NORM[personaje.level || 1] ?? 400;
    }

    personaje.bkAttrFuerza   = personaje.attrFuerza;
    personaje.bkAttrAgilidad = personaje.attrAgilidad;

    // GMs tienen stats máximos
    if (personaje.privileges === 1 || personaje.privileges === 2) {
      personaje.hp     = 9999;
      personaje.maxHp  = 9999;
      personaje.mana   = 9999;
      personaje.maxMana = 9999;
      personaje.level  = 50;
    }

    personaje.seguroActivado = true;
    personaje.cerrado        = false;
    personaje.meditar        = false;
    personaje.inmovilizado   = 0 as unknown as boolean;
    personaje.fxId           = 0;
    personaje.frameFxCounter = 0;
    personaje.zonaSegura     = 0;

    personaje.spell  = { lanzados: 0, tiempoTotal: 0, startTimer: 0 };
    personaje.hit    = { hits: 0,     tiempoTotal: 0, startTimer: 0 };
    personaje.walk   = { pasos: 0,    tiempoTotal: 0, startTimer: 0 };
    personaje.useObj = { startTimer: 0, usos: 0, tiempoTotal: 0, adv: 0 };

    // Normalizar inventario
    personaje.inv = {};
    const rawItems = personaje.items as unknown as Array<{
      idPos: number; idItem: number; cant: number; equipped: boolean;
    }>;
    rawItems.forEach((item) => {
      const { idPos } = item;
      (personaje.inv as Record<number, unknown>)[idPos] = {
        idItem: item.idItem, cant: item.cant, equipped: item.equipped,
      };

      const obj = (vars.datObj as Record<number, { objType: number; anim: number }>)[item.idItem];
      const objType = vars.objType;

      if (!personaje.dead && item.equipped && obj) {
        if (obj.objType === objType.armaduras) {
          if (!personaje.navegando) personaje.idBody = obj.anim;
          personaje.idItemBody = idPos;
        } else if (obj.objType === objType.armas) {
          if (!personaje.navegando) personaje.idWeapon = obj.anim;
          personaje.idItemWeapon = idPos;
        } else if (obj.objType === objType.escudos) {
          if (!personaje.navegando) personaje.idShield = obj.anim;
          personaje.idItemShield = idPos;
        } else if (obj.objType === objType.cascos) {
          if (!personaje.navegando) personaje.idHelmet = obj.anim;
          personaje.idItemHelmet = idPos;
        } else if (obj.objType === objType.flechas) {
          personaje.idItemArrow = idPos;
        }
      }
    });

    personaje.pasosGenerales = 0;

    // Inicializar skills si no existen (personajes nuevos o viejos sin skills)
    if (!personaje.skills || typeof personaje.skills !== 'object') {
      personaje.skills = {};
    }
    if (!personaje.skillAutoThisLevel || typeof personaje.skillAutoThisLevel !== 'object') {
      personaje.skillAutoThisLevel = {};
    }
    if (typeof personaje.pendingSkillPoints !== 'number') {
      personaje.pendingSkillPoints = 0;
    }
    // Todos los skills en 100 para testeo
    for (const key of SKILL_KEYS) {
      (personaje.skills as Record<string, number>)[key] = 100;
    }
    // No usar skillAutoThisLevel ni puntos pendientes
    personaje.skillAutoThisLevel = {};
    personaje.pendingSkillPoints = 0;

    // Normalizar hechizos
    const spellsMap: Record<number, { idSpell: number }> = {};
    const rawSpells = personaje.spells as unknown as Array<{ idPos: number; idSpell: number }>;
    rawSpells.forEach((s) => { spellsMap[s.idPos] = { idSpell: s.idSpell }; });
    personaje.spells = spellsMap as unknown as typeof personaje.spells;

    // Bóveda en memoria
    personaje.boveda = {};
    personaje.bovedaOro = (personaje.bovedaOro as number) || 0;
    const rawVault = (personaje.vault as Array<{ idPos: number; idItem: number; cant: number }>) || [];
    rawVault.forEach((item) => {
      (personaje.boveda as Record<number, unknown>)[item.idPos] = { idItem: item.idItem, cant: item.cant };
    });

    vars.personajes[ws.id] = personaje;
    vars.clients[ws.id] = ws as unknown as typeof vars.clients[string];
    // Mark as connected so GM/player lookups and online lists work reliably
    personaje.connected = true;

    // Fallback de mapa en dev
    if (!vars.mapData[vars.personajes[ws.id].map]) {
      vars.personajes[ws.id].map   = 272;
      vars.personajes[ws.id].pos.x = 50;
      vars.personajes[ws.id].pos.y = 50;
    }

    const pj = vars.personajes[ws.id];
    // Guardar defensivamente: mapData puede no existir para mapas no cargados en dev
    const mapForPJ = vars.mapData?.[pj.map];
    if (mapForPJ && mapForPJ[pj.pos.y] && mapForPJ[pj.pos.y][pj.pos.x]) {
      if (mapForPJ[pj.pos.y][pj.pos.x].id) {
        const pos = game.getFreeSpace(ws as WebSocket, pj.map, pj.pos.x, pj.pos.y);
        pj.pos.y = pos.y;
        pj.pos.x = pos.x;
      }
      // Asignar id solo si la estructura existe
      vars.mapData[pj.map][pj.pos.y][pj.pos.x].id = ws.id as unknown as number;
    } else {
      // Fallback seguro: si no existe mapData, asegurar posición básica
      pj.map = pj.map || 272;
      pj.pos.x = pj.pos.x || 50;
      pj.pos.y = pj.pos.y || 50;
      console.log(`[LOGIN] mapData ausente para mapa ${pj.map} — usando fallback pos ${pj.pos.x},${pj.pos.y}`);
    }

    personaje.ip = socket.getIp(ws as WebSocket);

    await characterService.update(String((personaje as unknown as { _id: string })._id), { ip: personaje.ip, updatedAt: new Date() });

    const personajeWS = vars.personajes[ws.id];

    // Restore dead state consistency (idBody=8 is the reliable dead marker)
    if ((personajeWS as any).idBody === 8 || (personajeWS as any).dead) {
      (personajeWS as any).dead = 1;
      (personajeWS as any).idHead = 500;
    }

    // Recover invalid head state for alive characters (can happen after stale sailing state).
    if (!(personajeWS as any).dead && !(personajeWS as any).navegando) {
      const lastHead = Number((personajeWS as any).idLastHead || 0);
      const head = Number((personajeWS as any).idHead || 0);
      if (head <= 0 && lastHead > 0) {
        (personajeWS as any).idHead = lastHead;
      }
    }

    if (personajeWS.privileges === 1 || personajeWS.privileges === 2) {
      personajeWS.color = '#baedff';
      personajeWS.clan  = '<Dev>';
    } else {
      personajeWS.color = personajeWS.criminal ? 'red' : '#3333ff';
      personajeWS.clan  = '';
    }

    // Remove newbie items if player has reached level 13
    if ((personajeWS as any).level === 13) {
      game.limpiarItemsNewbie(ws.id as string, false);
    }

    handleProtocol.sendMyCharacter(personajeWS);
    socket.send(ws as WebSocket);

    // Deliver any pending private messages stored while the player was offline
    try {
      const pending = (personajeWS as any).privados as Array<any> | undefined;
      if (pending && Array.isArray(pending) && pending.length > 0) {
        for (const pm of pending) {
          const formatted = `${pm.fromName}: ${pm.text}`;
          // send as private console packet
          handleProtocol.console(formatted, '#75dfa6d3', 0, 0, ws as WebSocket, true);
        }
        // Clear delivered messages
        (personajeWS as any).privados = [];
      }
    } catch (e) {
      // ignore delivery errors
    }

    sendTelegramMessage(`[Servidor] Usuario ${personajeWS.nameCharacter} conectado en mapa ${pj.map}.`);

    vars.usuariosOnline++;
    sendTelegramMessage(`[Servidor] Usuarios online: ${vars.usuariosOnline}`);

    handleProtocol.actOnline(vars.usuariosOnline);
    game.setNewAreas(ws as WebSocket);

  } catch (err) {
    dumpError(err);
  }
}

export function createId(): number {
  let id: number;
  do {
    id = Date.now();
  } while (vars.personajes[id] || vars.npcs[id]);
  return id;
}
