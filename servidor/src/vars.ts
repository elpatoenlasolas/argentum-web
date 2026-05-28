/**
 * vars.ts — Global singleton de estado del servidor
 * Migrado desde vars.js
 */
import type { Personaje, Npc, MapBlockData, GameMap } from './serverTypes';
import type { WebSocket } from 'ws';

export class Vars {
  tokenAuth = 'Bearer token';
  serverReady = false;

  mapData: Record<number, MapBlockData> = {};
  mapa: Record<number, GameMap> = {};
  infoMapData: Record<string, unknown> = {};
  personajes: Record<string, Personaje> = {};
  npcs: Record<string, Npc> = {};
  datNpc: Record<string, unknown> = {};
  datObj: Record<string, unknown> = {};
  datSpell: Record<string, unknown> = {};
  clients: Record<string, WebSocket> = {};

  textMaxLength = 140;
  maxUsersOnline = 0;
  usuariosOnline = 0;

  dobleExp = false;
  dobleGold = false;

  versions = {
    config:     103,
    messages:   108,
    connection: 108,
    console:    103,
    engine:     109,
    package:    102,
  };

  cooldownParalisisNpc = 50000;
  cooldownFA           = 90000;
  fadeFA               = 10000;
  timeInmo             = 8000;

  direcciones = {
    up:    1,
    down:  2,
    right: 3,
    left:  4,
  } as const;

  meditacion = {
    chica:    4,
    mediana:  5,
    grande:   6,
    xgrande:  16,
    xxgrande: 34,
  };

  cooldownAtaqueNpc = 2000;
  cooldownSpellNpc  = 4000;

  areaNpc: Record<string, unknown[]> = {};

  arTasks: { dialogs: unknown[] } & unknown[] = Object.assign([], { dialogs: [] });

  npcType = {
    comun: 0,
    sacerdote: 1,
    guardia: 2,
    entrenador: 3,
    banquero: 4,
    noble: 5,
    dragon: 6,
    timbero: 7,
    guardiaCaos: 8,
    sacerdoteNewbie: 9,
    comerciante: 10,
  } as const;

  typePociones = {
    agilidad: 1,
    fuerza: 2,
    vida: 3,
    mana: 4,
    curaVeneno: 5,
  } as const;

  objType = {
    comida: 1, armas: 2, armaduras: 3, arboles: 4, dinero: 5,
    puerta: 6, objetoContenedor: 7, carteles: 8, llaves: 9,
    foros: 10, pociones: 11, libros: 12, bebidas: 13, lenia: 14,
    fogata: 15, escudos: 16, cascos: 17, anillos: 18, teleport: 19,
    muebles: 20, joyas: 21, yacimientos: 22, metales: 23, pergaminos: 24,
    aura: 25, instrumentosMusicales: 26, yunque: 27, fraguas: 28,
    gemas: 29, flores: 30, barcos: 31, flechas: 32,
    botellasVacias: 33, botellasLlenas: 34, manchas: 35,
  } as const;

  clases = {
    mago: 1,
    clerigo: 2,
    guerrero: 3,
    asesino: 4,
    bardo: 6,
    druida: 7,
    paladin: 9,
    cazador: 10,
  } as const;

  nameClases: string[] = ['', 'Mago', 'Clérigo', 'Guerrero', 'Asesino', '', 'Bardo', 'Druida', '', 'Paladín', 'Cazador'];

  genero = { hombre: 1, mujer: 2 } as const;

  razas = { humano: 1, elfo: 2, elfoDrow: 3, enano: 4, gnomo: 5 } as const;

  partesCuerpo = {
    cabeza: 1, piernaIzquierda: 2, piernaDerecha: 3,
    brazoDerecho: 4, brazoIzquierdo: 5, torso: 6,
  } as const;

  // Multiplicadores de eventos
  multiplicadorExp = 25;
  multiplicadorGold = 3;

  // Timers de logout (/salir)
  salirTimers: Record<string, { interval: ReturnType<typeof setInterval>; timeout: ReturnType<typeof setTimeout> }> = {};

