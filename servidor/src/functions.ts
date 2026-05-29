/**
 * functions.ts — Utilidades del servidor
 * Migrado desde functions.js
 */

const NODE_ENV = process.env.NODE_ENV;

const configDev  = { url: 'http://localhost:3000/api' };
const configProd = { url: 'https://webao.vercel.app/api' };

export function jsonEncode(data: unknown): string {
  return JSON.stringify(data);
}

export function jsonDecode<T = unknown>(data: string): T {
  return JSON.parse(data) as T;
}

export function safeParseNumber(value: unknown, fallback = 0): number {
  if (value === null || typeof value === 'undefined') return fallback;
  if (typeof value === 'number' && Number.isFinite(value)) return value as number;
  try {
    if (typeof value === 'string') {
      // Try plain number parse
      const n = Number(value);
      if (!Number.isNaN(n)) return n;
      // Try JSON parse in case value is a JSON-encoded number
      try {
        const parsed = JSON.parse(value);
        if (typeof parsed === 'number' && Number.isFinite(parsed)) return parsed;
      } catch (_e) { /* ignore */ }
    }
  } catch (_err) { /* ignore */ }
  return fallback;
}

export function dumpError(err: unknown): void {
  if (err && typeof err === 'object') {
    const e = err as { message?: string; stack?: string };
    if (e.message) console.log('\nMessage: ' + e.message);
    if (e.stack)   { console.log('\nStacktrace:\n===================='); console.log(e.stack); }
  } else {
    console.log('dumpError :: argument is not an object');
  }
}

export function randomIntFromInterval(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1) + min);
}

export function sign(x: number): -1 | 0 | 1 {
  return x > 0 ? 1 : x < 0 ? -1 : 0;
}

export function dateFormat(date: Date, fstr: string, utc = false): string {
  const prefix = utc ? 'getUTC' : 'get';
  return fstr.replace(/%[YmdHMS]/g, (m) => {
    let val: number;
    switch (m) {
      case '%Y': return String((date as unknown as Record<string, () => number>)[prefix + 'FullYear']());
      case '%m': val = 1 + (date as unknown as Record<string, () => number>)[prefix + 'Month'](); break;
      case '%d': val = (date as unknown as Record<string, () => number>)[prefix + 'Date'](); break;
      case '%H': val = (date as unknown as Record<string, () => number>)[prefix + 'Hours'](); break;
      case '%M': val = (date as unknown as Record<string, () => number>)[prefix + 'Minutes'](); break;
      case '%S': val = (date as unknown as Record<string, () => number>)[prefix + 'Seconds'](); break;
      default: return m.slice(1);
    }
    return ('0' + val).slice(-2);
  });
}

export function sendTelegramMessage(_message: string): void {
  // Deshabilitado — ver functions.js original para implementación
}

export async function fetchUrl(url: string, options: RequestInit = {}): Promise<unknown> {
  const { default: fetch } = await import('node-fetch');
  const base = NODE_ENV !== 'development' ? configProd.url : configDev.url;
  const response = await fetch(base + url, options as Parameters<typeof fetch>[1]);
  return response.json();
}
