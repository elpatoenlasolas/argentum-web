import { CLASES_CON_MANA, getClassHpMana } from './characterDefaults';

// Atributos base por raza — exportado para que el sistema de buffs use el cap correcto
export const RAZA_BASE_STATS: Record<number, { fuerza: number; agilidad: number; inteligencia: number; constitucion: number; carisma: number }> = {
  1: { fuerza: 19, agilidad: 19, inteligencia: 18, constitucion: 20, carisma: 18 }, // Humano
  2: { fuerza: 18, agilidad: 20, inteligencia: 20, constitucion: 19, carisma: 19 }, // Elfo
  3: { fuerza: 20, agilidad: 19, inteligencia: 19, constitucion: 19, carisma: 17 }, // Elfo Oscuro
  4: { fuerza: 21, agilidad: 18, inteligencia: 15, constitucion: 21, carisma: 16 }, // Enano
  5: { fuerza: 16, agilidad: 21, inteligencia: 22, constitucion: 18, carisma: 21 }, // Gnomo
};

// Incremento de buff por raza (cuánto puede subir/bajar fuerza y agilidad con pociones/hechizos)
export const RAZA_BUFF_INCREMENT: Record<number, { fuerza: number; agilidad: number }> = {
  1: { fuerza: 19, agilidad: 19 }, // Humano
  2: { fuerza: 16, agilidad: 22 }, // Elfo
  3: { fuerza: 20, agilidad: 19 }, // Elfo Oscuro
  4: { fuerza: 21, agilidad: 18 }, // Enano
  5: { fuerza: 16, agilidad: 21 }, // Gnomo
};