  // Sonidos
  arSounds = {
    SND_SWING: 2,
    SND_TALAR: 13,
    SND_PESCAR: 14,
    SND_MINERO: 15,
    SND_WARP: 3,
    SND_PUERTA: 5,
    SND_NIVEL: 6,
    SND_USERMUERTE: 11,
    SND_IMPACTO: 10,
    SND_IMPACTO2: 12,
    SND_LENADOR: 13,
    SND_FOGATA: 14,
    SND_AVE: 21,
    SND_AVE2: 22,
    SND_AVE3: 34,
    SND_GRILLO: 28,
    SND_GRILLO2: 29,
    SND_SACARARMA: 25,
    SND_ESCUDO: 37,
    SND_BEBER: 46,
  } as const;

  // Modificadores de combate por clase (índice = idClase)
  // clases: mago=1, clerigo=2, guerrero=3, asesino=4, bardo=6, druida=7, paladin=9, cazador=10
  // Slots vacíos: 0, 5, 8
  modEscudo:           number[] = [0, 0.6,  0.85, 1,    0.8,  0,    0.75, 0,    0,    0.8,  0.75];
  modDmgWrestling:     number[] = [0, 0.4,  0.4,  0.4,  0.4,  0,    0.4,  0,    0,    0.4,  0.4 ];
  modDmgProyectiles:   number[] = [0, 0.5,  0.7,  0.9,  0.8,  0,    0.75, 0,    0,    1.1,  1.2 ];
  modDmgArmas:         number[] = [0, 0.5,  0.8,  1.1,  0.9,  0,    0.75, 0,    0,    0.925,0.9 ];
  modAtaqueWrestling:  number[] = [0, 0.3,  0.4,  0.6,  0.4,  0,    0.4,  0,    0,    0.4,  0.5 ];
  modAtaqueProyectiles:number[] = [0, 0.5,  0.7,  0.8,  0.75, 0,    0.75, 0,    0,    0.75, 1.0 ];
  modAtaqueArmas:      number[] = [0, 0.5,  0.85, 1,    0.9,  0,    0.65, 0,    0,    0.95, 0.8 ];
  modEvasion:          number[] = [0, 0.4,  0.8,  1,    1.1,  0,    1.075,0,    0,    0.9,  1.0 ];

  // Modificador de HP al subir nivel, indexado por [constitucion][idClase]
  // Constitucion puede ir de 15 a 25
  modVida: Record<number, number[]> = (() => {
    const c = this.clases;
    const mv: Record<number, number[]> = {};
    const set = (con: number[], vals: Partial<Record<keyof typeof c, number>>) => {
      con.forEach(n => {
        mv[n] = mv[n] || [];
        (Object.keys(vals) as Array<keyof typeof c>).forEach(k => { mv[n][c[k]] = vals[k]!; });
      });
    };
    set([15,16], { guerrero:4,paladin:4,cazador:4,asesino:3,clerigo:3,bardo:3,mago:2 });
    set([17],    { guerrero:4,paladin:4,cazador:4,asesino:4,clerigo:4,bardo:4,mago:3 });
    set([18,19], { guerrero:5,paladin:5,cazador:5,asesino:4,clerigo:4,bardo:4,mago:3 });
    set([20,21], { guerrero:6,paladin:6,cazador:6,asesino:5,clerigo:5,bardo:5,mago:4 });
    set([22,23], { guerrero:7,paladin:7,cazador:7,asesino:6,clerigo:6,bardo:6,mago:5 });
    set([24,25], { guerrero:8,paladin:8,cazador:8,asesino:7,clerigo:7,bardo:7,mago:6 });
    return mv;
  })();
}

export const vars = new Vars();

// ── Skill system ─────────────────────────────────────────────────────────────

/** Nombres de skills */
export type SkillKey =
  | 'tacticas' | 'armas' | 'aDistancia' | 'punyaladas'
  | 'defensa'  | 'magia' | 'ocultar'
  | 'talar'    | 'mineria' | 'pesca';

