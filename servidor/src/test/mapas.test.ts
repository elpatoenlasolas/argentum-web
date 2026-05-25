/**
 * mapas.test.ts
 *
 * Evalúa la consistencia de los datos del mapa 1 (y opcionalmente todos los mapas)
 * partiendo desde 0, usando únicamente las capas gráficas como fuente de verdad:
 *
 *  Regla A — g2 presente → DEBE ser blocked=1
 *    En AO, g2 es la capa de objetos físicos (paredes, árboles, edificios).
 *    Si hay g2, el tile es siempre infranqueable.
 *
 *  Regla B — g3 o g4 presente, sin g2 → PUEDE ser caminable
 *    g3/g4 son techos o decoraciones aéreas. El personaje camina BAJO ellos.
 *    No implican bloqueo físico por sí solos.
 *
 *  Regla C — sin g2/g3/g4 (solo g1 o vacío) y bloqueado SIN tileExit → zona ambigua
 *    Muchos tiles de mapa son paredes cuyo aspecto está en g1 (piedra, agua, etc.).
 *    Estos NO se pueden derivar sólo de los gráficos; se reportan pero no fallan.
 *
 *  Regla D — tile con tileExit → DEBE ser accessible al servidor
 *    Los tiles de salida pueden tener blocked=1 (el servidor los intercepta antes
 *    de evaluar legalPos), pero deben tener destino de mapa válido (1..290).
 */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const MAPAS_DIR = path.join(__dirname, '../../mapas');

function loadMap(n: number) {
  const filePath = path.join(MAPAS_DIR, `mapa_${n}.json`);
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  return raw[n] as Record<number, Record<number, any>>;
}

type TileReport = { x: number; y: number; g1?: number; g2?: number; g3?: number; g4?: number; blocked: number };

function analyzeMap(mapNum: number) {
  const tiles = loadMap(mapNum);

  const violatesRuleA: TileReport[] = [];  // g2 pero caminable
  const violatesRuleD: TileReport[] = [];  // tileExit con destino inválido
  const ambiguousBlocked: TileReport[] = []; // solo g1 bloqueado (no borde, no tileExit)

  for (let y = 1; y <= 100; y++) {
    for (let x = 1; x <= 100; x++) {
      const t = tiles[y]?.[x];
      if (!t) continue;

      const g = t.graphics ?? {};
      const g1: number = g[1] ?? 0;
      const g2: number = g[2] ?? 0;
      const g3: number = g[3] ?? 0;
      const g4: number = g[4] ?? 0;
      const blocked: number = t.blocked ? 1 : 0;
      const tileExit = t.tileExit;
      const isBorder = x === 1 || x === 100 || y === 1 || y === 100;

      // Regla A: g2 implica bloqueado
      if (g2 && !blocked) {
        violatesRuleA.push({ x, y, g1, g2, g3, g4, blocked });
      }

      // Regla D: tileExit con mapa destino fuera de rango
      if (tileExit) {
        const destMap: number = tileExit.map;
        const destX: number = tileExit.x;
        const destY: number = tileExit.y;
        if (destMap < 1 || destMap > 290 || destX < 1 || destX > 100 || destY < 1 || destY > 100) {
          violatesRuleD.push({ x, y, g1, blocked });
        }
      }

      // Tiles ambiguos: solo g1, bloqueados, sin tileExit, no borde
      // (se reportan para información, no rompen el test)
      if (!g2 && !g3 && !g4 && g1 && blocked && !tileExit && !isBorder) {
        ambiguousBlocked.push({ x, y, g1, blocked });
      }
    }
  }

  return { violatesRuleA, violatesRuleD, ambiguousBlocked };
}

// ─── Tests para Mapa 1 ────────────────────────────────────────────────────────

