/**
 * migrate-maps.js
 *
 * Migrates map files from the original Argentum Online VB6 binary format
 * (.map + .inf files) to the NewAO JSON format.
 *
 * Reads directly from the VB6 binary source — no heuristics, no guessing.
 * The `blocked` bit comes exactly from bit 0 of the ByFlags byte in the .map file.
 *
 * VB6 source code for the format: FileIO.bas - CargarMapa()
 *
 * .map file per tile:
 *   ByFlags (1 byte):
 *     bit 0 (0x01) = Blocked
 *     bit 1 (0x02) = has Graphic(2)
 *     bit 2 (0x04) = has Graphic(3)
 *     bit 3 (0x08) = has Graphic(4)
 *     bit 4 (0x10) = has Trigger
 *   Graphic(1) always: Int32LE (4 bytes)
 *   Graphic(2) if bit 1: Int32LE (4 bytes)
 *   Graphic(3) if bit 2: Int32LE (4 bytes)
 *   Graphic(4) if bit 3: Int32LE (4 bytes)
 *   Trigger    if bit 4: Int16LE (2 bytes)
 *
 * .map file header: 2 (MapVersion) + 255 (Desc) + 4 (crc) + 4 (MagicWord) + 8 (Double) = 273 bytes
 * .inf file header: 8 (Double) + 2 (Integer) = 10 bytes
 *
 * .inf file per tile:
 *   ByFlags (1 byte):
 *     bit 0 (0x01) = has TileExit
 *     bit 1 (0x02) = has NPC
 *     bit 2 (0x04) = has ObjInfo
 *   TileExit if bit 0: Map(Int16) X(Int16) Y(Int16) = 6 bytes
 *   NpcIndex if bit 1: Int16LE (2 bytes)
 *   ObjInfo  if bit 2: ObjIndex(Int16) Amount(Int16) = 4 bytes
 *
 * Tile loops: Y=1..100, X=1..100 (same as VB6: YMinMapSize..YMaxMapSize, XMinMapSize..XMaxMapSize)
 */

'use strict';

const fs   = require('fs');
const path = require('path');

const VB6_MAPS  = '/Users/patofunes/Desktop/Coding/AO/aolibre/ao-server/Mundos/Alkon';
const SERVER_OUT = path.join(__dirname, 'mapas');
const CLIENT_OUT = path.join(__dirname, '../cliente/public/static/mapas');

const MAP_HEADER_BYTES = 2 + 255 + 4 + 4 + 8; // 273
const INF_HEADER_BYTES = 8 + 2;                 // 10

// ─── Manual tileExit patches (not in VB6 binary, added by aoweb devs) ────────
// These are manually-authored teleport tiles absent from the original .inf files.
const MANUAL_TILE_EXITS = {
  1:   { 42: { 58: { map: 273, x: 23, y: 70 } } },   // mapa1 catacumbs entrance → mapa273
  273: { 63: { 19: { map: 1,   x: 50, y: 50 } } },   // mapa273 catacumbs exit → mapa1
};

// ─── Simple sequential binary reader ─────────────────────────────────────────
class BinReader {
  constructor(buf) {
    this.buf = buf;
    this.pos = 0;
  }
  skip(n)      { this.pos += n; }
  byte()       { return this.buf[this.pos++]; }
  int16()      { const v = this.buf.readInt16LE(this.pos); this.pos += 2; return v; }
  int32()      { const v = this.buf.readInt32LE(this.pos); this.pos += 4; return v; }
}

