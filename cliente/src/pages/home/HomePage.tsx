import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import inits from '../../engine/inits';
import { useGameStore } from '../../store/gameStore';
import { RenderCharacters } from '../../engine/renderCharacters';
import styles from './HomePage.module.css';

// ── Types ────────────────────────────────────────────────────────────────────

interface Account {
  accountId: string;
  name: string;
  email: string;
}

interface Character {
  _id: string;
  name: string;
  level?: number;
  idBody?: number;
  idHead?: number;
  idHelmet?: number;
  idWeapon?: number;
  idShield?: number;
  idGenero?: number;
}

// ── Singleton inits (shared with engine) ─────────────────────────────────────
// inits is the module-level singleton from engine/inits.ts

// ── CharCard ─────────────────────────────────────────────────────────────────

function CharCard({
  char,
  initsReady,
  onPlay,
  onDelete,
}: {
  char: Character;
  initsReady: boolean;
  onPlay: () => void;
  onDelete: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!initsReady || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 80, 100);
    new RenderCharacters(inits, ctx, {
      idBody:    char.idBody    ?? 1,
      idHead:    char.idBody === 8 ? 500 : (char.idHead ?? 1),
      idHelmet:  char.idHelmet  ?? 0,
      idWeapon:  char.idWeapon  ?? 0,
      idShield:  char.idShield  ?? 0,
    }, 24, 60).drawChar();
  }, [initsReady, char]);

  return (
    <div className={styles.charCard}>
      <div className={styles.charPlay} onClick={onPlay}>
        <canvas ref={canvasRef} width={80} height={100} className={styles.charCanvas} />
        <div className={styles.charInfo}>
          <span className={styles.charName}>{char.name}</span>
          <span className={styles.charLevel}>Nivel {char.level ?? 1}</span>
        </div>
      </div>
      <button
        className={styles.charDelete}
        title="Borrar personaje"
        onClick={(e) => { e.stopPropagation(); onDelete(); }}
      >
        🗑
      </button>
    </div>
  );
}

// ── DeleteModal ───────────────────────────────────────────────────────────────

