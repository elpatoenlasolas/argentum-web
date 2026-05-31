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

  // ── Atributos base por raza ──────────────────────────────────────────────────
  const razaStats: Record<number, Record<string, number>> = {
    1: { fuerza: 19, agilidad: 19, inteligencia: 18, constitucion: 20, carisma: 18 },
    2: { fuerza: 18, agilidad: 20, inteligencia: 20, constitucion: 19, carisma: 19 },
    3: { fuerza: 20, agilidad: 19, inteligencia: 19, constitucion: 19, carisma: 17 },
    4: { fuerza: 21, agilidad: 18, inteligencia: 15, constitucion: 21, carisma: 16 },
    5: { fuerza: 16, agilidad: 21, inteligencia: 22, constitucion: 18, carisma: 21 },
  };

  const razaHPBase: Record<number, number> = {
    1: 110,
    2: 100,
    3: 100,
    4: 120,
    5: 90,
  };

  // ── Modificadores de atributos por clase (se excluyen ids vacíos 5 y 8) ─────
  const claseModifiers: Record<number, Record<string, number>> = {
    1:  { fuerza: -4, agilidad: -2, inteligencia: +5, constitucion: -3, carisma: -1 }, // Mago
    2:  { fuerza: -2, agilidad: -2, inteligencia: +3, constitucion:  0, carisma: +3 }, // Clérigo
    3:  { fuerza: +3, agilidad:  0, inteligencia: -5, constitucion: +3, carisma: -2 }, // Guerrero
    4:  { fuerza: +1, agilidad: +3, inteligencia: -2, constitucion: -2, carisma: -2 }, // Asesino
    6:  { fuerza: -2, agilidad: +1, inteligencia: +1, constitucion: -2, carisma: +4 }, // Bardo
    7:  { fuerza: -2, agilidad:  0, inteligencia: +2, constitucion: -1, carisma: +2 }, // Druida
    9:  { fuerza: +2, agilidad: +1, inteligencia: -1, constitucion: +2, carisma:  0 }, // Paladín
    10: { fuerza:  0, agilidad: +3, inteligencia: -1, constitucion: -1, carisma: -1 }, // Cazador
  };

  // ── Modificadores de combate por clase (wiki) ────────────────────────────────
  const claseStats: Record<number, {
    evasion:            number;
    resistenciaMagica:  number;
    ataqueArmas:        number;
    apunyalar:          number;
    ataqueProyectiles:  number;
    danyoArmas:         number;
    danyoProyectiles:   number;
    danyoSinArmas:      number;
    modEscudo:          number;
    modVida:            number;
    manaInicial:        number;
    aumentoStamina:     number;
    golpePreNivel36:    number;
    golpePostNivel36:   number;
  }> = {
    3:  { evasion: 0.90, resistenciaMagica: 0,    ataqueArmas: 1.10, apunyalar: 1.10, ataqueProyectiles: 0.80, danyoArmas: 1.05, danyoProyectiles: 0.85, danyoSinArmas: 0.95, modEscudo: 0.90, modVida: 10.5, manaInicial: 0,    aumentoStamina: 15, golpePreNivel36: 3, golpePostNivel36: 2 }, // Guerrero
    10: { evasion: 0.70, resistenciaMagica: 0,    ataqueArmas: 0.80, apunyalar: 1.05, ataqueProyectiles: 1.00, danyoArmas: 0.80, danyoProyectiles: 1.00, danyoSinArmas: 0.80, modEscudo: 0.75, modVida: 10.0, manaInicial: 0,    aumentoStamina: 15, golpePreNivel36: 3, golpePostNivel36: 2 }, // Cazador
    9:  { evasion: 0.70, resistenciaMagica: 0,    ataqueArmas: 1.00, apunyalar: 1.05, ataqueProyectiles: 0.70, danyoArmas: 0.95, danyoProyectiles: 0.80, danyoSinArmas: 0.80, modEscudo: 0.85, modVida: 10.0, manaInicial: 2.5,  aumentoStamina: 15, golpePreNivel36: 3, golpePostNivel36: 2 }, // Paladín
    4:  { evasion: 1.00, resistenciaMagica: 0,    ataqueArmas: 1.00, apunyalar: 1.25, ataqueProyectiles: 0.70, danyoArmas: 0.90, danyoProyectiles: 0.80, danyoSinArmas: 0.75, modEscudo: 0.70, modVida: 9.0,  manaInicial: 2.5,  aumentoStamina: 15, golpePreNivel36: 3, golpePostNivel36: 2 }, // Asesino
    2:  { evasion: 0.65, resistenciaMagica: 0,    ataqueArmas: 0.90, apunyalar: 1.10, ataqueProyectiles: 0.60, danyoArmas: 0.90, danyoProyectiles: 0.70, danyoSinArmas: 0.55, modEscudo: 0.80, modVida: 8.5,  manaInicial: 2.5,  aumentoStamina: 15, golpePreNivel36: 2, golpePostNivel36: 2 }, // Clérigo
    6:  { evasion: 1.10, resistenciaMagica: 0,    ataqueArmas: 0.85, apunyalar: 1.20, ataqueProyectiles: 0.55, danyoArmas: 0.80, danyoProyectiles: 0.65, danyoSinArmas: 0.45, modEscudo: 0.70, modVida: 8.5,  manaInicial: 2.5,  aumentoStamina: 15, golpePreNivel36: 2, golpePostNivel36: 2 }, // Bardo
    1:  { evasion: 0.15, resistenciaMagica: 0,    ataqueArmas: 0.25, apunyalar: 1.00, ataqueProyectiles: 0.25, danyoArmas: 0.30, danyoProyectiles: 0.40, danyoSinArmas: 0.20, modEscudo: 0.10, modVida: 7.5,  manaInicial: 8.33, aumentoStamina: 15, golpePreNivel36: 1, golpePostNivel36: 1 }, // Mago
    7:  { evasion: 0.60, resistenciaMagica: 0,    ataqueArmas: 0.75, apunyalar: 1.20, ataqueProyectiles: 0.40, danyoArmas: 0.75, danyoProyectiles: 0.60, danyoSinArmas: 0.25, modEscudo: 0.10, modVida: 8.5,  manaInicial: 2.5,  aumentoStamina: 15, golpePreNivel36: 2, golpePostNivel36: 2 }, // Druida
  };

  // ── HP/Mana/Golpe base por clase ─────────────────────────────────────────────
  const claseHpMana: Record<number, { minHit: number; maxHit: number; hpBonus: number; manaBase: number }> = {
    1:  { minHit: 1, maxHit: 2, hpBonus:  0, manaBase: 70 }, // Mago
    2:  { minHit: 1, maxHit: 2, hpBonus: 14, manaBase: 50 }, // Clérigo
    3:  { minHit: 2, maxHit: 5, hpBonus: 30, manaBase:  0 }, // Guerrero
    4:  { minHit: 2, maxHit: 4, hpBonus:  6, manaBase: 50 }, // Asesino
    6:  { minHit: 1, maxHit: 3, hpBonus: 10, manaBase: 50 }, // Bardo
    7:  { minHit: 1, maxHit: 2, hpBonus: 12, manaBase: 50 }, // Druida
    9:  { minHit: 2, maxHit: 4, hpBonus: 22, manaBase:  0 }, // Paladín
    10: { minHit: 2, maxHit: 4, hpBonus: 12, manaBase:  0 }, // Cazador
  };

  const claseNum  = Number(idClase);
  const razaNum   = Number(idRaza);
  const generoNum = Number(idGenero);
  const raza      = razaStats[razaNum]      ?? razaStats[1];
  const claseMod  = claseModifiers[claseNum] ?? claseModifiers[3];
  const hpMana    = claseHpMana[claseNum]    ?? claseHpMana[3];
  const cStats    = (claseStats as any)[claseNum] ?? (claseStats as any)[3];

  const finalAttrs = {
    attrFuerza:       Math.max(8, raza.fuerza       + claseMod.fuerza),
    attrAgilidad:     Math.max(8, raza.agilidad     + claseMod.agilidad),
    attrInteligencia: Math.max(8, raza.inteligencia + claseMod.inteligencia),
    attrConstitucion: Math.max(8, raza.constitucion + claseMod.constitucion),
    attrCarisma:      Math.max(5, raza.carisma      + claseMod.carisma),
  };
  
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
  const clasesMana   = [1, 2, 4, 6, 7, 9];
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
      homeMap: 1, homePosX: 50, homePosY: 50,
      hp: maxHp, maxHp, mana: maxMana, maxMana,
      minHit: hpMana.minHit, maxHit: hpMana.maxHit,
      ...finalAttrs,
      // ── Campos de combate por clase (wiki)
      evasion:           cStats.evasion,
      resistenciaMagica: cStats.resistenciaMagica,
      ataqueArmas:       cStats.ataqueArmas,
      apunyalar:         cStats.apunyalar,
      ataqueProyectiles: cStats.ataqueProyectiles,
      danyoArmas:        cStats.danyoArmas,
      danyoProyectiles:  cStats.danyoProyectiles,
      danyoSinArmas:     cStats.danyoSinArmas,
      modEscudo:         cStats.modEscudo,
      modVida:           cStats.modVida,
      manaInicial:       cStats.manaInicial,
      aumentoStamina:    cStats.aumentoStamina,
      golpePreNivel36:   cStats.golpePreNivel36,
      golpePostNivel36:  cStats.golpePostNivel36,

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
