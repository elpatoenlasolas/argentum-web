/**
 * socket.ts — Manejo de envío/recepción WebSocket y cierre de sesión
 * Migrado desde socket.js
 */
import type { WebSocket } from 'ws';
import { vars } from './vars';
import { dumpError, sendTelegramMessage } from './functions';
import { CharacterService } from './db/CharacterService';

const characterService = new CharacterService();
import type { Personaje, Npc } from './serverTypes';

// Lazy imports para evitar circulares
function getPkg() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('./packageBuffer') as {
    setPackageID: (id: number) => void;
    writeShort: (n: number) => void;
    writeDouble: (n: unknown) => void;
    dataSend: () => Buffer;
    clientPacketID: Record<string, number>;
  };
}

export function send(ws: WebSocket): void {
  try {
    if (!ws) return;
    if (state(ws) === ws.OPEN) {
      ws.send(getPkg().dataSend());
    }
  } catch (err) { dumpError(err); }
}

export function sendAll(dataSend: Buffer, callback?: (id: string) => void): void {
  try {
    for (const z in vars.clients) {
      const client = vars.clients[z];
      if (client && !(client as unknown as { bot?: boolean }).bot && state(client) === client.OPEN) {
        client.send(dataSend);
        callback?.(z);
      }
    }
  } catch (err) { dumpError(err); }
}

export function sendAll2(
  clients: Record<string, WebSocket>,
  callback: (client: WebSocket) => void,
): void {
  try {
    for (const z in clients) {
      if (clients[z] && state(clients[z]) === clients[z].OPEN) {
        callback(clients[z]);
      }
    }
  } catch (err) { dumpError(err); }
}

export function getIp(ws: WebSocket): string {
  try {
    return (ws as unknown as { _socket: { remoteAddress: string } })._socket.remoteAddress;
  } catch (err) { dumpError(err); return ''; }
}

export function state(ws: WebSocket): number {
  try { return ws.readyState; } catch { return -1; }
}

export function close(ws: WebSocket & { id?: string }): void {
  try {
    closePj(ws);
    ws.close();
  } catch (err) { dumpError(err); }
}

export function loopArea(
  idUser: string,
  callback: (target: Personaje | Npc) => void,
): void {
  try {
    const user = vars.personajes[idUser];
    if (!user) return;

    const x0 = user.pos.x - 10, y0 = user.pos.y - 10;
    const x1 = user.pos.x + 10, y1 = user.pos.y + 10;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (x >= 1 && y >= 1 && x <= 100 && y <= 100) {
          const mapData = vars.mapData[user.map]?.[y]?.[x];
          if (mapData?.id) {
            const target = (vars.npcs[mapData.id as unknown as string] || vars.personajes[mapData.id as unknown as string]);
            if (target) callback(target);
          }
        }
      }
    }
  } catch (err) { dumpError(err); }
}

export function actOnline(usersOnline: number): void {
  try {
    const pkg = getPkg();
    pkg.setPackageID(pkg.clientPacketID.actOnline);
    pkg.writeShort(usersOnline);
    sendAll(pkg.dataSend());
  } catch (err) { dumpError(err); }
}

export function deleteCharacter(idUser: string, client: WebSocket): void {
  try {
    const pkg = getPkg();
    pkg.setPackageID(pkg.clientPacketID.deleteCharacter);
    pkg.writeDouble(idUser);
    send(client);
  } catch (err) { dumpError(err); }
}

export function deleteUserToAllNpcs(idUser: string): void {
  try {
    loopArea(idUser, (target) => {
      if (target.isNpc && (target as Npc).movement === 3) {
        const npcsModule = require('./npcs') as { removeUserFromArea?: (id: string, npcId: string) => void };
        npcsModule.removeUserFromArea?.(idUser, target.id);
      }
    });
  } catch (err) { dumpError(err); }
}

