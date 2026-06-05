import { useGameStore } from '../store/gameStore';
import type { Inits } from './inits';
import type { User } from './user';
import type { Package } from './connection/package';
import type { EngineConfig } from './config';
import type { Game } from './game';
import type { Personaje, GrhFrame } from './types';

type CanvasLayer = 'background' | 'techos' | 'foreground' | 'items' | 'textos';

interface CanvasLayerData {
  ctx: CanvasRenderingContext2D;
}

export interface RefCanvas {
  background: HTMLCanvasElement;
  techos: HTMLCanvasElement;
  foreground: HTMLCanvasElement;
  items: HTMLCanvasElement;
  textos: HTMLCanvasElement;
}

function dumpError(err: unknown): void {
  if (err && typeof err === 'object') {
    const e = err as Error;
    if (e.message) console.log('\nMessage: ' + e.message);
    if (e.stack) {
      console.log('\nStacktrace:');
      console.log('====================');
      console.log(e.stack);
    }
  } else {
    console.log('dumpError :: argument is not an object');
  }
}

export class Engine {
  private inits: Inits;
  private user: User;
  private pkg: Package;
  private config: EngineConfig;
  private game: Game;
  private refCanvas: RefCanvas;

  private engineBaseSpeed: number = 0.016;
  delta: number = 0;
  personajes: Record<number | string, Personaje> = {};

  private lastDelta: number = 0;
  private timerTicksPerFrame: number = 0;
  private lFrameTimer: number = 0;
  private lastFrameTime: number = 0;
  private framesPerSecCounter: number = 0;
  FPS: number = 0;
  ping: number = 0;

  private offsetCounterX: number = 0;
  private offsetCounterY: number = 0;
  private scrollPixelsPerFrameX: number = 9;
  private scrollPixelsPerFrameY: number = 9;

  private posYDescClient: number = 0;
  private timeMoveDescClient: number = 0;
  private timeWalk: number = 0;
  private stepAudio: HTMLAudioElement | null = null;
  private stepToggle: boolean = false;
  private respawning: boolean = false;
  private lastRespawnAt: number = 0;

  canvas: Record<CanvasLayer, CanvasLayerData> = {} as Record<CanvasLayer, CanvasLayerData>;
  private keydown: Record<number, boolean> = {};
  private directionQueue: number[] = [];

  constructor(inits: Inits, user: User, pkg: Package, config: EngineConfig, game: Game, refCanvas: RefCanvas) {
    this.inits = inits;
    this.user = user;
    this.pkg = pkg;
    this.config = config;
    this.game = game;
    this.refCanvas = refCanvas;

    const isTypingElement = (el: Element | null) => {
      if (!el) return false;
      const tag = (el as HTMLElement).tagName;
      if (!tag) return false;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      // contenteditable check
      if ((el as HTMLElement).getAttribute && (el as HTMLElement).getAttribute('contenteditable') === 'true') return true;
      return false;
    };

    document.addEventListener('keydown', e => {
      const { keyCodeDefault, showInputText } = useGameStore.getState();
      // If an input/textarea/select/contenteditable has focus, don't treat keys as movement
      if (isTypingElement(document.activeElement)) return;
      const dirKeys = [0, 1, 2, 3].map(i => keyCodeDefault[i]);
      if (dirKeys.includes(e.keyCode)) {
        // Prevent browser accent-picker on Mac and prevent typing into inputs while walking
        if (!showInputText) e.preventDefault();
        if (!showInputText) {
          this.keydown[e.keyCode] = true;
          if (!this.directionQueue.includes(e.keyCode)) {
            this.directionQueue.push(e.keyCode);
          }
        }
      } else if (keyCodeDefault[4] === e.keyCode) {
        if (!showInputText) this.keydown[e.keyCode] = true;
      }
    });

    document.addEventListener('keyup', e => {
      // Always process keyup so key state is cleared even when an input had focus.
      const keys = useGameStore.getState().keyCodeDefault;
      if ([0, 1, 2, 3, 4].map(i => keys[i]).includes(e.keyCode)) {
        this.keydown[e.keyCode] = false;
        this.directionQueue = this.directionQueue.filter(k => k !== e.keyCode);
      }
    });
  }

  initCanvas = async (): Promise<void> => {
    this.canvas.background = { ctx: this.refCanvas.background.getContext('2d', { alpha: false })! };
    this.canvas.techos = { ctx: this.refCanvas.techos.getContext('2d')! };
    this.canvas.foreground = { ctx: this.refCanvas.foreground.getContext('2d')! };
    this.canvas.items = { ctx: this.refCanvas.items.getContext('2d')! };
    this.canvas.textos = { ctx: this.refCanvas.textos.getContext('2d')! };

    await Promise.all([
      this.inits.loadObjs(),
      this.inits.loadHeads(),
      this.inits.loadArmas(),
      this.inits.loadEscudos(),
      this.inits.loadCascos(),
      this.inits.loadBodies(),
      this.inits.loadFxs(),
      this.inits.loadGraphics(),
    ]);
  };

  timestamp = (): number => {
    return window.performance?.now ? window.performance.now() : new Date().getTime();
  };

  cleanMapData = (idMap: number): void => {
    if (this.inits.mapData[idMap]) {
      for (let y = 1; y <= 100; y++) {
        for (let x = 1; x <= 100; x++) {
          this.inits.mapData[idMap][y][x].id = 0;
          if (this.inits.mapa[idMap]?.[y]?.[x]) {
            delete this.inits.mapa[idMap][y][x].o;
          }
        }
      }
    }
  };

  setMapData = (idMap: number, pos: { x: number; y: number }, data: number | string): void => {
    if (!this.inits.mapData[idMap]) this.inits.createMapData(idMap);
    if (pos.y >= 1 && pos.y <= 100 && pos.x >= 1 && pos.x <= 100) {
      this.inits.mapData[idMap][pos.y][pos.x].id = data;
    }
  };

  /** Reset camera and movement animation state. Used on initial spawn so the
   *  viewport is centered correctly regardless of any previous partial state. */
  resetCameraState = (): void => {
    this.user.addtoUserPos.x = 0;
    this.user.addtoUserPos.y = 0;
    this.offsetCounterX = 0;
    this.offsetCounterY = 0;
    this.user.moving = false;
  };

  /**
   * Force clear key state and pending direction queue to avoid stuck movement
   * when focus changes (e.g. closing chat).
   */
  clearInputKeys = (): void => {
    this.keydown = {};
    this.directionQueue = [];
  };

  clickCanvas = (pos: { x: number; y: number }): void => {
    if (!this.config.ws || this.config.ws.readyState !== WebSocket.OPEN) return;
    this.pkg.setPackageID(this.pkg.serverPacketID.click);
    this.pkg.writeByte(pos.x);
    this.pkg.writeByte(pos.y);
    this.config.ws.send(this.pkg.dataSend());

    // Helper: resolve target tile for spells/ranged attacks.
    // Previously we only checked the clicked tile and the tile above; expand
    // the vertical window to also consider the tile below so spells/flechas
    // have a higher chance to hit targets that are slightly offset vertically.
    // Priority: clicked tile -> above -> below.
    const resolveTargetTile = (p: { x: number; y: number }) => {
      const map = this.inits.mapData[this.config.mapNumber];
      const candidates = [ { x: p.x, y: p.y }, { x: p.x, y: p.y - 1 }, { x: p.x, y: p.y + 1 } ];
      for (const c of candidates) {
        if (c.y >= 1 && c.y <= 100 && map?.[c.y]?.[c.x] && map[c.y][c.x].id) return { x: c.x, y: c.y };
      }
      return { x: p.x, y: p.y };
    };

    if (this.config.hechizoSelected) {
      useGameStore.getState().setCrosshair(false);

      if (+Date.now() - this.config.timeSpellStart > this.config.intervalSpell) {
        this.config.timeSpellStart = +Date.now();
        const spell = this.user.spells[this.config.hechizoSelected];
        if (spell && this.user.mana >= spell.manaRequired) {
          const target = resolveTargetTile(pos);
          this.pkg.setPackageID(this.pkg.serverPacketID.attackSpell);
          this.pkg.writeByte(this.config.hechizoSelected);
          this.pkg.writeByte(target.x);
          this.pkg.writeByte(target.y);
          this.config.ws.send(this.pkg.dataSend());
          // Clear spell selection client-side so subsequent clicks don't
          // keep attempting to cast the same spell. Keep the UI list
          // selection highlighted by NOT clearing `selectedSpell` in the store.
          try { this.config.hechizoSelected = 0; } catch (e) {}
          try { useGameStore.getState().setCrosshair(false); } catch (e) {}
        } else {
          this.game.writeConsole('No tenés suficiente mana para lanzar este hechizo.', 'white');
        }
      } else {
        const msg = 'No puedes lanzar hechizos tan rápido!';
        this.game.writeConsole(msg, 'white');
        try { useGameStore.getState().setGameToast(msg); } catch (e) {}
      }
    }

    if (this.config.itemSelected) {
      useGameStore.getState().setCrosshair(false);

      if (+Date.now() - this.config.timeRangeStart > this.config.rangeInterval) {
        this.config.timeRangeStart = +Date.now();
        const target = resolveTargetTile(pos);
        this.pkg.setPackageID(this.pkg.serverPacketID.attackRange);
        this.pkg.writeByte(target.x);
        this.pkg.writeByte(target.y);
        this.config.ws.send(this.pkg.dataSend());
        this.config.itemSelected = 0;
      } else {
        const msg = 'No puedes disparar tan rápido!';
        this.game.writeConsole(msg, 'white');
        try { useGameStore.getState().setGameToast(msg); } catch (e) {}
        this.config.itemSelected = 0;
      }
    }
  };

