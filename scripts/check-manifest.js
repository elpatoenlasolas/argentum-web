const fs = require('fs');
const path = require('path');

const manifestPath = path.join(__dirname, '..', 'cliente', 'public', 'static', 'mapas', 'all-maps-manifest.json');

function fail(msg) {
  console.error('check-manifest:', msg);
  process.exit(1);
}

if (!fs.existsSync(manifestPath)) {
  fail(`manifest not found at ${manifestPath}`);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (!manifest.shards || !Array.isArray(manifest.shards)) {
  fail('manifest.shards is missing or not an array');
}

// If shards array is empty, it means we're using individual .map files (not sharded)
if (manifest.shards.length === 0) {
  console.log('check-manifest: OK — no shards (using individual .map files)');
  process.exit(0);
}

for (const shard of manifest.shards) {
  const p = path.join(__dirname, '..', 'cliente', 'public', 'static', 'mapas', shard);
  if (!fs.existsSync(p)) {
    fail(`shard file missing: ${shard}`);
  }
}

console.log('check-manifest: OK — all shards present');
process.exit(0);
