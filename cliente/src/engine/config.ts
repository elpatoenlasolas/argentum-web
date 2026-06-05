// Engine Config singleton — mirrors cliente/engine/config.js
// All mutable fields are runtime state updated by engine classes.

export interface ObjTypeMap {
  comida: 1; armas: 2; armaduras: 3; arboles: 4; dinero: 5;
  puerta: 6; objetoContenedor: 7; carteles: 8; llaves: 9; foros: 10;
  pociones: 11; libros: 12; bebidas: 13; lenia: 14; fogata: 15;
  escudos: 16; cascos: 17; anillos: 18; teleport: 19; muebles: 20;
  joyas: 21; yacimientos: 22; metales: 23; pergaminos: 24; aura: 25;
  instrumentosMusicales: 26; yunque: 27; fraguas: 28; gemas: 29;
  flores: 30; barcos: 31; flechas: 32; botellasVacias: 33;
  botellasLlenas: 34; manchas: 35;
}

export interface EngineConfig {
  // WebSocket
  ws: WebSocket | null;
  debug: boolean;
  PROD_SERVER_ENDPOINT: string;
  LOCAL_SERVER_ENDPOINT: string;

  // Canvas size
  canvasSize: { width: number; height: number };

  // Map limits
  TileBufferSize: number;
  XMinMapSize: number;
  XMaxMapSize: number;
  YMinMapSize: number;
  YMaxMapSize: number;

  // Directions enum
  direcciones: { up: 1; down: 2; right: 3; left: 4 };

  // Game state
  mapNumber: number;
  seguroActivado: boolean;
  engineStart: boolean;
  moving: boolean;
  varCloseForce: boolean;
  actTechos: boolean;

  // Timers / intervals
  timeWalkMS: number;
  ANIMATION_SPEED_FACTOR: number;
  MAX_FPS?: number;
  intervalSpell: number;
  rangeInterval: number;
  intervalHit: number;
  intervalItem: number;
  timeItemStart: number;
  timeSpellStart: number;
  timeHitStart: number;
  timeRangeStart: number;
  pingStart: number;

  // UI sizes
  textMaxLength: number;
  manaLength: number;
  hpLength: number;
  xpLength: number;

  // Online
  usersOnline: number;

  // Current selections
  hechizoSelected: number;
  itemSelected: number;
  lastClickIdItem: number;
  clickUse: number;

  // Head offset
  OffsetXHead: number;

  // Runtime data
  dialogs: Record<number | string, { msg: string; color: string; life: number; y: number; noBackground?: boolean }>;
  spells: Record<number, unknown>;
  items: Record<number, unknown>;
  descClient: string[];

  // Volume / UI
  volume: number;

  // Key bindings
  nameKeyCode: {
    flechaArriba: 0; flechaAbajo: 1; flechaIzquierda: 2; flechaDerecha: 3;
    usar: 4; atacar: 5; agarrar: 6; tirar: 7; equipar: 8; seguro: 11;
  };
  keyCodeMap: Record<number, string>;

  // Object types enum
  objType: ObjTypeMap;
}

const config: EngineConfig = {
  ws: null,
  debug: import.meta.env.MODE !== 'production',
  PROD_SERVER_ENDPOINT: 'wss://argentum-web-production.up.railway.app',
  LOCAL_SERVER_ENDPOINT: 'ws://127.0.0.1:8080',

  canvasSize: { width: 800, height: 544 },

  TileBufferSize: 9,
  XMinMapSize: 1,
  XMaxMapSize: 100,
  YMinMapSize: 1,
  YMaxMapSize: 100,

  direcciones: { up: 1, down: 2, right: 3, left: 4 },

  mapNumber: 1,
  seguroActivado: true,
  engineStart: false,
  moving: false,
  varCloseForce: false,
  actTechos: true,

  timeWalkMS: 150,
  ANIMATION_SPEED_FACTOR: 0.88,
  MAX_FPS: 100, // 0 = uncapped, set to 60 to cap
  intervalSpell: 1111,
  rangeInterval: 1111,
  intervalHit: 1111,
  intervalItem: 200,
  timeItemStart: 0,
  timeSpellStart: 0,
  timeHitStart: 0,
  timeRangeStart: 0,
  pingStart: 0,

  textMaxLength: 140,
  manaLength: 124,
  hpLength: 124,
  xpLength: 223,

  usersOnline: 0,

  hechizoSelected: 0,
  itemSelected: 0,
  lastClickIdItem: 0,
  clickUse: 0,

  OffsetXHead: 8,

  dialogs: {},
  spells: {},
  items: {},
  descClient: [],

  volume: 0.5,

  nameKeyCode: {
    flechaArriba: 0, flechaAbajo: 1, flechaIzquierda: 2, flechaDerecha: 3,
    usar: 4, atacar: 5, agarrar: 6, tirar: 7, equipar: 8, seguro: 11,
  },

  keyCodeMap: {
    8: 'Volver', 9: 'Tab', 13: 'Enter', 16: 'Shift', 17: 'Ctrl', 18: 'Alt',
    19: 'PauseBreak', 20: 'Mayus', 27: 'Esc', 32: 'Barra', 33: 'Re Page',
    34: 'Av Page', 35: 'End', 36: 'Home', 37: 'Flecha Izquierda',
    38: 'Flecha Arriba', 39: 'Flecha Derecha', 40: 'Flecha Abajo',
    43: '+', 44: 'PrintScreen', 45: 'Insert', 46: 'Supr',
    112: 'F1', 113: 'F2', 114: 'F3', 115: 'F4', 116: 'F5', 117: 'F6',
    118: 'F7', 119: 'F8', 120: 'F9', 121: 'F10', 122: 'F11', 123: 'F12',
    144: 'NumLock', 145: 'ScrollLock',
  },

  objType: {
    comida: 1, armas: 2, armaduras: 3, arboles: 4, dinero: 5,
    puerta: 6, objetoContenedor: 7, carteles: 8, llaves: 9, foros: 10,
    pociones: 11, libros: 12, bebidas: 13, lenia: 14, fogata: 15,
    escudos: 16, cascos: 17, anillos: 18, teleport: 19, muebles: 20,
    joyas: 21, yacimientos: 22, metales: 23, pergaminos: 24, aura: 25,
    instrumentosMusicales: 26, yunque: 27, fraguas: 28, gemas: 29,
    flores: 30, barcos: 31, flechas: 32, botellasVacias: 33,
    botellasLlenas: 34, manchas: 35,
  },
};

export default config;
