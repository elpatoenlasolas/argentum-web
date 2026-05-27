import fs from 'fs';
import path from 'path';
import { vars } from './vars';
import { LoadNpcs } from './loadNpcs';
import type { MapBlockData } from './serverTypes';

export class LoadMaps {
  async initialize(): Promise<void> {
    const tasks: Promise<number>[] = [];
    for (let i = 1; i < 291; i++) {
      tasks.push(this.readMap(i));
    }
    await Promise.all(tasks);
    console.log('Mapas Cargados.');

    const loadNpcs = new LoadNpcs();
    await loadNpcs.initialize();
  }

  async readMap(mapNum: number): Promise<number> {
    const mapPath = path.join(__dirname, `../mapas/mapa_${mapNum}.json`);
    const datPath = path.join(__dirname, `../mapas/dats/mapa_${mapNum}.json`);

    const [rawMap, rawDat] = await Promise.all([
      fs.promises.readFile(mapPath, 'utf8'),
      fs.promises.readFile(datPath, 'utf8'),
    ]);

    const tmpMap = JSON.parse(rawMap) as Record<number, unknown>;
    const tmpDataMap = JSON.parse(rawDat) as Partial<MapBlockData>;

    vars.mapa[mapNum] = tmpMap[mapNum] as typeof vars.mapa[number];

    // Normalizar formato: soportar archivos antiguos (graphics, blocked)
    // y nuevos (g, b). Esto evita que el resto del código necesite
    // detectar versiones distintas del formato de mapa.
    const mapTiles = vars.mapa[mapNum];
    for (let y = 1; y <= 100; y++) {
      if (!mapTiles[y]) continue;
      for (let x = 1; x <= 100; x++) {
        const tile: any = mapTiles[y][x];
        if (!tile) continue;
        if (tile.g && !tile.graphics) tile.graphics = tile.g;
        if (typeof tile.b !== 'undefined' && typeof tile.blocked === 'undefined') tile.blocked = tile.b;
      }
    }

    // Inicializar mapData con grid vacío
    const blockData: MapBlockData = [] as unknown as MapBlockData;
    for (let y = 1; y <= 100; y++) {
      blockData[y] = [];
      for (let x = 1; x <= 100; x++) {
        blockData[y][x] = { id: 0 };
      }
    }

    blockData.name            = tmpDataMap.name            ?? '';
    blockData.musicNum        = tmpDataMap.musicNum        ?? 0;
    blockData.magiaSinEfecto  = tmpDataMap.magiaSinEfecto  ?? 0;
    blockData.noEncriptarMp   = tmpDataMap.noEncriptarMp   ?? 0;
    blockData.terreno         = tmpDataMap.terreno         ?? '';
    blockData.zona            = tmpDataMap.zona            ?? '';
    blockData.restringir      = tmpDataMap.restringir      ?? 0;
    blockData.backup          = tmpDataMap.backup          ?? 0;
    blockData.pk              = tmpDataMap.pk              ?? 0;

    vars.mapData[mapNum] = blockData;

    return mapNum;
  }
}
