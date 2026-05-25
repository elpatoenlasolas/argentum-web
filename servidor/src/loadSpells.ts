/**
 * loadSpells.ts — Carga hechizos desde JSON
 * Migrado desde loadSpells.js
 */
import { vars } from './vars';
import jsonSpells from './jsons/spells.json';

export class LoadSpells {
  async initialize(): Promise<void> {
    await this.load();
    console.log('Spells Cargados.');
  }

  private load(): Promise<void> {
    return new Promise((resolve) => {
      vars.datSpell = jsonSpells as Record<string, unknown>;
      resolve();
    });
  }
}
