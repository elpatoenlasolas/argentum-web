/**
 * aoClassicMap.ts — Lógica de zonas seguras, triggers y colisiones (AO 0.12/0.13)
 *
 * Defensivo: usa flags del tile si existen, cae a heurísticas si no.
 */
import { vars } from './vars';

// ---------------------------------------------------------------------------
// Mapas seguros globales (AO 0.12/0.13 — validar contra MapInfo.dat)
// ---------------------------------------------------------------------------
export const MAPAS_SEGUROS = new Set([
  1, 34, 256, 151, 150, 62, 64, 63, 60, 59, 61, 58, 66,
  195, 196, 197, 156, 111, 112, 37, 167, 168, 264
]);

// ---------------------------------------------------------------------------
// Triggers relevantes del AO clásico
// ---------------------------------------------------------------------------
const TRIGGER_ZONA_SEGURA    = 6;
const TRIGGER_ZONA_ENTRENA   = 3; // también segura (no se puede atacar)

// ---------------------------------------------------------------------------
// Tipos de NPC que NO bloquean el paso (mercaderes, sacerdotes, entrenadores, etc.)
// Usamos los códigos numéricos definidos en `vars.npcType`.
// ---------------------------------------------------------------------------
const v = vars as any;
const TIPOS_NPC_PASIVOS = new Set<number>([
  v.npcType.sacerdote, v.npcType.banquero, v.npcType.noble,
  v.npcType.comerciante, v.npcType.entrenador, v.npcType.timbero
]);

// ---------------------------------------------------------------------------
// Helper interno: obtener tile con seguridad
// ---------------------------------------------------------------------------
function getTile(map: number, x: number, y: number) {
  return vars.mapa[map]?.[y]?.[x] ?? null;
}

// ---------------------------------------------------------------------------
// Zona segura
// Clásico: mapa global seguro OR tile con trigger 6 OR trigger 3
// ---------------------------------------------------------------------------
export function esZonaSegura(map: number, x: number, y: number): boolean {
  if (MAPAS_SEGUROS.has(map)) return true;
  const tile = getTile(map, x, y);
  if (!tile) return false;
  return tile.trigger === TRIGGER_ZONA_SEGURA
      || tile.trigger === TRIGGER_ZONA_ENTRENA;
}

export function esZonaInsegura(map: number, x: number, y: number): boolean {
  return !esZonaSegura(map, x, y);
}

// ---------------------------------------------------------------------------
// Tile bloqueado
// Clásico: el flag `blocked` del .map es la fuente de verdad.
// g2 se usa SOLO como fallback si el parser no extrajo el flag.
// ---------------------------------------------------------------------------
export function esTileBloqueado(map: number, x: number, y: number): boolean {
  const tile = getTile(map, x, y);
  if (!tile) return true; // fuera de límites = bloqueado

  // Flag directo del parser (fuente de verdad)
  if (typeof tile.blocked === 'boolean') return tile.blocked;
  if (typeof tile.blocked === 'number')  return tile.blocked !== 0;

  // Fallback heurístico: si el parser no extrajo `blocked`,
  // g2 puede indicar objeto físico — pero NO es confiable al 100%.
  // TODO: corregir el parser para extraer el flag correctamente.
  // console.warn(`[aoClassicMap] tile (${map},${x},${y}) sin flag blocked — usando heurística g2`);
  const g2 = tile.graphics?.[2];
  return !!g2;
}

// ---------------------------------------------------------------------------
// Tile caminable
// Clásico: no bloqueado + no ocupado por personaje/NPC agresivo
// ---------------------------------------------------------------------------
export function esTileCaminable(map: number, x: number, y: number): boolean {
  if (esTileBloqueado(map, x, y)) return false;

  const ocupante = vars.mapData[map]?.[y]?.[x];
  if (!ocupante?.id) return true;

  const ocupanteId = String(ocupante.id);
  // Si es un NPC, consultar su tipo real en vars.npcs
  const npc = vars.npcs?.[ocupanteId] as any;
  if (npc) {
    if (TIPOS_NPC_PASIVOS.has(npc.npcType)) return true;
    return false;
  }

  // Si tiene id pero no es NPC (probablemente un jugador), bloquea.
  return false;
}

// ---------------------------------------------------------------------------
// Tile de salida (porta a otro mapa)
// ---------------------------------------------------------------------------
export function esTileSalida(map: number, x: number, y: number): boolean {
  return !!getTile(map, x, y)?.tileExit;
}

// ---------------------------------------------------------------------------
// Tile de agua
// Clásico: flag `water` del .map es la fuente de verdad.
// Si no existe, cae a rangos de grh conocidos para 0.12/0.13.
// ---------------------------------------------------------------------------
const RANGOS_GRH_AGUA: [number, number][] = [
  [1505, 1520],   // agua estándar
  [5665, 5680],   // agua oscura/mazmorra
  [13547, 13562], // agua de nieve/pantano
];

function esPosibleAgua(g1: number): boolean {
  return RANGOS_GRH_AGUA.some(([min, max]) => g1 >= min && g1 <= max);
}

export function esTileAgua(map: number, x: number, y: number): boolean {
  const tile = getTile(map, x, y);
  if (!tile) return false;

  // Flag directo del parser (fuente de verdad)
  if (typeof tile.water === 'boolean') return tile.water;
  if (typeof tile.water === 'number')  return tile.water !== 0;

  // Fallback heurístico por rango de grh
  // TODO: corregir el parser para extraer el flag correctamente.
  // console.warn(`[aoClassicMap] tile (${map},${x},${y}) sin flag water — usando heurística grh`);
  const g1 = tile.graphics?.[1] ?? 0;
  return esPosibleAgua(g1);
}