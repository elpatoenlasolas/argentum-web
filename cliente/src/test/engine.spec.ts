import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Engine } from '../../src/engine/engine';

// Minimal mocks for Engine constructor
const makeInits = () => ({
  mapData: { 1: Array.from({ length: 101 }, () => Array.from({ length: 101 }, () => ({ id: 0 }))) },
  mapa: { 1: Array.from({ length: 101 }, () => Array.from({ length: 101 }, () => ({ }))) },
  createMapData: (n: number) => {},
});

const makeUser = (id = 123) => ({ id, addtoUserPos: { x: 0, y: 0 }, moving: false });
const makePkg = () => ({ serverPacketID: { position: 1 }, setPackageID: () => {}, writeByte: () => {}, dataSend: () => new ArrayBuffer(0) });
const makeConfig = (volume = 0.22) => ({
  direcciones: { up: 1, down: 2, right: 3, left: 4 },
  mapNumber: 1,
  volume,
  ws: { send: () => {} },
});
const makeGame = () => ({});

describe('Engine step audio', () => {
  let lastAudio: any = null;

  beforeEach(() => {
    lastAudio = null;
    (globalThis as any).Audio = vi.fn().mockImplementation(function (src: string) {
      lastAudio = { src, volume: 1, played: false, play: vi.fn(async () => { lastAudio.played = true; }) };
      return lastAudio;
    });
  });

  it('sets stepAudio src and volume when moving by head', () => {
    const inits = makeInits();
    const user: any = makeUser(5);
    const pkg = makePkg();
    const config: any = makeConfig(0.42);
    const game = makeGame();

    // create dummy canvases
    const refCanvas: any = {
      background: document.createElement('canvas'),
      techos: document.createElement('canvas'),
      foreground: document.createElement('canvas'),
      items: document.createElement('canvas'),
      textos: document.createElement('canvas'),
    };

    const engine = new Engine(inits as any, user as any, pkg as any, config as any, game as any, refCanvas as any);

    // prepare personaje with same id as user so branch triggers
    engine.personajes[5] = { id: 5, pos: { x: 10, y: 10 }, moveOffsetX: 0, moveOffsetY: 0, muerto: false };

    // call moveCharByHead with heading right (3)
    engine.moveCharByHead(5, config.direcciones.right, true);

    expect(lastAudio).not.toBeNull();
    expect(lastAudio.src).toMatch(/\/static\/audio\/WAV\/(23|24)\.wav/);
    expect(lastAudio.volume).toBeCloseTo(0.42);
    expect(lastAudio.play).toHaveBeenCalled();
  });
});
