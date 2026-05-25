/**
 * RegisterPage.test.tsx
 * Cubre: validaciones client-side, POST a /api/register, navegación post-registro
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import RegisterPage from '../pages/register/RegisterPage';

// ── Helper ────────────────────────────────────────────────────────────────────

function renderRegisterPage() {
  return render(
    <MemoryRouter initialEntries={['/register']}>
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/home"     element={<div>HOME PAGE</div>} />
      </Routes>
    </MemoryRouter>
  );
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('RegisterPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    global.fetch = fetchMock;
  });

  // ── Render ───────────────────────────────────────────────────────────────

  it('muestra todos los campos del formulario', () => {
    renderRegisterPage();
    expect(screen.getByLabelText(/^USUARIO$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/E-MAIL/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^CONTRASEÑA$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/REPETIR CONTRASEÑA/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /CREAR CUENTA/i })).toBeInTheDocument();
  });

  // ── Validaciones client-side ──────────────────────────────────────────────

  it('error si algún campo está vacío', async () => {
    const user = userEvent.setup();
    renderRegisterPage();
    await user.click(screen.getByRole('button', { name: /CREAR CUENTA/i }));
    expect(screen.getByText('Completá todos los campos.')).toBeInTheDocument();
  });

  it('error si las contraseñas no coinciden', async () => {
    const user = userEvent.setup();
    renderRegisterPage();
    await user.type(screen.getByLabelText(/^USUARIO$/i),          'pato');
    await user.type(screen.getByLabelText(/E-MAIL/i),             'pato@test.com');
    await user.type(screen.getByLabelText(/^CONTRASEÑA$/i),       'clave123');
    await user.type(screen.getByLabelText(/REPETIR CONTRASEÑA/i), 'otraclav');
    await user.click(screen.getByRole('button', { name: /CREAR CUENTA/i }));
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeInTheDocument();
  });

  it('error si la contraseña tiene menos de 6 caracteres', async () => {
    const user = userEvent.setup();
    renderRegisterPage();
    await user.type(screen.getByLabelText(/^USUARIO$/i),          'pato');
    await user.type(screen.getByLabelText(/E-MAIL/i),             'pato@test.com');
    await user.type(screen.getByLabelText(/^CONTRASEÑA$/i),       'abc');
    await user.type(screen.getByLabelText(/REPETIR CONTRASEÑA/i), 'abc');
    await user.click(screen.getByRole('button', { name: /CREAR CUENTA/i }));
    expect(screen.getByText('La contraseña debe tener al menos 6 caracteres.')).toBeInTheDocument();
  });

  it('error si el email no es válido', async () => {
    const user = userEvent.setup();
    renderRegisterPage();
    await user.type(screen.getByLabelText(/^USUARIO$/i),          'pato');
    await user.type(screen.getByLabelText(/E-MAIL/i),             'emailinvalido');
    await user.type(screen.getByLabelText(/^CONTRASEÑA$/i),       'clave123');
    await user.type(screen.getByLabelText(/REPETIR CONTRASEÑA/i), 'clave123');
    await user.click(screen.getByRole('button', { name: /CREAR CUENTA/i }));
    expect(screen.getByText('El email no es válido.')).toBeInTheDocument();
  });

  // ── Respuesta del servidor ────────────────────────────────────────────────

  it('muestra error si el servidor responde con error (usuario ya existe)', async () => {
    fetchMock.mockResolvedValueOnce({
      json: () => Promise.resolve({ error: true, message: 'Ya existe una cuenta creada con ese usuario.' }),
    });

    const user = userEvent.setup();
    renderRegisterPage();

    await fillForm(user, 'pato', 'pato@test.com', 'clave123');
    await user.click(screen.getByRole('button', { name: /CREAR CUENTA/i }));

    await waitFor(() => {
      expect(screen.getByText('Ya existe una cuenta creada con ese usuario.')).toBeInTheDocument();
    });
  });

  it('muestra error si el servidor responde con error (email ya existe)', async () => {
    fetchMock.mockResolvedValueOnce({
      json: () => Promise.resolve({ error: true, message: 'Ya existe una cuenta creada con ese email.' }),
    });

    const user = userEvent.setup();
    renderRegisterPage();

    await fillForm(user, 'pato2', 'duplicado@test.com', 'clave123');
    await user.click(screen.getByRole('button', { name: /CREAR CUENTA/i }));

    await waitFor(() => {
      expect(screen.getByText('Ya existe una cuenta creada con ese email.')).toBeInTheDocument();
    });
  });

  it('registro exitoso: navega a /home', async () => {
    fetchMock.mockResolvedValueOnce({
      json: () => Promise.resolve({ accountId: 'new1', name: 'pato', email: 'pato@test.com' }),
    });

    const user = userEvent.setup();
    renderRegisterPage();

    await fillForm(user, 'pato', 'pato@test.com', 'clave123');
    await user.click(screen.getByRole('button', { name: /CREAR CUENTA/i }));

    await waitFor(() => {
      expect(screen.getByText('HOME PAGE')).toBeInTheDocument();
    });
  });

  it('envía el email en minúsculas', async () => {
    fetchMock.mockResolvedValueOnce({
      json: () => Promise.resolve({ accountId: 'new1', name: 'pato', email: 'pato@test.com' }),
    });

    const user = userEvent.setup();
    renderRegisterPage();

    await fillForm(user, 'pato', 'PATO@TEST.COM', 'clave123');
    await user.click(screen.getByRole('button', { name: /CREAR CUENTA/i }));

    await waitFor(() => {
      const body = JSON.parse(fetchMock.mock.calls[0][1].body);
      expect(body.email).toBe('pato@test.com');
    });
  });

  it('botón muestra "REGISTRANDO..." mientras espera', async () => {
    let resolve!: (v: unknown) => void;
    fetchMock.mockReturnValueOnce(new Promise((r) => (resolve = r)));

    const user = userEvent.setup();
    renderRegisterPage();

    await fillForm(user, 'pato', 'pato@test.com', 'clave123');
    await user.click(screen.getByRole('button', { name: /CREAR CUENTA/i }));

    expect(screen.getByRole('button', { name: /REGISTRANDO/i })).toBeDisabled();

    // cleanup
    resolve({ json: () => Promise.resolve({ accountId: '1', name: 'pato', email: 'pato@test.com' }) });
  });

  it('Enter en el último campo envía el formulario', async () => {
    fetchMock.mockResolvedValueOnce({
      json: () => Promise.resolve({ accountId: 'new1', name: 'pato', email: 'pato@test.com' }),
    });

    const user = userEvent.setup();
    renderRegisterPage();

    await user.type(screen.getByLabelText(/^USUARIO$/i),          'pato');
    await user.type(screen.getByLabelText(/E-MAIL/i),             'pato@test.com');
    await user.type(screen.getByLabelText(/^CONTRASEÑA$/i),       'clave123');
    await user.type(screen.getByLabelText(/REPETIR CONTRASEÑA/i), 'clave123{Enter}');

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/register', expect.objectContaining({ method: 'POST' }));
    });
  });

  it('link "Ingresá" navega a /home', async () => {
    const user = userEvent.setup();
    renderRegisterPage();
    await user.click(screen.getByRole('button', { name: /Ingresá/i }));
    await waitFor(() => {
      expect(screen.getByText('HOME PAGE')).toBeInTheDocument();
    });
  });
});

// ── Utils ─────────────────────────────────────────────────────────────────────

async function fillForm(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  email: string,
  password: string,
) {
  await user.type(screen.getByLabelText(/^USUARIO$/i),          name);
  await user.type(screen.getByLabelText(/E-MAIL/i),             email);
  await user.type(screen.getByLabelText(/^CONTRASEÑA$/i),       password);
  await user.type(screen.getByLabelText(/REPETIR CONTRASEÑA/i), password);
}
