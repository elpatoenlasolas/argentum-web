/**
 * handleProtocol.ts — Constructores de paquetes servidor → cliente
 * Migrado desde handleProtocol.js
 */
import { vars } from './vars';
import pkg from './packageBuffer';
// aoClassicMap removed — use existing map data

// Lazy require para evitar dependencias circulares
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

// ── Helpers privados ─────────────────────────────────────────────────────────

function isRazaEnana(idRaza: number): boolean {
  const v = vars as any;
  return idRaza == v.razas.gnomo || idRaza == v.razas.enano;
}

/**
 * Returns 1 if the user can use the item, 0 if any restriction is violated.
 * Mirrors the equip-restriction checks in protocol.ts so the client can
 * render a visual indicator (red overlay) on items the user cannot use.
 */
function itemValidUser(idUser: string, idItem: number): number {
  const user = vars.personajes[idUser] as any;
  const obj = (vars.datObj as any)[idItem];
  const v = vars as any;
  if (!user || !obj) return 1;

  // Class restriction: list non-empty and user's class not in it → invalid
  // Allow GMs/admins (privileges 1 & 2) to bypass class restrictions.
  if (obj.clasesPermitidas && obj.clasesPermitidas.length > 0 && obj.clasesPermitidas.indexOf(user.idClase) < 0) {
    if (!(user.privileges === 1 || user.privileges === 2)) return 0;
  }

  if (obj.objType == v.objType.armaduras) {
    // Dwarf armor on non-dwarf
    if (obj.razaEnana && !isRazaEnana(user.idRaza)) return 0;
    // Non-dwarf armor on dwarf/gnomo
    if (!obj.razaEnana && isRazaEnana(user.idRaza)) return 0;
    // Female-only armor on male
    if (obj.mujer && user.idGenero !== v.genero.mujer) return 0;
  }

  return 1;
}

function dataObj(idItem: number): string {
  try {
    const obj = (vars.datObj as any)[idItem];
    const v = vars as any;
    let data = '';
    switch (obj.objType) {
      case v.objType.armas:
        data = `Daño: ${obj.minHit}/${obj.maxHit}`;
        if (obj.apu) data += ' | Apuñala';
        if (obj.staffDamageBonus) data += ` | Daño mágico: ${obj.staffDamageBonus}`;
        break;
      case v.objType.armaduras:
      case v.objType.escudos:
        data = `Defensa: ${obj.minDef}/${obj.maxDef}`;
        break;
      case v.objType.cascos:
        data = `Defensa: ${obj.minDef}/${obj.maxDef}`;
        if (obj.minDefMag && obj.maxDefMag) data += ` | Defensa Mágica: ${obj.minDefMag}/${obj.maxDefMag}`;
        break;
      case v.objType.flechas:
        data = `Daño: ${obj.minHit}/${obj.maxHit}`;
        break;
      case v.objType.pergaminos: {
        const spell = v.datSpell[obj.spellIndex];
        if (spell.minHp && spell.maxHp) {
          if (spell.subeHp === 1) data = `Curación: ${spell.minHp}/${spell.maxHp} | `;
          else if (spell.subeHp == 2) data = `Daño: ${spell.minHp}/${spell.maxHp} | `;
        }
        data += `Maná requerida: ${spell.manaRequired}`;
        break;
      }
    }
    return data;
  } catch { return ''; }
}

// ── HandleServer ──────────────────────────────────────────────────────────────

