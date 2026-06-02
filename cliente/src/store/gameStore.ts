/**
 * gameStore.ts — Zustand store central
 *
 * Reemplaza:
 *   - Redux store (cliente/store.js)     → account, initsLoaded
 *   - class component this.state         → todo lo demás
 *
 * Todos los campos de this.state en pages/play/index.js están mapeados aquí.
 * Los engine classes llaman a useGameStore.getState().setXxx() en vez de
 * this.react.setState({ ... }).
 */
import { create } from 'zustand';
import type { TradeState, BovedaState, ItemSlot, SpellSlot } from '@ao/protocol';

// ─── User shape (simplificado, expandir al migrar messages.js) ───────────────
export interface GameUser {
  id: number | null;
  name: string;
  level: number;
  exp: number;
  expSig: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  gold: number;
  agilidad: number;
  fuerza: number;
  colorName: number;
  heading: number;
  pos: { x: number; y: number; mapa: number };
  items: Record<number, ItemSlot & { title?: string; img?: string; info?: string; gold?: number }>;
  spells: Record<number, SpellSlot>;
  inmovilizado: boolean;
  veneno: boolean;
  aturdido: boolean;
  invisible: boolean;
  ceguera: boolean;
}

const defaultUser: GameUser = {
  id: null,
  name: '',
  level: 1,
  exp: 0,
  expSig: 100,
  hp: 0,
  maxHp: 0,
  mana: 0,
  maxMana: 0,
  gold: 0,
  agilidad: 0,
  fuerza: 0,
  colorName: 0,
  heading: 2,
  pos: { x: 0, y: 0, mapa: 0 },
  items: {},
  spells: {},
  inmovilizado: false,
  veneno: false,
  aturdido: false,
  invisible: false,
  ceguera: false,
};

const defaultTrade: TradeState = {
  idPosTrade: null,
  idPosInv: null,
  titleItem: '',
  infoItem: '',
  imgItem: '',
  goldItem: 0,
  itemsTrade: {},
  itemsUser: {},
};

const defaultBoveda: BovedaState = {
  idPosBoveda: null,
  idPosInv: null,
  oroUser: 0,
  oroBoveda: 0,
  oroAmount: 0,
  depositAmount: 0,
  retirarAmount: 0,
  titleItem: '',
  infoItem: '',
  imgItem: '',
  itemsBoveda: {},
  itemsUser: {},
};

// ─── Store ────────────────────────────────────────────────────────────────────
interface GameStore {
  // Auth (reemplaza Redux)
  account: unknown | null;
  setAccount: (account: unknown) => void;

  initsLoaded: boolean;
  setInitsLoaded: (v: boolean) => void;

  // Loading
  loading: boolean;
  setLoading: (v: boolean) => void;
  mapasToLoad: number;
  mapasCargados: number;
  setLoadingProgress: (total: number, loaded: number) => void;
  setMapasCargados: (n: number) => void;

  // User
  user: GameUser;
  setUser: (user: GameUser) => void;
  setUserHp: (hp: number) => void;
  setUserMaxHp: (maxHp: number) => void;
  setUserMana: (mana: number) => void;
  setUserExp: (exp: number, expSig: number) => void;
  setUserLevel: (level: number) => void;
  setUserGold: (gold: number) => void;

  // UI modals
  showModalReconnect: boolean;
  setShowModalReconnect: (v: boolean) => void;

  showModalTrade: boolean;
  setShowModalTrade: (v: boolean) => void;

  showModalBoveda: boolean;
  setShowModalBoveda: (v: boolean) => void;

  showModalTirar: boolean;
  setShowModalTirar: (v: boolean) => void;

  showConsole: boolean;
  setShowConsole: (v: boolean) => void;

  showInputText: boolean;
  setShowInputText: (v: boolean) => void;

  crosshair: boolean;
  setCrosshair: (v: boolean) => void;

  nameMap: string;
  setNameMap: (v: string) => void;

  gameToast: string | null;
  setGameToast: (msg: string | null) => void;

  // Console messages
  messagesConsole: string[];
  setMessagesConsole: (msgs: string[]) => void;
  addConsoleMessage: (msg: string) => void;

  activeChatTab: string;
  setActiveChatTab: (tab: string) => void;

  // Private messages (PRIVADOS)
  messagesPrivados: string[];
  setMessagesPrivados: (msgs: string[]) => void;
  addPrivateConsoleMessage: (msg: string) => void;
  unreadPrivados: number;
  clearUnread: (tab: string) => void;
  // Last private recipient (nickname)
  lastPrivateRecipient: string | null;
  setLastPrivateRecipient: (nick: string | null) => void;

  textDialog: string;
  setTextDialog: (v: string) => void;

  // Item selection
  selectItem: number | null;
  setSelectItem: (v: number | null) => void;

  selectedSpell: number | null;
  setSelectedSpell: (v: number | null) => void;

  // Trade
  trade: TradeState;
  setTrade: (trade: Partial<TradeState>) => void;
  cantTrade: number;
  setCantTrade: (n: number) => void;

  // Bóveda
  boveda: BovedaState;
  setBoveda: (boveda: Partial<BovedaState>) => void;

  // Tirar item
  tirarItemSlot: number | null;
  tirarAmount: number;
  setTirarItemSlot: (slot: number | null) => void;
  setTirarAmount: (n: number) => void;

  // Key bindings
  keyCodeDefault: Record<number, number>;
  setKeyCodeDefault: (keys: Record<number, number>) => void;

  // Macros
  macros: unknown[];
  setMacros: (macros: unknown[]) => void;

