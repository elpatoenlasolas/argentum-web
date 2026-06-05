#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

(async function main(){
  try {
    const repoRoot = path.join(__dirname, '..');
    const srcMaps = path.join(__dirname, 'mapas');
    const destMaps = path.join(repoRoot, 'cliente', 'public', 'static', 'mapas');
    ensureDir(destMaps);

    if (!fs.existsSync(srcMaps)) {
      console.warn('No hay carpeta "mapas" en el servidor. Nothing to copy.');
      process.exit(0);
    }

    const files = fs.readdirSync(srcMaps);
    for (const f of files) {
      if (!f.startsWith('mapa_')) continue;
      const src = path.join(srcMaps, f);
      const match = f.match(/mapa_(\d+)\./);
      if (!match) continue;
      const mapNum = match[1];
      const destName = `mapa_${mapNum}.map`;
      const dest = path.join(destMaps, destName);
      try {
        const content = fs.readFileSync(src, 'utf8');
        let write = true;
        if (fs.existsSync(dest)) {
          const existing = fs.readFileSync(dest, 'utf8');
          if (existing === content) write = false;
        }
        if (write) {
          fs.writeFileSync(dest, content);
          console.log('copied', src, '->', dest);
        } else {
          console.log('skipped (identical)', dest);
        }
      } catch (e) {
        console.error('failed copying', src, e);
      }
    }

    // Also ensure at least an all-maps-manifest.json exists (optional): list shards none
    const manifestPath = path.join(destMaps, 'all-maps-manifest.json');
    if (!fs.existsSync(manifestPath)) {
      fs.writeFileSync(manifestPath, JSON.stringify({ shards: [] }, null, 2));
    }

    console.log('build-maps finished');
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
})();
