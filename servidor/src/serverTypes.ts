/**
 * serverTypes.ts — Tipos para entidades del servidor
 * Utilizados en vars.ts, game.ts, npcs.ts, login.ts, etc.
 */

export interface Pos {
  x: number;
  y: number;
}

export interface ItemSlotServer {
  idItem: number;
  cantidad: number;
  equipped: boolean;
}

export interface SpellSlotServer {
  id: number;
  idSpell?: number;
  name?: string;
}

export interface Personaje {
  id: string;
  idAccount: string;
  name: string;
  nameCharacter: string;
  map: number;
  pos: Pos;
  posX: number;
  posY: number;
  heading: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  gold: number;
  level: number;
  exp: number;
  expNextLevel: number;
  privileges: number;
  banned: Date | null;
  isNpc: false;
  navegando: boolean;
  inmovilizado: boolean;
  paralizado: boolean;
  invisible: boolean;
  ceguera: boolean;
  veneno: boolean;
  aturdido: boolean;
  muerto: boolean;

  // Combat attrs
  attrFuerza: number;
  attrAgilidad: number;
  attrInteligencia: number;
  attrConstitucion: number;
  attrCarisma: number;
  bkAttrFuerza: number;
  bkAttrAgilidad: number;
  minHit: number;
  maxHit: number;
  def: number;

  // Timers
  moveOffsetX: number;
  moveOffsetY: number;
  dialogTimer: number;
  hitTimer: number;
  hitSpell: number;
  hitUseItem: number;
  cooldownFuerza: number;
  cooldownAgilidad: number;
  // Buff expiries (timestamps in ms since epoch) and active timer handles
  buffFuerzaExpiry?: number;
  buffAgilidadExpiry?: number;
  buffFuerzaTimer?: NodeJS.Timeout | number;
  buffAgilidadTimer?: NodeJS.Timeout | number;

  // Inventory
  items: Record<number, ItemSlotServer>;
  spells: Record<number, SpellSlotServer>;
  equip: Record<string, unknown>;

  colorName: number;
  idBody: number;
  idHead: number;
  idHelmet: number;
  idWeapon: number;
  idShield: number;
  idArrow: number;

  // Skills
  skills?: Record<string, number>;
  skillAutoThisLevel?: Record<string, number>;
  pendingSkillPoints?: number;

  [key: string]: unknown;
}

export interface Npc {
  id: string;
  map: number;
  pos: Pos;
  nameCharacter: string;
  color: string;
  isNpc: true;
  idBody: number;
  idHead: number;
  movement: number;
  npcType: number;
  exp: number;
  gold: number;
  hp: number;
  maxHp: number;
  minHit: number;
  maxHit: number;
  def: number;
  poderAtaque: number;
  poderEvasion: number;
  drop?: unknown[];
  objs?: unknown[];
  spells?: unknown[];
  aguaValida: boolean;
  desc?: string;
  heading: number;
  muerto: boolean;
  inmovilizado: boolean;
  paralizado: boolean;

  [key: string]: unknown;
}

export type Entidad = Personaje | Npc;

export interface MapTileBlock {
  id: number | string;
}

export type MapBlockRow = MapTileBlock[];
export type MapBlockData = MapBlockRow[] & {
  name?: string;
  musicNum?: number;
  magiaSinEfecto?: number;
  noEncriptarMp?: number;
  terreno?: string;
  zona?: string;
  noDrop?: number;
  restringir?: number;
  backup?: number;
  pk?: number;
};

export interface MapCell {
  trigger?: number;
  bloqueo?: number;
  objIndex?: number;
  objCant?: number;
  objInfo?: { objIndex: number; amount: number; [key: string]: unknown };
  graphics?: any[];
  tileExit?: { map: number; x: number; y: number };
  blocked?: number | boolean;
  [key: string]: unknown;
}

export type MapRow = MapCell[];
export type GameMap = MapRow[];