  setPersonaje = (personaje: Personaje): void => {
    personaje.spawnTime = Date.now();
    this.personajes[personaje.id] = personaje;
  };

  deleteAllPersonajes = (): void => {
    this.personajes = {};
  };

  setAttrPersonaje = (idPersonaje: number | string, attr: string, data: unknown): void => {
    if (this.personajes[idPersonaje]) {
      (this.personajes[idPersonaje] as any)[attr] = data;
    }
  };

  deletePersonaje = (idPersonaje: number | string): void => {
    const pj = this.personajes[idPersonaje];
    if (pj) {
      this.inits.mapData[this.config.mapNumber][pj.pos.y][pj.pos.x].id = 0;
      delete this.personajes[idPersonaje];
      if (this.config.dialogs[idPersonaje]) {
        delete this.config.dialogs[idPersonaje];
      }
    }
  };

  actPositionServer = (pos: { x: number; y: number }, heading: number): void => {
    const pj = this.personajes[this.user.id];
    if (!pj) return;

    if (this.user.pos.x !== pos.x || this.user.pos.y !== pos.y) {
      this.user.pos.x = pos.x;
      this.user.pos.y = pos.y;

      this.inits.mapData[this.config.mapNumber][pj.pos.y][pj.pos.x].id = 0;
      pj.pos.x = pos.x;
      pj.pos.y = pos.y;
      pj.heading = heading;
      this.inits.mapData[this.config.mapNumber][pj.pos.y][pj.pos.x].id = this.user.id;

      // If we recently respawned, avoid force-resetting animation offsets —
      // the client already preserved them to produce a smooth transition.
      const now = Date.now();
      if (now - this.lastRespawnAt < 800) {
        // just update positions but keep animation state
        this.renderBackground(this.offsetCounterX, this.offsetCounterY);
      } else {
        // Reset animation state to prevent visual jump on server correction
        this.user.moving = false;
        this.user.addtoUserPos.x = 0;
        this.user.addtoUserPos.y = 0;
        this.offsetCounterX = 0;
        this.offsetCounterY = 0;
        pj.moving = false;
        pj.moveOffsetX = 0;
        pj.moveOffsetY = 0;
        pj.scrollDirectionX = 0;
        pj.scrollDirectionY = 0;

        this.renderBackground(0, 0);
      }
    }
  };

  inmovilizado = (pos: { x: number; y: number }): void => {
    const pj = this.personajes[this.user.id];
    if (!pj) return;

    if (this.user.pos.x !== pos.x || this.user.pos.y !== pos.y) {
      this.user.pos.x = pos.x;
      this.user.pos.y = pos.y;

      this.inits.mapData[this.config.mapNumber][pj.pos.y][pj.pos.x].id = 0;
      pj.pos.x = pos.x;
      pj.pos.y = pos.y;
      this.inits.mapData[this.config.mapNumber][pj.pos.y][pj.pos.x].id = this.user.id;

      this.renderBackground(0, 0);
    }
  };

  hit = (): void => {
    this.config.timeHitStart = +Date.now();
    // If equipped weapon is a projectile, prepare crosshair instead of firing immediately
    try {
      const items = this.user.items || {};
      for (const k in items) {
        const it = items[k];
        if (it && it.equipped) {
          const obj = this.inits.objs[it.idItem];
          if (obj && obj.proyectil) {
            useGameStore.getState().setCrosshair(true);
            this.config.itemSelected = it.idItem;
            try { this.config.timeRangeStart = +Date.now() - this.config.rangeInterval - 1; } catch (e) {}
            // Inform server we prepared a ranged attack so it can register the prepare timestamp
            this.pkg.setPackageID(this.pkg.serverPacketID.attackMele);
            this.config.ws!.send(this.pkg.dataSend());
            return;
          }
        }
      }
    } catch (e) { /* ignore client-side check errors */ }

    this.pkg.setPackageID(this.pkg.serverPacketID.attackMele);
    this.config.ws!.send(this.pkg.dataSend());
  };

  loop = (): void => {
    const now = this.timestamp();

    // On first invocation, initialize timers and wait for the next RAF.
    if (!this.lastFrameTime) {
      this.lastFrameTime = now;
      this.lastDelta = now;
      requestAnimationFrame(this.loop);
      return;
    }

    const maxFps = this.config.MAX_FPS ?? 0;
    const elapsed = now - this.lastFrameTime;

    if (maxFps > 0) {
      const MS_PER_FRAME = 1000 / maxFps;
      if (elapsed < MS_PER_FRAME) {
        requestAnimationFrame(this.loop);
        return;
      }
    }

    // Use elapsed since last processed frame as delta. This avoids updating
    // lastDelta on skipped frames (when capped) which produced very small
    // deltas and caused animation/movement jitter.
    this.delta = elapsed;
    this.lastFrameTime = now;

    if (this.user.id) {
      this.check();
      this.render();
    }

    requestAnimationFrame(this.loop);
  };

  check = (): void => {
    const { showInputText, keyCodeDefault } = useGameStore.getState();
    // Snapshot mutable state at frame start to prevent mid-frame mutation by event listeners
    const queueSnapshot = [...this.directionQueue];
    const keydownSnapshot = { ...this.keydown };

    if (!this.user.moving && this.user.pos.x > 0 && this.user.pos.y > 0 && !showInputText) {
      const kc = this.config.nameKeyCode;
      const dirMap: Array<[number, number]> = [
        [keyCodeDefault[kc.flechaIzquierda], this.config.direcciones.left],
        [keyCodeDefault[kc.flechaDerecha],   this.config.direcciones.right],
        [keyCodeDefault[kc.flechaArriba],    this.config.direcciones.up],
        [keyCodeDefault[kc.flechaAbajo],     this.config.direcciones.down],
      ];
      for (let i = queueSnapshot.length - 1; i >= 0; i--) {
        const key = queueSnapshot[i];
        const entry = dirMap.find(([k]) => k === key);
        if (entry && keydownSnapshot[key]) {
          this.moveTo(this.user.id, entry[1]);
          break;
        }
      }
    }
  };

  clearRender = (capa: CanvasLayer): void => {
    this.canvas[capa].ctx.clearRect(0, 0, this.config.canvasSize.width, this.config.canvasSize.height);
  };

  showNextFrame = (): void => {
    try {
      if (this.user.moving) {
        if (this.user.addtoUserPos.x) {
          this.offsetCounterX -= 9 * this.user.addtoUserPos.x * this.timerTicksPerFrame;

          if (Math.abs(this.offsetCounterX) >= Math.abs(32 * this.user.addtoUserPos.x)) {
            this.offsetCounterX = 0;
            this.user.addtoUserPos.x = 0;
            this.user.moving = false;
          }
        }

        if (this.user.addtoUserPos.y) {
          this.offsetCounterY -= this.scrollPixelsPerFrameY * this.user.addtoUserPos.y * this.timerTicksPerFrame;

          if (Math.abs(this.offsetCounterY) >= Math.abs(32 * this.user.addtoUserPos.y)) {
            this.offsetCounterY = 0;
            this.user.addtoUserPos.y = 0;
            this.user.moving = false;
          }
        }

        this.renderBackground(this.offsetCounterX, this.offsetCounterY);
      }

      this.renderScreen(
        this.user.pos.x - this.user.addtoUserPos.x,
        this.user.pos.y - this.user.addtoUserPos.y,
        this.offsetCounterX,
        this.offsetCounterY,
      );
    } catch (err) {
      dumpError(err);
    }
  };

