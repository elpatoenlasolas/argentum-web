/**
 * protocol.ts — Manejadores de paquetes cliente → servidor
 * Migrado desde protocol.js
 */
import { vars } from './vars';
import pkg from './packageBuffer';
import * as funct from './functions';
import * as putils from './protocolUtils';
// Robust lazy loader to handle circular requires in tests/runtime
function makeLazy(path: string) {
  let cached: any = null;
  return function getModule() {
    if (cached) return cached;
    try { cached = require(path); return cached; }
    catch (err) {
      try { cached = require(path + '.ts'); return cached; } catch {}
      try { cached = require(path + '.js'); return cached; } catch {}
      // return a safe proxy that will try to require on property access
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

const getGame = makeLazy('./game');
const getLogin = makeLazy('./login');
const getSocket = makeLazy('./socket');
const getCommand = makeLazy('./commands');
const getRespawn = makeLazy('./respawn');
const getNpcs = makeLazy('./npcs');
const getHandleProtocol = makeLazy('./handleProtocol');
// ── Constants ────────────────────────────────────────────────────────────────
const MAX_BOVEDA_SLOTS = 20;
const MAX_INV_SLOTS = 24;
const MAX_STACK_ITEM = 10000;
const MAX_USER_HECHIZOS = 46; // ajustado al número de hechizos en jsons/spells.json
const MAX_RANGE_ATTACK = 35; // tiles (bow/proyectile)
// ── Handlers ─────────────────────────────────────────────────────────────────

function buyItem(ws: any) {
  try {
    const idPos = pkg.getByte();
    const cant = pkg.getShort();
    const idPosNum = Number(idPos);
    if (!Number.isInteger(idPosNum) || idPosNum < 0 || idPosNum > MAX_INV_SLOTS) return;
    if (!putils.isPositiveInt(cant)) return;
    getGame().buyItem(ws.id, idPos, cant);
  } catch (err) { funct.dumpError(err); }
}

function changeSeguro(ws: any) {
  try {
    if (!getGame().existPjOrClose(ws)) return;
    const user = (vars as any).personajes[ws.id];
    user.seguroActivado = !user.seguroActivado;
  } catch (err) { funct.dumpError(err); }
}

function moveSpell(ws: any) {
  try {
    if (!getGame().existPjOrClose(ws)) return;
    const idPos = pkg.getByte();
    const direction = pkg.getByte();
    if (!putils.isValidSlot(idPos, MAX_USER_HECHIZOS)) return;
    if (![0, 1].includes(direction)) return;
    getGame().moveSpell(ws.id, idPos, direction);
  } catch (err) { funct.dumpError(err); }
}

function depositBoveda(ws: any) {
  try {
    const handleProtocol = getHandleProtocol();
    const game = getGame();
    if (!game.existPjOrClose(ws)) return;
    const v = vars as any;
    const user = v.personajes[ws.id];
    const idPos = pkg.getByte();
    let qty = pkg.getShort();
    if (!putils.isValidSlot(idPos, MAX_INV_SLOTS)) return;
    const item = user.inv[idPos];
    if (!item) return;
    if (item.equipped) { handleProtocol.console('No puedes depositar un objeto equipado.', 'white', 1, 0, ws); return; }
    qty = Math.max(1, Math.min(qty || item.cant, item.cant));
    let freeSlot: number | null = null;
    for (let s = 1; s <= MAX_BOVEDA_SLOTS; s++) { if (!user.boveda[s]) { freeSlot = s; break; } }
    if (freeSlot === null) { handleProtocol.console('La bóveda está llena.', 'white', 1, 0, ws); return; }

    // Re-check free slot right before assignment to prevent race condition
    if (user.boveda[freeSlot]) {
      handleProtocol.console('La bóveda está llena.', 'white', 1, 0, ws);
      return;
    }

    // Try to stack into existing boveda slots first (up to MAX_STACK_ITEM),
    // then create new stacks in free slots. If not all qty could be stored,
    // transfer as much as possible and leave the remainder in inventory.
    let remaining = qty;
    // Fill existing stacks
    for (let s = 1; s <= MAX_BOVEDA_SLOTS && remaining > 0; s++) {
      const bs = user.boveda[s];
      if (bs && bs.idItem === item.idItem) {
        const space = MAX_STACK_ITEM - (bs.cant || 0);
        if (space > 0) {
          const add = Math.min(space, remaining);
          bs.cant = (bs.cant || 0) + add;
          remaining -= add;
        }
      }
    }
    // Create new stacks in free slots
    for (let s = 1; s <= MAX_BOVEDA_SLOTS && remaining > 0; s++) {
      if (!user.boveda[s]) {
        const add = Math.min(remaining, MAX_STACK_ITEM);
        user.boveda[s] = { idItem: item.idItem, cant: add };
        remaining -= add;
      }
    }

    const transferred = qty - remaining;
    if (transferred <= 0) {
      handleProtocol.console('No se pudo depositar: la bóveda está llena o los stacks están completos.', 'white', 1, 0, ws);
      return;
    }

    // Remove transferred amount from inventory slot
    if (transferred >= item.cant) {
      // removed whole stack
      delete user.inv[idPos];
      handleProtocol.quitarUserInvItem(ws.id, idPos, transferred, ws);
    } else {
      user.inv[idPos].cant -= transferred;
      handleProtocol.agregarUserInvItem(ws.id, idPos, ws); // resync partial stack
    }

    if (remaining > 0) {
      handleProtocol.console('Parte del stack no pudo ser depositado (bóveda llena o límite por stack).', 'white', 1, 0, ws);
    }

    handleProtocol.openBoveda(ws.id, ws);
  } catch (err) { funct.dumpError(err); }
}

function retirarBoveda(ws: any) {
  try {
    const handleProtocol = getHandleProtocol();
    const game = getGame();
    if (!game.existPjOrClose(ws)) return;
    const v = vars as any;
    const user = v.personajes[ws.id];
    const idPos = pkg.getByte();
    if (!putils.isValidSlot(idPos, MAX_BOVEDA_SLOTS)) return;
    let qty = pkg.getShort();
    const item = user.boveda[idPos];
    if (!item) return;
    qty = Math.max(1, Math.min(qty || item.cant, item.cant));
    let freeSlot: number | null = null;
    for (let s = 1; s <= MAX_INV_SLOTS; s++) { if (!user.inv[s]) { freeSlot = s; break; } }
    if (freeSlot === null) { handleProtocol.console('No tienes espacio en el inventario.', 'white', 1, 0, ws); return; }
    // Re-validate slot is still free (defensive check)
    if (user.inv[freeSlot]) { handleProtocol.console('No tienes espacio en el inventario.', 'white', 1, 0, ws); return; }
    // When withdrawing, try to stack into existing inventory slots (up to MAX_STACK_ITEM),
    // otherwise use free slots and split stacks if necessary.
    let remaining = qty;
    // First try to add to existing stacks of same item
    for (let s = 1; s <= MAX_INV_SLOTS && remaining > 0; s++) {
      const invSlot = user.inv[s];
      if (invSlot && invSlot.idItem === item.idItem) {
        const space = MAX_STACK_ITEM - (invSlot.cant || 0);
        if (space > 0) {
          const add = Math.min(space, remaining);
          invSlot.cant = (invSlot.cant || 0) + add;
          remaining -= add;
          handleProtocol.agregarUserInvItem(ws.id, s, ws);
        }
      }
    }
    // Then create new stacks in free slots
    for (let s = 1; s <= MAX_INV_SLOTS && remaining > 0; s++) {
      if (!user.inv[s]) {
        const add = Math.min(remaining, MAX_STACK_ITEM);
        user.inv[s] = { idItem: item.idItem, cant: add, equipped: false };
        remaining -= add;
        handleProtocol.agregarUserInvItem(ws.id, s, ws);
      }
    }

    const moved = qty - remaining;
    if (moved <= 0) {
      handleProtocol.console('No tienes espacio en el inventario para retirar ese item.', 'white', 1, 0, ws);
      return;
    }

    // Subtract moved amount from boveda slot
    if (moved >= item.cant) {
      delete user.boveda[idPos];
    } else {
      user.boveda[idPos].cant -= moved;
    }

    if (remaining > 0) {
      handleProtocol.console('Parte del stack no pudo ser retirada por falta de espacio en el inventario.', 'white', 1, 0, ws);
    }

    handleProtocol.openBoveda(ws.id, ws);
  } catch (err) { funct.dumpError(err); }
}

function depositBovedaOro(ws: any) {
  try {
    const handleProtocol = getHandleProtocol();
    const game = getGame();
    if (!game.existPjOrClose(ws)) return;
    const v = vars as any;
    const user = v.personajes[ws.id];
    const amount = pkg.getInt();
    if (!amount || amount <= 0) return;
    if (amount > user.gold) { handleProtocol.console('No tienes suficiente oro.', 'white', 0, 0, ws); return; }
    user.gold -= amount;
    user.bovedaOro = (user.bovedaOro || 0) + amount;
    handleProtocol.actGold(user.gold, ws);
    handleProtocol.openBoveda(ws.id, ws);
  } catch (err) { funct.dumpError(err); }
}

function retirarBovedaOro(ws: any) {
  try {
    const handleProtocol = getHandleProtocol();
    const game = getGame();
    if (!game.existPjOrClose(ws)) return;
    const v = vars as any;
    const user = v.personajes[ws.id];
    const amount = pkg.getInt();
    if (!amount || amount <= 0) return;
    if (amount > (user.bovedaOro || 0)) { handleProtocol.console('No tienes tanto oro en la bóveda.', 'white', 0, 0, ws); return; }
    user.bovedaOro -= amount;
    user.gold += amount;
    handleProtocol.actGold(user.gold, ws);
    handleProtocol.openBoveda(ws.id, ws);
  } catch (err) { funct.dumpError(err); }
}

function dragItemEnInventario(ws: any) {
  try {
    const handleProtocol = getHandleProtocol();
    const game = getGame();

    if (!game.existPjOrClose(ws)) return;

    const v = vars as any;
    const user = v.personajes[ws.id];

    const fromPos = pkg.getByte();
    const toPos = pkg.getByte();

    if (fromPos === toPos) return;

    if (
      !putils.isValidSlot(fromPos, MAX_INV_SLOTS) ||
      !putils.isValidSlot(toPos, MAX_INV_SLOTS)
    ) return;

    const fromItem = user.inv[fromPos];
    if (!fromItem) return;

    const toItem = user.inv[toPos];

    // SWAP seguro
    user.inv[toPos] = fromItem;
    if (toItem) {
      user.inv[fromPos] = toItem;
    } else {
      delete user.inv[fromPos];
    }

    handleProtocol.dragItemInv(ws.id, fromPos, toPos, ws);

  } catch (err) {
    funct.dumpError(err);
  }
}

function requestOcultar(ws: any) {
 try {
    const handleProtocol = getHandleProtocol();
    const game = getGame();
    const v = vars as any;

    if (!game.existPjOrClose(ws)) return;
    const user = v.personajes[ws.id];
    if (user.dead) return;
    if (user.oculto) { handleProtocol.console('Ya estás oculto.', 'white', 0, 0, ws); return; }
    if (user.invisible) { handleProtocol.console('No puedes ocultarte estando invisible.', 'white', 0, 0, ws); return; }

    if (+Date.now() - (user.ocultarCooldown ?? 0) < (vars as any).BASE_HIDE_COOLDOWN_MS) {
      handleProtocol.console('Debés esperar para volverte a ocultar.', 'white', 0, 0, ws); return;
    }

    // Iniciar intento de ocultarse (asíncrono)
    game.startHideAttempt(ws.id);
  } catch (err) { funct.dumpError(err); }
}

function sellItem(ws: any) {
  try {
    const idPos = pkg.getByte();
    const cant = pkg.getShort();
    if (!putils.isValidSlot(idPos, MAX_INV_SLOTS)) return;
    if (!putils.isPositiveInt(cant)) return;
    getGame().sellItem(ws.id, idPos, cant);
  } catch (err) { funct.dumpError(err); }
}

function changeHeading(ws: any) {
  try {
    const handleProtocol = getHandleProtocol();
    const game = getGame();
    const v = vars as any;
    const heading = pkg.getByte();
    if (heading < 1 || heading > 4) return;
    v.personajes[ws.id].heading = heading;
    game.loopArea(ws, (target: any) => {
      if (!target.isNpc && target.id != ws.id) {
        handleProtocol.changeHeading(ws.id, heading, v.clients[target.id]);
      }
    });
  } catch (err) { funct.dumpError(err); }
}
function eventClick(ws: any) {
  try {
    const handleProtocol = getHandleProtocol();
    const game = getGame();
    const v = vars as any;
    const x = pkg.getByte();
    const y = pkg.getByte();
    if (x < 1 || x > 100 || y < 1 || y > 100) return;
    const user = v.personajes[ws.id];
    if (!user) return;
    const pos = { x, y };

    const tryDoor = (checkPos: { x: number; y: number }) => {
      if (!game.hayObj(user.map, checkPos)) return false;

      const objMap = game.objMap(user.map, checkPos);
      const obj = v.datObj[objMap.objIndex];
      if (!obj) return false;

      if (obj.objType == v.objType.puerta) {
        game.openDoor(ws.id, checkPos, objMap, obj);
        return true;
      }
      
      return true;
    };

    const handled =
      tryDoor(pos) ||
      tryDoor({ x: pos.x + 1, y: pos.y }) ||
      tryDoor({ x: pos.x + 1, y: pos.y + 1 }) ||
      tryDoor({ x: pos.x, y: pos.y + 1 });

    // Pesca: solo si ningún objeto fue activado y el tile es agua
    if (!handled && game.hayAgua(user.map, pos)) {
      if (!user.navegando) {
        game.accionPescar(ws.id, pos);
      }
    }
    if (handled) return;

    const mapRows = v.mapData[user.map];
    if (!mapRows || !mapRows[y]) return;
    let tileSelected = mapRows[y][x];
    if (!tileSelected) return;
    if (!tileSelected.id && mapRows[y + 1]) tileSelected = mapRows[y + 1][x];
    if (!tileSelected) return;

    if (tileSelected.id) {
      let pjSelected = v.personajes[tileSelected.id] || v.npcs[tileSelected.id];
      if (!pjSelected) return;
      // Only show the Dev tag for OTHER players (not when clicking your own character)
      if (tileSelected.id !== ws.id && (pjSelected.privileges == 1 || pjSelected.privileges == 2)) {
        let msg = `Ves a ${pjSelected.nameCharacter} <Dev>`;
        handleProtocol.console(msg, '#baedff', 1, 0, ws);
      }
      if (tileSelected.id === ws.id) {
        // If you're a GM, show the Dev tag instead of the Ciudadano/Criminal suffix
        if (user.privileges == 1 || user.privileges == 2) {
          let msg = `Ves a ${user.nameCharacter} <Dev>`;
          handleProtocol.console(msg, '#baedff', 1, 0, ws);
          return;
        }
        let msg = `Ves a ${user.nameCharacter} [${v.nameClases[user.idClase]}] [Nivel: ${user.level}]`;
        let color = '#3333ff';
        if (user.criminal) { msg += ' - Criminal'; color = 'red'; } else { msg += ' - Ciudadano'; }
        handleProtocol.console(msg, color, 1, 0, ws);
        return;
      }

      if (pjSelected.isNpc && pjSelected.desc) {
        handleProtocol.dialog(tileSelected.id, pjSelected.desc, '', 'white', 0, ws);
      }
      if (pjSelected.isNpc && (pjSelected.npcType === v.npcType.sacerdote || pjSelected.npcType === v.npcType.sacerdoteNewbie)) {
        if (user.dead) { game.revivirUsuario(ws.id, 1); }
        else if (user.hp < user.maxHp) { user.hp = user.maxHp; handleProtocol.updateHP(user.hp, ws); }
      }
      if (pjSelected.isNpc && pjSelected.npcType === v.npcType.banquero && !user.dead) {
        const npcBanquero = v.npcs[tileSelected.id];
        if (npcBanquero && (Math.abs(user.pos.x - npcBanquero.pos.x) > 2 || Math.abs(user.pos.y - npcBanquero.pos.y) > 2)) {
          handleProtocol.console('Te encuentras muy lejos para usar el banco.', 'white', 1, 0, ws); return;
        }
        handleProtocol.openBoveda(ws.id, ws);
      }
      if (pjSelected.isNpc && pjSelected.npcType === v.npcType.comerciante && !user.dead) {
        user.npcTrade = tileSelected.id;
        const npcTmp = v.npcs[tileSelected.id];
        if (npcTmp && (Math.abs(user.pos.x - npcTmp.pos.x) > 2 || Math.abs(user.pos.y - npcTmp.pos.y) > 2)) {
          handleProtocol.console('Te encuentras muy lejos para comerciar.', 'white', 1, 0, ws); return;
        }
        handleProtocol.openTrade(ws.id, tileSelected.id, ws);
      }

      if (pjSelected.privileges == 1 || pjSelected.privileges == 2) {
        let msg = `Ves a ${pjSelected.nameCharacter} <Dev>`;
        handleProtocol.console(msg, '#baedff', 1, 0, ws);
      } else if (pjSelected.isNpc) {
        let msg = `Ves a ${pjSelected.nameCharacter} [NPC]`;
        if (pjSelected.maxHp > 0) msg += ` [Vida: ${pjSelected.hp}/${pjSelected.maxHp}]`;
        if (pjSelected.paralizado) msg += ' [Paralizado]';
        if (pjSelected.inmovilizado) msg += ' [Inmovilizado]';
        handleProtocol.console(msg, '#FFA500', 1, 0, ws);
      } else {
        let msg = `Ves a ${pjSelected.nameCharacter} [${v.nameClases[pjSelected.idClase]}] [Nivel: ${pjSelected.level}]`;
        let color = '#3333ff';
        if (pjSelected.criminal) { msg += ' - Criminal'; color = 'red'; } else { msg += ' - Ciudadano'; }
        handleProtocol.console(msg, color, 1, 0, ws);
      }
    }
  } catch (err) { funct.dumpError(err); }
}

function useItem(ws: any) {
  try { getGame().useItem(ws, pkg.getInt()); }
  catch (err) { funct.dumpError(err); }
}

function agarrarItem(ws: any) {
  try { getGame().agarrarItem(ws); }
  catch (err) { funct.dumpError(err); }
}

function tirarItem(ws: any) {
  try {
    const idPos = pkg.getInt();
    const cant = pkg.getShort();
    if (!putils.isValidSlot(idPos, MAX_INV_SLOTS)) return;
    if (!putils.isPositiveInt(cant)) return;
    getGame().tirarItem(ws, idPos, cant);
  } catch (err) { funct.dumpError(err); }
}

function equiparItem(ws: any) {
  try {
    const handleProtocol = getHandleProtocol();
    const game = getGame();
    const v = vars as any;
    const idPos = pkg.getInt();
    if (!putils.isValidSlot(idPos, MAX_INV_SLOTS)) return;
    const user = v.personajes[ws.id];

    // Block ALL equipment changes when dead (equip AND unequip)
    if (user.dead) {
      handleProtocol.console('Los muertos no pueden cambiar su equipamiento.', 'white', 0, 0, ws);
      return;
    }
    if (user.meditar) { handleProtocol.console('Debes dejar de meditar para realizar esta acción.', 'white', 0, 0, ws); return; }

    // Lanzar hechizos ofensivos interrumpe/rompe ocultamiento
    if (user.hidingState === 'attempting') { game.cancelHideAttempt(ws.id, 'lanzar hechizo'); }
    else if (user.hidingState === 'hidden') { game.forceReveal(ws.id, 'lanzar hechizo'); }
    if (user.navegando) { handleProtocol.console('Debes dejar de navegar para realizar esta acción.', 'white', 0, 0, ws); return; }

    const itemInventary = user.inv[idPos];
    if (!itemInventary) return;

    const idItem = itemInventary.idItem;
    const item = v.datObj[idItem];

    if (item.clasesPermitidas && item.clasesPermitidas.length > 0 && item.clasesPermitidas.indexOf(user.idClase) < 0) {
      // Allow GMs/admins (privileges 1 & 2) to bypass class restrictions
      if (!(user.privileges === 1 || user.privileges === 2)) {
        handleProtocol.console('Tu clase no puede equipar ese item.', 'white', 0, 0, ws); return;
      }
    }
    if ((item.razaEnana && !game.isRazaEnana(user.idRaza) && item.objType == v.objType.armaduras) ||
        (!item.razaEnana && game.isRazaEnana(user.idRaza) && item.objType == v.objType.armaduras)) {
      handleProtocol.console('Tu raza no puede equipar ese item.', 'white', 0, 0, ws); return;
    }
    if (item.mujer && user.idGenero !== v.genero.mujer && item.objType == v.objType.armaduras) {
      handleProtocol.console('Solo las mujeres pueden equipar esa vestimenta.', 'white', 0, 0, ws); return;
    }
    // Hunter armor restriction: only cazador class can equip items flagged as hunterArmor
    if (item.hunterArmor && user.idClase !== v.clases.cazador) {
      handleProtocol.console('Solo los Cazadores pueden equipar esa armadura.', 'white', 0, 0, ws);
      return;
    }

    let oldEquippedSlot: number | null = null;

    switch (item.objType) {
      case v.objType.armaduras:
        oldEquippedSlot = user.idItemBody || 0;
        if (itemInventary.equipped) {
          user.idBody = game.bodyNaked(ws.id);
          if (user.idItemBody && user.inv[user.idItemBody]) user.inv[user.idItemBody].equipped = 0;
          user.idItemBody = 0;
        } else {
          user.idBody = item.anim;
          if (user.idItemBody && user.inv[user.idItemBody]) user.inv[user.idItemBody].equipped = 0;
          user.idItemBody = idPos;
          itemInventary.equipped = 1;
        }
        game.loopArea(ws, (target: any) => { if (!target.isNpc) handleProtocol.changeRopa(ws.id, user.idBody, idPos, v.clients[target.id]); });
        break;

      case v.objType.armas:
        oldEquippedSlot = user.idItemWeapon || 0;
        if (itemInventary.equipped) {
          user.idWeapon = 0;
          if (user.idItemWeapon && user.inv[user.idItemWeapon]) user.inv[user.idItemWeapon].equipped = 0;
          user.idItemWeapon = 0;
        } else {
          user.idWeapon = item.anim;
          if (user.idItemWeapon && user.inv[user.idItemWeapon]) user.inv[user.idItemWeapon].equipped = 0;
          user.idItemWeapon = idPos;
          itemInventary.equipped = 1;
        }
        game.loopArea(ws, (target: any) => {
          if (!target.isNpc) {
            handleProtocol.changeWeapon(ws.id, user.idWeapon, idPos, v.clients[target.id]);
            handleProtocol.playSound(ws.id, v.arSounds?.SND_SACARARMA, v.clients[target.id]);
          }
        });
        break;

      case v.objType.flechas:
        oldEquippedSlot = user.idItemArrow || 0;
        if (itemInventary.equipped) {
          if (user.idItemArrow && user.inv[user.idItemArrow]) user.inv[user.idItemArrow].equipped = 0;
          user.idItemArrow = 0;
        } else {
          if (user.idItemArrow && user.inv[user.idItemArrow]) user.inv[user.idItemArrow].equipped = 0;
          user.idItemArrow = idPos;
          itemInventary.equipped = 1;
        }
        game.loopArea(ws, (target: any) => { if (!target.isNpc) handleProtocol.changeArrow(ws.id, idPos, v.clients[target.id]); });
        break;

      case v.objType.escudos:
        oldEquippedSlot = user.idItemShield || 0;
        if (itemInventary.equipped) {
          user.idShield = 0;
          if (user.idItemShield && user.inv[user.idItemShield]) user.inv[user.idItemShield].equipped = 0;
          user.idItemShield = 0;
        } else {
          user.idShield = item.anim;
          if (user.idItemShield && user.inv[user.idItemShield]) user.inv[user.idItemShield].equipped = 0;
          user.idItemShield = idPos;
          itemInventary.equipped = 1;
        }
        game.loopArea(ws, (target: any) => {
          if (!target.isNpc) {
            handleProtocol.changeShield(ws.id, user.idShield, idPos, v.clients[target.id]);
            handleProtocol.playSound(ws.id, v.arSounds.SND_ESCUDO, v.clients[target.id]);
          }
        });
        break;

      case v.objType.cascos:
        oldEquippedSlot = user.idItemHelmet || 0;
        if (itemInventary.equipped) {
          user.idHelmet = 0;
          if (user.idItemHelmet && user.inv[user.idItemHelmet]) user.inv[user.idItemHelmet].equipped = 0;
          user.idItemHelmet = 0;
        } else {
          user.idHelmet = item.anim;
          if (user.idItemHelmet && user.inv[user.idItemHelmet]) user.inv[user.idItemHelmet].equipped = 0;
          user.idItemHelmet = idPos;
          itemInventary.equipped = 1;
        }
        game.loopArea(ws, (target: any) => { if (!target.isNpc) handleProtocol.changeHelmet(ws.id, user.idHelmet, idPos, v.clients[target.id]); });
        break;

      default: return; // tipo de item no manejado
    }

    // Sync equipped state back to client inventory
    handleProtocol.agregarUserInvItem(ws.id, idPos, ws);
    if (oldEquippedSlot !== null && oldEquippedSlot !== idPos) {
      handleProtocol.agregarUserInvItem(ws.id, oldEquippedSlot, ws);
    }
  } catch (err) { funct.dumpError(err); }
}

function connectCharacter(ws: any) {
  try {
    const idAccount = pkg.getString().trim();
    const idCharacter = pkg.getString().trim();
    const email = pkg.getString().trim();
    pkg.getByte(); // typeGame
    pkg.getByte(); // idChar
    getLogin().connect(ws, idAccount, idCharacter, email, 1, 0);
  } catch (err) { funct.dumpError(err); }
}

function position(ws: any) {
  try {
    const handleProtocol = getHandleProtocol();
    const game = getGame();
    const socket = getSocket();
    const npcs = getNpcs();
    const v = vars as any;

    // Prefer direct validation of user presence for test/runtime stability.
    const user = v.personajes[ws.id];
    if (!user) {
      if (typeof game.existPjOrClose === 'function') game.existPjOrClose(ws);
      return;
    }

    if (user.walk.pasos >= 30) {
      const msPasos = +Date.now() - user.walk.startTimer;
      if (msPasos < 6000) console.log(`[ALERT|POSITION | ${funct.dateFormat(new Date(), '%d-%m-%Y %H:%M:%S')}] Usuario: ${user.nameCharacter} - intervalo: ${msPasos}`);
      user.walk.pasos = 0;
      user.walk.startTimer = +Date.now();
    }
    user.walk.pasos++;

    const heading = pkg.getByte();
    if (heading < 1 || heading > 5) return;

    if (user.inmovilizado || user.paralizado) {
      if (+Date.now() - user.cooldownParalizado < v.timeInmo) {
        user.heading = heading;
        game.loopArea(ws, (target: any) => {
          if (!target.isNpc && target.id != ws.id) handleProtocol.changeHeading(ws.id, heading, v.clients[target.id]);
        });
        return;
      } else {
        user.inmovilizado = 0; user.paralizado = 0; user.cooldownParalizado = 0;
        handleProtocol.inmo(ws.id, 0, ws);
        return;
      }
    }

    if (user.meditar) {
      user.meditar = false;
      handleProtocol.console('Terminas de meditar.', 'white', 0, 0, ws);
      game.loopArea(ws, (client: any) => { if (!client.isNpc) handleProtocol.animFX(ws.id, 0, v.clients[client.id]); });
    }

    // Movimiento es una acción activa: interrumpe intentos o revela oculto
    if (user.hidingState === 'attempting') { game.cancelHideAttempt(ws.id, 'mover'); }
    else if (user.hidingState === 'hidden') {
      // Allow moving while hidden ONLY if class is cazador AND wearing hunter armor (or item explicitly allows it)
      let hasMoveFlagItem = false;
      try {
        const slots = ['idItemBody', 'idItemHelmet', 'idItemShield'];
        for (const s of slots) {
          const slot = (user as any)[s];
          if (!slot) continue;
          const itemIdEquipped = user.inv[slot].idItem;
          const item = (vars as any).datObj[itemIdEquipped] as any;
          if (!item) continue;
          if (item.moveWhileHidden || item.hunterArmor) { hasMoveFlagItem = true; break; }
        }
      } catch (err) { /* ignore */ }
      const allowMoveHidden = (user.idClase === (vars as any).clases.cazador) && hasMoveFlagItem;
      if (!allowMoveHidden) game.forceReveal(ws.id, 'mover');
    }

    // Nota: no cancelar casteo por movimiento aquí (se controla por spells específicos)

    const oldX = user.pos.x, oldY = user.pos.y;
    let newX = 0, newY = 0;
    if (heading == v.direcciones.right) newX = 1;
    else if (heading == v.direcciones.left) newX = -1;
    else if (heading == v.direcciones.down) newY = 1;
    else if (heading == v.direcciones.up) newY = -1;

    const posX = oldX + newX, posY = oldY + newY;
    user.heading = heading;

    // Cancelar timer de /salir si el personaje se mueve
    if (v.salirTimers?.[ws.id]) {
      const { cancelSalirTimer } = require('./timers');
      cancelSalirTimer(ws.id);
      handleProtocol.console('[Servidor] El proceso de salida fue cancelado.', '#FF4444', 0, 0, ws);
    }

    // Check tileExit on the destination tile (same logic as aoweb)
    const tileExit = (v.mapa[user.map]?.[posY]?.[posX] as any)?.tileExit;

    if (typeof tileExit !== 'undefined') {
      if (!v.mapa[tileExit.map]) {
        handleProtocol.console(`[Servidor] El mapa ${tileExit.map} no está cargado.`, '#FF4444', 0, 0, ws);
        return;
      }
      if (user.debug) handleProtocol.console(`[DBG] EXIT mapa${user.map}(${posX},${posY}) → mapa${tileExit.map}(${tileExit.x},${tileExit.y})`, '#ff9900', 0, 0, ws);
      npcs.deleteUserToAllNpcs(ws.id);
      game.telep(ws, tileExit.map, tileExit.x, tileExit.y);
      return;
    }

    // Check if position is legal, allowing movement over ghosts
    if (!game.legalPos(posX, posY, user.map, user.navegando, true)) {
      // Auto-open unlocked doors when walking into them
      if (game.hayObj(user.map, { x: posX, y: posY })) {
        const objMap = game.objMap(user.map, { x: posX, y: posY });
        const obj = (v.datObj as any)[objMap.objIndex];
        if (obj?.objType === v.objType.puerta && !obj.llave) {
          game.openDoor(ws.id, { x: posX, y: posY }, objMap, obj);
          if (game.legalPos(posX, posY, user.map, user.navegando)) {
            // Door was opened, allow movement
          } else {
            handleProtocol.actPositionServer(user.pos, user.heading, ws);
            user.stuckCounter = (user.stuckCounter ?? 0) + 1;
            if (user.stuckCounter >= 40 && !user.teleportingFree) {
              user.stuckCounter = 0;
              user.teleportingFree = true;
              const freePos = game.getFreeSpace(ws, user.map, user.pos.x, user.pos.y);
              if (freePos) game.telep(ws, user.map, freePos.x, freePos.y);
              setTimeout(() => { const u = (vars as any).personajes[ws.id]; if (u) u.teleportingFree = false; }, 3000);
            }
            return;
          }
        } else {
          const tile = v.mapa[user.map]?.[posY]?.[posX];
          const tileData = v.mapData[user.map]?.[posY]?.[posX];
          const npcOccupant = tileData?.id ? v.npcs[tileData.id] : null;
          const pjOccupant = tileData?.id ? v.personajes[tileData.id] : null;
          const blockReason = tile?.blocked ? 'tile-blocked' : pjOccupant ? `pj:${pjOccupant.nameCharacter}` : npcOccupant ? `npc:${npcOccupant.nameCharacter}` : 'unknown';
          if (user.debug) handleProtocol.console(`[DBG] BLOQUEADO (${posX},${posY}): ${blockReason}`, '#ff4444', 0, 0, ws);
          handleProtocol.actPositionServer(user.pos, user.heading, ws);
          user.stuckCounter = (user.stuckCounter ?? 0) + 1;
          if (user.stuckCounter >= 40 && !user.teleportingFree) {
            user.stuckCounter = 0;
            user.teleportingFree = true;
            const freePos = game.getFreeSpace(ws, user.map, user.pos.x, user.pos.y);
            if (freePos) game.telep(ws, user.map, freePos.x, freePos.y);
            setTimeout(() => { const u = (vars as any).personajes[ws.id]; if (u) u.teleportingFree = false; }, 3000);
          }
          return;
        }
      } else {
        const tile = v.mapa[user.map]?.[posY]?.[posX];
        const tileData = v.mapData[user.map]?.[posY]?.[posX];
        const npcOccupant = tileData?.id ? v.npcs[tileData.id] : null;
        const pjOccupant = tileData?.id ? v.personajes[tileData.id] : null;
        const blockReason = tile?.blocked ? 'tile-blocked' : pjOccupant ? `pj:${pjOccupant.nameCharacter}` : npcOccupant ? `npc:${npcOccupant.nameCharacter}` : 'unknown';
        if (user.debug) handleProtocol.console(`[DBG] BLOQUEADO (${posX},${posY}): ${blockReason}`, '#ff4444', 0, 0, ws);
        handleProtocol.actPositionServer(user.pos, user.heading, ws);
        user.stuckCounter = (user.stuckCounter ?? 0) + 1;
        if (user.stuckCounter >= 40 && !user.teleportingFree) {
          user.stuckCounter = 0;
          user.teleportingFree = true;
          const freePos = game.getFreeSpace(ws, user.map, user.pos.x, user.pos.y);
          if (freePos) game.telep(ws, user.map, freePos.x, freePos.y);
          setTimeout(() => { const u = (vars as any).personajes[ws.id]; if (u) u.teleportingFree = false; }, 3000);
        }
        return;
      }
    }

    user.stuckCounter = 0;

    // Handle ghost (dead character) on target tile - push them aside
    const targetOccupantId = v.mapData[user.map][posY][posX].id;
    if (targetOccupantId) {
      const targetOccupant = v.personajes[targetOccupantId];
      if (targetOccupant && !targetOccupant.isNpc && targetOccupant.dead) {
        // Find adjacent free tile to push ghost to
        const ghostPushDirs = [
          { x: posX + 1, y: posY },
          { x: posX - 1, y: posY },
          { x: posX, y: posY + 1 },
          { x: posX, y: posY - 1 },
        ];

        let ghostPushed = false;
        for (const newPos of ghostPushDirs) {
          if (game.legalPos(newPos.x, newPos.y, user.map, false)) {
            // Push ghost to this tile
            v.mapData[user.map][posY][posX].id = 0;
            v.mapData[user.map][newPos.y][newPos.x].id = targetOccupantId;
            targetOccupant.pos.x = newPos.x;
            targetOccupant.pos.y = newPos.y;

            // Notify nearby players of ghost movement
            game.loopArea({ id: targetOccupantId }, (target: any) => {
              if (!target.isNpc && target.id != targetOccupantId) {
                handleProtocol.actPosition(targetOccupantId, targetOccupant.pos, v.clients[target.id]);
              }
            });

            ghostPushed = true;
            break;
          }
        }

        if (!ghostPushed) {
          // No free adjacent tile, ghost stays, block movement
          handleProtocol.console('No hay espacio para mover al fantasma.', 'white', 0, 0, ws);
          handleProtocol.actPositionServer(user.pos, user.heading, ws);
          return;
        }
      }
    }

    v.mapData[user.map][oldY][oldX].id = 0;

    // Final safety check before overwriting target tile
    const finalCheck = v.mapData[user.map][posY][posX].id;
    if (finalCheck && finalCheck !== ws.id) {
      // Another entity moved here between our check and now - race condition
      console.warn(`[COLLISION] Race condition detected: ${ws.id} tried to move to occupied tile (${posX},${posY})`);
      // Revert old position
      v.mapData[user.map][oldY][oldX].id = ws.id;
      handleProtocol.actPositionServer(user.pos, user.heading, ws);
      return;
    }

    v.mapData[user.map][posY][posX].id = ws.id;
    user.pos.x = posX;
    user.pos.y = posY;
    // Record when user position was last updated (used to tolerate near-simultaneous casts)
    user.lastPosUpdate = +Date.now();

    game.loopArea(ws, (target: any) => {
      if (!target.isNpc && target.id != ws.id) handleProtocol.actPosition(ws.id, user.pos, v.clients[target.id]);
    });

    const renderEdge = (edgeCoords: { x: number; y: number }[]) => {
      for (const { x, y } of edgeCoords) {
        if (x >= 1 && y >= 1 && x <= 100 && y <= 100) {
          const mapData = v.mapData[user.map][y][x];
          if (mapData.id) {
            const newUserID = mapData.id;
            let target = v.personajes[newUserID];
            if (!target) {
              target = v.npcs[newUserID];
              if ((target.movement == 3 || target.movement == 2) && !user.dead) {
                if (v.areaNpc[newUserID] && v.areaNpc[newUserID].indexOf(ws.id) < 0) v.areaNpc[newUserID].push(ws.id);
              }
              handleProtocol.sendNpc(target); socket.send(ws);
            } else {
              handleProtocol.sendCharacter(target); socket.send(ws);
            }
            if (v.personajes[newUserID]) { handleProtocol.sendCharacter(user); socket.send(v.clients[newUserID]); }
          }
          const pos = { x, y };
          if (game.hayObj(user.map, pos)) {
            const item = game.objMap(user.map, pos);
            const obj = v.datObj[item.objIndex];
            if (obj && obj.objType == v.objType.puerta && item.objIndex == obj.indexAbierta) {
              handleProtocol.blockMap(user.map, pos, 0, ws);
              handleProtocol.blockMap(user.map, { x: pos.x - 1, y: pos.y }, 0, ws);
            }
            handleProtocol.renderItem(item.objIndex, user.map, pos, ws);
          }
        }
      }
    };

    const removeEdge = (edgeCoords: { x: number; y: number }[]) => {
      for (const { x, y } of edgeCoords) {
        if (x >= 1 && y >= 1 && x <= 100 && y <= 100) {
          const mapData = v.mapData[user.map][y][x];
          if (mapData.id) {
            const newUserID = mapData.id;
            handleProtocol.deleteCharacter(newUserID, ws);
            if (v.personajes[newUserID]) {
              handleProtocol.deleteCharacter(ws.id, v.clients[newUserID]);
            } else if (v.npcs[newUserID] && v.areaNpc[newUserID]) {
              const idx = v.areaNpc[newUserID].indexOf(ws.id);
              if (idx > -1) v.areaNpc[newUserID].splice(idx, 1);
            }
          }
          if (game.hayObj(user.map, { x, y })) handleProtocol.deleteItem(user.map, { x, y }, ws);
        }
      }
    };

    const buildCol = (colX: number, yStart: number, yEnd: number) =>
      Array.from({ length: yEnd - yStart + 1 }, (_, i) => ({ x: colX, y: yStart + i }));
    const buildRow = (rowY: number, xStart: number, xEnd: number) =>
      Array.from({ length: xEnd - xStart + 1 }, (_, i) => ({ x: xStart + i, y: rowY }));

    if (heading == v.direcciones.right) {
      renderEdge(buildCol(user.pos.x + 13, user.pos.y - 13, user.pos.y + 13));
      removeEdge(buildCol(user.pos.x - 14, user.pos.y - 13, user.pos.y + 13));
    } else if (heading == v.direcciones.left) {
      renderEdge(buildCol(user.pos.x - 13, user.pos.y - 13, user.pos.y + 13));
      removeEdge(buildCol(user.pos.x + 14, user.pos.y - 13, user.pos.y + 13));
    } else if (heading == v.direcciones.down) {
      renderEdge(buildRow(user.pos.y + 13, user.pos.x - 13, user.pos.x + 13));
      removeEdge(buildRow(user.pos.y - 14, user.pos.x - 13, user.pos.x + 13));
    } else if (heading == v.direcciones.up) {
      renderEdge(buildRow(user.pos.y - 13, user.pos.x - 13, user.pos.x + 13));
      removeEdge(buildRow(user.pos.y + 14, user.pos.x - 13, user.pos.x + 13));
    }
  } catch (err) { funct.dumpError(err); }
}

function dialog(ws: any) {
  try {
    const handleProtocol = getHandleProtocol();
    const game = getGame();
    const command = getCommand();
    const v = vars as any;

    if (!game.existPjOrClose(ws)) return;
    const user = v.personajes[ws.id];
    if (+Date.now() - user.dialogTimer > 500) {
      let msg = pkg.getString().trim();
      const date = new Date();
      if (!msg || user.muted > date) return;
      if (msg.length > v.textMaxLength) msg = msg.slice(0, v.textMaxLength);
      user.dialogTimer = +Date.now();
      if (msg[0] == '/') { command.msg(msg, ws); return; }

      let color = 'white';
      if (user.privileges == 1 || user.privileges == 2) color = '#419900';
      const name = game.getName(ws.id);

      game.loopArea(ws, (target: any) => {
        if (!target.isNpc) handleProtocol.dialog(ws.id, msg, name, color, 1, v.clients[target.id]);
      });
    }
  } catch (err) { funct.dumpError(err); }
}

function ping(ws: any) {
  try { getHandleProtocol().pong(ws); }
  catch (err) { funct.dumpError(err); }
}

function attackMele(ws: any) {
  try {
    const handleProtocol = getHandleProtocol();
    const game = getGame();
    const respawn = getRespawn();
    const v = vars as any;

    if (!game.existPjOrClose(ws)) return;
    const user = v.personajes[ws.id];
    if (user.dead) { handleProtocol.console('Los muertos no pueden atacar.', 'white', 0, 0, ws); return; }
    if (user.meditar) { handleProtocol.console('Debes dejar de meditar para realizar esta acción.', 'white', 0, 0, ws); return; }

    const itemWeapon = user.inv[user.idItemWeapon];
    if (itemWeapon && v.datObj[itemWeapon.idItem]?.proyectil) {
      if (!user.idItemArrow) { handleProtocol.console('No tienes flechas equipadas.', 'white', 0, 0, ws); return; }
      user.preparingRangeAt = +Date.now();
      return;
    }

    if (user.hit.hits >= 10) {
      const msHits = +Date.now() - user.hit.startTimer;
      if (msHits < 9000) console.log(`[ALERT|ATTACK | ${funct.dateFormat(new Date(), '%d-%m-%Y %H:%M:%S')}] Usuario: ${user.nameCharacter} - intervalo: ${msHits}`);
      user.hit.hits = 0; user.hit.startTimer = +Date.now();
    }
    user.hit.hits++;

    // Fixed melee cooldown - initialize on first attack
    if (!user.hitTimer) user.hitTimer = 0;
    const MELEE_COOLDOWN_MS = 600;
    if (+Date.now() - user.hitTimer < MELEE_COOLDOWN_MS) return;
    user.hitTimer = +Date.now();

    const px = user.pos.x, py = user.pos.y;
    const ph = user.heading;

    let recibe: string | undefined;
    switch (ph) {
      case 1: recibe = v.mapData[user.map][py - 1]?.[px]?.id; break;
      case 2: recibe = v.mapData[user.map][py + 1]?.[px]?.id; break;
      case 3: recibe = v.mapData[user.map][py]?.[px + 1]?.id; break;
      case 4: recibe = v.mapData[user.map][py]?.[px - 1]?.id; break;
    }
    if (!recibe) return;

    const pjSelected = v.personajes[recibe] || v.npcs[recibe];
    if (!pjSelected) return;
    if (Math.abs(pjSelected.pos.x - user.pos.x) + Math.abs(pjSelected.pos.y - user.pos.y) > 1) return;
    if (pjSelected.dead) { handleProtocol.console('No puedes atacar a un usuario muerto.', 'white', 0, 0, ws); return; }
    if (!pjSelected.isNpc && pjSelected.invisible) { handleProtocol.console('No puedes atacar a un personaje invisible.', 'white', 0, 0, ws); return; }
    if (pjSelected.isNpc && v.npcs[pjSelected.id]?.movement !== 3) { handleProtocol.console('No puedes atacar a este personaje.', 'white', 0, 0, ws); return; }

    game.loopArea(ws, (target: any) => {
      if (!target.isNpc) handleProtocol.playSound(ws.id, v.arSounds.SND_SWING, v.clients[target.id]);
    });

    if (pjSelected.hp > 0) {
      const dmg = pjSelected.isNpc ? game.userDmgNpc(ws.id, pjSelected.id) : game.userDmgUser(ws.id, pjSelected.id);
      if (dmg) {
        game.loopArea(ws, (target: any) => {
          if (!target.isNpc) {
            handleProtocol.dialog(ws.id, '' + dmg, '', 'red', 0, v.clients[target.id], 1);
            handleProtocol.playSound(ws.id, v.arSounds.SND_IMPACTO, v.clients[target.id]);
          }
        });
        respawn.muere(ws, recibe);
      }
    }
  } catch (err) { funct.dumpError(err); }
}

function attackRange(ws: any) {
  try {
    const handleProtocol = getHandleProtocol();
    const game = getGame(); // FIX 3: eliminada la redeclaración interna
    const respawn = getRespawn();
    const v = vars as any;

    if (!game.existPjOrClose(ws)) return;
    const user = v.personajes[ws.id];
    if (user.dead) { handleProtocol.console('Los muertos no pueden atacar.', 'white', 0, 0, ws); return; }
    if (user.meditar) { handleProtocol.console('Debes dejar de meditar para realizar esta acción.', 'white', 0, 0, ws); return; }

    const itemWeapon = user.inv[user.idItemWeapon];
    if (!itemWeapon || !user.idItemWeapon) return;
    const obj = v.datObj[itemWeapon.idItem];
    if (!obj.proyectil) return;
    if (!user.idItemArrow) { handleProtocol.console('No tienes flechas equipadas.', 'white', 0, 0, ws); return; }

    if (!user.bow) user.bow = { lanzados: 0, startTimer: +Date.now() };
    if (user.bow.lanzados >= 10) {
      const ms = +Date.now() - user.bow.startTimer;
      if (ms < 7000) console.log(`[ALERT|RANGEATTACK | ${funct.dateFormat(new Date(), '%d-%m-%Y %H:%M:%S')}] Usuario: ${user.nameCharacter} - intervalo: ${ms}`);
      user.bow.lanzados = 0; user.bow.startTimer = +Date.now();
    }
    user.bow.lanzados++;
    if (!user.hitRange) user.hitRange = 0;
    // Fixed range cooldown
    const RANGE_COOLDOWN_MS = 1200;
    // expose for test verification
    user.rangeCooldownMs = RANGE_COOLDOWN_MS;
    if (+Date.now() - user.hitRange < RANGE_COOLDOWN_MS) return;
    user.hitRange = +Date.now();

    // Require a recent prepare timestamp from `attackMele` (client prepares)
    const prepAt = user.preparingRangeAt || 0;
    if (!prepAt || (+Date.now() - prepAt) > 5000) {
      handleProtocol.console('No puedes usar esta arma asi', 'white', 0, 0, ws);
      return;
    }
    // consume the prepare flag once used
    delete user.preparingRangeAt;

    const pos = { x: pkg.getByte(), y: pkg.getByte() };
    if (!putils.isValidCoord(pos.x, pos.y)) return;
    if (Math.max(Math.abs(pos.x - user.pos.x), Math.abs(pos.y - user.pos.y)) > MAX_RANGE_ATTACK) {
      handleProtocol.console('Estás demasiado lejos del objetivo.', 'white', 0, 0, ws); return;
    }

    const mapRows = v.mapData[user.map];
    if (!mapRows || !mapRows[pos.y]) return;
    const tileSelected = mapRows[pos.y][pos.x];

    // Consumir flecha siempre (se disparó, independientemente del target)
    try {
      if (user.idItemArrow) game.quitarUserInvItem(ws.id, user.idItemArrow, 1);
    } catch (e) { /* ignore */ }

    // Validar target (sin target = disparo al aire, flecha ya consumida)
    if (!tileSelected || !tileSelected.id) {
      user.spellsErrados++;
      // If the user is a hunter, play SWING instead of impact when shooting empty space
      if (user.idClase == v.clases.cazador) {
        game.loopArea(ws, (target: any) => { if (!target.isNpc) handleProtocol.playSound(ws.id, v.arSounds.SND_SWING, v.clients[target.id]); });
      }
      return;
    }
    const pjSelectedRange = v.personajes[tileSelected.id] || v.npcs[tileSelected.id];
    if (!pjSelectedRange) {
      user.spellsErrados++;
      if (user.idClase == v.clases.cazador) {
        game.loopArea(ws, (target: any) => { if (!target.isNpc) handleProtocol.playSound(ws.id, v.arSounds.SND_SWING, v.clients[target.id]); });
      }
      return;
    }
    if (pjSelectedRange.dead) { handleProtocol.console('No puedes atacar a un usuario muerto.', 'white', 0, 0, ws); return; }
    if (pjSelectedRange.isNpc && v.npcs[pjSelectedRange.id]?.movement !== 3) { handleProtocol.console('No puedes atacar a este personaje.', 'white', 0, 0, ws); return; }

    if (pjSelectedRange.hp > 0) {
      const dmg = pjSelectedRange.isNpc ? game.userDmgNpc(ws.id, pjSelectedRange.id) : game.userDmgUser(ws.id, pjSelectedRange.id);
      if (dmg) {
        game.loopArea(ws, (target: any) => {
          if (!target.isNpc) {
            handleProtocol.dialog(ws.id, '' + dmg, '', 'red', 0, v.clients[target.id], 1);
            handleProtocol.playSound(ws.id, v.arSounds.SND_IMPACTO2, v.clients[target.id]);
          }
        });
        respawn.muere(ws, tileSelected.id);
      } else {
        // Impacto fallido: hunters should play SWING instead of impact
        if (user.idClase == v.clases.cazador) {
          game.loopArea(ws, (target: any) => { if (!target.isNpc) handleProtocol.playSound(ws.id, v.arSounds.SND_SWING, v.clients[target.id]); });
        }
      }
    }
  } catch (err) { funct.dumpError(err); }
}

function attackSpell(ws: any) {
  try {
    const handleProtocol = getHandleProtocol();
    const game = getGame();
    const login = getLogin();
    const socket = getSocket();
    const respawn = getRespawn();
    const npcs = getNpcs();
    const v = vars as any;

    if (!game.existPjOrClose(ws)) return;
    const user = v.personajes[ws.id];
    if (user.dead) { handleProtocol.console('Los muertos no pueden tirar hechizos.', 'white', 0, 0, ws); return; }

    if (user.spell.lanzados >= 10) {
      const ms = +Date.now() - user.spell.startTimer;
      if (ms < 7000) console.log(`[ALERT|ATTACKSPELL | ${funct.dateFormat(new Date(), '%d-%m-%Y %H:%M:%S')}] Usuario: ${user.nameCharacter} - intervalo: ${ms}`);
      user.spell.lanzados = 0; user.spell.startTimer = +Date.now();
    }
    user.spell.lanzados++;
    if (+Date.now() - user.hitSpell < 1000) return;
    user.hitSpell = +Date.now();

    if (user.meditar) { handleProtocol.console('Debes dejar de meditar para realizar esta acción.', 'white', 0, 0, ws); return; }

    const idPos = pkg.getByte();
    if (!putils.isValidSlot(idPos, MAX_USER_HECHIZOS)) return;
    if (!user.spells[idPos]) return;
    const idSpell = user.spells[idPos].idSpell;
    const datSpell = v.datSpell[idSpell];
    if (datSpell.minLevel && user.level < datSpell.minLevel) {
      handleProtocol.console(`Necesitas nivel ${datSpell.minLevel} para lanzar este hechizo.`, 'white', 0, 0, ws); return;
    }
    if (user.mana < datSpell.manaRequired) return;

    const pos = { x: pkg.getByte(), y: pkg.getByte() };
    if (pos.x < 0 || pos.x > 100 || pos.y < 0 || pos.y > 100) return;

    // Hechizos de invocación (type 4)
    if (Number(datSpell.type) === 4) {
      const elementalNpcMap: Record<number, number> = { 26: 93, 27: 92, 28: 94 };
      const npcId = elementalNpcMap[idSpell];
      if (!npcId) { handleProtocol.console('Este hechizo de invocación aún no está implementado.', 'white', 0, 0, ws); return; }
      const datNpc = v.datNpc[npcId];
      if (!datNpc) return;

      const adjacentDirs = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 },
        { dx: 1, dy: -1 }, { dx: 1, dy: 1 }, { dx: -1, dy: 1 }, { dx: -1, dy: -1 }];
      let spawnPos: { x: number; y: number } | null = null;
      for (const dir of adjacentDirs) {
        const tx = user.pos.x + dir.dx, ty = user.pos.y + dir.dy;
        if (tx >= 1 && tx <= 100 && ty >= 1 && ty <= 100 &&
          game.legalPos(tx, ty, user.map, datNpc.aguaValida) && !v.mapData[user.map][ty][tx].id) {
          spawnPos = { x: tx, y: ty }; break;
        }
      }
      if (!spawnPos) { handleProtocol.console('No hay espacio para invocar el elemental.', 'white', 0, 0, ws); return; }

      const newNpc = npcs.createNpc();
      let newNpcId = login.createId();
      while (v.npcs[newNpcId] || v.personajes[newNpcId]) newNpcId = login.createId();
      newNpc.id = newNpcId;
      newNpc.map = user.map; newNpc.pos = spawnPos;
      Object.assign(newNpc, { nameCharacter: datNpc.name, color: 'white', isNpc: true, idBody: datNpc.idBody, idHead: datNpc.idHead || 0, movement: 3, npcType: parseInt(datNpc.npcType) || 0, exp: datNpc.exp || 0, gold: datNpc.gold || 0, hp: datNpc.hp, maxHp: datNpc.maxHp, minHit: datNpc.minHit, maxHit: datNpc.maxHit, def: datNpc.def || 0, poderAtaque: datNpc.poderAtaque || 0, poderEvasion: datNpc.poderEvasion || 0, aguaValida: datNpc.aguaValida || 0, cooldownAtaque: +Date.now() + 2000 });
      v.npcs[newNpc.id] = newNpc; v.areaNpc[newNpc.id] = [];
      v.mapData[user.map][spawnPos.y][spawnPos.x].id = newNpc.id;
      user.mana -= datSpell.manaRequired; handleProtocol.updateMana(user.mana, ws);
      game.loopArea(ws, (client: any) => {
        if (!client.isNpc) {
          handleProtocol.sendNpc(newNpc); socket.send(v.clients[client.id]);
          handleProtocol.dialog(ws.id, datSpell.palabrasMagicas, '', '#E69500', 0, v.clients[client.id], 1);
        }
      });
      return;
    }

    const tileSelectedSpell = v.mapData[user.map][pos.y]?.[pos.x];
    if (!tileSelectedSpell || !tileSelectedSpell.id) { user.spellsErrados++; return; }

    // FIX 5: validar rango antes de iniciar el casteo
    if (Math.max(Math.abs(pos.x - user.pos.x), Math.abs(pos.y - user.pos.y)) > MAX_RANGE_ATTACK) {
      handleProtocol.console('Estás demasiado lejos del objetivo.', 'white', 0, 0, ws); return;
    }

    const targetId = tileSelectedSpell.id;
    user.spellCasting = {
      idSpell,
      targetId,
      targetX: pos.x,
      targetY: pos.y,
      startedAt: Date.now()
    };

    game.startSpellCasting(ws.id, idSpell, pos.x, pos.y);
    return;
  } catch (err) { funct.dumpError(err); }
}

// ── Protocol class ────────────────────────────────────────────────────────────

class Protocol {
  private dictionaryServer: Record<number, (ws: any) => void> = {};

  constructor() {
    // Se inicializa en init() después de que pkg esté listo
  }

  init() {
    this.dictionaryServer[pkg.serverPacketID.changeHeading] = changeHeading;
    this.dictionaryServer[pkg.serverPacketID.click] = eventClick;
    this.dictionaryServer[pkg.serverPacketID.useItem] = useItem;
    this.dictionaryServer[pkg.serverPacketID.equiparItem] = equiparItem;
    this.dictionaryServer[pkg.serverPacketID.connectCharacter] = connectCharacter;
    this.dictionaryServer[pkg.serverPacketID.position] = position;
    this.dictionaryServer[pkg.serverPacketID.dialog] = dialog;
    this.dictionaryServer[pkg.serverPacketID.ping] = ping;
    this.dictionaryServer[pkg.serverPacketID.attackMele] = attackMele;
    this.dictionaryServer[pkg.serverPacketID.attackRange] = attackRange;
    this.dictionaryServer[pkg.serverPacketID.attackSpell] = attackSpell;
    this.dictionaryServer[pkg.serverPacketID.tirarItem] = tirarItem;
    this.dictionaryServer[pkg.serverPacketID.agarrarItem] = agarrarItem;
    this.dictionaryServer[pkg.serverPacketID.buyItem] = buyItem;
    this.dictionaryServer[pkg.serverPacketID.sellItem] = sellItem;
    this.dictionaryServer[pkg.serverPacketID.changeSeguro] = changeSeguro;
    this.dictionaryServer[pkg.serverPacketID.moveSpell] = moveSpell;
    this.dictionaryServer[pkg.serverPacketID.depositBoveda] = depositBoveda;
    this.dictionaryServer[pkg.serverPacketID.retirarBoveda] = retirarBoveda;
    this.dictionaryServer[pkg.serverPacketID.depositBovedaOro] = depositBovedaOro;
    this.dictionaryServer[pkg.serverPacketID.retirarBovedaOro] = retirarBovedaOro;
    this.dictionaryServer[pkg.serverPacketID.requestOcultar] = requestOcultar;
    // Some workspace/module versions of @ao/protocol may not include
    // `dragItemEnInventario` in the typed `serverPacketID`. Use a
    // non-typed access to avoid a TS compile error while keeping runtime
    // behaviour intact.
    const _dragItemId = (pkg as any).serverPacketID?.dragItemEnInventario;
    if (typeof _dragItemId !== 'undefined') this.dictionaryServer[_dragItemId] = dragItemEnInventario;
  }

  handleData(ws: any, packageID: number) {
    try {
      const handler = this.dictionaryServer[packageID];
      if (handler) handler(ws);
    } catch (err) { funct.dumpError(err); }
  }
}

const protocol = new Protocol();
protocol.init();

export default protocol;
module.exports = protocol;
