// ...imports y helpers...
import { vars } from './vars';
import * as funct from './functions';
import { CharacterService } from './db/CharacterService';
import type WebSocket from 'ws';
import { ITEMS_HACHA, ITEMS_PIQUETE, ITEMS_CANYA } from './vars';
import type { SkillKey } from './vars';
import { computeStartingStats, RAZA_BASE_STATS, RAZA_BUFF_INCREMENT } from './characterBalance';

const characterService = new CharacterService();

// Robust lazy loader to handle circular requires in tests/runtime
function makeLazy(path: string) {
  let cached: any = null;
  return function getModule() {
    if (cached) return cached;
    try { cached = require(path); return cached; }
    catch (err) {
      try { cached = require(path + '.ts'); return cached; } catch {}
      try { cached = require(path + '.js'); return cached; } catch {}
      cached = new Proxy({}, {
        get(_target, prop) {
          try { const mod = require(path); return mod[prop as any]; } catch { return () => {}; }
        },
        apply() { return undefined; }
      });
      return cached;
    }
  };
}

const getSocket = makeLazy('./socket');
const getHandleProtocol = makeLazy('./handleProtocol');

// Cancela el timer de /salir si el personaje recibe daño
function cancelarSalir(idUser: string) {
  const { cancelSalirTimer } = require('./timers');
  const cancelled = cancelSalirTimer(idUser);
  if (cancelled) {
    getHandleProtocol().console('[Servidor] El proceso de salida fue cancelado.', '#FF4444', 0, 0, vars.clients[idUser]);
  }
}

function sorter(a: number, b: number) { return a - b; }

class Game {
  private MAPAS_SEGUROS = new Set([1,34,256,151,150,62,64,63,60,59,61,58,66,195,196,197,156,111,112,37,167,168,264,286]);

  isSafeZone(map: number, x: number, y: number) {
    try {
      // Use mapData (loaded state) instead of mapa (raw data) for consistency
      const tile = vars.mapData?.[map]?.[y]?.[x];
      // Check if entire map is safe zone OR specific tile has safe zone trigger
      return this.MAPAS_SEGUROS.has(map) || (!!tile && (tile as any).trigger === 6);
    } catch (err) { return false; }
  }
  // Helper para guardar un solo personaje
  async saveOneCharacter(idUser: string) {
    try {
      const user = vars.personajes[idUser] as any;
      // Ensure idLast* defaults are populated safely before other operations
      try {
        const parseEquipEarly = (v: any) => {
          if (v === null || typeof v === 'undefined') return 0;
          if (typeof v === 'number') return v;
          const n = Number(v);
          return Number.isNaN(n) ? 0 : n;
        };
        if (typeof user.idLastHead === 'undefined') user.idLastHead = parseEquipEarly(user.idHead);
        if (typeof user.idLastBody === 'undefined') user.idLastBody = parseEquipEarly(user.idBody);
        if (typeof user.idLastHelmet === 'undefined') user.idLastHelmet = parseEquipEarly(user.idHelmet);
        if (typeof user.idLastWeapon === 'undefined') user.idLastWeapon = parseEquipEarly(user.idWeapon);
        if (typeof user.idLastShield === 'undefined') user.idLastShield = parseEquipEarly(user.idShield);
      } catch (e) { /* swallow */ }
      if (!user) return;
      const tmpSpells = Object.keys(user.spells).map(idPos => ({ idPos, idSpell: user.spells[idPos].idSpell }));
      const tmpItems = Object.keys(user.inv).map(idPos => {
        const item = user.inv[idPos];
        return { idPos, idItem: item.idItem, cant: item.cant, equipped: item.equipped };
      });
      const tmpVault = Object.keys(user.boveda || {}).map(idPos => {
        const item = user.boveda[idPos];
        return { idPos, idItem: item.idItem, cant: item.cant };
      });
      // Guardar SIEMPRE los stats base, nunca los buffeados
      const saveBody = {
        posX: user.pos.x, posY: user.pos.y, map: user.map, connected: false, dead: user.dead,
        homeMap: user.homeMap || 0, homePosX: user.homePosX || 0, homePosY: user.homePosY || 0,
        gold: user.gold, bovedaOro: user.bovedaOro || 0, criminal: user.criminal,
        level: user.level, exp: user.exp, expNextLevel: user.expNextLevel,
        hp: user.hp, maxHp: user.maxHp, mana: user.mana, maxMana: user.maxMana,
        minHit: user.minHit, maxHit: user.maxHit,
        npcMatados: user.npcMatados, ciudadanosMatados: user.ciudadanosMatados, criminalesMatados: user.criminalesMatados,
        fianza: user.fianza, idBody: user.idBody, idWeapon: user.idWeapon, idHelmet: user.idHelmet, idShield: user.idShield,
        attrFuerza: user.bkAttrFuerza ?? user.attrFuerza, // base fuerza
        attrAgilidad: user.bkAttrAgilidad ?? user.attrAgilidad, // base agilidad
        attrInteligencia: user.attrInteligencia,
        attrConstitucion: user.attrConstitucion, attrCarisma: user.attrCarisma,
        spells: tmpSpells, items: tmpItems, vault: tmpVault, updatedAt: new Date()
      };
      await characterService.update(String(user._id), saveBody);
    } catch (err) { funct.dumpError(err); }
  }

  // --- Home (/hogar) helpers --------------------------------------------------
  private MAP_ADJ: Record<number, Set<number>> | null = null;

  private buildMapAdjacency() {
    try {
      if (this.MAP_ADJ) return this.MAP_ADJ;
      const adj: Record<number, Set<number>> = {};
      for (let m = 1; m < 291; m++) {
        adj[m] = new Set();
        const tiles = (vars.mapa as any)[m];
        if (!tiles) continue;
        for (let y = 1; y <= 100; y++) {
          if (!tiles[y]) continue;
          for (let x = 1; x <= 100; x++) {
            const t = tiles[y][x] as any;
            if (!t) continue;
            const te = t.tileExit as any;
            if (te && typeof te.map !== 'undefined') adj[m].add(Number(te.map));
          }
        }
      }
      this.MAP_ADJ = adj;
      return adj;
    } catch (err) { funct.dumpError(err); return {}; }
  }

  mapDistance(fromMap: number, toMap: number): number {
    try {
      if (fromMap === toMap) return 0;
      const adj = this.buildMapAdjacency();
      const visited = new Set<number>();
      const q: Array<{ m: number; d: number }> = [{ m: fromMap, d: 0 }];
      visited.add(fromMap);
      while (q.length) {
        const cur = q.shift();
        if (!cur) break;
        const neighbours = adj[cur.m] || new Set();
        for (const nb of Array.from(neighbours)) {
          if (nb === toMap) return cur.d + 1;
          if (!visited.has(nb)) { visited.add(nb); q.push({ m: nb, d: cur.d + 1 }); }
        }
      }
      // fallback: absolute difference
      return Math.abs(fromMap - toMap);
    } catch (err) { funct.dumpError(err); return Math.abs(fromMap - toMap); }
  }

