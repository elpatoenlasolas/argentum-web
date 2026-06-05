import { useGameStore } from '../../store/gameStore';
import { htmlEntities } from '../utils';
import type { User } from '../user';
import type { Engine } from '../engine';
import type { Inits } from '../inits';
import type { Package } from './package';
import type { EngineConfig } from '../config';
import type { Game } from '../game';
import type { EngineItemSlot, EngineSpellSlot, Personaje } from '../types';

export class Messages {
  private user: User;
  private engine: Engine;
  private inits: Inits;
  private pkg: Package;
  private config: EngineConfig;
  private game: Game;

  private dictionaryClient: Record<number, () => void>;

  constructor(user: User, engine: Engine, inits: Inits, pkg: Package, config: EngineConfig, game: Game) {
    this.user = user;
    this.engine = engine;
    this.inits = inits;
    this.pkg = pkg;
    this.config = config;
    this.game = game;

    this.dictionaryClient = {
      [this.pkg.clientPacketID.getMyCharacter]: this.getMyCharacter,
      [this.pkg.clientPacketID.getCharacter]: this.getCharacter,
      [this.pkg.clientPacketID.changeRopa]: this.changeRopa,
      [this.pkg.clientPacketID.changeHelmet]: this.changeHelmet,
      [this.pkg.clientPacketID.changeWeapon]: this.changeWeapon,
      [this.pkg.clientPacketID.changeArrow]: this.changeArrow,
      [this.pkg.clientPacketID.actPosition]: this.actPosition,
      [this.pkg.clientPacketID.changeHeading]: this.changeHeading,
      [this.pkg.clientPacketID.deleteCharacter]: this.deleteCharacter,
      [this.pkg.clientPacketID.dialog]: this.dialog,
      [this.pkg.clientPacketID.console]: this.dataConsole,
      [this.pkg.clientPacketID.pong]: this.pong,
      [this.pkg.clientPacketID.animFX]: this.animFX,
      [this.pkg.clientPacketID.inmo]: this.inmo,
      [this.pkg.clientPacketID.updateHP]: this.updateHP,
      [this.pkg.clientPacketID.updateMaxHP]: this.updateMaxHP,
      [this.pkg.clientPacketID.updateMana]: this.updateMana,
      [this.pkg.clientPacketID.telepMe]: this.telepMe,
      [this.pkg.clientPacketID.actOnline]: this.actOnline,
      [this.pkg.clientPacketID.consoleOnline]: this.consoleOnline,
      [this.pkg.clientPacketID.actPositionServer]: this.actPositionServer,
      [this.pkg.clientPacketID.actExp]: this.actExp,
      [this.pkg.clientPacketID.actMyLevel]: this.actMyLevel,
      [this.pkg.clientPacketID.actGold]: this.actGold,
      [this.pkg.clientPacketID.actColorName]: this.actColorName,
      [this.pkg.clientPacketID.error]: this.error,
      [this.pkg.clientPacketID.changeName]: this.changeName,
      [this.pkg.clientPacketID.changeShield]: this.changeShield,
      [this.pkg.clientPacketID.getNpc]: this.getNpc,
      [this.pkg.clientPacketID.putBodyAndHeadDead]: this.putBodyAndHeadDead,
      [this.pkg.clientPacketID.revivirUsuario]: this.revivirUsuario,
      [this.pkg.clientPacketID.quitarUserInvItem]: this.quitarUserInvItem,
      [this.pkg.clientPacketID.renderItem]: this.renderItem,
      [this.pkg.clientPacketID.deleteItem]: this.deleteItem,
      [this.pkg.clientPacketID.agregarUserInvItem]: this.agregarUserInvItem,
      [this.pkg.clientPacketID.blockMap]: this.blockMap,
      [this.pkg.clientPacketID.changeObjIndex]: this.changeObjIndex,
      [this.pkg.clientPacketID.openTrade]: this.openTrade,
      [this.pkg.clientPacketID.aprenderSpell]: this.aprenderSpell,
      [this.pkg.clientPacketID.closeForce]: this.closeForce,
      [this.pkg.clientPacketID.nameMap]: this.nameMap,
      [this.pkg.clientPacketID.changeBody]: this.changeBody,
      [this.pkg.clientPacketID.navegando]: this.navegando,
      [this.pkg.clientPacketID.updateAgilidad]: this.updateAgilidad,
      [this.pkg.clientPacketID.updateFuerza]: this.updateFuerza,
      [this.pkg.clientPacketID.playSound]: this.playSound,
      [this.pkg.clientPacketID.veneno]: this.veneno,
      [this.pkg.clientPacketID.aturdido]: this.aturdido,
      [this.pkg.clientPacketID.invisible]: this.invisible,
      [this.pkg.clientPacketID.ceguera]: this.ceguera,
      [this.pkg.clientPacketID.openBoveda]: this.openBoveda,
      [this.pkg.clientPacketID.dragItemInv]: this.dragItemInv,

    };
  }

