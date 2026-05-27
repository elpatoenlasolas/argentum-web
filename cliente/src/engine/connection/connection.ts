import { useGameStore } from '../../store/gameStore';
import type { Messages } from './messages';
import type { Package } from './package';
import type { Game } from '../game';
import type { Engine } from '../engine';
import type { User } from '../user';
import type { EngineConfig } from '../config';

export class Connection {
  private messages: Messages;
  private pkg: Package;
  private game: Game;
  private engine: Engine;
  private user: User;
  private config: EngineConfig;

  constructor(
    messages: Messages,
    pkg: Package,
    game: Game,
    engine: Engine,
    user: User,
    config: EngineConfig,
  ) {
    this.messages = messages;
    this.pkg = pkg;
    this.game = game;
    this.engine = engine;
    this.user = user;
    this.config = config;

    window.onbeforeunload = () => {
      if (this.config.ws) {
        this.config.ws.onclose = null;
        this.config.ws.close();
      }
    };
  }

  startWebSocket(): void {
    // Close any existing connection before creating a new one (handles React StrictMode double-mount)
    if (this.config.ws) {
      this.config.ws.onclose = null;
      this.config.ws.close();
      this.config.ws = null;
    }

    const endpoint = this.config.debug
      ? this.config.LOCAL_SERVER_ENDPOINT
      : this.config.PROD_SERVER_ENDPOINT;

    this.config.ws = new WebSocket(endpoint);
    this.config.ws.binaryType = 'arraybuffer';

    this.config.ws.onopen = () => {
      useGameStore.getState().setShowModalReconnect(false);
      console.log('Conecto Web Socket');
      this.game.connectCharacter();

      setInterval(() => {
        if (this.user.id && this.config.ws?.readyState === WebSocket.OPEN) {
          this.config.pingStart = +Date.now();
          this.pkg.setPackageID(this.pkg.serverPacketID.ping);
          this.config.ws.send(this.pkg.dataSend());
        }
      }, 10000);
    };

    this.config.ws.onclose = () => {
      this.engine.deleteAllPersonajes();
      this.config.usersOnline = 0;
      this.config.dialogs = {};
      this.user.id = 0;
      this.user.pos.x = 0;
      this.user.pos.y = 0;
      this.engine.ping = 0;
      this.config.items = {};
      this.config.spells = {};
      this.config.seguroActivado = true;

      const store = useGameStore.getState();
      store.setMessagesConsole([]);
      store.setUser({ ...store.user, id: 0, items: {}, spells: {} });

      this.engine.clearRender('items');
      this.engine.clearRender('background');
      this.engine.clearRender('techos');
      this.engine.clearRender('foreground');
      this.engine.clearRender('textos');

      if (this.config.varCloseForce) {
        // Cierre definitivo: mostrar modal de error y no intentar reconectar
        store.setShowModalReconnect(false);
        alert('La conexión fue cerrada por el servidor. Si persiste, contactá a un admin.');
        return;
      }

      // Cierre normal: mostrar modal de reconexión y reintentar
      store.setShowModalReconnect(true);
      setTimeout(() => {
        this.startWebSocket();
      }, 5000);
    };

    this.config.ws.onerror = (err: Event) => {
      console.log('WebSocket Error');
      console.log(err);
    };

    this.config.ws.onmessage = this.messages.connectionMessages;
  }
}

export default Connection;
