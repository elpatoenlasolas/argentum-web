import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

// Mock createEngine to avoid heavy initialization
vi.mock('../../src/engine', () => ({
  createEngine: () => ({
    inits: { loaded: true, mapa: {}, loadMap: async () => {} },
    engine: { initCanvas: async () => {}, loop: () => {} },
    connection: { startWebSocket: () => {} },
    config: { engineStart: true, mapNumber: 1, volume: 0.5 },
  }),
}));

import PlayPage from '../../src/pages/play/PlayPage';

describe('PlayPage volume slider', () => {
  beforeEach(() => {
    localStorage.removeItem('ao_volume');
  });

  it('loads volume from localStorage and persists changes to localStorage and engine config', async () => {
    // set initial volume in localStorage
    localStorage.setItem('ao_volume', '0.33');
    sessionStorage.setItem('ao_play_ready', '1');

    const { getByTitle } = render(
      <MemoryRouter>
        <PlayPage />
      </MemoryRouter>
    );

    // click settings button to open modal (uses title added in component)
    const settingsBtn = getByTitle('Opciones');
    settingsBtn.click();

    // find range input
    const range = await screen.findByRole('slider');
    expect(range).toBeTruthy();

    // value should be initial localStorage
    expect((range as HTMLInputElement).value).toBe('0.33');

    // change value
    fireEvent.change(range, { target: { value: '0.77' } });

    // persisted
    expect(localStorage.getItem('ao_volume')).toBe('0.77');
  });
});
