/**
 * loadObjs.ts — Carga objetos desde JSON
 * Migrado desde loadObjs.js
 */
import { vars } from './vars';
import jsonObjs from './jsons/objs.json';
import jsonObjsOverride from './jsons/objs.override.json';

export class LoadObjs {
  async initialize(): Promise<void> {
    await this.load();
    console.log('Objs Cargados.');
  }

  private load(): Promise<void> {
    return new Promise((resolve) => {
      // Merge overrides into the loaded objs JSON (preserve existing fields)
      const merged: Record<string, any> = { ...jsonObjs } as Record<string, any>;
      try {
        const overrides = jsonObjsOverride as Record<string, any>;
        Object.keys(overrides).forEach(k => {
          if (merged[k]) merged[k] = { ...merged[k], ...overrides[k] };
          else merged[k] = overrides[k];
        });
      } catch (err) { /* ignore if override absent or malformed */ }
      vars.datObj = merged as Record<string, unknown>;
      resolve();
    });
  }
}
