/**
 * npcs.ts — Lógica de NPCs (AI, movimiento, combate, drops)
 * Migrado desde npcs.js
 */
import { vars } from './vars';
import * as funct from './functions';
import { generateRute } from './pathfinding';

// Lazy requires para evitar dependencias circulares
// Robust lazy loader to handle circular requires
function makeLazy(path: string) {
  let cached: any = null;
  return function getModule() {
    if (cached) return cached;
    try { cached = require(path); return cached; }
    catch (err) {
      try { cached = require(path + '.ts'); return cached; } catch {}
      try { cached = require(path + '.js'); return cached; } catch {}
      cached = new Proxy({}, {
        get(_target, prop) { try { const mod = require(path); return mod[prop as any]; } catch { return () => {}; } },
        apply() { return undefined; }
      });
      return cached;
    }
  };
}

const getSocket = makeLazy('./socket');
const getGame = makeLazy('./game');
const getHandleProtocol = makeLazy('./handleProtocol');

class Npcs {
  createNpc() {
    const now = +Date.now();
    return {
      id: '' as string | number,
      nameCharacter: '',
      idClase: 1,
      idHead: 0,
      idHelmet: 0,
      idWeapon: 0,
      idBody: 0,
      idShield: 0,
      npcType: 0,
      hp: 0,
      maxHp: 0,
      minHp: 0,
      minHit: 0,
      maxHit: 0,
      def: 0,
      poderAtaque: 0,
      poderEvasion: 0,
      movement: 1,
      color: 'white',
      map: 0,
      pos: { x: 0, y: 0 },
      gold: 0,
      heading: 2,
      moveOffsetX: 0,
      moveOffsetY: 0,
      inmovilizado: 0,
      paralizado: 0,
      fxId: 0,
      frameFxCounter: 0,
      zonaSegura: 0,
      exp: 0,
      isNpc: true,
      drop: [] as any[],
      rute: [] as [number, number][],
      clan: '',
      // Initialize cooldowns to current time instead of 0 to prevent immediate attacks
      cooldownAtaque: now,
      cooldownParalizado: now,
      cooldownSpell: now,
      spells: [] as number[],
      aguaValida: 0,
      desc: '',
      stuckTicks: 0,
      toPos: { x: 0, y: 0 } as { x: number; y: number } | undefined,
    };
  }