describe('Mapa 1 — estructura y consistencia gráfica/bloqueo', () => {

  it('todos los tiles tienen al menos g1 (capa de piso)', () => {
    const tiles = loadMap(1);
    const sinG1: Array<{x: number; y: number}> = [];
    for (let y = 1; y <= 100; y++) {
      for (let x = 1; x <= 100; x++) {
        const t = tiles[y]?.[x];
        if (!t || !(t.graphics?.[1])) sinG1.push({ x, y });
      }
    }
    expect(sinG1, `Tiles sin g1: ${JSON.stringify(sinG1.slice(0, 5))}`).toHaveLength(0);
  });

  it('todos los tiles con g2 son bloqueados (Regla A)', () => {
    const { violatesRuleA } = analyzeMap(1);
    expect(
      violatesRuleA,
      `${violatesRuleA.length} tiles con g2 pero caminables:\n${JSON.stringify(violatesRuleA.slice(0, 10), null, 2)}`
    ).toHaveLength(0);
  });

  it('todos los tileExit apuntan a destinos válidos (Regla D)', () => {
    const { violatesRuleD } = analyzeMap(1);
    expect(
      violatesRuleD,
      `${violatesRuleD.length} tileExits con destino inválido:\n${JSON.stringify(violatesRuleD, null, 2)}`
    ).toHaveLength(0);
  });

  it('los tiles de borde (x/y=1 o 100) son bloqueados', () => {
    const tiles = loadMap(1);
    const bordesCaminables: Array<{x: number; y: number; g1?: number}> = [];
    for (let y = 1; y <= 100; y++) {
      for (let x = 1; x <= 100; x++) {
        if (x !== 1 && x !== 100 && y !== 1 && y !== 100) continue;
        const t = tiles[y]?.[x];
        if (!t) continue;
        // Borde caminable sin tileExit es sospechoso
        if (!t.blocked && !t.tileExit) {
          bordesCaminables.push({ x, y, g1: t.graphics?.[1] });
        }
      }
    }
    expect(
      bordesCaminables,
      `${bordesCaminables.length} tiles de borde caminables sin tileExit:\n${JSON.stringify(bordesCaminables.slice(0, 10), null, 2)}`
    ).toHaveLength(0);
  });

  it('los tileExit de borde no apuntan al mismo mapa (serían loops)', () => {
    const tiles = loadMap(1);
    const selfExits: Array<{x: number; y: number; dest: any}> = [];
    for (let y = 1; y <= 100; y++) {
      for (let x = 1; x <= 100; x++) {
        const t = tiles[y]?.[x];
        if (t?.tileExit?.map === 1) {
          selfExits.push({ x, y, dest: t.tileExit });
        }
      }
    }
    expect(
      selfExits,
      `${selfExits.length} tileExits que apuntan al mismo mapa 1 (posible loop):\n${JSON.stringify(selfExits.slice(0, 5), null, 2)}`
    ).toHaveLength(0);
  });

  it('informa tiles ambiguos (solo g1 bloqueado, sin g2 ni tileExit)', () => {
    // Este test no falla — solo reporta cuántos tiles son "pared de textura plana"
    // (su bloqueo no se puede derivar sólo de los gráficos y viene del binario original)
    const { ambiguousBlocked } = analyzeMap(1);
    console.log(
      `[INFO] Mapa 1: ${ambiguousBlocked.length} tiles con solo g1 bloqueados ` +
      `(paredes de textura plana; no son errores, se derivan del binario AO).`
    );
    // Sin expectativa de fallo — solo informativo
    expect(ambiguousBlocked.length).toBeGreaterThanOrEqual(0);
  });

  it('ningún tile con g1 conocido-walkable tiene blocked=1 sin objeto (Regla B — no false blocks)', () => {
    // Construir stats cross-map: g1 IDs que aparecen como walkable en >= 3 mapas distintos
    const walkableMaps: Record<number, Set<number>> = {};
    const WATER = [[1505,1520],[5665,5680],[13547,13562]] as [number,number][];
    const isWater = (g1: number) => g1 && WATER.some(([lo,hi]) => g1>=lo && g1<=hi);

    for (let n = 1; n <= 290; n++) {
      const p = path.join(MAPAS_DIR, `mapa_${n}.json`);
      if (!fs.existsSync(p)) continue;
      const tiles = JSON.parse(fs.readFileSync(p, 'utf8'))[n] as Record<number, Record<number, any>>;
      const seenW = new Set<number>();
      for (let y = 1; y <= 100; y++) for (let x = 1; x <= 100; x++) {
        const t = tiles[y]?.[x];
        if (!t?.graphics?.[1]) continue;
        const g1: number = t.graphics[1];
        if (!t.blocked && x !== 1 && x !== 100 && y !== 1 && y !== 100 && !isWater(g1)) seenW.add(g1);
      }
      seenW.forEach(g => { if (!walkableMaps[g]) walkableMaps[g] = new Set(); walkableMaps[g].add(n); });
    }
    const knownWalkable = new Set<number>();
    for (const [gId, maps] of Object.entries(walkableMaps)) {
      if (maps.size >= 3) knownWalkable.add(Number(gId));
    }

    // Now check map 1 for false blocks
    const tiles = loadMap(1);
    const falseBlocks: Array<{x: number; y: number; g1: number}> = [];
    for (let y = 1; y <= 100; y++) {
      for (let x = 1; x <= 100; x++) {
        if (x === 1 || x === 100 || y === 1 || y === 100) continue;
        const t = tiles[y]?.[x];
        if (!t?.blocked || t.tileExit) continue;
        const g = t.graphics ?? {};
        if (g[2] || g[3] || g[4]) continue;
        if (g[1] && knownWalkable.has(g[1])) falseBlocks.push({ x, y, g1: g[1] });
      }
    }
    expect(
      falseBlocks,
      `${falseBlocks.length} false blocks detectados (g1 conocido-walkable + blocked=1, sin g2/g3/g4):\n` +
      `${JSON.stringify(falseBlocks.slice(0, 10), null, 2)}\nEjecutar: node test-walkability.js 1 --fix-b`
    ).toHaveLength(0);
  });

});

