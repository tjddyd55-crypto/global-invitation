import crypto from 'node:crypto';

const EXPECTED_ISS = 'jci-korea';
const EXPECTED_AUD = 'global-invitation';
const REQUIRED_TEMPLATE_ID = 'ORGANIZATION_02_JCI';

export type JciLaunchPrefill = {
  groupName?: string;
  title?: string;
  startsAt?: string;
  endsAt?: string;
  place?: string;
  description?: string;
};

export type JciLaunchScope = 'invitation:create' | 'invitation:edit';

export type VerifiedJciLaunchClaims = {
  jti: string;
  groupId: string;
  invitationId: string;
  scope: JciLaunchScope;
  templateId: string;
  free: boolean;
  eventId: string | null;
  prefill: JciLaunchPrefill;
  sub: string;
};

export type JciLaunchJwtErrorCode =
  | 'MALFORMED'
  | 'INVALID_ALG'
  | 'SIGNATURE_MISMATCH'
  | 'INVALID_PAYLOAD'
  | 'EXPIRED'
  | 'ISS_MISMATCH'
  | 'AUD_MISMATCH'
  | 'CLAIM_MISSING'
  | 'TEMPLATE_MISMATCH'
  | 'FREE_MISMATCH'
  | 'SCOPE_INVALID';

export type VerifyJciLaunchJwtResult =
  | { ok: true; claims: VerifiedJciLaunchClaims }
  | { ok: false; code: JciLaunchJwtErrorCode };

function base64UrlDecode(input: string): Buffer {
  const pad = '='.repeat((4 - (input.length % 4)) % 4);
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(base64, 'base64');
}

function parseJsonBuffer(buf: Buffer): unknown {
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch {
    return null;
  }
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function readPrefill(value: unknown): JciLaunchPrefill {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const record = value as Record<string, unknown>;
  return {
    groupName: readString(record.groupName) ?? undefined,
    title: readString(record.title) ?? undefined,
    startsAt: readString(record.startsAt) ?? undefined,
    endsAt: readString(record.endsAt) ?? undefined,
    place: readString(record.place) ?? undefined,
    description: readString(record.description) ?? undefined,
  };
}

/**
 * HS256 launch JWT 검증 (jsonwebtoken 미사용).
 */
export function verifyJciLaunchJwt(token: string, secret: string): VerifyJciLaunchJwtResult {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, code: 'MALFORMED' };
  }
  const [headerPart, payloadPart, signaturePart] = parts;
  if (!headerPart || !payloadPart || !signaturePart) {
    return { ok: false, code: 'MALFORMED' };
  }

  const headerJson = parseJsonBuffer(base64UrlDecode(headerPart));
  if (!headerJson || typeof headerJson !== 'object' || Array.isArray(headerJson)) {
    return { ok: false, code: 'INVALID_PAYLOAD' };
  }
  if ((headerJson as { alg?: unknown }).alg !== 'HS256') {
    return { ok: false, code: 'INVALID_ALG' };
  }

  const signingInput = `${headerPart}.${payloadPart}`;
  const expectedSig = crypto.createHmac('sha256', secret).update(signingInput).digest();
  const actualSig = base64UrlDecode(signaturePart);
  if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
    return { ok: false, code: 'SIGNATURE_MISMATCH' };
  }

  const payloadJson = parseJsonBuffer(base64UrlDecode(payloadPart));
  if (!payloadJson || typeof payloadJson !== 'object' || Array.isArray(payloadJson)) {
    return { ok: false, code: 'INVALID_PAYLOAD' };
  }
  const payload = payloadJson as Record<string, unknown>;

  const iss = readString(payload.iss);
  if (iss !== EXPECTED_ISS) {
    return { ok: false, code: 'ISS_MISMATCH' };
  }
  const aud = readString(payload.aud);
  if (aud !== EXPECTED_AUD) {
    return { ok: false, code: 'AUD_MISMATCH' };
  }

  const exp = payload.exp;
  if (typeof exp !== 'number' || !Number.isFinite(exp)) {
    return { ok: false, code: 'CLAIM_MISSING' };
  }
  if (Date.now() >= exp * 1000) {
    return { ok: false, code: 'EXPIRED' };
  }

  const jti = readString(payload.jti);
  const groupId = readString(payload.groupId);
  const invitationId = readString(payload.invitationId);
  const scopeRaw = readString(payload.scope);
  const templateId = readString(payload.templateId);
  const sub = readString(payload.sub);

  if (!jti || !groupId || !invitationId || !scopeRaw || !templateId || !sub) {
    return { ok: false, code: 'CLAIM_MISSING' };
  }
  if (templateId !== REQUIRED_TEMPLATE_ID) {
    return { ok: false, code: 'TEMPLATE_MISMATCH' };
  }
  if (payload.free !== true) {
    return { ok: false, code: 'FREE_MISMATCH' };
  }
  if (scopeRaw !== 'invitation:create' && scopeRaw !== 'invitation:edit') {
    return { ok: false, code: 'SCOPE_INVALID' };
  }

  const eventIdRaw = payload.eventId;
  const eventId =
    eventIdRaw === null || eventIdRaw === undefined
      ? null
      : readString(eventIdRaw);

  return {
    ok: true,
    claims: {
      jti,
      groupId,
      invitationId,
      scope: scopeRaw,
      templateId,
      free: true,
      eventId,
      prefill: readPrefill(payload.prefill),
      sub,
    },
  };
}

/** 테스트 전용 — HS256 서명 */
export function signJciLaunchJwtForTest(
  payload: Record<string, unknown>,
  secret: string
): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const headerPart = encode(header);
  const payloadPart = encode(payload);
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${headerPart}.${payloadPart}`)
    .digest('base64url');
  return `${headerPart}.${payloadPart}.${sig}`;
}