import { JciPartnerRecipientKind } from '@prisma/client';
import prisma from '../prisma';
import {
  generateJciRecipientToken,
  hashJciRecipientToken,
  isJciRecipientTokenActive,
} from './jciRecipientToken';

const MAX_RECIPIENTS_PER_REQUEST = 500;
const MAX_RECIPIENT_REF_LENGTH = 200;

export type CreateRecipientsItemInput = {
  recipientRef: string;
  kind: JciPartnerRecipientKind;
  expiresAt: Date | null;
};

export type CreateRecipientsResultItem = {
  recipientRef: string;
  recipientId: string;
  token: string | null;
  existing: boolean;
};

function normalizeRecipientRef(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_RECIPIENT_REF_LENGTH) {
    return null;
  }
  return trimmed;
}

export function parseCreateRecipientsBody(body: unknown): CreateRecipientsItemInput[] | 'INVALID' {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'INVALID';
  }
  const recipients = (body as { recipients?: unknown }).recipients;
  if (!Array.isArray(recipients) || recipients.length === 0) {
    return 'INVALID';
  }
  if (recipients.length > MAX_RECIPIENTS_PER_REQUEST) {
    return 'INVALID';
  }

  const parsed: CreateRecipientsItemInput[] = [];
  for (const item of recipients) {
    if (!item || typeof item !== 'object') {
      return 'INVALID';
    }
    const row = item as { recipientRef?: unknown; kind?: unknown; expiresAt?: unknown };
    const recipientRef = normalizeRecipientRef(row.recipientRef);
    if (!recipientRef) {
      return 'INVALID';
    }
      let kind: JciPartnerRecipientKind | null = null;
    if (row.kind === 'MEMBER') {
      kind = JciPartnerRecipientKind.MEMBER;
    } else if (row.kind === 'EXTERNAL') {
      kind = JciPartnerRecipientKind.EXTERNAL;
    }
    if (!kind) {
      return 'INVALID';
    }
    let expiresAt: Date | null = null;
    if (row.expiresAt !== undefined && row.expiresAt !== null) {
      if (typeof row.expiresAt !== 'string') {
        return 'INVALID';
      }
      const parsedDate = new Date(row.expiresAt);
      if (Number.isNaN(parsedDate.getTime())) {
        return 'INVALID';
      }
      expiresAt = parsedDate;
    }
    parsed.push({ recipientRef, kind, expiresAt });
  }
  return parsed;
}

export async function createJciPartnerRecipients(input: {
  jciInvitationId: string;
  giInvitationId: string;
  groupId: string;
  items: CreateRecipientsItemInput[];
  reissue: boolean;
}): Promise<CreateRecipientsResultItem[]> {
  const results: CreateRecipientsResultItem[] = [];

  for (const item of input.items) {
    const existing = await prisma.jciPartnerRecipient.findUnique({
      where: {
        giInvitationId_recipientRef: {
          giInvitationId: input.giInvitationId,
          recipientRef: item.recipientRef,
        },
      },
    });

    if (existing && !input.reissue) {
      results.push({
        recipientRef: item.recipientRef,
        recipientId: existing.id,
        token: null,
        existing: true,
      });
      continue;
    }

    const token = generateJciRecipientToken();
    const tokenHash = hashJciRecipientToken(token);

    if (existing && input.reissue) {
      const updated = await prisma.jciPartnerRecipient.update({
        where: { id: existing.id },
        data: {
          tokenHash,
          kind: item.kind,
          expiresAt: item.expiresAt,
          revokedAt: null,
        },
        select: { id: true },
      });
      results.push({
        recipientRef: item.recipientRef,
        recipientId: updated.id,
        token,
        existing: true,
      });
      continue;
    }

    const created = await prisma.jciPartnerRecipient.create({
      data: {
        giInvitationId: input.giInvitationId,
        jciInvitationId: input.jciInvitationId,
        groupId: input.groupId,
        recipientRef: item.recipientRef,
        kind: item.kind,
        tokenHash,
        expiresAt: item.expiresAt,
      },
      select: { id: true },
    });
    results.push({
      recipientRef: item.recipientRef,
      recipientId: created.id,
      token,
      existing: false,
    });
  }

  return results;
}

export async function getJciPartnerInvitationRsvps(jciInvitationId: string) {
  const mapping = await prisma.jciPartnerInvitation.findUnique({
    where: { jciInvitationId },
    select: { giInvitationId: true },
  });
  if (!mapping) {
    return null;
  }

  const [rsvps, links, recipients] = await Promise.all([
    prisma.rSVP.findMany({
      where: { invitationId: mapping.giInvitationId },
      select: {
        id: true,
        attendance: true,
        guestCount: true,
        createdAt: true,
      },
    }),
    prisma.jciPartnerRsvpLink.findMany({
      where: {
        rsvp: { invitationId: mapping.giInvitationId },
      },
      select: {
        rsvpId: true,
        recipientId: true,
        revision: true,
        source: true,
        updatedAt: true,
      },
    }),
    prisma.jciPartnerRecipient.findMany({
      where: { giInvitationId: mapping.giInvitationId },
      select: { id: true, recipientRef: true },
    }),
  ]);

  const linkByRsvp = new Map(links.map((link) => [link.rsvpId, link]));
  const refByRecipientId = new Map(recipients.map((r) => [r.id, r.recipientRef]));

  let yes = 0;
  let no = 0;
  let maybe = 0;
  let invitedResponded = 0;
  let publicResponded = 0;

  const items = rsvps.map((rsvp) => {
    const link = linkByRsvp.get(rsvp.id);
    const recipientId = link?.recipientId ?? null;
    const recipientRef = recipientId ? refByRecipientId.get(recipientId) ?? null : null;
    const source = link?.source;

    if (rsvp.attendance === 'yes') yes += 1;
    else if (rsvp.attendance === 'no') no += 1;
    else if (rsvp.attendance === 'maybe') maybe += 1;

    if (source === 'recipient' || recipientId) {
      invitedResponded += 1;
    } else {
      publicResponded += 1;
    }

    return {
      rsvpId: rsvp.id,
      recipientId,
      recipientRef,
      attendance: rsvp.attendance,
      guestCount: rsvp.guestCount,
      revision: link?.revision ?? 0,
      updatedAt: (link?.updatedAt ?? rsvp.createdAt).toISOString(),
    };
  });

  return {
    items,
    summary: { yes, no, maybe, invitedResponded, publicResponded },
  };
}

export async function revokeJciPartnerRecipient(recipientId: string): Promise<boolean> {
  const row = await prisma.jciPartnerRecipient.findUnique({
    where: { id: recipientId },
    select: { id: true, revokedAt: true },
  });
  if (!row) {
    return false;
  }
  if (!row.revokedAt) {
    await prisma.jciPartnerRecipient.update({
      where: { id: recipientId },
      data: { revokedAt: new Date() },
    });
  }
  return true;
}

export async function getJciPartnerGroupStorage(groupId: string) {
  const group = await prisma.jciPartnerGroup.findUnique({
    where: { groupId },
    select: { userId: true },
  });
  if (!group) {
    return null;
  }

  const aggregate = await prisma.mediaFile.aggregate({
    where: {
      ownerId: group.userId,
      deletedAt: null,
    },
    _sum: { fileSize: true },
    _count: { id: true },
  });

  return {
    groupId,
    bytes: aggregate._sum.fileSize ?? 0,
    fileCount: aggregate._count.id,
    reportedAt: new Date().toISOString(),
  };
}