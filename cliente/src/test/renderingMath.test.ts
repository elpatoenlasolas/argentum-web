import { describe, it, expect } from 'vitest';
import {
  TILE_SIZE,
  canvasSizeFromV,
  vFromCanvasSize,
  isValidCanvasSize,
  tilesVisible,
  tilesRendered,
  bgTilePixel,
  playerCenter,
  itemsEffectivePixelX,
  itemsEffectivePixelY,
  charPixelX,
} from '../engine/renderingMath';

// ── The two reference configurations ─────────────────────────────────────────
const AOWEB = { V: 9,  canvas: 544 };  // original aoweb
const NEWAO = { V: 13, canvas: 800 };  // our current canvas

// ── canvasSizeFromV ───────────────────────────────────────────────────────────

describe('canvasSizeFromV', () => {
  it('aoweb: V=9 → 544px', () => {
    expect(canvasSizeFromV(AOWEB.V)).toBe(544);
  });

  it('NewAO: V=13 → 800px', () => {
    expect(canvasSizeFromV(NEWAO.V)).toBe(800);
  });

  it('each step up in V adds exactly 64px', () => {
    for (let V = 9; V < 14; V++) {
      expect(canvasSizeFromV(V + 1) - canvasSizeFromV(V)).toBe(64);
    }
  });

  it('all valid sizes between V=9..14', () => {
    expect([9,10,11,12,13,14].map(canvasSizeFromV)).toEqual([544, 608, 672, 736, 800, 864]);
  });
});

// ── vFromCanvasSize ───────────────────────────────────────────────────────────

describe('vFromCanvasSize', () => {
  it('aoweb: 544px → V=9', () => {
    expect(vFromCanvasSize(544)).toBe(9);
  });

  it('NewAO: 800px → V=13', () => {
    expect(vFromCanvasSize(800)).toBe(13);
  });

  it('round-trips for both configs', () => {
    expect(canvasSizeFromV(vFromCanvasSize(544))).toBe(544);
    expect(canvasSizeFromV(vFromCanvasSize(800))).toBe(800);
  });
});

// ── isValidCanvasSize ─────────────────────────────────────────────────────────

describe('isValidCanvasSize', () => {
  it('valid: 544, 608, 672, 736, 800, 864', () => {
    [544, 608, 672, 736, 800, 864].forEach(s => expect(isValidCanvasSize(s)).toBe(true));
  });

  it('invalid: 720 (V=22.5 — not integer)', () => {
    expect(isValidCanvasSize(720)).toBe(false);
  });

  it('invalid: 840 (V=26.25 — not integer)', () => {
    expect(isValidCanvasSize(840)).toBe(false);
  });

  it('invalid: any size not divisible to produce integer V', () => {
    [700, 720, 750, 780, 840, 850].forEach(s => expect(isValidCanvasSize(s)).toBe(false));
  });
});

// ── tilesVisible / tilesRendered ──────────────────────────────────────────────

describe('tilesVisible / tilesRendered', () => {
  it('aoweb: 17 visible, 19 rendered', () => {
    expect(tilesVisible(AOWEB.V)).toBe(17);
    expect(tilesRendered(AOWEB.V)).toBe(19);
  });

  it('NewAO: 25 visible, 27 rendered', () => {
    expect(tilesVisible(NEWAO.V)).toBe(25);
    expect(tilesRendered(NEWAO.V)).toBe(27);
  });

  it('rendered = visible + 2 (1 clipped tile on each side) for both configs', () => {
    expect(tilesRendered(AOWEB.V) - tilesVisible(AOWEB.V)).toBe(2);
    expect(tilesRendered(NEWAO.V) - tilesVisible(NEWAO.V)).toBe(2);
  });

  it('visible tiles * 32 = canvasSize', () => {
    expect(tilesVisible(AOWEB.V) * TILE_SIZE).toBe(AOWEB.canvas);
    expect(tilesVisible(NEWAO.V) * TILE_SIZE).toBe(NEWAO.canvas);
  });
});

// ── Player centering ──────────────────────────────────────────────────────────

describe('playerCenter equals canvas center', () => {
  it('aoweb: player center = 272 = 544/2', () => {
    expect(playerCenter(AOWEB.V)).toBe(272);
    expect(playerCenter(AOWEB.V)).toBe(AOWEB.canvas / 2);
  });

  it('NewAO: player center = 400 = 800/2', () => {
    expect(playerCenter(NEWAO.V)).toBe(400);
    expect(playerCenter(NEWAO.V)).toBe(NEWAO.canvas / 2);
  });
});

