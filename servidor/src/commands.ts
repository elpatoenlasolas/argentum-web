/**
 * commands.ts — Comandos de chat del servidor (GM, jugador, etc.)
 * Migrado desde commands.js
 */
import { vars } from './vars';
import * as funct from './functions';

function getGame() { return require('./game'); }
function getHandleProtocol() { return require('./handleProtocol'); }

class Command {
  async msg(msg: string, ws: any) {
    try {
      const game = getGame();
      const handleProtocol = getHandleProtocol();
      const v = vars as any;

      const searchSpace = msg.indexOf(' ');
      const commandText = searchSpace < 0 ? msg : msg.slice(0, searchSpace);
      const nextText = searchSpace < 0 ? '' : msg.slice(searchSpace + 1);

      if (!game.existPjOrClose(ws)) return;

      switch (commandText) {
        case '/online':
          handleProtocol.console(`Usuarios online: ${v.usuariosOnline}`, '#FFFFFF', 0, 0, ws);
          break;

        case '/darexp':
          if (v.personajes[ws.id].privileges == 1) {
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
            let numMap = parseInt(splitText[0]);
            let posX = parseInt(splitText[1]);
            let posY = parseInt(splitText[2]);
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
            let tpX = parseInt(splitTextXY[0]);
            let tpY = parseInt(splitTextXY[1]);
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
            await game.worldSave();
            console.log('[COMANDO] Reset');
          }
          break;

        case '/worldsave':
          if (v.personajes[ws.id].privileges == 1) {
            handleProtocol.consoleToAll('[Servidor] Guardando personajes.', '#E69500', 0, 0);
            await game.worldSave();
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
          // Reservado para futura implementación con base de datos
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
            clearInterval(v.salirTimers[ws.id].interval);
            clearTimeout(v.salirTimers[ws.id].timeout);
            delete v.salirTimers[ws.id];
            handleProtocol.console('[Servidor] Desconexión cancelada.', '#AAAAAA', 0, 0, ws);
            break;
          }
          const MAPAS_SEGUROS = new Set([1, 34, 256, 151, 150, 62, 64, 63, 60, 59, 61, 58, 66, 195, 196, 197, 156, 111, 112, 37, 167, 168, 264]);
          const tile = v.mapa[user.map]?.[user.pos.y]?.[user.pos.x];
          const enZonaSegura = MAPAS_SEGUROS.has(user.map) || (tile && tile.trigger == 6);
          if (enZonaSegura) {
            handleProtocol.console('[Servidor] Desconectando...', '#AAAAAA', 0, 0, ws);
            game.closeForce(ws.id);
          } else {
            let segsRestantes = 10;
            handleProtocol.console(`[Servidor] Zona insegura. Saliendo en ${segsRestantes} segundos... No te muevas o se cancelará la desconexión.`, '#E69500', 0, 0, ws);
            const interval = setInterval(() => {
              if (!v.personajes[ws.id] || !v.salirTimers[ws.id]) { clearInterval(interval); return; }
              segsRestantes--;
              if (segsRestantes > 0) handleProtocol.console(`[Servidor] Saliendo en ${segsRestantes}...`, '#E69500', 0, 0, ws);
            }, 1000);
            const timeout = setTimeout(() => {
              if (!v.salirTimers[ws.id]) return;
              delete v.salirTimers[ws.id];
              if (v.personajes[ws.id]) game.closeForce(ws.id);
            }, 10000);
            if (!v.salirTimers) v.salirTimers = {};
            v.salirTimers[ws.id] = { interval, timeout };
          }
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
      }
    } catch (err) { funct.dumpError(err); }
  }
}

const command = new Command();
export default command;
module.exports = command;
