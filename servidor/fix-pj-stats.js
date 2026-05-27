/**
 * Script one-shot para resetear los stats base del personaje 'Pato'.
 * Los valores de agilidad quedaron corruptos por un bug donde los buffs de pociones
 * se guardaban al DB si el servidor se reiniciaba antes de que expirara el timer.
 *
 * Uso: MONGO_URL=<url> node fix-pato-stats.js
 * O simplemente: node fix-pato-stats.js  (usa mongodb://localhost:27017/aoweb por defecto)
 *
 * Opciones:
 *   --dry-run   Solo imprime lo que haría sin modificar nada
 *   --name=XXX  Cambiar el nombre del personaje a resetear (default: Pato)
 */

import mongoose from 'mongoose';

const MONGO_URL = process.env.MONGO_URL ?? 'mongodb+srv://aoweb_user:Enlasolas10!@aoweb.gmehlvk.mongodb.net/aoweb';
const dryRun    = process.argv.includes('--dry-run');
const nameArg   = process.argv.find(a => a.startsWith('--name='));
const charName  = nameArg ? nameArg.split('=')[1] : 'obitto';

// Stats base por raza (igual que controllers.ts)
const razaStats = {
  1: { fuerza: 19, agilidad: 19, inteligencia: 19, constitucion: 20, carisma: 18 },
  2: { fuerza: 18, agilidad: 20, inteligencia: 20, constitucion: 19, carisma: 20 },
  3: { fuerza: 20, agilidad: 19, inteligencia: 19, constitucion: 19, carisma: 15 },
  4: { fuerza: 21, agilidad: 18, inteligencia: 15, constitucion: 21, carisma: 16 },
  5: { fuerza: 16, agilidad: 21, inteligencia: 22, constitucion: 18, carisma: 21 },
};
const claseModifiers = {
  1:  { fuerza: -4, agilidad: -2, inteligencia: +5, constitucion: -3, carisma: -1 },
  2:  { fuerza: -2, agilidad: -2, inteligencia: +3, constitucion:  0, carisma: +3 },
  3:  { fuerza: +3, agilidad:  0, inteligencia: -5, constitucion: +3, carisma: -2 },
  4:  { fuerza: +1, agilidad: +3, inteligencia: -2, constitucion: -2, carisma: -2 },
  5:  { fuerza: -1, agilidad: +4, inteligencia: -1, constitucion: -2, carisma: -1 },
  6:  { fuerza: -2, agilidad: +1, inteligencia: +1, constitucion: -2, carisma: +4 },
  7:  { fuerza: -2, agilidad:  0, inteligencia: +2, constitucion: -1, carisma: +2 },
  8:  { fuerza: +2, agilidad: -1, inteligencia: -1, constitucion: +2, carisma: +2 },
  9:  { fuerza:  0, agilidad: +3, inteligencia: -1, constitucion: -1, carisma: -1 },
  10: { fuerza: +1, agilidad:  0, inteligencia: -1, constitucion: +1, carisma:  0 },
  11: { fuerza: +2, agilidad: +2, inteligencia: -2, constitucion: +1, carisma: -1 },
};

const CharacterSchema = new mongoose.Schema({}, { strict: false });
const Character = mongoose.models.characters ?? mongoose.model('characters', CharacterSchema);

async function main() {
  console.log(`Conectando a ${MONGO_URL}...`);
  await mongoose.connect(MONGO_URL);
  console.log('Conectado.\n');

  const char = await Character.findOne({ name: charName }).lean();
  if (!char) {
    console.error(`ERROR: Personaje '${charName}' no encontrado.`);
    process.exit(1);
  }

  console.log(`Personaje encontrado: ${char.name}`);
  console.log(`  Raza: ${char.idRaza}  |  Clase: ${char.idClase}`);
  console.log(`  attrFuerza actual:   ${char.attrFuerza}`);
  console.log(`  attrAgilidad actual: ${char.attrAgilidad}`);

  const raza  = razaStats[char.idRaza]      ?? razaStats[1];
  const clase = claseModifiers[char.idClase] ?? claseModifiers[3];

  const baseStats = {
    attrFuerza:       Math.max(8, raza.fuerza       + clase.fuerza),
    attrAgilidad:     Math.max(8, raza.agilidad     + clase.agilidad),
    attrInteligencia: Math.max(8, raza.inteligencia + clase.inteligencia),
    attrConstitucion: Math.max(8, raza.constitucion + clase.constitucion),
    attrCarisma:      Math.max(5, raza.carisma      + clase.carisma),
  };

  console.log('\nStats base calculados para esta raza/clase:');
  Object.entries(baseStats).forEach(([k, v]) => console.log(`  ${k}: ${v}`));

  if (dryRun) {
    console.log('\n[DRY RUN] No se realizaron cambios.');
    await mongoose.disconnect();
    return;
  }

  await Character.updateOne({ name: charName }, { $set: baseStats });
  console.log(`\n✓ Stats de '${charName}' reseteados correctamente.`);
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
