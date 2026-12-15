import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { getJciPartnerRuntimeConfig } from './jciPartnerConfig';

function timingSafeEqualSecret(left: string, right: string): boolean {
  const leftBuf = Buffer.from(left, 'utf8');
  const rightBuf = Buffer.from(right, 'utf8');
  if (leftBuf.length !== rightBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(leftBuf, rightBuf);
}

export function readJciPartnerSecretHeader(req: Request): string {
  const raw = req.headers['x-gi-partner-secret'];
  if (typeof raw === 'string') {
    return raw.trim();
  }
  if (Array.isArray(raw) && raw[0]) {
    return raw[0].trim();
  }
  return '';
}

export function isJciPartnerServerAuthorized(req: Request): boolean {
  const runtime = getJciPartnerRuntimeConfig();
  if (!runtime) {
    return false;
  }
  const provided = readJciPartnerSecretHeader(req);
  if (!provided) {
    return false;
  }
  return timingSafeEqualSecret(provided, runtime.launchSecret);
}

export function requireJciPartnerServerSecret(req: Request, res: Response, next: NextFunction): void {
  if (!getJciPartnerRuntimeConfig()) {
    res.status(503).json({ error: 'JCI_PARTNER_DISABLED' });
    return;
  }
  if (!isJciPartnerServerAuthorized(req)) {
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }
  next();
}