import crypto from 'node:crypto';

const TOKEN_BYTES = 32;

export function hashJciRecipientToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function generateJciRecipientToken(): string {
  return crypto.randomBytes(TOKEN_BYTES).toString('base64url');
}

export function isJciRecipientTokenActive(input: {
  revokedAt: Date | null;
  expiresAt: Date | null;
  now?: Date;
}): boolean {
  if (input.revokedAt) {
    return false;
  }
  const now = input.now ?? new Date();
  if (input.expiresAt && input.expiresAt.getTime() <= now.getTime()) {
    return false;
  }
  return true;
}

export function normalizeRecipientTokenInput(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}