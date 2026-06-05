/**
 * WebSocket packet rate limiting to prevent flooding attacks
 */

interface RateLimitEntry {
  count: number;
  resetTime: number;
  lastWarning?: number;
}

const rateLimitMap = new Map<string, RateLimitEntry>();

// Configuration
const MAX_PACKETS_PER_SECOND = 50;
const WINDOW_MS = 1000;
const BAN_THRESHOLD = 200; // Packets per second that triggers temp ban
const BAN_DURATION_MS = 60000; // 1 minute ban

// Cleanup old entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitMap.entries()) {
    if (now > entry.resetTime + 60000) {
      rateLimitMap.delete(key);
    }
  }
}, 300000);

export function checkPacketRateLimit(clientId: string): { allowed: boolean; shouldBan: boolean } {
  const now = Date.now();
  let entry = rateLimitMap.get(clientId);

  if (!entry || now > entry.resetTime) {
    // Reset or create new entry
    entry = { count: 1, resetTime: now + WINDOW_MS };
    rateLimitMap.set(clientId, entry);
    return { allowed: true, shouldBan: false };
  }

  entry.count++;

  // Check if client should be banned (extreme flooding)
  if (entry.count > BAN_THRESHOLD) {
    console.warn(`[WS-SECURITY] Client ${clientId} exceeded ban threshold (${entry.count} packets/sec)`);
    return { allowed: false, shouldBan: true };
  }

  // Check if client exceeded normal limit
  if (entry.count > MAX_PACKETS_PER_SECOND) {
    // Log warning once per window
    if (!entry.lastWarning || now - entry.lastWarning > 5000) {
      console.warn(`[WS-SECURITY] Client ${clientId} rate limited (${entry.count} packets/sec)`);
      entry.lastWarning = now;
    }
    return { allowed: false, shouldBan: false };
  }

  return { allowed: true, shouldBan: false };
}

// Track banned clients
const bannedClients = new Map<string, number>();

export function banClient(clientId: string): void {
  bannedClients.set(clientId, Date.now() + BAN_DURATION_MS);
  console.warn(`[WS-SECURITY] Client ${clientId} temporarily banned for ${BAN_DURATION_MS / 1000}s`);
}

export function isClientBanned(clientId: string): boolean {
  const banExpiry = bannedClients.get(clientId);
  if (!banExpiry) return false;

  if (Date.now() > banExpiry) {
    bannedClients.delete(clientId);
    return false;
  }

  return true;
}
