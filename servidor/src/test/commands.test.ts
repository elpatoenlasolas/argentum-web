/**
 * commands.test.ts
 * Cubre todos los comandos de chat: existentes y nuevos comandos GM.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// ── Mocks ────────────────────────────────────────────────────────────────────

const { mockVars, mockGame, mockHandleProtocol } = vi.hoisted(() => {
  const mockVars = {
    personajes: {} as Record<string, any>,
    clients: {} as Record<string, any>,
    mapa: {} as Record<number, any>,
    usuariosOnline: 5,
    dobleExp: false,
    dobleGold: false,
    salirTimers: {} as Record<string, any>,
    textMaxLength: 200,
  };

  const mockGame = {
    existPjOrClose: vi.fn(() => true),
    checkUserLevel: vi.fn(),
    accionMeditar: vi.fn(),
    worldSave: vi.fn(async () => {}),
    telep: vi.fn(),
    closeForce: vi.fn(),
    putItemToInv: vi.fn(),
    revivirUsuario: vi.fn(),
    putBodyAndHeadDead: vi.fn(),
    getName: vi.fn(() => 'TestPlayer'),
    loopArea: vi.fn(),
    getFreeSpace: vi.fn(() => ({ x: 50, y: 50 })),
  };

  const mockHandleProtocol = {
    console: vi.fn(),
    consoleToAll: vi.fn(),
    actGold: vi.fn(),
    actExp: vi.fn(),
    error: vi.fn(),
    invisible: vi.fn(),
    revivirUsuario: vi.fn(),
    putBodyAndHeadDead: vi.fn(),
    updateHP: vi.fn(),
    dialog: vi.fn(),
  };

  return { mockVars, mockGame, mockHandleProtocol };
});

vi.mock('../vars', () => ({ vars: mockVars }));
vi.mock('../game', () => ({ default: mockGame, ...mockGame }));
vi.mock('../handleProtocol', () => ({ default: mockHandleProtocol, ...mockHandleProtocol }));
vi.mock('../functions', () => ({ dumpError: vi.fn() }));
vi.mock('../loadNpcs', () => ({ spawnNpcAt: vi.fn() }));

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeWs(id = 'ws_gm') {
  return { id, _socket: { remoteAddress: '1.2.3.4' } };
}

function makePj(overrides: Record<string, any> = {}) {
  return {
    privileges: 1,
    gold: 0,
    exp: 0,
    hp: 100,
    maxHp: 100,
    map: 1,
    pos: { x: 50, y: 50 },
    nameCharacter: 'GmPlayer',
    muted: new Date(0),
    invisible: 0,
    dead: 0,
    inv: {},
    ...overrides,
  };
}

function makeTargetPj(overrides: Record<string, any> = {}) {
  return {
    privileges: 0,
    gold: 100,
    exp: 0,
    hp: 100,
    maxHp: 100,
    map: 2,
    pos: { x: 30, y: 40 },
    nameCharacter: 'Victima',
    muted: new Date(0),
    invisible: 0,
    dead: 0,
    inv: {},
    ...overrides,
  };
}

async function cmd(command: object, msg: string) {
  return (command as any).msg(msg, makeWs());
}

async function cmdWs(command: object, msg: string, ws: any) {
  return (command as any).msg(msg, ws);
}

// ── Setup ─────────────────────────────────────────────────────────────────────

let command: any;

beforeEach(async () => {
  vi.clearAllMocks();
  mockVars.personajes = {};
  mockVars.clients = {};
  mockVars.mapa = { 1: {}, 2: {}, 34: {} };
  mockVars.usuariosOnline = 5;
  mockVars.dobleExp = false;
  mockVars.dobleGold = false;
  mockVars.salirTimers = {};
  mockGame.existPjOrClose.mockReturnValue(true);
  // Re-import command fresh (module is cached but mocks are reset)
  command = (await import('../commands')).default ?? require('../commands');
});

// ── Existing commands ─────────────────────────────────────────────────────────

describe('/online', () => {
  it('muestra la cantidad de usuarios online a cualquier jugador', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 0 });
    await cmdWs(command, '/online', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('5'), expect.any(String), 0, 0, ws
    );
  });
});

describe('/darexp', () => {
  it('añade exp solo si el jugador tiene privilegios 1', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1, exp: 0 });
    await cmdWs(command, '/darexp', ws);
    expect(mockGame.checkUserLevel).toHaveBeenCalledWith(ws.id);
    expect(mockVars.personajes[ws.id].exp).toBeGreaterThan(0);
  });

  it('no actúa si el privilegio no es 1', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 2 });
    await cmdWs(command, '/darexp', ws);
    expect(mockGame.checkUserLevel).not.toHaveBeenCalled();
  });
});

describe('/daroro', () => {
  it('añade oro al GM y actualiza al cliente', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1, gold: 0 });
    mockVars.clients[ws.id] = ws;
    await cmdWs(command, '/daroro', ws);
    expect(mockVars.personajes[ws.id].gold).toBeGreaterThan(0);
    expect(mockHandleProtocol.actGold).toHaveBeenCalledWith(
      mockVars.personajes[ws.id].gold, ws
    );
  });

  it('no actúa si privilegio != 1', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 2 });
    await cmdWs(command, '/daroro', ws);
    expect(mockHandleProtocol.actGold).not.toHaveBeenCalled();
  });
});

describe('/meditar', () => {
  it('llama game.accionMeditar para cualquier jugador', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 0 });
    await cmdWs(command, '/meditar', ws);
    expect(mockGame.accionMeditar).toHaveBeenCalledWith(ws.id);
  });
});

describe('/dobleexp', () => {
  it('activa dobleExp y notifica a todos', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.dobleExp = false;
    await cmdWs(command, '/dobleexp', ws);
    expect(mockVars.dobleExp).toBe(true);
    expect(mockHandleProtocol.consoleToAll).toHaveBeenCalledWith(
      expect.stringContaining('doble'), expect.any(String), 0, 0
    );
  });

  it('desactiva dobleExp si ya estaba activo', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.dobleExp = true;
    await cmdWs(command, '/dobleexp', ws);
    expect(mockVars.dobleExp).toBe(false);
  });

  it('no actúa si privilegio != 1', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 2 });
    await cmdWs(command, '/dobleexp', ws);
    expect(mockHandleProtocol.consoleToAll).not.toHaveBeenCalled();
  });
});

describe('/dobleoro', () => {
  it('activa dobleGold', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.dobleGold = false;
    await cmdWs(command, '/dobleoro', ws);
    expect(mockVars.dobleGold).toBe(true);
  });

  it('desactiva dobleGold si ya estaba activo', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.dobleGold = true;
    await cmdWs(command, '/dobleoro', ws);
    expect(mockVars.dobleGold).toBe(false);
  });
});

describe('/telepme', () => {
  it('teleporta al GM al mapa@x@y indicado', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/telepme 1@10@20', ws);
    expect(mockGame.telep).toHaveBeenCalledWith(ws, 1, 10, 20);
  });

  it('envía error de sintaxis si el argumento es inválido', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/telepme abc', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('Sintaxis'), '#FF4444', 0, 0, ws
    );
    expect(mockGame.telep).not.toHaveBeenCalled();
  });

  it('envía error si el mapa no existe', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/telepme 999@50@50', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('999'), '#FF4444', 0, 0, ws
    );
  });

  it('no actúa si privilegio != 1', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 2 });
    await cmdWs(command, '/telepme 1@50@50', ws);
    expect(mockGame.telep).not.toHaveBeenCalled();
  });
});

describe('/telep', () => {
  it('teleporta al GM dentro del mapa actual', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1, map: 2 });
    await cmdWs(command, '/telep 30@40', ws);
    expect(mockGame.telep).toHaveBeenCalledWith(ws, 2, 30, 40);
  });

  it('envía error si las coordenadas son inválidas', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/telep abc', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('Sintaxis'), '#FF4444', 0, 0, ws
    );
  });
});

describe('/worldsave', () => {
  it('llama worldSave si el privilegio es 1', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/worldsave', ws);
    expect(mockGame.worldSave).toHaveBeenCalled();
    expect(mockHandleProtocol.consoleToAll).toHaveBeenCalledWith(
      expect.stringContaining('Guardando'), expect.any(String), 0, 0
    );
  });

  it('no actúa si privilegio != 1', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 2 });
    await cmdWs(command, '/worldsave', ws);
    expect(mockGame.worldSave).not.toHaveBeenCalled();
  });
});

describe('/kick', () => {
  it('envía error al cliente kickeado', async () => {
    const ws = makeWs('gm_id');
    const targetWs = makeWs('target_id');
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Jugador' });
    mockVars.clients[targetWs.id] = targetWs;
    await cmdWs(command, '/kick Jugador', ws);
    expect(mockHandleProtocol.error).toHaveBeenCalledWith(
      expect.stringContaining('expulsado'), targetWs
    );
  });

  it('no actúa si el privilegio es 0', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 0 });
    await cmdWs(command, '/kick Alguien', ws);
    expect(mockHandleProtocol.error).not.toHaveBeenCalled();
  });
});

describe('/global', () => {
  it('envía mensaje global con prefijo [Servidor]', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/global Hola a todos', ws);
    expect(mockHandleProtocol.consoleToAll).toHaveBeenCalledWith(
      '[Servidor] Hola a todos', '#E69500', 0, 0
    );
  });

  it('funciona también con privilegio 2', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 2 });
    await cmdWs(command, '/global Test', ws);
    expect(mockHandleProtocol.consoleToAll).toHaveBeenCalled();
  });
});

describe('/banip', () => {
  it('muestra la IP del usuario y envía error al cliente', async () => {
    const ws = makeWs('gm_id');
    const targetWs = makeWs('target_id');
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Hacker' });
    mockVars.clients[targetWs.id] = targetWs;
    await cmdWs(command, '/banip Hacker', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('IP'), '#E69500', 0, 0, ws
    );
    expect(mockHandleProtocol.error).toHaveBeenCalledWith(
      expect.stringContaining('baneado'), targetWs
    );
  });

  it('no actúa si privilegio != 1', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 2 });
    await cmdWs(command, '/banip Alguien', ws);
    expect(mockHandleProtocol.error).not.toHaveBeenCalled();
  });
});

// ── Nuevos comandos GM ────────────────────────────────────────────────────────

describe('/ira', () => {
  it('teleporta al GM a la posición del jugador objetivo', async () => {
    const ws = makeWs('gm_id');
    const targetWs = makeWs('target_id');
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Jugador', map: 5, pos: { x: 20, y: 25 } });
    mockVars.clients[targetWs.id] = targetWs;
    await cmdWs(command, '/ira Jugador', ws);
    expect(mockGame.telep).toHaveBeenCalledWith(ws, 5, 20, 25);
  });

  it('no teleporta a jugadores desconectados', async () => {
    const ws = makeWs('gm_id');
    const targetWs = makeWs('target_id');
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Jugador', connected: false });
    await cmdWs(command, '/ira Jugador', ws);
    expect(mockGame.telep).not.toHaveBeenCalled();
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('no encontrado'), '#FF4444', 0, 0, ws
    );
  });

  it('avisa si el jugador no existe', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/ira Fantasma', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('no encontrado'), '#FF4444', 0, 0, ws
    );
  });

  it('no actúa si el privilegio es 0', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 0 });
    await cmdWs(command, '/ira Alguien', ws);
    expect(mockGame.telep).not.toHaveBeenCalled();
  });
});

describe('/summon', () => {
  it('teleporta al objetivo a la posición del GM', async () => {
    const ws = makeWs('gm_id');
    const targetWs = makeWs('target_id');
    mockVars.personajes[ws.id] = makePj({ privileges: 1, map: 3, pos: { x: 10, y: 15 } });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Jugador' });
    mockVars.clients[targetWs.id] = targetWs;
    await cmdWs(command, '/summon Jugador', ws);
    expect(mockGame.telep).toHaveBeenCalledWith(targetWs, 3, 10, 15);
  });

  it('avisa si el jugador no existe', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/summon Fantasma', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('no encontrado'), '#FF4444', 0, 0, ws
    );
  });

  it('no actúa si privilegio es 0', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 0 });
    await cmdWs(command, '/summon Alguien', ws);
    expect(mockGame.telep).not.toHaveBeenCalled();
  });
});

describe('/where', () => {
  it('informa al GM del mapa y coordenadas del jugador', async () => {
    const ws = makeWs('gm_id');
    const targetWs = makeWs('target_id');
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Jugador', map: 7, pos: { x: 33, y: 44 } });
    await cmdWs(command, '/where Jugador', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringMatching(/Mapa.*7|7.*X.*33|33.*Y.*44/), expect.any(String), 0, 0, ws
    );
  });

  it('avisa si el jugador no existe', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/where Fantasma', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('no encontrado'), '#FF4444', 0, 0, ws
    );
  });

  it('no actúa si privilegio es 0', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 0 });
    await cmdWs(command, '/where Alguien', ws);
    expect(mockHandleProtocol.console).not.toHaveBeenCalled();
  });
});

describe('/ip', () => {
  it('muestra la IP del jugador objetivo al GM', async () => {
    const ws = makeWs('gm_id');
    const targetWs = { id: 'target_id', _socket: { remoteAddress: '9.8.7.6' } };
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Jugador' });
    mockVars.clients[targetWs.id] = targetWs;
    await cmdWs(command, '/ip Jugador', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('9.8.7.6'), expect.any(String), 0, 0, ws
    );
  });

  it('solo funciona para privilegio 1', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 2 });
    await cmdWs(command, '/ip Alguien', ws);
    expect(mockHandleProtocol.console).not.toHaveBeenCalled();
  });
});

describe('/revive', () => {
  it('revive al jugador objetivo', async () => {
    const ws = makeWs('gm_id');
    const targetWs = makeWs('target_id');
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Muerto', dead: 1 });
    mockVars.clients[targetWs.id] = targetWs;
    await cmdWs(command, '/revive Muerto', ws);
    expect(mockGame.revivirUsuario).toHaveBeenCalledWith(targetWs.id);
  });

  it('avisa si el jugador no existe', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/revive Fantasma', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('no encontrado'), '#FF4444', 0, 0, ws
    );
  });

  it('no actúa si privilegio es 0', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 0 });
    await cmdWs(command, '/revive Alguien', ws);
    expect(mockGame.revivirUsuario).not.toHaveBeenCalled();
  });
});

describe('/kill', () => {
  it('mata al jugador objetivo', async () => {
    const ws = makeWs('gm_id');
    const targetWs = makeWs('target_id');
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Victima', hp: 100 });
    mockVars.clients[targetWs.id] = targetWs;
    await cmdWs(command, '/kill Victima', ws);
    expect(mockGame.putBodyAndHeadDead).toHaveBeenCalledWith(targetWs.id);
  });

  it('avisa si el jugador no existe', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/kill Fantasma', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('no encontrado'), '#FF4444', 0, 0, ws
    );
  });

  it('no actúa si privilegio es 0', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 0 });
    await cmdWs(command, '/kill Alguien', ws);
    expect(mockGame.putBodyAndHeadDead).not.toHaveBeenCalled();
  });
});

describe('/jail', () => {
  it('teleporta al jugador al mapa de prisión', async () => {
    const ws = makeWs('gm_id');
    const targetWs = makeWs('target_id');
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Criminal' });
    mockVars.clients[targetWs.id] = targetWs;
    await cmdWs(command, '/jail Criminal', ws);
    expect(mockGame.telep).toHaveBeenCalledWith(
      targetWs, expect.any(Number), expect.any(Number), expect.any(Number)
    );
  });

  it('avisa si el jugador no existe', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/jail Fantasma', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('no encontrado'), '#FF4444', 0, 0, ws
    );
  });
});

describe('/mute', () => {
  it('mutea al jugador objetivo', async () => {
    const ws = makeWs('gm_id');
    const targetWs = makeWs('target_id');
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Spam', muted: new Date(0) });
    await cmdWs(command, '/mute Spam', ws);
    expect(mockVars.personajes[targetWs.id].muted.getTime()).toBeGreaterThan(Date.now());
  });

  it('avisa si el jugador no existe', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/mute Fantasma', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('no encontrado'), '#FF4444', 0, 0, ws
    );
  });

  it('no actúa si privilegio es 0', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 0 });
    await cmdWs(command, '/mute Alguien', ws);
    expect(mockHandleProtocol.console).not.toHaveBeenCalled();
  });
});

describe('/unmute', () => {
  it('desmutea al jugador objetivo', async () => {
    const ws = makeWs('gm_id');
    const targetWs = makeWs('target_id');
    const futuro = new Date(Date.now() + 9999999);
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Spam', muted: futuro });
    await cmdWs(command, '/unmute Spam', ws);
    expect(mockVars.personajes[targetWs.id].muted.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('avisa si el jugador no existe', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/unmute Fantasma', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('no encontrado'), '#FF4444', 0, 0, ws
    );
  });
});

describe('/ban', () => {
  it('envía error al cliente baneado', async () => {
    const ws = makeWs('gm_id');
    const targetWs = makeWs('target_id');
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Malicioso' });
    mockVars.clients[targetWs.id] = targetWs;
    await cmdWs(command, '/ban Malicioso', ws);
    expect(mockHandleProtocol.error).toHaveBeenCalledWith(
      expect.stringContaining('baneado'), targetWs
    );
  });

  it('solo funciona para privilegio 1', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 2 });
    await cmdWs(command, '/ban Alguien', ws);
    expect(mockHandleProtocol.error).not.toHaveBeenCalled();
  });
});

describe('/gmsg', () => {
  it('envía mensaje global con prefijo [GM]', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/gmsg Atención jugadores', ws);
    expect(mockHandleProtocol.consoleToAll).toHaveBeenCalledWith(
      expect.stringContaining('[GM]'), expect.any(String), expect.any(Number), expect.any(Number)
    );
  });

  it('funciona con privilegio 2', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 2 });
    await cmdWs(command, '/gmsg Test', ws);
    expect(mockHandleProtocol.consoleToAll).toHaveBeenCalled();
  });

  it('no envía si el mensaje está vacío', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/gmsg   ', ws);
    expect(mockHandleProtocol.consoleToAll).not.toHaveBeenCalled();
  });

  it('no actúa si privilegio es 0', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 0 });
    await cmdWs(command, '/gmsg Test', ws);
    expect(mockHandleProtocol.consoleToAll).not.toHaveBeenCalled();
  });
});

describe('/alert', () => {
  it('envía alerta a todos los jugadores', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/alert Servidor reiniciando', ws);
    expect(mockHandleProtocol.consoleToAll).toHaveBeenCalledWith(
      expect.stringContaining('Servidor reiniciando'), expect.any(String), expect.any(Number), expect.any(Number)
    );
  });

  it('no envía si el mensaje está vacío', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/alert   ', ws);
    expect(mockHandleProtocol.consoleToAll).not.toHaveBeenCalled();
  });
});

describe('/invisible', () => {
  it('activa la invisibilidad del GM', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1, invisible: 0 });
    await cmdWs(command, '/invisible', ws);
    expect(mockVars.personajes[ws.id].invisible).toBe(1);
    expect(mockHandleProtocol.invisible).toHaveBeenCalledWith(1, ws);
  });

  it('no actúa si privilegio es 0', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 0 });
    await cmdWs(command, '/invisible', ws);
    expect(mockHandleProtocol.invisible).not.toHaveBeenCalled();
  });
});

describe('/visible', () => {
  it('desactiva la invisibilidad del GM', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1, invisible: 1 });
    await cmdWs(command, '/visible', ws);
    expect(mockVars.personajes[ws.id].invisible).toBe(0);
    expect(mockHandleProtocol.invisible).toHaveBeenCalledWith(0, ws);
  });

  it('no actúa si privilegio es 0', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 0 });
    await cmdWs(command, '/visible', ws);
    expect(mockHandleProtocol.invisible).not.toHaveBeenCalled();
  });
});

describe('/oro', () => {
  it('otorga oro al jugador objetivo y actualiza su cliente', async () => {
    const ws = makeWs('gm_id');
    const targetWs = makeWs('target_id');
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    mockVars.personajes[targetWs.id] = makeTargetPj({ nameCharacter: 'Rico', gold: 0 });
    mockVars.clients[targetWs.id] = targetWs;
    await cmdWs(command, '/oro Rico 500', ws);
    expect(mockVars.personajes[targetWs.id].gold).toBe(500);
    expect(mockHandleProtocol.actGold).toHaveBeenCalledWith(500, targetWs);
  });

  it('envía error de sintaxis si falta cantidad', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/oro', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('Sintaxis'), '#FF4444', 0, 0, ws
    );
  });

  it('avisa si el jugador no existe', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/oro Fantasma 100', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('no encontrado'), '#FF4444', 0, 0, ws
    );
  });

  it('solo funciona para privilegio 1', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 2 });
    await cmdWs(command, '/oro Alguien 100', ws);
    expect(mockHandleProtocol.actGold).not.toHaveBeenCalled();
  });
});

describe('/item', () => {
  it('añade el ítem al inventario del GM', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/item 5 3', ws);
    expect(mockGame.putItemToInv).toHaveBeenCalledWith(ws.id, 5, 3);
  });

  it('usa cantidad 1 si no se especifica', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/item 10', ws);
    expect(mockGame.putItemToInv).toHaveBeenCalledWith(ws.id, 10, 1);
  });

  it('envía error de sintaxis si el ID es inválido', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/item abc', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('Sintaxis'), '#FF4444', 0, 0, ws
    );
  });

  it('solo funciona para privilegio 1', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 2 });
    await cmdWs(command, '/item 5 3', ws);
    expect(mockGame.putItemToInv).not.toHaveBeenCalled();
  });
});

describe('/spawn', () => {
  it('llama spawnNpc con el ID indicado', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/spawn 12', ws);
    // Verificamos que no lanza excepción y el protocolo no reporta error
    expect(mockHandleProtocol.error).not.toHaveBeenCalled();
  });

  it('envía error de sintaxis si el ID es inválido', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 1 });
    await cmdWs(command, '/spawn abc', ws);
    expect(mockHandleProtocol.console).toHaveBeenCalledWith(
      expect.stringContaining('Sintaxis'), '#FF4444', 0, 0, ws
    );
  });

  it('solo funciona para privilegio 1', async () => {
    const ws = makeWs();
    mockVars.personajes[ws.id] = makePj({ privileges: 2 });
    await cmdWs(command, '/spawn 5', ws);
    expect(mockHandleProtocol.console).not.toHaveBeenCalled();
  });
});

describe('control de acceso general', () => {
  it('no ejecuta nada si existPjOrClose devuelve false', async () => {
    mockGame.existPjOrClose.mockReturnValue(false);
    const ws = makeWs();
    await cmdWs(command, '/online', ws);
    expect(mockHandleProtocol.console).not.toHaveBeenCalled();
  });
});
