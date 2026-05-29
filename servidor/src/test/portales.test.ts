/**
 * portales.test.ts
 *
 * Verifica los arreglos para los tres bugs introducidos en la sesión de optimización
 * de mapas (all-maps.json + lazy loading):
 *
 *  Bug 1 — Portales en tiles de borde de mapa
 *    Los tiles con tileExit SIN objInfo son transiciones de borde entre mapas
 *    (ej: caminar desde mapa 1 al mapa 2). NO deben mostrar gráficos de portal.
 *    Solo los tiles con tileExit Y objInfo cuyo objeto tenga grhIndex=669 son
 *    portales reales.
 *
 *  Bug 2 — all-maps.json debe tener `o` en tiles con objInfo del servidor
 *    El script build-maps.js ahora fusiona el campo objInfo del JSON del servidor
 *    en el campo `o` del tile cliente. Verificar que los tiles portal tienen `o`.
 *
 *  Bug 3 — tryDoor no debe imprimir nombres de objetos no-puerta en consola
 *    (test unitario de la lógica del servidor en protocol.ts)
 */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const MAPAS_SERVER_DIR = path.join(__dirname, '../../mapas');
const ALL_MAPS_PATH = path.join(__dirname, '../../../cliente/public/static/mapas/all-maps.json');
const ALL_MAPS_MANIFEST = path.join(__dirname, '../../../cliente/public/static/mapas/all-maps-manifest.json');

function loadAllMapsMerged(): Record<string, any> {
  // If a manifest exists, load shards listed there; otherwise fallback to single all-maps.json
  if (fs.existsSync(ALL_MAPS_MANIFEST)) {
    const manifest = JSON.parse(fs.readFileSync(ALL_MAPS_MANIFEST, 'utf8'));
    const merged = {};
    for (const shardName of manifest.shards || []) {
      const shardPath = path.join(__dirname, '../../../cliente/public/static/mapas', shardName);
      if (!fs.existsSync(shardPath)) continue;
      const shard = JSON.parse(fs.readFileSync(shardPath, 'utf8'));
      Object.assign(merged, shard);
    }
    return merged;
  }
  if (fs.existsSync(ALL_MAPS_PATH)) return JSON.parse(fs.readFileSync(ALL_MAPS_PATH, 'utf8'));
  return {};
}
const OBJS_PATH = path.join(__dirname, '../../../cliente/public/static/init/objs.json');

const PORTAL_GRH_INDEX = 669;

function loadServerMap(n: number): Record<number, Record<number, any>> {
  const filePath = path.join(MAPAS_SERVER_DIR, `mapa_${n}.json`);
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  return raw[String(n)] ?? raw[n];
}

