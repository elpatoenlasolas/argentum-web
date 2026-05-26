---
applyTo: "servidor/src/**"
---

# Argentum Online — Spells System

## Spell Slot Limit
- `MAXUSERHECHIZOS = 35` spells per character

## Spell Fields
| Field | Values / Notes |
|-------|----------------|
| `SubeHP` | 0=nothing, 1=heal, 2=damage |
| `MinHP` / `MaxHP` | HP change range |
| `Paraliza` | bool — applies Paralizado |
| `Inmoviliza` | bool — prevents movement |
| `Ceguera` | bool — applies Blind |
| `Estupidez` | bool — applies Dumb |
| `Invisibilidad` | bool — makes user invisible |
| `Envenenado` | bool — applies Poison |
| `Maldicion` | bool — applies Curse |
| `Bendicion` | bool — applies Blessing |
| `Revivir` | bool — revives dead target |
| `Warp` | bool — teleports target |
| `ManaRequerido` | mana cost |
| `StaRequerido` | stamina cost |
| `MinSkill` | minimum spell skill required |
| `NeedStaff` | bool — requires staff to cast |
| `StaffAffected` | bool — staff amplifies effect |

## Sub-Effects (secondary stats)
| Field | Notes |
|-------|-------|
| `SubeMana` | Mana drain/restore (Min/Max) |
| `SubeSta` | Stamina drain/restore (Min/Max) |
| `SubeHam` | Hunger effect (Min/Max) |
| `SubeSed` | Thirst effect (Min/Max) |
| `SubeAgilidad` | AGI modifier (Min/Max) |
| `SubeFuerza` | STR modifier (Min/Max) |
| `SubeCarisma` | CHA modifier (Min/Max) |

## Removal Effects
| Field | Effect removed |
|-------|----------------|
| `CuraVeneno` | Removes Poison |
| `RemoverParalisis` | Removes Paralysis |
| `RemoverEstupidez` | Removes Dumb |
| `RemoverMaldicion` | Removes Curse |
| `RemueveInvisibilidadParcial` | Removes partial invisibility |

## Summoning & Disguise
| Field | Notes |
|-------|-------|
| `Invoca` | `{NumNpc, Cant}` — spawns NPCs |
| `Mimetiza` | Druida exclusive — disguise as specific NPC |

## Target Types
| Value | Constant | Targets |
|-------|----------|---------|
| 1 | uUsuarios | Players only |
| 2 | uNPC | NPCs only |
| 3 | uUsuariosYnpc | Both players and NPCs |
| 4 | uTerreno | Terrain / area |

## Map Restrictions
- `MagiaSinEfecto` map flag: spells have no effect on this map

## Visual & Audio Effects
- `WAV` sound effect: played for all players in the area
- `FX` visual effect: shown on the caster's position

## Ring Protections (affects spell landing)
- `ImpideParalizar` — immunity to Paralyze
- `ImpideAturdir` — immunity to Stun/Dumb
- `ImpideCegar` — immunity to Blind
