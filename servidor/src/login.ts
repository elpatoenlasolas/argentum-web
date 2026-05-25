/**
 * login.ts — Lógica de conexión/autenticación de jugadores
 * Migrado desde login.js
 */
import cloneDeep from 'lodash/cloneDeep.js';
import type { WebSocket } from 'ws';
import { vars } from './vars';
import { fetchUrl, dumpError, sendTelegramMessage } from './functions';
import type { Personaje } from './serverTypes';

// Lazy imports para evitar circulares
function getGame() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('./game') as {
    closeForce: (id: string) => void;
    getFreeSpace: (ws: WebSocket, map: number, x: number, y: number) => { x: number; y: number };
    setNewAreas: (ws: WebSocket) => void;
  };
}
function getSocket() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('./socket') as { send: (ws: WebSocket) => void; getIp: (ws: WebSocket) => string };
}
function getHandleProtocol() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('./handleProtocol') as {
    error: (msg: string, ws: WebSocket) => void;
    sendMyCharacter: (pj: Personaje) => void;
    actOnline: (n: number) => void;
  };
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

    const result = await fetchUrl(
      `/character?idAccount=${idAccount}&idCharacter=${idCharacter}&email=${email}`,
      { headers: { Authorization: vars.tokenAuth } },
    ) as { account: { _id: string }; character: Record<string, unknown> };

    const { account, character } = result;

    if (!account._id || (typeGame === 1 && !(character as { _id?: string })._id)) {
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

    // Fallback para personajes viejos sin stats de combate
    if (!personaje.attrFuerza)       personaje.attrFuerza       = 18;
    if (!personaje.attrAgilidad)     personaje.attrAgilidad     = 18;
    if (!personaje.attrInteligencia) personaje.attrInteligencia = 18;
    if (!personaje.attrConstitucion) personaje.attrConstitucion = 18;
    if (!personaje.attrCarisma)      personaje.attrCarisma      = 18;
    if (!personaje.minHit) personaje.minHit = 1;
    if (!personaje.maxHit) personaje.maxHit = 3;
    if (!personaje.maxMana) personaje.maxMana = 100;
    if (!personaje.mana || personaje.mana > personaje.maxMana) personaje.mana = personaje.maxMana;

    // Normalizar expNextLevel para chars viejos
    if (!personaje.expNextLevel || personaje.expNextLevel < 1000) {
      personaje.expNextLevel = Math.round(1000 * Math.pow(1.6, (personaje.level || 1) - 1));
    }

    personaje.bkAttrFuerza   = personaje.attrFuerza;
    personaje.bkAttrAgilidad = personaje.attrAgilidad;

    // GMs tienen stats máximos
    if (personaje.privileges === 1 || personaje.privileges === 2) {
      personaje.hp     = 9999;
      personaje.maxHp  = 9999;
      personaje.mana   = 9999;
      personaje.maxMana = 9999;
      personaje.level  = 42;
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

    // Fallback de mapa en dev
    if (!vars.mapData[vars.personajes[ws.id].map]) {
      vars.personajes[ws.id].map   = 272;
      vars.personajes[ws.id].pos.x = 50;
      vars.personajes[ws.id].pos.y = 50;
    }

    const pj = vars.personajes[ws.id];
    if (vars.mapData[pj.map][pj.pos.y][pj.pos.x].id) {
      const pos = game.getFreeSpace(ws as WebSocket, pj.map, pj.pos.x, pj.pos.y);
      pj.pos.y = pos.y;
      pj.pos.x = pos.x;
    }

    vars.mapData[pj.map][pj.pos.y][pj.pos.x].id = ws.id as unknown as number;

    personaje.ip = socket.getIp(ws as WebSocket);

    await fetchUrl(`/character_save/${(personaje as unknown as { _id: string })._id}`, {
      method: 'PUT',
      body: JSON.stringify({ ip: personaje.ip, updatedAt: new Date() }),
      headers: { 'Content-Type': 'application/json', Authorization: vars.tokenAuth },
    });

    const personajeWS = vars.personajes[ws.id];

    if (personajeWS.privileges === 1 || personajeWS.privileges === 2) {
      personajeWS.color = '#baedff';
      personajeWS.clan  = '<Dev>';
    } else {
      personajeWS.color = personajeWS.criminal ? 'red' : '#3333ff';
      personajeWS.clan  = '';
    }

    handleProtocol.sendMyCharacter(personajeWS);
    socket.send(ws as WebSocket);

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