  fps = (): void => {
    if (this.timestamp() - this.lFrameTimer > 1000) {
      this.FPS = this.framesPerSecCounter;
      this.framesPerSecCounter = 0;
      this.lFrameTimer = this.timestamp();
    }
  };

  render = (): void => {
    try {
      this.showNextFrame();
      this.fps();
      this.framesPerSecCounter++;
      this.timerTicksPerFrame = this.delta * this.engineBaseSpeed;
    } catch (err) {
      dumpError(err);
    }
  };

  updateItems = (pixelOffsetX: number, pixelOffsetY: number): void => {
    this.clearRender('items');

    const tileX = this.user.pos.x - this.user.addtoUserPos.x;
    const tileY = this.user.pos.y - this.user.addtoUserPos.y;

    let PixelOffsetXTemp = 0;
    let PixelOffsetYTemp = 0;
    let minXOffset = 0;
    let minYOffset = 0;
    let ScreenX = 0;
    let ScreenY = 0;

    let minY = tileY - 9 - this.config.TileBufferSize + 2;
    let maxY = tileY + 10 + this.config.TileBufferSize;
    let minX = tileX - 13 - this.config.TileBufferSize + 2;
    let maxX = tileX + 14 + this.config.TileBufferSize;

    if (minY < this.config.YMinMapSize) { minYOffset = this.config.YMinMapSize - minY; minY = this.config.YMinMapSize; }
    if (maxY > this.config.YMaxMapSize) maxY = this.config.YMaxMapSize;
    if (minX < this.config.XMinMapSize) { minXOffset = this.config.XMinMapSize - minX; minX = this.config.XMinMapSize; }
    if (maxX > this.config.XMaxMapSize) maxX = this.config.XMaxMapSize;

    ScreenY = minYOffset - this.config.TileBufferSize;

    for (let y = minY; y < maxY; y++) {
      ScreenX = minXOffset - this.config.TileBufferSize;

      for (let x = minX; x < maxX; x++) {
        PixelOffsetXTemp = ScreenX * 32 + pixelOffsetX;
        PixelOffsetYTemp = ScreenY * 32 + pixelOffsetY;

        const objInfo = this.inits.mapa[this.config.mapNumber]?.[y]?.[x]?.o;

        if (objInfo) {
          let grhObj = this.inits.graphics[this.inits.objs[objInfo.oi]?.grhIndex];

          if (grhObj && grhObj.numFrames === 1 && grhObj.frames) {
            const CurrentGrhIndex = grhObj.frames[1];
            grhObj = this.inits.graphics[CurrentGrhIndex];

            PixelOffsetXTemp -= Math.floor((grhObj.width * 16) / 32) - 48;
            PixelOffsetYTemp -= Math.floor((grhObj.height * 16) / 16) - 64;

            this.drawGrhCapa('items', grhObj, PixelOffsetXTemp, PixelOffsetYTemp);
          }
        }

        ScreenX++;
      }
      ScreenY++;
    }
  };

  renderBackground = (pixelOffsetX: number, pixelOffsetY: number): void => {
    this.clearRender('background');
    this.clearRender('techos');

    // Keep out-of-map area black when the camera is near map borders.
    this.canvas.background.ctx.fillStyle = '#000';
    this.canvas.background.ctx.fillRect(0, 0, this.config.canvasSize.width, this.config.canvasSize.height);

    const tileX = this.user.pos.x - this.user.addtoUserPos.x;
    const tileY = this.user.pos.y - this.user.addtoUserPos.y;

    let ScreenX = 0;
    let ScreenY = 0;

    const screenminY = tileY - 9;
    const screenmaxY = tileY + 10;
    const screenminX = tileX - 13;
    const screenmaxX = tileX + 14;

    for (let y = screenminY; y < screenmaxY; y++) {
      for (let x = screenminX; x < screenmaxX; x++) {
        if (x > 0 && x <= this.config.XMaxMapSize && y > 0 && y <= this.config.YMaxMapSize) {
          const tempPixelOffsetX = (ScreenX - 1) * 32 + pixelOffsetX;
          const tempPixelOffsetY = (ScreenY - 1) * 32 + pixelOffsetY;

          const grhCapa1 = this.inits.graphics[this.inits.mapa[this.config.mapNumber]?.[y]?.[x]?.g?.[1]!];

          if (grhCapa1 && grhCapa1.numFrames === 1) {
            this.drawGrhCapa('background', grhCapa1, tempPixelOffsetX, tempPixelOffsetY);
          }
        }
        ScreenX++;
      }
      ScreenX = 0;
      ScreenY++;
    }

    this.updateItems(pixelOffsetX, pixelOffsetY);
    this.config.actTechos = true;
  };

