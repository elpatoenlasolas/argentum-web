import { Request, Response, NextFunction } from 'express';
import passport from './passport';
import bcrypt from 'bcryptjs';
import { AccountService } from './db/AccountService';
import { CharacterService } from './db/CharacterService';

const accountService   = new AccountService();
const characterService = new CharacterService();

// ── Account ───────────────────────────────────────────────────────────────────

export function login(req: Request, res: Response, next: NextFunction) {
  passport.authenticate('local', (err: unknown, user: any) => {
    if (err) return next(err);
    req.logIn(user, (e) => {
      if (e) return next(e);
      res.json(user);
    });
  })(req, res, next);
}

export function logout(req: Request, res: Response) {
  req.logout(() => res.json({ logout: true }));
}

export function checkLogin(req: Request, res: Response) {
  if ((req as any).user) return res.json((req as any).user);
  res.json({ err: true, logged: false });
}

export async function register(req: Request, res: Response, next: NextFunction) {
  const { name, email, password } = req.body as { name: string; email: string; password: string };

  if (await accountService.findByEmail(email)) {
    return res.json({ error: true, message: 'Ya existe una cuenta creada con ese email.' });
  }
  if (await accountService.findByName(name)) {
    return res.json({ error: true, message: 'Ya existe una cuenta creada con ese usuario.' });
  }

  await accountService.create({
    name,
    nameSanitized: name.toLowerCase(),
    email,
    password: bcrypt.hashSync(password, 10),
  });

  passport.authenticate('local', (err: unknown, user: any) => {
    if (err) return next(err);
    req.logIn(user, (e) => {
      if (e) return next(e);
      res.json(user);
    });
  })(req, res, next);
}

// ── Character ─────────────────────────────────────────────────────────────────

export async function getCharacters(req: Request, res: Response) {
  const user = (req as any).user;
  if (!user) return res.json([]);
  const chars = await characterService.getByAccount(user.accountId);
  res.json(chars);
}

export async function deleteCharacter(req: Request, res: Response) {
  const user = (req as any).user;
  if (!user) return res.json({ error: true, message: 'No autorizado.' });
  const deleted = await characterService.delete(String(req.params.id), user.accountId);
  if (!deleted) return res.json({ error: true, message: 'Personaje no encontrado.' });
  res.json({ ok: true });
}

export async function getRanking(req: Request, res: Response) {
  res.json(await characterService.getRanking());
}

export async function saveCharacter(req: Request, res: Response) {
  const char = await characterService.update(String(req.params.idCharacter), req.body);
  res.json(char);
}

