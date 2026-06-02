import React, {
  useRef,
  useEffect,
  useState,
  useCallback,
} from 'react';
import { useNavigate } from 'react-router-dom';
import s from './PlayPage.module.css';
import { useGameStore } from '../../store/gameStore';
import { createEngine } from '../../engine';
import { FiSettings, FiLock, FiAlertTriangle, FiMaximize2, FiMinimize2 } from 'react-icons/fi';
import { GiCoins, GiLockedChest, GiKnapsack } from 'react-icons/gi';
import { GmPanel } from './GmPanel';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Macro {
  key: number;
  spellId: number | null;
  itemId: number | null;
  itemName: string;
}

type KeyCodeDefault = Record<number, number>;

interface BóvedaState {
  idPosBoveda: number;
  oroUser: number;
  oroBoveda: number;
  oroAmount: string;
  idPosInv: number;
  titleItem: string;
  infoItem: string;
  imgItem: string;
  depositAmount: number | string;
  retirarAmount: number | string;
  itemsBoveda: Record<number, any>;
  itemsUser: Record<number, any>;
}

interface TradeStateLocal {
  idPosTrade: number | null;
  idPosInv: number;
  titleItem: string;
  infoItem: string;
  imgItem: string;
  goldItem: string;
  itemsTrade: Record<number, any>;
  itemsUser: Record<number, any>;
}

// ─── Key name map ─────────────────────────────────────────────────────────────

const NAME_KEY_CODE = {
  flechaArriba: 0,
  flechaAbajo: 1,
  flechaIzquierda: 2,
  flechaDerecha: 3,
  usar: 4,
  atacar: 5,
  agarrar: 6,
  tirar: 7,
  equipar: 8,
  seguro: 11,
  meditar: 12,
  ocultar: 13,
} as const;

const DEFAULT_KEYS: KeyCodeDefault = {
  [NAME_KEY_CODE.flechaArriba]: 87,
  [NAME_KEY_CODE.flechaAbajo]: 83,
  [NAME_KEY_CODE.flechaIzquierda]: 65,
  [NAME_KEY_CODE.flechaDerecha]: 68,
  [NAME_KEY_CODE.usar]: 85,
  [NAME_KEY_CODE.atacar]: 17,
  [NAME_KEY_CODE.agarrar]: 71,
  [NAME_KEY_CODE.tirar]: 84,
  [NAME_KEY_CODE.equipar]: 69,
  [NAME_KEY_CODE.seguro]: 70,
  [NAME_KEY_CODE.meditar]: 77,
  [NAME_KEY_CODE.ocultar]: 72,
};

const DEFAULT_MACROS: Macro[] = [
  { key: 112, spellId: null, itemId: null, itemName: '' },
  { key: 113, spellId: null, itemId: null, itemName: '' },
  { key: 114, spellId: null, itemId: null, itemName: '' },
  { key: 115, spellId: null, itemId: null, itemName: '' },
  { key: 116, spellId: null, itemId: null, itemName: '' },
  { key: 117, spellId: null, itemId: null, itemName: '' },
  { key: 118, spellId: null, itemId: null, itemName: '' },
  { key: 119, spellId: null, itemId: null, itemName: '' },
  { key: 9, spellId: null, itemId: null, itemName: '' },
];

// ─── Debug types ──────────────────────────────────────────────────────────────

interface DebugCell {
  rx: number; ry: number; ax: number; ay: number;
  blocked: boolean;
  exit: { map: number; x: number; y: number } | null;
  name: string; isNpc: boolean; isPlayer: boolean; hasObj: boolean;
}
interface DebugData { x: number; y: number; map: number; grid: DebugCell[]; }

// ─── Component ────────────────────────────────────────────────────────────────