  renderScreen = (tileX: number, tileY: number, pixelOffsetX: number, pixelOffsetY: number): void => {
    this.clearRender('foreground');
    this.clearRender('textos');

    const animFactor = this.config.ANIMATION_SPEED_FACTOR ?? 1;

    let PixelOffsetXTemp = 0;
    let PixelOffsetYTemp = 0;
    let minXOffset = 0;
    let minYOffset = 0;
    let ScreenX = 0;
    let ScreenY = 0;

    const screenminY = tileY - 10;
    const screenmaxY = tileY + 9;
    const screenminX = tileX - 14;
    const screenmaxX = tileX + 13;

    const screenminY2 = tileY - 9;
    const screenmaxY2 = tileY + 10;
    const screenminX2 = tileX - 13;
    const screenmaxX2 = tileX + 14;

    let minY = screenminY - this.config.TileBufferSize + 3;
    let maxY = screenmaxY + this.config.TileBufferSize;
    let minX = screenminX - this.config.TileBufferSize + 3;
    let maxX = screenmaxX + this.config.TileBufferSize;

    if (minY < this.config.YMinMapSize) { minYOffset = this.config.YMinMapSize - minY; minY = this.config.YMinMapSize; }
    if (maxY > this.config.YMaxMapSize) maxY = this.config.YMaxMapSize;
    if (minX < this.config.XMinMapSize) { minXOffset = this.config.XMinMapSize - minX; minX = this.config.XMinMapSize; }
    if (maxX > this.config.XMaxMapSize) maxX = this.config.XMaxMapSize;

    // Layer 1 animated + layer 2
    for (let y = screenminY2; y < screenmaxY2; y++) {
      for (let x = screenminX2; x < screenmaxX2; x++) {
        if (x > 0 && x <= this.config.XMaxMapSize && y > 0 && y <= this.config.YMaxMapSize) {
          const tempPixelOffsetX = (ScreenX - 1) * 32 + pixelOffsetX;
          const tempPixelOffsetY = (ScreenY - 1) * 32 + pixelOffsetY;

          let grhCapa1 = this.inits.graphics[this.inits.mapa[this.config.mapNumber]?.[y]?.[x]?.g?.[1]!];
          if (grhCapa1 && (grhCapa1.numFrames ?? 0) > 1 && grhCapa1.frames && grhCapa1.speed) {
            const frame1 = (Math.floor((Date.now() * animFactor) / grhCapa1.speed) % grhCapa1.numFrames!) + 1;
            const currentGrh1 = this.inits.graphics[grhCapa1.frames[frame1]];
            if (currentGrh1) this.drawGrhCapa('foreground', currentGrh1, tempPixelOffsetX, tempPixelOffsetY);
          }

          const grhCapa2Raw = this.inits.graphics[this.inits.mapa[this.config.mapNumber]?.[y]?.[x]?.g?.[2]!];
          if (grhCapa2Raw) {
            let grhCapa2 = grhCapa2Raw;
            if ((grhCapa2Raw.numFrames ?? 0) > 1 && grhCapa2Raw.frames && grhCapa2Raw.speed) {
              const frame2 = (Math.floor((Date.now() * animFactor) / grhCapa2Raw.speed) % grhCapa2Raw.numFrames!) + 1;
              grhCapa2 = this.inits.graphics[grhCapa2Raw.frames[frame2]];
            }
            if (grhCapa2) this.drawGrhCapa('foreground', grhCapa2, tempPixelOffsetX, tempPixelOffsetY);
          }


        }
        ScreenX++;
      }
      ScreenX = 0;
      ScreenY++;
    }

    // Animated objects
    ScreenY = minYOffset - this.config.TileBufferSize;
    for (let y = minY; y < maxY; y++) {
      ScreenX = minXOffset - this.config.TileBufferSize;
      for (let x = minX; x < maxX; x++) {
        PixelOffsetXTemp = ScreenX * 32 + pixelOffsetX;
        PixelOffsetYTemp = ScreenY * 32 + pixelOffsetY;

        const objInfo = this.inits.mapa[this.config.mapNumber]?.[y]?.[x]?.o;
        if (objInfo) {
          let grhObj = this.inits.graphics[this.inits.objs[objInfo.oi]?.grhIndex];
          if (grhObj && (grhObj.numFrames ?? 0) > 1 && grhObj.frames && grhObj.speed) {
            const frameObj = (Math.floor((Date.now() * animFactor) / grhObj.speed) % grhObj.numFrames!) + 1;
            grhObj = this.inits.graphics[grhObj.frames[frameObj]];
            if (grhObj) {
              PixelOffsetXTemp -= Math.floor((grhObj.width * 16) / 32) - 48;
              PixelOffsetYTemp -= Math.floor((grhObj.height * 16) / 16) - 64;
              this.drawGrhCapa('foreground', grhObj, PixelOffsetXTemp, PixelOffsetYTemp);
            }
          }
        }
        ScreenX++;
      }
      ScreenY++;
    }

    // Characters + layer 3
    ScreenY = minYOffset - this.config.TileBufferSize;
    for (let y = minY; y < maxY; y++) {
      ScreenX = minXOffset - this.config.TileBufferSize;
      for (let x = minX; x < maxX; x++) {
        PixelOffsetXTemp = ScreenX * 32 + pixelOffsetX;
        PixelOffsetYTemp = ScreenY * 32 + pixelOffsetY;

        let grhCapa3 = this.inits.graphics[this.inits.mapa[this.config.mapNumber]?.[y]?.[x]?.g?.[3]!];

        if (x >= 0 && x <= this.config.XMaxMapSize && y >= 0 && y <= this.config.YMaxMapSize) {
          const cellId = this.inits.mapData[this.config.mapNumber]?.[y]?.[x]?.id;
          if (cellId) {
            const tempPixelOffsetX = (ScreenX + 1) * 32 + pixelOffsetX;
            const tempPixelOffsetY = (ScreenY + 1) * 32 + pixelOffsetY;
            const personaje = this.personajes[cellId as number];

            if (personaje) {
              const isSelf = personaje.id === this.user.id;
              const isInvisible = personaje.invisible || (isSelf && this.user.invisible);
              const isGhost = !!personaje.ghost;

                if (isGhost && !isSelf) {
                  // Smooth ghost fade animation (triangle: fade-in then fade-out)
                  const now = Date.now();
                  const start = personaje.ghostStart || 0;
                  const dur = personaje.ghostDuration || 600;
                  const peak = 0.2;
                  let alpha = 0;
                  const elapsed = now - start;
                  if (elapsed > 0 && elapsed < dur) {
                    const t = elapsed / dur;
                    if (t <= 0.5) alpha = peak * (t * 2); // fade in
                    else alpha = peak * (1 - (t - 0.5) * 2); // fade out
                  } else {
                    alpha = 0; // outside animation window
                  }
                  if (alpha > 0) {
                    this.canvas.foreground.ctx.save();
                    this.canvas.foreground.ctx.globalAlpha = alpha;
                    this.charRender(personaje, tempPixelOffsetX, tempPixelOffsetY);
                    this.canvas.foreground.ctx.restore();
                  }
                } else if (isInvisible && !isSelf) {
                  // Skip — invisible other player
                } else if (isInvisible && isSelf) {
                  this.canvas.foreground.ctx.save();
                  this.canvas.foreground.ctx.globalAlpha = 0.5;
                  this.charRender(personaje, tempPixelOffsetX, tempPixelOffsetY);
                  this.canvas.foreground.ctx.restore();
                } else {
                const spawnAge = Date.now() - (personaje.spawnTime ?? 0);
                const SPAWN_FADE_MS = 600;
                if (spawnAge < SPAWN_FADE_MS) {
                  this.canvas.foreground.ctx.save();
                  this.canvas.foreground.ctx.globalAlpha = spawnAge / SPAWN_FADE_MS;
                  this.charRender(personaje, tempPixelOffsetX, tempPixelOffsetY);
                  this.canvas.foreground.ctx.restore();
                } else {
                  this.charRender(personaje, tempPixelOffsetX, tempPixelOffsetY);
                }
              }
            }
          }
        }

        if (grhCapa3 && grhCapa3.numFrames && grhCapa3.frames) {
          const CurrentGrhIndex = grhCapa3.frames[1];
          grhCapa3 = this.inits.graphics[CurrentGrhIndex];
          PixelOffsetXTemp -= Math.floor((grhCapa3.width * 16) / 32) - 48;
          PixelOffsetYTemp -= Math.floor((grhCapa3.height * 16) / 16) - 64;
          // Height is in pixels, tile = 32px. Graphic extends (height-64)/32 tiles above anchor.
          const g3HeightTiles = Math.max(0, Math.ceil((grhCapa3.height - 64) / 32));
          const behindG3 = x === tileX && y > tileY && y <= tileY + g3HeightTiles;
          if (behindG3) this.canvas.foreground.ctx.globalAlpha = 0.3;
          this.drawGrhCapa('foreground', grhCapa3, PixelOffsetXTemp, PixelOffsetYTemp);
          if (behindG3) this.canvas.foreground.ctx.globalAlpha = 1;
        }

        ScreenX++;
      }
      ScreenY++;
    }

    // Techos (layer 4 / roofs)
    if (this.config.actTechos) {
      ScreenY = minYOffset - this.config.TileBufferSize;

      const _userPos = this.user?.pos;
      let playerInsideBuilding = false;
      if (_userPos) {
        const px = _userPos.x, py = _userPos.y;
        outer: for (let dy = -6; dy <= 2; dy++) {
          for (let dx = -4; dx <= 4; dx++) {
            const cx = px + dx, cy = py + dy;
            if (cx >= 1 && cx <= 100 && cy >= 1 && cy <= 100) {
              const t = this.inits.mapa[this.config.mapNumber]?.[cy]?.[cx];
              if (t?.g?.[4]) { playerInsideBuilding = true; break outer; }
            }
          }
        }
      }

      for (let y = minY; y < maxY; y++) {
        ScreenX = minXOffset - this.config.TileBufferSize;
        for (let x = minX; x < maxX; x++) {
          let PixelOffXTemp = ScreenX * 32 + pixelOffsetX;
          let PixelOffYTemp = ScreenY * 32 + pixelOffsetY;

          let grhCapa4 = this.inits.graphics[this.inits.mapa[this.config.mapNumber]?.[y]?.[x]?.g?.[4]!];

          if (grhCapa4 && grhCapa4.numFrames && grhCapa4.frames) {
            const CurrentGrhIndex = grhCapa4.frames[1];
            grhCapa4 = this.inits.graphics[CurrentGrhIndex];
            PixelOffXTemp -= Math.floor((grhCapa4.width * 16) / 32) - 48;
            PixelOffYTemp -= Math.floor((grhCapa4.height * 16) / 16) - 64;

            const behindTree = _userPos && x === _userPos.x && y >= _userPos.y - 3 && y <= _userPos.y + 1;
            this.canvas.techos.ctx.globalAlpha = playerInsideBuilding ? 0 : (behindTree ? 0.3 : 1);
            this.drawGrhCapa('techos', grhCapa4, PixelOffXTemp, PixelOffYTemp);
            this.canvas.techos.ctx.globalAlpha = 1;
          }
          ScreenX++;
        }
        ScreenY++;
      }

      this.config.actTechos = false;
    }

    this.cargarDescCliente();

    // HUD
    const hudCtx = this.canvas.textos.ctx;
    hudCtx.save();
    hudCtx.fillStyle = 'rgba(0,0,0,0.4)';
    hudCtx.beginPath();
    const _r = 6, _bx = 4, _by = 4, _bw = 152, _bh = 54;
    hudCtx.moveTo(_bx + _r, _by);
    hudCtx.lineTo(_bx + _bw - _r, _by);
    hudCtx.quadraticCurveTo(_bx + _bw, _by, _bx + _bw, _by + _r);
    hudCtx.lineTo(_bx + _bw, _by + _bh - _r);
    hudCtx.quadraticCurveTo(_bx + _bw, _by + _bh, _bx + _bw - _r, _by + _bh);
    hudCtx.lineTo(_bx + _r, _by + _bh);
    hudCtx.quadraticCurveTo(_bx, _by + _bh, _bx, _by + _bh - _r);
    hudCtx.lineTo(_bx, _by + _r);
    hudCtx.quadraticCurveTo(_bx, _by, _bx + _r, _by);
    hudCtx.closePath();
    hudCtx.fill();
    hudCtx.restore();

    this.renderText('Online: ' + (this.config.usersOnline || 0), 10, 18, '#aaddff', true, 10, 'Tahoma');
    this.renderText('Ping (ms): ' + this.ping + ' | FPS: ' + this.FPS, 10, 30, 'white', true, 10, 'Tahoma');

    if (this.config.seguroActivado) {
      this.renderText('Seguro Activado', 10, 42, '#00cc44', true, 10, 'Tahoma');
    } else {
      this.renderText('Seguro Desactivado', 10, 42, 'red', true, 10, 'Tahoma');
    }
  };

