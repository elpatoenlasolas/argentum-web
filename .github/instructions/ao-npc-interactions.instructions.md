---
applyTo: "servidor/src/**"
---

# Argentum Online — NPC Interactions

## NPC Types
| Type | Notes |
|------|-------|
| Comun | Standard hostile/passive NPC |
| Comerciante | Merchant — sells/buys items; range ≤ 3 tiles |
| Banquero | Banker — deposit/withdraw gold/items; range ≤ 3 tiles |
| Revividor | Reviver — resurrects dead players; range ≤ 10 tiles |
| Artesano | Craftsman — blacksmith services; range ≤ 3 tiles |
| Pretoriano | Elite guard NPC |
| GuardiaReal | Royal guard NPC |

## Interaction Range
- Comerciante, Banquero, Artesano: `≤ 3 tiles`
- Revividor: `≤ 10 tiles`
- Double-click (Accion): `RANGO_VISION_X / RANGO_VISION_Y`

## Double-Click (Accion) Resolution Order
1. NPC at click position
2. Object at click position
3. Object at `(click.x + 1, click.y + 1)`
4. Object at `(click.x, click.y + 1)`

## Doors (otPuertas) — **NOT implemented in NewAO server**
Original AO behavior:
1. Player double-clicks door tile
2. Server finds door object → changes `ObjIndex` to `IndexAbierta` (open variant)
3. Unblocks tile AND `tile - 1` (the tile behind the door)
4. Plays `SND_PUERTA` sound

**NewAO status**: Door system is NOT implemented. Doors are permanently blocked.
Door tiles can be identified by: `blocked=1 AND objInfo.objIndex` in the map JSON.

## AI Types
| ID | Constant | Behavior |
|----|----------|---------|
| 1 | ESTATICO | Does not move |
| 2 | MueveAlAzar | Wanders randomly |
| 3 | NpcMalvadoAtacaUsers | Hostile — scans 4 adjacent tiles, attacks any non-protected user |
| 4 | NPCDEFENSA | Defensive NPC |
| 5 | GuardiasAtacanCriminales | Scans 4 adjacent tiles; attacks criminals OR users who attacked the guard (`AttackedBy`) |
| 6 | NpcObjeto | Object-based NPC |
| 8 | SigueAmo | Pet — follows owner; `MAXMASCOTAS` pets per user |
| 9 | NpcAtacaNpc | NPC vs NPC combat |
| 10 | NpcPathfinding | Pathfinding AI |
| 20–24 | Pretorianos | Elite guard variants |

## NPC Vision
- Players see: `RANGO_VISION_X × RANGO_VISION_Y`
- NPCs see: `(RANGO_VISION_X + VISION_EXTRA) × (RANGO_VISION_Y + VISION_EXTRA)` where `VISION_EXTRA = 2`

## Guard AI Detail
Each tick, guard scans 4 adjacent tiles (N/S/E/W):
- Attacks user if `user.isCriminal` OR `AttackedBy == user.name`

## Hostile NPC AI Detail
Each tick, hostile NPC scans 4 adjacent tiles (N/S/E/W):
- Attacks any non-protected user (no safe zone, no newbie protection)

## Elementals
| Element | NPC Index |
|---------|-----------|
| Agua | 92 |
| Fuego | 93 |
| Tierra | 94 |

## Pet System
- `SigueAmo` AI follows owner's position
- Maximum `MAXMASCOTAS` pets simultaneously per user
