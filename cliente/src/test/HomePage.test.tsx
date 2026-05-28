/**
 * HomePage.test.tsx
 * Cubre: login, logout, carga de personajes, selección → /play, borrar personaje
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import HomePage from '../pages/home/HomePage';

// ── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('../engine/inits', () => ({
  default: {
    initialize: vi.fn().mockResolvedValue(undefined),
    loadMaps: vi.fn().mockResolvedValue(undefined),
    loaded: false,
    mapa: {},
  },
}));

vi.mock('../engine/renderCharacters', () => ({
  RenderCharacters: vi.fn().mockImplementation(() => ({
    drawChar: vi.fn(),
  })),
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

const mockAccount = { accountId: 'acc1', name: 'TestUser', email: 'test@test.com' };

const mockChars = [
  { _id: 'c1', name: 'Guerrero', level: 10, idBody: 1, idHead: 1 },
  { _id: 'c2', name: 'Mago',     level: 5,  idBody: 2, idHead: 2 },
];

function renderHomePage() {
  return render(
    <MemoryRouter initialEntries={['/home']}>
      <Routes>
        <Route path="/home" element={<HomePage />} />
        <Route path="/play" element={<div>PLAY PAGE</div>} />
        <Route path="/create-character" element={<div>CREATE CHARACTER</div>} />
      </Routes>
    </MemoryRouter>
  );
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('HomePage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    global.fetch = fetchMock;
    localStorage.clear();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // ── Not logged in ────────────────────────────────────────────────────────

  it('muestra el form de login cuando no hay sesión', async () => {
    fetchMock.mockResolvedValueOnce({
      json: () => Promise.resolve({ err: true, logged: false }),
    });

    renderHomePage();

    await waitFor(() => {
      expect(screen.getByText('INGRESAR')).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/USUARIO/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/CONTRASEÑA/i)).toBeInTheDocument();
  });

  it('muestra error cuando las credenciales son incorrectas', async () => {
    fetchMock
      .mockResolvedValueOnce({ json: () => Promise.resolve({ err: true, logged: false }) }) // checkuserlogged
      .mockResolvedValueOnce({ json: () => Promise.resolve({ error: true, message: 'Usuario o contraseña incorrectos.' }) }); // login

    const user = userEvent.setup();
    renderHomePage();

    await waitFor(() => screen.getByLabelText(/USUARIO/i));

    await user.type(screen.getByLabelText(/USUARIO/i), 'malo');
    await user.type(screen.getByLabelText(/CONTRASEÑA/i), 'malaclave');
    await user.click(screen.getByRole('button', { name: /ENTRAR/i }));

    await waitFor(() => {
      expect(screen.getByText('Usuario o contraseña incorrectos.')).toBeInTheDocument();
    });
  });

  it('login exitoso: muestra personajes', async () => {
    fetchMock
      .mockResolvedValueOnce({ json: () => Promise.resolve({ err: true, logged: false }) }) // checkuserlogged
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockAccount) })                  // login
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockChars) });                   // characters

    const user = userEvent.setup();
    renderHomePage();

    await waitFor(() => screen.getByLabelText(/USUARIO/i));

    await user.type(screen.getByLabelText(/USUARIO/i), 'TestUser');
    await user.type(screen.getByLabelText(/CONTRASEÑA/i), 'clave123');
    await user.click(screen.getByRole('button', { name: /ENTRAR/i }));

    await waitFor(() => {
      expect(screen.getByText('Guerrero')).toBeInTheDocument();
      expect(screen.getByText('Mago')).toBeInTheDocument();
    });
  });

  it('login con Enter funciona igual que click', async () => {
    fetchMock
      .mockResolvedValueOnce({ json: () => Promise.resolve({ err: true, logged: false }) })
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockAccount) })
      .mockResolvedValueOnce({ json: () => Promise.resolve([]) });

    const user = userEvent.setup();
    renderHomePage();

    await waitFor(() => screen.getByLabelText(/USUARIO/i));

    await user.type(screen.getByLabelText(/USUARIO/i), 'TestUser');
    await user.type(screen.getByLabelText(/CONTRASEÑA/i), 'clave123{Enter}');

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/login', expect.objectContaining({ method: 'POST' }));
    });
  });

  // ── Already logged in ────────────────────────────────────────────────────

  it('si ya hay sesión muestra personajes directamente', async () => {
    fetchMock
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockAccount) })   // checkuserlogged
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockChars) });    // characters

    renderHomePage();

    await waitFor(() => {
      expect(screen.getByText('Guerrero')).toBeInTheDocument();
    });
    expect(screen.queryByText('INGRESAR')).not.toBeInTheDocument();
  });

  it('muestra bienvenida con el nombre de cuenta', async () => {
    fetchMock
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockAccount) })
      .mockResolvedValueOnce({ json: () => Promise.resolve([]) });

    renderHomePage();

    await waitFor(() => {
      expect(screen.getByText('TestUser')).toBeInTheDocument();
    });
  });

  it('sin personajes muestra mensaje vacío', async () => {
    fetchMock
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockAccount) })
      .mockResolvedValueOnce({ json: () => Promise.resolve([]) });

    renderHomePage();

    await waitFor(() => {
      expect(screen.getByText(/No tenés personajes/i)).toBeInTheDocument();
    });
  });

  // ── Logout ───────────────────────────────────────────────────────────────

  it('logout limpia sesión y vuelve al form de login', async () => {
    fetchMock
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockAccount) })
      .mockResolvedValueOnce({ json: () => Promise.resolve([]) })
      .mockResolvedValueOnce({ json: () => Promise.resolve({ logout: true }) }); // logout

    const user = userEvent.setup();
    renderHomePage();

    await waitFor(() => screen.getByRole('button', { name: /Cerrar sesión/i }));
    await user.click(screen.getByRole('button', { name: /Cerrar sesión/i }));

    await waitFor(() => {
      expect(screen.getByText('INGRESAR')).toBeInTheDocument();
    });
  });

  // ── Play character ───────────────────────────────────────────────────────

  it('click en personaje guarda localStorage y navega a /play', async () => {
    fetchMock
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockAccount) })
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockChars) });

    const user = userEvent.setup();
    renderHomePage();

    await waitFor(() => screen.getByText('Guerrero'));

    await user.click(screen.getByText('Guerrero').closest('.charPlay') ?? screen.getByText('Guerrero'));

    await waitFor(() => {
      expect(screen.getByText('PLAY PAGE')).toBeInTheDocument();
    });

    expect(localStorage.getItem('idAccount')).toBe('acc1');
    expect(localStorage.getItem('idCharacter')).toBe('c1');
    expect(localStorage.getItem('email')).toBe('test@test.com');
  });

  // ── Create character ─────────────────────────────────────────────────────

  it('botón CREAR PERSONAJE navega a /create-character', async () => {
    fetchMock
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockAccount) })
      .mockResolvedValueOnce({ json: () => Promise.resolve([]) });

    const user = userEvent.setup();
    renderHomePage();

    await waitFor(() => screen.getByRole('button', { name: /CREAR PERSONAJE/i }));
    await user.click(screen.getByRole('button', { name: /CREAR PERSONAJE/i }));

    await waitFor(() => {
      expect(screen.getByText('CREATE CHARACTER')).toBeInTheDocument();
    });
  });

  // ── Delete modal ─────────────────────────────────────────────────────────

  it('abre modal de borrar al hacer click en 🗑', async () => {
    fetchMock
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockAccount) })
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockChars) });

    const user = userEvent.setup();
    renderHomePage();

    await waitFor(() => screen.getAllByTitle('Borrar personaje'));
    await user.click(screen.getAllByTitle('Borrar personaje')[0]);

    expect(screen.getByText('BORRAR PERSONAJE')).toBeInTheDocument();
  });

  it('modal de borrar: texto incorrecto muestra error', async () => {
    fetchMock
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockAccount) })
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockChars) });

    const user = userEvent.setup();
    renderHomePage();

    await waitFor(() => screen.getAllByTitle('Borrar personaje'));
    await user.click(screen.getAllByTitle('Borrar personaje')[0]);

    await user.type(screen.getByRole('textbox'), 'texto equivocado');
    await user.click(screen.getByRole('button', { name: /^Borrar$/ }));

    await waitFor(() => {
      expect(screen.getByText(/Escribí exactamente/i)).toBeInTheDocument();
    });
  });

  it('modal de borrar: texto correcto elimina el personaje', async () => {
    fetchMock
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockAccount) })
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockChars) })
      .mockResolvedValueOnce({ json: () => Promise.resolve({ ok: true }) })          // DELETE
      .mockResolvedValueOnce({ json: () => Promise.resolve([mockChars[1]]) });        // reload

    const user = userEvent.setup();
    renderHomePage();

    await waitFor(() => screen.getAllByTitle('Borrar personaje'));
    await user.click(screen.getAllByTitle('Borrar personaje')[0]);

    await user.type(screen.getByRole('textbox'), 'borrar Guerrero');
    await user.click(screen.getByRole('button', { name: /^Borrar$/ }));

    await waitFor(() => {
      expect(screen.queryByText('Guerrero')).not.toBeInTheDocument();
      expect(screen.getByText('Mago')).toBeInTheDocument();
    });
  });

  it('cerrar modal con Cancelar no borra nada', async () => {
    fetchMock
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockAccount) })
      .mockResolvedValueOnce({ json: () => Promise.resolve(mockChars) });

    const user = userEvent.setup();
    renderHomePage();

    await waitFor(() => screen.getAllByTitle('Borrar personaje'));
    await user.click(screen.getAllByTitle('Borrar personaje')[0]);
    await user.click(screen.getByRole('button', { name: /Cancelar/ }));

    await waitFor(() => {
      expect(screen.queryByText('BORRAR PERSONAJE')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Guerrero')).toBeInTheDocument();
  });
});
