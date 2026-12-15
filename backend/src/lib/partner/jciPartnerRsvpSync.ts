import prisma from '../prisma';
import {
  hashJciRecipientToken,
  isJciRecipientTokenActive,
  normalizeRecipientTokenInput,
} from './jciRecipientToken';
import { dispatchJciPartnerRsvpWebhook } from './jciPartnerRsvpWebhook';

type RsvpPartnerSyncInput = {
  giInvitationId: string;
  rsvpId: string;
  attendance: string;
  guestCount: number;
  recipientToken: unknown;
};

async function findActiveRecipientForInvitation(token: string, giInvitationId: string) {
  const tokenHash = hashJciRecipientToken(token);
  const row = await prisma.jciPartnerRecipient.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      giInvitationId: true,
      recipientRef: true,
      revokedAt: true,
      expiresAt: true,
    },
  });
  if (!row || row.giInvitationId !== giInvitationId) {
    return null;
  }
  if (!isJciRecipientTokenActive(row)) {
    return null;
  }
  return row;
}

export async function syncJciPartnerRsvpAfterWrite(input: RsvpPartnerSyncInput): Promise<void> {
  const mapping = await prisma.jciPartnerInvitation.findUnique({
    where: { giInvitationId: input.giInvitationId },
    select: {
      giInvitationId: true,
      jciInvitationId: true,
      groupId: true,
      eventId: true,
    },
  });
  if (!mapping) {
    return;
  }

  const token = normalizeRecipientTokenInput(input.recipientToken);
  const existingLink = await prisma.jciPartnerRsvpLink.findUnique({
    where: { rsvpId: input.rsvpId },
    select: { recipientId: true, source: true, revision: true },
  });

  let recipientId: string | null = existingLink?.recipientId ?? null;
  let recipientRef: string | null = null;
  let source: 'recipient' | 'public' =
    existingLink?.source === 'recipient' ? 'recipient' : 'public';

  if (token) {
    const recipient = await findActiveRecipientForInvitation(token, input.giInvitationId);
    if (recipient) {
      recipientId = recipient.id;
      recipientRef = recipient.recipientRef;
      source = 'recipient';
      await prisma.jciPartnerRecipient.update({
        where: { id: recipient.id },
        data: { respondedRsvpId: input.rsvpId },
      });
    }
  } else if (recipientId) {
    const recipient = await prisma.jciPartnerRecipient.findUnique({
      where: { id: recipientId },
      select: { recipientRef: true },
    });
    recipientRef = recipient?.recipientRef ?? null;
  }

  const revision = existingLink ? existingLink.revision + 1 : 1;
  const link = await prisma.jciPartnerRsvpLink.upsert({
    where: { rsvpId: input.rsvpId },
    create: {
      rsvpId: input.rsvpId,
      recipientId,
      revision: 1,
      source,
    },
    update: {
      recipientId,
      revision,
      source,
    },
    select: { revision: true, updatedAt: true },
  });

  if (!recipientRef && recipientId) {
    const recipient = await prisma.jciPartnerRecipient.findUnique({
      where: { id: recipientId },
      select: { recipientRef: true },
    });
    recipientRef = recipient?.recipientRef ?? null;
  }

  dispatchJciPartnerRsvpWebhook({
    idempotencyKey: `${input.rsvpId}:${link.revision}`,
    rsvpId: input.rsvpId,
    revision: link.revision,
    jciInvitationId: mapping.jciInvitationId,
    giInvitationId: mapping.giInvitationId,
    groupId: mapping.groupId,
    eventId: mapping.eventId,
    recipientId,
    recipientRef,
    attendance: input.attendance,
    guestCount: input.guestCount,
    occurredAt: link.updatedAt.toISOString(),
    source,
  });
}