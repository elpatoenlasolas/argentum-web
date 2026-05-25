/**
 * test-walkability.js
 *
 * Validates tile blocking across all maps using two types of checks:
 *
 *  TYPE A — MISSING BLOCK (definite bug):
 *    Tile has layer3 or layer4 graphic but blocked=0
 *    → player walks through a visible obstacle
 *
 *  TYPE B — SUSPICIOUS FALSE BLOCK (probable bug):
 *    Tile has blocked=1, no layer3/4, not border, not water
 *    AND the same layer1 graphic ID appears on walkable tiles
 *    across at least 3 other maps (meaning it's NOT a known wall tile)
 *    → invisible wall on open-looking floor
 *
 * Usage:
 *   node test-walkability.js               → summary all 290 maps
 *   node test-walkability.js <n>           → verbose detail map N
 *   node test-walkability.js <n> grid      → ASCII walkability grid map N
 *   node test-walkability.js --fix         → auto-fix TYPE A in all maps
 *   node test-walkability.js <n> --fix     → auto-fix TYPE A in map N
 */

const fs   = require('fs');
const path = require('path');

const SERVER_MAPS = path.join(__dirname, 'mapas');
const CLIENT_MAPS = path.join(__dirname, '../cliente/public/static/mapas');

const WATER_RANGES = [[1505,1520],[5665,5680],[13547,13562]];
const isWater  = g1 => g1 && WATER_RANGES.some(([lo,hi]) => g1>=lo && g1<=hi);
const isBorder = (x,y) => x===1||x===100||y===1||y===100;

// ─── Phase 1: build cross-map G1 walkability stats ────────────────────────────
function buildG1Stats() {
  const walkableMaps = {};
  const totalMaps    = {};

  for (let n=1; n<=290; n++) {
    const p = path.join(SERVER_MAPS, 'mapa_'+n+'.json');
    if (!fs.existsSync(p)) continue;
    const tiles = JSON.parse(fs.readFileSync(p,'utf8'))[n];
    const seenW = new Set(), seenT = new Set();

    for (let y=1;y<=100;y++) for (let x=1;x<=100;x++) {
      const t = tiles[y] && tiles[y][x];
      if (!t || !t.graphics || !t.graphics[1]) continue;
      const g1 = t.graphics[1];
      seenT.add(g1);
      if (!t.blocked && !isBorder(x,y)) seenW.add(g1);
    }
    seenT.forEach(g => { if (!totalMaps[g]) totalMaps[g] = new Set(); totalMaps[g].add(n); });
    seenW.forEach(g => { if (!walkableMaps[g]) walkableMaps[g] = new Set(); walkableMaps[g].add(n); });
  }

  const knownWalkable = new Set();
  for (const [gId, maps] of Object.entries(walkableMaps)) {
    if (maps.size >= 3) knownWalkable.add(Number(gId));
  }
  return knownWalkable;
}

// ─── Analyse one map ──────────────────────────────────────────────────────────
function analyseMap(n, tiles, knownWalkable) {
  const typeA = [];
  const typeB = [];

  for (let y=1;y<=100;y++) for (let x=1;x<=100;x++) {
    const t = tiles[y] && tiles[y][x];
    if (!t || !t.graphics) continue;
    const g = t.graphics;
    if (isBorder(x,y) || isWater(g[1])) continue;

    if ((g[3] || g[4]) && !t.blocked) {
      typeA.push({x,y,g3:g[3],g4:g[4],g1:g[1]});
    }
    if (t.blocked && !g[3] && !g[4] && g[1] && knownWalkable.has(g[1])) {
      typeB.push({x,y,g1:g[1]});
    }
  }
  return {typeA, typeB};
}