  connectionMessages = (res: MessageEvent): void => {
    try {
      this.pkg.setData(res.data as ArrayBuffer);
      const packageID = this.pkg.getPackageID();
      const handler = this.dictionaryClient[packageID];
      if (handler) handler();
      else console.warn('[Messages] Unknown packet ID:', packageID);
    } catch (err) {
      console.error('[Messages] packet error:', err);
    }
  };

  private syncUserToStore = (): void => {
    const store = useGameStore.getState();
    // Sync relevant user fields to the React store
    const u = this.user;
    store.setUser({
      ...store.user,
      id: u.id,
      name: u.nameCharacter,
      level: u.level,
      exp: u.exp,
      expSig: u.expNextLevel,
      hp: u.hp,
      maxHp: u.maxHp,
      mana: u.mana,
      maxMana: u.maxMana,
      gold: u.gold,
      agilidad: u.attrAgilidad,
      fuerza: u.attrFuerza,
      colorName: 0,
      heading: u.heading,
      pos: { x: u.pos.x, y: u.pos.y, mapa: this.config.mapNumber },
      items: u.items as any,
      spells: u.spells as any,
      inmovilizado: !!u.inmovilizado,
      veneno: !!u.envenenado,
      aturdido: !!u.aturdido,
      invisible: !!u.invisible,
      ceguera: !!u.cegado,
    });
  };

  getMyCharacter = async (): Promise<void> => {
    console.log('[getMyCharacter] start');
    try {
    this.user.id = parseInt(String(this.pkg.getDouble()));
    this.user.nameCharacter = this.pkg.getString();
    this.user.idClase = this.pkg.getByte();
    this.config.mapNumber = this.pkg.getShort();
    this.user.pos.x = this.pkg.getByte();
    this.user.pos.y = this.pkg.getByte();
    this.user.idHead = this.pkg.getShort();
    this.user.idHelmet = this.pkg.getShort();
    this.user.idWeapon = this.pkg.getShort();
    this.user.idShield = this.pkg.getShort();
    this.user.idBody = this.pkg.getShort();
    this.user.hp = this.pkg.getShort();
    this.user.maxHp = this.pkg.getShort();
    this.user.mana = this.pkg.getShort();
    this.user.maxMana = this.pkg.getShort();
    this.user.privileges = this.pkg.getByte();
    this.user.exp = this.pkg.getDouble();
    this.user.expNextLevel = this.pkg.getDouble();
    this.user.level = this.pkg.getByte();
    this.user.gold = this.pkg.getInt();
    this.user.heading = this.pkg.getByte();
    this.user.inmovilizado = this.pkg.getByte();
    this.user.zonaSegura = this.pkg.getByte();
    this.user.color = this.pkg.getString();
    this.user.clan = this.pkg.getString();
    this.user.navegando = this.pkg.getByte();
    this.user.attrAgilidad = this.pkg.getByte();
    this.user.attrFuerza = this.pkg.getByte();

    const itemsLength = this.pkg.getByte();
    for (let i = 0; i < itemsLength; i++) {
      const idPos = this.pkg.getByte();
      this.user.items[idPos] = {
        idItem: this.pkg.getInt(),
        nameItem: this.pkg.getString(),
        equipped: this.pkg.getByte(),
        grhIndex: this.pkg.getShort(),
        cant: this.pkg.getShort(),
        gold: this.pkg.getInt(),
        objType: this.pkg.getByte(),
        validUser: this.pkg.getByte(),
        info: this.pkg.getString(),
      };
    }

    if (this.user.maxMana > 0) {
      const spellsLength = this.pkg.getByte();
      for (let i = 0; i < spellsLength; i++) {
        const idPos = this.pkg.getByte();
        this.user.spells[idPos] = {
          idSpell: this.pkg.getShort(),
          name: this.pkg.getString(),
          manaRequired: this.pkg.getShort(),
          minSkill: this.pkg.getShort(),
          desc: this.pkg.getString(),
        };
      }
    }

    this.syncUserToStore();

    const tmpPersonaje: Partial<Personaje> = {
      ...JSON.parse(JSON.stringify(this.user)),
      moveOffsetX: 0,
      moveOffsetY: 0,
      fxId: 0,
      frameFxCounter: 0,
      scrollDirectionX: 0,
      scrollDirectionY: 0,
      moving: 0,
      frameCounter: 0,
      frameCounterWeapon: 0,
      color: this.user.color,
      clan: this.user.clan,
    };

    console.log('[getMyCharacter] map:', this.config.mapNumber, 'pos:', this.user.pos);

    // Load only the current map before entering — 1 fetch, instant entry.
    // The remaining 289 maps are loaded individually in the background.
    if (!this.inits.mapa[this.config.mapNumber]) {
      await this.inits.loadMap(this.config.mapNumber);
    }

    // Preload graphics for the current map — blocking so the background is fully
    // rendered on the very first frame (no flickering tiles).
    await this.inits.preloadMapGraphics(this.config.mapNumber);

    console.log('[getMyCharacter] maps loaded, starting engine');

    this.engine.setPersonaje(tmpPersonaje as Personaje);
    this.engine.setMapData(this.config.mapNumber, this.user.pos, this.user.id);

    // Reset camera/movement animation state on spawn so the viewport
    // is centered correctly on the spawn tile regardless of any previous
    // partial movement state (mirrors what respawnMe does on teleport).
    this.engine.resetCameraState();

    if (!this.config.engineStart) {
      this.engine.loop();
      this.config.engineStart = true;
    }

    this.engine.renderBackground(0, 0);

    // Preload adjacent maps graphics + background-load all remaining maps individually
    this.inits.loadAdjacentMaps(this.config.mapNumber);
    if (Object.keys(this.inits.mapa).length < 290) {
      // Defer massive background map loading so first movement frames stay smooth.
      setTimeout(() => {
        this.inits.loadMaps(); // non-blocking — populates mapa[] in background
      }, 1200);
    }

    console.log('[getMyCharacter] done');
    } catch (err) {
      console.error('[getMyCharacter] ERROR:', err);
    } finally {
      useGameStore.getState().setLoading(false);
    }
  };

