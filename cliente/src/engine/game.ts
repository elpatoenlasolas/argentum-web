import React from 'react';
import { useGameStore } from '../store/gameStore';
import type { Inits } from './inits';
import type { User } from './user';
import type { Package } from './connection/package';
import type { EngineConfig } from './config';

export class Game {
  private inits: Inits;
  private user: User;
  private pkg: Package;
  private config: EngineConfig;

  constructor(inits: Inits, user: User, pkg: Package, config: EngineConfig) {
    this.inits = inits;
    this.user = user;
    this.pkg = pkg;
    this.config = config;
  }

  useItem = (idPos: number): void => {
    if (idPos) {
      const items = this.user.items;
      const objItem = this.inits.objs[items[idPos]?.idItem];

      if (objItem?.proyectil && items[idPos]?.equipped) {
        useGameStore.getState().setCrosshair(true);
        this.config.itemSelected = items[idPos].idItem;
        try { this.config.timeRangeStart = +Date.now() - this.config.rangeInterval - 1; } catch (e) {}
        // Notify server to register prepare timestamp (required before attackRange is accepted)
        this.pkg.setPackageID(this.pkg.serverPacketID.attackMele);
        this.config.ws!.send(this.pkg.dataSend());      } else {
        if (+Date.now() - this.config.timeItemStart > this.config.intervalItem) {
          this.config.timeItemStart = +Date.now();
          this.pkg.setPackageID(this.pkg.serverPacketID.useItem);
          this.pkg.writeInt(idPos);
          this.config.ws!.send(this.pkg.dataSend());
        }
      }
    }
  };

  equiparItem = (idPos: number, _id?: number): void => {
    this.pkg.setPackageID(this.pkg.serverPacketID.equiparItem);
    this.pkg.writeInt(idPos);
    this.config.ws!.send(this.pkg.dataSend());
  };

  connectCharacter = (): void => {
    this.pkg.setPackageID(this.pkg.serverPacketID.connectCharacter);
    this.pkg.writeString(localStorage.getItem('idAccount') ?? '');
    this.pkg.writeString(localStorage.getItem('idCharacter') ?? '');
    this.pkg.writeString(localStorage.getItem('email') ?? '');
    this.pkg.writeByte(1);
    this.pkg.writeByte(0);
    this.config.ws!.send(this.pkg.dataSend());
  };

  writeConsole = (msg: string, color?: string, bold?: number, italic?: number, isPrivate?: boolean): void => {
    const store = useGameStore.getState();
    const { messagesConsole } = store;

    const resolvedColor = color || 'white';
    const boldStyle = bold ? 'bold' : 'normal';
    const italicStyle = italic ? 'italic' : 'normal';
    const fontSize = italicStyle === 'italic' ? '10px' : undefined;

    const element = React.createElement(
      'span',
      {
        style: { display: 'block', color: resolvedColor, fontWeight: boldStyle, fontStyle: italicStyle, fontSize },
        key: +new Date(),
        dangerouslySetInnerHTML: { __html: msg },
      }
    );

    // Determine if message is private: prefer explicit flag, fallback to legacy heuristics
    const legacyPrivate = (msg || '').startsWith('[W]') || (msg || '').startsWith('[PRIVADO]') || (resolvedColor && resolvedColor.includes('75dfa'));
    const privateFlag = !!isPrivate || legacyPrivate;

    if (privateFlag) {
      try {
        // Add to privados list
        store.addPrivateConsoleMessage(element as unknown as string);
        const from = ((msg || '').replace(/^\[(PRIVADO|W)\]\s*/i, '').split(':') || [])[0] || '';
        const myName = store.user?.name || '';
        if (from && from !== myName) {
          // remember last private sender as last recipient for quick reply
          try { useGameStore.setState({ lastPrivateRecipient: from }); } catch (e) {}
          if (store.activeChatTab !== 'PRIVADOS') {
            const prev = store.unreadPrivados || 0;
            useGameStore.setState({ unreadPrivados: prev + 1 });
          } else {
            store.clearUnread('PRIVADOS');
          }
        } else {
          store.clearUnread('PRIVADOS');
        }
      } catch (e) {
        // swallow errors to avoid breaking game loop
      }
      return;
    }

    const updated = [...messagesConsole, element as unknown as string].slice(-50);
    store.setMessagesConsole(updated);
  };
}

export default Game;