// ─── Fix TYPE A ───────────────────────────────────────────────────────────────
function fixMissingBlocks(n) {
  const sp = path.join(SERVER_MAPS, 'mapa_'+n+'.json');
  const cp = path.join(CLIENT_MAPS, 'mapa_'+n+'.map');
  if (!fs.existsSync(sp)) return 0;

  const sdata = JSON.parse(fs.readFileSync(sp,'utf8'));
  const cdata = fs.existsSync(cp) ? JSON.parse(fs.readFileSync(cp,'utf8')) : null;
  const tiles = sdata[n];
  let fixed = 0;

  for (let y=1;y<=100;y++) for (let x=1;x<=100;x++) {
    const t = tiles[y] && tiles[y][x];
    if (!t || !t.graphics) continue;
    const g = t.graphics;
    if ((g[3] || g[4]) && !t.blocked && !isBorder(x,y)) {
      t.blocked = 1;
      if (cdata && cdata[n] && cdata[n][y] && cdata[n][y][x]) cdata[n][y][x].b = 1;
      fixed++;
    }
  }
  if (fixed > 0) {
    fs.writeFileSync(sp, JSON.stringify(sdata));
    if (cdata) fs.writeFileSync(cp, JSON.stringify(cdata));
  }
  return fixed;
}

// ─── Fix TYPE B ───────────────────────────────────────────────────────────────
function fixFalseBlocks(n, knownWalkable) {
  const sp = path.join(SERVER_MAPS, 'mapa_'+n+'.json');
  const cp = path.join(CLIENT_MAPS, 'mapa_'+n+'.map');
  if (!fs.existsSync(sp)) return 0;

  const sdata = JSON.parse(fs.readFileSync(sp,'utf8'));
  const cdata = fs.existsSync(cp) ? JSON.parse(fs.readFileSync(cp,'utf8')) : null;
  const tiles = sdata[n];
  let fixed = 0;

  for (let y=1;y<=100;y++) for (let x=1;x<=100;x++) {
    const t = tiles[y] && tiles[y][x];
    if (!t || !t.graphics) continue;
    const g = t.graphics;
    if (!t.blocked || isBorder(x,y) || t.tileExit) continue;
    if (g[2] || g[3] || g[4]) continue;  // has physical/visual object layers — skip
    if (g[1] && knownWalkable.has(g[1])) {
      delete t.blocked;
      if (cdata && cdata[n] && cdata[n][y] && cdata[n][y][x]) delete cdata[n][y][x].b;
      fixed++;
    }
  }
  if (fixed > 0) {
    fs.writeFileSync(sp, JSON.stringify(sdata));
    if (cdata) fs.writeFileSync(cp, JSON.stringify(cdata));
  }
  return fixed;
}

