/**
 * @ao/protocol — Packet ID definitions
 *
 * Source of truth for ALL packet IDs shared between servidor and cliente.
 * Previously duplicated in:
 *   - servidor/package.js
 *   - cliente/engine/connection/package.js
 */

// ─── Server → Client (servidor envía, cliente recibe) ────────────────────────
export const clientPacketID = {
  getMyCharacter:     1,
  getCharacter:       2,
  changeRopa:         3,
  actPosition:        4,
  changeHeading:      5,
  deleteCharacter:    6,
  dialog:             7,
  console:            8,
  pong:               9,
  animFX:             10,
  inmo:               11,
  updateHP:           12,
  updateMaxHP:        13,
  updateMana:         14,
  telepMe:            15,
  actOnline:          19,
  consoleOnline:      20,
  actPositionServer:  21,
  actExp:             22,
  actMyLevel:         23,
  actGold:            24,
  actColorName:       25,
  changeHelmet:       26,
  changeWeapon:       27,
  error:              28,
  changeName:         29,
  getNpc:             30,
  changeShield:       31,
  putBodyAndHeadDead: 32,
  revivirUsuario:     33,
  quitarUserInvItem:  34,
  renderItem:         35,
  deleteItem:         36,
  agregarUserInvItem: 37,
  changeArrow:        38,
  blockMap:           39,
  changeObjIndex:     40,
  openTrade:          41,
  aprenderSpell:      42,
  closeForce:         43,
  nameMap:            44,
  changeBody:         45,
  navegando:          46,
  updateAgilidad:     47,
  updateFuerza:       48,
  playSound:          49,
  openBoveda:         50,
  invisible:          52,
  aturdido:           51,
  ceguera:            53,
  veneno:             54,
  updateSkill:        55,
  openSkillModal:     56,
  dragItemInv:        57,
} as const;

// ─── Client → Server (cliente envía, servidor recibe) ────────────────────────
export const serverPacketID = {
  changeHeading:    1,
  click:            2,
  useItem:          3,
  equiparItem:      4,
  connectCharacter: 5,
  position:         6,
  dialog:           7,
  ping:             8,
  attackMele:       9,
  attackRange:      10,
  attackSpell:      11,
  tirarItem:        12,
  agarrarItem:      13,
  buyItem:          14,
  sellItem:         15,
  changeSeguro:     17,
  moveSpell:        18,
  depositBoveda:    19,
  retirarBoveda:    20,
  depositBovedaOro: 21,
  retirarBovedaOro: 22,
  assignSkillPoint: 23,
  requestOcultar:   24,
  dragItemEnInventario: 25,
} as const;

// ─── Utility types ────────────────────────────────────────────────────────────
export type ClientPacketID = typeof clientPacketID[keyof typeof clientPacketID];
export type ServerPacketID = typeof serverPacketID[keyof typeof serverPacketID];

export type ClientPacketName = keyof typeof clientPacketID;
export type ServerPacketName = keyof typeof serverPacketID;