  getCharacter = (): void => {
    const id = this.pkg.getDouble();

    const tmpPersonaje: Partial<Personaje> = {
      id: id,
      nameCharacter: this.pkg.getString(),
      idClase: this.pkg.getByte(),
      pos: { x: 0, y: 0 },
      map: this.pkg.getShort(),
    };
    tmpPersonaje.pos!.x = this.pkg.getByte();
    tmpPersonaje.pos!.y = this.pkg.getByte();
    tmpPersonaje.idHead = this.pkg.getShort();
    tmpPersonaje.idHelmet = this.pkg.getShort();
    tmpPersonaje.idWeapon = this.pkg.getShort();
    tmpPersonaje.idShield = this.pkg.getShort();
    tmpPersonaje.idBody = this.pkg.getShort();
    tmpPersonaje.isNpc = false;
    tmpPersonaje.privileges = this.pkg.getByte();
    tmpPersonaje.heading = this.pkg.getByte();
    tmpPersonaje.color = this.pkg.getString();
    tmpPersonaje.clan = this.pkg.getString();
    // ghost flag (server-side brief low-opacity flashes)
    const ghostFlag = this.pkg.getByte();
    tmpPersonaje.ghost = !!ghostFlag;
    if (ghostFlag) {
      // Start a client-side fade animation. Keep duration in sync with server flash (~600ms).
      tmpPersonaje.ghostStart = Date.now();
      tmpPersonaje.ghostDuration = 600;
    }
    tmpPersonaje.moveOffsetX = 0;
    tmpPersonaje.moveOffsetY = 0;
    tmpPersonaje.fxId = 0;
    tmpPersonaje.frameFxCounter = 0;
    tmpPersonaje.scrollDirectionX = 0;
    tmpPersonaje.scrollDirectionY = 0;
    tmpPersonaje.moving = 0;
    tmpPersonaje.frameCounter = 0;

    this.engine.setPersonaje(tmpPersonaje as Personaje);
    this.inits.preloadCharGraphics(tmpPersonaje);
    this.engine.setMapData(this.config.mapNumber, tmpPersonaje.pos!, tmpPersonaje.id!);
  };