// ─── Migrate one map ──────────────────────────────────────────────────────────
function migrateMap(n) {
  const mapPath = path.join(VB6_MAPS, 'Mapa' + n + '.map');
  const infPath = path.join(VB6_MAPS, 'Mapa' + n + '.inf');

  if (!fs.existsSync(mapPath) || !fs.existsSync(infPath)) return false;

  const mapR = new BinReader(fs.readFileSync(mapPath));
  const infR = new BinReader(fs.readFileSync(infPath));

  // Skip headers
  mapR.skip(MAP_HEADER_BYTES);
  infR.skip(INF_HEADER_BYTES);

  const serverTiles = {};
  const clientTiles = {};

  for (let y = 1; y <= 100; y++) {
    serverTiles[y] = {};
    clientTiles[y] = {};

    for (let x = 1; x <= 100; x++) {
      // ── Read .map tile ──────────────────────────────────────────────────────
      const mf = mapR.byte();

      const blocked = (mf & 0x01) !== 0;
      const g1 = mapR.int32();
      const g2 = (mf & 0x02) ? mapR.int32() : 0;
      const g3 = (mf & 0x04) ? mapR.int32() : 0;
      const g4 = (mf & 0x08) ? mapR.int32() : 0;
      const trigger = (mf & 0x10) ? mapR.int16() : 0;

      // ── Read .inf tile ──────────────────────────────────────────────────────
      const inf = infR.byte();

      let tileExit = null;
      if (inf & 0x01) {
        tileExit = { map: infR.int16(), x: infR.int16(), y: infR.int16() };
      }

      const npcIndex = (inf & 0x02) ? infR.int16() : 0;

      let objIndex = 0, objAmount = 0;
      if (inf & 0x04) {
        objIndex  = infR.int16();
        objAmount = infR.int16();
      }

      // ── Build server tile ───────────────────────────────────────────────────
      const sTile = {};

      const grph = {};
      if (g1 > 0) grph[1] = g1;
      if (g2 > 0) grph[2] = g2;
      if (g3 > 0) grph[3] = g3;
      if (g4 > 0) grph[4] = g4;
      if (Object.keys(grph).length) sTile.graphics = grph;

      if (blocked)             sTile.blocked  = 1;
      if (tileExit)            sTile.tileExit = tileExit;
      if (npcIndex > 0)        sTile.npc      = npcIndex;
      if (objIndex > 0)        sTile.objInfo  = { objIndex, amount: objAmount };
      if (trigger > 0)         sTile.trigger  = trigger;

      if (Object.keys(sTile).length) serverTiles[y][x] = sTile;

      // ── Build client tile (graphics + blocked + tileExit flag) ─────────────
      const cTile = {};

      const cg = {};
      if (g1 > 0) cg[1] = g1;
      if (g2 > 0) cg[2] = g2;
      if (g3 > 0) cg[3] = g3;
      if (g4 > 0) cg[4] = g4;
      if (Object.keys(cg).length) cTile.g = cg;

      if (blocked) cTile.b = 1;
      if (tileExit) cTile.tileExit = tileExit;

      if (Object.keys(cTile).length) clientTiles[y][x] = cTile;
    }
  }

  // ── Apply manual tileExit patches ───────────────────────────────────────────
  const patches = MANUAL_TILE_EXITS[n];
  if (patches) {
    for (const [yStr, xs] of Object.entries(patches)) {
      for (const [xStr, te] of Object.entries(xs)) {
        const y = Number(yStr), x = Number(xStr);
        if (!serverTiles[y]) serverTiles[y] = {};
        if (!serverTiles[y][x]) serverTiles[y][x] = {};
        serverTiles[y][x].tileExit = te;
        if (!clientTiles[y]) clientTiles[y] = {};
        if (!clientTiles[y][x]) clientTiles[y][x] = {};
        clientTiles[y][x].tileExit = te;
      }
    }
  }

  fs.writeFileSync(
    path.join(SERVER_OUT, 'mapa_' + n + '.json'),
    JSON.stringify({ [n]: serverTiles })
  );
  fs.writeFileSync(
    path.join(CLIENT_OUT, 'mapa_' + n + '.map'),
    JSON.stringify({ [n]: clientTiles })
  );

  return true;
}

// ─── Main ─────────────────────────────────────────────────────────────────────
let total = 0, errors = 0;

for (let n = 1; n <= 317; n++) {
  try {
    if (migrateMap(n)) {
      total++;
      if (total % 50 === 0) process.stdout.write('  [' + total + ' migrados]\n');
    }
  } catch (e) {
    console.error('ERROR mapa ' + n + ':', e.message);
    errors++;
  }
}

console.log('\n✓ Migración completa: ' + total + ' mapas, ' + errors + ' errores');
