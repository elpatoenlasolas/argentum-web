---
applyTo: "servidor/src/**,servidor/mapas/**,cliente/src/engine/**,cliente/public/static/mapas/**"
---

# Argentum Online — Map System

## Map Dimensions
- 100×100 tiles, **1-indexed**
- Coordinate convention: `mapa[y][x]` (outer loop Y, inner loop X)

## Original Binary Formats
### `.map` file — tile graphics & flags
- Per tile: `ByFlags` byte + up to 4 graphic layer `int16` values
- `ByFlags` bits:
  - bit 0 = Blocked
  - bit 1 = Graphic layer 2 present
  - bit 2 = Graphic layer 3 present
  - bit 3 = Graphic layer 4 present
  - bit 4 = Trigger present

### `.inf` file — interactive data
- Per tile (only when flagged): `ByFlags` byte
  - bit 0 = TileExit present → `{map, x, y}`
  - bit 1 = NPC spawn present
  - bit 2 = ObjInfo present → `{objIndex, amount}`

### `.dat` file — map metadata

## NewAO Server JSON Format
`servidor/mapas/mapa_N.json`:
```json
{
  "N": {
    "y": {
      "x": {
        "graphics": { "1": g1, "2": g2, "3": g3, "4": g4 },
        "blocked": 1,
        "tileExit": { "map": M, "x": X, "y": Y },
        "trigger": T,
        "npc": { "npcIndex": N, "amount": A },
        "objInfo": { "objIndex": I, "amount": A }
      }
    }
  }
}
```

## NewAO Client `.map` Format
`cliente/public/static/mapas/mapa_N.map`:
```json
{
  "N": {
    "y": {
      "x": {
        "g": { "1": g1, "2": g2, "3": g3, "4": g4 },
        "b": 1,
        "tileExit": { "map": M, "x": X, "y": Y },
        "t": T
      }
    }
  }
}
```

## Graphic Layers
| Layer | Purpose |
|-------|---------|
| 1 | Ground / floor tile |
| 2 | Floor objects / overlays |
| 3 | Walls, trees, tall objects |
| 4 | Roofs / tops (drawn over player) |

## Special Tile Detection

### Water (hayAgua) — g1 ranges (all require g2 absent)
- 1505–1520
- 12439–12454 (**BUG**: this range is MISSING in NewAO server `game.ts` and client `engine.ts`)
- 5665–5680
- 13547–13562

### Lava — g1 ranges
- 5837–5852

## Triggers
| Value | Constant | Meaning |
|-------|----------|---------|
| 0 | NADA | None |
| 1 | BAJOTECHO | Under roof |
| 2 | CASA | Player house |
| 3 | POSINVALIDA | NPCs can't walk here |
| 4 | ZONASEGURA | No steal/fight |
| 5 | ANTIPIQUETE | Anti-picket zone |
| 6 | ZONAPELEA | No drop, no criminal flag |

## Map Info Fields (from .dat / `dats/mapa_N.json`)
```
name, musicNum, magiaSinEfecto, inviSinEfecto, resuSinEfecto,
ocultarSinEfecto, invocarSinEfecto, startPos, onDeathGoTo,
terreno (BOSQUE|NIEVE|DESIERTO|CIUDAD|CAMPO|DUNGEON),
zona (CIUDAD|CAMPO|...), restringir, pk, backup, roboNpcsPermitido
```

## Movement & Collision

### Server (`servidor/src/game.ts` → `legalPos`)
1. If `!vars.mapa[idMapa][y][x].blocked`: check `mapData[idMapa][y][x].id === 0`
2. Else: `ret = false`
3. If `hayAgua` and not `aguaValida`: `ret = false`

### Client (`cliente/src/engine/engine.ts` → `legalPos`)
1. If `!tile?.b`: check `mapData[mapNum][y][x].id === 0`
2. Else: `ret = false`
3. **TileExit override**: `if (!ret && tile?.tileExit) return true` — exit tiles are ALWAYS passable on client

### Server movement handler (`servidor/src/protocol.ts`)
- Checks `tileExit` **BEFORE** `legalPos` → teleports immediately
- If destination map not loaded: fails silently (returns early)

## TileExit System
- Server: checks tileExit before legalPos in protocol.ts movement handler
- Client: legalPos returns true for any tileExit tile regardless of blocked flag
- Bridge script (previous session): ensured 0 isolated exits across all 290 maps

## Doors (NOT implemented in NewAO)
- Door tiles have: `blocked=1` + `objInfo: {objIndex: doorId}`
- Original AO: double-click → changes objIndex to `IndexAbierta`, unblocks tile AND tile-1, plays SND_PUERTA
- **NewAO server has NO door-opening mechanic** — doors are permanently closed
- Typical door objIndex values: 147, 150, 152 (from map data analysis)

## Known Bugs
1. `hayAgua` missing range 12439–12454 in both server and client
2. Doors permanently blocked (no door system implemented)
3. Server silently fails teleport when destination map not loaded
