import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './RegisterPage.module.css';

export default function RegisterPage() {
  const navigate = useNavigate();

  const [fields, setFields] = useState({ name: '', email: '', password: '', repassword: '' });
  const [error, setError]   = useState('');
  const [loading, setLoading] = useState(false);

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFields(f => ({ ...f, [e.target.name]: e.target.value }));
    setError('');
  };

  const handleSubmit = async () => {
    const { name, email, password, repassword } = fields;

    if (!name || !email || !password || !repassword) {
      return setError('Completá todos los campos.');
    }
    if (password !== repassword) {
      return setError('Las contraseñas no coinciden.');
    }
    if (password.length < 6) {
      return setError('La contraseña debe tener al menos 6 caracteres.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return setError('El email no es válido.');
    }

    setLoading(true);
    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email: email.toLowerCase(), password }),
      });
      const data = await res.json();
      if (data.error) { setError(data.message ?? 'Error al registrar.'); return; }
      // Registro exitoso → sesión iniciada, ir al home
      navigate('/home');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.logo}>
        <img src="/static/imgs/logo.png" alt="Argentum Online" />
      </div>

      <div className={styles.panel}>
        <h2 className={styles.title}>CREAR CUENTA</h2>

        {error && <p className={styles.error}>{error}</p>}

        <div className={styles.field}>
          <label htmlFor="reg-name">USUARIO</label>
          <input id="reg-name" type="text" name="name" value={fields.name}
            onChange={handleInput} onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            autoComplete="username" autoFocus />
        </div>

        <div className={styles.field}>
          <label htmlFor="reg-email">E-MAIL</label>
          <input id="reg-email" type="email" name="email" value={fields.email}
            onChange={handleInput} onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            autoComplete="email" />
        </div>

        <div className={styles.field}>
          <label htmlFor="reg-password">CONTRASEÑA</label>
          <input id="reg-password" type="password" name="password" value={fields.password}
            onChange={handleInput} onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            autoComplete="new-password" />
        </div>

        <div className={styles.field}>
          <label htmlFor="reg-repassword">REPETIR CONTRASEÑA</label>
          <input id="reg-repassword" type="password" name="repassword" value={fields.repassword}
            onChange={handleInput} onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            autoComplete="new-password" />
        </div>

        <button className={styles.btnSubmit} onClick={handleSubmit} disabled={loading}>
          {loading ? 'REGISTRANDO...' : 'CREAR CUENTA'}
        </button>

        <p className={styles.footer}>
          ¿Ya tenés cuenta?{' '}
          <button className={styles.linkBtn} onClick={() => navigate('/home')}>Ingresá</button>
        </p>
      </div>
    </div>
  );
}
