/**
 * Privilege level constants
 * Centralized to avoid magic numbers throughout codebase
 */

export const PRIVILEGE = {
  PLAYER: 0,
  ADMIN: 1,
  GM: 2,
} as const;

export type PrivilegeLevel = typeof PRIVILEGE[keyof typeof PRIVILEGE];

// Helper function to check if user is GM or Admin
export function isStaff(privileges: number): boolean {
  return privileges === PRIVILEGE.ADMIN || privileges === PRIVILEGE.GM;
}

// Helper function to check if user is Admin
export function isAdmin(privileges: number): boolean {
  return privileges === PRIVILEGE.ADMIN;
}
