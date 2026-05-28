import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import command from '../src/commands';
import handleProtocol from '../src/handleProtocol';
import { vars } from '../src/vars';
import game from '../src/game';

describe('/w command', () => {
  let wsSender: any;
  let wsReceiver: any;

  beforeEach(() => {
    vi.restoreAllMocks();
    // Reset global vars
    Object.keys(vars.personajes).forEach(k => delete vars.personajes[k]);
    Object.keys(vars.clients).forEach(k => delete (vars.clients as any)[k]);

    // Mock existPjOrClose to always return true for tests
    vi.spyOn(game, 'existPjOrClose').mockImplementation(() => true as any);

    wsSender = { id: '1' };
    wsReceiver = { id: '2' };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows syntax message when args missing', async () => {
    const spy = vi.spyOn(handleProtocol, 'console').mockImplementation(() => {});
    vars.personajes['1'] = { id: '1', nameCharacter: 'Alice', privileges: 0, connected: true, isNpc: false } as any;
    await command.msg('/w', wsSender);
    expect(spy).toHaveBeenCalled();
    const callArgs = spy.mock.calls[0];
    expect(callArgs[0]).toContain('Sintaxis: /w NICK MENSAJE');
    expect(callArgs[1]).toBe('#FF4444');
    expect(callArgs[4]).toBe(wsSender);
  });

  it('shows not found when target does not exist', async () => {
    const spy = vi.spyOn(handleProtocol, 'console').mockImplementation(() => {});
    vars.personajes['1'] = { id: '1', nameCharacter: 'Alice', privileges: 0, connected: true, isNpc: false } as any;
    await command.msg('/w Bob hola', wsSender);
    expect(spy).toHaveBeenCalled();
    const last = spy.mock.calls[spy.mock.calls.length - 1];
    expect(last[0]).toContain('Jugador no encontrado');
    expect(last[1]).toBe('#FF4444');
  });

  it('sends whisper to target when found', async () => {
    const spy = vi.spyOn(handleProtocol, 'console').mockImplementation(() => {});
    vars.personajes['1'] = { id: '1', nameCharacter: 'Alice', privileges: 0, connected: true, isNpc: false } as any;
    vars.personajes['2'] = { id: '2', nameCharacter: 'Bob', privileges: 0, connected: true, isNpc: false } as any;
    (vars.clients as any)['2'] = wsReceiver;
    (vars.clients as any)['1'] = wsSender;

    await command.msg('/w Bob Hola Bob', wsSender);
    // Expect two console calls: one for sender, one for receiver
    expect(spy).toHaveBeenCalledTimes(2);
    const [callSender, callReceiver] = spy.mock.calls;
    expect(callSender[0]).toContain('Alice');
    expect(callSender[0]).toContain('Bob');
    expect(callSender[0]).toContain('Hola Bob');
    expect(callSender[4]).toBe(wsSender);

    expect(callReceiver[0]).toContain('Alice');
    expect(callReceiver[0]).toContain('Bob');
    expect(callReceiver[0]).toContain('Hola Bob');
    expect(callReceiver[4]).toBe(wsReceiver);
  });

  it('allows GM to whisper', async () => {
    const spy = vi.spyOn(handleProtocol, 'console').mockImplementation(() => {});
    vars.personajes['1'] = { id: '1', nameCharacter: 'GMAlice', privileges: 1, connected: true, isNpc: false } as any;
    vars.personajes['2'] = { id: '2', nameCharacter: 'Bob', privileges: 0, connected: true, isNpc: false } as any;
    (vars.clients as any)['2'] = wsReceiver;
    (vars.clients as any)['1'] = wsSender;

    await command.msg('/w Bob Mensaje GM', wsSender);
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