// ─── Tests cross-map sobre todos los 290 mapas ───────────────────────────────

describe('Todos los mapas — consistencia de datos', () => {

  it('todos los mapas cargan como JSON válido y tienen la clave raíz correcta', () => {
    const loadErrors: Array<{ map: number; error: string }> = [];
    for (let n = 1; n <= 290; n++) {
      const filePath = path.join(MAPAS_DIR, `mapa_${n}.json`);
      if (!fs.existsSync(filePath)) { loadErrors.push({ map: n, error: 'archivo no encontrado' }); continue; }
      try {
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (!raw[n]) loadErrors.push({ map: n, error: `clave raíz "${n}" ausente` });
      } catch (e: any) {
        loadErrors.push({ map: n, error: e.message });
      }
    }
    expect(loadErrors, `${loadErrors.length} mapas con error:\n${JSON.stringify(loadErrors.slice(0, 10), null, 2)}`).toHaveLength(0);
  });

  it('ningún mapa tiene tileExit con destino fuera de rango', () => {
    const violations: Array<{ map: number; x: number; y: number; dest: any }> = [];
    for (let n = 1; n <= 290; n++) {
      const filePath = path.join(MAPAS_DIR, `mapa_${n}.json`);
      if (!fs.existsSync(filePath)) continue;
      const tiles = JSON.parse(fs.readFileSync(filePath, 'utf8'))[n];
      for (let y = 1; y <= 100; y++) {
        for (let x = 1; x <= 100; x++) {
          const t = tiles[y]?.[x];
          const te = t?.tileExit;
          if (!te) continue;
          if (te.map < 1 || te.map > 290 || te.x < 1 || te.x > 100 || te.y < 1 || te.y > 100) {
            violations.push({ map: n, x, y, dest: te });
          }
        }
      }
    }
    expect(violations, `${violations.length} tileExits inválidos:\n${JSON.stringify(violations.slice(0, 10), null, 2)}`).toHaveLength(0);
  });

  it('informa tiles g2 caminables (decorativos vs estructurales)', () => {
    // En AO, g2 puede ser decorativo (flores, alfombras) o estructural (paredes).
    // Solo los estructurales deben tener blocked=1. Este test los cuenta por mapa.
    type G2Stats = { map: number; g2Walk: number; g2Block: number };
    const perMap: G2Stats[] = [];
    for (let n = 1; n <= 290; n++) {
      const filePath = path.join(MAPAS_DIR, `mapa_${n}.json`);
      if (!fs.existsSync(filePath)) continue;
      const tiles = JSON.parse(fs.readFileSync(filePath, 'utf8'))[n];
      let g2Walk = 0, g2Block = 0;
      for (let y = 1; y <= 100; y++) {
        for (let x = 1; x <= 100; x++) {
          const t = tiles[y]?.[x];
          if (!t?.graphics?.[2]) continue;
          if (t.blocked) g2Block++; else g2Walk++;
        }
      }
      if (g2Walk > 0 || g2Block > 0) perMap.push({ map: n, g2Walk, g2Block });
    }
    const totalWalk = perMap.reduce((s, r) => s + r.g2Walk, 0);
    const totalBlock = perMap.reduce((s, r) => s + r.g2Block, 0);
    console.log(`[INFO] g2 tiles en todos los mapas: ${totalWalk} caminables (decorativos), ${totalBlock} bloqueados`);
    // No se espera 0 — solo se documenta la distribución
    expect(totalWalk + totalBlock).toBeGreaterThan(0);
  });

});
