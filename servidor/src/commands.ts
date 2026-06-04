/**
 * commands.ts — Comandos de chat del servidor (GM, jugador, etc.)
 * Migrado desde commands.js
 */
import { vars } from './vars';
import * as funct from './functions';
import { spawnNpcAt } from './loadNpcs';
import game from './game';
import handleProtocol from './handleProtocol';

class Command {
  async msg(msg: string, ws: any) {
    try {
      const v = vars as any;

      // --- DEBUG LOGS (solo GMs o si AO_DEBUG_COMMANDS=1) ---
      try {
        const pj = v?.personajes?.[ws?.id];
        if (process.env.AO_DEBUG_COMMANDS === '1' || (pj && (pj.privileges === 1 || pj.privileges === 2))) {
          console.log('[GM CMD] msg:', msg, '| ws.id:', ws?.id);
          if (ws && v && v.personajes && ws.id && v.personajes[ws.id]) {
            const pj2 = v.personajes[ws.id];
            console.log('[GM CMD] personaje:', {
              id: ws.id,
              name: pj2.nameCharacter,
              privileges: pj2.privileges,
              connected: pj2.connected,
              isNpc: pj2.isNpc,
            });
          } else {
            console.log('[GM CMD] personaje no encontrado o ws.id inválido');
          }
        }
      } catch (e) { /* no spamear la terminal */ }
      // --- END DEBUG LOGS ---

      const searchSpace = msg.indexOf(' ');
      const commandText = searchSpace < 0 ? msg : msg.slice(0, searchSpace);
      const nextText = searchSpace < 0 ? '' : msg.slice(searchSpace + 1);
      const normalize = (s: string) =>
        s
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/\p{Diacritic}/gu, '')
          .replace(/[^a-z0-9\s]/g, '')
          .replace(/\s+/g, ' ');

      const findOnlinePlayerIdByName = (rawName: string): string | undefined => {
        const normalized = normalize(rawName);
        if (!normalized) return undefined;

        // Helper to test pj
        const matchable = (pjName: string | undefined) => {
          if (!pjName) return '';
          return normalize(pjName);
        };

        // 1) exact match
        let id = Object.keys(v.personajes).find((i) => {
          const pj = v.personajes[i];
          const n = matchable(pj?.nameCharacter);
          return !pj?.isNpc && n === normalized && pj?.connected !== false && !!v.clients[i];
        });
        if (id) return id;

        // 2) contains
        id = Object.keys(v.personajes).find((i) => {
          const pj = v.personajes[i];
          const n = matchable(pj?.nameCharacter);
          return !pj?.isNpc && n.includes(normalized) && pj?.connected !== false && !!v.clients[i];
        });
        if (id) return id;

        // 3) startsWith
        id = Object.keys(v.personajes).find((i) => {
          const pj = v.personajes[i];
          const n = matchable(pj?.nameCharacter);
          return !pj?.isNpc && n.startsWith(normalized) && pj?.connected !== false && !!v.clients[i];
        });

        // debug info when not found
        console.log(`[GM CMD] findOnlinePlayerIdByName('${rawName}') -> ${id}`);
        if (!id) {
          const online = Object.keys(v.personajes)
            .filter(i => !v.personajes[i].isNpc && v.personajes[i].connected !== false && !!v.clients[i])
            .map(i => ({ raw: v.personajes[i].nameCharacter, norm: normalize(v.personajes[i].nameCharacter || '') }));
          console.log('[GM CMD] jugadores online (raw/norm):', online);
        }
        return id;
      };

      if (!game.existPjOrClose(ws)) {
        console.log('[GM CMD] existPjOrClose(ws) = false');
        return;
      }

      switch (commandText) {
        case '/online':
          handleProtocol.console(`Usuarios online: ${v.usuariosOnline}`, '#FFFFFF', 0, 0, ws);
          break;

        case '/darexp':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            v.personajes[ws.id].exp += 9999999999;
            game.checkUserLevel(ws.id);
          }
          break;

        case '/daroro':
          if (v.personajes[ws.id].privileges == 1) {
            v.personajes[ws.id].gold += 9999999;
            handleProtocol.actGold(v.personajes[ws.id].gold, v.clients[ws.id]);
          }
          break;

        case '/meditar':
          game.accionMeditar(ws.id);
          break;

        case '/dobleexp':
          if (v.personajes[ws.id].privileges == 1) {
            if (v.dobleExp) {
              v.dobleExp = false;
              handleProtocol.consoleToAll('[Servidor] El evento de experiencia doble ha finalizado.', '#E69500', 0, 0);
            } else {
              v.dobleExp = true;
              handleProtocol.consoleToAll('[Servidor] El evento de experiencia doble ha comenzado.', '#E69500', 0, 0);
            }
          }
          break;

        case '/dobleoro':
          if (v.personajes[ws.id].privileges == 1) {
            if (v.dobleGold) {
              v.dobleGold = false;
              handleProtocol.consoleToAll('[Servidor] El evento de oro doble ha finalizado.', '#E69500', 0, 0);
            } else {
              v.dobleGold = true;
              handleProtocol.consoleToAll('[Servidor] El evento de oro doble ha comenzado.', '#E69500', 0, 0);
            }
          }
          break;

        case '/telepme':
          if (v.personajes[ws.id].privileges == 1) {
            const splitText = nextText.split('@');
            let numMap = parseInt(splitText[0], 10);
            let posX = parseInt(splitText[1], 10);
            let posY = parseInt(splitText[2], 10);
            if (isNaN(numMap)) {
              handleProtocol.console('[GM] Sintaxis: /telepme mapa@x@y  (ej: /telepme 10@50@50)', '#FF4444', 0, 0, ws);
              break;
            }
            if (isNaN(posX) || posX < 1 || posX > 100) posX = 50;
            if (isNaN(posY) || posY < 1 || posY > 100) posY = 50;
            if (!v.mapa[numMap]) {
              handleProtocol.console(`[GM] El mapa ${numMap} no existe (rango válido: 1-290).`, '#FF4444', 0, 0, ws);
              break;
            }
            game.telep(ws, numMap, posX, posY);
          }
          break;

        case '/telep':
          if (v.personajes[ws.id].privileges == 1) {
            const splitTextXY = nextText.split('@');
            let tpX = parseInt(splitTextXY[0], 10);
            let tpY = parseInt(splitTextXY[1], 10);
            if (isNaN(tpX) || isNaN(tpY)) {
              handleProtocol.console('[GM] Sintaxis: /telep x@y  (ej: /telep 50@50)', '#FF4444', 0, 0, ws);
              break;
            }
            if (tpX < 1 || tpX > 100) tpX = 50;
            if (tpY < 1 || tpY > 100) tpY = 50;
            const userMap = v.personajes[ws.id].map;
            game.telep(ws, userMap, tpX, tpY);
          }
          break;

        case '/reset':
          if (v.personajes[ws.id].privileges == 1 && v.personajes[ws.id].nameCharacter == 'Midraks') {
            handleProtocol.consoleToAll('[Servidor] Guardando personajes.', '#E69500', 0, 0);
            await game.worldSave(() => { });
            console.log('[COMANDO] Reset');
          }
          break;

        case '/worldsave':
          if (v.personajes[ws.id].privileges == 1) {
            handleProtocol.consoleToAll('[Servidor] Guardando personajes.', '#E69500', 0, 0);
            await game.worldSave(() => { });
            console.log('[COMANDO] WorldSave');
          }
          break;

        case '/verip':
          // Reservado para futura implementación con base de datos
          break;

        case '/kick':
          if (!game.existPjOrClose(ws)) return;
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            const name = nextText;
            for (const i in v.personajes) {
              if (v.personajes[i].nameCharacter.toLowerCase() == name.toLowerCase()) {
                handleProtocol.error('Has sido expulsado del servidor.', v.clients[i]);
                break;
              }
            }
          }
          break;

