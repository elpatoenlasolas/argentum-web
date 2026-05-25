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
  cooldownFA           = 45000;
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
    ladron: 5,
    bardo: 6,
    druida: 7,
    paladin: 8,
    cazador: 9,
    trabajador: 10,
    pirata: 11,
    arquero: 12,
  } as const;

  nameClases: string[] = ['', 'Mago', 'Clérigo', 'Guerrero', 'Asesino', 'Ladrón', 'Bardo', 'Druida', 'Paladín', 'Cazador', 'Trabajador', 'Pirata', 'Arquero'];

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
  // clases: mago=1, clerigo=2, guerrero=3, asesino=4, ladron=5, bardo=6, druida=7, paladin=8, cazador=9, trabajador=10, pirata=11
  modEscudo:      number[] = [0, 0.6,  0.85, 1,    0.8,  0.7,  0.8,   0.75, 1,    0.8,  0.7,       0.6];
  modDmgWrestling:number[] = [0, 0.4,  0.4,  0.4,  0.4,  1.05, 0.4,   0.4,  0.4,  0.4,  0.4,       0.4];
  modDmgProyectiles:number[]=[0, 0.5,  0.7,  0.9,  0.8,  0.85, 0.7,   0.75, 0.8,  1.1,  0.7,       0.8];
  modDmgArmas:    number[] = [0, 0.5,  0.8,  1.1,  0.9,  0.75, 0.75,  0.7,  0.925,0.9,  0.8,       0.95];
  modAtaqueWrestling:number[]=[0,0.3,  0.4,  0.6,  0.4,  0.8,  0.4,   0.4,  0.4,  0.5,  0.5,       0.5];
  modAtaqueProyectiles:number[]=[0,0.5,0.7,  0.8,  0.75, 0.85, 0.7,   0.75, 0.75, 1,    0.7,       0.9];
  modAtaqueArmas: number[] = [0, 0.5,  0.85, 1,    0.9,  0.8,  0.7,   0.65, 0.95, 0.8,  0.8,       0.9];
  modEvasion:     number[] = [0, 0.4,  0.8,  1,    1.1,  1.1,  1.075, 0.75, 0.9,  0.9,  0.8,       1.25];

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
    set([15,16], { guerrero:4,paladin:4,cazador:4,pirata:4,asesino:3,clerigo:3,bardo:3,druida:3,ladron:3,trabajador:3,mago:2 });
    set([17],    { guerrero:4,paladin:4,cazador:4,pirata:4,asesino:4,clerigo:4,bardo:4,druida:4,ladron:4,trabajador:4,mago:3 });
    set([18,19], { guerrero:5,paladin:5,cazador:5,pirata:5,asesino:4,clerigo:4,bardo:4,druida:4,ladron:4,trabajador:4,mago:3 });
    set([20,21], { guerrero:6,paladin:6,cazador:6,pirata:6,asesino:5,clerigo:5,bardo:5,druida:5,ladron:5,trabajador:5,mago:4 });
    set([22,23], { guerrero:7,paladin:7,cazador:7,pirata:7,asesino:6,clerigo:6,bardo:6,druida:6,ladron:6,trabajador:6,mago:5 });
    set([24,25], { guerrero:8,paladin:8,cazador:8,pirata:8,asesino:7,clerigo:7,bardo:7,druida:7,ladron:7,trabajador:7,mago:6 });
    return mv;
  })();
}

export const vars = new Vars();
