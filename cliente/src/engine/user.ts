import type { EngineItemSlot, EngineSpellSlot } from './types';

// Mutable user object shared by all engine classes.
// The React UI reads from the Zustand store instead of this directly.
export class User {
  moving: boolean = false;

  addtoUserPos: { x: number; y: number } = { x: 0, y: 0 };
  pos: { x: number; y: number } = { x: 0, y: 0 };

  id: number = 0;
  nameCharacter: string = '';
  idClase: number = 0;
  idHead: number = 0;
  idHelmet: number = 0;
  idWeapon: number = 0;
  idShield: number = 0;
  idBody: number = 0;
  clan: string = '';
  color: string = '#3333ff';
  exp: number = 0;
  expNextLevel: number = 0;
  gold: number = 0;
  heading: number = 0;
  hp: number = 0;
  inmovilizado: number = 0;
  level: number = 0;
  mana: number = 0;
  maxHp: number = 0;
  maxMana: number = 0;
  navegando: number = 0;
  privileges: number = 0;
  zonaSegura: number = 0;
  attrFuerza: number = 0;
  attrAgilidad: number = 0;
  buffFuerzaExpiry: number = 0;
  buffAgilidadExpiry: number = 0;
  envenenado: number = 0;
  aturdido: number = 0;
  invisible: number = 0;
  cegado: number = 0;
  dead: number = 0;
  npcTrade: boolean = false;

  items: Record<number, EngineItemSlot> = {};
  spells: Record<number, EngineSpellSlot> = {};
}

export default User;