  getNpc = (): void => {
    const id = this.pkg.getDouble();

    const tmpPersonaje: Partial<Personaje> = {
      id: id,
      nameCharacter: this.pkg.getString(),
      idClase: this.pkg.getByte(),
      pos: { x: 0, y: 0 },
      map: this.pkg.getShort(),
    };
    tmpPersonaje.pos!.x = this.pkg.getByte();
    tmpPersonaje.pos!.y = this.pkg.getByte();
    tmpPersonaje.idHead = this.pkg.getShort();
    tmpPersonaje.idHelmet = this.pkg.getShort();
    tmpPersonaje.idWeapon = this.pkg.getShort();
    tmpPersonaje.idShield = this.pkg.getShort();
    tmpPersonaje.idBody = this.pkg.getShort();
    tmpPersonaje.isNpc = true;
    tmpPersonaje.heading = this.pkg.getByte();
    tmpPersonaje.color = this.pkg.getString();
    tmpPersonaje.clan = this.pkg.getString();
    tmpPersonaje.moveOffsetX = 0;
    tmpPersonaje.moveOffsetY = 0;
    tmpPersonaje.fxId = 0;
    tmpPersonaje.frameFxCounter = 0;
    tmpPersonaje.scrollDirectionX = 0;
    tmpPersonaje.scrollDirectionY = 0;
    tmpPersonaje.moving = 0;
    tmpPersonaje.frameCounter = 0;

    this.engine.setPersonaje(tmpPersonaje as Personaje);
    this.inits.preloadCharGraphics(tmpPersonaje);
    this.engine.setMapData(this.config.mapNumber, tmpPersonaje.pos!, tmpPersonaje.id!);
  };

  changeName = (): void => {
    const id = this.pkg.getDouble();
    this.engine.setAttrPersonaje(id, 'nameCharacter', this.pkg.getString());
  };

  changeRopa = (): void => {
    const id = this.pkg.getDouble();
    const grhRopa = this.pkg.getShort();
    const idPos = this.pkg.getByte();

    if (id === this.user.id) {
      for (const idIndexPos in this.user.items) {
        const item = this.user.items[idIndexPos as unknown as number];
        if (item.objType === this.config.objType.armaduras) {
          if (Number(idIndexPos) !== idPos) {
            this.user.items[idIndexPos as unknown as number].equipped = false;
          }
        }
      }
      const item = this.user.items[idPos];
      if (item) this.user.items[idPos].equipped = !item.equipped;
      this.syncUserToStore();
    }

    this.engine.setAttrPersonaje(id, 'idBody', grhRopa);
  };

  changeHelmet = (): void => {
    const id = this.pkg.getDouble();
    const grhHelmet = this.pkg.getShort();
    const idPos = this.pkg.getByte();

    if (id === this.user.id) {
      for (const idIndexPos in this.user.items) {
        const item = this.user.items[idIndexPos as unknown as number];
        if (item.objType === this.config.objType.cascos) {
          if (Number(idIndexPos) !== idPos) {
            this.user.items[idIndexPos as unknown as number].equipped = false;
          }
        }
      }
      const item = this.user.items[idPos];
      if (item) this.user.items[idPos].equipped = !item.equipped;
      this.syncUserToStore();
    }

    this.engine.setAttrPersonaje(id, 'idHelmet', grhHelmet);
  };

  changeWeapon = (): void => {
    const id = this.pkg.getDouble();
    const grhWeapon = this.pkg.getShort();
    const idPos = this.pkg.getByte();

    if (id === this.user.id) {
      for (const idIndexPos in this.user.items) {
        const item = this.user.items[idIndexPos as unknown as number];
        if (item.objType === this.config.objType.armas) {
          if (Number(idIndexPos) !== idPos) {
            this.user.items[idIndexPos as unknown as number].equipped = false;
          }
        }
      }
      const item = this.user.items[idPos];
      if (item) this.user.items[idPos].equipped = !item.equipped;
      this.syncUserToStore();
    }

    this.engine.setAttrPersonaje(id, 'idWeapon', grhWeapon);
  };

  changeArrow = (): void => {
    const id = this.pkg.getDouble();
    const idPos = this.pkg.getByte();

    if (id === this.user.id) {
      for (const idIndexPos in this.user.items) {
        const item = this.user.items[idIndexPos as unknown as number];
        if (item.objType === this.config.objType.flechas) {
          if (Number(idIndexPos) !== idPos) {
            this.user.items[idIndexPos as unknown as number].equipped = false;
          }
        }
      }
      const item = this.user.items[idPos];
      if (item) this.user.items[idPos].equipped = !item.equipped;
      this.syncUserToStore();
    }
  };

