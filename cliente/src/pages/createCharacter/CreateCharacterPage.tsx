import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Inits } from '../../engine/inits';
import { RenderCharacters } from '../../engine/renderCharacters';
import styles from './CreateCharacterPage.module.css';

// ── Data ─────────────────────────────────────────────────────────────────────

const RAZAS = [
  { id: 1, name: 'Humano' },
  { id: 2, name: 'Elfo' },
  { id: 3, name: 'Elfo Oscuro' },
  { id: 4, name: 'Enano' },
  { id: 5, name: 'Gnomo' },
];

const CLASES = [
  { id: 1,  name: 'Mago' },
  { id: 2,  name: 'Clérigo' },
  { id: 3,  name: 'Guerrero' },
  { id: 4,  name: 'Asesino' },
  { id: 5,  name: 'Ladrón' },
  { id: 6,  name: 'Bardo' },
  { id: 7,  name: 'Druida' },
  { id: 8,  name: 'Paladín' },
  { id: 9,  name: 'Cazador' },
  { id: 10, name: 'Trabajador' },
  { id: 11, name: 'Pirata' },
];

// Body defaults per race/gender — must match server-side game.ts respawn body assignments
const BODY_MAP: Record<number, Record<number, number>> = {
  1: { 1: 21,  2: 39  }, // Humano
  2: { 1: 210, 2: 259 }, // Elfo
  3: { 1: 32,  2: 40  }, // Elfo Oscuro
  4: { 1: 53,  2: 60  }, // Enano (also overridden server-side)
  5: { 1: 222, 2: 260 }, // Gnomo  (also overridden server-side)
};

// Head ID ranges per race (1=M, 2=F) — match heads.json valid ranges
const HEAD_MAP: Record<number, Record<number, { min: number; max: number }>> = {
  1: { 1: { min: 1,   max: 51  }, 2: { min: 70,  max: 89  } }, // Humano/a
  2: { 1: { min: 101, max: 122 }, 2: { min: 170, max: 188 } }, // Elfo/a
  3: { 1: { min: 201, max: 221 }, 2: { min: 270, max: 288 } }, // Elfo/a Oscuro/a
  4: { 1: { min: 301, max: 319 }, 2: { min: 370, max: 385 } }, // Enano/a
  5: { 1: { min: 401, max: 418 }, 2: { min: 470, max: 486 } }, // Gnomo/a
};

function getHeads(idRaza: number, idGenero: number): number[] {
  const range = HEAD_MAP[idRaza]?.[idGenero] ?? { min: 1, max: 51 };
  return Array.from({ length: range.max - range.min + 1 }, (_, i) => range.min + i);
}

const inits = new Inits();

// ── HeadThumb ────────────────────────────────────────────────────────────────

function HeadThumb({
  idHead, idBody, initsReady, selected, onClick,
}: {
  idHead: number; idBody: number; initsReady: boolean;
  selected: boolean; onClick: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!initsReady || !ref.current) return;
    const ctx = ref.current.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 56, 70);
    new RenderCharacters(inits, ctx, { idBody, idHead, idHelmet: 0, idWeapon: 0, idShield: 0 }, 16, 46).drawChar();
  }, [initsReady, idHead, idBody]);

  return (
    <canvas
      ref={ref}
      width={56}
      height={70}
      className={`${styles.headThumb} ${selected ? styles.headThumbSelected : ''}`}
      onClick={onClick}
      title={`Cabeza ${idHead}`}
    />
  );
}

// ── CreateCharacterPage ───────────────────────────────────────────────────────

