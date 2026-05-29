#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const MAPS_DIR = path.join(__dirname, 'mapas');
const OUT_DIR = path.join(__dirname, '..', 'cliente', 'public', 'static', 'mapas');
const OUT_PATH = path.join(OUT_DIR, 'all-maps.json');

function loadMap(n) {
  const p = path.join(MAPS_DIR, `mapa_${n}.json`);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'))[n];
}

function saveAllMaps(allMaps) {
  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(allMaps, null, 2), 'utf8');
  console.log('Wrote', OUT_PATH);
}

function removeObjInfoForMaps(mapsToFix = []) {
  for (const n of mapsToFix) {
    const p = path.join(MAPS_DIR, `mapa_${n}.json`);
    if (!fs.existsSync(p)) continue;
    const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
    const tiles = raw[n];
    let changed = 0;
    for (let y = 1; y <= 100; y++) for (let x = 1; x <= 100; x++) {
      const t = tiles[y] && tiles[y][x];
      if (t && t.tileExit && t.objInfo) { delete t.objInfo; changed++; }
    }
    if (changed > 0) {
      const bak = p + `.bak.${Date.now()}`;
      fs.copyFileSync(p, bak);
      fs.writeFileSync(p, JSON.stringify(raw, null, 2), 'utf8');
      console.log(`Removed objInfo from ${changed} tiles in mapa_${n}.json (backup: ${path.basename(bak)})`);
    }
  }
}

function buildAllMaps() {
  const all = {};
  for (let n = 1; n <= 290; n++) {
    const tiles = loadMap(n);
    if (!tiles) continue;
    // convert objInfo -> o
    const clientTiles = {};
    for (let y = 1; y <= 100; y++) {
      clientTiles[y] = {};
      for (let x = 1; x <= 100; x++) {
        const t = tiles[y] && tiles[y][x];
        if (!t) continue;
        const copy = Object.assign({}, t);
        if (copy.objInfo) {
          copy.o = copy.objInfo;
          delete copy.objInfo;
        }
        clientTiles[y][x] = copy;
      }
    }
    all[n] = clientTiles;
  }
  saveAllMaps(all);
}

// Run fixes
removeObjInfoForMaps([34, 139]);
buildAllMaps();
