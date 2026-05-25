export { Engine } from './engine';
export type { RefCanvas } from './engine';
export { Inits } from './inits';
export { User } from './user';
export type { EngineConfig } from './config';
export { Game } from './game';
export { General } from './general';
export { RenderCharacters } from './renderCharacters';
export { Package } from './connection/package';
export { Messages } from './connection/messages';
export { Connection } from './connection/connection';
export type { Personaje, GrhFrame, MapTile, MapDataCell, BodyData, CascoData, ObjData, FxData, EngineItemSlot, EngineSpellSlot } from './types';

import { Engine } from './engine';
import { Inits } from './inits';
import { User } from './user';
import engineConfig from './config';
import type { EngineConfig } from './config';
import { Game } from './game';
import { General } from './general';
import { Package } from './connection/package';
import { Messages } from './connection/messages';
import { Connection } from './connection/connection';
import type { RefCanvas } from './engine';

export interface EngineInstances {
  engine: Engine;
  inits: Inits;
  user: User;
  game: Game;
  general: General;
  pkg: Package;
  messages: Messages;
  connection: Connection;
  config: EngineConfig;
}

export function createEngine(refCanvas: RefCanvas): EngineInstances {
  const inits = new Inits();
  const user = new User();
  const pkg = new Package();
  const game = new Game(inits, user, pkg, engineConfig);
  const engine = new Engine(inits, user, pkg, engineConfig, game, refCanvas);
  const general = new General(pkg, engineConfig);
  const messages = new Messages(user, engine, inits, pkg, engineConfig, game);
  const connection = new Connection(messages, pkg, game, engine, user, engineConfig);

  return { engine, inits, user, game, general, pkg, messages, connection, config: engineConfig };
}
