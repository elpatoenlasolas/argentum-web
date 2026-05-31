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
if (!manifest.shards || !Array.isArray(manifest.shards) || manifest.shards.length === 0) {
  fail('manifest.shards is empty or invalid');
}

for (const shard of manifest.shards) {
  const p = path.join(__dirname, '..', 'cliente', 'public', 'static', 'mapas', shard);
  if (!fs.existsSync(p)) {
    fail(`shard file missing: ${shard}`);
  }
}

console.log('check-manifest: OK — all shards present');
process.exit(0);