type Input = { idClase: number; idRaza: number; idGenero: number; idBody?: number };
export function computeStartingStats({ idClase, idRaza, idGenero, idBody }: Input) {

  const razaStats = RAZA_BASE_STATS;

  const razaNum = Number(idRaza);
  const claseNum = Number(idClase);
  const generoNum = Number(idGenero);
  const raza = razaStats[razaNum] ?? razaStats[1];

  // Modificadores de atributos por clase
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

  const claseMod = claseModifiers[claseNum] ?? claseModifiers[3];

  const finalAttrs = {
    attrFuerza:       Math.max(8, raza.fuerza       + claseMod.fuerza),
    attrAgilidad:     Math.max(8, raza.agilidad     + claseMod.agilidad),
    attrInteligencia: Math.max(8, raza.inteligencia + claseMod.inteligencia),
    attrConstitucion: Math.max(8, raza.constitucion + claseMod.constitucion),
    attrCarisma:      Math.max(5, raza.carisma      + claseMod.carisma),
  };

  // HP base por raza — para compatibilidad conservadora usamos constitucion
  const razaHPBase: Record<number, number> = {
    1: razaStats[1].constitucion,
    2: razaStats[2].constitucion,
    3: razaStats[3].constitucion,
    4: razaStats[4].constitucion,
    5: razaStats[5].constitucion,
  };

  const hpMana = getClassHpMana(claseNum);

  // HP base: use the race base Constitution defined in `razaHPBase` (fallback to final CON)
  const maxHp = (razaHPBase[razaNum] ?? finalAttrs.attrConstitucion);

  // ── Modificadores de combate por clase (wiki) ────────────────────────────────
  const claseStatsFull: Record<number, {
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

  const cStats = claseStatsFull[claseNum] ?? claseStatsFull[3];
  const hasMana = CLASES_CON_MANA.includes(claseNum);

  const maxMana = hasMana ? Math.round(finalAttrs.attrInteligencia * (cStats.manaInicial)) : 0;

  const BODY_MAP: Record<number, Record<number, number>> = {
    1: { 1: 21,  2: 39  }, // Humano
    2: { 1: 210, 2: 259 }, // Elfo
    3: { 1: 32,  2: 40  }, // Elfo Oscuro
    4: { 1: 53,  2: 60  }, // Enano
    5: { 1: 222, 2: 260 }, // Gnomo
  };

  const computedBody = BODY_MAP[razaNum]?.[generoNum] ?? Number(idBody);
  const isSmallRace  = razaNum === 4 || razaNum === 5;
  const isMage       = claseNum === 1;

  const potRedQty = isMage ? 2000 : 1000;
  const potBlueQty = isMage ? 2000 : 1000;
  const potYellowQty = isMage ? 0 : 1000;
  const potGreenQty = isMage ? 0 : 1000;

  const starterItems: { idPos: number; idItem: number; cant: number; equipped: boolean }[] = [];

  // Determine armor/tunic by class & race
  const tunicaId = isSmallRace ? 1045 : 1044; // tunica mago for small/regular
  const cueroId  = isSmallRace ? 1047 : 1046; // leather armor small/regular

  // Weapon choices
  const armaEspada = 861; // espada larga newbie
  const armaDaga   = 460; // daga
  const bastonMage = 862; // baston

  // Shield & Helmet
  const escudoId = 1048;
  const cascoId  = 1051;
  const capuchaId = 1052;

  // Decide default armor: bardo/druida and mage -> tunica; others -> cuero (unless mage handled separately)
  const useTunica = isMage || [6,7].includes(claseNum);
  const armorToGive = useTunica ? tunicaId : cueroId;

  // Decide weapon
  // Decide weapon: only asesino(4), bardo(6) y druida(7) reciben daga.
  let weaponToGive: number | undefined = undefined;
  if (isMage) weaponToGive = bastonMage;
  else if ([2,3,9].includes(claseNum)) weaponToGive = armaEspada; // clerigo, guerrero, paladin
  else if ([4,6,7].includes(claseNum)) weaponToGive = armaDaga; // asesino, bardo, druida
  else if (claseNum === 10) weaponToGive = 1053; // arco newbie for cazador

  // Build starter inventory in deterministic order
  if (claseNum === 10 && !isMage) {
    // Cazador: Armadura cuero (newbie), Capucha Cazador (newbie), Arco (newbie), Flechas (5000), Pociones (Rojas, Amarillas, Verdes)
    starterItems.push({ idPos: starterItems.length + 1, idItem: armorToGive, cant: 1, equipped: true });
    starterItems.push({ idPos: starterItems.length + 1, idItem: 1052, cant: 1, equipped: true }); // Capucha de Cazador (Newbie)
    starterItems.push({ idPos: starterItems.length + 1, idItem: 1053, cant: 1, equipped: true }); // Arco (Newbie)
    starterItems.push({ idPos: starterItems.length + 1, idItem: 860,  cant: 5000, equipped: false }); // Flechas (Newbie)
    starterItems.push({ idPos: starterItems.length + 1, idItem: 857, cant: potRedQty, equipped: false }); // Poción Roja (Newbie)
    starterItems.push({ idPos: starterItems.length + 1, idItem: 855, cant: potYellowQty, equipped: false }); // Poción Amarilla (Newbie)
    starterItems.push({ idPos: starterItems.length + 1, idItem: 858, cant: potGreenQty, equipped: false }); // Poción Verde (Newbie)
  } else {
    starterItems.push({ idPos: starterItems.length + 1, idItem: armorToGive, cant: 1, equipped: true });
    if (typeof weaponToGive !== 'undefined') {
      starterItems.push({ idPos: starterItems.length + 1, idItem: weaponToGive as number, cant: 1, equipped: true });
    }
    starterItems.push({ idPos: starterItems.length + 1, idItem: 857, cant: potRedQty, equipped: false }); // Rojas
    if (hasMana) {
      starterItems.push({ idPos: starterItems.length + 1, idItem: 856, cant: potBlueQty, equipped: false }); // Azules
    }
    if (!isMage) {
      starterItems.push({ idPos: starterItems.length + 1, idItem: 855, cant: potYellowQty, equipped: false }); // Amarillas
      starterItems.push({ idPos: starterItems.length + 1, idItem: 858, cant: potGreenQty, equipped: false }); // Verdes
    }

    // Classes that should receive shield & helmet: paladin, clerigo, guerrero, asesino, bardo, druida
    if ([2,3,9,4,6,7].includes(claseNum) && !isMage) {
      starterItems.push({ idPos: starterItems.length + 1, idItem: escudoId, cant: 1, equipped: false });
      starterItems.push({ idPos: starterItems.length + 1, idItem: cascoId,  cant: 1, equipped: false });
    }
  }

  const starterSpells = hasMana ? [{ idPos: 1, idSpell: 2 }] : [];

  return {
    finalAttrs,
    maxHp,
    maxMana,
    minHit: hpMana.minHit,
    maxHit: hpMana.maxHit,
    cStats,
    computedBody,
    isSmallRace,
    isMage,
    starterItems,
    starterSpells,
    hasMana,
  };
}

export default computeStartingStats;