// ─── Fix CANOPY: large g3 (>32px) + no g2 + blocked=1 → remove blocked ───────
// Tree canopies (g3 >= 64px) are always overhead decorations drawn over walkable
// ground. The player walks UNDER the canopy — only the trunk tile (g2 or small g3)
// should block. Source of truth: GRH width/height > 32px = multi-tile canopy.
function loadGrhs() {
  const p = path.join(__dirname, '../cliente/public/static/init/graficos.json');
  if (!fs.existsSync(p)) { console.error('graficos.json not found at', p); process.exit(1); }
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function fixCanopyBlocks(n, grhs) {
  const sp = path.join(SERVER_MAPS, 'mapa_'+n+'.json');
  const cp = path.join(CLIENT_MAPS, 'mapa_'+n+'.map');
  if (!fs.existsSync(sp)) return 0;

  const sdata = JSON.parse(fs.readFileSync(sp,'utf8'));
  const cdata = fs.existsSync(cp) ? JSON.parse(fs.readFileSync(cp,'utf8')) : null;
  const tiles = sdata[n];
  let fixed = 0;

  for (let y=1;y<=100;y++) {
    for (let x=1;x<=100;x++) {
      const t = tiles[y] && tiles[y][x];
      if (!t || !t.blocked || !t.graphics) continue;
      if (isBorder(x,y) || t.tileExit) continue;
      const g = t.graphics;
      // Only fix if: has g3, NO g2 (physical wall layer), blocked=1
      if (!g[3] || g[2]) continue;
      // g3 must be a large graphic (>32px = multi-tile canopy, can't be a single wall tile)
      const grh = grhs[g[3]];
      if (!grh || (grh.width <= 32 && grh.height <= 32)) continue;
      // Safe to unblock: large g3 canopy with no physical g2
      delete t.blocked;
      if (cdata && cdata[n] && cdata[n][y] && cdata[n][y][x]) delete cdata[n][y][x].b;
      fixed++;
    }
  }
  if (fixed > 0) {
    fs.writeFileSync(sp, JSON.stringify(sdata));
    if (cdata) fs.writeFileSync(cp, JSON.stringify(cdata));
  }
  return fixed;
}

// ─── ASCII grid ───────────────────────────────────────────────────────────────
function printGrid(tiles, typeASet, typeBSet) {
  console.log('\n  · walk  █ blocked  ≈ water  B border  ? missing-block  X suspect-false-block\n');
  for (let y=1;y<=100;y++) {
    let row = String(y).padStart(3)+'  ';
    for (let x=1;x<=100;x++) {
      const t = tiles[y] && tiles[y][x];
      const g = (t && t.graphics) || {};
      const k = x+','+y;
      if (isBorder(x,y))        row += 'B';
      else if (typeASet.has(k)) row += '?';
      else if (typeBSet.has(k)) row += 'X';
      else if (isWater(g[1]))   row += '\u2248';
      else if (t && t.blocked)  row += '\u2588';
      else                      row += '\u00b7';
    }
    console.log(row);
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────
const args      = process.argv.slice(2);
const doFix     = args.includes('--fix');
const doFixB    = args.includes('--fix-b');
const doFixAll  = args.includes('--fix-all');
const doFixCanopy = args.includes('--fix-canopy');
const showGrid  = args.includes('grid');
const singleN   = args.find(a => /^\d+$/.test(a));
const singleMap = singleN ? parseInt(singleN) : null;

console.log('Building cross-map G1 stats...');
const knownWalkable = buildG1Stats();
console.log('  Known walkable G1 IDs (appear walkable in >= 3 maps): '+knownWalkable.size+'\n');

if (doFixCanopy) {
  console.log('Fixing CANOPY blocks (large g3 graphic + no g2 + blocked=1 → unblock)...\n');
  const grhs = loadGrhs();
  let totalFixed = 0;
  const maps = singleMap ? [singleMap] : Array.from({length:290},(_,i)=>i+1);
  maps.forEach(n => {
    const fixed = fixCanopyBlocks(n, grhs);
    if (fixed > 0) { console.log('  Map '+String(n).padStart(3)+': removed '+fixed+' canopy false blocks'); totalFixed += fixed; }
  });
  console.log('\nTotal CANOPY fixed: '+totalFixed+' tiles');
  process.exit(0);
}

if (doFix || doFixAll) {
  console.log('Fixing TYPE A (missing blocks — layer3/4 exists but not blocked)...\n');
  let totalFixed = 0;
  const maps = singleMap ? [singleMap] : Array.from({length:290},(_,i)=>i+1);
  maps.forEach(n => {
    const fixed = fixMissingBlocks(n);
    if (fixed > 0) { console.log('  Map '+String(n).padStart(3)+': fixed '+fixed+' tiles'); totalFixed += fixed; }
  });
  console.log('\nTotal TYPE A fixed: '+totalFixed+' tiles\n');
  if (!doFixAll) { process.exit(0); }
}

if (doFixB || doFixAll) {
  console.log('Fixing TYPE B (false blocks — known-walkable g1 + blocked=1, no g2/g3/g4)...\n');
  let totalFixed = 0;
  const maps = singleMap ? [singleMap] : Array.from({length:290},(_,i)=>i+1);
  maps.forEach(n => {
    const fixed = fixFalseBlocks(n, knownWalkable);
    if (fixed > 0) { console.log('  Map '+String(n).padStart(3)+': removed '+fixed+' false blocks'); totalFixed += fixed; }
  });
  console.log('\nTotal TYPE B fixed: '+totalFixed+' tiles');
  process.exit(0);
}

if (singleMap) {
  const p = path.join(SERVER_MAPS, 'mapa_'+singleMap+'.json');
  if (!fs.existsSync(p)) { console.error('Map '+singleMap+' not found'); process.exit(1); }
  const tiles = JSON.parse(fs.readFileSync(p,'utf8'))[singleMap];
  const {typeA,typeB} = analyseMap(singleMap, tiles, knownWalkable);

  console.log('=== Map '+singleMap+' ===');
  console.log('TYPE A — missing blocks: '+typeA.length);
  typeA.forEach(t => console.log('  ('+t.x+','+t.y+')  g1:'+t.g1+'  g3:'+(t.g3||'—')+'  g4:'+(t.g4||'—')));
  console.log('TYPE B — suspect false blocks: '+typeB.length);
  typeB.slice(0,30).forEach(t => console.log('  ('+t.x+','+t.y+')  g1:'+t.g1));
  if (typeB.length > 30) console.log('  ... and '+(typeB.length-30)+' more');

  if (showGrid) printGrid(tiles, new Set(typeA.map(t=>t.x+','+t.y)), new Set(typeB.map(t=>t.x+','+t.y)));
  if (typeA.length > 0 || typeB.length > 0) {
    console.log('\n  Run with --fix    to fix TYPE A (add blocked where g3/g4 visible)');
    console.log('  Run with --fix-b  to fix TYPE B (remove false blocked on floor-only tiles)');
    console.log('  Run with --fix-all to fix both A and B');
  }

} else {
  console.log('Analysing all maps...\n');
  let totalA=0, totalB=0, mapsA=0, mapsB=0;
  const worstA=[], worstB=[];

  for (let n=1;n<=290;n++) {
    const p = path.join(SERVER_MAPS, 'mapa_'+n+'.json');
    if (!fs.existsSync(p)) continue;
    const tiles = JSON.parse(fs.readFileSync(p,'utf8'))[n];
    const {typeA,typeB} = analyseMap(n, tiles, knownWalkable);
    totalA += typeA.length; totalB += typeB.length;
    if (typeA.length > 0) { mapsA++; worstA.push({n,c:typeA.length}); }
    if (typeB.length > 0) { mapsB++; worstB.push({n,c:typeB.length}); }
  }

  console.log('══════════════════════════════════════════════════');
  console.log('TYPE A — missing blocks (object graphic, not blocked)');
  console.log('  Total: '+totalA+' tiles across '+mapsA+' maps');
  worstA.sort((a,b)=>b.c-a.c).slice(0,10).forEach(r => console.log('  Map '+String(r.n).padStart(3)+': '+r.c+' tiles'));

  console.log('');
  console.log('TYPE B — suspect false blocks (walkable g1 + blocked=1, no obj)');
  console.log('  Total: '+totalB+' tiles across '+mapsB+' maps');
  worstB.sort((a,b)=>b.c-a.c).slice(0,10).forEach(r => console.log('  Map '+String(r.n).padStart(3)+': '+r.c+' tiles'));

  console.log('\n══════════════════════════════════════════════════');
  console.log('Commands:');
  console.log('  node test-walkability.js <n>          → verbose map N');
  console.log('  node test-walkability.js <n> grid     → ASCII grid');
  console.log('  node test-walkability.js --fix        → fix TYPE A (add missing blocks)');
  console.log('  node test-walkability.js --fix-b      → fix TYPE B (remove false blocks)');
  console.log('  node test-walkability.js --fix-all    → fix both A and B');
  console.log('  node test-walkability.js <n> --fix-b  → fix TYPE B for single map');
}
