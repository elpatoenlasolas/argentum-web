import { describe, test, expect, beforeEach } from 'vitest';
import protocol from '../protocol';
import pkg from '../packageBuffer';
import { vars } from '../vars';

// Use literal packet ID to avoid build ordering issues
const PACKET_POSITION = 6;

beforeEach(() => {
  vars.mapData = {} as any;
  vars.mapa = {} as any;
  vars.personajes = {} as any;
  vars.clients = {} as any;
});

describe('Protocol integration', () => {
  test('position packet (valid) updates user heading and steps', () => {
    const ws: any = { id: 'p_user', readyState: 1, OPEN: 1 };
    vars.clients[ws.id] = {} as any;
    vars.personajes[ws.id] = {
      nameCharacter: 'puser',
      walk: { pasos: 0, startTimer: Date.now() - 10000 },
      heading: 1,
      inmovilizado: 0,
      paralizado: 0,
      cooldownParalizado: 0,
      meditar: false,
      hidingState: 'idle',
      pos: { x: 10, y: 10 },
      map: 1,
    } as any;

    // Build a simple packet: [packageID, heading]
    const buf = Buffer.from([PACKET_POSITION, 2]);
    pkg.setData(buf);

    // Simulate server: consume packageID from buffer first
    pkg.getPackageID();
    // Simulate server: consume packageID from buffer first
    // Call protocol — handler reads payload from pkg singleton
    protocol.handleData(ws, PACKET_POSITION);

    expect((vars.personajes[ws.id] as any).walk.pasos).toBeGreaterThan(0);
    expect((vars.personajes[ws.id] as any).heading).toBe(2);
  });

  test('position packet (malformed) does not crash server', () => {
    const ws: any = { id: 'p_user2', readyState: 1, OPEN: 1 };
    vars.clients[ws.id] = {} as any;
    vars.personajes[ws.id] = {
      nameCharacter: 'puser2',
      walk: { pasos: 0, startTimer: Date.now() - 10000 },
      heading: 1,
      inmovilizado: 0,
      paralizado: 0,
      cooldownParalizado: 0,
      meditar: false,
      hidingState: 'idle',
      pos: { x: 10, y: 10 },
      map: 1,
    } as any;

    // Malformed: missing heading byte
    const buf = Buffer.from([PACKET_POSITION]);
    pkg.setData(buf);
    pkg.getPackageID();

    // Should not throw even if payload is incomplete
    expect(() => protocol.handleData(ws, PACKET_POSITION)).not.toThrow();
  });
});
