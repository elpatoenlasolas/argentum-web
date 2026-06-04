/**
 * server.ts — Entry point
 * Migrado desde server.js → ws (WebSocket nativo) + Express (HTTP)
 */
import 'dotenv/config';
import http from 'http';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';
import express from 'express';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import cors from 'cors';
import { vars } from './vars';
import { dumpError, sendTelegramMessage } from './functions';
import { LoadMaps } from './loadMaps';
import { LoadObjs } from './loadObjs';
import { LoadSpells } from './loadSpells';
import { closePj } from './socket';
import { dbConnect, clientPromise } from './db/mongodb';
import passportInstance from './passport';
import apiRouter from './routes';
import { checkPacketRateLimit, banClient, isClientBanned } from './middleware/wsRateLimiter';

process.on('uncaughtException',   (err)    => console.error('[Servidor] uncaughtException:', err));
process.on('unhandledRejection',  (reason) => console.error('[Servidor] unhandledRejection:', reason));

// Módulos que todavía son CommonJS (se migran en siguientes fases)
// eslint-disable-next-line @typescript-eslint/no-require-imports
const protocol     = require('./protocol')     as { handleData: (ws: WebSocket, id: number) => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const npcsModule   = require('./npcs')         as { npcAttackUser: (id: string) => void; moveNpc: (id: string, heading: number) => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const packageBuffer = require('./packageBuffer') as {
  setData: (data: Buffer) => void;
  getPackageID: () => number;
  dataSend: () => Buffer;
};

const app = express();

const isProd = process.env.NODE_ENV === 'production';

// Require SESSION_SECRET to prevent session hijacking
if (!process.env.SESSION_SECRET) {
  console.error('[Servidor] ERROR: SESSION_SECRET environment variable is required');
  process.exit(1);
}

app.set('trust proxy', 1);
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    clientPromise,
    ttl: 7 * 24 * 60 * 60, // 7 days
  }),
  cookie: {
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  },
}));
app.use(passportInstance.initialize());
app.use(passportInstance.session());

// Note: CSRF protection is applied at route level in routes.ts
// to allow WebSocket connections without CSRF tokens
app.use('/api', apiRouter);
app.get('/', (_req, res) => res.send('Argentum Online Server'));

const server = http.createServer(app);

const wss = new WebSocketServer({ server });

const PORT = Number(process.env.PORT ?? 8080);
server.listen(PORT, () => console.log(`[Servidor] Puerto: ${PORT}`));

(async () => {
  const start = Date.now();

  try {
    await dbConnect();
    console.log('[Servidor] MongoDB conectado.');
  } catch (err) {
    console.error('[Servidor] ERROR MongoDB — las rutas /api requieren DB:', err);
  }

  // LoadMaps already calls LoadNpcs internally after all maps are ready.
  // Running LoadNpcs here in parallel would fire before maps exist,
  // causing most NPCs to be silently skipped then loaded a second time
  // with duplicate/corrupted map positions.
  await Promise.all([
    new LoadMaps().initialize(),   // → awaits maps → then loads NPCs
    new LoadObjs().initialize(),
    new LoadSpells().initialize(),
  ]);

  vars.serverReady = true;

  // NPC tick: movement==3 — AI attacks nearest player
  setInterval(() => {
    for (const idNpc in vars.npcs) {
      const npc = vars.npcs[idNpc] as any;
      if (npc.movement === 3 && (vars as any).areaNpc[idNpc]?.length > 0 && !npc.rute?.length) {
        npcsModule.npcAttackUser(idNpc);
      }
    }
  }, 600);

  // NPC tick: movement==2 — random walk (animals)
  setInterval(() => {
    const dirs = [vars.direcciones.up, vars.direcciones.down, vars.direcciones.left, vars.direcciones.right];
    for (const idNpc in vars.npcs) {
      const npc = vars.npcs[idNpc] as any;
      if (npc.movement === 2 && Math.random() < 0.4) {
        npcsModule.moveNpc(idNpc, dirs[Math.floor(Math.random() * dirs.length)]);
      }
    }
  }, 1200);

  // Meditar tick: recover mana for meditating players
  setInterval(() => {
    const game = require('./game');
    for (const idUser in vars.personajes) {
      const user = vars.personajes[idUser] as any;
      if (user.meditar) game.meditar(idUser);
    }
  }, 500);

  const msg = `[Servidor] Iniciado en ${Date.now() - start}ms.`;
  sendTelegramMessage(msg);
  console.log(msg);
})();

wss.on('connection', (ws: WebSocket & { id?: string }) => {
  ws.on('message', (data) => {
    try {
      if (ws.readyState !== ws.OPEN || !vars.serverReady) return;

      // Rate limiting for WebSocket packets
      const clientId = ws.id || (ws as any)._socket?.remoteAddress || 'unknown';

      // Check if client is banned
      if (isClientBanned(clientId)) {
        ws.close(1008, 'Rate limit exceeded - temporarily banned');
        return;
      }

      // Check packet rate limit
      const { allowed, shouldBan } = checkPacketRateLimit(clientId);

      if (shouldBan) {
        banClient(clientId);
        ws.close(1008, 'Packet flooding detected');
        return;
      }

      if (!allowed) {
        // Silently drop packet (already warned in rate limiter)
        return;
      }

      packageBuffer.setData(data as Buffer);
      protocol.handleData(ws, packageBuffer.getPackageID());
    } catch (err) { dumpError(err); }
  });

  ws.on('close', () => {
    try { closePj(ws); } catch (err) { dumpError(err); }
  });

  ws.on('error', (err) => { dumpError(err); });
});