  changeShield = (): void => {
    const id = this.pkg.getDouble();
    const grhShield = this.pkg.getShort();
    const idPos = this.pkg.getByte();

    if (id === this.user.id) {
      for (const idIndexPos in this.user.items) {
        const item = this.user.items[idIndexPos as unknown as number];
        if (item.objType === this.config.objType.escudos) {
          if (Number(idIndexPos) !== idPos) {
            this.user.items[idIndexPos as unknown as number].equipped = false;
          }
        }
      }
      const item = this.user.items[idPos];
      if (item) this.user.items[idPos].equipped = !item.equipped;
      this.syncUserToStore();
    }

    this.engine.setAttrPersonaje(id, 'idShield', grhShield);
  };

  actPosition = (): void => {
    const id = this.pkg.getDouble();
    const x = this.pkg.getByte();
    const y = this.pkg.getByte();
    this.engine.moveCharByPos(id, x, y);
  };

  changeHeading = (): void => {
    const id = this.pkg.getDouble();
    const heading = this.pkg.getByte();
    this.engine.setAttrPersonaje(id, 'heading', heading);
  };

  dialog = (): void => {
    const id = this.pkg.getDouble();
    const msg = this.pkg.getString();
    const haveName = this.pkg.getByte();
    let name = '';

    if (haveName) {
      name = this.pkg.getString();
    }

    const color = this.pkg.getString();
    const consoleFlag = this.pkg.getByte();
    const noBackground = this.pkg.getByte();

    this.config.dialogs[id] = {
      msg,
      color,
      life: 0,
      y: 20,
      noBackground: !!noBackground,
    };

    if (consoleFlag) {
      this.game.writeConsole('[' + name + ']  ' + htmlEntities(msg), color, 0, 0);
    }
  };

  dataConsole = (): void => {
    const msg = this.pkg.getString();
    const haveColor = this.pkg.getByte();
    let color = '';
    if (haveColor) {
      color = this.pkg.getString();
    }
    const bold = this.pkg.getByte();
    const italic = this.pkg.getByte();
    // New protocol: read isPrivate flag (written as a byte by server)
    let isPrivate = false;
    try {
      const privByte = this.pkg.getByte();
      isPrivate = !!privByte;
    } catch (e) {
      // If server didn't send flag, fallback to false
      isPrivate = false;
    }
    this.game.writeConsole(msg, color, bold, italic, isPrivate);
  };

  pong = (): void => {
    this.engine.ping = +Date.now() - this.config.pingStart;
  };

  animFX = (): void => {
    const id = this.pkg.getDouble();
    const fxID = this.pkg.getShort();
    this.engine.setAttrPersonaje(id, 'fxId', fxID);
  };

  playSound = (): void => {
    const idSound = this.pkg.getByte();
    if (idSound !== 0) {
      const src = `/static/audio/WAV/${idSound}.wav`;
      try {
        const audio = new Audio(src);
        audio.volume = typeof this.config.volume === 'number' ? this.config.volume : 0.5;
        audio.play().catch(() => {});
      } catch (e) {
        // ignore play errors
      }
    }
  };

  inmo = (): void => {
    const inmovilizado = this.pkg.getByte();
    const pos = { x: this.pkg.getByte(), y: this.pkg.getByte() };
    this.user.inmovilizado = inmovilizado;
    this.engine.inmovilizado(pos);
  };

  updateHP = (): void => {
    this.user.hp = this.pkg.getShort();
    useGameStore.getState().setUserHp(this.user.hp);
  };

  updateMaxHP = (): void => {
    this.user.hp = this.pkg.getShort();
    this.user.maxHp = this.pkg.getShort();
    useGameStore.getState().setUser({ ...useGameStore.getState().user, hp: this.user.hp, maxHp: this.user.maxHp });
  };

  updateMana = (): void => {
    this.user.mana = this.pkg.getShort();
    useGameStore.getState().setUserMana(this.user.mana);
  };

  updateAgilidad = (): void => {
    const agilidad = this.pkg.getByte();
    const remainingMs = this.pkg.getInt();
    this.user.attrAgilidad = agilidad;
    const buffAgilidadExpiry = remainingMs > 0 ? Date.now() + remainingMs : 0;
    this.user.buffAgilidadExpiry = buffAgilidadExpiry;
    useGameStore.getState().setUser({ ...useGameStore.getState().user, agilidad, buffAgilidadExpiry } as any);
  };

  updateFuerza = (): void => {
    const fuerza = this.pkg.getByte();
    const remainingMs = this.pkg.getInt();
    this.user.attrFuerza = fuerza;
    const buffFuerzaExpiry = remainingMs > 0 ? Date.now() + remainingMs : 0;
    this.user.buffFuerzaExpiry = buffFuerzaExpiry;
    useGameStore.getState().setUser({ ...useGameStore.getState().user, fuerza, buffFuerzaExpiry } as any);
  };

