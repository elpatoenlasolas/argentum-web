import { Request, Response, NextFunction } from 'express';
import passport from './passport';
import bcrypt from 'bcryptjs';
import { AccountService } from './db/AccountService';
import { CharacterService } from './db/CharacterService';
import computeStartingStats from './characterBalance';
import { validateCharacterName, validateEmail, validatePassword, parseIntSafe } from './middleware/inputValidation';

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

  // Validate inputs
  const nameValidation = validateCharacterName(name);
  if (!nameValidation.valid) {
    return res.json({ error: true, message: nameValidation.error });
  }

  if (!validateEmail(email)) {
    return res.json({ error: true, message: 'Email inválido.' });
  }

  const passwordValidation = validatePassword(password);
  if (!passwordValidation.valid) {
    return res.json({ error: true, message: passwordValidation.error });
  }

  if (await accountService.findByEmail(email)) {
    return res.json({ error: true, message: 'Ya existe una cuenta creada con ese email.' });
  }
  if (await accountService.findByName(name)) {
    return res.json({ error: true, message: 'Ya existe una cuenta creada con ese usuario.' });
  }

  await accountService.create({
    name: name.trim(),
    nameSanitized: name.trim().toLowerCase(),
    email: email.trim().toLowerCase(),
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
  const user = (req as any).user;
  if (!user) return res.json({ error: true, message: 'No autorizado.' });

  // Verify character belongs to authenticated user
  const character = await characterService.getById(String(req.params.idCharacter));
  if (!character || (character as any).idAccount !== user.accountId) {
    return res.json({ error: true, message: 'No autorizado.' });
  }

  // Whitelist safe fields - prevent privilege escalation and cheating
  const safeFields = [
    'posX', 'posY', 'map', 'hp', 'mana', 'items', 'spells', 'vault',
    'bovedaOro', 'homeMap', 'homePosX', 'homePosY'
  ];

  const safeUpdates: Record<string, unknown> = {};
  for (const field of safeFields) {
    if (req.body[field] !== undefined) {
      safeUpdates[field] = req.body[field];
    }
  }

  const char = await characterService.update(String(req.params.idCharacter), safeUpdates);
  res.json(char);
}

export async function createCharacter(req: Request, res: Response) {
  const user = (req as any).user;
  if (!user) return res.json({ error: true, message: 'No autorizado.' });

  const { name, idClase, idRaza, idGenero, idHead, idBody, idWeapon, idShield, idHelmet } = req.body;

  // Validate character name
  const nameValidation = validateCharacterName(name);
  if (!nameValidation.valid) {
    return res.json({ error: true, message: nameValidation.error });
  }

  if (await characterService.findByName(name.trim())) {
    return res.json({ error: true, message: 'Ese nombre ya está en uso.' });
  }

  // Strict type validation to prevent NoSQL injection
  const claseNum = parseIntSafe(idClase, 1, 10);
  const razaNum = parseIntSafe(idRaza, 1, 10);
  const generoNum = parseIntSafe(idGenero, 1, 2);
  const headNum = parseIntSafe(idHead, 1, 1000);
  const bodyNum = parseIntSafe(idBody, 1, 1000);

  // Validate all IDs are valid
  if (claseNum === null) {
    return res.json({ error: true, message: 'Clase inválida.' });
  }
  if (razaNum === null) {
    return res.json({ error: true, message: 'Raza inválida.' });
  }
  if (generoNum === null) {
    return res.json({ error: true, message: 'Género inválido.' });
  }
  if (headNum === null) {
    return res.json({ error: true, message: 'Head inválido.' });
  }
  if (bodyNum === null) {
    return res.json({ error: true, message: 'Body inválido.' });
  }

  const computed = computeStartingStats({ idClase: claseNum, idRaza: razaNum, idGenero: generoNum, idBody: bodyNum });
  const finalAttrs = computed.finalAttrs;
  const maxHp = computed.maxHp;
  const maxMana = computed.maxMana;
  const minHit = computed.minHit;
  const maxHit = computed.maxHit;
  const computedBody = computed.computedBody;
  const starterItems = computed.starterItems;
  const starterSpells = computed.starterSpells;
  const cStats    = computed.cStats;

  try {
    const character = await characterService.create({
      idAccount: user.accountId, name: name.trim(),
      idClase: claseNum, idRaza: razaNum, idGenero: generoNum,
      idHead: headNum, idLastHead: headNum,
      idBody: computedBody, idLastBody: computedBody,
      map: 1, posX: 50, posY: 50, gold: 0,
      homeMap: 1, homePosX: 50, homePosY: 50,
      hp: maxHp, maxHp, mana: maxMana, maxMana,
      minHit: minHit, maxHit: maxHit,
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

      level: 1, exp: 0, expNextLevel: 1988, privileges: 0,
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