  // Buff tick (para status effects con timer)
  buffTick: number;
  tickBuff: () => void;


}

export const useGameStore = create<GameStore>((set) => ({
  // Auth
  account: null,
  setAccount: (account) => set({ account }),
  initsLoaded: false,
  setInitsLoaded: (v) => set({ initsLoaded: v }),

  // Loading
  loading: true,
  setLoading: (v) => set({ loading: v }),
  mapasToLoad: 0,
  mapasCargados: 0,
  setLoadingProgress: (total, loaded) => set({ mapasToLoad: total, mapasCargados: loaded }),
  setMapasCargados: (n) => set({ mapasCargados: n }),

  // User
  user: defaultUser,
  setUser: (user) => set({ user }),
  setUserHp: (hp) => set((s) => ({ user: { ...s.user, hp } })),
  setUserMaxHp: (maxHp) => set((s) => ({ user: { ...s.user, maxHp } })),
  setUserMana: (mana) => set((s) => ({ user: { ...s.user, mana } })),
  setUserExp: (exp, expSig) => set((s) => ({ user: { ...s.user, exp, expSig } })),
  setUserLevel: (level) => set((s) => ({ user: { ...s.user, level } })),
  setUserGold: (gold) => set((s) => ({ user: { ...s.user, gold } })),

  // UI
  showModalReconnect: false,
  setShowModalReconnect: (v) => set({ showModalReconnect: v }),
  showModalTrade: false,
  setShowModalTrade: (v) => set({ showModalTrade: v }),
  showModalBoveda: false,
  setShowModalBoveda: (v) => set({ showModalBoveda: v }),
  showModalTirar: false,
  setShowModalTirar: (v) => set({ showModalTirar: v }),
  showConsole: false,
  setShowConsole: (v) => set({ showConsole: v }),
  showInputText: false,
  setShowInputText: (v) => set({ showInputText: v }),
  crosshair: false,
  setCrosshair: (v) => set({ crosshair: v }),
  nameMap: '',
  setNameMap: (v) => set({ nameMap: v }),
  gameToast: null,
  setGameToast: (msg) => set({ gameToast: msg }),

  // Console
  messagesConsole: [],
  setMessagesConsole: (msgs) => set({ messagesConsole: msgs }),
  addConsoleMessage: (msg) =>
    set((s) => ({ messagesConsole: [msg, ...s.messagesConsole].slice(0, 100) })),
  // Chat tabs
  activeChatTab: 'CONSOLA',
  setActiveChatTab: (tab) => set((s) => {
    const a: any = { activeChatTab: tab };
    if (tab === 'PRIVADOS') a.unreadPrivados = 0;
    if (tab === 'CLAN') a.unreadClan = 0;
    if (tab === 'PARTY') a.unreadParty = 0;
    return a;
  }),
  // Privados
  messagesPrivados: [],
  setMessagesPrivados: (msgs) => set({ messagesPrivados: msgs }),
  addPrivateConsoleMessage: (msg) => set((s) => {
    try {
      const newHtml = (msg as any)?.props?.dangerouslySetInnerHTML?.__html || String(msg);
      const now = Date.now();
      // compare with last message (newest) since we will append
      const prevLast: any = s.messagesPrivados[s.messagesPrivados.length - 1] || null;
      const prevHtml = prevLast ? prevLast.html : null;
      const prevTs = prevLast ? prevLast.ts : 0;
      // If identical message arrived very recently (likely auto-duplicate), skip it.
      if (newHtml && prevHtml && newHtml === prevHtml && (now - prevTs) < 800) {
        return { messagesPrivados: s.messagesPrivados } as any;
      }
      const next = [...s.messagesPrivados, { html: newHtml, element: msg, ts: now }].slice(-200);
      return { messagesPrivados: next } as any;
    } catch (e) {
      return { messagesPrivados: [...s.messagesPrivados, msg].slice(-200) } as any;
    }
  }),
  unreadPrivados: 0,
  clearUnread: (tab) => set((s) => {
    if (tab === 'PRIVADOS') return { unreadPrivados: 0 };
    if (tab === 'CLAN') return { unreadClan: 0 } as any;
    if (tab === 'PARTY') return { unreadParty: 0 } as any;
    return {} as any;
  }),
  lastPrivateRecipient: null,
  setLastPrivateRecipient: (nick) => set({ lastPrivateRecipient: nick }),
  textDialog: '',
  setTextDialog: (v) => set({ textDialog: v }),

  // Selection
  selectItem: null,
  setSelectItem: (v) => set({ selectItem: v }),
  selectedSpell: null,
  setSelectedSpell: (v) => set({ selectedSpell: v }),

  // Trade
  trade: defaultTrade,
  setTrade: (trade) => set((s) => ({ trade: { ...s.trade, ...trade } })),
  cantTrade: 1,
  setCantTrade: (n) => set({ cantTrade: n }),

  // Bóveda
  boveda: defaultBoveda,
  setBoveda: (boveda) => set((s) => ({ boveda: { ...s.boveda, ...boveda } })),

  // Tirar
  tirarItemSlot: null,
  tirarAmount: 1,
  setTirarItemSlot: (slot) => set({ tirarItemSlot: slot }),
  setTirarAmount: (n) => set({ tirarAmount: n }),

  // Keys
  keyCodeDefault: {},
  setKeyCodeDefault: (keys) => set({ keyCodeDefault: keys }),

  // Macros
  macros: [],
  setMacros: (macros) => set({ macros }),

  // Buff tick
  buffTick: 0,
  tickBuff: () => set((s) => ({ buffTick: s.buffTick + 1 })),


}));
