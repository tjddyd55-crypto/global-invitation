import crypto from 'node:crypto';
import { InvitationStatus, type Prisma } from '@prisma/client';
import prisma from '../prisma';
import { createToken, getSessionExpiry } from '../auth';
import { parseCreateInvitationLocale, stripLegacyDataJsonLocale } from '../invitationLocale';
import { applyVisualTemplateToDataJson } from '../../invitation/visualTemplate';
import { assertVisualTemplateSelectable } from '../visualTemplates/catalogService';
import { generateSlug } from '../../utils/slug';
import type { JciLaunchPrefill, JciLaunchScope } from './jciLaunchJwt';
import { applyJciPrefillToInvitationFields } from './jciOrganizationCreateData';
import type { JciPartnerRuntimeConfig } from './jciPartnerConfig';

export type JciConsumeSuccessBody = {
  jciUserId: string;
  groupId: string;
  eventId: string | null;
  invitationId: string;
  scope: JciLaunchScope;
  templateId: string;
  free: true;
  prefill: JciLaunchPrefill;
};

export async function isJciPartnerFreeInvitation(invitationId: string): Promise<boolean> {
  const row = await prisma.jciPartnerInvitation.findUnique({
    where: { giInvitationId: invitationId },
    select: { giInvitationId: true },
  });
  return Boolean(row);
}

export function normalizeJciPartnerUsername(groupId: string): string {
  const safe = groupId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  const prefix = 'jci_partner_';
  let suffix = safe || crypto.createHash('sha256').update(groupId).digest('hex').slice(0, 8);
  let username = `${prefix}${suffix}`;
  if (username.length > 30) {
    const hash = crypto.createHash('sha256').update(groupId).digest('hex').slice(0, 30 - prefix.length);
    username = `${prefix}${hash}`;
  }
  return username;
}

export async function consumeJciLaunchToken(
  config: JciPartnerRuntimeConfig,
  token: string
): Promise<{ ok: true; body: JciConsumeSuccessBody } | { ok: false; status: number }> {
  const base = config.apiBaseUrl.replace(/\/$/, '');
  const url = `${base}/api/integrations/global-invitation/launch/consume`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-gi-partner-secret': config.launchSecret,
      },
      body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(5_000),
    });
    if (response.status !== 200) {
      return { ok: false, status: response.status === 401 ? 401 : 502 };
    }
    const body = (await response.json()) as JciConsumeSuccessBody;
    if (
      !body ||
      body.free !== true ||
      body.templateId !== 'ORGANIZATION_02_JCI' ||
      typeof body.invitationId !== 'string' ||
      typeof body.groupId !== 'string'
    ) {
      return { ok: false, status: 502 };
    }
    return { ok: true, body };
  } catch {
    return { ok: false, status: 502 };
  }
}

export async function upsertJciPartnerUserId(groupId: string): Promise<string> {
  const existing = await prisma.jciPartnerGroup.findUnique({
    where: { groupId },
    select: { userId: true },
  });
  if (existing) {
    return existing.userId;
  }

  const username = normalizeJciPartnerUsername(groupId);
  const user = await prisma.user.upsert({
    where: { username },
    update: {},
    create: {
      username,
      email: null,
      passwordHash: null,
    },
    select: { id: true },
  });

  await prisma.jciPartnerGroup.create({
    data: {
      groupId,
      userId: user.id,
    },
  });

  return user.id;
}

export async function createPartnerAuthSession(userId: string): Promise<string> {
  const sessionToken = createToken();
  await prisma.authSession.create({
    data: {
      token: sessionToken,
      userId,
      expiresAt: getSessionExpiry(),
    },
  });
  return sessionToken;
}

async function createJciPartnerInvitationRecord(params: {
  userId: string;
  prefill: JciLaunchPrefill;
  visualTemplateVersionId: string | null;
}) {
  const locale = parseCreateInvitationLocale('ko-KR');
  if (!locale.ok) {
    throw new Error('INVALID_LOCALE');
  }

  const prefillFields = applyJciPrefillToInvitationFields(params.prefill);
  const dataWithVisual = applyVisualTemplateToDataJson(
    prefillFields.dataPatch as Record<string, unknown>,
    'ORGANIZATION',
    'ORGANIZATION_02_JCI'
  );
  const dataWithConcept = stripLegacyDataJsonLocale({
    ...dataWithVisual,
    templateType: 'FULL',
    conceptType: 'ORGANIZATION',
  }) as Prisma.InputJsonValue;

  return prisma.invitation.create({
    data: {
      id: crypto.randomUUID(),
      slug: generateSlug(),
      ownerType: 'USER',
      ownerId: params.userId,
      createdBy: params.userId,
      status: InvitationStatus.DRAFT,
      isPublished: false,
      isPaid: false,
      canShare: false,
      templateKey: 'invitation_full',
      templateId: null,
      visualTemplateVersionId: params.visualTemplateVersionId,
      data: dataWithConcept,
      dataJson: dataWithConcept,
      title: prefillFields.title,
      eventDate: prefillFields.eventDate,
      locationText: prefillFields.locationText,
      message: prefillFields.message,
      countryCode: 'GLOBAL',
      language: locale.locale,
      userId: params.userId,
      guestToken: null,
    },
    select: {
      id: true,
      slug: true,
    },
  });
}

export async function resolveJciPartnerEditorInvitation(input: {
  scope: JciLaunchScope;
  groupId: string;
  jciInvitationId: string;
  eventId: string | null;
  prefill: JciLaunchPrefill;
  userId: string;
}): Promise<
  | { ok: true; invitationId: string; slug: string; created: boolean }
  | { ok: false; code: 'GROUP_MISMATCH' | 'CREATE_FAILED' }
> {
  const mapping = await prisma.jciPartnerInvitation.findUnique({
    where: { jciInvitationId: input.jciInvitationId },
  });

  const shouldCreate =
    input.scope === 'invitation:create' || !mapping;

  if (!shouldCreate && mapping) {
    if (mapping.groupId !== input.groupId) {
      return { ok: false, code: 'GROUP_MISMATCH' };
    }
    const existing = await prisma.invitation.findFirst({
      where: { id: mapping.giInvitationId, isDeleted: false },
      select: { id: true, slug: true },
    });
    if (!existing) {
      return { ok: false, code: 'CREATE_FAILED' };
    }
    return { ok: true, invitationId: existing.id, slug: existing.slug, created: false };
  }

  const selectable = await assertVisualTemplateSelectable({
    templateKey: 'ORGANIZATION_02_JCI',
    concept: 'ORGANIZATION',
  });
  if (!selectable.ok) {
    return { ok: false, code: 'CREATE_FAILED' };
  }

  const created = await createJciPartnerInvitationRecord({
    userId: input.userId,
    prefill: input.prefill,
    visualTemplateVersionId: selectable.versionId,
  });

  await prisma.jciPartnerInvitation.upsert({
    where: { jciInvitationId: input.jciInvitationId },
    create: {
      giInvitationId: created.id,
      jciInvitationId: input.jciInvitationId,
      groupId: input.groupId,
      eventId: input.eventId,
    },
    update: {
      giInvitationId: created.id,
      groupId: input.groupId,
      eventId: input.eventId,
    },
  });

  return {
    ok: true,
    invitationId: created.id,
    slug: created.slug,
    created: true,
  };
}