  deleteCharacter = (): void => {
    const id = this.pkg.getDouble();
    this.engine.deletePersonaje(id);
  };

  telepMe = async (): Promise<void> => {
    const id = this.pkg.getDouble();
    const numMap = this.pkg.getShort();
    const pos = { x: this.pkg.getByte(), y: this.pkg.getByte() };
    await this.engine.respawnMe(id, numMap, pos.x, pos.y);
  };

  actOnline = (): void => {
    this.config.usersOnline = this.pkg.getShort();
  };

  consoleOnline = (): void => {};

  actPositionServer = (): void => {
    const pos = { x: this.pkg.getByte(), y: this.pkg.getByte() };
    const heading = this.pkg.getByte();
    this.engine.actPositionServer(pos, heading);
  };

  actExp = (): void => {
    this.user.exp = this.pkg.getDouble();
    useGameStore.getState().setUser({ ...useGameStore.getState().user, exp: this.user.exp });
  };

  actMyLevel = (): void => {
    this.user.exp = this.pkg.getDouble();
    this.user.expNextLevel = this.pkg.getDouble();
    this.user.level = this.pkg.getByte();
    // Server now sends hp, maxHp, mana, maxMana (same order as getMyCharacter)
    this.user.hp = this.pkg.getShort();
    this.user.maxHp = this.pkg.getShort();
    this.user.mana = this.pkg.getShort();
    this.user.maxMana = this.pkg.getShort();
    const store = useGameStore.getState();
    store.setUser({ ...store.user, exp: this.user.exp, expSig: this.user.expNextLevel, level: this.user.level, hp: this.user.hp, maxHp: this.user.maxHp, mana: this.user.mana, maxMana: this.user.maxMana });
  };

  actGold = (): void => {
    this.user.gold = this.pkg.getInt();
    useGameStore.getState().setUserGold(this.user.gold);
  };

  actColorName = (): void => {
    const id = this.pkg.getDouble();
    const color = this.pkg.getString();
    this.engine.setAttrPersonaje(id, 'color', color);
  };

  error = (): void => {
    alert(this.pkg.getString());
  };

  putBodyAndHeadDead = (): void => {
    const id = this.pkg.getDouble();
    const idHead = this.pkg.getShort();
    const idHelmet = this.pkg.getShort();
    const idWeapon = this.pkg.getShort();
    const idShield = this.pkg.getShort();
    const idBody = this.pkg.getShort();

    if (this.user.id === id) {
      this.user.dead = 1;
      for (const idIndexPos in this.user.items) {
        this.user.items[idIndexPos as unknown as number].equipped = 0;
      }
      this.syncUserToStore();
    }

    this.engine.setAttrPersonaje(id, 'idHead', idHead);
    this.engine.setAttrPersonaje(id, 'idHelmet', idHelmet);
    this.engine.setAttrPersonaje(id, 'idWeapon', idWeapon);
    this.engine.setAttrPersonaje(id, 'idShield', idShield);
    this.engine.setAttrPersonaje(id, 'idBody', idBody);
    this.engine.setAttrPersonaje(id, 'muerto', true);
  };

  revivirUsuario = (): void => {
    const id = this.pkg.getDouble();
    const idHead = this.pkg.getShort();
    const idBody = this.pkg.getShort();

    this.engine.setAttrPersonaje(id, 'idHead', idHead);
    this.engine.setAttrPersonaje(id, 'idBody', idBody);
    this.engine.setAttrPersonaje(id, 'muerto', false);

    this.user.dead = 0;
    this.syncUserToStore();
  };

  quitarUserInvItem = (): void => {
    const store = useGameStore.getState();
    const { showModalTrade } = store;
    const trade = { ...store.trade };

    this.pkg.getDouble(); // idUser — unused
    const idPos = this.pkg.getByte();
    const cant = this.pkg.getShort();

    if (!this.user.items[idPos]) return;

    const cantOld = this.user.items[idPos].cant;
    const newCant = cantOld - cant;

    if (newCant <= 0) {
      delete this.user.items[idPos];
      if (showModalTrade && trade.itemsUser) {
        delete (trade.itemsUser as any)[idPos];
      }
    } else {
      this.user.items[idPos].cant = newCant;
      if (showModalTrade && (trade.itemsUser as any)[idPos]) {
        (trade.itemsUser as any)[idPos].cant = newCant;
      }
    }

    store.setTrade(trade);
    this.syncUserToStore();
  };

