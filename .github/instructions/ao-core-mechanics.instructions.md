---
applyTo: "servidor/src/**,cliente/src/**"
---

# Argentum Online — Core Mechanics

## Classes (8 total)
| ID | Name | Notes |
|----|------|-------|
| 1 | Mago | |
| 2 | Clérigo | |
| 3 | Guerrero | |
| 4 | Asesino | |
| 6 | Bardo | |
| 7 | Druida | Can disguise as NPC (Mimetizar) |
| 9 | Paladín | |
| 10 | Cazador | Can stay hidden >90 skill with specific armor |

## Races (5 total)
| ID | Name | Default Male Body | Default Female Body |
|----|------|-------------------|---------------------|
| 1 | Humano | 21 | 39 |
| 2 | Elfo | 210 | 259 |
| 3 | Drow | 32 | 40 |
| 4 | Gnomo | 222 | 260 |
| 5 | Enano | 53 | 60 |

## Level & Progression
- `LimiteNewbie = 12` — max level for newbie protection
- Max EXP: 999,999,999
- Max Gold: 200,000,000
- `MAXREP = 6,000,000`

## Status Effects
| Effect | Key |
|--------|-----|
| Paralizado | movement disabled |
| Estupidez (Dumb) | spells fail |
| Ceguera (Blind) | screen darkened |
| Invisible | via spell |
| Oculto | via Hide skill |
| Envenenado | HP drain over time |
| Maldicion | curse (stat penalty) |
| Bendicion | blessing (stat bonus) |

## Reputation System
- `AsesinoRep` — criminal reputation
- `NobleRep` — noble/hero reputation
- `PlebeRep` — commoner reputation
- `BurguesRep` — merchant reputation

Killing non-criminal: `AsesinoRep += vlASESINO * 2`
Killing criminal: `NobleRep += vlNoble`
Killing guardia NPC #6: `+500 AsesinoRep`

## Privilege Bitmask
```
User        = 0x01  (1)
Consejero   = 0x02  (2)
SemiDios    = 0x04  (4)
Dios        = 0x08  (8)
Admin       = 0x10  (16)
RoleMaster  = 0x20  (32)
ChaosCouncil= 0x40  (64)
RoyalCouncil= 0x80  (128)
```

## Character Limits
- `MAXMASCOTAS` — max pets per user
- `MAXUSERHECHIZOS = 35` — max spells per character
- Attributes: Fuerza, Agilidad, Inteligencia, Carisma, Constitucion (from race Balance.dat multipliers)