  cargarDescCliente = (): void => {
    if (this.config.descClient.length) {
      this.posYDescClient = 0;
      if (this.timeMoveDescClient > 500) {
        this.config.descClient = [];
        this.timeMoveDescClient = 0;
      } else {
        this.timeMoveDescClient++;
      }
    }
  };

  drawGrhCapa = (capa: CanvasLayer, grh: GrhFrame, x: number, y: number, alpha?: boolean): void => {
    try {
      if (grh) {
        const image = this.inits.preCacheGraphics[grh.numFile];
        if (image) {
          if (alpha) this.canvas[capa].ctx.globalAlpha = 0.5;
          this.canvas[capa].ctx.drawImage(
            image, grh.sX, grh.sY, grh.width, grh.height,
            Math.round(x), Math.round(y), grh.width, grh.height,
          );
          if (alpha) this.canvas[capa].ctx.globalAlpha = 1;
        } else {
          if (grh.numFile) {
            this.inits.loadImage(grh.numFile)
              .then(() => this.drawGrhCapa(capa, grh, x, y, alpha))
              .catch(() => {
                if (grh.grhIndex) delete this.inits.graphics[grh.grhIndex];
                console.log('Error loading graphic');
              });
          }
        }
      }
    } catch (err) {
      dumpError(err);
    }
  };

  charRender = (personaje: Personaje, pixelOffsetX: number, pixelOffsetY: number): void => {
    try {
      let moved = false;

      if (personaje.moving) {
        if (personaje.scrollDirectionX) {
          personaje.moveOffsetX += this.scrollPixelsPerFrameX * personaje.scrollDirectionX * this.timerTicksPerFrame;
          moved = true;
          if (
            (this.sign(personaje.scrollDirectionX) === 1 && personaje.moveOffsetX >= 0) ||
            (this.sign(personaje.scrollDirectionX) === -1 && personaje.moveOffsetX <= 0)
          ) {
            personaje.moveOffsetX = 0;
            personaje.scrollDirectionX = 0;
          }
        }

        if (personaje.scrollDirectionY) {
          personaje.moveOffsetY += this.scrollPixelsPerFrameY * personaje.scrollDirectionY * this.timerTicksPerFrame;
          moved = true;
          if (
            (this.sign(personaje.scrollDirectionY) === 1 && personaje.moveOffsetY >= 0) ||
            (this.sign(personaje.scrollDirectionY) === -1 && personaje.moveOffsetY <= 0)
          ) {
            personaje.moveOffsetY = 0;
            personaje.scrollDirectionY = 0;
          }
        }
      }

      if (!moved) {
        personaje.frameCounter = 1;
        personaje.frameCounterWeapon = 1;
        personaje.frameCounterShield = 1;
        personaje.moving = false;
      }

      this.drawChar(personaje, pixelOffsetX + personaje.moveOffsetX, pixelOffsetY + personaje.moveOffsetY);

      if (personaje.fxId) {
        this.drawFx(personaje, pixelOffsetX + personaje.moveOffsetX, pixelOffsetY + personaje.moveOffsetY, true);
      }
    } catch (err) {
      dumpError(err);
    }
  };