        case '/mute':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            const MUTE_DURATION_MS = 10 * 60 * 1000;
            const muteName = nextText.trim().toLowerCase();
            if (!muteName) { handleProtocol.console('[GM] Sintaxis: /mute NICK', '#FF4444', 0, 0, ws); break; }
            const muteId = Object.keys(v.personajes).find(i => !v.personajes[i].isNpc && v.personajes[i].nameCharacter?.toLowerCase() === muteName);
            if (!muteId) { handleProtocol.console('[GM] Jugador no encontrado.', '#FF4444', 0, 0, ws); break; }
            v.personajes[muteId].muted = new Date(Date.now() + MUTE_DURATION_MS);
            handleProtocol.console(`[GM] ${v.personajes[muteId].nameCharacter} ha sido silenciado por 10 minutos.`, '#E69500', 0, 0, ws);
          }
          break;

        case '/resetaciertos':
          // Reservado para futura implementación con base de datos
          break;

        case '/global':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            handleProtocol.consoleToAll(`[Servidor] ${nextText}`, '#E69500', 0, 0);
          }
          break;

        case '/salir': {
          const user = v.personajes[ws.id];
          if (v.salirTimers && v.salirTimers[ws.id]) {
            // use centralized helper
            const { cancelSalirTimer } = require('./timers');
            cancelSalirTimer(ws.id);
            handleProtocol.console('[Servidor] Desconexión cancelada.', '#AAAAAA', 0, 0, ws);
            break;
          }
          // Use centralized game.isSafeZone so map list stays in one place
          const enZonaSegura = game.isSafeZone(user.map, user.pos.x, user.pos.y);
          if (enZonaSegura) {
            handleProtocol.console('[Servidor] Desconectando...', '#AAAAAA', 0, 0, ws);
            game.closeForce(ws.id);
          } else {
            let segsRestantes = 10;
            handleProtocol.console(`[Servidor] Zona insegura. Saliendo en ${segsRestantes} segundos... No te muevas o se cancelará la desconexión.`, '#E69500', 0, 0, ws);
            const { startSalirTimer } = require('./timers');
            startSalirTimer(
              ws.id,
              (remaining: number) => { if (remaining > 0) handleProtocol.console(`[Servidor] Saliendo en ${remaining}...`, '#E69500', 0, 0, ws); },
              () => { if (v.personajes[ws.id]) game.closeForce(ws.id); },
              10,
            );
          }
          break;
        }

        case '/hogar': {
          const user = v.personajes[ws.id];
          if (!user) break;
          // If alive and near a Governor, set home
          if (!user.dead) {
            try { await game.setHomeFromGovernor(ws.id); } catch (err) { console.log(err); }
            break;
          }
          // If dead, start teleport to home
          try { game.startHogar(ws.id); } catch (err) { console.log(err); }
          break;
        }

        case '/unban':
          // Reservado para futura implementación con base de datos
          break;

        case '/banip':
          if (!game.existPjOrClose(ws)) return;
          if (v.personajes[ws.id].privileges == 1) {
            const name = nextText;
            for (const i in v.personajes) {
              if (v.personajes[i].nameCharacter.toLowerCase() == name.toLowerCase()) {
                const ip = v.clients[i]?._socket?.remoteAddress;
                handleProtocol.console(`[INFO] Has baneado de IP al usuario ${name} | IP: ${ip}`, '#E69500', 0, 0, ws);
                handleProtocol.error('Has sido baneado del servidor.', v.clients[i]);
                break;
              }
            }
          }
          break;

        case '/ira':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            const iraName = nextText.trim().toLowerCase();
            if (!iraName) { handleProtocol.console('[GM] Sintaxis: /ira NICK', '#FF4444', 0, 0, ws); break; }
            const iraId = findOnlinePlayerIdByName(iraName);
            if (!iraId) { handleProtocol.console('[GM] Jugador no encontrado.', '#FF4444', 0, 0, ws); break; }
            const iraTarget = v.personajes[iraId];
            game.telep(ws, iraTarget.map, iraTarget.pos.x, iraTarget.pos.y);
          }
          break;

        case '/summon':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            const summonName = nextText.trim().toLowerCase();
            if (!summonName) { handleProtocol.console('[GM] Sintaxis: /summon NICK', '#FF4444', 0, 0, ws); break; }
            const summonId = findOnlinePlayerIdByName(summonName);
            if (!summonId) { handleProtocol.console('[GM] Jugador no encontrado.', '#FF4444', 0, 0, ws); break; }
            const gmPj = v.personajes[ws.id];
            game.telep(v.clients[summonId], gmPj.map, gmPj.pos.x, gmPj.pos.y);
          }
          break;

        case '/where':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            const whereName = nextText.trim().toLowerCase();
            if (!whereName) { handleProtocol.console('[GM] Sintaxis: /where NICK', '#FF4444', 0, 0, ws); break; }
            const whereId = Object.keys(v.personajes).find(i => !v.personajes[i].isNpc && v.personajes[i].nameCharacter?.toLowerCase() === whereName);
            if (!whereId) { handleProtocol.console('[GM] Jugador no encontrado.', '#FF4444', 0, 0, ws); break; }
            const whereTarget = v.personajes[whereId];
            handleProtocol.console(
              `[GM] ${whereTarget.nameCharacter} → Mapa: ${whereTarget.map}  X: ${whereTarget.pos.x}  Y: ${whereTarget.pos.y}`,
              '#E69500', 0, 0, ws
            );
          }
          break;

        case '/ip':
          if (v.personajes[ws.id].privileges == 1) {
            const ipName = nextText.trim().toLowerCase();
            if (!ipName) { handleProtocol.console('[GM] Sintaxis: /ip NICK', '#FF4444', 0, 0, ws); break; }
            const ipId = Object.keys(v.personajes).find(i => !v.personajes[i].isNpc && v.personajes[i].nameCharacter?.toLowerCase() === ipName);
            if (!ipId) { handleProtocol.console('[GM] Jugador no encontrado.', '#FF4444', 0, 0, ws); break; }
            const ip = v.clients[ipId]?._socket?.remoteAddress ?? 'desconocida';
            handleProtocol.console(`[GM] IP de ${v.personajes[ipId].nameCharacter}: ${ip}`, '#E69500', 0, 0, ws);
          }
          break;

        case '/revive':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            const reviveName = nextText.trim().toLowerCase();
            if (!reviveName) { handleProtocol.console('[GM] Sintaxis: /revive NICK', '#FF4444', 0, 0, ws); break; }
            const reviveId = Object.keys(v.personajes).find(i => !v.personajes[i].isNpc && v.personajes[i].nameCharacter?.toLowerCase() === reviveName);
            if (!reviveId) { handleProtocol.console('[GM] Jugador no encontrado.', '#FF4444', 0, 0, ws); break; }
            game.revivirUsuario(reviveId);
          }
          break;

        case '/kill':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            const killName = nextText.trim().toLowerCase();
            if (!killName) { handleProtocol.console('[GM] Sintaxis: /kill NICK', '#FF4444', 0, 0, ws); break; }
            const killId = Object.keys(v.personajes).find(i => !v.personajes[i].isNpc && v.personajes[i].nameCharacter?.toLowerCase() === killName);
            if (!killId) { handleProtocol.console('[GM] Jugador no encontrado.', '#FF4444', 0, 0, ws); break; }
            game.putBodyAndHeadDead(killId);
          }
          break;

        case '/jail': {
          const JAIL_MAP = 34;
          const JAIL_X = 50;
          const JAIL_Y = 50;
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            const jailName = nextText.trim().toLowerCase();
            if (!jailName) { handleProtocol.console('[GM] Sintaxis: /jail NICK', '#FF4444', 0, 0, ws); break; }
            const jailId = Object.keys(v.personajes).find(i => !v.personajes[i].isNpc && v.personajes[i].nameCharacter?.toLowerCase() === jailName);
            if (!jailId) { handleProtocol.console('[GM] Jugador no encontrado.', '#FF4444', 0, 0, ws); break; }
            game.telep(v.clients[jailId], JAIL_MAP, JAIL_X, JAIL_Y);
          }
          break;
        }

        case '/unmute':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            const unmuteName = nextText.trim().toLowerCase();
            if (!unmuteName) { handleProtocol.console('[GM] Sintaxis: /unmute NICK', '#FF4444', 0, 0, ws); break; }
            const unmuteId = Object.keys(v.personajes).find(i => !v.personajes[i].isNpc && v.personajes[i].nameCharacter?.toLowerCase() === unmuteName);
            if (!unmuteId) { handleProtocol.console('[GM] Jugador no encontrado.', '#FF4444', 0, 0, ws); break; }
            v.personajes[unmuteId].muted = new Date(0);
            handleProtocol.console(`[GM] ${v.personajes[unmuteId].nameCharacter} ya puede hablar nuevamente.`, '#E69500', 0, 0, ws);
          }
          break;

        case '/ban':
          if (v.personajes[ws.id].privileges == 1) {
            const banName = nextText.trim().toLowerCase();
            if (!banName) { handleProtocol.console('[GM] Sintaxis: /ban NICK', '#FF4444', 0, 0, ws); break; }
            let banFound = false;
            for (const i in v.personajes) {
              if (!v.personajes[i].isNpc && v.personajes[i].nameCharacter?.toLowerCase() === banName) {
                handleProtocol.error('Has sido baneado del servidor.', v.clients[i]);
                handleProtocol.console(`[GM] ${v.personajes[i].nameCharacter} ha sido baneado.`, '#E69500', 0, 0, ws);
                banFound = true;
                break;
              }
            }
            if (!banFound) handleProtocol.console('[GM] Jugador no encontrado.', '#FF4444', 0, 0, ws);
          }
          break;

        case '/gmsg':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            if (nextText.trim()) {
              handleProtocol.consoleToAll(`[GM] ${nextText}`, '#419900', 1, 0);
            }
          }
          break;

        case '/alert':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            if (nextText.trim()) {
              handleProtocol.consoleToAll(`⚠ ${nextText}`, '#FF4444', 1, 0);
            }
          }
          break;

        case '/invisible':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            v.personajes[ws.id].invisible = 1;
            handleProtocol.invisible(1, ws);
          }
          break;

        case '/visible':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            v.personajes[ws.id].invisible = 0;
            handleProtocol.invisible(0, ws);
          }
          break;

        case '/oro':
          if (v.personajes[ws.id].privileges == 1 || v.personajes[ws.id].privileges == 2) {
            const txt = nextText.trim();
            if (!txt) { handleProtocol.console('[GM] Sintaxis: /oro NICK CANTIDAD', '#FF4444', 0, 0, ws); break; }
            const lastSpace = txt.lastIndexOf(' ');
            if (lastSpace <= 0) { handleProtocol.console('[GM] Sintaxis: /oro NICK CANTIDAD', '#FF4444', 0, 0, ws); break; }
            const oroNick = txt.slice(0, lastSpace).trim();
            const oroCant = parseInt(txt.slice(lastSpace + 1), 10);
            if (!oroNick || isNaN(oroCant) || oroCant <= 0) { handleProtocol.console('[GM] Sintaxis: /oro NICK CANTIDAD', '#FF4444', 0, 0, ws); break; }
            const oroId = (findOnlinePlayerIdByName as any)(oroNick) as string | undefined;
            if (!oroId) { handleProtocol.console('[GM] Jugador no encontrado.', '#FF4444', 0, 0, ws); break; }
            v.personajes[oroId].gold = (v.personajes[oroId].gold || 0) + oroCant;
            handleProtocol.actGold(v.personajes[oroId].gold, v.clients[oroId]);
            handleProtocol.console(`[GM] ${oroCant} de oro entregado a ${v.personajes[oroId].nameCharacter}.`, '#E69500', 0, 0, ws);
          }
          break;

        case '/item':
          if (v.personajes[ws.id].privileges == 1) {
            const itemParts = nextText.split(' ');
            const itemId = parseInt(itemParts[0] ?? '', 10);
            const itemCant = parseInt(itemParts[1] ?? '1', 10);
            if (isNaN(itemId) || itemId <= 0) {
              handleProtocol.console('[GM] Sintaxis: /item ITEM_ID [CANTIDAD]', '#FF4444', 0, 0, ws);
              break;
            }
            game.putItemToInv(ws.id, itemId, isNaN(itemCant) || itemCant <= 0 ? 1 : itemCant);
          }
          break;

        // Command '/dm' removed — use '/w' instead.

        case '/w': {
          // Allow players and GMs to whisper to another player.
          const wParts = nextText.split(' ');
          const wNick = wParts[0]?.trim();
          const wMsg = wParts.slice(1).join(' ').trim();
          if (!wNick || !wMsg) {
            handleProtocol.console('Sintaxis: /w NICK MENSAJE', '#FF4444', 0, 0, ws);
            break;
          }
          const wId = findOnlinePlayerIdByName(wNick);
          const formatted = `${v.personajes[ws.id].nameCharacter}: ${wMsg}`;
          // If target is online, send and store in both inboxes
          if (wId) {
            // store for receiver
            const target = v.personajes[wId];
            if (target) {
              (target.privados = target.privados || []).push({ fromId: ws.id, fromName: v.personajes[ws.id].nameCharacter, toId: wId, text: wMsg, ts: +Date.now() });
              if ((target.privados as any).length > 100) (target.privados as any).shift();
            }
            // store for sender
            const sender = v.personajes[ws.id];
            if (sender) {
              (sender.privados = sender.privados || []).push({ fromId: ws.id, fromName: v.personajes[ws.id].nameCharacter, toId: wId, text: wMsg, ts: +Date.now() });
              if ((sender.privados as any).length > 100) (sender.privados as any).shift();
            }
            // remember last recipient for sender
            try { v.personajes[ws.id].lastPrivateRecipientId = wId; v.personajes[ws.id].lastPrivateRecipientName = v.personajes[wId].nameCharacter; } catch (e) { }
            handleProtocol.console(formatted, '#F9B64C', 0, 0, ws, true);
            handleProtocol.console(formatted, '#F9B64C', 0, 0, v.clients[wId], true);
            // Emit overhead dialog to both sender and recipient with background (noBackground = 0)
            try {
              handleProtocol.dialog(ws.id, wMsg, v.personajes[ws.id].nameCharacter, '#F9B64C', 1, v.clients[wId]);
            } catch (e) { }
            try {
              handleProtocol.dialog(ws.id, wMsg, v.personajes[ws.id].nameCharacter, '#F9B64C', 1, ws);
            } catch (e) { }
          } else {
            // Target offline: try to find by name among all characters to store for delivery
            const normalizedTarget = normalize(wNick);
            const anyId = Object.keys(v.personajes).find(i => {
              const pj = v.personajes[i];
              if (!pj || pj.isNpc) return false;
              const n = normalize(pj.nameCharacter || '');
              return n === normalizedTarget;
            });
            if (!anyId) {
              handleProtocol.console('Jugador no encontrado.', '#FF4444', 0, 0, ws);
              break;
            }
            const target = v.personajes[anyId];
            (target.privados = target.privados || []).push({ fromId: ws.id, fromName: v.personajes[ws.id].nameCharacter, toId: anyId, text: wMsg, ts: +Date.now() });
            if ((target.privados as any).length > 100) (target.privados as any).shift();
            // Echo to sender so they see the message immediately
            const sender = v.personajes[ws.id];
            if (sender) {
              (sender.privados = sender.privados || []).push({ fromId: ws.id, fromName: v.personajes[ws.id].nameCharacter, toId: anyId, text: wMsg, ts: +Date.now() });
              if ((sender.privados as any).length > 100) (sender.privados as any).shift();
            }
            // remember last recipient for sender (offline target)
            try { v.personajes[ws.id].lastPrivateRecipientId = anyId; v.personajes[ws.id].lastPrivateRecipientName = v.personajes[anyId].nameCharacter; } catch (e) { }
            handleProtocol.console(formatted, '#F9B64C', 0, 0, ws, true);
          }
          break;
        }

        case '/spawn':
          if (v.personajes[ws.id].privileges == 1) {
            const npcId = parseInt(nextText.trim(), 10);
            if (isNaN(npcId) || npcId <= 0) {
              handleProtocol.console('[GM] Sintaxis: /spawn NPC_ID', '#FF4444', 0, 0, ws);
              break;
            }
            const spawnPj = v.personajes[ws.id];
            spawnNpcAt(npcId, spawnPj.map, spawnPj.pos.x, spawnPj.pos.y);
          }
          break;

        case '/debug': {
          const pjDbg = v.personajes[ws.id];
          pjDbg.debug = !pjDbg.debug;
          handleProtocol.console(`[DBG] Debug de colisiones ${pjDbg.debug ? 'ACTIVADO' : 'DESACTIVADO'}. Usa F3 en el cliente para el overlay visual.`, '#00ffff', 0, 0, ws);
          break;
        }
      }
    } catch (err) { funct.dumpError(err); }
  }
}

const command = new Command();
export default command;
module.exports = command;
