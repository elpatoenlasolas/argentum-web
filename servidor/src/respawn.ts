/**
 * respawn.ts — Lógica de muerte y respawn de personajes
 * Migrado desde respawn.js
 */
import type { WebSocket } from 'ws';
import { vars } from './vars';
import type { Personaje, Npc } from './serverTypes';

// Lazy imports para evitar circulares
function getGame() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
    try { return require('./game') as {
    getName: (id: string) => string;
    putBodyAndHeadDead: (id: string) => void;
    tirarItemsUser: (id: string) => void;
    checkUserLevel: (id: string) => void;
    loopArea: (ws: WebSocket, cb: (e: { id: string; isNpc: boolean }) => void) => void;
  };
    } catch (err) { try { return require('./game.ts'); } catch {} try { return require('./game.js'); } catch {} return {} as any; }
  }
function getNpcs() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
    try { return require('./npcs') as {
    deleteUserToAllNpcs: (id: string) => void;
    tirarItems: (id: string, ws: WebSocket) => void;
    muereNpc: (id: string) => void;
  };
    } catch (err) { try { return require('./npcs.ts'); } catch {} try { return require('./npcs.js'); } catch {} return {} as any; }
  }
function getHandleProtocol() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
    try { return require('./handleProtocol') as {
    console: (msg: string, color: string, a: number, b: number, ws: WebSocket) => void;
    actGold: (gold: number, ws: WebSocket) => void;
    inmo: (id: string, val: number, ws: WebSocket) => void;
    updateHP: (hp: number, ws: WebSocket) => void;
    animFX: (id: string, val: number, ws: WebSocket) => void;
    playSound: (idUser: string, idSound: number, ws: WebSocket) => void;
  };
    } catch (err) { try { return require('./handleProtocol.ts'); } catch {} try { return require('./handleProtocol.js'); } catch {} return {} as any; }
  }

export function validaciones(
  ws: WebSocket & { id: string },
  _recibe: string,
  callback: (valid: boolean) => void,
): void {
  callback(true);
}

export function muere(
  ws: WebSocket & { id: string },
  idPersonaje: string,
): void {
  const game = getGame();
  const npcs = getNpcs();
  const handleProtocol = getHandleProtocol();

  const nameWs        = game.getName(ws.id);
  const recibeName    = game.getName(idPersonaje);
  const pjSelected    = (vars.personajes[idPersonaje] || vars.npcs[idPersonaje]) as Personaje | Npc;
  const user          = vars.personajes[ws.id];
  const clientPersonaje = vars.clients[idPersonaje];

  if (!pjSelected) return;

  if (pjSelected.hp <= 0) {
    if (!pjSelected.isNpc) {
      const pj = pjSelected as Personaje;
      game.putBodyAndHeadDead(idPersonaje);
      npcs.deleteUserToAllNpcs(idPersonaje);
      pj.hp = 0;
      if (
        !pj.navegando &&
        vars.mapa[pj.map]?.[pj.pos.y]?.[pj.pos.x]?.trigger !== 6
      ) {
        game.tirarItemsUser(idPersonaje);
      }
    }

    let expGanada  = 0;
    let goldGanado = 0;

    if (pjSelected.isNpc) {
      goldGanado = (pjSelected as Npc).gold * vars.multiplicadorGold;
    } else {
      const pj = pjSelected as Personaje;
      if (vars.mapa[pj.map]?.[pj.pos.y]?.[pj.pos.x]?.trigger !== 6) {
        if (pj.criminal) {
          user.criminalesMatados = ((user.criminalesMatados as number) || 0) + 1;
        } else {
          user.ciudadanosMatados = ((user.ciudadanosMatados as number) || 0) + 1;
          user.fianza = ((user.fianza as number) || 0) + 1;
        }
        expGanada  = (vars as unknown as { exp: number }).exp * vars.multiplicadorExp;
        goldGanado = (vars as unknown as { gold: number }).gold * vars.multiplicadorGold;
        if (vars.dobleExp)  expGanada  *= 2;
        if (vars.dobleGold) goldGanado *= 2;
      }
    }

    if (expGanada > 0) {
      user.exp += expGanada;
      handleProtocol.console(`¡Has ganado ${expGanada} puntos de experiencia!`, 'red', 1, 0, ws);
    }
    if (goldGanado > 0) {
      user.gold += goldGanado;
      handleProtocol.console(`¡Has ganado ${goldGanado} monedas de oro!`, 'red', 1, 0, ws);
      handleProtocol.actGold(user.gold, ws);
    }

    game.checkUserLevel(ws.id);

    if (pjSelected.isNpc) {
      handleProtocol.console(`¡Has matado a ${vars.npcs[idPersonaje].nameCharacter}!`, 'red', 1, 0, ws);
      user.npcMatados = ((user.npcMatados as number) || 0) + 1;
      npcs.tirarItems(idPersonaje, ws);
      npcs.muereNpc(idPersonaje);
      return;
    }

    const pj = pjSelected as Personaje;
    if (pj.inmovilizado || pj.paralizado) {
      handleProtocol.inmo(idPersonaje, 0, clientPersonaje);
    }
    pj.inmovilizado = false;
    pj.paralizado   = false;
    (pj as unknown as { cooldownParalizado: number }).cooldownParalizado = 0;

    handleProtocol.console(`${nameWs} te ha matado!`, 'red', 1, 0, clientPersonaje);
    handleProtocol.console(`¡Has matado a ${recibeName}!`, 'red', 1, 0, ws);
    game.loopArea(clientPersonaje as WebSocket & { id: string }, (target: { id: string; isNpc: boolean }) => {
      if (!target.isNpc) handleProtocol.playSound(idPersonaje, (vars as any).arSounds.SND_USERMUERTE, vars.clients[target.id]);
    });
  }

  if (!pjSelected.isNpc) {
    if (user.meditar) {
      user.meditar = false;
      handleProtocol.console('Terminas de meditar.', 'gray', 0, 0, ws);
      game.loopArea(ws, (client: { id: string; isNpc: boolean }) => {
        if (!client.isNpc) {
          handleProtocol.animFX(ws.id, 0, vars.clients[client.id]);
        }
      });
    }
    handleProtocol.updateHP((pjSelected as Personaje).hp, clientPersonaje);
  }
}