  drawChar = (personaje: Personaje, sX: number, sY: number): void => {
    try {
      if (!this.delta) return;

      const animFactor = this.config.ANIMATION_SPEED_FACTOR ?? 1;

      let grhRopa: number = 0;
      let grhWeapon: number = 0;
      let grhShield: number = 0;

      if (personaje.idBody) grhRopa = this.inits.bodies[personaje.idBody][personaje.heading];
      if (personaje.idWeapon) grhWeapon = this.inits.armas[personaje.idWeapon]?.[personaje.heading];
      if (personaje.idShield) grhShield = this.inits.escudos[personaje.idShield]?.[personaje.heading];

      if (!grhRopa) return;
      const ropaGrh = this.inits.graphics[grhRopa];
      if (!ropaGrh) return;

      if (personaje.moving) {
        personaje.frameCounter += (this.delta * animFactor) / ropaGrh.speed!;
        if (Math.ceil(personaje.frameCounter) > ropaGrh.numFrames!) {
          personaje.frameCounter = 0;
          personaje.frameCounter += (this.delta * animFactor) / ropaGrh.speed!;
        }

        if (grhWeapon) {
          const weapGrh = this.inits.graphics[grhWeapon];
          if (weapGrh) {
            personaje.frameCounterWeapon += (this.delta * animFactor) / weapGrh.speed!;
            if (Math.ceil(personaje.frameCounterWeapon) > weapGrh.numFrames!) {
              personaje.frameCounterWeapon = 0;
              personaje.frameCounterWeapon += (this.delta * animFactor) / weapGrh.speed!;
            }
          }
        }

        if (grhShield) {
          const shieldGrh = this.inits.graphics[grhShield];
          if (shieldGrh) {
            personaje.frameCounterShield = (personaje.frameCounterShield ?? 1) + (this.delta * animFactor) / shieldGrh.speed!;
            if (Math.ceil(personaje.frameCounterShield!) > shieldGrh.numFrames!) {
              personaje.frameCounterShield = 0;
              personaje.frameCounterShield += (this.delta * animFactor) / shieldGrh.speed!;
            }
          }
        }
      }

      if (
        personaje.frameCounter > 0 &&
        Math.ceil(personaje.frameCounter) <= ropaGrh.numFrames!
      ) {
        const graphicsGrhRopa = grhRopa ? this.inits.graphics[ropaGrh.frames![Math.ceil(personaje.frameCounter)]] : null;
        const weaponGrh = grhWeapon ? this.inits.graphics[grhWeapon] : null;
        const graphicsGrhWeapon = weaponGrh ? this.inits.graphics[weaponGrh.frames![Math.ceil(personaje.frameCounterWeapon)]] : null;
        const shieldGrhData = grhShield ? this.inits.graphics[grhShield] : null;
        const graphicsGrhShield = shieldGrhData ? this.inits.graphics[shieldGrhData.frames![Math.ceil(personaje.frameCounterShield ?? 1)]] : null;

        // Head
        if (personaje.idHead) {
          const grhCabeza = this.inits.heads[personaje.idHead][personaje.heading];
          const graphicGrhHead = this.inits.graphics[grhCabeza];
          if (graphicGrhHead) {
            if (this.inits.preCacheGraphics[graphicGrhHead.numFile]) {
              this.canvas.foreground.ctx.drawImage(
                this.inits.preCacheGraphics[graphicGrhHead.numFile],
                graphicGrhHead.sX, graphicGrhHead.sY, graphicGrhHead.width, graphicGrhHead.height,
                sX + this.config.OffsetXHead,
                sY + this.inits.bodies[personaje.idBody!].headOffsetY - 18,
                graphicGrhHead.width, graphicGrhHead.height,
              );
            } else {
              this.inits.loadImage(graphicGrhHead.numFile);
            }
          }
        }

        // Body
        if (graphicsGrhRopa) {
          const w = graphicsGrhRopa.width, h = graphicsGrhRopa.height;
          const tmpsX = sX - Math.floor((w * 16) / 32) + 16;
          const tmpsY = sY - Math.floor((h * 32) / 32) + 32;
          if (this.inits.preCacheGraphics[graphicsGrhRopa.numFile]) {
            this.canvas.foreground.ctx.drawImage(
              this.inits.preCacheGraphics[graphicsGrhRopa.numFile],
              graphicsGrhRopa.sX, graphicsGrhRopa.sY, w, h, tmpsX, tmpsY, w, h,
            );
          } else {
            this.inits.loadImage(graphicsGrhRopa.numFile);
          }
        }

        // Helmet
        if (personaje.idHelmet) {
          const casco = this.inits.cascos[personaje.idHelmet];
          const grhHelmet = casco[personaje.heading];
          const graphicGrhHelmet = this.inits.graphics[grhHelmet];
          if (graphicGrhHelmet) {
            if (this.inits.preCacheGraphics[graphicGrhHelmet.numFile]) {
              this.canvas.foreground.ctx.drawImage(
                this.inits.preCacheGraphics[graphicGrhHelmet.numFile],
                graphicGrhHelmet.sX, graphicGrhHelmet.sY, graphicGrhHelmet.width, graphicGrhHelmet.height,
                sX + this.config.OffsetXHead + casco.offsetX,
                sY + this.inits.bodies[personaje.idBody!].headOffsetY - 18 + casco.offsetY,
                graphicGrhHelmet.width, graphicGrhHelmet.height,
              );
            } else {
              this.inits.loadImage(graphicGrhHelmet.numFile);
            }
          }
        }

        // Weapon
        if (graphicsGrhWeapon) {
          const w = graphicsGrhWeapon.width, h = graphicsGrhWeapon.height;
          const tmpsX = sX - Math.floor((w * 16) / 32) + 16;
          const tmpsY = sY - Math.floor((h * 32) / 32) + 28;
          if (this.inits.preCacheGraphics[graphicsGrhWeapon.numFile]) {
            this.canvas.foreground.ctx.drawImage(
              this.inits.preCacheGraphics[graphicsGrhWeapon.numFile],
              graphicsGrhWeapon.sX, graphicsGrhWeapon.sY, w, h, tmpsX, tmpsY, w, h,
            );
          } else {
            this.inits.loadImage(graphicsGrhWeapon.numFile);
          }
        }

        // Shield
        if (graphicsGrhShield) {
          const w = graphicsGrhShield.width, h = graphicsGrhShield.height;
          const tmpsX = sX - Math.floor((w * 16) / 32) + 16;
          const tmpsY = sY - Math.floor((h * 32) / 32) + 32;
          if (this.inits.preCacheGraphics[graphicsGrhShield.numFile]) {
            this.canvas.foreground.ctx.drawImage(
              this.inits.preCacheGraphics[graphicsGrhShield.numFile],
              graphicsGrhShield.sX, graphicsGrhShield.sY, w, h, tmpsX, tmpsY, w, h,
            );
          } else {
            this.inits.loadImage(graphicsGrhShield.numFile);
          }
        }

        // pj and dialog
        const charCenterX = sX + 16;

        if (!personaje.isNpc) {
          this.renderText2(personaje.nameCharacter, charCenterX, sY + 46, personaje.color, true, 13, 'Tahoma', 'center');
        }

        if (!personaje.isNpc && personaje.clan) {
          this.renderText2(personaje.clan, charCenterX, sY + 60, personaje.color, false, 11, 'Tahoma', 'center');
        }

        if (this.config.dialogs[personaje.id]) {
          this.renderDialog(
            personaje.id,
            sX + 16,
            sY + this.inits.bodies[personaje.idBody!].headOffsetY - this.config.dialogs[personaje.id].y - 10,
            this.config.dialogs[personaje.id].color,
            false,
            13,
            'Tahoma',
            !!personaje.isNpc,
          );
        }
      }
    } catch (err) {
      dumpError(err);
    }
  };

  drawFx = (personaje: Personaje, sX: number, sY: number, alpha?: boolean): void => {
    try {
      if (!this.delta) return;

      const animFactor = this.config.ANIMATION_SPEED_FACTOR ?? 1;
      const fxData = this.inits.fxs[personaje.fxId];
      if (!fxData) return;

      const grh = fxData.grh;
      const grhData = this.inits.graphics[grh];
      if (!grhData || !grhData.speed) return;

      personaje.frameFxCounter += (this.delta * animFactor) / grhData.speed;

      if (Math.ceil(personaje.frameFxCounter) > grhData.numFrames!) {
        personaje.frameFxCounter = 0;
        personaje.frameFxCounter += (this.delta * animFactor) / grhData.speed;
        const loopFx = [4, 5, 6, 16, 34];
        if (!loopFx.includes(personaje.fxId)) {
          personaje.fxId = 0;
        }
      }

      if (
        personaje.frameFxCounter > 0 &&
        Math.ceil(personaje.frameFxCounter) <= grhData.numFrames! &&
        personaje.fxId
      ) {
        const CurrentGrhIndex = grhData.frames![Math.ceil(personaje.frameFxCounter)];
        const graphicCurrentGrh = this.inits.graphics[CurrentGrhIndex];
        if (!graphicCurrentGrh) return;

        const w = graphicCurrentGrh.width, h = graphicCurrentGrh.height;

        const fxSX = sX + fxData.offsetX;
        const fxSY = sY + fxData.offsetY;

        if (alpha) this.canvas.foreground.ctx.globalAlpha = 0.6;

        if (this.inits.preCacheGraphics[graphicCurrentGrh.numFile]) {
          this.canvas.foreground.ctx.drawImage(
            this.inits.preCacheGraphics[graphicCurrentGrh.numFile],
            graphicCurrentGrh.sX, graphicCurrentGrh.sY, w, h, fxSX, fxSY, w, h,
          );
        } else {
          this.inits.loadImage(graphicCurrentGrh.numFile);
        }

        if (alpha) this.canvas.foreground.ctx.globalAlpha = 1;
      }
    } catch (err) {
      dumpError(err);
    }
  };