  renderItem = (): void => {
    const idItem = this.pkg.getInt();
    const idMap = this.pkg.getShort();
    const posX = this.pkg.getByte();
    const posY = this.pkg.getByte();

    if (this.inits.mapa[idMap]?.[posY]?.[posX]) {
      this.inits.mapa[idMap][posY][posX].o = { oi: idItem };
    }

    this.engine.updateItems(0, 0);
  };

  deleteItem = (): void => {
    const idMap = this.pkg.getShort();
    const posX = this.pkg.getByte();
    const posY = this.pkg.getByte();

    if (this.inits.mapa[idMap]?.[posY]?.[posX]) {
      delete this.inits.mapa[idMap][posY][posX].o;
    }

    this.engine.updateItems(0, 0);
  };

  agregarUserInvItem = (): void => {
    const store = useGameStore.getState();
    const { showModalTrade } = store;
    const trade = { ...store.trade };

    const idPos = this.pkg.getByte();

    const newItem: EngineItemSlot = {
      idItem: this.pkg.getInt(),
      nameItem: this.pkg.getString(),
      equipped: this.pkg.getByte(),
      grhIndex: this.pkg.getShort(),
      cant: this.pkg.getShort(),
      gold: this.pkg.getInt(),
      objType: this.pkg.getByte(),
      validUser: this.pkg.getByte(),
      info: this.pkg.getString(),
    };

    this.user.items[idPos] = newItem;

    if (showModalTrade && trade.itemsUser) {
      (trade.itemsUser as any)[idPos] = {
        idPos,
        name: newItem.nameItem,
        cant: newItem.cant,
        info: newItem.info,
        gold: newItem.gold,
        imgItem: `/static/graficos/${this.inits.graphics[newItem.grhIndex]?.numFile}.png`,
        validUser: newItem.validUser,
        equipped: newItem.equipped,
      };
      store.setTrade(trade);
    }

    this.syncUserToStore();
  };

  dragItemInv = (): void => {
    const fromPos = this.pkg.getByte();
    const toPos = this.pkg.getByte();

    const fromItem = this.user.items[fromPos];
    const toItem = this.user.items[toPos];

    // Swap items
    if (fromItem) {
      this.user.items[toPos] = fromItem;
    } else {
      delete this.user.items[toPos];
    }

    if (toItem) {
      this.user.items[fromPos] = toItem;
    } else {
      delete this.user.items[fromPos];
    }

    this.syncUserToStore();
  };

  blockMap = (): void => {
    const idMap = this.pkg.getShort();
    const posX = this.pkg.getByte();
    const posY = this.pkg.getByte();
    const blocked = this.pkg.getByte();

    if (this.inits.mapa[idMap]?.[posY]?.[posX]) {
      this.inits.mapa[idMap][posY][posX].b = blocked;
    }
  };

  changeObjIndex = (): void => {
    const idMap = this.pkg.getShort();
    const posX = this.pkg.getByte();
    const posY = this.pkg.getByte();
    const objIndex = this.pkg.getShort();

    const tile = this.inits.mapa[idMap]?.[posY]?.[posX];
    if (tile && tile.o) {
      tile.o.oi = objIndex;
    }
  };

  openTrade = (): void => {
    const store = useGameStore.getState();
    let itemsLength = this.pkg.getByte();

    this.user.npcTrade = true;

    const trade: any = {
      itemsTrade: {},
      idPosTrade: null,
      idPosInv: 0,
      titleItem: '',
      infoItem: '',
      imgItem: '',
      goldItem: '',
    };

    for (let i = 0; i < itemsLength; i++) {
      const idPosServer = this.pkg.getByte();
      const objIndex = this.pkg.getShort();
      const name = this.pkg.getString();
      const cant = this.pkg.getShort();
      const gold = this.pkg.getInt();
      const itemValidUser = this.pkg.getByte();
      const info = this.pkg.getString();

      trade.itemsTrade[i] = {
        idPos: idPosServer,
        name,
        info,
        cant,
        gold: parseInt(String(gold)),
        imgItem: `/static/graficos/${this.inits.graphics[objIndex]?.numFile}.png`,
        validUser: itemValidUser,
      };
    }

    trade.itemsUser = {};
    itemsLength = this.pkg.getByte();

    for (let i = 0; i < itemsLength; i++) {
      const objIndexItemInv = this.pkg.getShort();
      const nameItemInv = this.pkg.getString();
      const cantItemInv = this.pkg.getShort();
      const goldItemInv = this.pkg.getInt();
      const equippedItemInv = this.pkg.getByte();
      const idPos = this.pkg.getByte();
      const itemValidUserItemInv = this.pkg.getByte();
      const infoItemInv = this.pkg.getString();

      trade.itemsUser[idPos] = {
        idPos,
        name: nameItemInv,
        cant: cantItemInv,
        info: infoItemInv,
        gold: goldItemInv,
        imgItem: `/static/graficos/${this.inits.graphics[objIndexItemInv]?.numFile}.png`,
        validUser: itemValidUserItemInv,
        equipped: equippedItemInv,
      };
    }

    store.setTrade(trade);
    store.setShowModalTrade(true);
  };

