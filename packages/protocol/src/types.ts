// Directions
export const DIRECTIONS = {
  up:    1,
  down:  2,
  right: 3,
  left:  4,
} as const;

export type Direction = typeof DIRECTIONS[keyof typeof DIRECTIONS];

// ─── Shared data shapes ───────────────────────────────────────────────────────

export interface ItemSlot {
  idItem: number;
  cantidad: number;
  equipped: boolean;
}

export interface SpellSlot {
  id: number;
  name: string;
}

export interface UserPos {
  x: number;
  y: number;
  mapa: number;
  heading: number;
}

export interface TradeState {
  idPosTrade: number | null;
  idPosInv: number | null;
  titleItem: string;
  infoItem: string;
  imgItem: string;
  goldItem: number;
  itemsTrade: Record<number, ItemSlot & { title?: string; img?: string; gold?: number; info?: string }>;
  itemsUser: Record<number, ItemSlot & { title?: string; img?: string; gold?: number; info?: string }>;
}

export interface BovedaState {
  idPosBoveda: number | null;
  idPosInv: number | null;
  oroUser: number;
  oroBoveda: number;
  oroAmount: number;
  depositAmount: number;
  retirarAmount: number;
  titleItem: string;
  infoItem: string;
  imgItem: string;
  itemsBoveda: Record<number, ItemSlot & { title?: string; img?: string }>;
  itemsUser: Record<number, ItemSlot & { title?: string; img?: string }>;
}