  renderDialog = (id: number | string, x: number, y: number, color: string, bold: boolean, fontSize: number, fontType: string, isNpc: boolean): void => {
    try {
      const ctx = this.canvas.textos.ctx;
      let options = '';
      if (bold) options += 'bold';
      if (fontSize) options += ' ' + fontSize + 'px';
      if (fontType) options += ' ' + fontType;
      ctx.font = options;

      const text = this.config.dialogs[id]?.msg;
      if (!text) return;

      const words = text.split(' ');
      const lineHeight = 16;
      const cantWordsPerLine = 4;
      const textLength = text.length;
      const wordsLength = words.length;

      const lines: string[] = [];
      let tmpWords = '';
      let tmpCount = 0;
      for (let i = 0; i < wordsLength; i++) {
        if (tmpCount <= cantWordsPerLine || textLength < 30) {
          tmpWords += words[i] + ' ';
        }
        tmpCount++;
        if ((tmpCount >= cantWordsPerLine && textLength >= 30) || i === wordsLength - 1) {
          lines.push(tmpWords.trim());
          tmpWords = '';
          tmpCount = 0;
        }
      }

      const numLines = lines.length;
      const posYText = numLines > 1 ? (numLines - 1) * lineHeight : 0;
      const maxWidth = lines.reduce((max, l) => Math.max(max, ctx.measureText(l).width), 0);
      const bgPad = 5;
      const bgW = maxWidth + bgPad * 2;
      const bgH = numLines * lineHeight + bgPad * 2;
      const bgX = x - bgW / 2;
      const bgY = y - posYText - lineHeight / 2 - bgPad;

      if (!isNpc && !this.config.dialogs[id]?.noBackground) {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.beginPath();
        const r = 4;
        ctx.moveTo(bgX + r, bgY);
        ctx.arcTo(bgX + bgW, bgY, bgX + bgW, bgY + bgH, r);
        ctx.arcTo(bgX + bgW, bgY + bgH, bgX, bgY + bgH, r);
        ctx.arcTo(bgX, bgY + bgH, bgX, bgY, r);
        ctx.arcTo(bgX, bgY, bgX + bgW, bgY, r);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      if (color) ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.lineWidth = 2;

      for (let i = 0; i < numLines; i++) {
        const textPosY = y + lineHeight * i - posYText;
        ctx.strokeText(lines[i], x, textPosY);
        ctx.fillText(lines[i], x, textPosY);
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 1;

      const dlg = this.config.dialogs[id];
      if (!dlg) return;
      // Increase dialog on-screen duration by 1/3: from 150 -> 200 frames
      if (dlg.life > 200) {
        delete this.config.dialogs[id];
      } else {
        if (dlg.y < 30) dlg.y++;
        dlg.life++;
      }
    } catch (err) {
      dumpError(err);
    }
  };

  renderText = (text: string, x: number, y: number, color?: string, bold?: boolean, fontSize?: number, fontType?: string): void => {
    try {
      let options = '';
      if (bold) options += 'bold';
      if (fontSize) options += ' ' + fontSize + 'px';
      if (fontType) options += ' ' + fontType;
      this.canvas.textos.ctx.font = options;
      if (color) this.canvas.textos.ctx.fillStyle = color;
      this.canvas.textos.ctx.strokeStyle = '#000000';
      this.canvas.textos.ctx.strokeText(text, x, y);
      this.canvas.textos.ctx.fillText(text, x, y);
    } catch (err) {
      dumpError(err);
    }
  };

  renderText2 = (text: string, x: number, y: number, color?: string, bold?: boolean, fontSize?: number, fontType?: string, textAlign?: CanvasTextAlign, bg?: string): void => {
    try {
      let options = '';
      if (bold) options += 'bold';
      if (fontSize) options += ' ' + fontSize + 'px';
      if (fontType) options += ' ' + fontType;
      const ctx = this.canvas.foreground.ctx;
      ctx.font = options;
      ctx.textAlign = textAlign || 'left';

      if (bg) {
        const metrics = ctx.measureText(text);
        const w = metrics.width + 8;
        const h = (fontSize || 12) + 4;
        ctx.save();
        ctx.fillStyle = bg;
        ctx.fillRect(textAlign === 'center' ? x - w / 2 : x - 2, y - h + 2, w, h);
        ctx.restore();
      }

      if (color) ctx.fillStyle = color;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 2.5;
      ctx.strokeText(text, x, y);
      ctx.lineWidth = 1;
      ctx.fillText(text, x, y);
      ctx.textAlign = 'left';
    } catch (err) {
      dumpError(err);
    }
  };

  moveTo = (userId: number, direccion: number): void => {
    if (+Date.now() - this.timeWalk > this.config.timeWalkMS) {
      if (!this.user.inmovilizado) {
        if (this.personajes[userId]) {
          this.moveScreen(direccion, false);
        }
      } else {
        this.pkg.setPackageID(this.pkg.serverPacketID.position);
        this.pkg.writeByte(direccion);
        this.config.ws!.send(this.pkg.dataSend());
        this.personajes[userId].heading = direccion;
        this.timeWalk = +Date.now();
      }
    }
  };

  moveScreen = (direccion: number, dontSend: boolean): void => {
    try {
      let x = 0, y = 0;

      switch (direccion) {
        case this.config.direcciones.up: y = -1; break;
        case this.config.direcciones.right: x = 1; break;
        case this.config.direcciones.down: y = 1; break;
        case this.config.direcciones.left: x = -1; break;
      }

      const tX = this.user.pos.x + x;
      const tY = this.user.pos.y + y;

      const hasBorderExit = !this.legalPos(tX, tY, this.user.navegando) && this.getBorderExit(tX, tY, x, y) !== null;

      if (this.legalPos(tX, tY, this.user.navegando) || hasBorderExit) {
        if (!hasBorderExit) {
          this.user.addtoUserPos.x = x;
          this.user.pos.x = tX;
          this.user.addtoUserPos.y = y;
          this.user.pos.y = tY;
          this.user.moving = true;
        }

        // If the destination tile has a tileExit, delay sending the packet until
        // the animation completes so the teleport fires visually on arrival
        const destTile = !hasBorderExit ? this.inits.mapa[this.config.mapNumber]?.[tY]?.[tX] : null;
        const hasTileExit = !!destTile?.tileExit;
        if (hasTileExit && !dontSend) {
          this.moveCharByHead(this.user.id, direccion, true); // play animation, don't send yet
          setTimeout(() => {
            this.pkg.setPackageID(this.pkg.serverPacketID.position);
            this.pkg.writeByte(direccion);
            this.config.ws!.send(this.pkg.dataSend());
          }, this.config.timeWalkMS);
        } else {
          this.moveCharByHead(this.user.id, direccion, dontSend);
        }
      } else {
        const pj = this.personajes[this.user.id];
        if (pj && pj.heading !== direccion) {
          pj.heading = direccion;
          this.pkg.setPackageID(this.pkg.serverPacketID.changeHeading);
          this.pkg.writeByte(direccion);
          this.config.ws!.send(this.pkg.dataSend());
        }
        // NOTE: removed auto-open-on-collision behavior — doors/objects must be opened by explicit click now.
      }

      this.timeWalk = +Date.now();

      // Sync pos to store
      const store = useGameStore.getState();
      store.setUser({ ...store.user, pos: { x: this.user.pos.x, y: this.user.pos.y, mapa: this.config.mapNumber } });
    } catch (err) {
      dumpError(err);
    }
  };

  /** Scans up to 4 tiles ahead in direction (dx,dy) for a tileExit behind a solid border wall.
   *  Only fires near map edges (first/last 20 tiles). Returns the tileExit or null. */
  getBorderExit = (startX: number, startY: number, dx: number, dy: number): any => {
    const playerX = this.user.pos.x, playerY = this.user.pos.y;
    const nearEdge = playerX <= 20 || playerX >= 81 || playerY <= 20 || playerY >= 81;
    if (!nearEdge) return null;
    const map = this.inits.mapa[this.config.mapNumber];
    for (let i = 1; i <= 4; i++) {
      const lx = startX + dx * i;
      const ly = startY + dy * i;
      if (lx < 1 || lx > 100 || ly < 1 || ly > 100) break;
      const tile = map?.[ly]?.[lx];
      if (tile?.tileExit) return tile.tileExit;
      if (!tile?.b) break; // hit a non-blocked, non-exit tile — not a border wall
    }
    return null;
  };

  legalPos = (tX: number, tY: number, aguaValida: number): boolean => {
    if (tX >= 1 && tY >= 1 && tX <= 100 && tY <= 100) {
      let ret = true;
      const tile = this.inits.mapa[this.config.mapNumber]?.[tY]?.[tX];
      if (!tile?.b) {
        const occupantId = this.inits.mapData[this.config.mapNumber]?.[tY]?.[tX]?.id;
        // Block if occupied by any character (player or NPC)
        ret = !occupantId;
      } else {
        ret = false;
      }

      // Exit tiles are always passable (server handles teleport before legalPos check)
      if (!ret && tile?.tileExit) return true;

      if (this.hayAgua(tX, tY)) {
        if (aguaValida && !this.inits.mapData[this.config.mapNumber]?.[tY]?.[tX]?.id) {
          ret = true;
        } else {
          ret = false;
        }
      } else {
        if (aguaValida) ret = false;
      }

      return ret;
    }
    return false;
  };

  hayAgua = (tX: number, tY: number): boolean => {
    const g1 = this.inits.mapa[this.config.mapNumber]?.[tY]?.[tX]?.g?.[1];
    const g2 = this.inits.mapa[this.config.mapNumber]?.[tY]?.[tX]?.g?.[2];

    return (
      ((g1 !== undefined && g1 >= 1505 && g1 <= 1520 && !g2) ||
      (g1 !== undefined && g1 >= 12439 && g1 <= 12454 && !g2) ||
      (g1 !== undefined && g1 >= 5665 && g1 <= 5680 && !g2) ||
      (g1 !== undefined && g1 >= 13547 && g1 <= 13562 && !g2))
    );
  };

  moveCharByHead = (idPj: number, heading: number, dontSend: boolean): void => {
    try {
      const personaje = this.personajes[idPj];
      if (!personaje) return;

      const oldX = personaje.pos.x;
      const oldY = personaje.pos.y;
      let newX = 0, newY = 0;

      if (heading === this.config.direcciones.right) newX = 1;
      else if (heading === this.config.direcciones.left) newX = -1;
      else if (heading === this.config.direcciones.down) newY = 1;
      else if (heading === this.config.direcciones.up) newY = -1;

      const posX = oldX + newX;
      const posY = oldY + newY;

      personaje.heading = heading;

      const mapNum = this.config.mapNumber;
      if (!this.inits.mapData[mapNum]) this.inits.createMapData(mapNum);
      if (this.inits.mapData[mapNum]?.[oldY]?.[oldX]) this.inits.mapData[mapNum][oldY][oldX].id = 0;
      if (posY >= 1 && posY <= 100 && posX >= 1 && posX <= 100 && this.inits.mapData[mapNum]?.[posY]?.[posX]) {
        this.inits.mapData[mapNum][posY][posX].id = idPj;
      }

      personaje.moving = true;
      personaje.pos.x = posX;
      personaje.pos.y = posY;
      personaje.moveOffsetX = -1 * (32 * newX);
      personaje.moveOffsetY = -1 * (32 * newY);
      personaje.scrollDirectionX = this.sign(newX);
      personaje.scrollDirectionY = this.sign(newY);

      if (!personaje.muerto && personaje.id === this.user?.id) {
        // Do not play walking steps while navegando (on a boat)
        if (!this.user?.navegando) {
          const stepId = this.stepToggle ? 24 : 23;
          if (!this.stepAudio) {
            this.stepAudio = new Audio(`/static/audio/WAV/${stepId}.wav`);
          } else {
            try {
              this.stepAudio.src = `/static/audio/WAV/${stepId}.wav`;
              this.stepAudio.currentTime = 0;
            } catch (e) {}
          }
          try {
            this.stepAudio.volume = typeof this.config.volume === 'number' ? this.config.volume : 0.5;
          } catch (e) {}
          this.stepToggle = !this.stepToggle;
          this.stepAudio.play().catch(() => {});
        }
      }

      if (!dontSend) {
        this.timeWalk = +Date.now();
        this.pkg.setPackageID(this.pkg.serverPacketID.position);
        this.pkg.writeByte(heading);
        this.config.ws!.send(this.pkg.dataSend());
      }
    } catch (err) {
      dumpError(err);
    }
  };

  moveCharByPos = (idPj: number | string, posX: number, posY: number): void => {
    try {
      const personaje = this.personajes[idPj];
      if (!personaje) return;

      const oldX = personaje.pos.x;
      const oldY = personaje.pos.y;

      let newX = posX - oldX;
      let newY = posY - oldY;
      let heading = 0;

      if (this.sign(newX) === 1) heading = this.config.direcciones.right;
      else if (this.sign(newX) === -1) heading = this.config.direcciones.left;
      else if (this.sign(newY) === 1) heading = this.config.direcciones.down;
      else if (this.sign(newY) === -1) heading = this.config.direcciones.up;

      personaje.heading = heading;

      const currentVisualX = personaje.pos.x * 32 + personaje.moveOffsetX;
      const currentVisualY = personaje.pos.y * 32 + personaje.moveOffsetY;

      const mapNumPos = this.config.mapNumber;
      if (!this.inits.mapData[mapNumPos]) this.inits.createMapData(mapNumPos);
      if (this.inits.mapData[mapNumPos]?.[oldY]?.[oldX]) this.inits.mapData[mapNumPos][oldY][oldX].id = 0;
      if (posY >= 1 && posY <= 100 && posX >= 1 && posX <= 100 && this.inits.mapData[mapNumPos]?.[posY]?.[posX]) {
        this.inits.mapData[mapNumPos][posY][posX].id = idPj;
      }

      personaje.pos.x = posX;
      personaje.pos.y = posY;

      if (Math.abs(newX) > 1 || Math.abs(newY) > 1) {
        personaje.moving = false;
        personaje.moveOffsetX = 0;
        personaje.moveOffsetY = 0;
        personaje.scrollDirectionX = 0;
        personaje.scrollDirectionY = 0;
        return;
      }

      personaje.moving = true;
      personaje.moveOffsetX = currentVisualX - posX * 32;
      personaje.moveOffsetY = currentVisualY - posY * 32;
      personaje.scrollDirectionX = this.sign(newX);
      personaje.scrollDirectionY = this.sign(newY);
    } catch (err) {
      dumpError(err);
    }
  };

  respawnMe = async (idPj: number | string, numMap: number, posX: number, posY: number): Promise<void> => {
    if (this.respawning) return;
    this.respawning = true;
    this.lastRespawnAt = Date.now();
    try {
      const personaje = this.personajes[idPj];
      if (!personaje) return;

      if (!this.inits.mapa[numMap]) {
        await this.inits.loadMap(numMap);
      }

      // Preserve current movement animation state to avoid visual jumps when
      // teleporting across map boundaries. We'll keep the existing offsets and
      // addtoUserPos values and restore them after the map swap so the final
      // step animation can complete smoothly.
      const prevAddto = { x: this.user.addtoUserPos.x, y: this.user.addtoUserPos.y };
      const prevOffset = { x: this.offsetCounterX, y: this.offsetCounterY };
      const prevMoving = this.user.moving;

      if (this.config.mapNumber !== numMap) {
        // Smooth visual transition: fade canvases out, switch maps, render, then fade back in
        try {
          const canvases = this.refCanvas;
          // apply quick fade out if possible
          Object.values(canvases).forEach((c: any) => {
            try { c.style.transition = 'opacity 120ms linear'; c.style.opacity = '0'; } catch (e) {}
          });
          // small pause to allow fade-out to be visible
          await new Promise(res => setTimeout(res, 120));
        } catch (e) { /* ignore fade errors */ }

        this.inits.mapData[this.config.mapNumber] = [];
        for (let y = 1; y <= 100; y++) {
          this.inits.mapData[this.config.mapNumber][y] = [];
          for (let x = 1; x <= 100; x++) {
            this.inits.mapData[this.config.mapNumber][y][x] = { id: 0 };
          }
        }

        this.config.mapNumber = numMap;
        this.user.pos.x = posX;
        this.user.pos.y = posY;
        personaje.pos.x = posX;
        personaje.pos.y = posY;
        this.inits.mapData[this.config.mapNumber][posY][posX].id = idPj;

        // Kick off preload but don't await it so we don't block player input
        try { this.inits.preloadMapGraphics(numMap); } catch (e) { /* ignore */ }
        // Restore previous offsets so the in-progress step animation continues
        // seamlessly into the new map, preventing a backwards/forwards twitch.
        this.offsetCounterX = prevOffset.x;
        this.offsetCounterY = prevOffset.y;
        this.user.addtoUserPos.x = prevAddto.x;
        this.user.addtoUserPos.y = prevAddto.y;
        this.user.moving = prevMoving;
        // Allow immediate walking by resetting the walk throttle timestamp
        this.timeWalk = Date.now() - this.config.timeWalkMS;
        this.renderBackground(this.offsetCounterX, this.offsetCounterY);
        this.inits.loadAdjacentMaps(numMap);
        // fade back in
        try {
          const canvases = this.refCanvas;
          Object.values(canvases).forEach((c: any) => {
            try { c.style.opacity = '1'; } catch (e) {}
          });
          // remove transition after a short delay
          setTimeout(() => Object.values(canvases).forEach((c: any) => { try { c.style.transition = ''; } catch (e) {} }), 200);
        } catch (e) { /* ignore */ }
      } else {
        this.inits.mapData[this.config.mapNumber][personaje.pos.y][personaje.pos.x].id = 0;
        this.user.pos.x = posX;
        this.user.pos.y = posY;
        personaje.pos.x = posX;
        personaje.pos.y = posY;
        this.inits.mapData[this.config.mapNumber][posY][posX].id = idPj;
        // Restore offsets for same-map teleports as well
        this.offsetCounterX = prevOffset.x;
        this.offsetCounterY = prevOffset.y;
        this.user.addtoUserPos.x = prevAddto.x;
        this.user.addtoUserPos.y = prevAddto.y;
        this.user.moving = prevMoving;
        // Allow immediate walking by resetting the walk throttle timestamp
        this.timeWalk = Date.now() - this.config.timeWalkMS;
        this.renderBackground(this.offsetCounterX, this.offsetCounterY);
      }
    } catch (err) {
      dumpError(err);
    } finally {
      this.respawning = false;
    }
  };

  sign = (x: number): 1 | -1 | 0 => {
    return x > 0 ? 1 : x < 0 ? -1 : 0;
  };
}

export default Engine;
