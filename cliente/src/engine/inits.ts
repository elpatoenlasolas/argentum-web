import { useGameStore } from '../store/gameStore';
import type { GrhFrame, MapTile, MapDataCell, BodyData, CascoData, ObjData, FxData, Personaje } from './types';

// Re-exported types for consumers
export type { GrhFrame, MapTile, MapDataCell, BodyData, CascoData, ObjData, FxData };

export class Inits {
  preCacheGraphics: Record<number, HTMLImageElement> = {};
  private loadingImages = new Map<number, Promise<boolean>>();
  graphics: Record<number, GrhFrame> = {};
  heads: Record<number, Record<number, number>> = {};
  bodies: Record<number, BodyData> = {};
  armas: Record<number, Record<number, number>> = {};
  escudos: Record<number, Record<number, number>> = {};
  cascos: Record<number, CascoData> = {};
  objs: Record<number, ObjData> = {};
  fxs: Record<number, FxData> = {};
  mapData: Record<number, MapDataCell[][]> = {};
  mapa: Record<number, MapTile[][]> = {};

  mapasCargados: number = 0;
  mapAdjacency: Record<number, number[]> = {};
  loaded: boolean = false;

  initialize = async (): Promise<void> => {
    if (!this.loaded) {
      await Promise.all([
        this.loadCascos(),
        this.loadHeads(),
        this.loadArmas(),
        this.loadEscudos(),
        this.loadBodies(),
        this.loadGraphics(),
      ]);
      this.loaded = true;
    }
    console.log('Loaded', this.loaded);
  };

  loadMaps = async (): Promise<void> => {
    // Intentar cargar shards preconstruidos listados en all-maps-manifest.json
    // (producción). Si no existe, cae al comportamiento por defecto
    try {
      const manifestResp = await fetch('/static/mapas/all-maps-manifest.json');
      if (manifestResp.ok) {
        const manifest = await manifestResp.json();
        const shards: string[] = manifest.shards || [];

        // Fetch + parse all shards in parallel for maximum throughput
        const shardResults = await Promise.allSettled(
          shards.map(name =>
            fetch('/static/mapas/' + name)
              .then(r => (r.ok ? r.json() : Promise.resolve(null)))
              .catch(() => null)
          )
        );

        for (const res of shardResults) {
          if (res.status !== 'fulfilled' || !res.value) continue;
          const shard = res.value as Record<string, Record<string, Record<string, any>>>;

          // Normalize shard tile fields to client format (g, b, o)
          for (const mapKey of Object.keys(shard)) {
            const tiles = shard[mapKey];
            if (!tiles) continue;
            for (const yKey of Object.keys(tiles)) {
              const row = tiles[yKey];
              if (!row) continue;
              for (const xKey of Object.keys(row)) {
                const t = row[xKey];
                if (!t || typeof t !== 'object') continue;
                if (t.graphics) { t.g = t.graphics; delete t.graphics; }
                if (t.blocked)  { t.b = t.blocked;  delete t.blocked;  }
                if (t.object)   { t.o = t.object;   delete t.object;   }
                if (t.objInfo)  { t.o = t.objInfo;  delete t.objInfo;  }
              }
            }
          }

          // Merge shard into this.mapa and ensure mapData slots exist
          Object.assign(this.mapa, shard);
          for (const k of Object.keys(shard)) {
            const mi = Number(k);
            if (!this.mapData[mi]) this.createMapData(mi);
          }
          this.mapasCargados = Object.keys(this.mapa).length;
          useGameStore.getState().setMapasCargados(this.mapasCargados);
        }

        await this.buildMapAdjacency();
        return;
      }
    } catch (e) {
      // Fallthrough to per-map loading if manifest isn't reachable
    }

    // Fallback: fetch all individual maps in parallel.
    // Keep concurrency conservative to avoid main-thread jank while playing.
    const CONCURRENCY = 6;
    for (let i = 1; i <= 290; i += CONCURRENCY) {
      const batch: Promise<void>[] = [];
      for (let j = i; j < i + CONCURRENCY && j <= 290; j++) {
        if (!this.mapa[j]) batch.push(this.loadMap(j));
      }
      await Promise.allSettled(batch);
      // Yield between batches so render/input keeps responsive on slower devices.
      await new Promise(res => setTimeout(res, 0));
    }
    await this.buildMapAdjacency();
  };

  buildMapAdjacency = async (): Promise<void> => {
    this.mapAdjacency = {};
    const mapNums = Object.keys(this.mapa);
    for (let mi = 0; mi < mapNums.length; mi++) {
      const mapNum = mapNums[mi];
      const tiles = this.mapa[mapNum as unknown as number];
      if (!tiles) continue;
      const adj = new Set<number>();
      for (let y = 1; y <= 100; y++) {
        if (!tiles[y]) continue;
        for (let x = 1; x <= 100; x++) {
          const tile = tiles[y][x];
          if (tile && tile.tileExit && tile.tileExit.map) {
            adj.add(tile.tileExit.map);
          }
        }
      }
      this.mapAdjacency[mapNum as unknown as number] = [...adj];
      // yield to main thread every 10 maps
      if (mi % 10 === 9) await new Promise(res => setTimeout(res, 0));
    }
  };

