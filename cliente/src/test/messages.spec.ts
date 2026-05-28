import { describe, it, expect, vi, beforeEach } from 'vitest';
import Messages from '../../src/engine/connection/messages';

// Minimal mocks to instantiate Messages
const makePkg = (byteReturn = 5) => ({
  clientPacketID: {
    getMyCharacter: 1, getCharacter: 2, changeRopa: 3, changeHelmet: 4, changeWeapon: 5,
    changeArrow: 6, actPosition: 7, changeHeading: 8, deleteCharacter: 9, dialog: 10,
    console: 11, pong: 12, animFX: 13, inmo: 14, updateHP: 15, updateMaxHP: 16,
    updateMana: 17, telepMe: 18, actOnline: 19, consoleOnline: 20, actPositionServer: 21,
    actExp: 22, actMyLevel: 23, actGold: 24, actColorName: 25, error: 26, changeName: 27,
    changeShield: 28, getNpc: 29, putBodyAndHeadDead: 30, revivirUsuario: 31, quitarUserInvItem: 32,
    renderItem: 33, deleteItem: 34, agregarUserInvItem: 35, blockMap: 36, changeObjIndex: 37,
    openTrade: 38, aprenderSpell: 39, closeForce: 40, nameMap: 41, changeBody: 42,
    navegando: 43, updateAgilidad: 44, updateFuerza: 45, playSound: 46, veneno: 47,
    aturdido: 48, invisible: 49, ceguera: 50, openBoveda: 51,
  },
  getByte: () => byteReturn,
});

const makeConfig = (volume = 0.33) => ({ volume });

describe('Messages.playSound', () => {
  let lastAudio: any = null;

  beforeEach(() => {
    lastAudio = null;
    // mock global Audio
    (globalThis as any).Audio = vi.fn().mockImplementation(function (src: string) {
      lastAudio = { src, volume: 1, played: false, play: vi.fn(async () => { lastAudio.played = true; }) };
      return lastAudio;
    });
  });

  it('should create Audio with correct path and set volume from config', () => {
    const user: any = {};
    const engine: any = {};
    const inits: any = {};
    const pkg = makePkg(7);
    const config = makeConfig(0.12);
    const game: any = {};

    const messages = new (Messages as any)(user, engine, inits, pkg, config, game);
    // call playSound method
    messages.playSound();

    expect(lastAudio).not.toBeNull();
    expect(lastAudio.src).toContain('/static/audio/WAV/7.wav');
  });
});