describe('bgTilePixel', () => {
  it('aoweb: player tile top-left = (V-1)*32 = 256', () => {
    expect(bgTilePixel(AOWEB.V, 0)).toBe(256);
  });

  it('NewAO: player tile top-left = (V-1)*32 = 384', () => {
    expect(bgTilePixel(NEWAO.V, 0)).toBe(384);
  });

  it('tiles are exactly 32px apart', () => {
    expect(bgTilePixel(AOWEB.V, 1) - bgTilePixel(AOWEB.V, 0)).toBe(32);
    expect(bgTilePixel(NEWAO.V, 1) - bgTilePixel(NEWAO.V, 0)).toBe(32);
  });

  it('aoweb: leftmost clipped tile at -32px (off canvas left)', () => {
    expect(bgTilePixel(AOWEB.V, -AOWEB.V)).toBe(-TILE_SIZE);
  });

  it('NewAO: leftmost clipped tile at -32px (off canvas left)', () => {
    expect(bgTilePixel(NEWAO.V, -NEWAO.V)).toBe(-TILE_SIZE);
  });

  it('aoweb: rightmost clipped tile starts at canvas right edge (544px)', () => {
    expect(bgTilePixel(AOWEB.V, AOWEB.V)).toBe(AOWEB.canvas);
  });

  it('NewAO: rightmost clipped tile starts at canvas right edge (800px)', () => {
    expect(bgTilePixel(NEWAO.V, NEWAO.V)).toBe(NEWAO.canvas);
  });
});

// ── Items loop alignment ──────────────────────────────────────────────────────

describe('itemsEffectivePixelX matches bgTilePixel for 32×32 objects', () => {
  it('aoweb: player tile (D=0)', () => {
    expect(itemsEffectivePixelX(AOWEB.V, 0)).toBe(bgTilePixel(AOWEB.V, 0));
  });

  it('aoweb: D=1', () => {
    expect(itemsEffectivePixelX(AOWEB.V, 1)).toBe(bgTilePixel(AOWEB.V, 1));
  });

  it('aoweb: D=-3', () => {
    expect(itemsEffectivePixelX(AOWEB.V, -3)).toBe(bgTilePixel(AOWEB.V, -3));
  });

  it('NewAO: player tile (D=0)', () => {
    expect(itemsEffectivePixelX(NEWAO.V, 0)).toBe(bgTilePixel(NEWAO.V, 0));
  });

  it('NewAO: D=5', () => {
    expect(itemsEffectivePixelX(NEWAO.V, 5)).toBe(bgTilePixel(NEWAO.V, 5));
  });

  it('NewAO: D=-5', () => {
    expect(itemsEffectivePixelX(NEWAO.V, -5)).toBe(bgTilePixel(NEWAO.V, -5));
  });
});

describe('itemsEffectivePixelY — object bottom at tile bottom edge', () => {
  it('aoweb: 32px object top-left = bgTilePixel (bottom = tileTop+32)', () => {
    expect(itemsEffectivePixelY(AOWEB.V, 0, 32)).toBe(bgTilePixel(AOWEB.V, 0));
  });

  it('NewAO: 32px object top-left = bgTilePixel', () => {
    expect(itemsEffectivePixelY(NEWAO.V, 0, 32)).toBe(bgTilePixel(NEWAO.V, 0));
  });

  it('64px tall object: top is 1 tile above anchor (spans 2 tiles upward)', () => {
    expect(itemsEffectivePixelY(AOWEB.V, 0, 64)).toBe(bgTilePixel(AOWEB.V, 0) - TILE_SIZE);
    expect(itemsEffectivePixelY(NEWAO.V, 0, 64)).toBe(bgTilePixel(NEWAO.V, 0) - TILE_SIZE);
  });
});

// ── Character pixel ───────────────────────────────────────────────────────────

describe('charPixelX matches bgTilePixel', () => {
  it('aoweb: character at player tile = 256', () => {
    expect(charPixelX(AOWEB.V, 0)).toBe(bgTilePixel(AOWEB.V, 0));
  });

  it('NewAO: character at player tile = 384', () => {
    expect(charPixelX(NEWAO.V, 0)).toBe(bgTilePixel(NEWAO.V, 0));
  });

  it('aoweb: character at D=2 matches background tile at D=2', () => {
    expect(charPixelX(AOWEB.V, 2)).toBe(bgTilePixel(AOWEB.V, 2));
  });

  it('NewAO: character at D=2 matches background tile at D=2', () => {
    expect(charPixelX(NEWAO.V, 2)).toBe(bgTilePixel(NEWAO.V, 2));
  });
});

// ── Invariants hold for any valid V ──────────────────────────────────────────

describe('invariants hold for all valid V (9..14)', () => {
  const validVs = [9, 10, 11, 12, 13, 14];

  it('playerCenter = canvasSizeFromV / 2 for every V', () => {
    validVs.forEach(V => {
      expect(playerCenter(V)).toBe(canvasSizeFromV(V) / 2);
    });
  });

  it('itemsEffectivePixelX(D=0) === bgTilePixel(D=0) for every V', () => {
    validVs.forEach(V => {
      expect(itemsEffectivePixelX(V, 0)).toBe(bgTilePixel(V, 0));
    });
  });

  it('charPixelX(D=0) === bgTilePixel(D=0) for every V', () => {
    validVs.forEach(V => {
      expect(charPixelX(V, 0)).toBe(bgTilePixel(V, 0));
    });
  });

  it('leftmost clipped tile always at -32px for every V', () => {
    validVs.forEach(V => {
      expect(bgTilePixel(V, -V)).toBe(-TILE_SIZE);
    });
  });

  it('rightmost clipped tile always starts exactly at canvas right edge for every V', () => {
    validVs.forEach(V => {
      expect(bgTilePixel(V, V)).toBe(canvasSizeFromV(V));
    });
  });
});