class HandleServer {
  changeHeading(idUser: string, heading: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.changeHeading);
    pkg.writeDouble(Number(idUser));
    pkg.writeByte(heading);
    getSocket().send(client);
  }

  console(msg: string, color: string, bold: number, italica: number, client: any, isPrivate = false) {
    pkg.setPackageID(pkg.clientPacketID.console);
    pkg.writeString(msg);
    if (color) { pkg.writeByte(1); pkg.writeString(color); } else { pkg.writeByte(0); }
    pkg.writeByte(bold);
    pkg.writeByte(italica);
    // New flag: indicate this console packet is a private/whisper message
    pkg.writeByte(isPrivate ? 1 : 0);
    getSocket().send(client);
  }

  consoleToAll(msg: string, color: string, bold: number, italica: number) {
    pkg.setPackageID(pkg.clientPacketID.console);
    pkg.writeString(msg);
    if (color) { pkg.writeByte(1); pkg.writeString(color); } else { pkg.writeByte(0); }
    pkg.writeByte(bold);
    pkg.writeByte(italica);
    // Broadcast messages are never private
    pkg.writeByte(0);
    getSocket().sendAll(pkg.dataSend());
  }

  changeHelmet(idUser: string, idHelmet: number, idPos: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.changeHelmet);
    pkg.writeDouble(Number(idUser)); pkg.writeShort(idHelmet); pkg.writeByte(idPos);
    getSocket().send(client);
  }

  changeRopa(idUser: string, idBody: number, idPos: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.changeRopa);
    pkg.writeDouble(Number(idUser)); pkg.writeShort(idBody); pkg.writeByte(idPos);
    getSocket().send(client);
  }

  changeWeapon(idUser: string, idWeapon: number, idPos: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.changeWeapon);
    pkg.writeDouble(Number(idUser)); pkg.writeShort(idWeapon); pkg.writeByte(idPos);
    getSocket().send(client);
  }

  changeArrow(idUser: string, idPos: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.changeArrow);
    pkg.writeDouble(Number(idUser)); pkg.writeByte(idPos);
    getSocket().send(client);
  }

  changeShield(idUser: string, idShield: number, idPos: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.changeShield);
    pkg.writeDouble(Number(idUser)); pkg.writeShort(idShield); pkg.writeByte(idPos);
    getSocket().send(client);
  }

  inmo(idUser: string, inmo: number, client: any) {
    const user = vars.personajes[idUser] as any;
    pkg.setPackageID(pkg.clientPacketID.inmo);
    pkg.writeByte(inmo); pkg.writeByte(user.pos.x); pkg.writeByte(user.pos.y);
    getSocket().send(client);
  }

  actPositionServer(pos: { x: number; y: number }, heading: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.actPositionServer);
    pkg.writeByte(pos.x); pkg.writeByte(pos.y); pkg.writeByte(heading);
    getSocket().send(client);
  }

  actPosition(idUser: string, pos: { x: number; y: number }, client: any) {
    pkg.setPackageID(pkg.clientPacketID.actPosition);
    pkg.writeDouble(Number(idUser)); pkg.writeByte(pos.x); pkg.writeByte(pos.y);
    getSocket().send(client);
  }

  deleteCharacter(idUser: string, client: any) {
    pkg.setPackageID(pkg.clientPacketID.deleteCharacter);
    pkg.writeDouble(Number(idUser));
    getSocket().send(client);
  }

  dialog(idUser: string, msg: string, name: string, color: string, consoleFlag: number, client: any, noBackground?: boolean) {
    pkg.setPackageID(pkg.clientPacketID.dialog);
    pkg.writeDouble(Number(idUser)); pkg.writeString(msg);
    if (name) { pkg.writeByte(1); pkg.writeString(name); } else { pkg.writeByte(0); }
    pkg.writeString(color); pkg.writeByte(consoleFlag); pkg.writeByte(noBackground ? 1 : 0);
    getSocket().send(client);
  }

  pong(client: any) {
    pkg.setPackageID(pkg.clientPacketID.pong);
    getSocket().send(client);
  }

  animFX(idUser: string, fxGrh: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.animFX);
    pkg.writeDouble(Number(idUser)); pkg.writeShort(fxGrh);
    getSocket().send(client);
  }

  playSound(_idUser: string, idSound: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.playSound);
    pkg.writeByte(idSound);
    getSocket().send(client);
  }

  invisible(state: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.invisible);
    pkg.writeByte(state);
    getSocket().send(client);
  }

  updateMana(mana: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.updateMana);
    pkg.writeShort(mana);
    getSocket().send(client);
  }

  updateAgilidad(agilidad: number, client: any, remainingMs?: number) {
    pkg.setPackageID(pkg.clientPacketID.updateAgilidad);
    pkg.writeByte(agilidad); pkg.writeInt(remainingMs || 0);
    getSocket().send(client);
  }

  updateFuerza(fuerza: number, client: any, remainingMs?: number) {
    pkg.setPackageID(pkg.clientPacketID.updateFuerza);
    pkg.writeByte(fuerza); pkg.writeInt(remainingMs || 0);
    getSocket().send(client);
  }

  updateHP(hp: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.updateHP);
    pkg.writeShort(hp);
    getSocket().send(client);
  }

  updateMaxHP(_idUser: string, hp: number, maxHP: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.updateMaxHP);
    pkg.writeShort(hp); pkg.writeShort(maxHP);
    getSocket().send(client);
  }

  telepMe(idUser: string, idMap: number, pos: { x: number; y: number }, client: any) {
    pkg.setPackageID(pkg.clientPacketID.telepMe);
    pkg.writeDouble(Number(idUser)); pkg.writeShort(idMap); pkg.writeByte(pos.x); pkg.writeByte(pos.y);
    getSocket().send(client);
  }

  sendMyCharacter(character: any) {
    const v = vars as any;
    pkg.setPackageID(pkg.clientPacketID.getMyCharacter);
    pkg.writeDouble(Number(character.id));
    pkg.writeString(character.nameCharacter);
    pkg.writeByte(character.idClase);
    pkg.writeShort(character.map);
    pkg.writeByte(character.pos.x);
    pkg.writeByte(character.pos.y);
    pkg.writeShort(character.idHead);
    pkg.writeShort(character.idHelmet);
    pkg.writeShort(character.idWeapon);
    pkg.writeShort(character.idShield);
    pkg.writeShort(character.idBody);
    pkg.writeShort(character.hp);
    pkg.writeShort(character.maxHp);
    pkg.writeShort(character.mana);
    pkg.writeShort(character.maxMana);
    pkg.writeByte(character.privileges);
    pkg.writeDouble(character.exp);
    pkg.writeDouble(character.expNextLevel);
    pkg.writeByte(character.level);
    pkg.writeInt(character.gold);
    pkg.writeByte(character.heading);
    pkg.writeByte(character.inmovilizado);
    pkg.writeByte(character.zonaSegura);
    pkg.writeString(character.color);
    pkg.writeString(character.clan);
    pkg.writeByte(character.navegando);
    pkg.writeByte(character.attrAgilidad);
    pkg.writeByte(character.attrFuerza);
    pkg.writeByte(Object.keys(character.inv).length);

    for (const idPos in character.inv) {
      const item = character.inv[idPos];
      const idItem = item.idItem;
      pkg.writeByte(Number(idPos));
      pkg.writeInt(idItem);
      const datObj = (v.datObj && v.datObj[idItem]) ? v.datObj[idItem] : {};
      pkg.writeString(datObj.name || '');
      pkg.writeByte(item.equipped);
      pkg.writeShort(datObj.grhIndex || 0);
      pkg.writeShort(item.cant);
      pkg.writeInt(datObj.valor || 0);
      pkg.writeByte(datObj.objType || 0);
      pkg.writeByte(itemValidUser(character.id, idItem));
      pkg.writeString(dataObj(idItem));
    }

    if (character.maxMana > 0) {
      pkg.writeByte(Object.keys(character.spells).length);
      for (const idPos in character.spells) {
        const spell = character.spells[idPos];
        const idSpell = spell.idSpell;
        const datSpell = (v.datSpell && v.datSpell[idSpell]) ? v.datSpell[idSpell] : {};
        pkg.writeByte(Number(idPos));
        pkg.writeShort(idSpell);
        pkg.writeString(datSpell.name || '');
        pkg.writeShort(datSpell.manaRequired || 0);
        pkg.writeShort(datSpell.minSkill || 0);
        pkg.writeString(datSpell.desc || '');
      }
    }
  }

  sendNpc(npc: any) {
    pkg.setPackageID(pkg.clientPacketID.getNpc);
    pkg.writeDouble(Number(npc.id));
    pkg.writeString(npc.nameCharacter);
    pkg.writeByte(npc.idClase);
    pkg.writeShort(npc.map);
    pkg.writeByte(npc.pos.x);
    pkg.writeByte(npc.pos.y);
    pkg.writeShort(npc.idHead);
    pkg.writeShort(npc.idHelmet);
    pkg.writeShort(npc.idWeapon);
    pkg.writeShort(npc.idShield);
    pkg.writeShort(npc.idBody);
    pkg.writeByte(npc.heading);
    pkg.writeString(npc.color);
    pkg.writeString(npc.clan);
  }

  sendCharacter(character: any) {
    pkg.setPackageID(pkg.clientPacketID.getCharacter);
    pkg.writeDouble(Number(character.id));
    pkg.writeString(character.nameCharacter);
    pkg.writeByte(character.idClase);
    pkg.writeShort(character.map);
    pkg.writeByte(character.pos.x);
    pkg.writeByte(character.pos.y);
    pkg.writeShort(character.idHead);
    pkg.writeShort(character.idHelmet);
    pkg.writeShort(character.idWeapon);
    pkg.writeShort(character.idShield);
    pkg.writeShort(character.idBody);
    pkg.writeByte(character.privileges);
    pkg.writeByte(character.heading);
    pkg.writeString(character.color);
    pkg.writeString(character.clan);
    pkg.writeByte(character.ghost ? 1 : 0);
  }

  actMyLevel(idUser: string, client: any) {
    const user = vars.personajes[idUser] as any;
    pkg.setPackageID(pkg.clientPacketID.actMyLevel);
    // Send the same fields and order as getMyCharacter so client handlers
    // can reuse the same deserialization logic: exp, expNextLevel, level,
    // hp, maxHp, mana, maxMana
    pkg.writeDouble(user.exp);
    pkg.writeDouble(user.expNextLevel);
    pkg.writeByte(user.level);
    pkg.writeShort(user.hp);
    pkg.writeShort(user.maxHp);
    pkg.writeShort(user.mana);
    pkg.writeShort(user.maxMana);
    getSocket().send(client);
  }

  actExp(exp: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.actExp);
    pkg.writeDouble(exp);
    getSocket().send(client);
  }

  actGold(gold: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.actGold);
    pkg.writeInt(gold);
    getSocket().send(client);
  }

  actOnline(usersOnline: number) {
    pkg.setPackageID(pkg.clientPacketID.actOnline);
    pkg.writeShort(usersOnline);
    getSocket().sendAll(pkg.dataSend());
  }

  error(msg: string, client: any) {
    pkg.setPackageID(pkg.clientPacketID.error);
    pkg.writeString(msg);
    const socket = getSocket();
    socket.send(client);
    socket.close(client);
  }

  putBodyAndHeadDead(idUser: string, client: any) {
    const user = vars.personajes[idUser] as any;
    pkg.setPackageID(pkg.clientPacketID.putBodyAndHeadDead);
    pkg.writeDouble(Number(idUser));
    pkg.writeShort(user.idHead); pkg.writeShort(user.idHelmet);
    pkg.writeShort(user.idWeapon); pkg.writeShort(user.idShield); pkg.writeShort(user.idBody);
    getSocket().send(client);
  }

  revivirUsuario(idUser: string, client: any) {
    const user = vars.personajes[idUser] as any;
    pkg.setPackageID(pkg.clientPacketID.revivirUsuario);
    pkg.writeDouble(Number(idUser)); pkg.writeShort(user.idHead); pkg.writeShort(user.idBody);
    getSocket().send(client);
  }

  quitarUserInvItem(idUser: string, idPos: number | string, cant: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.quitarUserInvItem);
    pkg.writeDouble(Number(idUser)); pkg.writeByte(Number(idPos)); pkg.writeShort(cant);
    getSocket().send(client);
  }

  renderItem(idItem: number, idMap: number, pos: { x: number; y: number }, client: any) {
    pkg.setPackageID(pkg.clientPacketID.renderItem);
    pkg.writeInt(idItem); pkg.writeShort(idMap); pkg.writeByte(pos.x); pkg.writeByte(pos.y);
    getSocket().send(client);
  }

  deleteItem(idMap: number, pos: { x: number; y: number }, client: any) {
    pkg.setPackageID(pkg.clientPacketID.deleteItem);
    pkg.writeShort(idMap); pkg.writeByte(pos.x); pkg.writeByte(pos.y);
    getSocket().send(client);
  }

  agregarUserInvItem(idUser: string, idPos: number | string, client: any) {
    const v = vars as any;
    pkg.setPackageID(pkg.clientPacketID.agregarUserInvItem);
    const user = v.personajes[idUser];
    const item = user.inv[idPos];
    if (!item) return;
    const idItem = item.idItem;
    const objData = v.datObj[idItem];
    if (!objData) return;
    pkg.writeByte(Number(idPos));
    pkg.writeInt(idItem);
    pkg.writeString(objData.name);
    pkg.writeByte(item.equipped);
    pkg.writeShort(objData.grhIndex);
    pkg.writeShort(item.cant);
    pkg.writeInt(parseInt(String(objData.valor / 3)));
    pkg.writeByte(objData.objType);
    pkg.writeByte(itemValidUser(idUser, idItem));
    pkg.writeString(dataObj(idItem));
    getSocket().send(client);
  }

  blockMap(idMap: number, pos: { x: number; y: number }, block: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.blockMap);
    pkg.writeShort(idMap); pkg.writeByte(pos.x); pkg.writeByte(pos.y); pkg.writeByte(block);
    getSocket().send(client);
  }

  openTrade(idUser: string, idNpc: string, client: any) {
    const v = vars as any;
    const user = v.personajes[idUser];
    const npc = v.npcs[idNpc];
    pkg.setPackageID(pkg.clientPacketID.openTrade);
    // NPC sell list: include items that have valid datObj entries. Send the
    // original npc.objs key (idPos) so the client can reference the exact
    // server-side slot when requesting a purchase. This avoids index shifts
    // when some entries are filtered out.
    const npcEntries = Object.entries(npc.objs || {}).filter(([, it]: any) => v.datObj && v.datObj[(it as any).item]) as [string, any][];
    pkg.writeByte(npcEntries.length);
    for (const [key, item] of npcEntries as [string, any][]) {
      const idPos = parseInt(String(key));
      const objItem = v.datObj[(item as any).item];
      pkg.writeByte(idPos);
      pkg.writeShort(objItem.grhIndex || 0);
      pkg.writeString(objItem.name || '');
      pkg.writeShort(item.cant || 0);
      pkg.writeInt(objItem.valor || 0);
      pkg.writeByte(itemValidUser(idUser, item.item));
      pkg.writeString(dataObj(item.item));
    }
    // User inventory: only include items with datObj entries
    const invKeys = Object.keys(user.inv || {}).filter(k => {
      const it = user.inv[k];
      return it && v.datObj && v.datObj[it.idItem];
    });
    pkg.writeByte(invKeys.length);
    for (const idPos of invKeys) {
      const itemUser = user.inv[idPos];
      const dat = v.datObj[itemUser.idItem] || {};
      pkg.writeShort(dat.grhIndex || 0);
      pkg.writeString(dat.name || '');
      pkg.writeShort(itemUser.cant || 0);
      pkg.writeInt(parseInt(String((dat.valor || 0) / 3)));
      pkg.writeByte(itemUser.equipped ? 1 : 0);
      pkg.writeByte(parseInt(String(idPos)));
      pkg.writeByte(itemValidUser(idUser, itemUser.idItem));
      pkg.writeString(dataObj(itemUser.idItem));
    }
    getSocket().send(client);
  }

  openBoveda(idUser: string, client: any) {
    const v = vars as any;
    const user = v.personajes[idUser];
    pkg.setPackageID(pkg.clientPacketID.openBoveda);
    const bovedaKeys = Object.keys(user.boveda || {});
    pkg.writeByte(bovedaKeys.length);
    for (const idPos of bovedaKeys) {
      const item = user.boveda[idPos];
      const objItem = v.datObj[item.idItem];
      pkg.writeByte(parseInt(idPos));
      pkg.writeShort(objItem.grhIndex);
      pkg.writeString(objItem.name);
      pkg.writeShort(item.cant);
      pkg.writeString(objItem.desc || '');
    }
    const invKeys = Object.keys(user.inv || {});
    pkg.writeByte(invKeys.length);
    for (const idPosInv of invKeys) {
      const itemUser = user.inv[idPosInv];
      const objUser = v.datObj[itemUser.idItem];
      pkg.writeByte(parseInt(idPosInv));
      pkg.writeShort(objUser.grhIndex);
      pkg.writeString(objUser.name);
      pkg.writeShort(itemUser.cant);
      pkg.writeByte(itemUser.equipped ? 1 : 0);
      pkg.writeString(objUser.desc || '');
    }
    pkg.writeInt(user.gold || 0);
    pkg.writeInt(user.bovedaOro || 0);
    getSocket().send(client);
  }

  aprenderSpell(idUser: string, idPosSpell: number) {
    const v = vars as any;
    const user = v.personajes[idUser];
    const spell = user.spells[idPosSpell];
    const idSpell = spell.idSpell;
    const datSpell = v.datSpell[idSpell];
    pkg.setPackageID(pkg.clientPacketID.aprenderSpell);
    pkg.writeByte(idPosSpell);
    pkg.writeShort(idSpell);
    pkg.writeString(datSpell.name);
    pkg.writeShort(datSpell.manaRequired);
    pkg.writeShort(datSpell.minSkill);
    pkg.writeString(datSpell.desc || '');
    getSocket().send(v.clients[idUser]);
  }

  closeForce(idUser: string) {
    pkg.setPackageID(pkg.clientPacketID.closeForce);
    getSocket().send(vars.clients[idUser]);
  }

  nameMap(idUser: string) {
    const user = vars.personajes[idUser] as any;
    pkg.setPackageID(pkg.clientPacketID.nameMap);
    pkg.writeString((vars.mapData[user.map] as any).name);
    getSocket().send(vars.clients[idUser]);
  }

  changeBody(idUser: string, client: any) {
    const user = vars.personajes[idUser] as any;
    pkg.setPackageID(pkg.clientPacketID.changeBody);
    pkg.writeDouble(Number(idUser));
    pkg.writeShort(user.idHead); pkg.writeShort(user.idBody);
    pkg.writeShort(user.idHelmet); pkg.writeShort(user.idWeapon); pkg.writeShort(user.idShield);
    getSocket().send(client);
  }

  navegando(idUser: string, client: any) {
    const user = vars.personajes[idUser] as any;
    pkg.setPackageID(pkg.clientPacketID.navegando);
    pkg.writeByte(user.navegando);
    getSocket().send(client);
  }

  actColorName(idUser: string, color: string, client: any) {
    pkg.setPackageID(pkg.clientPacketID.actColorName);
    pkg.writeDouble(Number(idUser)); pkg.writeString(color);
    getSocket().send(client);
  }

  updateSkill(idUser: string, skill: string, value: number, pendingPoints: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.updateSkill);
    pkg.writeString(skill); pkg.writeShort(value); pkg.writeShort(pendingPoints);
    getSocket().send(client);
  }

  openSkillModal(idUser: string, pendingPoints: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.openSkillModal);
    pkg.writeShort(pendingPoints);
    getSocket().send(client);
  }

  dragItemInv(idUser: string, fromPos: number, toPos: number, client: any) {
    pkg.setPackageID(pkg.clientPacketID.dragItemInv);
    pkg.writeByte(fromPos);
    pkg.writeByte(toPos);
    getSocket().send(client);
  }
}

const handleServer = new HandleServer();
export default handleServer;
module.exports = handleServer;