  loadMap = async (map: number): Promise<void> => {
    let response: Response;
    try {
      response = await fetch('/static/mapas/mapa_' + map + '.map');
    } catch (e) {
      await new Promise(res => setTimeout(res, 500));
      response = await fetch('/static/mapas/mapa_' + map + '.map');
    }

    if (!response.ok) {
      throw new Error(`mapa_${map}: HTTP ${response.status}`);
    }

    const result = await response.json();
    this.mapa[map] = result[map];
    // Only initialize mapData if not already created — avoids a race condition where
    // setNewAreas NPC packets arrive while loadMaps() is in flight and createMapData
    // would wipe those entity positions back to 0.
    if (!this.mapData[map]) {
      this.createMapData(map);
    }

    this.mapasCargados++;
    useGameStore.getState().setMapasCargados(this.mapasCargados);
  };

  createMapData = (idMap: number): void => {
    this.mapData[idMap] = [];

    for (let y = 1; y <= 100; y++) {
      this.mapData[idMap][y] = [];
      for (let x = 1; x <= 100; x++) {
        this.mapData[idMap][y][x] = { id: 0 };
      }
    }
  };

  loadImage = (numFile: number, retries = 2): Promise<boolean> => {
    // Already loaded
    if (this.preCacheGraphics[numFile]) {
      return Promise.resolve(true);
    }

    // Reuse in-flight request to avoid request storms for the same sprite.
    const inFlight = this.loadingImages.get(numFile);
    if (inFlight) {
      return inFlight;
    }

    const promise = new Promise<boolean>((resolve, reject) => {
      const image = new Image();
      
      // Timeout for slow networks (10s)
      const timeout = setTimeout(() => {
        image.src = ''; // Cancel
        if (retries > 0) {
          setTimeout(() => {
            this.loadImage(numFile, retries - 1).then(resolve).catch(reject);
          }, 300);
        } else {
          reject(new Error(`Timeout loading ${numFile}.png`));
        }
      }, 10000);

      image.onload = () => {
        clearTimeout(timeout);
        this.preCacheGraphics[numFile] = image;
        resolve(true);
      };

      image.onerror = () => {
        clearTimeout(timeout);
        if (retries > 0) {
          setTimeout(() => {
            this.loadImage(numFile, retries - 1).then(resolve).catch(reject);
          }, 300);
        } else {
          reject(new Error(`Failed to load ${numFile}.png`));
        }
      };

      image.src = '/static/graficos/' + numFile + '.png';
    }).finally(() => {
      this.loadingImages.delete(numFile);
    });

    this.loadingImages.set(numFile, promise);
    return promise;
  };

  loadObjs = async (): Promise<void> => {
    if (Object.keys(this.objs).length > 0) return;
    const response = await fetch('/static/init/objs.json');
    this.objs = await response.json();
  };

  loadHeads = async (): Promise<void> => {
    if (Object.keys(this.heads).length > 0) return;
    const response = await fetch('/static/init/heads.json');
    this.heads = await response.json();
  };

  loadBodies = async (): Promise<void> => {
    if (Object.keys(this.bodies).length > 0) return;
    const response = await fetch('/static/init/bodies.json');
    this.bodies = await response.json();
  };

  loadGraphics = async (): Promise<void> => {
    if (Object.keys(this.graphics).length > 0) return;
    const response = await fetch('/static/init/graficos.json');
    this.graphics = await response.json();
  };

  loadArmas = async (): Promise<void> => {
    if (Object.keys(this.armas).length > 0) return;
    const response = await fetch('/static/init/armas.json');
    this.armas = await response.json();
  };

  loadEscudos = async (): Promise<void> => {
    if (Object.keys(this.escudos).length > 0) return;
    const response = await fetch('/static/init/escudos.json');
    this.escudos = await response.json();
  };

  loadCascos = async (): Promise<void> => {
    if (Object.keys(this.cascos).length > 0) return;
    const response = await fetch('/static/init/cascos.json');
    this.cascos = await response.json();
  };

  loadFxs = async (): Promise<void> => {
    if (Object.keys(this.fxs).length > 0) return;
    const response = await fetch('/static/init/fxs.json');
    this.fxs = await response.json();
  };

