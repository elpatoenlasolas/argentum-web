import { vars } from './vars';

type TimerEntry = { interval: ReturnType<typeof setInterval>; timeout: ReturnType<typeof setTimeout> };

export function startSalirTimer(
  wsId: string,
  onTick: (remainingSeconds: number) => void,
  onFinish: () => void,
  totalSeconds = 10,
) {
  if (!(vars as any).salirTimers) (vars as any).salirTimers = {};
  if ((vars as any).salirTimers[wsId]) return;
  let rem = totalSeconds;
  onTick(rem);
  const interval = setInterval(() => {
    rem -= 1;
    if (rem > 0) onTick(rem);
  }, 1000);
  const timeout = setTimeout(() => {
    if (!(vars as any).salirTimers[wsId]) return;
    delete (vars as any).salirTimers[wsId];
    try { onFinish(); } catch (e) { /* swallow */ }
  }, totalSeconds * 1000);
  (vars as any).salirTimers[wsId] = { interval, timeout } as TimerEntry;
}

export function cancelSalirTimer(wsId: string): boolean {
  const timers = (vars as any).salirTimers as Record<string, TimerEntry> | undefined;
  if (timers && timers[wsId]) {
    try { clearInterval(timers[wsId].interval); } catch {}
    try { clearTimeout(timers[wsId].timeout); } catch {}
    delete timers[wsId];
    return true;
  }
  return false;
}

export function hasSalirTimer(wsId: string): boolean {
  return !!((vars as any).salirTimers && (vars as any).salirTimers[wsId]);
}

/**
 * Clear all known timers associated with a user/ws id.
 * This cancels the centralized logout timer and clears common per-character timers.
 */
export function clearAllUserTimers(wsId: string): void {
  try {
    // Cancel /salir centralized timer
    try { cancelSalirTimer(wsId); } catch (e) { /* swallow */ }

    // Clear timers stored on the personaje object (buffs, dialog, hit timers...)
    const p = (vars as any).personajes?.[wsId];
    if (!p) return;
    const maybeClear = (t: unknown) => {
      try {
        if (!t) return;
        // Node's Timeout or numeric id (browsers) — use clearTimeout/clearInterval defensively
        clearTimeout(t as unknown as number);
        clearInterval(t as unknown as number);
      } catch (_e) { }
    };

    maybeClear(p.dialogTimer);
    maybeClear(p.hitTimer);
    maybeClear(p.hitSpell);
    maybeClear(p.hitUseItem);
    maybeClear(p.cooldownFuerza);
    maybeClear(p.cooldownAgilidad);
    maybeClear(p.buffFuerzaTimer);
    maybeClear(p.buffAgilidadTimer);
    // Nullify flags/handles so callers don't attempt reuse
    p.dialogTimer = 0; p.hitTimer = 0; p.hitSpell = 0; p.hitUseItem = 0;
    p.cooldownFuerza = 0; p.cooldownAgilidad = 0;
    p.buffFuerzaTimer = undefined; p.buffAgilidadTimer = undefined;
  } catch (err) { /* swallow errors during cleanup */ }
}