export default function CreateCharacterPage() {
  const navigate = useNavigate();

  const [name, setName]         = useState('');
  const [idRaza, setIdRaza]     = useState(1);
  const [idClase, setIdClase]   = useState(3);
  const [idGenero, setIdGenero] = useState(1);
  const [idHead, setIdHead]     = useState(1);

  const heads = getHeads(idRaza, idGenero);

  const [initsReady, setInitsReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError]           = useState('');

  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    inits.initialize().then(() => setInitsReady(true));
  }, []);

  const idBody = BODY_MAP[idRaza]?.[idGenero] ?? 1;

  // Reset head to first valid one when race or gender changes
  useEffect(() => {
    setIdHead(getHeads(idRaza, idGenero)[0]);
  }, [idRaza, idGenero]);

  // Preview canvas
  useEffect(() => {
    if (!initsReady || !previewRef.current) return;
    const ctx = previewRef.current.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 100, 130);
    new RenderCharacters(inits, ctx, { idBody, idHead, idHelmet: 0, idWeapon: 0, idShield: 0 }, 32, 85).drawChar();
  }, [initsReady, idBody, idHead]);

  const handleSubmit = async () => {
    if (!name.trim()) { setError('Ingresá un nombre.'); return; }
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/character', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), idRaza, idClase, idGenero, idHead, idBody, idWeapon: 0, idShield: 0, idHelmet: 0 }),
      });
      const data = await res.json();
      if (data.error) { setError(data.message ?? 'Error al crear personaje.'); return; }
      navigate('/home');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.logo}>
        <img src="/static/imgs/logo.png" alt="Argentum Online" />
      </div>

      <div className={styles.container}>
        {/* Left: form */}
        <div className={styles.panel}>
          <h2 className={styles.title}>CREAR PERSONAJE</h2>

          {error && <p className={styles.error}>{error}</p>}

          {/* Name */}
          <div className={styles.field}>
            <label>NOMBRE</label>
            <input
              className={styles.input}
              type="text"
              maxLength={20}
              value={name}
              autoFocus
              onChange={e => { setName(e.target.value); setError(''); }}
              onKeyDown={e => e.key === 'Enter' && handleSubmit()}
              placeholder="Nombre del personaje"
            />
          </div>

          {/* Gender */}
          <div className={styles.field}>
            <label>GÉNERO</label>
            <div className={styles.optionRow}>
              {[{ id: 1, name: 'Masculino' }, { id: 2, name: 'Femenino' }].map(g => (
                <button
                  key={g.id}
                  className={`${styles.optionBtn} ${idGenero === g.id ? styles.optionBtnActive : ''}`}
                  onClick={() => setIdGenero(g.id)}
                >{g.name}</button>
              ))}
            </div>
          </div>

          {/* Race */}
          <div className={styles.field}>
            <label>RAZA</label>
            <div className={styles.optionRow}>
              {RAZAS.map(r => (
                <button
                  key={r.id}
                  className={`${styles.optionBtn} ${idRaza === r.id ? styles.optionBtnActive : ''}`}
                  onClick={() => setIdRaza(r.id)}
                >{r.name}</button>
              ))}
            </div>
          </div>

          {/* Class */}
          <div className={styles.field}>
            <label>CLASE</label>
            <div className={styles.classGrid}>
              {CLASES.map(c => (
                <button
                  key={c.id}
                  className={`${styles.optionBtn} ${idClase === c.id ? styles.optionBtnActive : ''}`}
                  onClick={() => setIdClase(c.id)}
                >{c.name}</button>
              ))}
            </div>
          </div>

          {/* Heads */}
          <div className={styles.field}>
            <label>CABEZA</label>
            <div className={styles.headGrid}>
              {heads.map(h => (
                <HeadThumb
                  key={h}
                  idHead={h}
                  idBody={idBody}
                  initsReady={initsReady}
                  selected={idHead === h}
                  onClick={() => setIdHead(h)}
                />
              ))}
            </div>
          </div>

          <div className={styles.actions}>
            <button className={styles.btnCancel} onClick={() => navigate('/home')}>Cancelar</button>
            <button className={styles.btnCreate} onClick={handleSubmit} disabled={submitting}>
              {submitting ? 'Creando...' : 'CREAR'}
            </button>
          </div>
        </div>

        {/* Right: preview */}
        <div className={styles.preview}>
          <p className={styles.previewLabel}>VISTA PREVIA</p>
          <canvas ref={previewRef} width={100} height={130} className={styles.previewCanvas} />
          {name && <p className={styles.previewName}>{name}</p>}
          <p className={styles.previewInfo}>
            {RAZAS.find(r => r.id === idRaza)?.name} · {CLASES.find(c => c.id === idClase)?.name}
          </p>
        </div>
      </div>
    </div>
  );
}