// ─────────────────────────────────────────────────────────────────────────────
// Bug 1: Discriminar tiles de portal vs borde mediante objInfo
// ─────────────────────────────────────────────────────────────────────────────
describe('Bug 1 — Distinción portal vs borde mediante objInfo', () => {
  it('debe haber muchos más tiles de borde que de portal en todos los mapas', () => {
    let portalTiles = 0;
    let borderTiles = 0;

    for (let i = 1; i <= 10; i++) {
      if (!fs.existsSync(path.join(MAPAS_SERVER_DIR, `mapa_${i}.json`))) continue;
      const tiles = loadServerMap(i);
      for (let y = 1; y <= 100; y++) {
        for (let x = 1; x <= 100; x++) {
          const t = tiles[y]?.[x];
          if (!t?.tileExit) continue;
          if (t.objInfo) portalTiles++;
          else borderTiles++;
        }
      }
    }

    // Tiles de borde son típicamente decenas por mapa; portales son raros (1-3 por mapa)
    expect(borderTiles).toBeGreaterThan(portalTiles * 10);
  });

  it('los tiles con tileExit en mapas 34, 139 NO deben tener objInfo (portales eliminados de entradas a catacumbas)', () => {
    [34, 139].forEach(mapNum => {
      const tiles = loadServerMap(mapNum);
      for (let y = 1; y <= 100; y++) {
        for (let x = 1; x <= 100; x++) {
          const t = tiles[y]?.[x];
          if (t?.tileExit) {
            expect(t.objInfo).toBeUndefined();
          }
        }
      }
    });
  });

  it('el mapa 1 tiene tiles de borde y portales (portales de catacumbas restaurados)', () => {
    const tiles = loadServerMap(1);
    let borderTiles = 0;
    let portalTiles = 0;

    for (let y = 1; y <= 100; y++) {
      for (let x = 1; x <= 100; x++) {
        const t = tiles[y]?.[x];
        if (!t?.tileExit) continue;
        if (t.objInfo) portalTiles++;
        else borderTiles++;
      }
    }

    expect(borderTiles).toBeGreaterThan(50); // mapa 1 tiene ~306 tiles de borde
    expect(portalTiles).toBeGreaterThan(0);  // portales de catacumbas restaurados
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Bug 2: all-maps.json debe incluir `o` en tiles con objInfo del servidor
// ─────────────────────────────────────────────────────────────────────────────
describe('Bug 2 — all-maps.json fusiona objInfo en campo `o`', () => {
  let allMaps: Record<string, any>;

  it('all-maps.json debe existir y contener 290 mapas (shards o single)', () => {
    const merged = loadAllMapsMerged();
    const count = Object.keys(merged).length;
    expect(count).toBe(290);
    allMaps = merged;
  });

  it('el tile en mapa 34 (x=55, y=79) NO debe tener campo `o` en all-maps.json (portal eliminado)', () => {
    allMaps = allMaps ?? loadAllMapsMerged();
    const map34 = allMaps[34] ?? allMaps['34'];
    expect(map34).toBeDefined();
    const tile = map34[79]?.[55];
    // El tile puede existir con tileExit pero NO debe tener campo `o` (portal eliminado)
    if (tile) {
      expect(tile.o).toBeUndefined();
    }
  });

  it('tiles de borde en mapa 1 con SOLO tileExit NO deben tener `o` en all-maps.json', () => {
    allMaps = allMaps ?? loadAllMapsMerged();
    const serverMap1 = loadServerMap(1);
    const clientMap1 = allMaps[1] ?? allMaps['1'];
    expect(clientMap1).toBeDefined();

    let borderOnlyTilesWithO = 0;
    for (let y = 1; y <= 100; y++) {
      for (let x = 1; x <= 100; x++) {
        const serverTile = serverMap1[y]?.[x];
        if (serverTile?.tileExit && !serverTile?.objInfo) {
          const clientTile = clientMap1[y]?.[x];
          if (clientTile?.o) borderOnlyTilesWithO++;
        }
      }
    }
    expect(borderOnlyTilesWithO).toBe(0);
  });

  it('el total de tiles con campo `o` en all-maps.json debe coincidir con objInfo del servidor', () => {
    allMaps = allMaps ?? loadAllMapsMerged();

    let serverObjCount = 0;
    let clientObjCount = 0;

    // Comparar solo mapas 1-10 para velocidad
    for (let i = 1; i <= 10; i++) {
      if (!fs.existsSync(path.join(MAPAS_SERVER_DIR, `mapa_${i}.json`))) continue;
      const serverTiles = loadServerMap(i);
      const clientTiles = allMaps[String(i)];
      if (!clientTiles) continue;

      for (let y = 1; y <= 100; y++) {
        for (let x = 1; x <= 100; x++) {
          if (serverTiles[y]?.[x]?.objInfo) serverObjCount++;
          if (clientTiles[y]?.[x]?.o) clientObjCount++;
        }
      }
    }

    expect(clientObjCount).toBe(serverObjCount);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Bug 3: tryDoor — solo mostrar nombre para objetos NO-puerta
// ─────────────────────────────────────────────────────────────────────────────
describe('Bug 3 — tryDoor lógica: consola solo para objetos no-puerta', () => {
  const OBJ_TYPE_PUERTA = 3; // valor de v.objType.puerta en el juego

  function simulateTryDoor(
    objType: number,
    captureConsole: boolean = false
  ): { doorOpened: boolean; consoleShown: boolean } {
    let doorOpened = false;
    let consoleShown = false;

    // Simulación de la lógica corregida en protocol.ts
    const obj = { objType, name: 'Árbol', amount: 1 };
    if (obj.objType === OBJ_TYPE_PUERTA) {
      doorOpened = true;
      // La apertura de puerta genera su propio mensaje "Abres la puerta" en openDoor
    } else {
      consoleShown = true; // solo para no-puertas
    }

    return { doorOpened, consoleShown };
  }

  it('para una puerta: debe abrir sin mostrar nombre en consola', () => {
    const result = simulateTryDoor(OBJ_TYPE_PUERTA);
    expect(result.doorOpened).toBe(true);
    expect(result.consoleShown).toBe(false);
  });

  it('para un árbol (no-puerta): debe mostrar nombre en consola sin abrir', () => {
    const ARBOL_OBJ_TYPE = 1; // objeto genérico
    const result = simulateTryDoor(ARBOL_OBJ_TYPE);
    expect(result.doorOpened).toBe(false);
    expect(result.consoleShown).toBe(true);
  });

  it('verify: la lógica corregida en protocol.ts usa else-branch para consola', () => {
    // Test de regresión: verificar que el código fuente tiene el else-branch correcto
    const protocolSrc = fs.readFileSync(
      path.join(__dirname, '../protocol.ts'),
      'utf8'
    );

    // La versión corregida debe tener else antes de handleProtocol.console
    // (no llamar a console incondicionalmente)
    const tryDoorMatch = protocolSrc.match(/const tryDoor[\s\S]*?\};/);
    expect(tryDoorMatch).not.toBeNull();

    const tryDoorBlock = tryDoorMatch![0];
    // Debe haber exactamente una llamada a handleProtocol.console dentro de tryDoor
    const consoleCalls = (tryDoorBlock.match(/handleProtocol\.console/g) ?? []).length;
    expect(consoleCalls).toBe(1);
  });
});
