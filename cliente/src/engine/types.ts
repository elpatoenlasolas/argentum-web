// Engine-internal type definitions
// These match the actual runtime shapes used by the engine classes.

export interface EngineItemSlot {
  idItem: number;
  nameItem: string;
  equipped: number | boolean;
  grhIndex: number;
  cant: number;
  gold: number;
  objType: number;
  validUser: number;
  info: string;
}

export interface EngineSpellSlot {
  idSpell: number;
  name: string;
  manaRequired: number;
  minSkill: number;
  desc: string;
}

export interface Personaje {
  id: number | string;
  nameCharacter: string;
  idClase: number;
  pos: { x: number; y: number };
  map: number;
  idHead: number;
  idHelmet: number;
  idWeapon: number;
  idShield: number;
  idBody: number;
  isNpc: boolean;
  privileges?: number;
  heading: number;
  color: string;
  clan: string;
  moveOffsetX: number;
  moveOffsetY: number;
  fxId: number;
  frameFxCounter: number;
  scrollDirectionX: number;
  scrollDirectionY: number;
  moving: boolean | number;
  frameCounter: number;
  frameCounterWeapon: number;
  frameCounterShield?: number;
  muerto?: boolean;
  dead?: number;
  invisible?: number;
  ghost?: boolean;
  // Ghost animation helpers: timestamp when a brief ghost flash started, and its duration in ms
  ghostStart?: number;
  ghostDuration?: number;
  spawnTime?: number;
  [key: string]: unknown;
}

export interface GrhFrame {
  numFile: number;
  sX: number;
  sY: number;
  width: number;
  height: number;
  grhIndex?: number;
  numFrames?: number;
  speed?: number;
  frames?: Record<number, number>;
}

export interface MapTile {
  g: { 1?: number; 2?: number; 3?: number; 4?: number; [k: number]: number | undefined };
  o?: { oi: number };
  b?: number | boolean;
  tileExit?: { map: number; x: number; y: number };
}

export interface MapDataCell {
  id: number | string;
}

export interface BodyData {
  headOffsetY: number;
  [heading: number]: number;
}

export interface CascoData {
  offsetX: number;
  offsetY: number;
  [heading: number]: number;
}

export interface ObjData {
  grhIndex: number;
  proyectil?: number;
  [key: string]: unknown;
}

export interface FxData {
  grh: number;
  offsetX: number;
  offsetY: number;
}
