/**
 * renderingMath.ts
 *
 * Pure functions encoding the AO canvas/viewport coordinate invariants.
 * No DOM, no canvas — just numbers. Safe to unit-test in any environment.
 *
 * KEY INVARIANT:
 *   canvasSize = (2*V - 1) * 32
 *
 *   The only valid canvas sizes are those where V is a positive integer:
 *     V=9  → 544px  (17 tiles visible) — used for Y axis (height)
 *     V=10 → 608px  (19 tiles)
 *     V=11 → 672px  (21 tiles)
 *     V=12 → 736px  (23 tiles)
 *     V=13 → 800px  (25 tiles) — used for X axis (width)
 *
 *   NewAO canvas: 800×600 px (original AO resolution, V_X=13 / V_Y=9)
 *   The 800px width fills exactly 25 tiles; the 600px height uses 17 tiles (544px)
 *   centered ~272px from top, with 56px blank space at the bottom of the canvas.
 *     V=14 → 864px  (27 tiles) — next valid step up
 *
 *   720px and 840px are NOT valid — they produce non-integer V (22.5 and 26.25
 *   tiles), which breaks the tile/pixel alignment in every rendering loop.
 *
 * LOOP NAMING (matches engine.ts):
 *   renderBackground:        ScreenX = V + D         → draw at (V+D-1)*32
 *   updateItems/renderScreen: ScreenX = V + D - 2    → base (V+D-2)*32
 *                             after obj adj (+32)     → effective (V+D-1)*32  ✓
 *
 * The two loops differ by 2 in ScreenX. The centering constants (-48/-64)
 * bridge that gap so both loops paint objects at the same pixel as the
 * background tile.
 */

export const TILE_SIZE = 32;

// ── Core derivations ──────────────────────────────────────────────────────────

/**
 * Canvas width/height in pixels for a given V.
 * V must be a positive integer — non-integer V breaks tile alignment.
 */
export function canvasSizeFromV(V: number): number {
  return (2 * V - 1) * TILE_SIZE;
}

/**
 * V (viewport half-size) from a declared canvas size.
 * Will return a non-integer if canvasSize is not a valid AO canvas size.
 * Valid sizes: 544, 608, 672, 736, 800, 864, ...  (multiples of 64, starting at 544)
 */
export function vFromCanvasSize(canvasSize: number): number {
  return (canvasSize / TILE_SIZE + 1) / 2;
}

/** Returns true if canvasSize is a valid AO canvas size (produces integer V). */
export function isValidCanvasSize(canvasSize: number): boolean {
  const V = vFromCanvasSize(canvasSize);
  return Number.isInteger(V) && V > 0;
}

/** Number of tiles fully visible on canvas (center tile + V-1 each side). */
export function tilesVisible(V: number): number {
  return 2 * V - 1;
}

/** Number of tiles rendered per axis (visible + 1 clipped tile on each edge). */
export function tilesRendered(V: number): number {
  return 2 * V + 1;
}

// ── renderBackground pixel formulas ──────────────────────────────────────────

/**
 * Top-left pixel of the tile at map-offset D from the player,
 * as drawn by the renderBackground / layer1-2 loop.
 *
 * D=0  → player's own tile
 * D=1  → one tile to the right/below
 * D=-1 → one tile to the left/above
 *
 * Formula: (ScreenX - 1) * TILE_SIZE  where ScreenX = V + D
 */
export function bgTilePixel(V: number, D: number): number {
  return (V + D - 1) * TILE_SIZE;
}

/** Center pixel of the player tile. Must equal canvasSizeFromV(V) / 2. */
export function playerCenter(V: number): number {
  return bgTilePixel(V, 0) + TILE_SIZE / 2;
}

// ── updateItems / renderScreen extended-buffer loop ──────────────────────────

/**
 * ScreenX in the items/animated-objects/characters loop for tile at offset D.
 * This is always 2 less than the renderBackground ScreenX for the same tile.
 */
export function itemsScreenX(V: number, D: number): number {
  return V + D - 2;
}

/**
 * Effective X pixel for an object of width W after the centering adjustment:
 *   adj = floor((W * 16) / 32) - 48
 *   For W=32: adj = 16 - 48 = -32  →  base + 32  →  (V+D-1)*32  ✓
 *
 * Must equal bgTilePixel(V, D) for any D when W = TILE_SIZE.
 */
export function itemsEffectivePixelX(V: number, D: number, W = TILE_SIZE): number {
  const base = itemsScreenX(V, D) * TILE_SIZE;
  const adj  = Math.floor((W * 16) / TILE_SIZE) - 48;
  return base - adj;
}

/**
 * Effective Y pixel for an object of height H after the centering adjustment:
 *   adj = floor((H * 16) / 16) - 64  =  H - 64
 *   For H=32: adj = -32  →  base + 32  =  tile bottom edge
 *   For H=64: adj = 0   →  base + 0   =  object spans 2 tiles upward
 */
export function itemsEffectivePixelY(V: number, D: number, H = TILE_SIZE): number {
  const base = itemsScreenX(V, D) * TILE_SIZE;
  const adj  = H - 64;
  return base - adj;
}

/**
 * Character X pixel at offset D.
 * Characters use (ScreenX + 1) * TILE_SIZE — must equal bgTilePixel(V, D).
 */
export function charPixelX(V: number, D: number): number {
  return (itemsScreenX(V, D) + 1) * TILE_SIZE;
}
