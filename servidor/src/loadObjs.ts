/**
 * loadObjs.ts — Carga objetos desde JSON
 * Migrado desde loadObjs.js
 */
import { vars } from './vars';
import jsonObjs from './jsons/objs.json';

export class LoadObjs {
  async initialize(): Promise<void> {
    await this.load();
    console.log('Objs Cargados.');
  }

  private load(): Promise<void> {
    return new Promise((resolve) => {
      vars.datObj = jsonObjs as Record<string, unknown>;
      resolve();
    });
  }
}
