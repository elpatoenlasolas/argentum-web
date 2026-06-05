/**
 * Type utilities for ID consistency
 * IDs are now strings (crypto-secure random) instead of numbers
 */

export type CharacterId = string;
export type NpcId = string;
export type EntityId = CharacterId | NpcId;

// Helper to ensure ID is string
export function toEntityId(id: unknown): EntityId {
  return String(id);
}

// Check if value is valid entity ID
export function isValidEntityId(id: unknown): id is EntityId {
  return typeof id === 'string' && id.length > 0;
}
