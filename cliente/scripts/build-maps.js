/**
 * Build script — merges all individual mapa_N.map files into a single all-maps.json.
 * Also merges objInfo from server-side mapa_N.json into client tiles as the `o` field,
 * so the client can render portal/object graphics without separate server map fetches.
 *
 * Usage:  node scripts/build-maps.js
 * Or via: pnpm run build:maps  (from the cliente/ directory)
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const mapsDir = join(__dirname, '../public/static/mapas');
const serverMapsDir = join(__dirname, '../../servidor/mapas');
const MAX_MAP = 290;

const allMaps = {};
let loaded = 0;
let missing = 0;
let objInfoMerged = 0;

for (let i = 1; i <= MAX_MAP; i++) {
  const clientFile = join(mapsDir, `mapa_${i}.map`);
  if (!existsSync(clientFile)) {
    missing++;
    continue;
  }

  const raw = readFileSync(clientFile, 'utf8');
  const data = JSON.parse(raw);
  const mapTiles = data[i];
  allMaps[i] = mapTiles;
  loaded++;

  // Merge objInfo from server-side map JSON into `o` field on client tiles
  const serverFile = join(serverMapsDir, `mapa_${i}.json`);
  if (existsSync(serverFile) && mapTiles) {
    const serverRaw = readFileSync(serverFile, 'utf8');
    const serverData = JSON.parse(serverRaw);
    const serverTiles = serverData[String(i)];
    if (serverTiles) {
      for (let y = 1; y <= 100; y++) {
        const serverRow = serverTiles[y];
        if (!serverRow) continue;
        for (let x = 1; x <= 100; x++) {
          const serverTile = serverRow[x];
          if (serverTile?.objInfo) {
            if (!mapTiles[y]) mapTiles[y] = {};
            if (!mapTiles[y][x]) mapTiles[y][x] = {};
            mapTiles[y][x].o = { oi: serverTile.objInfo.objIndex };
            objInfoMerged++;
          }
        }
      }
    }
  }
}

const outPath = join(mapsDir, 'all-maps.json');
writeFileSync(outPath, JSON.stringify(allMaps));

const sizeKB = Math.round(readFileSync(outPath).length / 1024);
console.log(`[build-maps] all-maps.json generated: ${loaded} maps, ${missing} missing, ${sizeKB} KB, ${objInfoMerged} objInfo tiles merged`);