export const SKILL_KEYS: SkillKey[] = [
  'tacticas', 'armas', 'aDistancia', 'punyaladas',
  'defensa', 'magia', 'ocultar',
  'talar', 'mineria', 'pesca',
];

/** Cap de auto-puntos por nivel según período */
export const SKILL_NEWBIE_CAP = 4; // nivel < 13
export const SKILL_NORMAL_CAP = 2; // nivel >= 13

/** Cap máximo de cada skill por clase (0 = no puede usar) */
export const SKILL_CLASS_CAPS: Record<number, Record<SkillKey, number>> = {
  1:  { tacticas:60,  armas:30,  aDistancia:0,  punyaladas:0,   defensa:20,  magia:100, ocultar:100,  talar:50, mineria:50, pesca:50 }, // mago
  2:  { tacticas:80,  armas:60,  aDistancia:0,  punyaladas:40,  defensa:70,  magia:90,  ocultar:100,  talar:50, mineria:50, pesca:50 }, // clerigo
  3:  { tacticas:100, armas:100, aDistancia:80, punyaladas:60,  defensa:100, magia:0,   ocultar:100,  talar:50, mineria:50, pesca:50 }, // guerrero
  4:  { tacticas:90,  armas:90,  aDistancia:75, punyaladas:100, defensa:50,  magia:60,  ocultar:100, talar:50, mineria:50, pesca:50 }, // asesino
  6:  { tacticas:80,  armas:60,  aDistancia:0,  punyaladas:40,  defensa:70,  magia:80,  ocultar:100,  talar:50, mineria:50, pesca:50 }, // bardo
  7:  { tacticas:80,  armas:60,  aDistancia:0,  punyaladas:40,  defensa:70,  magia:90,  ocultar:100,  talar:50, mineria:50, pesca:50 }, // druida
  9:  { tacticas:90,  armas:90,  aDistancia:75, punyaladas:60,  defensa:100, magia:60,  ocultar:100,  talar:50, mineria:50, pesca:50 }, // paladin
  10: { tacticas:90,  armas:80,  aDistancia:100,punyaladas:80,  defensa:60,  magia:0,   ocultar:100,talar:50, mineria:50, pesca:50 }, // cazador
};

/** IDs de items de herramientas de trabajo */
export const ITEMS_HACHA   = [127, 128, 129];  // hachas de leñador
export const ITEMS_PIQUETE = [562, 563, 564];  // piquetes de minero
export const ITEMS_CANYA   = [138, 139];       // cañas de pescar

// --- Ocultarse (hiding) defaults -------------------------------------------------
export const BASE_HIDE_ATTEMPT_MS = 3000;   // tiempo base para completar intento (ms)
export const BASE_HIDE_DURATION_MS = 10000; // duración base si tiene éxito (ms) — valor por defecto para la mayoría de clases
export const SPECIAL_HIDE_DURATION_MS = 20000; // duración para Asesino y Cazador
export const BASE_HIDE_COOLDOWN_MS = 10000; // cooldown base después de intentar (ms)
export const MIN_HIDE_DURATION_MS  = 3000;  // mínimo de duración de oculto (ms)

// Multiplicadores por clase (indexado por idClase). Valores sugeridos por diseñador:
// index: 0 unused, 1=Mago,2=Clerigo,3=Guerrero,4=Asesino,5=?,6=Bardo,7=Druida,8=?,9=Paladin,10=Cazador
export const HIDE_CLASS_MULTIPLIER: number[] = [
  1,    // 0 unused
  1.0,  // 1 Mago
  0.95, // 2 Clerigo (menos orientado a ocultarse)
  0.9,  // 3 Guerrero (pesado)
  1.6,  // 4 Asesino (mejor ocultamiento)
  1.0,  // 5 unused
  1.0,  // 6 Bardo
  1.15, // 7 Druida
  1.0,  // 8 unused
  0.9,  // 9 Paladin (menos oculto por armadura/rol)
  1.4,  //10 Cazador (buena capacidad para ocultarse)
];