export async function createCharacter(req: Request, res: Response) {
  const user = (req as any).user;
  if (!user) return res.json({ error: true, message: 'No autorizado.' });

  const { name, idClase, idRaza, idGenero, idHead, idBody, idWeapon, idShield, idHelmet } = req.body;

  if (!name?.trim()) return res.json({ error: true, message: 'Ingresá un nombre para el personaje.' });
  if (await characterService.findByName(name.trim())) return res.json({ error: true, message: 'Ese nombre ya está en uso.' });

  const razaStats: Record<number, Record<string, number>> = {
    1: { fuerza: 19, agilidad: 19, inteligencia: 19, constitucion: 20, carisma: 18 },
    2: { fuerza: 18, agilidad: 20, inteligencia: 20, constitucion: 19, carisma: 20 },
    3: { fuerza: 20, agilidad: 19, inteligencia: 19, constitucion: 19, carisma: 15 },
    4: { fuerza: 21, agilidad: 18, inteligencia: 15, constitucion: 21, carisma: 16 },
    5: { fuerza: 16, agilidad: 21, inteligencia: 22, constitucion: 18, carisma: 21 },
  };
  // HP base por raza (balance v1)
  const razaHPBase: Record<number, number> = { 1: 100, 2: 92, 3: 96, 4: 112, 5: 88 };
  const claseModifiers: Record<number, Record<string, number>> = {
    1:  { fuerza: -4, agilidad: -2, inteligencia: +5, constitucion: -3, carisma: -1 },
    2:  { fuerza: -2, agilidad: -2, inteligencia: +3, constitucion:  0, carisma: +3 },
    3:  { fuerza: +3, agilidad:  0, inteligencia: -5, constitucion: +3, carisma: -2 },
    4:  { fuerza: +1, agilidad: +3, inteligencia: -2, constitucion: -2, carisma: -2 },
    5:  { fuerza: -1, agilidad: +4, inteligencia: -1, constitucion: -2, carisma: -1 },
    6:  { fuerza: -2, agilidad: +1, inteligencia: +1, constitucion: -2, carisma: +4 },
    7:  { fuerza: -2, agilidad:  0, inteligencia: +2, constitucion: -1, carisma: +2 },
    8:  { fuerza: +2, agilidad: -1, inteligencia: -1, constitucion: +2, carisma: +2 },
    9:  { fuerza:  0, agilidad: +3, inteligencia: -1, constitucion: -1, carisma: -1 },
    10: { fuerza: +1, agilidad:  0, inteligencia: -1, constitucion: +1, carisma:  0 },
    11: { fuerza: +2, agilidad: +2, inteligencia: -2, constitucion: +1, carisma: -1 },
  };
  // HP bonus y mana base por clase (balance v1); HP = razaHPBase + classHPBonus, no escala con atributos
  const claseHpMana: Record<number, { minHit: number; maxHit: number; hpBonus: number; manaBase: number }> = {
    1:  { minHit: 1, maxHit: 2, hpBonus:  0, manaBase: 70 }, // Mago
    2:  { minHit: 1, maxHit: 2, hpBonus: 14, manaBase: 50 }, // Clerigo
    3:  { minHit: 2, maxHit: 5, hpBonus: 30, manaBase:  0 }, // Guerrero
    4:  { minHit: 2, maxHit: 4, hpBonus:  6, manaBase: 50 }, // Asesino
    5:  { minHit: 1, maxHit: 3, hpBonus:  8, manaBase: 20 }, // Ladron
    6:  { minHit: 1, maxHit: 3, hpBonus: 10, manaBase: 50 }, // Bardo
    7:  { minHit: 1, maxHit: 2, hpBonus: 12, manaBase: 50 }, // Druida
    8:  { minHit: 2, maxHit: 4, hpBonus: 22, manaBase:  0 }, // Paladin (mana from level-up)
    9:  { minHit: 2, maxHit: 4, hpBonus: 12, manaBase:  0 }, // Cazador
  };

  const claseNum  = Number(idClase);
  const razaNum   = Number(idRaza);
  const generoNum = Number(idGenero);
  const raza      = razaStats[razaNum]      ?? razaStats[1];
  const claseMod  = claseModifiers[claseNum] ?? claseModifiers[3];
  const hpMana    = claseHpMana[claseNum]    ?? claseHpMana[3];

  const finalAttrs = {
    attrFuerza:       Math.max(8, raza.fuerza       + claseMod.fuerza),
    attrAgilidad:     Math.max(8, raza.agilidad     + claseMod.agilidad),
    attrInteligencia: Math.max(8, raza.inteligencia + claseMod.inteligencia),
    attrConstitucion: Math.max(8, raza.constitucion + claseMod.constitucion),
    attrCarisma:      Math.max(5, raza.carisma      + claseMod.carisma),
  };
  // Balance v1: HP = raceHPBase + classHPBonus (sin escala de atributos)
  const maxHp   = (razaHPBase[razaNum] ?? 100) + hpMana.hpBonus;
  const maxMana = hpMana.manaBase;

  const BODY_MAP: Record<number, Record<number, number>> = {
    1: { 1: 21,  2: 39  }, // Humano
    2: { 1: 210, 2: 259 }, // Elfo
    3: { 1: 32,  2: 40  }, // Elfo Oscuro
    4: { 1: 53,  2: 60  }, // Enano
    5: { 1: 222, 2: 260 }, // Gnomo
  };
  const computedBody = BODY_MAP[razaNum]?.[generoNum] ?? Number(idBody);
  const isSmallRace  = razaNum === 4 || razaNum === 5;
  const clasesMana   = [1, 2, 6, 7, 8];
  const isMage       = claseNum === 1;
  const hasMana      = clasesMana.includes(claseNum);

  // Ropa: túnica para magos, vestimentas para el resto. Variante E/G para razas pequeñas.
  const ropaId = isMage
    ? (isSmallRace ? 1045 : 1044)
    : (isSmallRace ? 466  : 463);

  // Orden: Ropa, Arma, Rojas, Azules, [Amarillas, Verdes] (magos solo Ropa+Báculo+Rojas+Azules)
  const starterItems: { idPos: number; idItem: number; cant: number; equipped: boolean }[] = [
    { idPos: 1, idItem: ropaId,           cant: 1,   equipped: true  }, // Ropa
    { idPos: 2, idItem: isMage ? 862 : 460, cant: 1, equipped: true  }, // Báculo / Daga
    { idPos: 3, idItem: 857,              cant: 100, equipped: false }, // Rojas
    { idPos: 4, idItem: 856,              cant: 100, equipped: false }, // Azules
  ];
  if (!isMage) {
    starterItems.push({ idPos: 5, idItem: 855, cant: 100, equipped: false }); // Amarillas
    starterItems.push({ idPos: 6, idItem: 858, cant: 100, equipped: false }); // Verdes
  }

  const starterSpells = hasMana ? [{ idPos: 1, idSpell: 2 }] : [];

  try {
    const character = await characterService.create({
      idAccount: user.accountId, name: name.trim(),
      idClase: claseNum, idRaza: razaNum, idGenero: generoNum,
      idHead: Number(idHead), idLastHead: Number(idHead),
      idBody: computedBody, idLastBody: computedBody,
      idWeapon: Number(idWeapon) || 48, idLastWeapon: Number(idWeapon) || 48,
      idShield: Number(idShield) || 0,  idLastShield: Number(idShield) || 0,
      idHelmet: Number(idHelmet) || 0,  idLastHelmet: Number(idHelmet) || 0,
      map: 1, posX: 50, posY: 50, gold: 0,
      hp: maxHp, maxHp, mana: maxMana, maxMana,
      minHit: hpMana.minHit, maxHit: hpMana.maxHit,
      ...finalAttrs,
      level: 1, exp: 0, expNextLevel: 400, privileges: 0,
      criminal: false, dead: false, navegando: false, connected: false,
      countKilled: 0, countDie: 0, npcMatados: 0,
      ciudadanosMatados: 0, criminalesMatados: 0, fianza: 0,
      items: starterItems, spells: starterSpells,
    });
    res.json(character);
  } catch (e: any) {
    res.json({ error: true, message: e.message });
  }
}