  muereNpc(idNpc: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const socket = getSocket();
      const game = getGame();
      const npc = vars.npcs[idNpc] as any;

      vars.mapData[npc.map][npc.pos.y][npc.pos.x].id = 0;

      for (const indexNpc in vars.areaNpc[idNpc]) {
        handleProtocol.deleteCharacter(idNpc, vars.clients[(vars.areaNpc[idNpc] as any[])[indexNpc as any]]);
      }

      this.loopArea(idNpc, (target: any) => {
        handleProtocol.deleteCharacter(idNpc, vars.clients[target.id]);
      });

      vars.areaNpc[idNpc] = [];

      const posNewNpc = game.respawnNpc(npc.map, npc.aguaValida);
      if (posNewNpc.posNewX === -1 || posNewNpc.posNewY === -1) {
        // Track retry attempts to prevent infinite loop
        if (!npc.respawnRetries) npc.respawnRetries = 0;
        npc.respawnRetries++;

        if (npc.respawnRetries >= 10) {
          console.error(`[NPC] ${npc.nameCharacter} (${idNpc}) failed to respawn after 10 attempts on map ${npc.map}. Removing NPC.`);
          delete vars.npcs[idNpc];
          delete vars.areaNpc[idNpc];
          return;
        }

        console.warn(`[NPC] ${npc.nameCharacter} respawn attempt ${npc.respawnRetries}/10 failed, retrying in 5s...`);
        setTimeout(() => this.muereNpc(idNpc), 5000);
        return;
      }

      // Reset retry counter on successful respawn
      npc.respawnRetries = 0;
      npc.pos.x = posNewNpc.posNewX;
      npc.pos.y = posNewNpc.posNewY;
      npc.cooldownAtaque = +Date.now() + 2000;
      npc.hp = npc.maxHp;
      npc.cooldownParalizado = +Date.now(); // Initialize to current time instead of 0
      npc.inmovilizado = 0;
      npc.paralizado = 0;

      vars.mapData[npc.map][npc.pos.y][npc.pos.x].id = idNpc;

      this.loopArea(idNpc, (target: any) => {
        if (vars.areaNpc[idNpc].indexOf(target.id) < 0) {
          vars.areaNpc[idNpc].push(target.id);
          handleProtocol.sendNpc(npc);
          socket.send(vars.clients[target.id]);
        }
      });
    } catch (err) { funct.dumpError(err); }
  }

  findDirection(posNpc: { x: number; y: number }, posUser: { x: number; y: number }): number {
    try {
      const v = vars as any;
      const X = Math.sign(posNpc.x - posUser.x);
      const Y = Math.sign(posNpc.y - posUser.y);

      // For diagonals, prioritize the axis with greater distance
      if (X !== 0 && Y !== 0) {
        const absX = Math.abs(posNpc.x - posUser.x);
        const absY = Math.abs(posNpc.y - posUser.y);

        // Prioritize Y-axis if equal or greater
        if (absY >= absX) {
          return Y === 1 ? v.direcciones.up : v.direcciones.down;
        } else {
          return X === 1 ? v.direcciones.left : v.direcciones.right;
        }
      }

      // Cardinal directions
      if (X == 0 && Y == -1) return v.direcciones.down;
      if (X == 0 && Y == 1) return v.direcciones.up;
      if (X == 1 && Y == 0) return v.direcciones.left;
      if (X == -1 && Y == 0) return v.direcciones.right;
      return 0;
    } catch (err) { funct.dumpError(err); return 0; }
  }

  findDirectionBlock(direction: number): number {
    const v = vars as any;
    if (v.direcciones.up == direction || v.direcciones.down == direction) {
      return funct.randomIntFromInterval(v.direcciones.right, v.direcciones.left);
    }
    return funct.randomIntFromInterval(v.direcciones.up, v.direcciones.down);
  }

  isUserAttackable(idUser: string, idNpc: string): boolean {
    try {
      const user = vars.personajes[idUser] as any;
      const npc = vars.npcs[idNpc] as any;
      const v = vars as any;
      // Bloquear ataque a NPCs vendedores/civiles
      const npcTypesNoAtacables = [v.npcType.sacerdote, v.npcType.banquero, v.npcType.noble, v.npcType.comerciante, v.npcType.entrenador, v.npcType.timbero, v.npcType.gobernador];
      if (npcTypesNoAtacables.includes(npc.npcType)) return false;
      // Bloquear ataque a cualquier NPC en zona segura salvo bichos hostiles (comun, dragon)
      const cell = v.mapa[npc.map]?.[npc.pos.y]?.[npc.pos.x];
      if (cell?.trigger === 6 && ![v.npcType.comun, v.npcType.dragon].includes(npc.npcType)) return false;
      // Bloquear ataque a NPCs no agresivos en mapas protegidos (Banderbill, Arkhein, Esperanza)
      if ((v.protectedMapIds || []).includes(Number(npc.map)) && (npc.movement !== 3)) return false;
      const x = user.pos.x - npc.pos.x;
      const y = user.pos.y - npc.pos.y;
      return (x == 0 && y == 1) || (x == -1 && y == 0) || (x == 0 && y == -1) || (x == 1 && y == 0);
    } catch (err) { funct.dumpError(err); return false; }
  }

  npcAttackUser(idNpc: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const game = getGame();
      const v = vars as any;
      const idUser = v.areaNpc[idNpc][0] as string;
      const user = v.personajes[idUser] as any;

      if (!user) {
        const index = v.areaNpc[idNpc].indexOf(idUser);
        if (index > -1) v.areaNpc[idNpc].splice(index, 1);
        return;
      }

      const npc = v.npcs[idNpc] as any;
      if (!npc) return;

      // Validate positions exist before using them
      if (!user.pos || !npc.pos) {
        console.warn(`[NPC] Invalid position data for NPC ${idNpc} or user ${idUser}`);
        return;
      }

      if (npc.map != user.map) {
        const index = v.areaNpc[idNpc].indexOf(idUser);
        if (index > -1) v.areaNpc[idNpc].splice(index, 1);
        // Clear pathfinding route when target is on different map
        if (npc.rute) npc.rute = [];
        return;
      }

      if (user.hp <= 0 || user.invisible) {
        const index = v.areaNpc[idNpc].indexOf(idUser);
        if (index > -1) v.areaNpc[idNpc].splice(index, 1);
        // Clear pathfinding route when target becomes invalid
        if (npc.rute) npc.rute = [];
        return;
      }

      if (+Date.now() - npc.cooldownParalizado < v.cooldownParalisisNpc) return;
      if (npc.paralizado) npc.paralizado = 0;
      if (npc.inmovilizado) npc.inmovilizado = 0;

      // Spell casting antes de melee — solo si está a rango (máx 6 tiles)
      // Validate positions before calculating distance
      const spellDist = Math.max(Math.abs(user.pos.x - npc.pos.x), Math.abs(user.pos.y - npc.pos.y));
      if (npc.spells && npc.spells.length > 0 && spellDist <= 6 && +Date.now() > npc.cooldownSpell && funct.randomIntFromInterval(1, 3) === 1) {
        const spellId = npc.spells[Math.floor(Math.random() * npc.spells.length)];
        npc.cooldownSpell = +Date.now() + v.cooldownSpellNpc;
        this.npcSpellUser(idNpc, idUser, spellId);
        return;
      }

      if (!this.isUserAttackable(idUser, idNpc)) {
        const direction = this.findDirection(npc.pos, user.pos) || npc.heading;
        const prevX = npc.pos.x, prevY = npc.pos.y;
        this.moveNpc(idNpc, direction);
        if (npc.pos.x === prevX && npc.pos.y === prevY) {
          npc.stuckTicks = (npc.stuckTicks || 0) + 1;
          // Increased threshold to 5 ticks (3 seconds) to reduce false positives
          if (npc.stuckTicks >= 5) {
            const allDirs = [v.direcciones.up, v.direcciones.down, v.direcciones.left, v.direcciones.right];
            // Shuffle directions for random unstuck attempt
            for (let si = allDirs.length - 1; si > 0; si--) {
              const sj = Math.floor(Math.random() * (si + 1));
              [allDirs[si], allDirs[sj]] = [allDirs[sj], allDirs[si]];
            }
            for (const dir of allDirs) {
              if (dir !== direction) {
                const testPos = this.posMovement(dir, idNpc);
                if (game.legalPos(testPos.x, testPos.y, npc.map, npc.aguaValida)) {
                  this.moveNpc(idNpc, dir);
                  npc.stuckTicks = 0;
                  break;
                }
              }
            }
          }
        } else { npc.stuckTicks = 0; }
      } else {
        if (+Date.now() - npc.cooldownAtaque < v.cooldownAtaqueNpc) return;

        const directionNpc = this.findDirection(npc.pos, user.pos);
        if (directionNpc != npc.heading) {
          npc.heading = directionNpc;
          this.loopArea(idNpc, (client: any) => {
            handleProtocol.changeHeading(idNpc, npc.heading, v.clients[client.id]);
          });
        }
        npc.cooldownAtaque = +Date.now();

        let userEvasion = game.poderEvasion(idUser);
        const poderEvasionEscudo = game.poderEvasionEscudo(idUser);
        if (user.idItemShield) userEvasion += poderEvasionEscudo;
        const probExito = Math.max(10, Math.min(90, 50 + ((npc.poderAtaque - userEvasion) * 0.4)));
        const npcImpacto = funct.randomIntFromInterval(1, 100) <= probExito;
        let dmg: number | string = 0;

        if (npcImpacto) {
          dmg = Math.floor(funct.randomIntFromInterval(npc.minHit || 1, npc.maxHit || 1));
          const lugarCuerpo = funct.randomIntFromInterval(v.partesCuerpo.cabeza, v.partesCuerpo.torso);
          let absorbeDmg = 0;

          if (lugarCuerpo == v.partesCuerpo.cabeza) {
            if (user.idItemHelmet) {
              const itemHelmet = v.datObj[user.inv[user.idItemHelmet].idItem];
              absorbeDmg = funct.randomIntFromInterval(itemHelmet.minDef, itemHelmet.maxDef);
            }
          } else {
            let minDef = 0, maxDef = 0;
            if (user.idItemBody) { const ib = v.datObj[user.inv[user.idItemBody].idItem]; minDef = ib.minDef; maxDef = ib.maxDef; }
            if (user.idItemShield) { const is = v.datObj[user.inv[user.idItemShield].idItem]; minDef += is.minDef; maxDef += is.maxDef; }
            if (maxDef > 0) absorbeDmg = funct.randomIntFromInterval(minDef, maxDef);
          }

          dmg -= absorbeDmg;
          if (dmg < 1) dmg = 1;
          user.hp -= dmg;
          handleProtocol.updateHP(user.hp, v.clients[idUser]);

          // Cancel /salir timer if user takes damage
          if (v.salirTimers?.[idUser]) {
            const { cancelSalirTimer } = require('./timers');
            cancelSalirTimer(idUser);
            handleProtocol.console('[Servidor] El proceso de salida fue cancelado por recibir daño.', '#FF4444', 0, 0, v.clients[idUser]);
          }

          const bodyPartMsg: Record<number, string> = {
            [v.partesCuerpo.cabeza]: 'la cabeza',
            [v.partesCuerpo.piernaIzquierda]: 'la pierna izquierda',
            [v.partesCuerpo.piernaDerecha]: 'la pierna derecha',
            [v.partesCuerpo.brazoDerecho]: 'el brazo derecho',
            [v.partesCuerpo.brazoIzquierdo]: 'el brazo izquierdo',
            [v.partesCuerpo.torso]: 'el torso',
          };
          handleProtocol.console(`${npc.nameCharacter} te ha pegado en ${bodyPartMsg[lugarCuerpo] ?? 'el cuerpo'} por ${dmg}`, 'red', 1, 0, v.clients[idUser]);

          // Skills: deshabilitado subirSkillAuto

          if (user.hp <= 0) {
            if (user.privileges === 1 || user.privileges === 2) {
              user.hp = 9999;
              handleProtocol.updateHP(user.hp, v.clients[idUser]);
            } else {
              this.deleteUserToAllNpcs(idUser);
              user.hp = 0;
              handleProtocol.updateHP(user.hp, v.clients[idUser]);
              game.putBodyAndHeadDead(idUser);
              if (!user.navegando) game.tirarItemsUser(idUser);
              handleProtocol.console(`${npc.nameCharacter} te ha matado.`, 'red', 1, 0, v.clients[idUser]);
            }
          }
        } else {
          let rechazo = false;
          if (user.idItemShield) {
            const skillDefensa = game.getSkillDefensa(idUser);
            const skillTC = game.getSkillTacticasCombate(idUser);
            if (skillDefensa + skillTC > 0) {
              const probRechazo = Math.max(10, Math.min(90, 100 * skillDefensa / (skillDefensa + skillTC)));
              rechazo = funct.randomIntFromInterval(1, 100) <= probRechazo;
            }
          }
          dmg = '¡Fallas!';
          if (rechazo) {
            handleProtocol.console('¡Has bloqueado el golpe con el escudo!', 'red', 1, 0, v.clients[idUser]);
            // game.subirSkillAuto deshabilitado
          } else {
            handleProtocol.console(`${npc.nameCharacter} ha fallado un golpe.`, 'red', 1, 0, v.clients[idUser]);
          }
        }

        this.loopArea(idNpc, (target: any) => {
          handleProtocol.dialog(idNpc, String(dmg), '', 'red', 0, v.clients[target.id]);
        });

        if (user.meditar) {
          user.meditar = false;
          handleProtocol.console('Terminas de meditar.', 'white', 0, 0, v.clients[idUser]);
          game.loopArea(v.clients[idUser], (client: any) => {
            if (!client.isNpc) handleProtocol.animFX(idUser, 0, v.clients[client.id]);
          });
        }
      }
    } catch (err) { funct.dumpError(err); }
  }

  posMovement(heading: number, idNpc: string): { x: number; y: number } {
    try {
      const npc = vars.npcs[idNpc] as any;
      const v = vars as any;
      let newX = 0, newY = 0;
      if (heading == v.direcciones.right) newX = 1;
      else if (heading == v.direcciones.left) newX = -1;
      else if (heading == v.direcciones.down) newY = 1;
      else if (heading == v.direcciones.up) newY = -1;
      return { x: npc.pos.x + newX, y: npc.pos.y + newY };
    } catch (err) { funct.dumpError(err); return { x: 0, y: 0 }; }
  }

  moveNpc(idNpc: string, heading: number) {
    try {
      const game = getGame();
      const npc = vars.npcs[idNpc] as any;
      const oldX = npc.pos.x, oldY = npc.pos.y;
      const pos = this.posMovement(heading, idNpc);
      npc.heading = heading;
      (vars as any).oldHeading = heading;
      if (!game.legalPos(pos.x, pos.y, npc.map, npc.aguaValida)) return;
      vars.mapData[npc.map][oldY][oldX].id = 0;
      vars.mapData[npc.map][pos.y][pos.x].id = idNpc;
      npc.pos.x = pos.x;
      npc.pos.y = pos.y;
      this.npcToArea(idNpc, heading);
    } catch (err) { funct.dumpError(err); }
  }

  moveNpcByPos(idNpc: string, pos: { x: number; y: number }) {
    try {
      const npc = vars.npcs[idNpc] as any;
      const v = vars as any;
      const oldX = npc.pos.x, oldY = npc.pos.y;
      const newX = pos.x - oldX, newY = pos.y - oldY;
      let heading = 0;
      if (funct.sign(newX) == 1) heading = v.direcciones.right;
      else if (funct.sign(newX) == -1) heading = v.direcciones.left;
      else if (funct.sign(newY) == 1) heading = v.direcciones.down;
      else if (funct.sign(newY) == -1) heading = v.direcciones.up;
      npc.heading = heading;
      vars.mapData[npc.map][oldY][oldX].id = 0;
      vars.mapData[npc.map][pos.y][pos.x].id = idNpc;
      npc.pos.x = pos.x;
      npc.pos.y = pos.y;
      npc.rute.shift();
      this.npcToArea(idNpc, heading);
    } catch (err) { funct.dumpError(err); }
  }

  moveNpcToCoord(idNpc: string, coord: { x: number; y: number }, callback?: (pos: { x: number; y: number }) => void) {
    try {
      const npc = vars.npcs[idNpc] as any;
      const rute = generateRute(npc.map, npc.pos, coord);
      npc.rute = rute;
      npc.toPos = coord;
      if (callback && rute.length > 0) callback({ x: rute[0][0] + 1, y: rute[0][1] + 1 });
    } catch (err) { funct.dumpError(err); }
  }

  loopArea(idNpc: string, callback: (target: any) => void) {
    try {
      const npc = vars.npcs[idNpc] as any;
      const posXStart = npc.pos.x - 10, posYStart = npc.pos.y - 10;
      const posXEnd = npc.pos.x + 10, posYEnd = npc.pos.y + 10;
      for (let y = posYStart; y <= posYEnd; y++) {
        for (let x = posXStart; x <= posXEnd; x++) {
          if (x >= 1 && x <= 100 && y >= 1 && y <= 100) {
            const mapData = vars.mapData[npc.map]?.[y]?.[x];
            if (mapData?.id) {
              const target = vars.personajes[mapData.id];
              if (target) callback(target);
            }
          }
        }
      }
    } catch (err) { funct.dumpError(err); }
  }

  loopAreaPos(idMap: number, pos: { x: number; y: number }, callback: (target: any) => void) {
    try {
      for (let y = pos.y - 8; y <= pos.y + 8; y++) {
        for (let x = pos.x - 8; x <= pos.x + 8; x++) {
          if (x >= 1 && x <= 100 && y >= 1 && y <= 100) {
            const mapData = vars.mapData[idMap]?.[y]?.[x];
            if (mapData?.id) {
              const target = vars.personajes[mapData.id];
              if (target) callback(target);
            }
          }
        }
      }
    } catch (err) { funct.dumpError(err); }
  }

  npcToArea(idNpc: string, heading: number) {
    try {
      const handleProtocol = getHandleProtocol();
      const socket = getSocket();
      const npc = vars.npcs[idNpc] as any;
      const v = vars as any;

      // Send position update to ALL players who have seen this NPC (are in areaNpc).
      // Using areaNpc directly instead of loopArea (±10) because setNewAreas adds players
      // at up to ±15 — those outside ±10 would never receive actPosition, causing a
      // visible "jump" when the NPC finally enters loopArea range and a second sendNpc fires.
      for (const clientId of [...(v.areaNpc[idNpc] as string[])]) {
        if (v.clients[clientId]) {
          handleProtocol.actPosition(idNpc, npc.pos, v.clients[clientId]);
        }
      }

      const addEdge = (edgeX: number | null, edgeY: number | null, isRow: boolean, rangeStart: number, rangeEnd: number) => {
        for (let i = rangeStart; i <= rangeEnd; i++) {
          const cx = isRow ? i : edgeX!;
          const cy = isRow ? edgeY! : i;
          if (cx >= 1 && cy >= 1 && cx <= 100 && cy <= 100) {
            const mapData = v.mapData[npc.map][cy][cx];
            if (mapData?.id) {
              const newUserID = mapData.id;
              const target = v.personajes[newUserID];
              if (target && !target.oculto && v.areaNpc[idNpc] && v.areaNpc[idNpc].indexOf(newUserID) < 0) {
                v.areaNpc[idNpc].push(newUserID);
                handleProtocol.sendNpc(npc);
                socket.send(v.clients[newUserID]);
              }
            }
          }
        }
      };

      const removeEdge = (edgeX: number | null, edgeY: number | null, isRow: boolean, rangeStart: number, rangeEnd: number) => {
        for (let i = rangeStart; i <= rangeEnd; i++) {
          const cx = isRow ? i : edgeX!;
          const cy = isRow ? edgeY! : i;
          if (cx >= 1 && cy >= 1 && cx <= 100 && cy <= 100) {
            const mapData = v.mapData[npc.map][cy][cx];
            if (mapData?.id && v.personajes[mapData.id]) {
              const idx = v.areaNpc[idNpc]?.indexOf(mapData.id) ?? -1;
              if (idx > -1) {
                v.areaNpc[idNpc].splice(idx, 1);
                handleProtocol.deleteCharacter(idNpc, v.clients[mapData.id]);
              }
            }
          }
        }
      };

      if (heading == v.direcciones.right) {
        addEdge(npc.pos.x + 10, null, false, npc.pos.y - 10, npc.pos.y + 10);
        removeEdge(npc.pos.x - 11, null, false, npc.pos.y - 10, npc.pos.y + 10);
      } else if (heading == v.direcciones.left) {
        addEdge(npc.pos.x - 10, null, false, npc.pos.y - 10, npc.pos.y + 10);
        removeEdge(npc.pos.x + 11, null, false, npc.pos.y - 10, npc.pos.y + 10);
      } else if (heading == v.direcciones.down) {
        addEdge(null, npc.pos.y + 10, true, npc.pos.x - 10, npc.pos.x + 10);
        removeEdge(null, npc.pos.y - 11, true, npc.pos.x - 10, npc.pos.x + 10);
      } else if (heading == v.direcciones.up) {
        addEdge(null, npc.pos.y - 10, true, npc.pos.x - 10, npc.pos.x + 10);
        removeEdge(null, npc.pos.y + 11, true, npc.pos.x - 10, npc.pos.x + 10);
      }
    } catch (err) { funct.dumpError(err); }
  }

  deleteUserToAllNpcs(idUser: string) {
    try {
      const game = getGame();
      // Remove user from any npc area lists they may appear in (defensive)
      for (const nid in vars.areaNpc) {
        const arr = vars.areaNpc[nid] as any[];
        const idx = arr.indexOf(idUser);
        if (idx > -1) arr.splice(idx, 1);
      }
      // Also attempt the original localized loopArea removal for compatibility
      try {
        game.loopArea(vars.clients[idUser], (target: any) => {
          if (target.isNpc && vars.areaNpc[target.id]) {
            const index = vars.areaNpc[target.id].indexOf(idUser);
            if (index > -1) vars.areaNpc[target.id].splice(index, 1);
          }
        });
      } catch (e) { /* ignore */ }
    } catch (err) { funct.dumpError(err); }
  }

  npcSpellUser(idNpc: string, idUser: string, idSpell: number) {
    try {
      const handleProtocol = getHandleProtocol();
      const game = getGame();
      const v = vars as any;
      const npc = v.npcs[idNpc] as any;
      const user = v.personajes[idUser] as any;
      const datSpell = v.datSpell[idSpell] as any;
      if (!datSpell || !user || !npc) return;

      let dmg: number | string = 0;

      if (datSpell.paraliza) {
        user.paralizado = 1;
        user.cooldownParalizado = +Date.now();
        handleProtocol.inmo(idUser, 1, v.clients[idUser]);
        handleProtocol.console(`${npc.nameCharacter} te ha paralizado.`, 'red', 1, 0, v.clients[idUser]);
        dmg = 'Paraliza';
      } else if (datSpell.subeHp == 2) {
        dmg = funct.randomIntFromInterval(datSpell.minHp, datSpell.maxHp);
        if (user.idItemHelmet && user.inv[user.idItemHelmet]) {
          const helmData = v.datObj[user.inv[user.idItemHelmet].idItem];
          if (helmData?.minDefMag && helmData?.maxDefMag) {
            dmg -= funct.randomIntFromInterval(helmData.minDefMag, helmData.maxDefMag);
          }
        }
        if ((dmg as number) < 1) dmg = 1;
        user.hp -= dmg;
        handleProtocol.updateHP(user.hp, v.clients[idUser]);

        // Cancel /salir timer if user takes spell damage
        if (v.salirTimers?.[idUser]) {
          const { cancelSalirTimer } = require('./timers');
          cancelSalirTimer(idUser);
          handleProtocol.console('[Servidor] El proceso de salida fue cancelado por recibir daño.', '#FF4444', 0, 0, v.clients[idUser]);
        }

        if (datSpell.fxGrh) {
          this.loopArea(idNpc, (target: any) => {
            handleProtocol.animFX(idUser, datSpell.fxGrh, v.clients[target.id]);
          });
        }
        handleProtocol.console(`${npc.nameCharacter} te lanza ${datSpell.name} por ${dmg}.`, 'red', 1, 0, v.clients[idUser]);
        if (user.hp <= 0) {
          if (user.privileges === 1 || user.privileges === 2) {
            user.hp = 9999;
            handleProtocol.updateHP(user.hp, v.clients[idUser]);
          } else {
            this.deleteUserToAllNpcs(idUser);
            user.hp = 0;
            handleProtocol.updateHP(user.hp, v.clients[idUser]);
            game.putBodyAndHeadDead(idUser);
            if (!user.navegando) game.tirarItemsUser(idUser);
            handleProtocol.console(`${npc.nameCharacter} te ha matado.`, 'red', 1, 0, v.clients[idUser]);
          }
        }
      }

      this.loopArea(idNpc, (target: any) => {
        handleProtocol.dialog(idNpc, String(dmg), '', 'red', 0, v.clients[target.id]);
      });
    } catch (err) { funct.dumpError(err); }
  }

  tirarItems(idNpc: string, ws: any) {
    try {
      const handleProtocol = getHandleProtocol();
      const v = vars as any;
      const npc = v.npcs[idNpc] as any;
      const user = v.personajes[ws.id] as any;
      if (!npc.drop) return;

      let random = funct.randomIntFromInterval(1, 100);
      let cantDrop = 0;
      if (random <= 90) {
        cantDrop++;
        if (random <= 10) {
          cantDrop++;
          for (let i = 0; i < 3; i++) {
            random = funct.randomIntFromInterval(1, 100);
            if (random <= 10) cantDrop++;
            else break;
          }
        }
      }

      for (let i = 0; i < cantDrop; i++) {
        const item = npc.drop[i];
        if (item) {
          const datObj = v.datObj[item.item];
          if (datObj.objType == v.objType.dinero) {
            const goldGanado = item.cant * v.multiplicadorGold;
            user.gold += goldGanado;
            handleProtocol.console(`¡Has ganado ${goldGanado} monedas de oro!`, 'red', 1, 0, ws);
            handleProtocol.actGold(user.gold, ws);
          } else {
            this.tirarItemAlSuelo(item.item, item.cant, npc.map, npc.pos);
          }
        }
      }
    } catch (err) { funct.dumpError(err); }
  }

  tirarItemAlSuelo(idItem: number, cant: number, idMap: number, pos: { x: number; y: number }) {
    try {
      const handleProtocol = getHandleProtocol();
      const game = getGame();
      // Respect map-level noDrop flag: do not place items on the ground if set
      if ((vars as any).mapData[idMap]?.noDrop) return;
      const tmpPos = { x: pos.x, y: pos.y };
      let count = 0, level = 1;
      while (game.hayObjAndBlock(idMap, tmpPos)) {
        if (count === 0) { tmpPos.x = pos.x - level; tmpPos.y = pos.y - level; } else { tmpPos.x++; }
        const filas = 3 * level - (level - 1);
        if (count % filas === 0 && count !== 0) { tmpPos.y++; tmpPos.x = pos.x - level; }
        count++;
        if (count == filas * filas) { count = 0; level++; }
      }
      vars.mapa[idMap][tmpPos.y][tmpPos.x].objInfo = { objIndex: idItem, amount: cant };
      this.loopAreaPos(idMap, tmpPos, (target: any) => {
        handleProtocol.renderItem(idItem, idMap, tmpPos, vars.clients[target.id]);
      });
    } catch (err) { funct.dumpError(err); }
  }
}

const npcs = new Npcs();
export default npcs;
module.exports = npcs;
