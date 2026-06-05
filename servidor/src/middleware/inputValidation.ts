/**
 * Input validation and sanitization utilities
 */

// Sanitize string input to prevent injection attacks
export function sanitizeString(input: unknown, maxLength = 100): string {
  if (typeof input !== 'string') return '';
  return input
    .trim()
    .slice(0, maxLength)
    .replace(/[<>'"]/g, ''); // Remove potential XSS characters
}

// Validate and parse integer with bounds
export function parseIntSafe(input: unknown, min: number, max: number): number | null {
  const num = Number(input);
  if (!Number.isInteger(num) || num < min || num > max) {
    return null;
  }
  return num;
}

// Validate character name
export function validateCharacterName(name: unknown): { valid: boolean; error?: string } {
  if (typeof name !== 'string') {
    return { valid: false, error: 'El nombre debe ser texto.' };
  }

  const trimmed = name.trim();

  if (trimmed.length < 3) {
    return { valid: false, error: 'El nombre debe tener al menos 3 caracteres.' };
  }

  if (trimmed.length > 20) {
    return { valid: false, error: 'El nombre no puede tener más de 20 caracteres.' };
  }

  // Only allow alphanumeric and basic characters
  if (!/^[a-zA-Z0-9áéíóúñÁÉÍÓÚÑ\s]+$/.test(trimmed)) {
    return { valid: false, error: 'El nombre contiene caracteres inválidos.' };
  }

  return { valid: true };
}

// Validate email format
export function validateEmail(email: unknown): boolean {
  if (typeof email !== 'string') return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email) && email.length <= 100;
}

// Validate password strength
export function validatePassword(password: unknown): { valid: boolean; error?: string } {
  if (typeof password !== 'string') {
    return { valid: false, error: 'La contraseña debe ser texto.' };
  }

  if (password.length < 6) {
    return { valid: false, error: 'La contraseña debe tener al menos 6 caracteres.' };
  }

  if (password.length > 100) {
    return { valid: false, error: 'La contraseña es demasiado larga.' };
  }

  return { valid: true };
}
