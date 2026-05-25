/**
 * pathfinding.ts — Pathfinding A* para NPCs
 * Migrado desde pathfinding.js
 */
import PF from 'pathfinding';
import { vars } from './vars';
import type { Pos } from './serverTypes';

export function generateRute(map: number, posStart: Pos, posEnd: Pos): [number, number][] {
  const grid = new PF.Grid(100, 100);

  const mapData = vars.mapData[map];
  if (mapData) {
    for (const key in mapData) {
      const tile = (mapData as unknown as Record<string, { id: number }>)[key];
      if (tile?.id) {
        const parts = key.split('-');
        const px = parseInt(parts[0], 10);
        const py = parseInt(parts[1], 10);
        if (!isNaN(px) && !isNaN(py)) {
          grid.setWalkableAt(px - 1, py - 1, false);
        }
      }
    }
  }

  const finder = new PF.AStarFinder();
  const path = finder.findPath(
    posStart.x - 1,
    posStart.y - 1,
    posEnd.x - 1,
    posEnd.y - 1,
    grid,
  ) as [number, number][];

  path.shift();
  return path;
}