  openBoveda = (): void => {
    const store = useGameStore.getState();
    const boveda: any = {
      itemsBoveda: {}, itemsUser: {}, idPosBoveda: 0, idPosInv: 0,
      titleItem: '', infoItem: '', imgItem: '',
    };

    let cnt = this.pkg.getByte();
    for (let i = 0; i < cnt; i++) {
      const idPos = this.pkg.getByte();
      const objIndex = this.pkg.getShort();
      const name = this.pkg.getString();
      const cant = this.pkg.getShort();
      const info = this.pkg.getString();

      boveda.itemsBoveda[idPos] = {
        idPos, name, cant, info,
        imgItem: `/static/graficos/${this.inits.graphics[objIndex]?.numFile}.png`,
      };
    }

    cnt = this.pkg.getByte();
    for (let i = 0; i < cnt; i++) {
      const idPos = this.pkg.getByte();
      const objIndex = this.pkg.getShort();
      const name = this.pkg.getString();
      const cant = this.pkg.getShort();
      const equipped = this.pkg.getByte();
      const info = this.pkg.getString();

      boveda.itemsUser[idPos] = {
        idPos, name, cant, info, equipped,
        imgItem: `/static/graficos/${this.inits.graphics[objIndex]?.numFile}.png`,
      };
    }

    boveda.oroUser = this.pkg.getInt();
    boveda.oroBoveda = this.pkg.getInt();

    store.setBoveda(boveda);
    store.setShowModalBoveda(true);
  };

  aprenderSpell = (): void => {
    const idPos = this.pkg.getByte();
    const newSpell: EngineSpellSlot = {
      idSpell: this.pkg.getShort(),
      name: this.pkg.getString(),
      manaRequired: this.pkg.getShort(),
      minSkill: this.pkg.getShort(),
      desc: this.pkg.getString(),
    };
    this.user.spells = { ...this.user.spells, [idPos]: newSpell };
    this.syncUserToStore();
  };

  closeForce = (): void => {
    this.config.varCloseForce = true;
    window.location.href = '/home';
  };

  nameMap = (): void => {
    const name = this.pkg.getString();
    useGameStore.getState().setNameMap(name);
  };

  changeBody = (): void => {
    const id = this.pkg.getDouble();
    this.engine.setAttrPersonaje(id, 'idHead', this.pkg.getShort());
    this.engine.setAttrPersonaje(id, 'idBody', this.pkg.getShort());
    this.engine.setAttrPersonaje(id, 'idHelmet', this.pkg.getShort());
    this.engine.setAttrPersonaje(id, 'idWeapon', this.pkg.getShort());
    this.engine.setAttrPersonaje(id, 'idShield', this.pkg.getShort());
  };

  navegando = (): void => {
    this.user.navegando = this.pkg.getByte();
    this.syncUserToStore();
  };

  veneno = (): void => {
    this.user.envenenado = this.pkg.getByte();
    useGameStore.getState().setUser({ ...useGameStore.getState().user, veneno: !!this.user.envenenado });
  };

  aturdido = (): void => {
    this.user.aturdido = this.pkg.getByte();
    useGameStore.getState().setUser({ ...useGameStore.getState().user, aturdido: !!this.user.aturdido });
  };

  invisible = (): void => {
    const state = this.pkg.getByte();
    this.user.invisible = state;

    if (this.engine.personajes?.[this.user.id]) {
      this.engine.personajes[this.user.id].invisible = state;
    }

    useGameStore.getState().setUser({ ...useGameStore.getState().user, invisible: !!state });
  };

  ceguera = (): void => {
    this.user.cegado = this.pkg.getByte();
    useGameStore.getState().setUser({ ...useGameStore.getState().user, ceguera: !!this.user.cegado });
  };


}

export default Messages;