export default function PlayPage() {
  // Canvas refs
  const backgroundRef = useRef<HTMLCanvasElement>(null);
  const foregroundRef = useRef<HTMLCanvasElement>(null);
  const itemsRef = useRef<HTMLCanvasElement>(null);
  const techosRef = useRef<HTMLCanvasElement>(null);
  const textosRef = useRef<HTMLCanvasElement>(null);
  const inputChatRef = useRef<HTMLInputElement>(null);
  const consoleRef = useRef<HTMLDivElement>(null);

  // Redirect to /home if the page was loaded directly (not via character select).
  // Use a ref so the value is computed once and stable across StrictMode double-renders.
  const navigate = useNavigate();
  const [expShowPercent, setExpShowPercent] = useState(false);
  const isReloadRef = useRef(!sessionStorage.getItem('ao_play_ready'));

  useEffect(() => {
    if (isReloadRef.current) {
      navigate('/home', { replace: true });
    } else {
      sessionStorage.removeItem('ao_play_ready');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Engine instance (mutable, not reactive)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const engineRef = useRef<any>(null);
  const clickUseRef = useRef(0);
  const lastClickIdItemRef = useRef(0);

  // Zustand store
  const {
    loading,
    mapasToLoad,
    mapasCargados,
    user,
    messagesConsole,
    crosshair,
    nameMap,
    showInputText,
    textDialog,
    showModalTrade,
    cantTrade,
    showModalBoveda,
    showModalTirar,
    tirarItemSlot,
    tirarAmount,
    keyCodeDefault,
    selectItem,
    selectedSpell,
    buffTick,
    activeChatTab,
    setActiveChatTab,
    messagesPrivados,
    unreadPrivados,
  } = useGameStore();
  // buffTick subscription forces re-render each second so buff countdown display stays accurate
  void buffTick;

  // Cast loosely-typed store values
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const trade = useGameStore(s => s.trade) as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const boveda = useGameStore(s => s.boveda) as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const macros = useGameStore(s => s.macros) as Macro[];


  // Game scale to fit viewport
  const [gameScale, setGameScale] = useState(1);
  useEffect(() => {
    const TOP_H = 138; // 120px bar + 6px margin-top + 12px margin-bottom
    const CONTENT_H = 644; // 544 canvas + 92 hotbar + 8 hotbar margin
    const CONTENT_W = 800;
    const RIGHT_W = 296; // 280 rightPanel + 16 padding
    const updateScale = () => {
      const scaleH = (window.innerHeight - TOP_H) / CONTENT_H;
      const scaleW = (window.innerWidth - RIGHT_W) / CONTENT_W;
      setGameScale(Math.min(1, scaleH, scaleW));
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  // Local UI state (not in global store)
  const [debugMode, setDebugMode] = useState(false);
  const debugModeRef = useRef(false);
  const [debugData, setDebugData] = useState<DebugData | null>(null);
  const [showInventary, setShowInventary] = useState(true);
  const [showModalControlPanel, setShowModalControlPanel] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [volume, setVolume] = useState<number>(() => {
    try {
      const v = localStorage.getItem('ao_volume');
      if (v !== null) return Number(v);
    } catch (e) {}
    return 0.5;
  });
  const [tmpKeyCodeDefault, setTmpKeyCodeDefault] = useState<KeyCodeDefault>(() => ({ ...DEFAULT_KEYS }));
  const [charKeyCodeDefault, setCharKeyCodeDefault] = useState<Record<number, string>>({});
  const [gameToast, setGameToast] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  // Sync volume to engine config and persist
  useEffect(() => {
    try {
      const cfg = engineRef.current ? (engineRef.current as any).config : null;
      if (cfg && typeof volume === 'number') cfg.volume = volume;
    } catch (e) {}
    try { localStorage.setItem('ao_volume', String(volume)); } catch (e) {}
  }, [volume]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }, []);
  const [editingMacroIdx, setEditingMacroIdx] = useState<number | null>(null);
  const [castBtnHover, setCastBtnHover] = useState(false);
  const [castBtnActive, setCastBtnActive] = useState(false);
  const [gmPanel, setGmPanel] = useState<{ x: number; y: number } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const buffTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Drag & Drop inventory states ──────────────────────────────────────────────
  const [draggedSlot, setDraggedSlot] = useState<number | null>(null);
  const [dragMousePos, setDragMousePos] = useState<{ x: number; y: number } | null>(null);
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);
  const inventoryContainerRef = useRef<HTMLDivElement>(null);

  // ── helpers ──────────────────────────────────────────────────────────────────

  const showToast = useCallback((message: string, duration = 2500) => {
    setGameToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setGameToast(null), duration);
  }, []);

  const buildCharKeyCodeDefault = useCallback((kcd: KeyCodeDefault) => {
    const eng = engineRef.current;
    const kmap = eng?.engine && (eng as any).config?.keyCodeMap;
    const result: Record<number, string> = {};
    Object.keys(kcd).forEach(k => {
      const keyCode = kcd[Number(k)];
      let fromChar = String.fromCharCode(keyCode);
      if (kmap?.[keyCode]) fromChar = kmap[keyCode];
      result[Number(k)] = fromChar;
    });
    setCharKeyCodeDefault(result);
  }, []);

  // ── Mount: init engine ────────────────────────────────────────────────────────

  useEffect(() => {
    if (isReloadRef.current) return; // Prevent starting engine/ws when user refreshed the /play route
    if (
      !backgroundRef.current || !foregroundRef.current ||
      !itemsRef.current || !techosRef.current || !textosRef.current
    ) return;

    // Load persisted keys
    const savedKeys = window.localStorage.getItem('defaultKeys');
    let initialKeys: KeyCodeDefault = { ...DEFAULT_KEYS };
    if (savedKeys) {
      try { initialKeys = { ...JSON.parse(savedKeys) }; } catch {}
    }
    useGameStore.getState().setKeyCodeDefault(initialKeys);
    setTmpKeyCodeDefault({ ...initialKeys });

    // Load persisted macros
    const idCharacter = window.localStorage.getItem('idCharacter');
    const macroKey = idCharacter ? `macros_${idCharacter}` : 'macros';
    const savedMacros = window.localStorage.getItem(macroKey);
    if (savedMacros) {
      try { useGameStore.getState().setMacros(JSON.parse(savedMacros)); } catch {}
    } else {
      useGameStore.getState().setMacros([...DEFAULT_MACROS]);
    }

    const instances = createEngine({
      background: backgroundRef.current!,
      techos: techosRef.current!,
      foreground: foregroundRef.current!,
      items: itemsRef.current!,
      textos: textosRef.current!,
    });
    engineRef.current = instances;

    buildCharKeyCodeDefault(initialKeys);

    // If resources were pre-loaded at Home, skip the loading screen entirely
    if (instances.inits.loaded && Object.keys(instances.inits.mapa).length >= 290) {
      useGameStore.getState().setLoading(false);
    }

    (async () => {
      await instances.engine.initCanvas();
      instances.connection.startWebSocket();
      instances.engine.loop();
      instances.config.engineStart = true;
    })();

    buffTimerRef.current = setInterval(() => {
      useGameStore.getState().tickBuff();
    }, 1000);

    document.oncontextmenu = e => {
      e.stopPropagation();
      return false;
    };

    return () => {
      if (buffTimerRef.current) clearInterval(buffTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      document.oncontextmenu = null;
      // Close WebSocket on unmount to prevent StrictMode double-connect issues
      const eng = engineRef.current as any;
      if (eng?.config?.ws) {
        eng.config.ws.onclose = null;
        eng.config.ws.close();
        eng.config.ws = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Debug overlay data refresh ────────────────────────────────────────────────

  useEffect(() => {
    const R = 3;
    const interval = setInterval(() => {
      if (!debugModeRef.current) return;
      const eng = engineRef.current as any;
      if (!eng) return;
      const user = eng.user;
      const map = eng.config.mapNumber;
      const inits = eng.inits;
      const engine = eng.engine;
      if (!user?.pos || !inits?.mapa) return;
      const { x, y } = user.pos;
      // Visual position accounts for ongoing animation offset
      const visualX = x - (user.addtoUserPos?.x ?? 0);
      const visualY = y - (user.addtoUserPos?.y ?? 0);
      const grid: DebugCell[] = [];
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          const ax = visualX + dx, ay = visualY + dy;
          const tile = inits.mapa[map]?.[ay]?.[ax];
          const cell = inits.mapData[map]?.[ay]?.[ax];
          const occupantId = cell?.id;
          const occupant = occupantId ? engine.personajes[occupantId] : null;
          grid.push({
            rx: dx, ry: dy, ax, ay,
            blocked: !!(tile?.b),
            exit: tile?.tileExit ?? null,
            name: occupant?.nameCharacter ?? '',
            isNpc: !!(occupant?.isNpc),
            isPlayer: !!(occupantId && !occupant?.isNpc),
            hasObj: !!(tile?.o),
          });
        }
      }
      setDebugData({ x: visualX, y: visualY, map, grid });
    }, 100);
    return () => clearInterval(interval);
  }, []);

  // ── Keyboard handler ──────────────────────────────────────────────────────────

  // Auto-scroll when new messages arrive, but only if user is near bottom
  useEffect(() => {
    const el = consoleRef.current;
    if (!el) return;
    // Ensure the console stays pinned to the visual bottom when new messages arrive.
    // Use direct assignment as it's the most robust across browsers.
    try { el.scrollTop = el.scrollHeight; } catch (e) { /* ignore */ }
  }, [messagesConsole, messagesPrivados]);

  // When switching to PRIVADOS tab, always jump to bottom so newest messages are visible
  useEffect(() => {
    const el = consoleRef.current;
    if (!el) return;
    if (activeChatTab === 'PRIVADOS') {
      try {
        el.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (e) {
        el.scrollTop = 0;
      }
    }
  }, [activeChatTab]);

  useEffect(() => {
    const handleKeyUp = (e: KeyboardEvent) => {
      const { selectItem, showInputText, textDialog, keyCodeDefault, macros } = useGameStore.getState();
      const instances = engineRef.current;
      if (!instances) return;
      const { engine, pkg, game, general, config } = instances as any;
      const keyCode = e.keyCode;

      // Usar
      if (keyCode === keyCodeDefault[NAME_KEY_CODE.usar] && !showInputText) {
        if (selectItem) game.useItem(selectItem);
      }

      // Equipar
      if (keyCode === keyCodeDefault[NAME_KEY_CODE.equipar] && !showInputText) {
        const item = selectItem != null ? (instances as any).user.items?.[selectItem] : null;
        if (selectItem && item) game.equiparItem(selectItem, item.idItem);
      }

      // Agarrar
      if (keyCode === keyCodeDefault[NAME_KEY_CODE.agarrar] && !showInputText) {
        pkg.setPackageID(pkg.serverPacketID.agarrarItem);
        config.ws?.send(pkg.dataSend());
      }

      // Tirar
      if (keyCode === keyCodeDefault[NAME_KEY_CODE.tirar] && !showInputText) {
        if (selectItem) {
          useGameStore.getState().setShowModalTirar(true);
          useGameStore.getState().setTirarItemSlot(selectItem);
          useGameStore.getState().setTirarAmount(1);
        }
      }

      // Enter / Numpad Enter
      if (keyCode === 13 || keyCode === 108) {
        if (showInputText) {
          if (textDialog.trim()) {
            const store = useGameStore.getState();
            let toSend = textDialog.trim();
            // If PRIVADOS tab is active and message is not a command, auto-prefix with last recipient
            if (store.activeChatTab === 'PRIVADOS' && !toSend.startsWith('/')) {
              const last = store.lastPrivateRecipient;
              if (last) toSend = `/w ${last} ${toSend}`;
            }
            // If user explicitly used /w, remember the target as lastPrivateRecipient
            if (toSend.toLowerCase().startsWith('/w ')) {
              const parts = toSend.split(' ');
              if (parts[1]) useGameStore.getState().setLastPrivateRecipient(parts[1]);
            }
            general.sendDialog(toSend);
          }
          useGameStore.getState().setTextDialog('');
          useGameStore.getState().setShowInputText(false);
          // Remove focus from input so engine movement keys resume immediately
          try { inputChatRef.current?.blur(); } catch (err) { /* ignore */ }
        } else {
          useGameStore.getState().setTextDialog('');
          useGameStore.getState().setShowConsole(true);
          useGameStore.getState().setShowInputText(true);
          requestAnimationFrame(() => inputChatRef.current?.focus());
        }
      }

      // ESC
      if (keyCode === 27 && showInputText) {
        useGameStore.getState().setShowInputText(false);
        try { inputChatRef.current?.blur(); } catch (err) { /* ignore */ }
      }

      // Meditar
      if (keyCode === keyCodeDefault[NAME_KEY_CODE.meditar] && !showInputText) {
        general.sendDialog('/meditar');
      }

      // Ocultar
      if (keyCode === keyCodeDefault[NAME_KEY_CODE.ocultar] && !showInputText) {
        const instances = engineRef.current as any;
        if (instances) {
          instances.pkg.setPackageID(instances.pkg.serverPacketID.requestOcultar);
          instances.config.ws?.send(instances.pkg.dataSend());
        }
      }

      // Macros
      if (!showInputText) {
        const storeMacros = useGameStore.getState().macros as Macro[];
        const hit = storeMacros.find((m: Macro) => m.key === keyCode);
        if (hit) {
          const { user: storeUser } = useGameStore.getState();
          if (hit.spellId) {
            if ((instances as any).user.maxMana > 0) {
                  const wasAlreadySelected = config.hechizoSelected === hit.spellId;
                  config.hechizoSelected = hit.spellId;
                  useGameStore.getState().setCrosshair(true);
                  // Only reset timer when selecting a NEW spell (not if already selected)
                  if (!wasAlreadySelected) {
                    try { config.timeSpellStart = +Date.now() - config.intervalSpell - 1; } catch (e) {}
                    game.writeConsole('Haz click sobre el objetivo...', 'gray');
                  }
            }
          } else if (hit.itemId) {
            const items = storeUser.items as any;
            const slot = Object.keys(items || {}).find(k => items[k] && items[k].idItem === hit.itemId);
            if (slot) game.useItem(Number(slot));
          }
        }
      }

      // Seguro
      if (keyCode === keyCodeDefault[NAME_KEY_CODE.seguro] && !showInputText) {
        config.seguroActivado = !config.seguroActivado;
        pkg.setPackageID(pkg.serverPacketID.changeSeguro);
        config.ws?.send(pkg.dataSend());
      }

      // Atacar
      if (keyCode === keyCodeDefault[NAME_KEY_CODE.atacar]) {
        if (+Date.now() - config.timeHitStart > config.intervalHit) {
          engine.hit();
        }
      }

      // Prevent ctrl+S/W/D from leaving page
      if (e.ctrlKey) {
        const c = e.which || keyCode;
        if ([83, 87, 68].includes(c)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const { showInputText } = useGameStore.getState();
      // Prevent TAB from moving browser focus while playing
      if (e.keyCode === 9 && !showInputText) e.preventDefault();
      // F3 toggles debug overlay
      if (e.keyCode === 114) {
        e.preventDefault();
        debugModeRef.current = !debugModeRef.current;
        setDebugMode(debugModeRef.current);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keyup', handleKeyUp);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // ── ESC: close any open modal ─────────────────────────────────────────────
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const st = useGameStore.getState();
      if (st.showInputText) return; // chat input gets it first
      if (st.showModalTrade)  { st.setShowModalTrade(false); st.setCantTrade(1); return; }
      if (st.showModalBoveda) { st.setShowModalBoveda(false); return; }
      if (st.showModalTirar)  { st.setShowModalTirar(false); return; }
      if (showModalControlPanel) { setShowModalControlPanel(false); return; }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [showModalControlPanel]);

  // ── Drag & Drop global handlers ───────────────────────────────────────────────
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (draggedSlot !== null) {
        setDragMousePos({ x: e.clientX, y: e.clientY });
        
        // Calculate which slot we're hovering over
        const container = inventoryContainerRef.current;
        if (container) {
          const slots = container.querySelectorAll('[data-slot]');
          let foundSlot: number | null = null;
          
          slots.forEach((slotEl) => {
            const rect = slotEl.getBoundingClientRect();
            if (
              e.clientX >= rect.left &&
              e.clientX <= rect.right &&
              e.clientY >= rect.top &&
              e.clientY <= rect.bottom
            ) {
              foundSlot = parseInt(slotEl.getAttribute('data-slot') || '0');
            }
          });
          
          setHoverSlot(foundSlot);
        }
      }
    };

    const handleMouseUp = () => {
      if (draggedSlot !== null && hoverSlot !== null && hoverSlot !== draggedSlot) {
        const instances = engineRef.current;
        if (instances) {
          const { pkg, config } = instances as any;
          pkg.setPackageID(pkg.serverPacketID.dragItemEnInventario);
          pkg.writeByte(draggedSlot);
          pkg.writeByte(hoverSlot);
          config.ws?.send(pkg.dataSend());
        }
      }
      // Always reset drag state after mouseUp
      setDraggedSlot(null);
      setDragMousePos(null);
      setHoverSlot(null);
    };

    if (draggedSlot !== null) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggedSlot, hoverSlot]);

  // ── Canvas click ──────────────────────────────────────────────────────────────

  const handleClickCanvas = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const el = e.target as HTMLCanvasElement;
    const rect = el.getBoundingClientRect();
    const xCanvas = (e.clientX - rect.left) * (800 / rect.width);
    const yCanvas = (e.clientY - rect.top) * (544 / rect.height);
    const usr = engineRef.current ? (engineRef.current as any).user : null;
    if (!usr) return;
    const posX = Math.round(usr.pos.x + xCanvas / 32 - 800 / 64);  // V_X=13: center at 800/2=400
    const posY = Math.round(usr.pos.y + yCanvas / 32 - 544 / 64);  // V_Y=9: center at 544/2=272
    engineRef.current?.engine.clickCanvas({ x: posX, y: posY });
  }, []);

  // ── Item selection ────────────────────────────────────────────────────────────

  const handleSelectItem = useCallback((i: number) => {
    useGameStore.getState().setSelectItem(i);
    useGameStore.getState().setSelectedSpell(null);
    if (clickUseRef.current > 1 && lastClickIdItemRef.current === i) {
      clickUseRef.current = 0;
      engineRef.current && (engineRef.current as any).game.useItem(i);
    }
    clickUseRef.current++;
    lastClickIdItemRef.current = i;
  }, []);

  // ── Drag Item Inventory ───────────────────────────────────────────────────────

  const handleDragItem = useCallback((fromSlot: number, toSlot: number) => {
    const instances = engineRef.current;
    if (!instances) return;
    const { pkg, config } = instances as any;
    
    pkg.setPackageID(pkg.serverPacketID.dragItemEnInventario);
    pkg.writeByte(fromSlot);
    pkg.writeByte(toSlot);
    config.ws?.send(pkg.dataSend());

    // Reset drag state
    setDraggedSlot(null);
    setDragMousePos(null);
    setHoverSlot(null);
  }, []);

  // ── Trade ─────────────────────────────────────────────────────────────────────

  const closeModalTrade = () => {
    useGameStore.getState().setShowModalTrade(false);
    useGameStore.getState().setCantTrade(1);
  };
  const closeModalBoveda = () => useGameStore.getState().setShowModalBoveda(false);

  const selectItemUserTrade = (i: number) => {
    const t = useGameStore.getState().trade as any;
    const item = t.itemsUser[i];
    useGameStore.getState().setTrade({
      ...t,
      idPosInv: i,
      titleItem: item?.name || '',
      infoItem: item?.info || '',
      imgItem: item?.imgItem || '',
      goldItem: item?.gold || '',
    } as any);
  };

  const selectItemTrade = (i: number) => {
    const t = useGameStore.getState().trade as any;
    const item = t.itemsTrade[i];
    useGameStore.getState().setTrade({
      ...t,
      idPosTrade: i,
      titleItem: item?.name || '',
      infoItem: item?.info || '',
      imgItem: item?.imgItem || '',
      goldItem: item?.gold || '',
    } as any);
  };

  const buyTrade = () => {
    const state = useGameStore.getState();
    const t = state.trade as any;
    const qty = state.cantTrade;
    const instances = engineRef.current as any;
    if (!instances || t.idPosTrade === null || t.idPosTrade === undefined) return;
    instances.pkg.setPackageID(instances.pkg.serverPacketID.buyItem);
    // Send the server-side idPos for the selected trade item (may differ
    // from the displayed index if some NPC items were filtered out).
    const selected = t.itemsTrade[t.idPosTrade];
    const serverIdPos = selected?.idPos ?? t.idPosTrade;
    instances.pkg.writeByte(serverIdPos);
    instances.pkg.writeShort(qty);
    instances.config.ws?.send(instances.pkg.dataSend());
  };

  const sellTrade = () => {
    const { trade: t, cantTrade: qty } = useGameStore.getState();
    const instances = engineRef.current as any;
    if (!instances || !t.idPosInv) return;
    instances.pkg.setPackageID(instances.pkg.serverPacketID.sellItem);
    instances.pkg.writeByte(t.idPosInv);
    instances.pkg.writeShort(qty);
    instances.config.ws?.send(instances.pkg.dataSend());
  };

  // ── Bóveda ────────────────────────────────────────────────────────────────────

  const selectItemBoveda = (i: number) => {
    const b = useGameStore.getState().boveda as any;
    const item = b.itemsBoveda[i];
    useGameStore.getState().setBoveda({
      ...b,
      idPosBoveda: i,
      titleItem: item?.name || '',
      infoItem: item?.info || '',
      imgItem: item?.imgItem || '',
      retirarAmount: 1,
    } as any);
  };

  const selectItemInvBoveda = (i: number) => {
    const b = useGameStore.getState().boveda as any;
    const item = b.itemsUser[i];
    useGameStore.getState().setBoveda({
      ...b,
      idPosInv: i,
      titleItem: item?.name || '',
      infoItem: item?.info || '',
      imgItem: item?.imgItem || '',
      depositAmount: 1,
    } as any);
  };

  const depositarBoveda = () => {
    const b = useGameStore.getState().boveda as any;
    const instances = engineRef.current as any;
    if (!instances || !b.idPosInv) return;
    const maxCant = b.itemsUser[b.idPosInv]?.cant || 1;
    const qty = Math.max(1, Math.min(parseInt(String(b.depositAmount)) || maxCant, maxCant));
    instances.pkg.setPackageID(instances.pkg.serverPacketID.depositBoveda);
    instances.pkg.writeByte(b.idPosInv);
    instances.pkg.writeShort(qty);
    instances.config.ws?.send(instances.pkg.dataSend());
  };

  const depositarBovedaStack = () => {
    const b = useGameStore.getState().boveda as any;
    const instances = engineRef.current as any;
    if (!instances || !b.idPosInv) return;
    const cant = b.itemsUser[b.idPosInv]?.cant || 1;
    instances.pkg.setPackageID(instances.pkg.serverPacketID.depositBoveda);
    instances.pkg.writeByte(b.idPosInv);
    instances.pkg.writeShort(cant);
    instances.config.ws?.send(instances.pkg.dataSend());
  };

  const retirarBovedaStack = () => {
    const b = useGameStore.getState().boveda as any;
    const instances = engineRef.current as any;
    if (!instances || !b.idPosBoveda) return;
    const cant = b.itemsBoveda[b.idPosBoveda]?.cant || 1;
    instances.pkg.setPackageID(instances.pkg.serverPacketID.retirarBoveda);
    instances.pkg.writeByte(b.idPosBoveda);
    instances.pkg.writeShort(cant);
    instances.config.ws?.send(instances.pkg.dataSend());
  };

  const retirarBoveda = () => {
    const b = useGameStore.getState().boveda as any;
    const instances = engineRef.current as any;
    if (!instances || !b.idPosBoveda) return;
    const maxCant = b.itemsBoveda[b.idPosBoveda]?.cant || 1;
    const qty = Math.max(1, Math.min(parseInt(String(b.retirarAmount)) || maxCant, maxCant));
    instances.pkg.setPackageID(instances.pkg.serverPacketID.retirarBoveda);
    instances.pkg.writeByte(b.idPosBoveda);
    instances.pkg.writeShort(qty);
    instances.config.ws?.send(instances.pkg.dataSend());
  };

  const depositarBovedaOro = () => {
    const b = useGameStore.getState().boveda as any;
    const instances = engineRef.current as any;
    if (!instances) return;
    const amount = parseInt(String(b.oroAmount));
    if (!amount || amount <= 0 || amount > b.oroUser) return;
    instances.pkg.setPackageID(instances.pkg.serverPacketID.depositBovedaOro);
    instances.pkg.writeInt(amount);
    instances.config.ws?.send(instances.pkg.dataSend());
  };

  const retirarBovedaOro = () => {
    const b = useGameStore.getState().boveda as any;
    const instances = engineRef.current as any;
    if (!instances) return;
    const amount = parseInt(String(b.oroAmount));
    if (!amount || amount <= 0 || amount > b.oroBoveda) return;
    instances.pkg.setPackageID(instances.pkg.serverPacketID.retirarBovedaOro);
    instances.pkg.writeInt(amount);
    instances.config.ws?.send(instances.pkg.dataSend());
  };

  const depositarBovedaTodo = () => {
    const b = useGameStore.getState().boveda as any;
    const instances = engineRef.current as any;
    if (!instances || !b.itemsUser) return;
    Object.entries(b.itemsUser).forEach(([slot, item]: any) => {
      if (!item || item.equipped) return;
      instances.pkg.setPackageID(instances.pkg.serverPacketID.depositBoveda);
      instances.pkg.writeByte(Number(slot));
      instances.pkg.writeShort(item.cant || 1);
      instances.config.ws?.send(instances.pkg.dataSend());
    });
  };

  const retirarBovedaTodo = () => {
    const b = useGameStore.getState().boveda as any;
    const instances = engineRef.current as any;
    if (!instances || !b.itemsBoveda) return;
    Object.entries(b.itemsBoveda).forEach(([slot, item]: any) => {
      if (!item) return;
      instances.pkg.setPackageID(instances.pkg.serverPacketID.retirarBoveda);
      instances.pkg.writeByte(Number(slot));
      instances.pkg.writeShort(item.cant || 1);
      instances.config.ws?.send(instances.pkg.dataSend());
    });
  };

  // ── Tirar ─────────────────────────────────────────────────────────────────────

  const confirmarTirar = () => {
    const { tirarItemSlot: slot, tirarAmount: amt } = useGameStore.getState();
    const instances = engineRef.current as any;
    if (!instances || !slot || amt < 1) return;
    instances.pkg.setPackageID(instances.pkg.serverPacketID.tirarItem);
    instances.pkg.writeInt(slot);
    instances.pkg.writeInt(Number(amt));
    instances.config.ws?.send(instances.pkg.dataSend());
    useGameStore.getState().setShowModalTirar(false);
    useGameStore.getState().setTirarItemSlot(0);
    useGameStore.getState().setTirarAmount(1);
  };

  const tirarTodo = () => {
    const { tirarItemSlot: slot } = useGameStore.getState();
    const instances = engineRef.current as any;
    if (!instances || !slot) return;
    instances.pkg.setPackageID(instances.pkg.serverPacketID.tirarItem);
    instances.pkg.writeInt(slot);
    instances.pkg.writeInt(10000);
    instances.config.ws?.send(instances.pkg.dataSend());
    useGameStore.getState().setShowModalTirar(false);
    useGameStore.getState().setTirarItemSlot(0);
    useGameStore.getState().setTirarAmount(1);
  };

  // ── Spells ────────────────────────────────────────────────────────────────────

  const castSelectedSpell = () => {
    const { selectedSpell: sp } = useGameStore.getState();
    if (!sp) return;
    const instances = engineRef.current as any;
    if (!instances || !instances.user.maxMana) return;
    const wasAlreadySelected = instances.config.hechizoSelected === sp;
    instances.config.hechizoSelected = sp;
    useGameStore.getState().setCrosshair(true);
    // Only reset timer when selecting a NEW spell
    if (!wasAlreadySelected) {
      try { instances.config.timeSpellStart = +Date.now() - instances.config.intervalSpell - 1; } catch (e) {}
      instances.game.writeConsole('Haz click sobre el objetivo...', 'gray');
    }
  };

  const moveSpell = (e: React.MouseEvent, idPos: number, direction: 'up' | 'down') => {
    e.stopPropagation();
    const instances = engineRef.current as any;
    if (!instances) return;
    const spells = instances.user.spells as Record<number, any>;
    const sortedKeys = Object.keys(spells).map(Number).sort((a, b) => a - b);
    const currentIndex = sortedKeys.indexOf(idPos);
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= sortedKeys.length) return;
    const targetPos = sortedKeys[targetIndex];
    const newSpells = { ...spells };
    const temp = newSpells[idPos];
    newSpells[idPos] = newSpells[targetPos];
    newSpells[targetPos] = temp;
    instances.user.spells = newSpells;

    instances.pkg.setPackageID(instances.pkg.serverPacketID.moveSpell);
    instances.pkg.writeByte(idPos);
    instances.pkg.writeByte(direction === 'up' ? 0 : 1);
    instances.config.ws?.send(instances.pkg.dataSend());

    // Sync to store and follow the moved spell
    const su = useGameStore.getState().user;
    useGameStore.getState().setUser({ ...su, spells: newSpells });
    useGameStore.getState().setSelectedSpell(targetPos);
  };

  // ── Keys config ───────────────────────────────────────────────────────────────

  const handleKeyDefault = (e: React.KeyboardEvent<HTMLInputElement>, keyType: number) => {
    // Robust extraction of numeric keyCode (handles space and modern event shapes)
    let keyCode = (e as any).keyCode || (e as any).which || 0;
    if (!keyCode) {
      const k = (e as any).key;
      if (k === ' ') keyCode = 32;
      else if (typeof k === 'string' && k.length === 1) keyCode = k.toUpperCase().charCodeAt(0);
    }
    const alreadyIndex = Object.keys(tmpKeyCodeDefault).find(k => tmpKeyCodeDefault[Number(k)] === keyCode);
    if (alreadyIndex !== undefined && alreadyIndex !== null) {
      // If the key is already assigned to another action, swap the assignments
      const otherKeyType = Number(alreadyIndex);
      const prevKey = tmpKeyCodeDefault[keyType] || 0;
      const instances = engineRef.current as any;
      let fromChar = '';
      if (instances?.config?.keyCodeMap?.[keyCode]) fromChar = instances.config.keyCodeMap[keyCode];
      else fromChar = String.fromCharCode(keyCode);
      if (!fromChar || String(fromChar).trim() === '') fromChar = instances?.config?.keyCodeMap?.[32] || 'Space';
      setTmpKeyCodeDefault(prev => {
        const next = { ...prev } as Record<number, number>;
        next[otherKeyType] = prevKey;
        next[keyType] = keyCode;
        return next;
      });
      setCharKeyCodeDefault(prev => {
        const next: Record<number, string> = { ...prev };
        const prevLabel = prev[keyType] || (prevKey ? String.fromCharCode(prevKey) : '');
        next[otherKeyType] = prevLabel;
        next[keyType] = fromChar;
        return next;
      });
    } else {
      const instances = engineRef.current as any;
      let fromChar = '';
      if (instances?.config?.keyCodeMap?.[keyCode]) fromChar = instances.config.keyCodeMap[keyCode];
      else fromChar = String.fromCharCode(keyCode);
      if (!fromChar || String(fromChar).trim() === '') fromChar = instances?.config?.keyCodeMap?.[32] || 'Space';
      setTmpKeyCodeDefault(prev => ({ ...prev, [keyType]: keyCode }));
      setCharKeyCodeDefault(prev => ({ ...prev, [keyType]: fromChar }));
    }
  };

  const restoreDefaultKeys = () => {
    window.localStorage.setItem('defaultKeys', JSON.stringify(DEFAULT_KEYS));
    useGameStore.getState().setKeyCodeDefault({ ...DEFAULT_KEYS });
    setTmpKeyCodeDefault({ ...DEFAULT_KEYS });
    buildCharKeyCodeDefault({ ...DEFAULT_KEYS });
  };

  const saveChangesKeys = () => {
    window.localStorage.setItem('defaultKeys', JSON.stringify(tmpKeyCodeDefault));
    useGameStore.getState().setKeyCodeDefault({ ...tmpKeyCodeDefault });
    showToast('Teclas guardadas.');
  };

  const saveMacro = (i: number, patch: Partial<Macro>) => {
    const currentMacros = useGameStore.getState().macros as Macro[];
    const next: Macro[] = currentMacros.map((m: Macro, j: number) => j === i ? { ...m, ...patch } : m);
    const idCharacter = window.localStorage.getItem('idCharacter');
    const macroKey = idCharacter ? `macros_${idCharacter}` : 'macros';
    window.localStorage.setItem(macroKey, JSON.stringify(next));
    useGameStore.getState().setMacros(next);
    setEditingMacroIdx(null);
  };

  // ── Render helpers ────────────────────────────────────────────────────────────

  const renderBoxItems = () => {
    const items = user.items || {};
    const initsRef = engineRef.current ? (engineRef.current as any).inits : null;
    const html = [];
    for (let i = 1; i < 25; i++) {
      const item = (items as any)[i];
      const grhNumFile = item && initsRef ? initsRef.graphics[item.grhIndex]?.numFile : null;
      const isDragging = draggedSlot === i;
      const isHovering = hoverSlot === i && draggedSlot !== null && draggedSlot !== i;
      
      html.push(
        <div
          key={i}
          data-slot={i}
          className={`${s.itemCell} ${selectItem === i ? s.itemCellSelected : ''} ${item && !item.validUser ? s.itemCellInvalid : ''}`}
          onClick={() => {
            if (draggedSlot === null) {
              handleSelectItem(i);
            }
          }}
          onDoubleClick={() => { 
            if (item && draggedSlot === null) {
              (engineRef.current as any)?.game.equiparItem(i, item.idItem);
            }
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            if (item && draggedSlot === null) {
              setDraggedSlot(i);
              setDragMousePos({ x: e.clientX, y: e.clientY });
            }
          }}
          onMouseLeave={() => {
            if (hoverSlot === i) {
              setHoverSlot(null);
            }
          }}
          style={{
            opacity: isDragging ? 0.3 : 1,
            outline: isHovering ? '2px solid #d4a84b' : 'none',
            cursor: draggedSlot !== null ? 'grabbing' : 'pointer',
          }}
        >
          {grhNumFile && (
            <div className={s.itemGraphic} style={{ backgroundImage: `url("/static/graficos/${grhNumFile}.png")` }} />
          )}
          {item?.cant > 1 && (
            <span className={s.itemCount}>{item.cant}</span>
          )}
          {!!item?.equipped && (
            <span className={s.itemEquipped}>E</span>
          )}
        </div>
      );
    }
    return html;
  };

  const renderBoxSpells = () => {
    const spells = user.spells || {};
    const sortedKeys = Object.keys(spells).map(Number).sort((a, b) => a - b);
    return sortedKeys.map((idPos, index) => {
      const spell = (spells as any)[idPos];
      if (!spell) return null;
      return (
        <div
          key={idPos}
          className={`${s.spellItem} ${selectedSpell === idPos ? s.spellItemSelected : ''}`}
          onClick={() => { useGameStore.getState().setSelectedSpell(idPos); useGameStore.getState().setSelectItem(null); }}
          onDoubleClick={() => {
            useGameStore.getState().setSelectedSpell(idPos);
            const instances = engineRef.current as any;
            if (instances?.user.maxMana > 0) {
              const wasAlreadySelected = instances.config.hechizoSelected === idPos;
              instances.config.hechizoSelected = idPos;
              useGameStore.getState().setCrosshair(true);
              if (!wasAlreadySelected) {
                try { instances.config.timeSpellStart = +Date.now() - instances.config.intervalSpell - 1; } catch (e) {}
                instances.game.writeConsole('Haz click sobre el objetivo...', 'gray');
              }
            }
          }}
        >
          <span className={`${s.spellName} ${selectedSpell === idPos ? s.spellNameSelected : ''}`}>{spell.name}</span>
        </div>
      );
    });
  };

  const renderBoxItemsTrade = () => {
    const html = [];
    for (let i = 0; i < 25; i++) {
      const item = trade.itemsTrade[i];
      const invalid = !!(item && !item.validUser);
      html.push(
        <div
          key={i}
          onClick={() => selectItemTrade(i)}
          style={{
            width: 40, height: 40, position: 'relative',
            border: trade.idPosTrade === i ? '1px solid #d4a84b' : '1px solid #333',
            backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center',
            backgroundImage: item ? `url("${item.imgItem}")` : 'none',
            cursor: 'pointer', backgroundColor: '#1a1a1a',
          }}
        >
          {invalid && <div style={{ position: 'absolute', inset: 0, background: 'rgba(255,70,70,0.32)', pointerEvents: 'none' }} />}
        </div>
      );
    }
    return html;
  };

  const renderBoxItemsUserTrade = () => {
    const html = [];
    for (let i = 1; i < 26; i++) {
      const item = trade.itemsUser[i];
      const invalid = !!(item && !item.validUser);
      html.push(
        <div
          key={i}
          onClick={() => selectItemUserTrade(i)}
          style={{
            width: 40, height: 40, position: 'relative',
            border: trade.idPosInv === i ? '1px solid #d4a84b' : '1px solid #333',
            backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center',
            backgroundImage: item ? `url("${item.imgItem}")` : 'none',
            cursor: 'pointer', backgroundColor: '#1a1a1a',
          }}
        >
          {invalid && <div style={{ position: 'absolute', inset: 0, background: 'rgba(255,70,70,0.32)', pointerEvents: 'none' }} />}
          {item?.cant > 1 && <span style={{ position: 'absolute', bottom: 0, right: 1, fontSize: 9, color: '#fff' }}>{item.cant}</span>}
          {!!item?.equipped && <span style={{ position: 'absolute', top: 0, left: 1, fontSize: 9, color: '#ffffff', border: '1px solid #000' }}>E</span>}
        </div>
      );
    }
    return html;
  };

  const renderBoxItemsBoveda = () => {
    const slots = [];
    for (let i = 1; i <= 20; i++) {
      const item = boveda.itemsBoveda[i];
      slots.push(
        <div
          key={i}
          onClick={() => selectItemBoveda(i)}
          style={{
            width: 36, height: 36, border: boveda.idPosBoveda === i ? '1px solid #d4a84b' : '1px solid #333',
            backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center',
            backgroundImage: item ? `url("${item.imgItem}")` : 'none',
            cursor: 'pointer', backgroundColor: '#1a1a1a', position: 'relative',
          }}
        >
          {item?.cant > 1 && <span style={{ position: 'absolute', bottom: 0, right: 1, fontSize: 9, color: '#fff' }}>{item.cant}</span>}
        </div>
      );
    }
    return slots;
  };

  const renderBoxInvBoveda = () => {
    const slots = [];
    for (let i = 1; i <= 24; i++) {
      const item = boveda.itemsUser[i];
      const invalid = !!(item && !item.validUser);
      slots.push(
        <div
          key={i}
          onClick={() => selectItemInvBoveda(i)}
          style={{
            width: 36, height: 36, border: boveda.idPosInv === i ? '1px solid #d4a84b' : '1px solid #333',
            backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center',
            backgroundImage: item ? `url("${item.imgItem}")` : 'none',
            cursor: 'pointer', backgroundColor: '#1a1a1a', position: 'relative',
          }}
        >
          {item?.cant > 1 && <span style={{ position: 'absolute', bottom: 0, right: 1, fontSize: 9, color: '#fff' }}>{item.cant}</span>}
          {!!item?.equipped && <span style={{ position: 'absolute', top: 0, left: 1, fontSize: 10, color: '#ffffff' }}>E</span>}
        </div>
      );
    }
    return slots;
  };

  // ── derived values ────────────────────────────────────────────────────────────

  const config = engineRef.current ? (engineRef.current as any).config : null;
  const mapNumber = config?.mapNumber || 0;
  const now = Date.now();
  const fuerzaBuffed = (user as any).buffFuerzaExpiry > now;
  const agilidadBuffed = (user as any).buffAgilidadExpiry > now;
  const fuerzaSecsLeft = fuerzaBuffed ? Math.ceil(((user as any).buffFuerzaExpiry - now) / 1000) : 0;
  const agilidadSecsLeft = agilidadBuffed ? Math.ceil(((user as any).buffAgilidadExpiry - now) / 1000) : 0;

  const tirarItem = tirarItemSlot ? (user.items as any)?.[tirarItemSlot] : null;
  const initsObj = engineRef.current ? (engineRef.current as any).inits : null;

  const selectedItem = selectItem && user.items ? (user.items as any)[selectItem] : null;
  const selectedSpellData = selectedSpell && user.spells ? (user.spells as any)[selectedSpell] : null;

  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <>
      {/* Loading screen */}
      {loading && (
        <div className={s.loadingScreen}>
          <div className={s.loadingText}>
            {mapasToLoad > 0
              ? `Cargando mapas... ${mapasCargados} / ${mapasToLoad}`
              : 'Conectando...'}
          </div>
          <div className={s.loadingBarTrack}>
            <div
              className={s.loadingBarFill}
              style={{ width: mapasToLoad > 0 ? `${(mapasCargados / mapasToLoad) * 100}%` : '5%' }}
            />
          </div>
        </div>
      )}

      {/* Control Panel Modal */}
      {showModalControlPanel && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.65)' }} onClick={() => { setShowModalControlPanel(false); setShowExitConfirm(false); }} />
          <div style={{
            position: 'relative', background: '#111', border: '1px solid #2a2a2a',
            borderRadius: 12, padding: '24px 28px', minWidth: 360, zIndex: 1,
            boxShadow: '0 16px 48px rgba(0,0,0,0.85)',
          }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <span style={{ color: '#d4a84b', fontWeight: 700, fontSize: 15, letterSpacing: 3 }}>OPCIONES</span>
              <button onClick={() => { setShowModalControlPanel(false); setShowExitConfirm(false); }} style={{ background: 'none', border: 'none', color: '#555', cursor: 'pointer', fontSize: 16, lineHeight: 1, padding: '2px 6px', borderRadius: 4 }}>✕</button>
            </div>

            {/* Reorganized Settings: Sound, Movement, Actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* SOUND (top) */}
              <div>
                <div style={{ color: '#444', fontSize: 10, fontWeight: 700, letterSpacing: 2.5, marginBottom: 8 }}>SONIDO</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#0f0f0f', padding: 10, borderRadius: 8, border: '1px solid #222' }}>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={volume}
                    onChange={e => setVolume(Number(e.target.value))}
                    style={{ flex: 1 }}
                  />
                  <div style={{ width: 56, textAlign: 'right', color: '#cfc3a6', fontSize: 12, fontWeight: 700 }}>{Math.round(volume * 100)}%</div>
                </div>
              </div>

              {/* MOVEMENT */}
              <div>
                <div style={{ color: '#444', fontSize: 10, fontWeight: 700, letterSpacing: 2.5, marginBottom: 8 }}>MOVIMIENTO</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px' }}>
                  {[{ label: 'Arriba', key: NAME_KEY_CODE.flechaArriba }, { label: 'Abajo', key: NAME_KEY_CODE.flechaAbajo }, { label: 'Izquierda', key: NAME_KEY_CODE.flechaIzquierda }, { label: 'Derecha', key: NAME_KEY_CODE.flechaDerecha }].map(({ label, key }) => (
                    <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ flex: 1, color: '#bfb29a', fontSize: 13 }}>{label}</span>
                      <input
                        type="text"
                        readOnly
                        value={charKeyCodeDefault[key] || ''}
                        onKeyUp={e => handleKeyDefault(e, key)}
                        style={{
                          width: 72, background: '#111', border: '1px solid #2a2a2a',
                          borderRadius: 8, color: '#efe6cf', textAlign: 'center', padding: '6px 6px', cursor: 'pointer', fontSize: 13, fontWeight: 800,
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* ACTIONS */}
              <div>
                <div style={{ color: '#444', fontSize: 10, fontWeight: 700, letterSpacing: 2.5, marginBottom: 8 }}>ACCIONES</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px' }}>
                  {[{ label: 'Usar', key: NAME_KEY_CODE.usar }, { label: 'Atacar', key: NAME_KEY_CODE.atacar }, { label: 'Agarrar', key: NAME_KEY_CODE.agarrar }, { label: 'Tirar', key: NAME_KEY_CODE.tirar }, { label: 'Equipar', key: NAME_KEY_CODE.equipar }, { label: 'Seguro', key: NAME_KEY_CODE.seguro }, { label: 'Meditar', key: NAME_KEY_CODE.meditar }, { label: 'Ocultar', key: NAME_KEY_CODE.ocultar }].map(({ label, key }) => (
                    <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ flex: 1, color: '#bfb29a', fontSize: 13 }}>{label}</span>
                      <input
                        type="text"
                        readOnly
                        value={charKeyCodeDefault[key] || ''}
                        onKeyUp={e => handleKeyDefault(e, key)}
                        style={{
                          width: 72, background: '#111', border: '1px solid #2a2a2a',
                          borderRadius: 8, color: '#efe6cf', textAlign: 'center', padding: '6px 6px', cursor: 'pointer', fontSize: 13, fontWeight: 800,
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer buttons */}
            <div style={{ display: 'flex', gap: 8, marginTop: 20, position: 'relative' }}>
              <button onClick={restoreDefaultKeys} style={{ flex: 1, padding: '8px 0', background: '#1c1c1c', border: '1px solid #333', borderRadius: 8, color: '#888', cursor: 'pointer', fontSize: 11, fontWeight: 700, letterSpacing: 1 }}>RESTAURAR</button>
              <button onClick={() => { saveChangesKeys(); setShowModalControlPanel(false); }} style={{ flex: 1, padding: '8px 0', background: '#1a2a1a', border: '1px solid #2a4a2a', borderRadius: 8, color: '#6a9a6a', cursor: 'pointer', fontSize: 11, fontWeight: 700, letterSpacing: 1 }}>GUARDAR</button>
              <button
                onClick={() => setShowExitConfirm(true)}
                style={{ flex: 1, padding: '8px 0', background: '#2a0d0d', border: '1px solid #5a1a1a', borderRadius: 8, color: '#d46a6a', cursor: 'pointer', fontSize: 11, fontWeight: 700, letterSpacing: 1 }}
              >SALIR</button>
              {showExitConfirm && (
                <div style={{ position: 'absolute', bottom: 52, left: 0, right: 0, background: '#160808', border: '1px solid #5a1a1a', borderRadius: 10, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.7)' }}>
                  <span style={{ color: '#d46a6a', fontSize: 13, textAlign: 'center' }}>¿Seguro que querés salir del juego?</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => { if (config?.ws) { config.ws.onclose = () => {}; config.ws.close(); } window.location.href = '/home'; }} style={{ flex: 1, padding: '7px 0', background: '#3a0d0d', border: '1px solid #7a2020', borderRadius: 8, color: '#e07070', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>SÍ, SALIR</button>
                    <button onClick={() => setShowExitConfirm(false)} style={{ flex: 1, padding: '7px 0', background: '#1c1c1c', border: '1px solid #333', borderRadius: 8, color: '#888', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>CANCELAR</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Trade Modal */}
      {showModalTrade && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)' }} onClick={closeModalTrade} />
          <div style={{ position: 'relative', background: '#141414', border: '1px solid #333', borderRadius: 6, width: 540, zIndex: 1 }}>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid #2a2a2a' }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                {trade.imgItem && <div style={{ width: 36, height: 36, backgroundImage: `url("${trade.imgItem}")`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center' }} />}
                <div>
                  <div style={{ color: '#d4a84b', fontWeight: 700, fontSize: 13 }}>{trade.titleItem || '—'}</div>
                  {trade.infoItem && <div style={{ color: '#888', fontSize: 11 }}>{trade.infoItem}</div>}
                  {trade.goldItem && <div style={{ color: '#d4a84b', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}><GiCoins size={12} />{trade.goldItem}{Number(cantTrade) > 1 && ` (×${cantTrade} = ${Number(trade.goldItem) * Number(cantTrade)})`}</div>}
                </div>
              </div>
              <span style={{ cursor: 'pointer', color: '#888' }} onClick={closeModalTrade}>✕</span>
            </div>
            {/* Body */}
            <div style={{ display: 'flex', gap: 12, padding: 14 }}>
              <div>
                <div style={{ color: '#888', fontSize: 10, marginBottom: 6, letterSpacing: 1 }}>TIENDA</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 40px)', gap: 2 }}>{renderBoxItemsTrade()}</div>
              </div>
              <div>
                <div style={{ color: '#888', fontSize: 10, marginBottom: 6, letterSpacing: 1 }}>INVENTARIO</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 40px)', gap: 2 }}>{renderBoxItemsUserTrade()}</div>
              </div>
            </div>
            {/* Footer */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderTop: '1px solid #2a2a2a' }}>
              <button onClick={buyTrade} className={s.modalBtnBuy}>COMPRAR</button>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button onClick={() => useGameStore.getState().setCantTrade(Math.max(1, Number(cantTrade) - 1))} className={s.modalBtnQty}>−</button>
                <input
                  type="text"
                  value={String(cantTrade)}
                  placeholder="1"
                  onChange={e => {
                    const v = e.target.value.replace(/[^0-9]/g, '');
                    useGameStore.getState().setCantTrade(v === '' ? 1 : Number(v));
                  }}
                  className={s.modalInputQty}
                />
                <button onClick={() => useGameStore.getState().setCantTrade(Number(cantTrade) + 1)} className={s.modalBtnQty}>+</button>
              </div>
              <button onClick={sellTrade} className={s.modalBtnSell}>VENDER</button>
            </div>
          </div>
        </div>
      )}

      {/* Bóveda Modal */}
      {showModalBoveda && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.78)' }} onClick={closeModalBoveda} />
          <div style={{ position: 'relative', background: '#0d0d0d', border: '1px solid #242424', borderRadius: 8, width: 600, zIndex: 1, boxShadow: '0 12px 48px rgba(0,0,0,0.9)' }}>

            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '13px 18px', borderBottom: '1px solid #1c1c1c' }}>
              <span style={{ color: '#d4a84b', fontWeight: 700, fontSize: 13, letterSpacing: 3, display: 'flex', alignItems: 'center', gap: 8 }}>
                <GiLockedChest size={18} />
                BÓVEDA
              </span>
              <button
                onClick={closeModalBoveda}
                style={{ background: 'none', border: 'none', color: '#444', cursor: 'pointer', fontSize: 16, lineHeight: 1, padding: '2px 6px', display: 'flex', alignItems: 'center', borderRadius: 3 }}
              >✕</button>
            </div>

            {/* Grid panels */}
            <div style={{ display: 'flex', padding: '16px 18px 14px' }}>
              {/* Vault */}
              <div style={{ flex: 1 }}>
                <div style={{ color: '#555', fontSize: 9, fontWeight: 700, letterSpacing: 2.5, marginBottom: 9, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <FiLock size={10} />BÓVEDA
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 38px)', gap: 3 }}>
                  {renderBoxItemsBoveda()}
                </div>
                <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <GiCoins size={13} color="#d4a84b" />
                  <span style={{ color: '#555', fontSize: 10 }}>Oro:</span>
                  <span style={{ color: '#d4a84b', fontSize: 11, fontWeight: 600 }}>{(boveda.oroBoveda || 0).toLocaleString('es-AR')}</span>
                </div>
              </div>

              {/* Divider */}
              <div style={{ width: 1, background: '#1a1a1a', margin: '0 18px', flexShrink: 0 }} />

              {/* Inventory */}
              <div style={{ flex: 1 }}>
                <div style={{ color: '#555', fontSize: 9, fontWeight: 700, letterSpacing: 2.5, marginBottom: 9, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <GiKnapsack size={11} />INVENTARIO
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 38px)', gap: 3 }}>
                  {renderBoxInvBoveda()}
                </div>
                <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <GiCoins size={13} color="#d4a84b" />
                  <span style={{ color: '#555', fontSize: 10 }}>Oro:</span>
                  <span style={{ color: '#d4a84b', fontSize: 11, fontWeight: 600 }}>{(boveda.oroUser || 0).toLocaleString('es-AR')}</span>
                </div>
              </div>
            </div>

            {/* Item context panel */}
            <div style={{ margin: '0 18px' }}>
              {boveda.titleItem ? (
                <div style={{ borderRadius: 6, backgroundColor: '#111', border: '1px solid #252525', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
                  {boveda.imgItem && (
                    <div style={{
                      width: 44, height: 44, flexShrink: 0,
                      backgroundImage: `url("${boveda.imgItem}")`,
                      backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center',
                      backgroundColor: '#0a0a0a', border: '1px solid #222', borderRadius: 4,
                    }} />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ color: '#d4a84b', fontWeight: 700, fontSize: 12, letterSpacing: 0.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {boveda.titleItem}
                    </div>
                    <div style={{ color: '#444', fontSize: 10, marginTop: 2 }}>Ítem seleccionado</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0 }}>
                    <span style={{ color: '#555', fontSize: 10 }}>Cant.</span>
                    <input
                      type="number"
                      min="1"
                      value={boveda.depositAmount || ''}
                      placeholder="1"
                      onChange={e => {
                        const v = Math.max(1, parseInt(e.target.value) || 1);
                        useGameStore.getState().setBoveda({ ...boveda, depositAmount: v, retirarAmount: v });
                      }}
                      className={s.modalInput}
                      style={{ width: 92, textAlign: 'center' }}
                    />
                  </div>
                </div>
              ) : (
                <div style={{ borderRadius: 6, backgroundColor: '#0a0a0a', border: '1px dashed #1c1c1c', padding: '11px 14px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ color: '#2e2e2e', fontSize: 11, letterSpacing: 1 }}>Seleccioná un ítem para transferirlo</span>
                </div>
              )}
            </div>

            {/* Item action buttons: RETIRAR | RETIRAR TODO  /  DEPOSITAR | DEPOSITAR TODO */}
            <div style={{ display: 'flex', gap: 6, padding: '10px 18px 0', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', flex: 1, gap: 4, minWidth: 0 }}>
                <button
                  onClick={retirarBoveda}
                  disabled={!boveda.titleItem}
                  className={s.modalBtnTransfer}
                  style={{ flex: 1, padding: '8px 0' }}
                >↓ RETIRAR</button>
                <button
                  onClick={retirarBovedaStack}
                  disabled={!boveda.titleItem}
                  className={s.modalBtnTransfer}
                  style={{ flex: 1, padding: '8px 0', opacity: 0.75 }}
                  title="Retirar stack completo"
                >↓ TODO</button>
              </div>
              <div style={{ display: 'flex', flex: 1, gap: 4, minWidth: 0 }}>
                <button
                  onClick={depositarBoveda}
                  disabled={!boveda.titleItem}
                  className={s.modalBtnDeposit}
                  style={{ flex: 1, padding: '8px 0' }}
                >↑ DEPOSITAR</button>
                <button
                  onClick={depositarBovedaStack}
                  disabled={!boveda.titleItem}
                  className={s.modalBtnDeposit}
                  style={{ flex: 1, padding: '8px 0', opacity: 0.75 }}
                  title="Depositar stack completo"
                >↑ TODO</button>
              </div>
            </div>

            {/* Bulk inventory actions */}
            <div style={{ display: 'flex', gap: 8, padding: '8px 18px 12px' }}>
              <button onClick={retirarBovedaTodo} className={s.modalBtnBulkWithdraw} style={{ padding: '7px 0' }}>↓ RETIRAR INVENTARIO</button>
              <button onClick={depositarBovedaTodo} className={s.modalBtnBulkDeposit} style={{ padding: '7px 0' }}>↑ DEPOSITAR INVENTARIO</button>
            </div>

            {/* Gold section */}
            <div style={{ margin: '10px 18px 8px', padding: '11px 14px', backgroundColor: '#0a0a0a', border: '1px solid #1a1a1a', borderRadius: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 9 }}>
                <GiCoins size={12} color="#d4a84b" />
                <span style={{ color: '#d4a84b', fontSize: 9, fontWeight: 700, letterSpacing: 2.5 }}>TRANSFERIR ORO</span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                <input
                  type="number"
                  min="1"
                  placeholder="Cantidad de oro"
                  value={boveda.oroAmount || ''}
                  onChange={e => useGameStore.getState().setBoveda({ ...boveda, oroAmount: e.target.value })}
                  className={s.modalInput} style={{ flex: 1 }}
                />
                <button
                  onClick={retirarBovedaOro}
                  className={s.modalBtnTransfer}
                >↓ RETIRAR</button>
                <button
                  onClick={depositarBovedaOro}
                  className={s.modalBtnDeposit}
                >↑ DEPOSITAR</button>
              </div>
            </div>

            {/* (bulk actions moved above) */}

          </div>
        </div>
      )}

      {/* Tirar Modal */}
      {showModalTirar && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)' }} onClick={() => useGameStore.getState().setShowModalTirar(false)} />
          <div style={{ position: 'relative', background: '#141414', border: '1px solid #333', borderRadius: 6, width: 320, zIndex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid #2a2a2a' }}>
              <span style={{ color: '#f84', fontWeight: 700, letterSpacing: 1, display: 'flex', alignItems: 'center', gap: 6 }}>TIRAR OBJETO</span>
              <span style={{ cursor: 'pointer', color: '#888' }} onClick={() => useGameStore.getState().setShowModalTirar(false)}>✕</span>
            </div>
            <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
                {tirarItem && initsObj && (
                  <div style={{
                    width: 40, height: 40, flexShrink: 0,
                    backgroundImage: tirarItem.grhIndex ? `url("/static/graficos/${initsObj.graphics[tirarItem.grhIndex]?.numFile}.png")` : 'none',
                    backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center',
                  }} />
                )}
                <div style={{ marginTop: '5px' }}>
                  <div style={{ color: '#c9b99a', fontWeight: 700 }}>{tirarItem?.nameItem || `Slot #${tirarItemSlot}`}</div>
                  <div style={{ color: '#888', fontSize: 11 }}>Cantidad disponible: {tirarItem?.cant || 0}</div>
                </div>
              </div>
              <div style={{ color: '#888', fontSize: 12, marginBottom: 6 }}>¿Cuántos querés tirar?</div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 14 }}>
                <button onClick={() => useGameStore.getState().setTirarAmount(Math.max(1, Number(tirarAmount) - 1))} style={{ padding: '4px 8px', cursor: 'pointer', background: '#222', border: '1px solid #444', color: '#ccc' }}>−</button>
                <input
                  type="number"
                  min="1"
                  max={Math.min(tirarItem?.cant || 1, 10000)}
                  value={tirarAmount}
                  onChange={e => useGameStore.getState().setTirarAmount(Math.max(1, Math.min(Math.min(tirarItem?.cant || 1, 10000), Number(e.target.value))))}
                  style={{ width: 60, textAlign: 'center', background: '#1a1a1a', border: '1px solid #444', color: '#fff', padding: '4px' }}
                />
                <button onClick={() => useGameStore.getState().setTirarAmount(Math.min(Math.min(tirarItem?.cant || 1, 10000), Number(tirarAmount) + 1))} style={{ padding: '4px 8px', cursor: 'pointer', background: '#222', border: '1px solid #444', color: '#ccc' }}>+</button>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, padding: '0 14px 14px' }}>
              <button onClick={tirarTodo} style={{ flex: 1, padding: '6px 0', background: '#2a0a0a', border: '1px solid #800', color: '#f88', cursor: 'pointer' }}>TIRAR TODO</button>
              <button onClick={confirmarTirar} style={{ flex: 1, padding: '6px 0', background: '#3a2a0a', border: '1px solid #6a4a00', color: '#ffa040', cursor: 'pointer' }}>CONFIRMAR</button>
            </div>
          </div>
        </div>
      )}



      {/* Main game layout */}
      <div className={s.gameRoot} style={{ display: loading ? 'none' : undefined }}>
        <div className={s.gameWrapper}>

        {/* Top console bar — always visible */}
        <div className={s.topConsoleBar}>
          <div className={s.topConsoleLeft}>
            <div
              ref={consoleRef}
              className={`${s.topConsoleMsgs} ${activeChatTab === 'PRIVADOS' ? s.topConsoleMsgsPrivados : ''}`}
            >
              {activeChatTab === 'PRIVADOS'
                ? (messagesPrivados || []).map((m: any, i: number) => (
                    <div key={i} className={s.consoleLine}>{m.element || m}</div>
                  ))
                : (messagesConsole || []).slice().map((m: any, i: number) => (
                    <div key={i} className={s.consoleLine}>{m}</div>
                  ))
              }
            </div>

          </div>
          <div className={s.topConsoleRight}>
            <button
              className={`${s.chatTabBtn} ${activeChatTab === 'CONSOLA' ? s.chatTabBtnActive : ''}`}
              onClick={() => setActiveChatTab('CONSOLA')}
            >
              CONSOLA
            </button>
            <button
              className={`${s.chatTabBtn} ${activeChatTab === 'PRIVADOS' ? s.chatTabBtnActive : ''}`}
              onClick={() => setActiveChatTab('PRIVADOS')}
            >
              PRIVADOS{unreadPrivados ? <span className={s.chatBadge}>{unreadPrivados > 9 ? '9+' : String(unreadPrivados)}</span> : null}
            </button>
            <button
              className={`${s.chatTabBtn} ${activeChatTab === 'PARTY' ? s.chatTabBtnActive : ''}`}
              disabled
              onClick={() => setActiveChatTab('PARTY')}
            >
              PARTY
            </button>
            <button
              className={`${s.chatTabBtn} ${activeChatTab === 'CLAN' ? s.chatTabBtnActive : ''}`}
              disabled
              onClick={() => setActiveChatTab('CLAN')}
            >
              CLAN
            </button>
          </div>
        </div>

        <div className={s.gameRow}>

          {/* Left: canvas + hotbar */}
          <div
            className={s.leftCol}
            style={{ zoom: gameScale }}
          >
            <div className={s.canvasWrapper}>
              <canvas ref={backgroundRef} width={800} height={544} id="background" style={{ position: 'absolute', top: 0, left: 0 }} />
              <canvas ref={itemsRef} width={800} height={544} id="items" style={{ position: 'absolute', top: 0, left: 0 }} />
              <canvas ref={foregroundRef} width={800} height={544} id="foreground" style={{ position: 'absolute', top: 0, left: 0 }} />
              <canvas ref={techosRef} width={800} height={544} id="techos" style={{ position: 'absolute', top: 0, left: 0 }} />
              <canvas ref={textosRef} width={800} height={544} id="textos" style={{ position: 'absolute', top: 0, left: 0 }} />
              <canvas
                width={800}
                height={544}
                id="mouseEvent"
                onClick={handleClickCanvas}
                onContextMenu={e => {
                  e.preventDefault();
                  const usr = engineRef.current ? (engineRef.current as any).user : null;
                  if (usr && (usr.privileges === 1 || usr.privileges === 2)) {
                    setGmPanel({ x: e.clientX, y: e.clientY });
                    useGameStore.getState().setShowInputText(true);
                  }
                }}
                style={{ position: 'absolute', top: 0, left: 0, cursor: crosshair ? 'crosshair' : 'default' }}
              />

              {/* ── Chat input overlay — above hotbar ── */}
              <div className={`${s.chatInputOverlay} ${showInputText ? s.chatInputOverlayActive : ''}`}>
                <input
                  ref={inputChatRef}
                  type="text"
                  className={s.chatInputField}
                  value={textDialog}
                  onChange={e => useGameStore.getState().setTextDialog(e.target.value)}
                  onBlur={() => {
                    // If chat is still open, immediately refocus so typing works while moving
                    try {
                      if (useGameStore.getState().showInputText) requestAnimationFrame(() => inputChatRef.current?.focus());
                    } catch (e) {}
                  }}
                  onFocus={() => { /* keep for future hooks */ }}
                  placeholder="Escribí un mensaje..."
                />
              </div>

              {(user as any).cegado && (
                <div style={{ position: 'absolute', inset: 0, background: 'black', opacity: 0.95, pointerEvents: 'none' }} />
              )}

              {/* ── Debug overlay (F3) ── */}
              {debugMode && debugData && (
                <div style={{
                  position: 'absolute', top: 4, left: 4, zIndex: 9999,
                  background: 'rgba(0,0,0,0.88)', color: '#fff',
                  padding: '6px 8px', borderRadius: 4, border: '1px solid #555',
                  fontFamily: 'monospace', fontSize: 11, pointerEvents: 'none',
                  lineHeight: 1.4,
                }}>
                  <div style={{ color: '#0ff', marginBottom: 3, fontWeight: 'bold' }}>🐛 DEBUG  [F3 cerrar]</div>
                  <div>Tile: ({debugData.x},{debugData.y})  Mapa: {debugData.map}</div>
                  <div style={{ marginTop: 5, display: 'grid', gridTemplateColumns: 'repeat(7, 18px)', gap: 1 }}>
                    {debugData.grid.map(c => {
                      const isCenter = c.rx === 0 && c.ry === 0;
                      let bg = '#2a2a2a';
                      let label = '·';
                      let tooltip = `(${c.ax},${c.ay})`;
                      if (isCenter) { bg = '#00448a'; label = '@'; tooltip += ' JUGADOR'; }
                      else if (c.blocked) { bg = '#aa0000'; label = 'B'; tooltip += ' BLOQUEADO'; }
                      else if (c.exit) { bg = '#cc6600'; label = 'E'; tooltip += ` EXIT→mapa${c.exit.map}(${c.exit.x},${c.exit.y})`; }
                      else if (c.isNpc) { bg = '#006666'; label = 'N'; tooltip += ` NPC:${c.name}`; }
                      else if (c.isPlayer) { bg = '#004400'; label = 'P'; tooltip += ` PJ:${c.name}`; }
                      else if (c.hasObj) { bg = '#440044'; label = 'O'; tooltip += ' OBJ'; }
                      return (
                        <div key={`${c.rx},${c.ry}`} title={tooltip} style={{
                          width: 18, height: 18, background: bg,
                          border: isCenter ? '2px solid #fff' : '1px solid #444',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 8, fontWeight: 'bold', color: '#fff',
                          boxSizing: 'border-box',
                        }}>{label}</div>
                      );
                    })}
                  </div>
                  <div style={{ marginTop: 4, fontSize: 9, color: '#888' }}>
                    @ jugador  B bloqueado  E exit  N npc  P player  O obj
                  </div>
                </div>
              )}
            </div>

            {/* Hotbar */}
            <div className={s.hotbar}>
              {(macros as Macro[]).map((macro: Macro, i: number) => {
                const keyLabel = config?.keyCodeMap ? (config.keyCodeMap[macro.key] || String.fromCharCode(macro.key)) : `F${i + 1}`;
                const items = user.items || {};
                const spells = user.spells || {};
                const spellName = macro.spellId && (spells as any)[macro.spellId] ? (spells as any)[macro.spellId].name : null;
                const itemInInv = macro.itemId ? Object.values(items as any).some((it: any) => it && it.idItem === macro.itemId) : true;
                const label = spellName || macro.itemName || '—';
                const isEditing = editingMacroIdx === i;
                const isMissing = macro.itemId && !itemInInv;
                return (
                  <div
                    key={i}
                    className={s.macroCell}
                    style={{
                      background: macro.spellId ? '#1a2535' : '#161e27',
                      border: `1px solid ${isMissing ? '#800' : isEditing ? '#d4a84b' : '#1e2d3d'}`,
                      opacity: isMissing ? 0.6 : 1,
                    }}
                    onContextMenu={e => { e.preventDefault(); setEditingMacroIdx(isEditing ? null : i); }}
                    onClick={() => {
                      if (isEditing) return;
                      if (macro.spellId) {
                        const instances = engineRef.current as any;
                        if (instances?.user.maxMana > 0) {
                          const wasAlreadySelected = instances.config.hechizoSelected === macro.spellId;
                          instances.config.hechizoSelected = macro.spellId;
                          useGameStore.getState().setCrosshair(true);
                          if (!wasAlreadySelected) {
                            try { instances.config.timeSpellStart = +Date.now() - instances.config.intervalSpell - 1; } catch (e) {}
                            instances.game.writeConsole('Haz click sobre el objetivo...', 'gray');
                          }
                        }
                      } else if (macro.itemId) {
                        const slot = Object.keys(items as any).find(k => (items as any)[k] && (items as any)[k].idItem === macro.itemId);
                        if (slot) (engineRef.current as any)?.game.useItem(Number(slot));
                      }
                    }}
                  >
                    <span className={s.macroCellLabel}>{label}</span>
                    <span className={s.macroCellKey}>{keyLabel}</span>
                    {isEditing && (
                      <div
                        className={s.macroPopup}
                        onClick={e => e.stopPropagation()}
                        onContextMenu={e => e.stopPropagation()}
                      >
                        <div className={s.macroPopupField}>
                          <span className={s.macroPopupLabel}>Tecla</span>
                          <input
                            readOnly
                            value={keyLabel}
                            title="Presioná la tecla"
                            className={s.macroPopupKeyInput}
                            onKeyUp={e => {
                              e.preventDefault();
                              let kc = (e as any).keyCode || (e as any).which || 0;
                              if (!kc) {
                                const k = (e as any).key;
                                if (k === ' ') kc = 32;
                                else if (typeof k === 'string' && k.length === 1) kc = k.toUpperCase().charCodeAt(0);
                              }
                              if (kc) saveMacro(i, { key: kc });
                              setTimeout(() => setEditingMacroIdx(i), 0);
                            }}
                          />
                        </div>
                        <div className={s.macroPopupField}>
                          <span className={s.macroPopupLabel}>Ítem</span>
                          <select
                            value={macro.itemId || ''}
                            className={s.macroPopupSelect}
                            onChange={e => {
                              if (e.target.value) {
                                const found = Object.values(items as any).find((it: any) => it && it.idItem === Number(e.target.value)) as any;
                                if (found) saveMacro(i, { itemId: found.idItem, itemName: found.nameItem, spellId: null });
                              } else {
                                saveMacro(i, { itemId: null, itemName: '' });
                              }
                              setTimeout(() => setEditingMacroIdx(i), 0);
                            }}
                          >
                            <option value="">— ninguno —</option>
                            {Object.entries(items as any).filter(([, it]) => it).map(([slot, it]: any) => (
                              <option key={slot} value={it.idItem}>{it.nameItem}</option>
                            ))}
                          </select>
                        </div>
                        {Object.keys(spells as any).length > 0 && (
                          <div className={s.macroPopupField}>
                            <span className={s.macroPopupLabel}>Hechizo</span>
                            <select
                              value={macro.spellId || ''}
                              className={s.macroPopupSelect}
                              onChange={e => {
                                const val = e.target.value ? Number(e.target.value) : null;
                                saveMacro(i, { spellId: val, itemId: val ? null : macro.itemId, itemName: val ? '' : macro.itemName });
                                setTimeout(() => setEditingMacroIdx(i), 0);
                              }}
                            >
                              <option value="">— ninguno —</option>
                              {Object.entries(spells as any).map(([id, sp]: any) => (
                                <option key={id} value={id}>{sp.name}</option>
                              ))}
                            </select>
                          </div>
                        )}
                        <div className={s.macroPopupClose}>
                          <button className={s.macroPopupCloseBtn} onClick={() => setEditingMacroIdx(null)}>✕</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: char card + stats */}
          <div className={s.rightPanel} style={{ height: `${644 * gameScale}px` }}>

            {/* Char card */}
            <div className={s.charCard}>
              {/* Header */}
              <div className={s.charHeader}>
                <div className={s.levelBadge}>
                  {user.level || 1}
                </div>
                <div className={s.charNameBlock}>
                  <div className={s.charSubLabel}>PERSONAJE</div>
                  <div className={s.charName}>{user.name || ''}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <div
                    className={s.settingsBtn}
                    onClick={toggleFullscreen}
                    title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                  >{isFullscreen ? <FiMinimize2 size={18} /> : <FiMaximize2 size={18} />}</div>
                  <div
                    className={s.settingsBtn}
                    title="Opciones"
                    onClick={() => { setShowModalControlPanel(true); buildCharKeyCodeDefault(keyCodeDefault); }}
                  ><FiSettings size={18} /></div>
                </div>
              </div>

              {/* EXP bar */}
              <div className={s.expSection}>
                <div className={s.expBarTrack}>
                  <div className={s.expBarFill} style={{ width: `${Math.min(100, ((user.exp || 0) * 100) / (user.expSig || 1))}%` }} />
                  <div
                    className={s.expInnerValue}
                    onClick={() => setExpShowPercent((p) => !p)}
                    role="button"
                    title="Click para alternar porcentaje/valores"
                  >
                    {expShowPercent
                      ? `${Math.floor(((user.exp || 0) * 100) / (user.expSig || 1))}%`
                      : `${user.exp || 0} / ${user.expSig || 0}`}
                  </div>
                </div>
              </div>

              {/* Tabs */}
              <div className={s.tabs}>
                <div
                  onClick={() => setShowInventary(true)}
                  className={`${s.tab} ${showInventary ? s.tabActive : ''}`}
                >Inventario</div>
                <div
                  onClick={() => setShowInventary(false)}
                  className={`${s.tab} ${!showInventary ? s.tabActive : ''}`}
                >Hechizos</div>
              </div>

              {/* Body */}
              <div className={s.cardBody}>
                <div className={s.spellScrollWrap}>
                  <div className={s.scrollArea}>
                    {showInventary ? (
                      <div className={s.itemsGrid} ref={inventoryContainerRef}>
                        {renderBoxItems()}
                      </div>
                    ) : (
                      <div className={s.spellList}>
                        {renderBoxSpells()}
                      </div>
                    )}
                  </div>
                  {!showInventary && (() => {
                    const _spells = user.spells || {};
                    const _keys = Object.keys(_spells).map(Number).sort((a, b) => a - b);
                    const _idx = selectedSpell !== null ? _keys.indexOf(selectedSpell as number) : -1;
                    return (
                      <div className={s.spellArrowCol}>
                        <button
                          className={s.spellArrowColBtn}
                          disabled={_idx <= 0}
                          onClick={(e) => selectedSpell !== null && moveSpell(e as any, selectedSpell, 'up')}
                        >▲</button>
                        <button
                          className={s.spellArrowColBtn}
                          disabled={_idx < 0 || _idx >= _keys.length - 1}
                          onClick={(e) => selectedSpell !== null && moveSpell(e as any, selectedSpell, 'down')}
                        >▼</button>
                      </div>
                    );
                  })()}
                </div>
                {!showInventary && (
                  <div
                    onClick={castSelectedSpell}
                    onMouseEnter={() => setCastBtnHover(true)}
                    onMouseLeave={() => { setCastBtnHover(false); setCastBtnActive(false); }}
                    onMouseDown={() => setCastBtnActive(true)}
                    onMouseUp={() => setCastBtnActive(false)}
                    className={s.castBtn}
                  >
                    Lanzar
                  </div>
                )}
              </div>
            </div>

            {/* Stats card */}
            <div className={s.statsCard}>
              {/* Stats bars */}
              <div className={s.statsTop}>
                <div className={s.mapNameText}>{nameMap}</div>

                {/* HP bar (numbers shown inside, full width) */}
                <div className={s.barRow}>
                  <div className={s.barTrack}>
                    <div className={s.barFill} style={{ background: '#c0392b', width: `${Math.min(100, ((user.hp || 0) * 100) / (user.maxHp || 1))}%` }} />
                    <span className={s.barInnerValue}>{user.hp || 0}/{user.maxHp || 0}</span>
                  </div>
                </div>

                {/* Mana bar (numbers shown inside, full width) */}
                <div className={s.barRow}>
                  <div className={s.barTrack}>
                    <div className={s.barFill} style={{ background: '#2471a3', width: `${Math.min(100, ((user.mana || 0) * 100) / (user.maxMana || 1))}%` }} />
                    <span className={s.barInnerValue}>{user.mana || 0}/{user.maxMana || 0}</span>
                  </div>
                </div>
              </div>

              <div className={s.statsMid}>
                {/* Coords + gold */}
                <div className={s.coordsGold}>
                  <div className={s.coordsRow}>
                    <span className={s.mapLabel}>Mapa {mapNumber}</span>
                    <span>{user.pos ? `(${user.pos.x}, ${user.pos.y})` : ''}</span>
                  </div>
                  <div className={s.goldRow}>
                    <GiCoins size={16} />
                    {((user as any).gold || 0).toLocaleString('en-US')}
                  </div>
                </div>

                {/* Minimap */}
                <div
                  className={s.minimapWrap}
                  style={{ backgroundImage: user.pos?.mapa ? `url('/static/imgs_mapas/${user.pos.mapa}.png')` : 'none' }}
                >
                  {user.pos && user.pos.x > 0 && (
                    <div
                      className={s.minimapDot}
                      style={{
                        left: `calc(${((user.pos.x - 1) / 99) * 100}% - 3px)`,
                        top:  `calc(${((user.pos.y - 1) / 99) * 100}% - 3px)`,
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Attrs (Fuerza / Agilidad) */}
              <div className={s.attrsRow}>
                <div
                  className={s.attrBox}
                  style={{ background: fuerzaBuffed ? 'rgba(141,109,41,0.18)' : '#1a2535', border: `1px solid ${fuerzaBuffed ? 'rgba(209,161,58,0.55)' : '#1e2d3d'}` }}
                >
                  <span className={s.attrLabel}>FUERZA</span>
                  <div className={s.attrValBlock}>
                    <span className={s.attrValue} style={{ color: fuerzaBuffed ? '#d4a94a' : '#c9b99a' }}>{(user as any).fuerza || 0}</span>
                    {fuerzaBuffed && <span className={s.attrTimer}>{fuerzaSecsLeft}s</span>}
                  </div>
                </div>
                <div
                  className={s.attrBox}
                  style={{ background: agilidadBuffed ? 'rgba(141,109,41,0.18)' : '#1a2535', border: `1px solid ${agilidadBuffed ? 'rgba(209,161,58,0.55)' : '#1e2d3d'}` }}
                >
                  <span className={s.attrLabel}>AGILIDAD</span>
                  <div className={s.attrValBlock}>
                    <span className={s.attrValue} style={{ color: agilidadBuffed ? '#d4a94a' : '#c9b99a' }}>{(user as any).agilidad || 0}</span>
                    {agilidadBuffed && <span className={s.attrTimer}>{agilidadSecsLeft}s</span>}
                  </div>
                </div>
              </div>
            </div>

            {/* Cambiar personaje */}
            <button
              className={s.changeCharBtn}
              onClick={() => {
                const cfg = engineRef.current ? (engineRef.current as any).config : null;
                if (cfg?.ws) cfg.ws.close();
                window.location.href = '/';
              }}
            >Cambiar Personaje</button>

          </div>
        </div>

        </div>{/* end gameWrapper */}
      </div>

      {/* Game Toast */}
      {gameToast && (
        <div className={s.toast}>{gameToast}</div>
      )}

      {/* GM Panel */}
      {gmPanel && (
        <GmPanel
          x={gmPanel.x}
          y={gmPanel.y}
          onClose={() => { setGmPanel(null); useGameStore.getState().setShowInputText(false); }}
          onSend={cmd => {
            const general = engineRef.current ? (engineRef.current as any).general : null;
            if (general) general.sendDialog(cmd);
            setGmPanel(null);
            useGameStore.getState().setShowInputText(false);
          }}
        />
      )}

      {/* Dragged Item Ghost */}
      {draggedSlot !== null && dragMousePos && (() => {
        const items = user.items || {};
        const item = (items as any)[draggedSlot];
        const initsRef = engineRef.current ? (engineRef.current as any).inits : null;
        const grhNumFile = item && initsRef ? initsRef.graphics[item.grhIndex]?.numFile : null;
        
        if (!grhNumFile) return null;
        
        return (
          <div
            style={{
              position: 'fixed',
              left: dragMousePos.x - 20,
              top: dragMousePos.y - 20,
              width: 40,
              height: 40,
              pointerEvents: 'none',
              zIndex: 10000,
              opacity: 0.8,
              backgroundImage: `url("/static/graficos/${grhNumFile}.png")`,
              backgroundSize: 'contain',
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'center',
            }}
          >
            {item?.cant > 1 && (
              <span style={{
                position: 'absolute',
                bottom: 0,
                right: 2,
                fontSize: 10,
                color: '#fff',
                textShadow: '0 0 2px #000',
                fontWeight: 600,
              }}>{item.cant}</span>
            )}
            {!!item?.equipped && (
              <span style={{
                position: 'absolute',
                top: 1,
                left: 2,
                fontSize: 10,
                color: '#fff',
                textShadow: '0 0 2px #000',
                fontWeight: 600,
                border: '1px solid #000',
              }}>E</span>
            )}
          </div>
        );
      })()}
    </>
  );
}
