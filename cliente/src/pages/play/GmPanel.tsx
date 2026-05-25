import React, { useEffect, useRef, useState } from 'react';
import s from './PlayPage.module.css';

interface Props {
  x: number;
  y: number;
  onClose: () => void;
  onSend: (cmd: string) => void;
}

export function GmPanel({ x, y, onClose, onSend }: Props) {
  // ── state por sección ───────────────────────────────────────────────────────
  const [telepMap, setTelepMap]     = useState('');
  const [telepX, setTelepX]         = useState('');
  const [telepY, setTelepY]         = useState('');
  const [nickNav, setNickNav]       = useState('');
  const [nickPlayer, setNickPlayer] = useState('');
  const [msgText, setMsgText]       = useState('');
  const [oroNick, setOroNick]       = useState('');
  const [oroCant, setOroCant]       = useState('');
  const [itemId, setItemId]         = useState('');
  const [itemCant, setItemCant]     = useState('1');
  const [spawnId, setSpawnId]       = useState('');

  // ── posición ajustada para no salir de pantalla ─────────────────────────────
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useEffect(() => {
    if (!panelRef.current) return;
    const { offsetWidth: w, offsetHeight: h } = panelRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setPos({
      left: Math.min(x, vw - w - 8),
      top:  Math.min(y, vh - h - 8),
    });
  }, [x, y]);

  // cerrar con Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  // ── helpers ─────────────────────────────────────────────────────────────────
  const send = (cmd: string) => { onSend(cmd); };

  const btn = (label: string, cmd: string, accent = false) => (
    <button
      className={accent ? s.gmBtnAccent : s.gmBtn}
      onClick={() => send(cmd)}
    >{label}</button>
  );

  const requireNick = (nick: string, setter: (v: string) => void, cmd: string) =>
    nick.trim() ? send(cmd) : setter('');

  return (
    <>
      {/* backdrop invisible para cerrar al clickear fuera */}
      <div className={s.gmBackdrop} onClick={onClose} />

      <div
        ref={panelRef}
        className={s.gmPanel}
        style={{ left: pos.left, top: pos.top }}
        onClick={e => e.stopPropagation()}
        onContextMenu={e => e.preventDefault()}
      >
        {/* ── Header ─────────────────────────────────────────────────────────── */}
        <div className={s.gmHeader}>
          <span className={s.gmTitle}>⚔ PANEL GM</span>
          <button className={s.gmHeaderClose} onClick={onClose}>✕</button>
        </div>

        <div className={s.gmBody}>

          {/* ── TELEPORT ─────────────────────────────────────────────────────── */}
          <div className={s.gmSection}>
            <div className={s.gmSectionTitle}>Teleport</div>

            {/* /telepme MAP o MAP@X@Y */}
            <div className={s.gmRow}>
              <input className={s.gmInputSm} placeholder="Mapa" value={telepMap} onChange={e => setTelepMap(e.target.value)} />
              <input className={s.gmInputSm} placeholder="X" value={telepX} onChange={e => setTelepX(e.target.value)} />
              <input className={s.gmInputSm} placeholder="Y" value={telepY} onChange={e => setTelepY(e.target.value)} />
              <button className={s.gmBtnAccent} onClick={() => {
                const coords = telepX && telepY ? `${telepMap}@${telepX}@${telepY}` : telepMap;
                if (coords.trim()) send(`/telepme ${coords}`);
              }}>Ir</button>
            </div>

            {/* /ira NICK + /summon NICK */}
            <div className={s.gmRow}>
              <input className={s.gmInput} placeholder="Nick del jugador" value={nickNav} onChange={e => setNickNav(e.target.value)} />
              <button className={s.gmBtn} onClick={() => requireNick(nickNav, setNickNav, `/ira ${nickNav.trim()}`)}>Ir a</button>
              <button className={s.gmBtn} onClick={() => requireNick(nickNav, setNickNav, `/summon ${nickNav.trim()}`)}>Traer</button>
            </div>
          </div>

          {/* ── JUGADOR ──────────────────────────────────────────────────────── */}
          <div className={s.gmSection}>
            <div className={s.gmSectionTitle}>Jugador</div>
            <div className={s.gmRow}>
              <input
                className={s.gmInput}
                placeholder="Nick del jugador"
                value={nickPlayer}
                onChange={e => setNickPlayer(e.target.value)}
              />
            </div>
            <div className={s.gmBtnGroup}>
              {btn('Where',  `/where ${nickPlayer.trim()}`)}
              {btn('IP',     `/ip ${nickPlayer.trim()}`)}
              {btn('Revive', `/revive ${nickPlayer.trim()}`)}
              {btn('Kill',   `/kill ${nickPlayer.trim()}`)}
              {btn('Jail',   `/jail ${nickPlayer.trim()}`)}
              {btn('Mute',   `/mute ${nickPlayer.trim()}`)}
              {btn('Unmute', `/unmute ${nickPlayer.trim()}`)}
              {btn('Kick',   `/kick ${nickPlayer.trim()}`)}
              {btn('Ban',    `/ban ${nickPlayer.trim()}`)}
              {btn('Unban',  `/unban ${nickPlayer.trim()}`)}
            </div>
          </div>

          {/* ── MENSAJES ─────────────────────────────────────────────────────── */}
          <div className={s.gmSection}>
            <div className={s.gmSectionTitle}>Mensajes</div>
            <div className={s.gmRow}>
              <input className={s.gmInput} placeholder="Mensaje global..." value={msgText} onChange={e => setMsgText(e.target.value)} />
            </div>
            <div className={s.gmBtnGroup}>
              <button className={s.gmBtn} onClick={() => { if (msgText.trim()) send(`/gmsg ${msgText.trim()}`); }}>GM Msg</button>
              <button className={s.gmBtnAccent} onClick={() => { if (msgText.trim()) send(`/alert ${msgText.trim()}`); }}>⚠ Alert</button>
              {btn('Online', '/online')}
            </div>
          </div>

          {/* ── MODO GM ──────────────────────────────────────────────────────── */}
          <div className={s.gmSection}>
            <div className={s.gmSectionTitle}>Modo GM</div>
            <div className={s.gmBtnGroup}>
              {btn('Invisible', '/invisible')}
              {btn('Visible',   '/visible')}
            </div>
          </div>

          {/* ── CREACIÓN ─────────────────────────────────────────────────────── */}
          <div className={s.gmSection}>
            <div className={s.gmSectionTitle}>Creación</div>

            {/* /oro NICK CANTIDAD */}
            <div className={s.gmRow}>
              <input className={s.gmInput}   placeholder="Nick" value={oroNick} onChange={e => setOroNick(e.target.value)} />
              <input className={s.gmInputSm} placeholder="Cant" value={oroCant} onChange={e => setOroCant(e.target.value)} />
              <button className={s.gmBtn} onClick={() => {
                if (oroNick.trim() && oroCant.trim()) send(`/oro ${oroNick.trim()} ${oroCant.trim()}`);
              }}>Oro</button>
            </div>

            {/* /item ITEM CANTIDAD */}
            <div className={s.gmRow}>
              <input className={s.gmInput}   placeholder="Item ID" value={itemId}   onChange={e => setItemId(e.target.value)} />
              <input className={s.gmInputSm} placeholder="Cant"    value={itemCant} onChange={e => setItemCant(e.target.value)} />
              <button className={s.gmBtn} onClick={() => {
                if (itemId.trim()) send(`/item ${itemId.trim()} ${itemCant.trim() || '1'}`);
              }}>Crear</button>
            </div>

            {/* /spawn NPCID */}
            <div className={s.gmRow}>
              <input className={s.gmInput} placeholder="NPC ID" value={spawnId} onChange={e => setSpawnId(e.target.value)} />
              <button className={s.gmBtn} onClick={() => {
                if (spawnId.trim()) send(`/spawn ${spawnId.trim()}`);
              }}>Spawn</button>
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
