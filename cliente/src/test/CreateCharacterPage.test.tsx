/**
 * CreateCharacterPage.test.tsx
 * Cubre: render, validación de nombre, asignación de body por raza/género,
 *        envío correcto al API, manejo de error, navegación al crear.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CreateCharacterPage from '../pages/createCharacter/CreateCharacterPage';

// ── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('../engine/inits', () => ({
  Inits: vi.fn().mockImplementation(() => ({
    initialize: vi.fn().mockResolvedValue(undefined),
    loaded: false,
    bodies: {},
    heads: {},
    armas: {},
    escudos: {},
    graphics: {},
    mapa: {},
  })),
  default: {
    initialize: vi.fn().mockResolvedValue(undefined),
    loadMaps: vi.fn().mockResolvedValue(undefined),
    loaded: false,
    bodies: {},
    heads: {},
    armas: {},
    escudos: {},
    graphics: {},
    mapa: {},
  },
}));

vi.mock('../engine/renderCharacters', () => ({
  RenderCharacters: vi.fn().mockImplementation(() => ({
    drawChar: vi.fn(),
  })),
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/create-character']}>
      <Routes>
        <Route path="/create-character" element={<CreateCharacterPage />} />
        <Route path="/home" element={<div>HOME PAGE</div>} />
      </Routes>
    </MemoryRouter>
  );
}

function successFetch(data = {}) {
  return { json: () => Promise.resolve(data) };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('CreateCharacterPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    global.fetch = fetchMock;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // ── Render ───────────────────────────────────────────────────────────────

  it('renderiza el formulario con todos los campos', () => {
    renderPage();
    expect(screen.getByText('CREAR PERSONAJE')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Nombre del personaje/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Masculino' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Femenino' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'CREAR' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
  });

  it('muestra las 5 razas correctas', () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Humano' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Elfo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Elfo Oscuro' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enano' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gnomo' })).toBeInTheDocument();
  });

  it('muestra las 7 clases', () => {
    renderPage();
    for (const clase of ['Mago', 'Clérigo', 'Guerrero', 'Asesino', 'Bardo', 'Paladín', 'Cazador']) {
      expect(screen.getByRole('button', { name: clase })).toBeInTheDocument();
    }
  });

  // ── Validación ───────────────────────────────────────────────────────────

  it('muestra error si se intenta crear sin nombre', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'CREAR' }));
    expect(await screen.findByText(/Ingresá un nombre/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('muestra error recibido del servidor', async () => {
    fetchMock.mockResolvedValueOnce(successFetch({ error: true, message: 'Ese nombre ya está en uso.' }));
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByPlaceholderText(/Nombre del personaje/i), 'TestChar');
    await user.click(screen.getByRole('button', { name: 'CREAR' }));
    expect(await screen.findByText('Ese nombre ya está en uso.')).toBeInTheDocument();
  });

  // ── Body por raza/género ─────────────────────────────────────────────────

  const BODY_CASES: { raza: string; genero: string; expectedBody: number }[] = [
    { raza: 'Humano',      genero: 'Masculino', expectedBody: 21  },
    { raza: 'Humano',      genero: 'Femenino',  expectedBody: 39  },
    { raza: 'Elfo',        genero: 'Masculino', expectedBody: 210 },
    { raza: 'Elfo',        genero: 'Femenino',  expectedBody: 259 },
    { raza: 'Elfo Oscuro', genero: 'Masculino', expectedBody: 32  },
    { raza: 'Elfo Oscuro', genero: 'Femenino',  expectedBody: 40  },
    { raza: 'Enano',       genero: 'Masculino', expectedBody: 53  },
    { raza: 'Enano',       genero: 'Femenino',  expectedBody: 60  },
    { raza: 'Gnomo',       genero: 'Masculino', expectedBody: 222 },
    { raza: 'Gnomo',       genero: 'Femenino',  expectedBody: 260 },
  ];

  for (const { raza, genero, expectedBody } of BODY_CASES) {
    it(`envía idBody=${expectedBody} para ${raza} ${genero}`, async () => {
      fetchMock.mockResolvedValueOnce(successFetch({ _id: 'new1', name: 'Test' }));
      const user = userEvent.setup();
      renderPage();

      await user.type(screen.getByPlaceholderText(/Nombre del personaje/i), 'Test');
      await user.click(screen.getByRole('button', { name: genero }));
      await user.click(screen.getByRole('button', { name: raza }));
      await user.click(screen.getByRole('button', { name: 'CREAR' }));

      await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());

      const [, options] = fetchMock.mock.calls[0];
      const body = JSON.parse(options.body);
      expect(body.idBody).toBe(expectedBody);
    });
  }

  // ── Raza e ID enviados correctamente ─────────────────────────────────────

  it('envía idRaza e idGenero correctos al API', async () => {
    fetchMock.mockResolvedValueOnce(successFetch({ _id: 'x', name: 'Arwen' }));
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByPlaceholderText(/Nombre del personaje/i), 'Arwen');
    await user.click(screen.getByRole('button', { name: 'Elfo' }));
    await user.click(screen.getByRole('button', { name: 'Femenino' }));
    await user.click(screen.getByRole('button', { name: 'CREAR' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.idRaza).toBe(2);
    expect(body.idGenero).toBe(2);
    expect(body.name).toBe('Arwen');
  });

  // ── Navegación ───────────────────────────────────────────────────────────

  it('navega a /home tras crear exitosamente', async () => {
    fetchMock.mockResolvedValueOnce(successFetch({ _id: 'c99', name: 'Nuevo' }));
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByPlaceholderText(/Nombre del personaje/i), 'Nuevo');
    await user.click(screen.getByRole('button', { name: 'CREAR' }));

    await waitFor(() => {
      expect(screen.getByText('HOME PAGE')).toBeInTheDocument();
    });
  });

  it('Cancelar navega a /home sin llamar al API', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByText('HOME PAGE')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