function DeleteModal({
  character,
  onClose,
  onDeleted,
}: {
  character: Character;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const expected = `borrar ${character.name}`;

  const confirm = async () => {
    if (input.trim().toLowerCase() !== expected.toLowerCase()) {
      setError(`Escribí exactamente: ${expected}`);
      return;
    }
    const res = await fetch(`/api/character/${character._id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = await res.json();
    if (data.error) { setError(data.message ?? 'Error.'); return; }
    onDeleted();
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <h3 className={styles.modalTitle}>BORRAR PERSONAJE</h3>
        <p className={styles.modalText}>
          ¿Seguro que querés borrar a <strong>{character.name}</strong>? Esta acción es irreversible.
        </p>
        <p className={styles.modalHint}>Escribí: <em>{expected}</em></p>
        <input
          className={styles.modalInput}
          type="text"
          value={input}
          autoFocus
          onChange={(e) => { setInput(e.target.value); setError(''); }}
          onKeyDown={(e) => e.key === 'Enter' && confirm()}
        />
        {error && <p className={styles.modalError}>{error}</p>}
        <div className={styles.modalActions}>
          <button className={styles.btnCancel} onClick={onClose}>Cancelar</button>
          <button className={styles.btnConfirm} onClick={confirm}>Borrar</button>
        </div>
      </div>
    </div>
  );
}

// ── HomePage ──────────────────────────────────────────────────────────────────

export default function HomePage() {
  const navigate = useNavigate();

  // Auth state
  const [account, setAccount] = useState<Account | null>(null);
  const [checking, setChecking] = useState(true);

  // Login form
  const [loginName, setLoginName]       = useState('');
  const [loginPass, setLoginPass]       = useState('');
  const [loginError, setLoginError]     = useState('');
  const [loggingIn, setLoggingIn]       = useState(false);

  // Characters
  const [characters, setCharacters]     = useState<Character[]>([]);
  const [loadingChars, setLoadingChars] = useState(false);
  const [initsReady, setInitsReady]     = useState(false);
  const [resourcesReady, setResourcesReady] = useState(
    () => inits.loaded && Object.keys(inits.mapa).length >= 290
  );

  const mapasCargados = useGameStore(s => s.mapasCargados);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<Character | null>(null);

  // ── Load inits once ────────────────────────────────────────────────────────
  useEffect(() => {
    if (resourcesReady) {
      setInitsReady(true);
      return;
    }
    useGameStore.getState().setLoadingProgress(290, 0);
    Promise.all([
      inits.initialize(),
      inits.loadMaps(),
    ]).then(() => {
      setInitsReady(true);
      setResourcesReady(true);
    });
  }, []);

  // ── Check session on mount ────────────────────────────────────────────────
  useEffect(() => {
    fetch('/api/checkuserlogged', { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => {
        if (data.accountId) setAccount(data as Account);
        setChecking(false);
      })
      .catch(() => setChecking(false));
  }, []);

  // ── Load characters when account is set ───────────────────────────────────
  useEffect(() => {
    if (!account) return;
    setLoadingChars(true);
    fetch('/api/characters', { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => setCharacters(Array.isArray(data) ? data : []))
      .finally(() => setLoadingChars(false));
  }, [account]);

  // ── Actions ───────────────────────────────────────────────────────────────

  const handleLogin = async () => {
    if (!loginName || !loginPass) return;
    setLoggingIn(true);
    setLoginError('');
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: loginName, password: loginPass }),
      });
      const data = await res.json();
      if (data.error) { setLoginError(data.message ?? 'Error al ingresar.'); return; }
      setAccount(data as Account);
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/logout', { method: 'POST', credentials: 'include' });
    setAccount(null);
    setCharacters([]);
  };

  const playCharacter = (char: Character) => {
    if (!account) return;
    localStorage.setItem('idAccount',   account.accountId);
    localStorage.setItem('email',       account.email);
    localStorage.setItem('idCharacter', char._id);
    localStorage.setItem('typeGame',    '1');
    sessionStorage.setItem('ao_play_ready', '1');
    navigate('/play');
  };

  const reloadChars = async () => {
    setLoadingChars(true);
    const res = await fetch('/api/characters', { credentials: 'include' });
    const data = await res.json();
    setCharacters(Array.isArray(data) ? data : []);
    setLoadingChars(false);
    setDeleteTarget(null);
  };

  // ── Render ────────────────────────────────────────────────────────────────

  if (checking) {
    return <div className={styles.loading}>Cargando...</div>;
  }

  return (
    <div className={styles.page}>
      <div className={styles.logo}>
        <img src="/static/imgs/logo.png" alt="Argentum Online" />
      </div>

      {account ? (
        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <span className={styles.welcome}>Bienvenido, <strong>{account.name}</strong></span>
            <button className={styles.btnLogout} onClick={handleLogout}>Cerrar sesión</button>
          </div>

          {loadingChars ? (
            <p className={styles.loadingMsg}>Cargando personajes...</p>
          ) : (
            <>
              <div className={styles.charGrid}>
                {characters.map((char) => (
                  <CharCard
                    key={char._id}
                    char={char}
                    initsReady={initsReady}
                    onPlay={() => playCharacter(char)}
                    onDelete={() => setDeleteTarget(char)}
                  />
                ))}
                {characters.length === 0 && (
                  <p className={styles.noChars}>No tenés personajes. ¡Creá uno!</p>
                )}
              </div>

              <button className={styles.btnCrearPj} onClick={() => navigate('/create-character')}>
                + CREAR PERSONAJE
              </button>
            </>
          )}
        </div>
      ) : (
        <div className={styles.panel}>
          <h2 className={styles.panelTitle}>INGRESAR</h2>

          {loginError && <p className={styles.loginError}>{loginError}</p>}

          <div className={styles.field}>
            <label htmlFor="login-name">USUARIO</label>
            <input
              id="login-name"
              type="text"
              value={loginName}
              onChange={(e) => { setLoginName(e.target.value); setLoginError(''); }}
              onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
              autoComplete="username"
              autoFocus
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="login-pass">CONTRASEÑA</label>
            <input
              id="login-pass"
              type="password"
              value={loginPass}
              onChange={(e) => { setLoginPass(e.target.value); setLoginError(''); }}
              onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
              autoComplete="current-password"
            />
          </div>

          <button
            className={styles.btnEntrar}
            onClick={handleLogin}
            disabled={loggingIn}
          >
            {loggingIn ? 'INGRESANDO...' : 'ENTRAR'}
          </button>

          <button className={styles.btnCrearCuenta} onClick={() => navigate('/register')}>
            CREAR CUENTA
          </button>
        </div>
      )}

      {deleteTarget && (
        <DeleteModal
          character={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={reloadChars}
        />
      )}

      {!resourcesReady && (
        <div className={styles.loadingOverlay}>
          <div className={styles.loadingText}>Cargando Argentum...</div>
          <div className={styles.loadingBarTrack}>
            <div
              className={styles.loadingBarFill}
              style={{ width: mapasCargados > 0 ? `${(mapasCargados / 290) * 100}%` : '8%' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