  preloadMapGraphics = async (mapNum: number): Promise<void> => {
    if (!this.mapa[mapNum]) return;

    const toLoad = new Set<number>();

    const addGrh = (grhIdx: number | undefined) => {
      if (!grhIdx) return;
      const grh = this.graphics[grhIdx];
      if (!grh) return;
      if (grh.numFrames === 1) {
        if (grh.numFile && !this.preCacheGraphics[grh.numFile]) {
          toLoad.add(grh.numFile);
        }
      } else if (grh.frames) {
        for (let f = 1; f <= (grh.numFrames ?? 0); f++) {
          const fg = this.graphics[grh.frames[f]];
          if (fg && fg.numFile && !this.preCacheGraphics[fg.numFile]) {
            toLoad.add(fg.numFile);
          }
        }
      }
    };

    for (let y = 1; y <= 100; y++) {
      for (let x = 1; x <= 100; x++) {
        const tile = this.mapa[mapNum][y][x];
        if (!tile) continue;
        if (tile.g) {
          addGrh(tile.g[1]);
          addGrh(tile.g[2]);
          addGrh(tile.g[3]);
        }
        if (tile.o && this.objs[tile.o.oi]) {
          const objGrh = this.graphics[this.objs[tile.o.oi].grhIndex];
          if (objGrh && objGrh.numFrames === 1 && objGrh.frames) {
            const frameGrh = this.graphics[objGrh.frames[1]];
            if (frameGrh && frameGrh.numFile && !this.preCacheGraphics[frameGrh.numFile]) {
              toLoad.add(frameGrh.numFile);
            }
          }
        }
      }
    }

    if (toLoad.size === 0) return;

    // Load images with bounded concurrency (avoids overwhelming the browser
    // connection pool with hundreds of simultaneous image requests).
    const CONCURRENCY = 10;
    const queue = [...toLoad];
    const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
      while (queue.length > 0) {
        const numFile = queue.shift()!;
        await this.loadImage(numFile).catch(() => {});
      }
    });
    await Promise.all(workers);
  };

  preloadCharGraphics = (personaje: Partial<Personaje>): void => {
    const toLoad = new Set<number>();

    const addGrh = (grhIdx: number | undefined) => {
      if (!grhIdx) return;
      const grh = this.graphics[grhIdx];
      if (!grh) return;
      if (grh.numFrames === 1) {
        if (grh.numFile && !this.preCacheGraphics[grh.numFile]) toLoad.add(grh.numFile);
      } else if (grh.frames) {
        for (let f = 1; f <= (grh.numFrames ?? 0); f++) {
          const fg = this.graphics[grh.frames[f]];
          if (fg && fg.numFile && !this.preCacheGraphics[fg.numFile]) toLoad.add(fg.numFile);
        }
      }
    };

    for (let h = 1; h <= 4; h++) {
      if (personaje.idBody && this.bodies[personaje.idBody]) {
        addGrh(this.bodies[personaje.idBody][h]);
      }
      if (personaje.idHead && this.heads[personaje.idHead]) {
        const hGrh = this.heads[personaje.idHead][h];
        if (hGrh) {
          const g = this.graphics[hGrh];
          if (g && g.numFile && !this.preCacheGraphics[g.numFile]) toLoad.add(g.numFile);
        }
      }
      if (personaje.idWeapon && this.armas[personaje.idWeapon]) {
        addGrh(this.armas[personaje.idWeapon][h]);
      }
      if (personaje.idShield && this.escudos[personaje.idShield]) {
        addGrh(this.escudos[personaje.idShield][h]);
      }
      if (personaje.idHelmet && this.cascos[personaje.idHelmet]) {
        const cGrh = this.cascos[personaje.idHelmet][h];
        if (cGrh) {
          const g = this.graphics[cGrh];
          if (g && g.numFile && !this.preCacheGraphics[g.numFile]) toLoad.add(g.numFile);
        }
      }
    }

    if (toLoad.size > 0) {
      Promise.allSettled([...toLoad].map(n => this.loadImage(n))).catch(() => {});
    }
  };

  preloadAdjacentMaps = (mapNum: number): void => {
    const adjacent = this.mapAdjacency[mapNum] || [];
    adjacent.forEach(adj => {
      if (!this.mapa[adj]) return;
      this.preloadMapGraphics(adj).catch(() => {});
    });
  };

  /** Returns all map numbers reachable via tileExit from mapNum (must already be loaded). */
  private getExitMaps = (mapNum: number): number[] => {
    const tiles = this.mapa[mapNum];
    if (!tiles) return [];
    const exits = new Set<number>();
    for (let y = 1; y <= 100; y++) {
      if (!tiles[y]) continue;
      for (let x = 1; x <= 100; x++) {
        const exit = tiles[y]?.[x]?.tileExit?.map;
        if (exit && exit !== mapNum) exits.add(exit);
      }
    }
    return [...exits];
  };

  /**
   * Background-loads all directly adjacent maps (via tileExit) + one hop for dungeons.
   * Non-blocking — safe to call without await.
   */
  loadAdjacentMaps = (mapNum: number): void => {
    const depth1 = this.getExitMaps(mapNum);
    for (const adjMap of depth1) {
      (async () => {
        try {
          if (!this.mapa[adjMap]) await this.loadMap(adjMap);
          await this.preloadMapGraphics(adjMap);
          // Depth-2: dungeons/interiors linked from the neighbour
          const depth2 = this.getExitMaps(adjMap).filter(m => m !== mapNum && !depth1.includes(m));
          for (const innerMap of depth2) {
            if (!this.mapa[innerMap]) {
              this.loadMap(innerMap)
                .then(() => this.preloadMapGraphics(innerMap))
                .catch(() => {});
            }
          }
        } catch {
          // background load — swallow silently
        }
      })();
    }
  };
}

const inits = new Inits();
export default inits;