  async setHomeFromGovernor(idUser: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const v = vars as any;
      const user = v.personajes[idUser];
      if (!user) return;
      // Search nearby (radius 2) for NPC named 'Gobernador'
      for (let yy = user.pos.y - 2; yy <= user.pos.y + 2; yy++) {
        for (let xx = user.pos.x - 2; xx <= user.pos.x + 2; xx++) {
          if (yy < 1 || yy > 100 || xx < 1 || xx > 100) continue;
          const id = v.mapData[user.map]?.[yy]?.[xx]?.id;
          if (!id) continue;
          const npc = v.npcs[String(id)];
          if (!npc || !npc.isNpc) continue;
          if ((npc.nameCharacter || '').toLowerCase().includes('gobernador')) {
            user.homeMap = user.map;
            user.homePosX = npc.pos.x; user.homePosY = npc.pos.y;
            await characterService.update(String(user._id), { homeMap: user.homeMap, homePosX: user.homePosX, homePosY: user.homePosY, updatedAt: new Date() });
            handleProtocol.console('Hogar establecido en este pueblo. Puedes usar /hogar cuando estés muerto para volver aquí.', '#E69500', 0, 0, v.clients[idUser]);
            return;
          }
        }
      }
      handleProtocol.console('No estás cerca de un Gobernador. Acércate al Gobernador y escribe /Hogar para establecer tu hogar.', '#FF4444', 0, 0, v.clients[idUser]);
    } catch (err) { funct.dumpError(err); }
  }

  startHogar(idUser: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const v = vars as any;
      const user = v.personajes[idUser];
      if (!user) return;
      if (!user.dead) { handleProtocol.console('Sólo puedes usar /hogar cuando estás muerto.', 'white', 0, 0, v.clients[idUser]); return; }
      if (v.hogarTimers && v.hogarTimers[idUser]) {
        // Cancel existing and restart
        this.cancelHogar(idUser, 'reiniciado');
      }
      if (!user.homeMap) { handleProtocol.console('No tienes hogar establecido. Habla con un Gobernador y escribe /Hogar para establecer uno.', '#FF4444', 0, 0, v.clients[idUser]); return; }

      const seconds = 5; // fixed 5 seconds to reach the priest
      let remaining = seconds;
      const startX = user.pos.x, startY = user.pos.y, startMap = user.map;

      handleProtocol.console(`[Servidor] Teletransportándote a tu hogar en ${remaining} segundos. No te muevas o se cancelará.`, '#E69500', 0, 0, v.clients[idUser]);
      const interval = setInterval(() => {
        const cur = v.personajes[idUser];
        if (!cur || !v.hogarTimers || !v.hogarTimers[idUser]) { clearInterval(interval); return; }
        // cancel if revived or moved
        if (!cur.dead || cur.pos.x !== startX || cur.pos.y !== startY || cur.map !== startMap) { this.cancelHogar(idUser, 'movido'); clearInterval(interval); return; }
        remaining--;
        if (remaining > 0) handleProtocol.console(`[Servidor] Teletransportando en ${remaining}...`, '#E69500', 0, 0, v.clients[idUser]);
      }, 1000);

      const timeout = setTimeout(async () => {
        try {
          if (!v.hogarTimers || !v.hogarTimers[idUser]) return;
          const cur = v.personajes[idUser];
          if (!cur || !cur.dead || cur.pos.x !== startX || cur.pos.y !== startY || cur.map !== startMap) {
            handleProtocol.console('[Servidor] Proceso de teletransporte cancelado por movimiento.', '#FF4444', 0, 0, v.clients[idUser]);
            return;
          }
          delete v.hogarTimers[idUser];
          // find sacerdote (cura) in homeMap
          // find sacerdote (cura) in homeMap and attempt to place player 4 tiles below
          let targetPos = { x: 50, y: 50 };
          let sacerdoteFound = false;
          for (const nid in v.npcs) {
            const npc = v.npcs[nid];
            if (!npc) continue;
            if ((npc.nameCharacter || '').toLowerCase().includes('sacerdote') && npc.map === user.homeMap) {
              // preferred landing spot: 4 tiles below the priest
              targetPos = { x: npc.pos.x, y: Math.min(100, npc.pos.y + 4) };
              sacerdoteFound = true;
              break;
            }
          }
          if (v.clients && v.clients[idUser]) {
            try {
              // Ensure chosen spot is valid; otherwise search nearby free space
              const free = await this.getFreeSpace(v.clients[idUser], user.homeMap, targetPos.x, targetPos.y);
              if (free) {
                await (this as any).telep(v.clients[idUser], user.homeMap, free.x, free.y);
              } else {
                // fallback: teleport to priest exact pos or default home center
                if (sacerdoteFound) {
                  // try priest's own tile first
                  for (const nid in v.npcs) {
                    const npc = v.npcs[nid];
                    if (!npc) continue;
                    if ((npc.nameCharacter || '').toLowerCase().includes('sacerdote') && npc.map === user.homeMap) {
                      await (this as any).telep(v.clients[idUser], user.homeMap, npc.pos.x, npc.pos.y);
                      sacerdoteFound = true;
                      break;
                    }
                  }
                }
                if (!sacerdoteFound) await (this as any).telep(v.clients[idUser], user.homeMap, targetPos.x, targetPos.y);
              }
            } catch (err) { funct.dumpError(err); }
          }
        } catch (err) { funct.dumpError(err); }
      }, seconds * 1000);
      if (!v.hogarTimers) v.hogarTimers = {};
      v.hogarTimers[idUser] = { interval, timeout };
    } catch (err) { funct.dumpError(err); }
  }

  cancelHogar(idUser: string, reason?: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const v = vars as any;
      if (!v.hogarTimers || !v.hogarTimers[idUser]) return;
      clearInterval(v.hogarTimers[idUser].interval);
      clearTimeout(v.hogarTimers[idUser].timeout);
      delete v.hogarTimers[idUser];
      handleProtocol.console(`[Servidor] Proceso de /hogar cancelado.${reason ? ' (' + reason + ')' : ''}`, '#FF4444', 0, 0, v.clients[idUser]);
    } catch (err) { funct.dumpError(err); }
  }

  // --- Ocultarse (hiding) control ----------------------------------------------
  startHideAttempt(idUser: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const v = vars as any;
      const user = v.personajes[idUser];
      if (!user) return;
      if (user.dead) { handleProtocol.console('No puedes ocultarte estando muerto.', 'white', 0, 0, v.clients[idUser]); return; }
      if (user.hidingState === 'attempting' || user.hidingState === 'hidden') return;

      const mult = (v.HIDE_CLASS_MULTIPLIER && v.HIDE_CLASS_MULTIPLIER[user.idClase]) || 1;
      const skillVal = (user.skills && user.skills.ocultar) ? user.skills.ocultar : 0;
      // Compute armor score from equipped items (avg def of body/helmet/shield)
      let armorScore = 0;
      try {
        if (user.idItemBody) {
          const ib = v.datObj[user.inv[user.idItemBody].idItem] as any;
          armorScore += (((ib.minDef || 0) + (ib.maxDef || 0)) / 2);
        }
        if (user.idItemHelmet) {
          const ih = v.datObj[user.inv[user.idItemHelmet].idItem] as any;
          armorScore += (((ih.minDef || 0) + (ih.maxDef || 0)) / 2);
        }
        if (user.idItemShield) {
          const is = v.datObj[user.inv[user.idItemShield].idItem] as any;
          armorScore += (((is.minDef || 0) + (is.maxDef || 0)) / 2);
        }
      } catch (err) { /* ignore missing data */ }

      const factorDuracion = 1 + (armorScore / 100); // increases attempt/duration penalty with heavier armor
      const factorExito = Math.max(0.02, Math.min(0.99, 1 - (armorScore / 200)));

      // Instant attempt with a short flavor delay so player sees feedback and failures can occur
      // Use diminishing returns on skill to allow meaningful failure chances
      const skillFactor = (skillVal) / (skillVal + 50); // maps 0->0, 100->0.666
      const successChance = Math.min(0.9, Math.max(0.02, skillFactor * mult * factorExito));
      user.hidingState = 'attempting';
      user.hideAttemptStartedAt = +Date.now();
      // handleProtocol.console('Intentas ocultarte...', 'white', 0, 0, v.clients[idUser]);
      // Resolve immediately: show feedback then decide success/failure
      try { (this as any).finishHideAttempt(idUser, successChance); } catch (err) { funct.dumpError(err); }
    } catch (err) { funct.dumpError(err); }
  }

  cancelHideAttempt(idUser: string, reason?: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const v = vars as any;
      const user = v.personajes[idUser];
      if (!user) return;
      if (user.hidingState !== 'attempting') return;
      clearTimeout(user.hidingAttemptTimer);
      user.hidingAttemptTimer = undefined;
      user.hidingState = 'idle';
      handleProtocol.console(`Se canceló el intento de ocultarse${reason ? ' (' + reason + ')' : ''}.`, 'white', 0, 0, v.clients[idUser]);
    } catch (err) { funct.dumpError(err); }
  }

  finishHideAttempt(idUser: string, successChance: number) {
    try {
      const handleProtocol = getHandleProtocol();
      const v = vars as any;
      const user = v.personajes[idUser];
      if (!user) return;
      if (user.hidingState !== 'attempting') return;
      clearTimeout(user.hidingAttemptTimer);
      user.hidingAttemptTimer = undefined;

      const mult = (v.HIDE_CLASS_MULTIPLIER && v.HIDE_CLASS_MULTIPLIER[user.idClase]) || 1;
      const skillVal = (user.skills && user.skills.ocultar) ? user.skills.ocultar : 0;
      // Recompute armor score to affect duration and failure penalty
      let armorScore = 0;
      try {
        if (user.idItemBody) {
          const ib = v.datObj[user.inv[user.idItemBody].idItem] as any;
          armorScore += (((ib.minDef || 0) + (ib.maxDef || 0)) / 2);
        }
        if (user.idItemHelmet) {
          const ih = v.datObj[user.inv[user.idItemHelmet].idItem] as any;
          armorScore += (((ih.minDef || 0) + (ih.maxDef || 0)) / 2);
        }
        if (user.idItemShield) {
          const is = v.datObj[user.inv[user.idItemShield].idItem] as any;
          armorScore += (((is.minDef || 0) + (is.maxDef || 0)) / 2);
        }
      } catch (err) { /* ignore missing data */ }
      const factorDuracion = 1 + (armorScore / 100);
      const factorExito = Math.max(0.02, Math.min(0.99, 1 - (armorScore / 200)));
      const roll = Math.random();
      const success = roll < successChance;

      user.hidingState = success ? 'hidden' : 'idle';
      user.ocultarCooldown = +Date.now();

      if (success) {
        user.oculto = 1;
        handleProtocol.invisible(1, v.clients[idUser]);
        // Remove from NPC tracking so NPCs stop detecting the hidden player
        this.deleteUserToAllNpcs(idUser);
        // Notify nearby clients to remove character
        this.loopArea(v.clients[idUser], (target: any) => {
          if (!target.isNpc && target.id !== idUser) {
            handleProtocol.deleteCharacter(idUser, v.clients[target.id]);
          }
        });
        // Duration depends on multiplier and skill, reduced by armor
        const baseMs = (user.idClase === v.clases.asesino || user.idClase === v.clases.cazador)
          ? (v.SPECIAL_HIDE_DURATION_MS || 20000)
          : (v.BASE_HIDE_DURATION_MS || 10000);
        const duration = Math.max(v.MIN_HIDE_DURATION_MS || 3000, Math.round(baseMs * mult * (skillVal / 100) / factorDuracion));
        clearTimeout(user.hidingDurationTimer);

        // schedule two brief ghost flashes during hide
        const flashDuration = 600;
        const t1 = Math.round(duration * 0.15);
        const t2 = Math.round(duration * 0.30);
        const t3 = Math.round(duration * 0.45);
        const t4 = Math.round(duration * 0.66);
        const scheduleFlash = (when: number) => {
          setTimeout(() => {
            const u = v.personajes[idUser];
            if (!u || !u.oculto) return;
            u.ghost = 1;
            this.loopArea(v.clients[idUser], (target: any) => {
              if (!target.isNpc && target.id !== idUser) {
                handleProtocol.sendCharacter(u);
                getSocket().send(v.clients[target.id]);
              }
            });
            setTimeout(() => {
              const uu = v.personajes[idUser];
              if (!uu || !uu.oculto) return;
              uu.ghost = 0;
              this.loopArea(v.clients[idUser], (target: any) => {
                if (!target.isNpc && target.id !== idUser) {
                  handleProtocol.deleteCharacter(idUser, v.clients[target.id]);
                }
              });
            }, flashDuration);
          }, when);
        };
        scheduleFlash(t1);
        scheduleFlash(t2);
        scheduleFlash(t3);
        scheduleFlash(t4);

        user.hidingDurationTimer = setTimeout(() => { try { (this as any).forceReveal(idUser, 'duration'); } catch (err) { funct.dumpError(err); } }, duration);
        handleProtocol.console('Te escondes entre las sombras...', 'white', 0, 0, v.clients[idUser]);
      } else {
        // Failure: set a short extra cooldown
        user.oculto = 0;
        const extra = Math.floor((v.BASE_HIDE_COOLDOWN_MS || 10000) / 2 * factorDuracion);
        user.ocultarCooldown = +Date.now() + extra;
        handleProtocol.console('No logras ocultarte...', 'white', 0, 0, v.clients[idUser]);
      }
    } catch (err) { funct.dumpError(err); }
  }

  forceReveal(idUser: string, reason?: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const v = vars as any;
      const user = v.personajes[idUser];
      if (!user) return;
      clearTimeout(user.hidingAttemptTimer);
      clearTimeout(user.hidingDurationTimer);
      user.hidingAttemptTimer = undefined;
      user.hidingDurationTimer = undefined;
      user.hidingState = 'idle';
      if (user.oculto) {
        user.oculto = 0;
        handleProtocol.invisible(0, v.clients[idUser]);
        // Reshow to nearby players and re-add to NPC areas
        this.loopArea(v.clients[idUser], (tgt: any) => {
          if (!tgt.isNpc && tgt.id !== idUser) {
            handleProtocol.sendCharacter(user);
            getSocket().send(v.clients[tgt.id]);
          }
          if (tgt.isNpc && v.areaNpc[tgt.id]) {
            if (v.areaNpc[tgt.id].indexOf(idUser) < 0) v.areaNpc[tgt.id].push(idUser);
          }
        });
        handleProtocol.console(`Dejas de estar oculto.`, 'white', 0, 0, v.clients[idUser]);
      }
    } catch (err) { funct.dumpError(err); }
  }
  legalPos(x: number, y: number, idMapa: number, aguaValida: boolean, allowGhosts = false): boolean {
    try {
      if (x >= 1 && y >= 1 && x <= 100 && y <= 100) {
        let ret = true;
        if (!vars.mapa[idMapa][y][x].blocked) {
          const occupantId = vars.mapData[idMapa][y][x].id;
          if (occupantId) {
            // Allow walking over dead players (ghosts)
            const occupant = vars.personajes[occupantId] || vars.npcs[occupantId];
            if (allowGhosts && occupant && !occupant.isNpc && occupant.dead) {
              ret = true; // Can walk over ghosts
            } else {
              ret = false; // Blocked by living entity or NPC
            }
          }
        } else {
          ret = false;
        }
        if (this.hayAgua(idMapa, { x, y })) {
          if (aguaValida && !vars.mapData[idMapa][y][x].id) {
            ret = true;
          } else {
            ret = false;
          }
        } else {
          if (aguaValida) {
            ret = false;
          }
        }
        return ret;
      } else {
        return false;
      }
    } catch (err) { funct.dumpError(err); return false; }
  }

  hayAgua(idMap: number, pos: { x: number; y: number }): boolean {
    const g = vars.mapa[idMap]?.[pos.y]?.[pos.x]?.graphics;
    if (!g) return false;
    return (
      (g[1] >= 1505 && g[1] <= 1520 && !g[2]) ||
      (g[1] >= 12439 && g[1] <= 12454 && !g[2]) ||
      (g[1] >= 5665 && g[1] <= 5680 && !g[2]) ||
      (g[1] >= 13547 && g[1] <= 13562 && !g[2])
    );
  }

  isBlocked(idMap: number, pos: { x: number; y: number }): boolean {
    try {
      return !!(vars.mapa[idMap]?.[pos.y]?.[pos.x]?.blocked);
    } catch (err) { funct.dumpError(err); return false; }
  }

  legalPosUser(x: number, y: number, idMapa: number): boolean {
    try {
      return x >= 1 && y >= 1 && x <= 100 && y <= 100 && !vars.mapData[idMapa]?.[y]?.[x]?.id;
    } catch (err) { funct.dumpError(err); return false; }
  }

  getName(id: string): string {
    try {
      let pjSelected: any = vars.personajes[id] || vars.npcs[id];
      return pjSelected?.nameCharacter ?? '';
    } catch (err) { funct.dumpError(err); return ''; }
  }

  isBanned(pj: any): boolean {
    try {
      const date = new Date();
      return !(pj.banned < date || pj.banned === 0);
    } catch (err) { funct.dumpError(err); return false; }
  }

  useItem = async (ws: WebSocket & { id: string }, idPos: number | string) => {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[ws.id] as any;

      if (user.useObj.usos >= 20) {
        const msUseObj = +Date.now() - user.useObj.startTimer;
        if (msUseObj < 3800) {
          console.log(`[ALERT|USAR | ${funct.dateFormat(new Date(), '%d-%m-%Y %H:%M:%S')}] Usuario: ${user.nameCharacter} - intervalo: ${msUseObj}`);
        }
        user.useObj.usos = 0;
        user.useObj.startTimer = +Date.now();
      }
      user.useObj.usos++;

      if (+Date.now() - user.hitUseItem < 190) return;
      user.hitUseItem = +Date.now();

      if (user.meditar) {
        handleProtocol.console('Debes dejar de meditar para realizar esta acción.', 'white', 0, 0, ws);
        return;
      }

      const item = user.inv[idPos];
      if (!item) return;

      const idItem = item.idItem;
      const obj = vars.datObj[idItem] as any;
      let maxAttr = 0;
      let consumed = false;

      switch (obj.objType) {
        case (vars as any).objType.pociones:
          if (user.dead) { handleProtocol.console('Los muertos no pueden usar items.', 'white', 0, 0, ws); return; }
          if (obj.tipoPocion == (vars as any).typePociones.vida) {
            if (user.hp < user.maxHp) {
              user.hp += funct.randomIntFromInterval(obj.minModificador, obj.maxModificador);
              if (user.hp > user.maxHp) user.hp = user.maxHp;
              handleProtocol.updateHP(user.hp, ws);
            }
            this.quitarUserInvItem(ws.id, idPos, 1);
            consumed = true;
          } else if (obj.tipoPocion == (vars as any).typePociones.mana) {
            if (user.maxMana === 0) {
              handleProtocol.console('Tu clase no usa maná.', 'white', 0, 0, ws);
            } else if (user.mana >= user.maxMana) {
              handleProtocol.console('Ya tienes el maná al máximo.', 'white', 0, 0, ws);
            } else {
              user.mana += Math.floor(user.maxMana * 0.04 + user.level / 2 + 40 / user.level);
              if (user.mana > user.maxMana) user.mana = user.maxMana;
              handleProtocol.updateMana(user.mana, ws);
            }
            this.quitarUserInvItem(ws.id, idPos, 1);
            consumed = true;
          } else if (obj.tipoPocion == (vars as any).typePociones.agilidad) {
            maxAttr = (RAZA_BASE_STATS[Number(user.idRaza) || 1]?.agilidad ?? user.bkAttrAgilidad) + (RAZA_BUFF_INCREMENT[Number(user.idRaza) || 1]?.agilidad ?? 19);
            if (user.attrAgilidad < maxAttr) {
              user.attrAgilidad += funct.randomIntFromInterval(obj.minModificador, obj.maxModificador);
              if (user.attrAgilidad > maxAttr) user.attrAgilidad = maxAttr;
            }
            // Set or refresh expiry timestamp for agilidad buff
            const now = Date.now();
            user.buffAgilidadExpiry = now + (vars as any).cooldownFA;
            clearTimeout(user.buffAgilidadTimer);
            // Schedule a removal that checks the expiry timestamp to avoid race conditions
            user.buffAgilidadTimer = setTimeout(() => {
              const u = (vars as any).personajes[ws.id];
              if (u) {
                const ts = u.buffAgilidadExpiry || 0;
                if (Date.now() >= ts) {
                  u.attrAgilidad = u.bkAttrAgilidad;
                  u.buffAgilidadExpiry = undefined;
                  if ((vars as any).clients[ws.id]) handleProtocol.updateAgilidad(u.attrAgilidad, (vars as any).clients[ws.id], 0);
                }
              }
            }, (vars as any).cooldownFA);
            handleProtocol.updateAgilidad(user.attrAgilidad, ws, (user.buffAgilidadExpiry - now));
            user.cooldownAgilidad = now;
            this.quitarUserInvItem(ws.id, idPos, 1);
            consumed = true;
            // If the fuerza buff is already active, refresh its expiry too (do NOT activate it if it wasn't active)
            const nowAny = Date.now();
            if (user.buffFuerzaExpiry && user.buffFuerzaExpiry > nowAny) {
              user.buffFuerzaExpiry = nowAny + (vars as any).cooldownFA;
              clearTimeout(user.buffFuerzaTimer);
              user.buffFuerzaTimer = setTimeout(() => {
                const u = (vars as any).personajes[ws.id];
                if (u) {
                  const ts = u.buffFuerzaExpiry || 0;
                  if (Date.now() >= ts) {
                    u.attrFuerza = u.bkAttrFuerza;
                    u.buffFuerzaExpiry = undefined;
                    if ((vars as any).clients[ws.id]) handleProtocol.updateFuerza(u.attrFuerza, (vars as any).clients[ws.id], 0);
                  }
                }
              }, (vars as any).cooldownFA);
              handleProtocol.updateFuerza(user.attrFuerza, ws, (user.buffFuerzaExpiry - nowAny));
            }
          } else if (obj.tipoPocion == (vars as any).typePociones.fuerza) {
            maxAttr = (RAZA_BASE_STATS[Number(user.idRaza) || 1]?.fuerza ?? user.bkAttrFuerza) + (RAZA_BUFF_INCREMENT[Number(user.idRaza) || 1]?.fuerza ?? 19);
            if (user.attrFuerza < maxAttr) {
              user.attrFuerza += funct.randomIntFromInterval(obj.minModificador, obj.maxModificador);
              if (user.attrFuerza > maxAttr) user.attrFuerza = maxAttr;
            }
            // Set or refresh expiry timestamp for fuerza buff
            const nowF = Date.now();
            user.buffFuerzaExpiry = nowF + (vars as any).cooldownFA;
            clearTimeout(user.buffFuerzaTimer);
            user.buffFuerzaTimer = setTimeout(() => {
              const u = (vars as any).personajes[ws.id];
              if (u) {
                const ts = u.buffFuerzaExpiry || 0;
                if (Date.now() >= ts) {
                  u.attrFuerza = u.bkAttrFuerza;
                  u.buffFuerzaExpiry = undefined;
                  if ((vars as any).clients[ws.id]) handleProtocol.updateFuerza(u.attrFuerza, (vars as any).clients[ws.id], 0);
                }
              }
            }, (vars as any).cooldownFA);
            handleProtocol.updateFuerza(user.attrFuerza, ws, (user.buffFuerzaExpiry - nowF));
            user.cooldownFuerza = nowF;
            this.quitarUserInvItem(ws.id, idPos, 1);
            consumed = true;
            // If the agilidad buff is already active, refresh its expiry too (do NOT activate it if it wasn't active)
            const nowAnyF = Date.now();
            if (user.buffAgilidadExpiry && user.buffAgilidadExpiry > nowAnyF) {
              user.buffAgilidadExpiry = nowAnyF + (vars as any).cooldownFA;
              clearTimeout(user.buffAgilidadTimer);
              user.buffAgilidadTimer = setTimeout(() => {
                const u = (vars as any).personajes[ws.id];
                if (u) {
                  const ts = u.buffAgilidadExpiry || 0;
                  if (Date.now() >= ts) {
                    u.attrAgilidad = u.bkAttrAgilidad;
                    u.buffAgilidadExpiry = undefined;
                    if ((vars as any).clients[ws.id]) handleProtocol.updateAgilidad(u.attrAgilidad, (vars as any).clients[ws.id], 0);
                  }
                }
              }, (vars as any).cooldownFA);
              handleProtocol.updateAgilidad(user.attrAgilidad, ws, (user.buffAgilidadExpiry - nowAnyF));
            }
          }
          // After handling a potion, if it was consumed and it's NOT an agility/fuerza potion
          // then refresh any existing agilidad/fuerza buff durations (indistinto qué poción se tomó)
          if (consumed && obj.tipoPocion != (vars as any).typePociones.agilidad && obj.tipoPocion != (vars as any).typePociones.fuerza) {
            const nowAny = Date.now();
            if (user.buffAgilidadExpiry && user.buffAgilidadExpiry > nowAny) {
              user.buffAgilidadExpiry = nowAny + (vars as any).cooldownFA;
              clearTimeout(user.buffAgilidadTimer);
              user.buffAgilidadTimer = setTimeout(() => {
                const u = (vars as any).personajes[ws.id];
                if (u) {
                  const ts = u.buffAgilidadExpiry || 0;
                  if (Date.now() >= ts) {
                    u.attrAgilidad = u.bkAttrAgilidad;
                    u.buffAgilidadExpiry = undefined;
                    if ((vars as any).clients[ws.id]) handleProtocol.updateAgilidad(u.attrAgilidad, (vars as any).clients[ws.id], 0);
                  }
                }
              }, (vars as any).cooldownFA);
              handleProtocol.updateAgilidad(user.attrAgilidad, ws, (user.buffAgilidadExpiry - nowAny));
            }
            if (user.buffFuerzaExpiry && user.buffFuerzaExpiry > nowAny) {
              user.buffFuerzaExpiry = nowAny + (vars as any).cooldownFA;
              clearTimeout(user.buffFuerzaTimer);
              user.buffFuerzaTimer = setTimeout(() => {
                const u = (vars as any).personajes[ws.id];
                if (u) {
                  const ts = u.buffFuerzaExpiry || 0;
                  if (Date.now() >= ts) {
                    u.attrFuerza = u.bkAttrFuerza;
                    u.buffFuerzaExpiry = undefined;
                    if ((vars as any).clients[ws.id]) handleProtocol.updateFuerza(u.attrFuerza, (vars as any).clients[ws.id], 0);
                  }
                }
              }, (vars as any).cooldownFA);
              handleProtocol.updateFuerza(user.attrFuerza, ws, (user.buffFuerzaExpiry - nowAny));
            }
          }
          this.loopArea(ws, (client: any) => {
            if (!client.isNpc) handleProtocol.playSound(user.id, (vars as any).arSounds.SND_BEBER, vars.clients[client.id]);
          });
          break;

        case (vars as any).objType.pergaminos:
          if (user.dead) { handleProtocol.console('Los muertos no pueden usar items.', 'white', 0, 0, ws); return; }
          if (!user.maxMana) { handleProtocol.console('Tu clase no puede aprender este hechizo.', 'white', 0, 0, ws); return; }
          let spellAprendido = false;
          const arIdPosSpells: string[] = [];
          let idPosFinalSpell = 1;
          for (const spellIndex in user.spells) {
            if (user.spells[spellIndex].idSpell == obj.spellIndex) spellAprendido = true;
            arIdPosSpells.push(spellIndex);
          }
          if (spellAprendido) {
            handleProtocol.console('Este hechizo ya lo has aprendido.', 'white', 0, 0, ws);
          } else {
            const occupiedSpells = new Set(arIdPosSpells.map(Number));
            while (occupiedSpells.has(idPosFinalSpell)) idPosFinalSpell++;
            user.spells[idPosFinalSpell] = { idSpell: obj.spellIndex };
            const tmpSpells = Object.keys(user.spells).map(p => ({ idPos: p, idSpell: user.spells[p].idSpell }));
            await characterService.update(String(user._id), { spells: tmpSpells, updatedAt: new Date() });
            handleProtocol.aprenderSpell(ws.id, idPosFinalSpell);
            this.quitarUserInvItem(ws.id, idPos, 1);
          }
          break;

        case (vars as any).objType.barcos:
          this.navegar(ws.id);
          break;
      }
    } catch (err) { funct.dumpError(err); }
  };

  hayObjAndBlock(idMap: number, pos: { x: number; y: number }): boolean {
    try {
      return this.hayObj(idMap, pos) || this.isBlocked(idMap, pos);
    } catch (err) { funct.dumpError(err); return false; }
  }

  agarrarItem(ws: WebSocket & { id: string }) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[ws.id] as any;
      if (!user) return;
      if (user.dead) { handleProtocol.console('Los muertos no pueden agarrar items.', 'white', 0, 0, ws); return; }

      let idPosFinal: number | string = 1;
      const arIdPos: string[] = [];
      let agarreItem = false;

      if (this.hayObj(user.map, user.pos)) {
        const item = this.objMap(user.map, user.pos) as any;
        const datObj = vars.datObj[item.objIndex] as any;

        if (datObj.objType == (vars as any).objType.dinero) {
          user.gold += item.amount;
          handleProtocol.actGold(user.gold, ws);
        } else {
          for (const idPos in user.inv) {
            if (user.inv[idPos] && user.inv[idPos].idItem == item.objIndex && user.inv[idPos].cant + item.amount <= 10000) {
              user.inv[idPos].cant += item.amount;
              agarreItem = true;
              idPosFinal = idPos;
              break;
            }
            arIdPos.push(idPos);
          }
          if (!agarreItem) {
            if (Object.keys(user.inv).length >= 24) {
              handleProtocol.console('Tienes el inventario lleno.', 'white', 0, 0, ws);
              return;
            }
            arIdPos.sort(sorter as any);
            while ((arIdPos as any)[Number(idPosFinal) - 1] == idPosFinal) (idPosFinal as any)++;
            user.inv[idPosFinal] = { idItem: item.objIndex, cant: item.amount, equipped: 0 };
          }
          handleProtocol.agregarUserInvItem(ws.id, idPosFinal, ws);
        }

        delete vars.mapa[user.map][user.pos.y][user.pos.x].objInfo;
        this.loopAreaPos(user.map, user.pos, (target: any) => {
          handleProtocol.deleteItem(user.map, user.pos, vars.clients[target.id]);
        });
      }
    } catch (err) { funct.dumpError(err); }
  }

  putItemToInv(idUser: string, idItem: number, cant: number) {
    try {
      const user = vars.personajes[idUser] as any;
      let idPosFinal: number | string = 1;
      const arIdPos: string[] = [];
      let agarreItem = false;
      const datObj = vars.datObj[idItem] as any;

      if (datObj.objType == (vars as any).objType.dinero) {
        user.gold += cant;
        const handleProtocol = getHandleProtocol();
        handleProtocol.actGold(user.gold, vars.clients[idUser]);
      } else {
        for (const idPos in user.inv) {
          if (user.inv[idPos] && user.inv[idPos].idItem == idItem && user.inv[idPos].cant + cant <= 10000) {
            user.inv[idPos].cant += cant;
            agarreItem = true;
            idPosFinal = idPos;
            break;
          }
          arIdPos.push(idPos);
        }
        if (!agarreItem) {
          if (Object.keys(user.inv).length >= 24) {
            const handleProtocol = getHandleProtocol();
            handleProtocol.console('Tienes el inventario lleno.', 'white', 0, 0, vars.clients[idUser]);
            return;
          }
          arIdPos.sort(sorter as any);
          while ((arIdPos as any)[Number(idPosFinal) - 1] == idPosFinal) (idPosFinal as any)++;
          user.inv[idPosFinal] = { idItem, cant, equipped: 0 };
        }
        const handleProtocol = getHandleProtocol();
        handleProtocol.agregarUserInvItem(idUser, idPosFinal, vars.clients[idUser]);
      }
    } catch (err) { funct.dumpError(err); }
  }

  tirarItem(ws: WebSocket & { id: string }, idPos: number | string, cant: number) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[ws.id] as any;
      const item = user.inv[idPos];
      if (cant < 1 || !item) return;

      const idItem = item.idItem;
      if ((vars.datObj[idItem] as any).newbie) { handleProtocol.console('No puedes tirar este item.', 'white', 0, 0, ws); return; }
      if (cant > item.cant) cant = item.cant;

      // If equipped, unequip first so visuals/stats reset before dropping
      if (item.equipped) {
        const obj = vars.datObj[idItem] as any;
        const v: any = vars as any;
        switch (obj?.objType) {
          case v.objType.armaduras:
            user.idBody = this.bodyNaked(ws.id);
            user.idItemBody = 0;
            this.loopArea(ws, (target: any) => { if (!target.isNpc) handleProtocol.changeRopa(ws.id, user.idBody, 0, vars.clients[target.id]); });
            break;
          case v.objType.armas:
            user.idWeapon = 0;
            user.idItemWeapon = 0;
            this.loopArea(ws, (target: any) => { if (!target.isNpc) handleProtocol.changeWeapon(ws.id, 0, 0, vars.clients[target.id]); });
            break;
          case v.objType.flechas:
            user.idItemArrow = 0;
            this.loopArea(ws, (target: any) => { if (!target.isNpc) handleProtocol.changeArrow(ws.id, 0, vars.clients[target.id]); });
            break;
          case v.objType.escudos:
            user.idShield = 0;
            user.idItemShield = 0;
            this.loopArea(ws, (target: any) => { if (!target.isNpc) handleProtocol.changeShield(ws.id, 0, 0, vars.clients[target.id]); });
            break;
          case v.objType.cascos:
            user.idHelmet = 0;
            user.idItemHelmet = 0;
            this.loopArea(ws, (target: any) => { if (!target.isNpc) handleProtocol.changeHelmet(ws.id, 0, 0, vars.clients[target.id]); });
            break;
        }
        item.equipped = 0;
      }

      // Drop at the player's own tile (AO classic behaviour). The player is already
      // standing here so they can press G immediately to pick it up.
      // If for some reason the tile is blocked or already has an object, search outward.
      let tmpPos: { x: number; y: number } = { x: user.pos.x, y: user.pos.y };
      if (this.hayObj(user.map, tmpPos) || this.isBlocked(user.map, tmpPos)) {
        const found = (() => {
          for (let level = 1; level <= 5; level++) {
            for (let dy = -level; dy <= level; dy++) {
              for (let dx = -level; dx <= level; dx++) {
                if (Math.abs(dx) !== level && Math.abs(dy) !== level) continue;
                const p = { x: user.pos.x + dx, y: user.pos.y + dy };
                if (p.x >= 1 && p.x <= 100 && p.y >= 1 && p.y <= 100 && !this.hayObjAndBlock(user.map, p)) {
                  return p;
                }
              }
            }
          }
          return null;
        })();
        if (!found) {
          handleProtocol.console('No hay lugar en el piso.', 'white', 0, 0, ws);
          return;
        }
        tmpPos = found;
      }

      this.quitarUserInvItem(ws.id, idPos, cant);
      vars.mapa[user.map][tmpPos.y][tmpPos.x].objInfo = { objIndex: idItem, amount: cant };
      this.loopAreaPos(user.map, tmpPos, (target: any) => {
        handleProtocol.renderItem(idItem, user.map, tmpPos, vars.clients[target.id]);
      });
    } catch (err) { funct.dumpError(err); }
  }

  existPj(id: string): boolean {
    return !!vars.personajes[id];
  }

  existPjOrClose(ws: WebSocket & { id?: string }): boolean {
    try {
      if ((ws as any).readyState == (ws as any).OPEN) {
        if ((ws as any).id) {
          if (vars.personajes[(ws as any).id]) return true;
          console.log('ID desconectada: ' + (ws as any).id);
          getSocket().close(ws);
          return false;
        } else {
          console.log('WS desconectado');
          getSocket().close(ws);
          return false;
        }
      } else {
        console.log('WS desconectado por diferente state');
        getSocket().close(ws);
        return false;
      }
    } catch (err) { funct.dumpError(err); return false; }
  }

  worldSave = async (callback: (ok: boolean) => void) => {
    try {
      for (const i in vars.personajes) {
        const user = vars.personajes[i] as any;
        const tmpSpells = Object.keys(user.spells).map(idPos => ({ idPos, idSpell: user.spells[idPos].idSpell }));
        const tmpItems = Object.keys(user.inv).map(idPos => {
          const item = user.inv[idPos];
          return { idPos, idItem: item.idItem, cant: item.cant, equipped: item.equipped };
        });
        const tmpVault = Object.keys(user.boveda || {}).map(idPos => {
          const item = user.boveda[idPos];
          return { idPos, idItem: item.idItem, cant: item.cant };
        });
        const saveBody = {
          posX: user.pos.x, posY: user.pos.y, map: user.map, connected: false, dead: user.dead,
          gold: user.gold, bovedaOro: user.bovedaOro || 0, criminal: user.criminal,
          level: user.level, exp: user.exp, expNextLevel: user.expNextLevel,
          hp: user.hp, maxHp: user.maxHp, mana: user.mana, maxMana: user.maxMana,
          minHit: user.minHit, maxHit: user.maxHit,
          npcMatados: user.npcMatados, ciudadanosMatados: user.ciudadanosMatados, criminalesMatados: user.criminalesMatados,
          fianza: user.fianza, idBody: user.idBody, idWeapon: user.idWeapon, idHelmet: user.idHelmet, idShield: user.idShield,
          attrFuerza: user.bkAttrFuerza ?? user.attrFuerza, attrAgilidad: user.bkAttrAgilidad ?? user.attrAgilidad, attrInteligencia: user.attrInteligencia,
          attrConstitucion: user.attrConstitucion, attrCarisma: user.attrCarisma,
          spells: tmpSpells, items: tmpItems, vault: tmpVault, updatedAt: new Date()
        };
        await characterService.update(String(user._id), saveBody);
      }
      callback(true);
    } catch (err) { funct.dumpError(err); }
  };

  respawnNpc(map: number, aguaValida: boolean): { posNewX: number; posNewY: number } {
    try {
      let posNewX = funct.randomIntFromInterval(1, 100);
      let posNewY = funct.randomIntFromInterval(1, 100);
      let count = 0;
      while (!this.validPosRespawn({ x: posNewX, y: posNewY }, map, aguaValida)) {
        posNewX = funct.randomIntFromInterval(1, 100);
        posNewY = funct.randomIntFromInterval(1, 100);
        count++;
        if (count > 10000) { console.log('<<<>>> EXPLOTO UN NPC EN EL MAPA ' + map); break; }
      }
      return { posNewX, posNewY };
    } catch (err) { funct.dumpError(err); return { posNewX: 50, posNewY: 50 }; }
  }

  validPosRespawn(pos: { x: number; y: number }, map: number, aguaValida: boolean): boolean {
    try {
      return this.legalPos(pos.x, pos.y, map, aguaValida) && !this.isTelep(pos.x, pos.y) && !vars.mapData[map]?.[pos.y]?.[pos.x]?.id;
    } catch (err) { funct.dumpError(err); return false; }
  }

  isTelep(posX: number, posY: number): boolean {
    return posX >= 52 && posX <= 55 && posY >= 48 && posY <= 51;
  }

  setNewAreas(ws: WebSocket & { id: string }) {
    try {
      const handleProtocol = getHandleProtocol();
      const socket = getSocket();
      const user = vars.personajes[ws.id] as any;
      handleProtocol.nameMap(ws.id);
      const posXStart = user.pos.x - 15, posYStart = user.pos.y - 15;
      const posXEnd = user.pos.x + 15, posYEnd = user.pos.y + 15;
      for (let y = posYStart; y <= posYEnd; y++) {
        for (let x = posXStart; x <= posXEnd; x++) {
          if (x >= 1 && y >= 1 && x <= 100 && y <= 100) {
            const mapData = vars.mapData[user.map]?.[y]?.[x];
            if (mapData?.id) {
              const target: any = vars.npcs[mapData.id] || vars.personajes[mapData.id];
              if (!vars.npcs[mapData.id]) {
                if (String(mapData.id) != ws.id) {
                  handleProtocol.sendCharacter(user); socket.send(vars.clients[mapData.id]);
                  handleProtocol.sendCharacter(target); socket.send(ws);
                }
              } else {
                if ((target.movement == 3 || target.movement == 2) && !user.dead && !user.invisible && !user.oculto) {
                  if (vars.areaNpc[mapData.id] && vars.areaNpc[mapData.id].indexOf(ws.id) < 0) vars.areaNpc[mapData.id].push(ws.id);
                }
                handleProtocol.sendNpc(target); socket.send(ws);
              }
            }
            const pos = { x, y };
            if (this.hayObj(user.map, pos)) {
              const item = this.objMap(user.map, pos) as any;
              const obj = vars.datObj[item.objIndex] as any;
              if (!obj) continue;
              if (obj.objType == (vars as any).objType.puerta) {
                if (item.objIndex == obj.indexAbierta) {
                  handleProtocol.blockMap(user.map, pos, 0, ws);
                  handleProtocol.blockMap(user.map, { x: pos.x - 1, y: pos.y }, 0, ws);
                }
              }
              handleProtocol.renderItem(item.objIndex, user.map, pos, ws);
            }
          }
        }
      }
    } catch (err) { funct.dumpError(err); }
  }

  loopArea(ws: WebSocket & { id: string }, callback: (target: any) => void) {
    try {
      if (!ws) return;
      const user = vars.personajes[ws.id] as any;
      if (!user || !user.pos || typeof user.map === 'undefined') return;
      const posXStart = user.pos.x - 13, posYStart = user.pos.y - 13;
      const posXEnd = user.pos.x + 13, posYEnd = user.pos.y + 13;
      for (let y = posYStart; y <= posYEnd; y++) {
        for (let x = posXStart; x <= posXEnd; x++) {
          if (x >= 1 && y >= 1 && x <= 100 && y <= 100) {
            const mapData = vars.mapData[user.map]?.[y]?.[x];
            if (mapData?.id) {
              const target = vars.npcs[mapData.id] || vars.personajes[mapData.id];
              callback(target);
            }
          }
        }
      }
    } catch (err) { funct.dumpError(err); }
  }

  loopAreaPos(idMap: number, pos: { x: number; y: number }, callback: (target: any) => void) {
    try {
      const posXStart = pos.x - 10, posYStart = pos.y - 10;
      const posXEnd = pos.x + 10, posYEnd = pos.y + 10;
      for (let y = posYStart; y <= posYEnd; y++) {
        for (let x = posXStart; x <= posXEnd; x++) {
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

  async telep(ws: WebSocket & { id: string }, numMap: number, posX: number, posY: number, _hops = 0) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[ws.id] as any;

      // Validate map exists
      if (!vars.mapData[numMap]) {
        console.error(`[TELEP] Invalid map ${numMap} for user ${user.nameCharacter}`);
        handleProtocol.console('Mapa inválido. Contacta a un administrador.', 'white', 1, 0, ws);
        return;
      }

      // Validate coordinates are within bounds
      if (posX < 1 || posX > 100 || posY < 1 || posY > 100) {
        console.error(`[TELEP] Invalid coordinates (${posX}, ${posY}) on map ${numMap} for user ${user.nameCharacter}`);
        handleProtocol.console('Coordenadas inválidas. Contacta a un administrador.', 'white', 1, 0, ws);
        return;
      }

      if (_hops > 0) { }
      if (_hops === 0 && (vars.mapData[numMap] as any)?.restringir === 'NEWBIE' && user.level > 12) {
        const isGM = user.privileges === 1 || user.privileges === 2;
        const allowGmFor286 = isGM && Number(numMap) === 286;
        if (!allowGmFor286) {
          handleProtocol.console('No puedes entrar a la Dungeon Newbie siendo mayor a nivel 12.', 'white', 1, 0, ws);
          return;
        }
      }

      if (_hops === 0) {
        vars.mapData[user.map][user.pos.y][user.pos.x].id = 0;

        this.loopArea(ws, (target: any) => {
          if (!target.isNpc && target.id != ws.id) {
            handleProtocol.deleteCharacter(target.id, ws);
            handleProtocol.deleteCharacter(ws.id, vars.clients[target.id]);
          } else if (target.isNpc && vars.areaNpc[target.id]) {
            const index = vars.areaNpc[target.id].indexOf(ws.id);
            if (index > -1) vars.areaNpc[target.id].splice(index, 1);
          } if (target.isNpc) handleProtocol.deleteCharacter(target.id, ws);
        });
      }

      const tileExit = vars.mapa[numMap]?.[posY]?.[posX]?.tileExit as any;
      if (typeof tileExit !== 'undefined' && _hops < 5) {
        this.deleteUserToAllNpcs(ws.id);
        this.telep(ws, tileExit.map, tileExit.x, tileExit.y, _hops + 1);
        return;
      } else if (typeof tileExit !== 'undefined' && _hops >= 5) {
        // hop limit reached, land here
      }

      const tmpPos = { x: posX, y: posY };
      let count = 0, level = 1;
      let found = false;
      while (!this.legalPos(tmpPos.x, tmpPos.y, numMap, user.navegando)) {
        if (count === 0) { tmpPos.x = posX - level; tmpPos.y = posY - level; } else { tmpPos.x++; }
        const filas = 3 * level - (level - 1);
        if (count % filas === 0 && count !== 0) { tmpPos.y++; tmpPos.x = posX - level; }
        count++;
        if (count == filas * filas) { count = 0; level++; }
        if ((tmpPos.x > 100 || tmpPos.x < 1) || (tmpPos.y > 100 || tmpPos.y < 1)) continue;
        if (count > 20000) {
          // No encontró posición legal, vuelve a la última posición legal
          handleProtocol.console('No se encontró una posición válida, regresando a la última posición segura.', 'white', 1, 0, ws);
          numMap = user.map;
          tmpPos.x = user.pos.x;
          tmpPos.y = user.pos.y;
          found = true;
          break;
        }
      }
      // Si no encontró, vuelve a la última posición legal
      if (found || this.legalPos(tmpPos.x, tmpPos.y, numMap, user.navegando)) {
        user.map = Math.floor(numMap);
        user.pos.x = Math.floor(tmpPos.x);
        user.pos.y = Math.floor(tmpPos.y);
        vars.mapData[user.map][user.pos.y][user.pos.x].id = ws.id;
        handleProtocol.telepMe(ws.id, user.map, user.pos, ws);
        this.setNewAreas(ws);
        // Ensure NPCs are definitely sent after potential client race conditions:
        // resend area data shortly after teleport to fix transient invisible NPCs.
        try {
          setTimeout(() => { try { this.setNewAreas(ws); } catch (e) {} }, 120);
          setTimeout(() => { try { this.setNewAreas(ws); } catch (e) {} }, 420);
        } catch (e) { /* ignore */ }
      }
    } catch (err) { funct.dumpError(err); }
  }

  async getFreeSpace(ws: WebSocket & { id: string }, numMap: number, posX: number, posY: number): Promise<{ x: number; y: number } | undefined> {
    try {
      const user = vars.personajes[ws.id] as any;
      const tmpPos = { x: posX, y: posY };
      let count = 0, level = 1;
      while (!this.legalPos(tmpPos.x, tmpPos.y, numMap, user.navegando)) {
        if (count === 0) { tmpPos.x = posX - level; tmpPos.y = posY - level; } else { tmpPos.x++; }
        const filas = 3 * level - (level - 1);
        if (count % filas === 0 && count !== 0) { tmpPos.y++; tmpPos.x = posX - level; }
        count++;
        if (count == filas * filas) { count = 0; level++; }
        if ((tmpPos.x > 100 || tmpPos.x < 1) || (tmpPos.y > 100 || tmpPos.y < 1)) continue;
        if (count > 20000) { await this.saveOneCharacter(ws.id); this.closeForce(ws.id); return; }
      }
      return tmpPos;
    } catch (err) { funct.dumpError(err); }
  }

  puedePegar(_posX: number, _posY: number): boolean { return true; }

  limpiarItemsNewbie(idUser: string, sendPackets = false) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      const v = vars as any;
      const toRemove: string[] = [];
      for (const idPos in user.inv) {
        const item = user.inv[idPos];
        const datObj = (vars.datObj as any)[item.idItem];
        if (!datObj?.newbie) continue;
        // Unequip if equipped
        if (item.equipped) {
          switch (datObj.objType) {
            case v.objType.armaduras:
              user.idBody = this.bodyNaked(idUser);
              user.idItemBody = 0;
              if (sendPackets) this.loopArea(vars.clients[idUser] as any, (target: any) => { if (!target.isNpc) handleProtocol.changeRopa(idUser, user.idBody, 0, vars.clients[target.id]); });
              break;
            case v.objType.armas:
              user.idWeapon = 0;
              user.idItemWeapon = 0;
              if (sendPackets) this.loopArea(vars.clients[idUser] as any, (target: any) => { if (!target.isNpc) handleProtocol.changeWeapon(idUser, 0, 0, vars.clients[target.id]); });
              break;
            case v.objType.escudos:
              user.idShield = 0;
              user.idItemShield = 0;
              if (sendPackets) this.loopArea(vars.clients[idUser] as any, (target: any) => { if (!target.isNpc) handleProtocol.changeShield(idUser, 0, 0, vars.clients[target.id]); });
              break;
            case v.objType.cascos:
              user.idHelmet = 0;
              user.idItemHelmet = 0;
              if (sendPackets) this.loopArea(vars.clients[idUser] as any, (target: any) => { if (!target.isNpc) handleProtocol.changeHelmet(idUser, 0, 0, vars.clients[target.id]); });
              break;
            case v.objType.flechas:
              user.idItemArrow = 0;
              break;
          }
          item.equipped = 0;
        }
        toRemove.push(idPos);
      }
      if (toRemove.length === 0) return;
      for (const idPos of toRemove) {
        if (sendPackets) {
          this.quitarUserInvItem(idUser, idPos, user.inv[idPos]?.cant ?? 1);
        } else {
          delete user.inv[idPos];
        }
      }
      if (sendPackets) handleProtocol.console('Tus ítems newbie han sido removidos por llegar al nivel 13.', 'yellow', 1, 0, vars.clients[idUser]);
    } catch (err) { funct.dumpError(err); }
  }

  bodyNaked(idUser: string): number {
    try {
      const user = vars.personajes[idUser] as any;
      const v = vars as any;
      let $idBody = 0;
      if (user.idGenero == v.genero.hombre) {
        switch (user.idRaza) {
          case v.razas.humano: $idBody = 21; break;
          case v.razas.elfo: $idBody = 210; break;
          case v.razas.elfoDrow: $idBody = 32; break;
          case v.razas.enano: $idBody = 53; break;
          case v.razas.gnomo: $idBody = 222; break;
        }
      }
      if (user.idGenero == v.genero.mujer) {
        switch (user.idRaza) {
          case v.razas.humano: $idBody = 39; break;
          case v.razas.elfo: $idBody = 259; break;
          case v.razas.elfoDrow: $idBody = 40; break;
          case v.razas.enano: $idBody = 60; break;
          case v.razas.gnomo: $idBody = 260; break;
        }
      }
      return $idBody;
    } catch (err) { funct.dumpError(err); return 0; }
  }

  putBodyAndHeadDead(idUser: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      if (!user.navegando) {
        // idHead may be a number, string or JSON-encoded value. Parse safely.
        try {
          const { safeParseNumber } = require('./functions') as typeof import('./functions');
          user.idLastHead = safeParseNumber(user.idHead, user.idLastHead || 0);
        } catch (e) { user.idLastHead = Number(user.idLastHead) || 0; }
        user.idBody = 8; user.idHead = 500;
      }
      else { user.idBody = 87; }
      user.idWeapon = 0; user.idHelmet = 0; user.idShield = 0; user.dead = 1;
      user.idLastHelmet = 0; user.idLastWeapon = 0; user.idLastShield = 0;
      user.idItemBody = 0; user.idItemWeapon = 0; user.idItemArrow = 0; user.idItemShield = 0; user.idItemHelmet = 0;
      for (const idSlot in user.inv) user.inv[idSlot].equipped = 0;
      this.loopArea(vars.clients[idUser] as any, (target: any) => {
        if (!target.isNpc) handleProtocol.putBodyAndHeadDead(idUser, vars.clients[target.id]);
      });
    } catch (err) { funct.dumpError(err); }
  }

  revivirUsuario(idUser: string, reviveFraction?: number) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      user.idBody = this.bodyNaked(idUser);
      user.idHead = user.idLastHead;
      // Revive with a portion of max HP and no mana
      const MIN_REVIVE_FRACTION = typeof reviveFraction === 'number' ? reviveFraction : 0.2; // default 20%
      user.hp = Math.max(1, Math.floor((user.maxHp || 1) * MIN_REVIVE_FRACTION));
      user.mana = 0;
      user.dead = 0;
      this.setNewAreas(vars.clients[idUser] as any);
      handleProtocol.updateHP(user.hp, vars.clients[idUser]);
      // Ensure client knows mana was set to 0 on revive
      handleProtocol.updateMana(user.mana, vars.clients[idUser]);
      this.loopArea(vars.clients[idUser] as any, (target: any) => {
        if (!target.isNpc) handleProtocol.revivirUsuario(idUser, vars.clients[target.id]);
      });
    } catch (err) { funct.dumpError(err); }
  }

  checkUserLevel(idUser: string) {
  try {
    const handleProtocol = getHandleProtocol();
    const user = vars.personajes[idUser] as any;
    const client = vars.clients[idUser];
    const v = vars as any;

    if (user.exp < user.expNextLevel) {
      handleProtocol.actExp(user.exp, client);
      return;
    }

    const wasNewbie = user.level < 13;

    while (user.exp >= user.expNextLevel) {
      if (user.level >= 50) break;

      user.level++;
      user.exp -= user.expNextLevel;

      const XP_TABLE: Record<number, number> = {
          1: 1988, 2: 2_700, 3: 3_100, 4: 4_600, 5: 5_200, 6: 6_000, 7: 7_000,
          8: 8_200, 9: 9_600, 10: 10_200, 11: 15_000, 12: 22_200, 13: 24_700,
          14: 37_500, 15: 41_000, 16: 55_000, 17: 69_420, 18: 84_500, 19: 90_000,
          20: 110_000, 21: 145_000, 22: 176_000, 23: 192_000, 24: 210_000, 25: 232_000,
          26: 357_000, 27: 486_000, 28: 519_000, 29: 656_000, 30: 798_000, 31: 945_000,
          32: 1_397_000, 33: 2_455_000, 34: 3_520_000, 35: 4_620_000, 36: 5_735_000,
          37: 7_870_000, 38: 8_020_000, 39: 11_190_000, 40: 12_390_000, 41: 15_610_000,
          42: 18_870_000, 43: 22_170_000, 44: 32_520_000, 45: 43_100_000, 46: 76_810_000, 
          47: 145_110_000, 48: 230_485_000, 49: 332_935_000, 50: 452_460_000,
        };

      user.expNextLevel = XP_TABLE[user.level] ?? 500000000;

      // ==================== NUEVO BALANCE HP / MANA ====================

      // MANA: compute per-level increase from class cStats.manaInicial and user's base intelligence
      const intBase = Number(user.bkAttrInteligencia ?? user.attrInteligencia ?? 0);
      let manaModifier = 1;
      try {
        const cs = computeStartingStats({ idClase: user.idClase || 0, idRaza: user.idRaza || 1, idGenero: user.idGenero || 1, idBody: user.idBody || 0 }).cStats;
        manaModifier = Number((user.cStats && user.cStats.manaInicial) || cs?.manaInicial || 1);
      } catch (e) { manaModifier = Number(user.cStats?.manaInicial ?? 1); }

      const aumentoHP = (function() {
        // Compute HP increase from class cStats.modVida (rounded) and apply ±2 range
        let modVida = Number((user.cStats && user.cStats.modVida) ?? 0);
        if (!modVida || isNaN(modVida)) {
          try { modVida = Number(computeStartingStats({ idClase: user.idClase || 0, idRaza: user.idRaza || 1, idGenero: user.idGenero || 1, idBody: user.idBody || 0 }).cStats.modVida || 0); } catch (e) { modVida = 7; }
        }
        const base = Math.round(modVida);
        const minInc = Math.max(1, base - 2);
        const maxInc = Math.max(minInc, base + 2);
        return funct.randomIntFromInterval(minInc, maxInc);
      })();

      // New per-level mana: aumentoMana = floor(inteligencia_base * modifier)
      // modifier: 2.65 for mago, 2 for other mana-using classes
      const manaPerLevelModifier = (user.idClase === v.clases.mago) ? 2.65 : 2;
      const inteligenciaPromedio = Number(user.bkAttrInteligencia ?? user.attrInteligencia ?? 0);
      const aumentoMana = (user.maxMana > 0)
        ? Math.floor(inteligenciaPromedio * manaPerLevelModifier)
        : 0;

      // Aumento de golpe (mantengo tu lógica actual)
      let aumentoHIT = 0;
      switch (user.idClase) {
        case v.clases.guerrero:
        case v.clases.cazador:
        case v.clases.paladin:
        case v.clases.asesino:
          aumentoHIT = user.level > 35 ? 2 : 3;
          break;
        case v.clases.mago:
          aumentoHIT = 1;
          break;
        case v.clases.clerigo:
        case v.clases.bardo:
        case v.clases.druid:
          aumentoHIT = 2;
          break;
        default:
          aumentoHIT = 2;
      }

      user.maxHp += aumentoHP;
      user.hp = user.maxHp;

      if (aumentoMana > 0) {
        user.maxMana += aumentoMana;
      }
      // Al subir de nivel, recargar vida y maná al máximo
      user.mana = user.maxMana;

      user.minHit += aumentoHIT;
      user.maxHit += aumentoHIT;

      // Mensajes al usuario
      handleProtocol.console(`¡Has subido a nivel ${user.level}!`, 'red', 1, 0, client);
      handleProtocol.console(`¡Has ganado ${aumentoHP} puntos de vida!`, 'red', 1, 0, client);
      if (aumentoMana) handleProtocol.console(`¡Has ganado ${aumentoMana} puntos de maná!`, 'red', 1, 0, client);
      handleProtocol.console(`¡Tu golpe aumentó en ${aumentoHIT} puntos!`, 'red', 1, 0, client);

      handleProtocol.actMyLevel(idUser, client);

      // Limpieza de items newbie
      if (user.level >= 13) this.limpiarItemsNewbie(idUser, true);

      if (wasNewbie && user.level >= 13) {
        const mapInfo = (v.mapData[user.map] as any);
        if (mapInfo?.restringir === 'NEWBIE') {
          handleProtocol.console('Has alcanzado nivel 13. Serás teletransportado a Ullathorpe.', 'yellow', 1, 0, client);
          this.telep(vars.clients[idUser] as any, 1, 50, 50);
        }
      }
    }

    handleProtocol.actExp(user.exp, client);
  } catch (err) { funct.dumpError(err); }
}

  quitarUserInvItem(idUser: string, idPos: number | string, cant: number) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      const item = user.inv && user.inv[idPos];
      if (!item) return;
      item.cant = Number(item.cant || 0) - Number(cant || 0);
      handleProtocol.quitarUserInvItem(idUser, idPos, cant, vars.clients[idUser]);
      if (item.cant <= 0) {
        if (user.idItemArrow == idPos) user.idItemArrow = 0;
        delete user.inv[idPos];
      }
    } catch (err) { funct.dumpError(err); }
  }

  moveSpell = async (idUser: string, idPos: number | string, direction: number) => {
    try {
      const user = vars.personajes[idUser] as any;
      const sortedKeys = Object.keys(user.spells).map(Number).sort((a, b) => a - b);
      const currentIndex = sortedKeys.indexOf(Number(idPos));
      if (currentIndex === -1) return;
      const targetIndex = direction === 0 ? currentIndex - 1 : currentIndex + 1;
      if (targetIndex < 0 || targetIndex >= sortedKeys.length) return;
      const targetPos = sortedKeys[targetIndex];
      const temp = user.spells[idPos];
      user.spells[idPos] = user.spells[targetPos];
      user.spells[targetPos] = temp;
      const tmpSpells = Object.keys(user.spells).map(pos => ({ idPos: pos, idSpell: user.spells[pos].idSpell }));
      await characterService.update(String(user._id), { spells: tmpSpells, updatedAt: new Date() });
    } catch (err) { funct.dumpError(err); }
  };

  userSpellNpc(idUser: string, idNpc: string, idSpell: number): number | string {
    try {
      const handleProtocol = getHandleProtocol();
      const v = vars as any;
      const user = vars.personajes[idUser] as any;
      const npc = vars.npcs[idNpc] as any;
      const datSpell = vars.datSpell[idSpell] as any;
      let dmg: number | string = 0;
      let curo: number;

      // Bloquear ataque por hechizo a NPCs no agresivos en mapas protegidos
      if ((v.protectedMapIds || []).includes(Number(npc.map)) && (npc.movement !== 3)) {
        handleProtocol.console('No puedes atacar NPCs civiles en este mapa.', 'white', 0, 0, vars.clients[idUser]);
        return 0;
      }

      if (datSpell.paraliza) {
        if (npc.npcType == 6) { handleProtocol.console('Este hechizo no funciona sobre esta criatura.', 'white', 1, 0, vars.clients[idUser]); return 0; }
        npc.paralizado = 1; npc.cooldownParalizado = +Date.now(); dmg = 'Paraliza';
      } else if (datSpell.inmoviliza) {
        if (npc.npcType == 6) { handleProtocol.console('Este hechizo no funciona sobre esta criatura.', 'white', 1, 0, vars.clients[idUser]); return 0; }
        npc.inmovilizado = 1; npc.cooldownParalizado = +Date.now(); dmg = 'Inmoviliza';
      } else {
        if (datSpell.subeHp === 1) {
          curo = funct.randomIntFromInterval(datSpell.minHp, datSpell.maxHp);
          curo += Math.round((curo * (3 * user.level)) / 100);
          if (curo < 1) curo = 1;
          if (npc.hp + curo > npc.maxHp) curo = npc.maxHp - npc.hp;
          npc.hp += curo; dmg = -curo;
        } else if (datSpell.subeHp == 2) {
          dmg = funct.randomIntFromInterval(datSpell.minHp, datSpell.maxHp);
          dmg += Math.round(((dmg as number) * (3 * user.level)) / 100);
          if (datSpell.staffAffected && user.idClase == (vars as any).clases.mago && user.idItemWeapon) {
            const itemInventary = user.inv[user.idItemWeapon];
            if (itemInventary) {
              const itemWeapon = vars.datObj[itemInventary.idItem] as any;
              if (itemWeapon.staffDamageBonus > 0) dmg = Math.floor(((dmg as number) * (70 + itemWeapon.staffDamageBonus)) / 100);
            }
          }
          if ((dmg as number) < 1) dmg = 1;
          npc.hp -= dmg;
        }
      }

      handleProtocol.console(`Has lanzado ${datSpell.name} sobre ${npc.nameCharacter}`, 'red', 1, 0, vars.clients[idUser]);
      if ((dmg as number) > 0) {
        handleProtocol.console(`Le has quitado ${dmg} puntos de vida a ${npc.nameCharacter}`, 'red', 1, 0, vars.clients[idUser]);
        this.calcularExp(idUser, idNpc, dmg as number);
      } else if ((dmg as number) < 0) {
        handleProtocol.console(`Le has curado ${Math.abs(dmg as number)} puntos de vida a ${npc.nameCharacter}`, 'red', 1, 0, vars.clients[idUser]);
      }
      return dmg;
    } catch (err) { funct.dumpError(err); return 0; }
  }

  userSpellUser(idUser: string, idUserAttacked: string, idSpell: number): number | string {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      const userAttacked = vars.personajes[idUserAttacked] as any;
      const v = vars as any;

      // Load spell data early so we can make exceptions for non-offensive buffs
      const datSpell = v.datSpell[idSpell] as any;

      // Block PvP in safe/protected maps, but allow benign buffs (e.g. Celeridad/Fuerza/Invisibilidad)
      // to be cast on others while in safe zones.
      const isBenignBuff = datSpell && (
        datSpell.subeAg === 1 ||
        datSpell.subeFz === 1 ||
        datSpell.invisibilidad ||
        datSpell.subeHp === 1
      );

      // Bloquear PvP en mapas protegidos, salvo buffs benignos.
      if (!isBenignBuff && ((v.protectedMapIds || []).includes(Number(user.map)) || (v.protectedMapIds || []).includes(Number(userAttacked.map)))) {
        handleProtocol.console('No puedes atacar a otros personajes en este mapa.', 'white', 0, 0, v.clients[idUser]);
        return 0;
      }

      if ((v.mapData[user.map].pk) && !user.isNpc && idUser != idUserAttacked && !isBenignBuff &&
          (this.isSafeZone(user.map, user.pos.x, user.pos.y) || this.isSafeZone(userAttacked.map, userAttacked.pos.x, userAttacked.pos.y))) {
        handleProtocol.console('No puedes atacar a otro usuario estando en una zona segura.', 'white', 0, 0, v.clients[idUser]);
        return 0;
      }
      let dmg: number | string = 0;
      let maxAttr = 0;
      let curo: number;

      if (datSpell.paraliza) {
        if (idUser == idUserAttacked) { handleProtocol.console('¡No puedes atacarte a ti mismo!', 'white', 1, 0, v.clients[idUser]); return 0; }
        if (!user.criminal && !userAttacked.criminal) {
          if (user.seguroActivado) { handleProtocol.console('Debes desactivar el seguro para poder atacar a ciudadanos. ¡Te convertiras en un criminal!', 'white', 1, 0, v.clients[idUser]); return 0; }
          this.hacerCriminal(idUser);
        }
        userAttacked.paralizado = 1; userAttacked.cooldownParalizado = +Date.now();
        handleProtocol.inmo(idUserAttacked, 1, v.clients[idUserAttacked]); dmg = 'Paraliza';
      } else if (datSpell.inmoviliza) {
        if (idUser == idUserAttacked) { handleProtocol.console('¡No puedes atacarte a ti mismo!', 'white', 1, 0, v.clients[idUser]); return 0; }
        if (!user.criminal && !userAttacked.criminal) {
          if (user.seguroActivado) { handleProtocol.console('Debes desactivar el seguro para poder atacar a ciudadanos. ¡Te convertiras en un criminal!', 'white', 1, 0, v.clients[idUser]); return 0; }
          this.hacerCriminal(idUser);
        }
        userAttacked.inmovilizado = 1; userAttacked.cooldownParalizado = +Date.now();
        handleProtocol.inmo(idUserAttacked, 1, v.clients[idUserAttacked]); dmg = 'Inmoviliza';
      } else if (datSpell.invisibilidad) {
        userAttacked.invisible = 1;
        handleProtocol.invisible(1, v.clients[idUserAttacked]);
        this.deleteUserToAllNpcs(idUserAttacked);
        // Hide from all nearby players
        this.loopArea(v.clients[idUserAttacked], (target: any) => {
          if (!target.isNpc && target.id !== idUserAttacked) {
            handleProtocol.deleteCharacter(idUserAttacked, v.clients[target.id]);
          }
        });
        clearTimeout(userAttacked.invisibleTimer);

        const baseMs = (userAttacked.idClase === v.clases.asesino || userAttacked.idClase === v.clases.cazador)
          ? (v.SPECIAL_HIDE_DURATION_MS || 20000)
          : (v.BASE_HIDE_DURATION_MS || 10000);
        const duration = baseMs;
        const flashDuration = 600; // ms the ghost is visible
        const t1 = Math.round(duration * 0.33);
        const t2 = Math.round(duration * 0.66);

        const scheduleFlash = (when: number) => {
          setTimeout(() => {
            const u = v.personajes[idUserAttacked];
            if (!u || !u.invisible) return;
            u.ghost = 1;
            // show briefly to players with ghost flag
            this.loopArea(v.clients[idUserAttacked], (target: any) => {
              if (!target.isNpc && target.id !== idUserAttacked) {
                handleProtocol.sendCharacter(u);
                getSocket().send(v.clients[target.id]);
              }
            });
            setTimeout(() => {
              const uu = v.personajes[idUserAttacked];
              if (!uu || !uu.invisible) return;
              uu.ghost = 0;
              this.loopArea(v.clients[idUserAttacked], (target: any) => {
                if (!target.isNpc && target.id !== idUserAttacked) {
                  handleProtocol.deleteCharacter(idUserAttacked, v.clients[target.id]);
                }
              });
            }, flashDuration);
          }, when);
        };

        scheduleFlash(t1);
        scheduleFlash(t2);

        userAttacked.invisibleTimer = setTimeout(() => {
          const u = v.personajes[idUserAttacked];
          if (u) {
            u.invisible = 0;
            if (v.clients[idUserAttacked]) handleProtocol.invisible(0, v.clients[idUserAttacked]);
            // Re-reveal to nearby players and re-add to NPC areas
            this.loopArea(v.clients[idUserAttacked], (target: any) => {
              if (!target.isNpc && target.id !== idUserAttacked) {
                handleProtocol.sendCharacter(u);
                getSocket().send(v.clients[target.id]);
              }
              if (target.isNpc && v.areaNpc[target.id]) {
                if (v.areaNpc[target.id].indexOf(idUserAttacked) < 0) v.areaNpc[target.id].push(idUserAttacked);
              }
            });
          }
        }, duration);
        dmg = 'Invisibilidad';
      } else if (datSpell.removerParalisis) {
        if (!userAttacked.paralizado && !userAttacked.inmovilizado) {
          handleProtocol.console('Ese personaje no esta paralizado ni inmovilizado.', 'white', 1, 0, v.clients[idUser]);
          return 0;
        }
        userAttacked.paralizado = 0; userAttacked.inmovilizado = 0;
        handleProtocol.inmo(idUserAttacked, 0, v.clients[idUserAttacked]);
        handleProtocol.console(`${user.nameCharacter} te removió la parálisis.`, 'white', 1, 0, v.clients[idUserAttacked]);
        dmg = 'Remueve Parálisis';
      } else if (datSpell.revivir) {
        if (!userAttacked.dead) { handleProtocol.console('Ese personaje no está muerto.', 'white', 1, 0, v.clients[idUser]); return 0; }
        // Spell revive: resurrect with 1% of max HP
        this.revivirUsuario(idUserAttacked, 0.01);
        handleProtocol.console(`Has resucitado a ${userAttacked.nameCharacter}.`, 'red', 1, 0, v.clients[idUser]);
        handleProtocol.console(`${user.nameCharacter} te ha resucitado.`, 'red', 1, 0, v.clients[idUserAttacked]);
        dmg = 'Revive';
      } else {
        if (datSpell.subeHp === 1) {
          curo = funct.randomIntFromInterval(datSpell.minHp, datSpell.maxHp);
          curo += Math.round((curo * (3 * user.level)) / 100);
          if (curo < 1) curo = 1;
          if (userAttacked.hp + curo > userAttacked.maxHp) curo = userAttacked.maxHp - userAttacked.hp;
          userAttacked.hp += curo; dmg = -curo;
        } else if (datSpell.subeHp == 2) {
          if (idUser == idUserAttacked) { handleProtocol.console('¡No puedes atacarte a ti mismo!', 'white', 1, 0, v.clients[idUser]); return 0; }
          if (!user.criminal && !userAttacked.criminal &&
            (v.mapa[user.map][user.pos.y][user.pos.x].trigger != 6 || v.mapa[userAttacked.map][userAttacked.pos.y][userAttacked.pos.x].trigger != 6)) {
            if (user.seguroActivado) { handleProtocol.console('Debes desactivar el seguro para poder atacar a ciudadanos (S). ¡Te convertiras en un criminal!', 'white', 1, 0, v.clients[idUser]); return 0; }
            this.hacerCriminal(idUser);
          }
          dmg = funct.randomIntFromInterval(datSpell.minHp, datSpell.maxHp);
          dmg += Math.round(((dmg as number) * (3 * user.level)) / 100);
          if (datSpell.staffAffected && user.idClase == v.clases.mago && user.idItemWeapon) {
            const itemInventary = user.inv[user.idItemWeapon];
            if (itemInventary) {
              const itemWeapon = v.datObj[itemInventary.idItem];
              if (itemWeapon.staffDamageBonus > 0) dmg = Math.floor(((dmg as number) * (70 + itemWeapon.staffDamageBonus)) / 100);
            }
          }
          if (userAttacked.idItemHelmet) {
            const itemInventaryHelmet = userAttacked.inv[userAttacked.idItemHelmet];
            if (itemInventaryHelmet) {
              const itemHelmet = v.datObj[itemInventaryHelmet.idItem];
              if (itemHelmet.minDefMag && itemHelmet.maxDefMag) dmg -= funct.randomIntFromInterval(itemHelmet.minDefMag, itemHelmet.maxDefMag);
            }
          }
          if ((dmg as number) < 1) dmg = 1;
          userAttacked.hp -= dmg;
          if (!userAttacked.isNpc) cancelarSalir(idUserAttacked);
        } else if (datSpell.subeAg === 1) {
          maxAttr = (RAZA_BASE_STATS[Number(userAttacked.idRaza) || 1]?.agilidad ?? userAttacked.bkAttrAgilidad) + (RAZA_BUFF_INCREMENT[Number(userAttacked.idRaza) || 1]?.agilidad ?? 19);
          if (userAttacked.attrAgilidad < maxAttr) {
            userAttacked.attrAgilidad += funct.randomIntFromInterval(datSpell.minAg, datSpell.maxAg);
            if (userAttacked.attrAgilidad > maxAttr) userAttacked.attrAgilidad = maxAttr;
          }
          // Set expiry timestamp and schedule removal
          const nowAg = Date.now();
          userAttacked.buffAgilidadExpiry = nowAg + v.cooldownFA;
          userAttacked.cooldownAgilidad = nowAg;
          clearTimeout(userAttacked.buffAgilidadTimer);
          userAttacked.buffAgilidadTimer = setTimeout(() => {
            const u = v.personajes[idUserAttacked];
            if (u) {
              const ts = u.buffAgilidadExpiry || 0;
              if (Date.now() >= ts) {
                u.attrAgilidad = u.bkAttrAgilidad;
                u.buffAgilidadExpiry = undefined;
                if (v.clients[idUserAttacked]) handleProtocol.updateAgilidad(u.attrAgilidad, v.clients[idUserAttacked], 0);
              }
            }
          }, v.cooldownFA);
          handleProtocol.updateAgilidad(userAttacked.attrAgilidad, v.clients[idUserAttacked], (userAttacked.buffAgilidadExpiry - nowAg));
          // If the fuerza buff is already active on the target, refresh its expiry too (do NOT activate it if it wasn't active)
          const nowAgAny = Date.now();
          if (userAttacked.buffFuerzaExpiry && userAttacked.buffFuerzaExpiry > nowAgAny) {
            userAttacked.buffFuerzaExpiry = nowAgAny + v.cooldownFA;
            userAttacked.cooldownFuerza = nowAgAny;
            clearTimeout(userAttacked.buffFuerzaTimer);
            userAttacked.buffFuerzaTimer = setTimeout(() => {
              const u = v.personajes[idUserAttacked];
              if (u) {
                const ts = u.buffFuerzaExpiry || 0;
                if (Date.now() >= ts) {
                  u.attrFuerza = u.bkAttrFuerza;
                  u.buffFuerzaExpiry = undefined;
                  if (v.clients[idUserAttacked]) handleProtocol.updateFuerza(u.attrFuerza, v.clients[idUserAttacked], 0);
                }
              }
            }, v.cooldownFA);
            handleProtocol.updateFuerza(userAttacked.attrFuerza, v.clients[idUserAttacked], (userAttacked.buffFuerzaExpiry - nowAgAny));
          }
          dmg = 'Agilidad';
        } else if (datSpell.subeFz === 1) {
          maxAttr = (RAZA_BASE_STATS[Number(userAttacked.idRaza) || 1]?.fuerza ?? userAttacked.bkAttrFuerza) + (RAZA_BUFF_INCREMENT[Number(userAttacked.idRaza) || 1]?.fuerza ?? 19);
          if (userAttacked.attrFuerza < maxAttr) {
            userAttacked.attrFuerza += funct.randomIntFromInterval(datSpell.minFz, datSpell.maxFz);
            if (userAttacked.attrFuerza > maxAttr) userAttacked.attrFuerza = maxAttr;
          }
          const nowFz = Date.now();
          userAttacked.buffFuerzaExpiry = nowFz + v.cooldownFA;
          userAttacked.cooldownFuerza = nowFz;
          clearTimeout(userAttacked.buffFuerzaTimer);
          userAttacked.buffFuerzaTimer = setTimeout(() => {
            const u = v.personajes[idUserAttacked];
            if (u) {
              const ts = u.buffFuerzaExpiry || 0;
              if (Date.now() >= ts) {
                u.attrFuerza = u.bkAttrFuerza;
                u.buffFuerzaExpiry = undefined;
                if (v.clients[idUserAttacked]) handleProtocol.updateFuerza(u.attrFuerza, v.clients[idUserAttacked], 0);
              }
            }
          }, v.cooldownFA);
          handleProtocol.updateFuerza(userAttacked.attrFuerza, v.clients[idUserAttacked], (userAttacked.buffFuerzaExpiry - nowFz));
          // If the agilidad buff is already active on the target, refresh its expiry too (do NOT activate it if it wasn't active)
          const nowFAny = Date.now();
          if (userAttacked.buffAgilidadExpiry && userAttacked.buffAgilidadExpiry > nowFAny) {
            userAttacked.buffAgilidadExpiry = nowFAny + v.cooldownFA;
            userAttacked.cooldownAgilidad = nowFAny;
            clearTimeout(userAttacked.buffAgilidadTimer);
            userAttacked.buffAgilidadTimer = setTimeout(() => {
              const u = v.personajes[idUserAttacked];
              if (u) {
                const ts = u.buffAgilidadExpiry || 0;
                if (Date.now() >= ts) {
                  u.attrAgilidad = u.bkAttrAgilidad;
                  u.buffAgilidadExpiry = undefined;
                  if (v.clients[idUserAttacked]) handleProtocol.updateAgilidad(u.attrAgilidad, v.clients[idUserAttacked], 0);
                }
              }
            }, v.cooldownFA);
            handleProtocol.updateAgilidad(userAttacked.attrAgilidad, v.clients[idUserAttacked], (userAttacked.buffAgilidadExpiry - nowFAny));
          }
          dmg = 'Fuerza';
        } else if (datSpell.subeAg === 2) {
          if (idUser == idUserAttacked) { handleProtocol.console('¡No puedes atacarte a ti mismo!', 'white', 1, 0, v.clients[idUser]); return 0; }
          if (!user.criminal && !userAttacked.criminal) {
            if (user.seguroActivado) { handleProtocol.console('Debes desactivar el seguro para poder atacar a ciudadanos (S). ¡Te convertiras en un criminal!', 'white', 1, 0, v.clients[idUser]); return 0; }
            this.hacerCriminal(idUser);
          }
          const minAg = Math.max(1, (RAZA_BASE_STATS[Number(userAttacked.idRaza) || 1]?.agilidad ?? userAttacked.bkAttrAgilidad) - (RAZA_BUFF_INCREMENT[Number(userAttacked.idRaza) || 1]?.agilidad ?? 19));
          if (userAttacked.attrAgilidad > minAg) {
            userAttacked.attrAgilidad -= funct.randomIntFromInterval(datSpell.minAg, datSpell.maxAg);
            if (userAttacked.attrAgilidad < minAg) userAttacked.attrAgilidad = minAg;
          }
          const nowAgDeb = Date.now();
          userAttacked.buffAgilidadExpiry = nowAgDeb + v.cooldownFA;
          userAttacked.cooldownAgilidad = nowAgDeb; dmg = 'Torpeza';
          handleProtocol.updateAgilidad(userAttacked.attrAgilidad, v.clients[idUserAttacked], (userAttacked.buffAgilidadExpiry - nowAgDeb));
          clearTimeout(userAttacked.buffAgilidadTimer);
          userAttacked.buffAgilidadTimer = setTimeout(() => {
            const u = v.personajes[idUserAttacked];
            if (u) {
              const ts = u.buffAgilidadExpiry || 0;
              if (Date.now() >= ts) {
                u.attrAgilidad = u.bkAttrAgilidad;
                u.buffAgilidadExpiry = undefined;
                if (v.clients[idUserAttacked]) handleProtocol.updateAgilidad(u.attrAgilidad, v.clients[idUserAttacked], 0);
              }
            }
          }, v.cooldownFA);
        } else if (datSpell.subeFz === 2) {
          if (idUser == idUserAttacked) { handleProtocol.console('¡No puedes atacarte a ti mismo!', 'white', 1, 0, v.clients[idUser]); return 0; }
          if (!user.criminal && !userAttacked.criminal) {
            if (user.seguroActivado) { handleProtocol.console('Debes desactivar el seguro para poder atacar a ciudadanos (S). ¡Te convertiras en un criminal!', 'white', 1, 0, v.clients[idUser]); return 0; }
            this.hacerCriminal(idUser);
          }
          const minFz = Math.max(1, (RAZA_BASE_STATS[Number(userAttacked.idRaza) || 1]?.fuerza ?? userAttacked.bkAttrFuerza) - (RAZA_BUFF_INCREMENT[Number(userAttacked.idRaza) || 1]?.fuerza ?? 19));
          if (userAttacked.attrFuerza > minFz) {
            userAttacked.attrFuerza -= funct.randomIntFromInterval(datSpell.minFz, datSpell.maxFz);
            if (userAttacked.attrFuerza < minFz) userAttacked.attrFuerza = minFz;
          }
          const nowFzDeb = Date.now();
          userAttacked.buffFuerzaExpiry = nowFzDeb + v.cooldownFA;
          userAttacked.cooldownFuerza = nowFzDeb; dmg = 'Debilidad';
          clearTimeout(userAttacked.buffFuerzaTimer);
          userAttacked.buffFuerzaTimer = setTimeout(() => {
            const u = v.personajes[idUserAttacked];
            if (u) {
              const ts = u.buffFuerzaExpiry || 0;
              if (Date.now() >= ts) {
                u.attrFuerza = u.bkAttrFuerza;
                u.buffFuerzaExpiry = undefined;
                if (v.clients[idUserAttacked]) handleProtocol.updateFuerza(u.attrFuerza, v.clients[idUserAttacked], 0);
              }
            }
          }, v.cooldownFA);
        }
      }

      if (idUser == idUserAttacked) {
        handleProtocol.console(`Has lanzado ${datSpell.name} sobre ti.`, 'red', 1, 0, v.clients[idUser]);
      } else {
        handleProtocol.console(`Has lanzado ${datSpell.name} sobre ${userAttacked.nameCharacter}`, 'red', 1, 0, v.clients[idUser]);
        handleProtocol.console(`${user.nameCharacter} ha lanzado ${datSpell.name} sobre ti`, 'red', 1, 0, v.clients[idUserAttacked]);
      }
      if ((dmg as number) > 0) {
        handleProtocol.console(`Le has quitado ${dmg} puntos de vida a ${userAttacked.nameCharacter}`, 'red', 1, 0, v.clients[idUser]);
        handleProtocol.console(`${user.nameCharacter} te ha quitado ${dmg} puntos de vida`, 'red', 1, 0, v.clients[idUserAttacked]);
      } else if ((dmg as number) < 0) {
        handleProtocol.console(`Le has curado ${Math.abs(dmg as number)} puntos de vida a ${userAttacked.nameCharacter}`, 'red', 1, 0, v.clients[idUser]);
        handleProtocol.console(`${user.nameCharacter} te ha curado ${Math.abs(dmg as number)} puntos de vida`, 'red', 1, 0, v.clients[idUserAttacked]);
      }
      return dmg;
    } catch (err) { funct.dumpError(err); return 0; }
  }

  // --- Spell casting manager (Option A) ----------------------------------
  startSpellCasting(idUser: string, idSpell: number, x: number, y: number) {
    try {
      const v = vars as any;
      const user = v.personajes[idUser];
      if (!user) return;
      const datSpell = v.datSpell[idSpell] || {};
      const castMs = Number(datSpell.castTime || datSpell.time || datSpell.castMs || 0);

      // Ensure we don't have a previous timer lingering
      if (user.spellCasting && user.spellCasting.castTimer) {
        clearTimeout(user.spellCasting.castTimer as any);
        user.spellCasting.castTimer = undefined;
      }

      // If protocol already set user.spellCasting (lock), prefer it; otherwise create minimal entry
      if (!user.spellCasting) {
        user.spellCasting = { idSpell, targetId: v.mapData[user.map]?.[y]?.[x]?.id || 0, targetX: x, targetY: y, startedAt: Date.now() };
      }

      if (castMs > 0) {
        user.spellCasting.castTimer = setTimeout(() => {
          try { (this as any).resolveSpell(idUser); } catch (err) { funct.dumpError(err); }
        }, castMs);
      } else {
        // Immediate resolution for zero-cast spells
        setImmediate(() => { try { (this as any).resolveSpell(idUser); } catch (err) { funct.dumpError(err); } });
      }
    } catch (err) { funct.dumpError(err); }
  }

  resolveSpell(idUser: string) {
  try {
    const handleProtocol = getHandleProtocol();
    const respawn = require('./respawn');
    const v = vars as any;
    const user = v.personajes[idUser];
    if (!user || !user.spellCasting) return;

    const sc = user.spellCasting as any;
    const datSpell = v.datSpell[sc.idSpell] || {};

    if (sc.castTimer) { clearTimeout(sc.castTimer as any); sc.castTimer = undefined; }

    const target = v.npcs[sc.targetId] || v.personajes[sc.targetId];

    // ── Validaciones mínimas ──────────────────────────────────────
    // Allow targeting dead players only for spells flagged with `revivir`.
    if (!target) {
      user.spellsErrados = (user.spellsErrados || 0) + 1;
      user.spellCasting = undefined;
      return;
    }
    if (target.dead) {
      const isReviveSpell = Boolean(datSpell.revivir);
      // If it's not a revive spell, abort. If it is, only allow reviving players (not NPCs).
      if (!isReviveSpell || target.isNpc) {
        user.spellsErrados = (user.spellsErrados || 0) + 1;
        user.spellCasting = undefined;
        return;
      }
    }
    if (target.map !== user.map) {
      user.spellsErrados = (user.spellsErrados || 0) + 1;
      user.spellCasting = undefined;
      return;
    }
    // Rango basado en posición ACTUAL de ambos (no la posición bloqueada al inicio del casteo)
    const spellRange = datSpell.range || 13;
    const dist = Math.max(
      Math.abs((target.pos?.x ?? 0) - (user.pos?.x ?? 0)),
      Math.abs((target.pos?.y ?? 0) - (user.pos?.y ?? 0))
    );
    if (dist > spellRange) {
      user.spellsErrados = (user.spellsErrados || 0) + 1;
      user.spellCasting = undefined;
      return;
    }
    if (user.mana < (datSpell.manaRequired || 0)) {
      user.spellsErrados = (user.spellsErrados || 0) + 1;
      user.spellCasting = undefined;
      return;
    }
    // ─────────────────────────────────────────────────────────────

    const dmg = target.isNpc
      ? (this as any).userSpellNpc(idUser, sc.targetId, sc.idSpell)
      : (this as any).userSpellUser(idUser, sc.targetId, sc.idSpell);

    if (dmg !== 0) {
      user.mana -= (datSpell.manaRequired || 0);
      handleProtocol.updateMana(user.mana, v.clients[idUser]);

      this.loopArea(v.clients[idUser], (client: any) => {
        if (!client.isNpc) {
          handleProtocol.animFX(sc.targetId, datSpell.fxGrh, v.clients[client.id]);
          handleProtocol.playSound(sc.targetId, datSpell.wav, v.clients[client.id]);
          handleProtocol.dialog(idUser, datSpell.palabrasMagicas, '', '#E69500', 0, v.clients[client.id], 1);
        }
      });

      try { respawn.muere(v.clients[idUser], sc.targetId); } catch (e) { /* ignore */ }
      user.spellsAcertados = (user.spellsAcertados || 0) + 1;
    } else {
      user.spellsErrados = (user.spellsErrados || 0) + 1;
    }

    user.spellCasting = undefined;
  } catch (err) { funct.dumpError(err); }
}

  cancelSpellCasting(idUser: string, reason?: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const v = vars as any;
      const user = v.personajes[idUser];
      if (!user || !user.spellCasting) return;
      if (user.spellCasting.castTimer) clearTimeout(user.spellCasting.castTimer as any);
      user.spellCasting = undefined;
      handleProtocol.console(`[Servidor] Tu casteo fue cancelado.${reason ? ' (' + reason + ')' : ''}`, '#FF4444', 0, 0, v.clients[idUser]);
    } catch (err) { funct.dumpError(err); }
  }

  calcularDmg(idUser: string): number {
    try {
      const user = vars.personajes[idUser] as any;
      const v = vars as any;
      let dmgArma = 0, dmgMaxArma = 0, modClase = 0;

      if (user.idItemWeapon) {
        const itemInventary = user.inv[user.idItemWeapon];
        const idItem = itemInventary.idItem;
        const itemWeapon = v.datObj[idItem];
        dmgArma = funct.randomIntFromInterval(itemWeapon.minHit, itemWeapon.maxHit);
        if (itemWeapon.proyectil) {
          const itemInventaryArrow = user.inv[user.idItemArrow];
          if (!itemInventaryArrow) return 0;
          const itemArrow = v.datObj[itemInventaryArrow.idItem];
          dmgArma += funct.randomIntFromInterval(itemArrow.minHit, itemArrow.maxHit);
          modClase = v.modDmgProyectiles[user.idClase];
        } else {
          modClase = v.modDmgArmas[user.idClase];
        }
        dmgMaxArma = itemWeapon.maxHit;
      } else {
        dmgArma = funct.randomIntFromInterval(4, 9);
        modClase = v.modDmgWrestling[user.idClase];
        dmgMaxArma = 9;
      }

      const dmgUser = funct.randomIntFromInterval(user.minHit || 0, user.maxHit || 0);
      const fuerza = user.attrFuerza || 15;
      const dmg = Math.floor((dmgArma + (dmgMaxArma / 5) * Math.max(0, fuerza - 15) + dmgUser) * modClase);
      // Level-based additive bonus: starts at level 1, scaled by 1.5 per level above 1
      const levelBonus = Math.floor(1.5 * Math.max((user.level || 0) - 1, 0));
      const finalDmg = Math.max(1, dmg + levelBonus);
      return isNaN(finalDmg) || finalDmg < 0 ? 0 : finalDmg;
    } catch (err) { funct.dumpError(err); return 0; }
  }

  userDmgNpc(idUser: string, idNpc: string): number | string {
    try {
      const handleProtocol = getHandleProtocol();
      const npc = vars.npcs[idNpc] as any;
      const v = vars as any;
      // Bloquear ataque a NPCs vendedores/civiles
      const npcTypesNoAtacables = [v.npcType.sacerdote, v.npcType.banquero, v.npcType.noble, v.npcType.comerciante, v.npcType.entrenador, v.npcType.timbero, v.npcType.gobernador];
      if (npcTypesNoAtacables.includes(npc.npcType)) {
        handleProtocol.console('No puedes atacar a este NPC.', 'white', 0, 0, vars.clients[idUser]);
        return 0;
      }
      // Bloquear ataque a cualquier NPC en zona segura salvo bichos hostiles (comun, dragon)
      const cell = v.mapa[npc.map]?.[npc.pos.y]?.[npc.pos.x];
      if (cell?.trigger === 6 && ![v.npcType.comun, v.npcType.dragon].includes(npc.npcType)) {
        handleProtocol.console('No puedes atacar NPCs civiles en zona segura.', 'white', 0, 0, vars.clients[idUser]);
        return 0;
      }
      // Bloquear ataque a NPCs no agresivos en mapas protegidos
      if ((v.protectedMapIds || []).includes(Number(npc.map)) && (npc.movement !== 3)) {
        handleProtocol.console('No puedes atacar NPCs civiles en este mapa.', 'white', 0, 0, vars.clients[idUser]);
        return 0;
      }
      const poderAtaque = this.poderAtaqueArma(idUser);
      const probExito = Math.max(10, Math.min(90, 50 + (poderAtaque - npc.poderEvasion) * 0.4));
      if (funct.randomIntFromInterval(1, 100) <= probExito) {
        let dmg = this.calcularDmg(idUser);
        dmg -= (npc.def || 0);
        if (isNaN(dmg) || dmg < 1) dmg = 1;
        npc.hp -= dmg;
        handleProtocol.console(`Le has pegado a ${npc.nameCharacter} por ${dmg}`, 'red', 1, 0, vars.clients[idUser]);
        this.calcularExp(idUser, idNpc, dmg);
        if (npc.hp > 0 && this.puedeApu(idUser)) this.apuNpc(idUser, idNpc, dmg);
        return dmg;
      } else { return '¡Fallas!'; }
    } catch (err) { funct.dumpError(err); return 0; }
  }

  userDmgUser(idUser: string, idUserAttacked: string): number | string | undefined {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      const userAttacked = vars.personajes[idUserAttacked] as any;
      const v = vars as any;

      // Bloquear PvP en mapas protegidos
      if ((v.protectedMapIds || []).includes(Number(user.map)) || (v.protectedMapIds || []).includes(Number(userAttacked.map))) {
        handleProtocol.console('No puedes atacar a otros personajes en este mapa.', 'white', 0, 0, v.clients[idUser]);
        return;
      }
      if (idUser == idUserAttacked) { handleProtocol.console('¡No puedes atacarte a ti mismo!', 'white', 0, 0, v.clients[idUser]); return; }
      // Bloquear ataque si cualquiera de los dos está en zona segura
      if (v.mapData[user.map].pk && !userAttacked.isNpc && idUser != idUserAttacked &&
        (this.isSafeZone(user.map, user.pos.x, user.pos.y) || this.isSafeZone(userAttacked.map, userAttacked.pos.x, userAttacked.pos.y))) {
        handleProtocol.console('No puedes atacar a otro usuario estando en una zona segura.', 'white', 0, 0, v.clients[idUser]);
        return;
      }

      const poderAtaque = this.poderAtaqueArma(idUser);
      let userAttackedEvasion = this.poderEvasion(idUserAttacked);
      if (userAttacked.idItemShield) userAttackedEvasion += this.poderEvasionEscudo(idUserAttacked);
      const probExito = Math.max(10, Math.min(90, 50 + (poderAtaque - userAttackedEvasion) * 0.4));
      const userImpacto = funct.randomIntFromInterval(1, 100) <= probExito;
      let dmg: number | string = 0;

      if (!user.criminal && !userAttacked.criminal &&
        (v.mapa[user.map][user.pos.y][user.pos.x].trigger != 6 || v.mapa[userAttacked.map][userAttacked.pos.y][userAttacked.pos.x].trigger != 6)) {
        if (user.seguroActivado) { handleProtocol.console('Debes desactivar el seguro para poder atacar a ciudadanos (S). ¡Te convertiras en un criminal!', 'white', 1, 0, v.clients[idUser]); return; }
        this.hacerCriminal(idUser);
      }

      if (userImpacto) {
        dmg = this.calcularDmg(idUser);
        const lugarCuerpo = funct.randomIntFromInterval(v.partesCuerpo.cabeza, v.partesCuerpo.torso);
        let absorbeDmg = 0;
        if (lugarCuerpo == v.partesCuerpo.cabeza) {
          if (userAttacked.idItemHelmet) {
            const itemHelmet = v.datObj[userAttacked.inv[userAttacked.idItemHelmet].idItem];
            absorbeDmg = funct.randomIntFromInterval(itemHelmet.minDef, itemHelmet.maxDef);
          }
        } else {
          let minDef = 0, maxDef = 0;
          if (userAttacked.idItemBody) { const ib = v.datObj[userAttacked.inv[userAttacked.idItemBody].idItem]; minDef = ib.minDef; maxDef = ib.maxDef; }
          if (userAttacked.idItemShield) { const is = v.datObj[userAttacked.inv[userAttacked.idItemShield].idItem]; minDef += is.minDef; maxDef += is.maxDef; }
          if (maxDef > 0) absorbeDmg = funct.randomIntFromInterval(minDef, maxDef);
        }
        dmg -= absorbeDmg;
        if (dmg < 1) dmg = 1;
        userAttacked.hp -= dmg;
        if (!userAttacked.isNpc) cancelarSalir(idUserAttacked);
        handleProtocol.updateHP(userAttacked.hp, v.clients[idUserAttacked]);

        // Cancel any spell casting the attacked user was performing
        try { (this as any).cancelSpellCasting(idUserAttacked, 'recibio daño'); } catch (e) { /* ignore */ }

        const bodyPartNames: Record<number, [string, string]> = {
          [v.partesCuerpo.cabeza]: ['la cabeza', 'la cabeza'],
          [v.partesCuerpo.piernaIzquierda]: ['la pierna izquierda', 'la pierna izquierda'],
          [v.partesCuerpo.piernaDerecha]: ['la pierna derecha', 'la pierna derecha'],
          [v.partesCuerpo.brazoDerecho]: ['el brazo derecho', 'el brazo derecho'],
          [v.partesCuerpo.brazoIzquierdo]: ['el brazo izquierdo', 'el brazo izquierdo'],
          [v.partesCuerpo.torso]: ['el torso', 'el torso'],
        };
        const [parteTo, parteA] = bodyPartNames[lugarCuerpo] || ['el cuerpo', 'el cuerpo'];
        handleProtocol.console(`${user.nameCharacter} te ha pegado en ${parteTo} por ${dmg}`, 'red', 1, 0, v.clients[idUserAttacked]);
        handleProtocol.console(`Le has pegado a ${userAttacked.nameCharacter} en ${parteA} por ${dmg}`, 'red', 1, 0, v.clients[idUser]);



        if (userAttacked.hp > 0 && this.puedeApu(idUser)) this.apuUser(idUser, idUserAttacked, dmg as number);
      } else {
        let rechazo = false;
        if (userAttacked.idItemShield) {
          const skillDefensa = this.getSkillDefensa(idUserAttacked);
          const skillTacticasCombate = this.getSkillTacticasCombate(idUserAttacked);
          if (skillDefensa + skillTacticasCombate > 0) {
            const probRechazo = Math.max(10, Math.min(90, (100 * skillDefensa) / (skillDefensa + skillTacticasCombate)));
            rechazo = funct.randomIntFromInterval(1, 100) <= probRechazo;
          }
        }
        dmg = '¡Fallas!';
        if (rechazo) {
          handleProtocol.console(`¡Has bloqueado el golpe con el escudo a ${user.nameCharacter}!`, 'red', 1, 0, v.clients[idUserAttacked]);
          handleProtocol.console(`${userAttacked.nameCharacter} te ha bloqueado el ataque con el escudo.`, 'red', 1, 0, v.clients[idUser]);

        } else {
          handleProtocol.console(`${user.nameCharacter} ha fallado un golpe.`, 'red', 1, 0, v.clients[idUserAttacked]);
          handleProtocol.console(`Le has fallado un golpe a  ${userAttacked.nameCharacter}`, 'red', 1, 0, v.clients[idUser]);
        }
      }

      if (userAttacked.meditar) {
        userAttacked.meditar = false;
        handleProtocol.console('Terminas de meditar.', 'white', 0, 0, v.clients[idUserAttacked]);
        this.loopArea(v.clients[idUserAttacked], (client: any) => {
          if (!client.isNpc) handleProtocol.animFX(idUserAttacked, 0, v.clients[client.id]);
        });
      }
      return dmg;
    } catch (err) { funct.dumpError(err); }
  }

  apuNpc(idUser: string, idNpc: string, dmg: number) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      const npc = vars.npcs[idNpc] as any;
      const v = vars as any;
      let probExito = 0;
      const skillApu = this.getSkillApu(idUser);
      if (user.idClase == v.clases.asesino) { probExito = 24; }
      else if (user.idClase == v.clases.clerigo || user.idClase == v.clases.paladin) {
        probExito = Math.floor(((0.000003 * skillApu + 0.0006) * skillApu + 0.0107) * skillApu + 4.93);
      } else { probExito = Math.floor(0.0361 * skillApu + 4.39); }
      if (funct.randomIntFromInterval(0, 100) < probExito) {
        npc.hp -= dmg * 2;
        handleProtocol.console(`¡Has apuñalado a ${npc.nameCharacter} por ${dmg * 2}!`, 'red', 1, 0, v.clients[idUser]);
        this.calcularExp(idUser, idNpc, dmg * 2);
      }
    } catch (err) { funct.dumpError(err); }
  }

  apuUser(idUser: string, idUserAttacked: string, dmg: number) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      const userAttacked = vars.personajes[idUserAttacked] as any;
      const v = vars as any;
      let probExito = 0, tmpDmg = 0;
      const skillApu = this.getSkillApu(idUser);
      if (user.idClase == v.clases.asesino) { probExito = Math.floor(((0.00003 * skillApu - 0.002) * skillApu + 0.098) * skillApu + 4.25); }
      else if (user.idClase == v.clases.clerigo || user.idClase == v.clases.paladin) {
        probExito = Math.floor(((0.000003 * skillApu + 0.0006) * skillApu + 0.0107) * skillApu + 4.93);
      } else { probExito = Math.floor(0.0361 * skillApu + 4.39); }
      if (funct.randomIntFromInterval(0, 100) < probExito) {
        tmpDmg = user.idClase == v.clases.asesino ? parseInt(String(dmg * 1.4)) : parseInt(String(dmg * 1.5));
        userAttacked.hp -= tmpDmg;
        if (!userAttacked.isNpc) cancelarSalir(idUserAttacked);
        handleProtocol.console(`¡Has apuñalado a ${userAttacked.nameCharacter} por ${tmpDmg}!`, 'red', 1, 0, v.clients[idUser]);
        handleProtocol.console(`${user.nameCharacter} te ha apuñalado por ${tmpDmg}!`, 'red', 1, 0, v.clients[idUserAttacked]);

      }
    } catch (err) { funct.dumpError(err); }
  }

  // ── Skill getters ──────────────────────────────────────────────────────────

  getSkill(idUser: string, skill: SkillKey): number {
    const user = vars.personajes[idUser] as any;
    return Number((user.skills as Record<string, number>)?.[skill] ?? 0);
  }

  getSkillTacticasCombate(idUser: string): number {
    return this.getSkill(idUser, 'tacticas');
  }

  getSkillDefensa(idUser: string): number {
    return this.getSkill(idUser, 'defensa');
  }

  getSkillArmas(idUser: string): number {
    return this.getSkill(idUser, 'armas');
  }

  getSkillApu(idUser: string): number {
    return this.getSkill(idUser, 'punyaladas');
  }

  // Subida de skills deshabilitada para testeo (todos los skills en 100)

  puedeApu(idUser: string): boolean {
    try {
      const user = vars.personajes[idUser] as any;
      if (!user.idItemWeapon) return false;
      const itemWeapon = (vars.datObj as any)[(user.inv[user.idItemWeapon]).idItem];
      if (!itemWeapon.apu) return false;
      const v = vars as any;
      const apuClases = [v.clases.asesino, v.clases.cazador, v.clases.guerrero, v.clases.paladin];
      return apuClases.includes(user.idClase) || this.getSkillApu(idUser) >= 10;
    } catch (err) { funct.dumpError(err); return false; }
  }

  poderEvasion(idUser: string): number {
    try {
      const user = vars.personajes[idUser] as any;
      const skillTC = this.getSkillTacticasCombate(idUser);
      const v = vars as any;
      return (skillTC + (skillTC / 33) * user.attrAgilidad) * v.modEvasion[user.idClase] + 2.5 * Math.max(user.level - 12, 0);
    } catch (err) { funct.dumpError(err); return 0; }
  }

  poderEvasionEscudo(idUser: string): number {
    try {
      const user = vars.personajes[idUser] as any;
      const v = vars as any;
      return (this.getSkillDefensa(idUser) * v.modEscudo[user.idClase]) / 2;
    } catch (err) { funct.dumpError(err); return 0; }
  }

  poderAtaqueArma(idUser: string): number {
    try {
      const user = vars.personajes[idUser] as any;
      const v = vars as any;
      const skillArmas = this.getSkillArmas(idUser);

      // Escala AGI según bracket de skill (AOLibre)
      const agiMultiplier = skillArmas <= 30 ? 0 : skillArmas <= 60 ? 1 : skillArmas <= 90 ? 2 : 3;
      const skillContrib = skillArmas + agiMultiplier * user.attrAgilidad;

      let poderAtaqueArmaTmp = 0;
      if (user.idItemWeapon) {
        const itemWeapon = v.datObj[user.inv[user.idItemWeapon]?.idItem];
        poderAtaqueArmaTmp = itemWeapon?.proyectil
          ? skillContrib * v.modAtaqueProyectiles[user.idClase]
          : skillContrib * v.modAtaqueArmas[user.idClase];
      } else {
        poderAtaqueArmaTmp = skillContrib * v.modAtaqueWrestling[user.idClase];
      }
      return poderAtaqueArmaTmp + 2.5 * Math.max(user.level - 12, 0);
    } catch (err) { funct.dumpError(err); return 0; }
  }

  hayObj(idMap: number, pos: { x: number; y: number }): boolean {
    try {
      const cell = vars.mapa[idMap]?.[pos.y]?.[pos.x];
      return !!(cell?.objInfo && cell.objInfo.objIndex > 0 && cell.objInfo.amount > 0);
    } catch (err) { funct.dumpError(err); return false; }
  }

  objMap(idMap: number, pos: { x: number; y: number }): any {
    try { return vars.mapa[idMap][pos.y][pos.x].objInfo; }
    catch (err) { funct.dumpError(err); }
  }

  tirarItemsUser(idUser: string) {
    try {
      const user = vars.personajes[idUser] as any;
      if (user.privileges === 1 || user.privileges === 2) return;
      const ws = vars.clients[idUser] as any;
      // Do not drop items on maps flagged with `noDrop`
      if (vars.mapData[user.map]?.noDrop) return;
      // Drop ALL items, including equipped ones
      for (const idPos in user.inv) {
        const item = user.inv[idPos];
        if (!item) continue;
        const datObj = (vars.datObj as any)[item.idItem];
        // Only drop if not newbie and not noSeCae
        if (!datObj?.newbie && !datObj?.noSeCae && item.cant > 0) {
          this.tirarItem(ws, idPos, item.cant);
        }
      }
    } catch (err) { funct.dumpError(err); }
  }

  blockMap(idMap: number, pos: { x: number; y: number }, block: number) {
    try {
      const handleProtocol = getHandleProtocol();
      vars.mapa[idMap][pos.y][pos.x].blocked = block;
      this.loopAreaPos(idMap, pos, (target: any) => {
        handleProtocol.blockMap(idMap, pos, block, vars.clients[target.id]);
      });
    } catch (err) { funct.dumpError(err); }
  }

  changeObjIndex(idMap: number, pos: { x: number; y: number }, objIndex: number) {
    try {
      const handleProtocol = getHandleProtocol();
      vars.mapa[idMap][pos.y][pos.x].objInfo!.objIndex = objIndex;
      this.loopAreaPos(idMap, pos, (target: any) => {
        handleProtocol.renderItem(objIndex, idMap, pos, vars.clients[target.id]);
      });
    } catch (err) { funct.dumpError(err); }
  }

  openDoor(idUser: string, pos: { x: number; y: number }, objMap: any, obj: any) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      if (Math.abs(user.pos.x - pos.x) > 2 || Math.abs(user.pos.y - pos.y) > 2) {
        handleProtocol.console('Te encuentras muy lejos para abrir la puerta.', 'white', 1, 0, vars.clients[idUser]);
        return;
      }
      if (obj.llave) { handleProtocol.console('La puerta está cerrada con llave.', 'white', 1, 0, vars.clients[idUser]); return; }
      if (objMap.objIndex == obj.indexCerrada) {
        vars.mapa[user.map][pos.y][pos.x].objInfo!.objIndex = obj.indexAbierta;
        this.blockMap(user.map, pos, 0);
        this.blockMap(user.map, { x: pos.x - 1, y: pos.y }, 0);
        handleProtocol.console('Abres la puerta.', 'white', 1, 0, vars.clients[idUser]);
      } else {
        vars.mapa[user.map][pos.y][pos.x].objInfo!.objIndex = obj.indexCerrada;
        this.blockMap(user.map, pos, 1);
        this.blockMap(user.map, { x: pos.x - 1, y: pos.y }, 1);
        handleProtocol.console('Cierras la puerta.', 'white', 1, 0, vars.clients[idUser]);
      }
      this.loopAreaPos(user.map, pos, (target: any) => {
        if (!target.isNpc) handleProtocol.playSound(idUser, (vars as any).arSounds.SND_PUERTA, vars.clients[target.id]);
      });
      this.changeObjIndex(user.map, pos, vars.mapa[user.map][pos.y][pos.x].objInfo!.objIndex);
    } catch (err) { funct.dumpError(err); }
  }

  buyItem(idUser: string, idPos: number | string, cant: number) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      if (cant < 1) return;
      if (user.dead) { handleProtocol.console('Los muertos no pueden comprar items.', 'white', 0, 0, vars.clients[idUser]); return; }
      if (user.npcTrade) {
        const npc = vars.npcs[user.npcTrade] as any;
        if (Math.abs(user.pos.x - npc.pos.x) > 2 || Math.abs(user.pos.y - npc.pos.y) > 2) {
          handleProtocol.console('Te encuentras muy lejos para comerciar.', 'white', 1, 0, vars.clients[idUser]); return;
        }
        const itemNpc = npc.objs[idPos] as any;
        const objItem = (vars.datObj as any)[itemNpc.item];
        const price = parseInt(String(objItem.valor * cant));
        if (price > user.gold) {
          handleProtocol.console('No tienes oro suficiente.', 'white', 1, 0, vars.clients[idUser]); return;
        }
        user.gold -= price;
        this.putItemToInv(idUser, itemNpc.item, cant);
        handleProtocol.actGold(user.gold, vars.clients[idUser]);
      }
    } catch (err) { funct.dumpError(err); }
  }

  sellItem(idUser: string, idPos: number | string, cant: number) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      if (cant < 1) return;
      if (user.dead) { handleProtocol.console('Los muertos no pueden vender items.', 'white', 0, 0, vars.clients[idUser]); return; }
      if (user.npcTrade) {
        const npc = vars.npcs[user.npcTrade] as any;
        if (Math.abs(user.pos.x - npc.pos.x) > 2 || Math.abs(user.pos.y - npc.pos.y) > 2) {
          handleProtocol.console('Te encuentras muy lejos para comerciar.', 'white', 1, 0, vars.clients[idUser]); return;
        }
        const itemUser = user.inv[idPos];
        if (!itemUser) return;
        if (itemUser.equipped) { handleProtocol.console('Debes desequipar el item para poder venderlo.', 'white', 0, 0, vars.clients[idUser]); return; }
        const cantSell = Math.min(cant, itemUser.cant);
        const objItem = (vars.datObj as any)[itemUser.idItem];
        user.gold += parseInt(String((objItem.valor * cantSell) / 3));
        this.quitarUserInvItem(idUser, idPos, cantSell);
        handleProtocol.actGold(user.gold, vars.clients[idUser]);
      }
    } catch (err) { funct.dumpError(err); }
  }

  accionMeditar(idUser: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      if (user.meditar) {
        user.meditar = false;
        handleProtocol.console('Terminas de meditar.', 'white', 0, 0, vars.clients[idUser]);
        this.loopArea(vars.clients[idUser] as any, (client: any) => {
          if (!client.isNpc) handleProtocol.animFX(idUser, 0, vars.clients[client.id]);
        });
        return;
      }
      if (user.dead) { handleProtocol.console('Los muertos no pueden meditar.', 'white', 0, 0, vars.clients[idUser]); return; }
      if (!user.maxMana) { handleProtocol.console('Solo las clases mágicas pueden meditar.', 'white', 0, 0, vars.clients[idUser]); return; }
      if (user.mana == user.maxMana) { handleProtocol.console('Tienes la maná al máximo.', 'white', 0, 0, vars.clients[idUser]); return; }
      const v = vars as any;
      let fxMeditar = 0;
      if (user.level < 13) fxMeditar = v.meditacion.chica;
      else if (user.level < 25) fxMeditar = v.meditacion.mediana;
      else if (user.level < 35) fxMeditar = v.meditacion.grande;
      else if (user.level < 42) fxMeditar = v.meditacion.xgrande;
      else fxMeditar = v.meditacion.xxgrande;
      this.loopArea(vars.clients[idUser] as any, (client: any) => {
        if (!client.isNpc) handleProtocol.animFX(idUser, fxMeditar, vars.clients[client.id]);
      });
      user.meditar = true;
      handleProtocol.console('Comienzas a meditar.', 'white', 0, 0, vars.clients[idUser]);
    } catch (err) { funct.dumpError(err); }
  }

  meditar(idUser: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      let cantMana = Math.max(1, parseInt(String((user.maxMana * 5) / 100)));
      if (user.maxMana <= user.mana + cantMana) cantMana = user.maxMana - user.mana;
      if (cantMana <= 0) { user.meditar = false; return; }
      user.mana += cantMana;
      handleProtocol.updateMana(user.mana, vars.clients[idUser]);
      handleProtocol.console(`¡Has recuperado ${cantMana} puntos de maná!`, 'white', 0, 0, vars.clients[idUser]);
      if (user.maxMana == user.mana) {
        user.meditar = false;
        handleProtocol.console('Terminas de meditar.', 'white', 0, 0, vars.clients[idUser]);
        this.loopArea(vars.clients[idUser] as any, (client: any) => {
          if (!client.isNpc) handleProtocol.animFX(idUser, 0, vars.clients[client.id]);
        });
      }
    } catch (err) { funct.dumpError(err); }
  }

  closeForce(idUser: string) {
    try {
      // Ensure any running timers for this user are cleared before forcing close
      try { require('./timers').clearAllUserTimers(idUser); } catch (e) { /* ignore */ }
      const handleProtocol = getHandleProtocol();
      const socket = getSocket();
      // Guardar personaje antes de cerrar conexión
      this.saveOneCharacter(idUser).finally(() => {
        handleProtocol.closeForce(idUser);
        socket.close(vars.clients[idUser]);
      });
    } catch (err) { funct.dumpError(err); }
  }

  calcularExp(idUser: string, idNpc: string, dmg: number) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      const npc = vars.npcs[idNpc] as any;
      if (dmg < 0) dmg = 0;
      if (dmg > npc.maxHp) dmg = npc.maxHp;
      let exp = parseInt(String(dmg * (npc.exp / npc.maxHp) * vars.multiplicadorExp));
      if (!exp) return;
      if (vars.dobleExp) exp *= 2;
      user.exp += exp;
      if (user.level >= 50) {
        // Permitir acumular exp, pero no subir de nivel
        handleProtocol.console(`¡Has ganado ${exp} puntos de experiencia! (nivel máximo alcanzado)`, 'red', 1, 0, vars.clients[idUser]);
        return;
      }
      handleProtocol.console(`¡Has ganado ${exp} puntos de experiencia!`, 'red', 1, 0, vars.clients[idUser]);
      this.checkUserLevel(idUser);
      // Si hay bucles con let i, mover la declaración aquí fuera del bucle
      // (No se encontró bucle con let i en la función actual)
    } catch (err) { funct.dumpError(err); }
  }

  navegar(idUser: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      const client = (vars as any).clients?.[idUser] || null;
      if (user.navegando) {
        const canLand = this.legalPos(user.pos.x - 1, user.pos.y, user.map, false) || this.legalPos(user.pos.x, user.pos.y - 1, user.map, false) || this.legalPos(user.pos.x + 1, user.pos.y, user.map, false) || this.legalPos(user.pos.x, user.pos.y + 1, user.map, false);
        if (canLand) {
          // Ensure idLast* defaults exist
          const parseEquipEarly = (v: any) => {
            if (v === null || typeof v === 'undefined') return 0;
            if (typeof v === 'number') return v;
            const n = Number(v);
            return Number.isNaN(n) ? 0 : n;
          };
          user.idLastHead = typeof user.idLastHead === 'undefined' ? parseEquipEarly(user.idHead) : user.idLastHead;
          user.idLastBody = typeof user.idLastBody === 'undefined' ? parseEquipEarly(user.idBody) : user.idLastBody;
          user.idLastHelmet = typeof user.idLastHelmet === 'undefined' ? parseEquipEarly(user.idHelmet) : user.idLastHelmet;
          user.idLastWeapon = typeof user.idLastWeapon === 'undefined' ? parseEquipEarly(user.idWeapon) : user.idLastWeapon;
          user.idLastShield = typeof user.idLastShield === 'undefined' ? parseEquipEarly(user.idShield) : user.idLastShield;

          if (user.dead) { user.idBody = 8; user.idHead = 500; } else { user.idBody = user.idLastBody; user.idHead = user.idLastHead; }
          user.idWeapon = user.idLastWeapon; user.idHelmet = user.idLastHelmet; user.idShield = user.idLastShield;
          user.navegando = 0;
          handleProtocol.navegando(idUser, client);
          if (client) this.loopArea(client as any, (c: any) => { if (!c.isNpc) handleProtocol.changeBody(idUser, (vars as any).clients[c.id]); });
        } else {
          handleProtocol.console('¡Debes aproximarte a la costa para poder bajar del barco!', 'white', 0, 0, client);
        }
      } else {
        const canSail = this.legalPos(user.pos.x - 1, user.pos.y, user.map, true) || this.legalPos(user.pos.x, user.pos.y - 1, user.map, true) || this.legalPos(user.pos.x + 1, user.pos.y, user.map, true) || this.legalPos(user.pos.x, user.pos.y + 1, user.map, true);
        if (canSail) {
          const parseEquip = (v: any) => {
            if (v === null || typeof v === 'undefined') return 0;
            if (typeof v === 'number') return v;
            // try numeric conversion, fallback to 0
            const n = Number(v);
            return Number.isNaN(n) ? 0 : n;
          };
          const headVal = parseEquip(user.idHead);
          const bodyVal = parseEquip(user.idBody);
          const helmetVal = parseEquip(user.idHelmet);
          const weaponVal = parseEquip(user.idWeapon);
          const shieldVal = parseEquip(user.idShield);
          console.log('[DBG] navegar parsed equips', { idUser, headVal, bodyVal, helmetVal, weaponVal, shieldVal });
          if (headVal !== 500) user.idLastHead = headVal;
          if (bodyVal !== 8) user.idLastBody = bodyVal;
          user.idLastHelmet = helmetVal;
          user.idLastWeapon = weaponVal;
          user.idLastShield = shieldVal;
          if (user.dead) { user.idBody = 87; } else { user.idBody = 84; }
          user.idHead = 0; user.idWeapon = 0; user.idHelmet = 0; user.idShield = 0;
          user.navegando = 1;
          handleProtocol.navegando(idUser, client);
          if (client) this.loopArea(client as any, (c: any) => { if (!c.isNpc) handleProtocol.changeBody(idUser, (vars as any).clients[c.id]); });
        } else {
          handleProtocol.console('¡Debes aproximarte al agua para usar el barco!', 'white', 0, 0, client);
        }
      }
    } catch (err) { funct.dumpError(err); }
  }

  // ── Work skills ──────────────────────────────────────────────────────────────

  private getEquippedWeaponId(user: any): number | null {
    if (!user.idItemWeapon) return null;
    const slot = user.inv[user.idItemWeapon];
    return slot ? slot.idItem : null;
  }

  accionTalar(idUser: string, targetPos: { x: number; y: number }) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      if (!user || user.dead) return;
      // Work actions are active: interrupt/cancel hide
      if (user.hidingState === 'attempting') { this.cancelHideAttempt(idUser, 'talar'); }
      else if (user.hidingState === 'hidden') { this.forceReveal(idUser, 'talar'); }
      if (+Date.now() - (user.talarCooldown ?? 0) < 1500) return;

      const weaponId = this.getEquippedWeaponId(user);
      if (!weaponId || !ITEMS_HACHA.includes(weaponId)) {
        handleProtocol.console('Necesitás un hacha equipada para talar.', 'white', 0, 0, vars.clients[idUser]); return;
      }
      if (Math.max(Math.abs(targetPos.x - user.pos.x), Math.abs(targetPos.y - user.pos.y)) > 2) {
        handleProtocol.console('El árbol está muy lejos.', 'white', 0, 0, vars.clients[idUser]); return;
      }

      const v = vars as any;
      if (!v.mapa[user.map]?.[targetPos.y]?.[targetPos.x]?.objInfo) return;
      const objInfo = v.mapa[user.map][targetPos.y][targetPos.x].objInfo;
      const obj = v.datObj[objInfo.objIndex];
      if (!obj || obj.objType !== v.objType.arboles) return;

      user.talarCooldown = +Date.now();
      const skill = this.getSkill(idUser, 'talar');
      const success = Math.random() * 100 < Math.max(10, skill);

      if (success) {
        this.putItemToInv(idUser, 58, 1); // Leña
        handleProtocol.console('Talás un árbol y obtenés leña.', '#8BC34A', 0, 0, vars.clients[idUser]);

      } else {
        handleProtocol.console('Fallaste al intentar talar.', 'white', 0, 0, vars.clients[idUser]);
      }
      this.loopAreaPos(user.map, user.pos, (target: any) => {
        if (!target.isNpc) handleProtocol.playSound(idUser, v.arSounds.SND_TALAR, vars.clients[target.id]);
      });
    } catch (err) { funct.dumpError(err); }
  }

  // Mineral drop per yacimiento item index
  private mineralDrop(objIndex: number): number {
    if (objIndex >= 188 && objIndex <= 191) return 192; // Hierro
    if (objIndex >= 228 && objIndex <= 231) return 194; // Oro
    if (objIndex >= 232 && objIndex <= 235) return 193; // Plata
    return 192;
  }

  accionMinar(idUser: string, targetPos: { x: number; y: number }) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      if (!user || user.dead) return;
      if (user.hidingState === 'attempting') { this.cancelHideAttempt(idUser, 'minar'); }
      else if (user.hidingState === 'hidden') { this.forceReveal(idUser, 'minar'); }
      if (+Date.now() - (user.minarCooldown ?? 0) < 1500) return;

      const weaponId = this.getEquippedWeaponId(user);
      if (!weaponId || !ITEMS_PIQUETE.includes(weaponId)) {
        handleProtocol.console('Necesitás un piquete equipado para minar.', 'white', 0, 0, vars.clients[idUser]); return;
      }
      if (Math.max(Math.abs(targetPos.x - user.pos.x), Math.abs(targetPos.y - user.pos.y)) > 2) {
        handleProtocol.console('El yacimiento está muy lejos.', 'white', 0, 0, vars.clients[idUser]); return;
      }

      const v = vars as any;
      if (!v.mapa[user.map]?.[targetPos.y]?.[targetPos.x]?.objInfo) return;
      const objInfo = v.mapa[user.map][targetPos.y][targetPos.x].objInfo;
      const obj = v.datObj[objInfo.objIndex];
      if (!obj || obj.objType !== v.objType.yacimientos) return;

      user.minarCooldown = +Date.now();
      const skill = this.getSkill(idUser, 'mineria');
      const success = Math.random() * 100 < Math.max(10, skill);

      if (success) {
        const mineralId = this.mineralDrop(objInfo.objIndex);
        this.putItemToInv(idUser, mineralId, 1);
        handleProtocol.console('Minás el yacimiento y obtenés minerales.', '#90CAF9', 0, 0, vars.clients[idUser]);

      } else {
        handleProtocol.console('Fallaste al intentar minar.', 'white', 0, 0, vars.clients[idUser]);
      }
    } catch (err) { funct.dumpError(err); }
  }

  accionPescar(idUser: string, targetPos: { x: number; y: number }) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      if (!user || user.dead) return;
      if (user.hidingState === 'attempting') { this.cancelHideAttempt(idUser, 'pescar'); }
      else if (user.hidingState === 'hidden') { this.forceReveal(idUser, 'pescar'); }
      if (+Date.now() - (user.pescarCooldown ?? 0) < 2000) return;

      const weaponId = this.getEquippedWeaponId(user);
      if (!weaponId || !ITEMS_CANYA.includes(weaponId)) {
        handleProtocol.console('Necesitás una caña equipada para pescar.', 'white', 0, 0, vars.clients[idUser]); return;
      }
      if (Math.max(Math.abs(targetPos.x - user.pos.x), Math.abs(targetPos.y - user.pos.y)) > 2) {
        handleProtocol.console('El agua está muy lejos.', 'white', 0, 0, vars.clients[idUser]); return;
      }
      if (!this.hayAgua(user.map, targetPos)) {
        handleProtocol.console('No hay agua en ese lugar.', 'white', 0, 0, vars.clients[idUser]); return;
      }

      user.pescarCooldown = +Date.now();
      const skill = this.getSkill(idUser, 'pesca');
      const success = Math.random() * 100 < Math.max(10, skill);

      const v = vars as any;
      if (success) {
        this.putItemToInv(idUser, 139, 1); // Pescado
        handleProtocol.console('Pescás un pez.', '#4DD0E1', 0, 0, vars.clients[idUser]);

      } else {
        handleProtocol.console('No picó nada...', 'white', 0, 0, vars.clients[idUser]);
      }
      this.loopAreaPos(user.map, user.pos, (target: any) => {
        if (!target.isNpc) handleProtocol.playSound(idUser, v.arSounds.SND_PESCAR, vars.clients[target.id]);
      });
    } catch (err) { funct.dumpError(err); }
  }

  deleteUserToAllNpcs(idUser: string) {
    try {
      this.loopArea(vars.clients[idUser] as any, (target: any) => {
        if (target.isNpc && vars.areaNpc[target.id]) {
          const index = vars.areaNpc[target.id].indexOf(idUser);
          if (index > -1) vars.areaNpc[target.id].splice(index, 1);
        }
      });
    } catch (err) { funct.dumpError(err); }
  }

  hacerCriminal(idUser: string) {
    try {
      const handleProtocol = getHandleProtocol();
      const user = vars.personajes[idUser] as any;
      user.criminal = 1; user.color = 'red';
      this.loopArea(vars.clients[idUser] as any, (client: any) => {
        if (!client.isNpc) handleProtocol.actColorName(idUser, 'red', vars.clients[client.id]);
      });
    } catch (err) { funct.dumpError(err); }
  }

  isRazaEnana(idRaza: number): boolean {
    const v = vars as any;
    return idRaza == v.razas.gnomo || idRaza == v.razas.enano;
  }
}

const game = new Game();
export default game;
module.exports = game;