export const closePj = async (ws: WebSocket & { id?: string }): Promise<void> => {
  try {
    if (ws.id === undefined) return;

    // Cancelar timer de /salir si estaba corriendo
    const salirTimers = (vars as unknown as { salirTimers?: Record<string, { interval: ReturnType<typeof setInterval>; timeout: ReturnType<typeof setTimeout> }> }).salirTimers;
    if (salirTimers?.[ws.id]) {
      clearInterval(salirTimers[ws.id].interval);
      clearTimeout(salirTimers[ws.id].timeout);
      delete salirTimers[ws.id];
    }

    const personajeWS = vars.personajes[ws.id];

    deleteUserToAllNpcs(ws.id);

    if (vars.clients[ws.id]) {
      delete vars.clients[ws.id];
    }

    if (personajeWS && !personajeWS.cerrado) {
      personajeWS.cerrado = true;
      vars.mapData[personajeWS.map][personajeWS.pos.y][personajeWS.pos.x].id = 0;

      loopArea(ws.id, (target) => {
        if (!target.isNpc && target.id !== ws.id) {
          deleteCharacter(ws.id!, vars.clients[target.id]);
        }
      });

      personajeWS.posX      = personajeWS.pos.x;
      personajeWS.posY      = personajeWS.pos.y;
      personajeWS.connected = false;

      const tmpSpells = Object.keys(personajeWS.spells as object).map((idPos) => ({
        idPos, idSpell: (personajeWS.spells as unknown as Record<string, { idSpell: number }>)[idPos]?.idSpell ?? 0,
      }));

      const tmpItems = Object.keys(personajeWS.inv as object).map((idPos) => {
        const item = (personajeWS.inv as Record<string, { idItem: number; cant: number; equipped: boolean }>)[idPos];
        return { idPos, idItem: item.idItem, cant: item.cant, equipped: item.equipped };
      });

      const tmpVault = Object.keys((personajeWS.boveda as object) || {}).map((idPos) => {
        const item = (personajeWS.boveda as Record<string, { idItem: number; cant: number }>)[idPos];
        return { idPos, idItem: item.idItem, cant: item.cant };
      });

      // Guardar SIEMPRE los stats base, nunca los buffeados
      const saveBody = {
        posX: personajeWS.pos.x, posY: personajeWS.pos.y,
        map: personajeWS.map, connected: false, dead: personajeWS.dead,
        gold: personajeWS.gold, criminal: personajeWS.criminal,
        level: personajeWS.level, exp: personajeWS.exp, expNextLevel: personajeWS.expNextLevel,
        hp: personajeWS.hp, maxHp: personajeWS.maxHp, mana: personajeWS.mana, maxMana: personajeWS.maxMana,
        minHit: personajeWS.minHit, maxHit: personajeWS.maxHit,
        npcMatados: personajeWS.npcMatados, ciudadanosMatados: personajeWS.ciudadanosMatados,
        criminalesMatados: personajeWS.criminalesMatados, fianza: personajeWS.fianza,
        idBody: personajeWS.idBody, idHead: personajeWS.idHead,
        idWeapon: personajeWS.idWeapon,
        idHelmet: personajeWS.idHelmet, idShield: personajeWS.idShield,
        attrFuerza: personajeWS.bkAttrFuerza ?? personajeWS.attrFuerza, // base fuerza
        attrAgilidad: personajeWS.bkAttrAgilidad ?? personajeWS.attrAgilidad, // base agilidad
        attrInteligencia: personajeWS.attrInteligencia, attrConstitucion: personajeWS.attrConstitucion,
        attrCarisma: personajeWS.attrCarisma,
        spells: tmpSpells, items: tmpItems, vault: tmpVault,
        updatedAt: new Date(),
      };

      await characterService.update(String((personajeWS as unknown as { _id: string })._id), saveBody);

      sendTelegramMessage(`[Servidor] Usuario ${personajeWS.nameCharacter} desconectado.`);
      vars.usuariosOnline--;
      sendTelegramMessage(`[Servidor] Usuarios online: ${vars.usuariosOnline}`);
      actOnline(vars.usuariosOnline);
    }
  } catch (err) { dumpError(err); }
};
