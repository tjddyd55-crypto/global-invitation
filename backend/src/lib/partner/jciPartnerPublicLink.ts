import prisma from '../prisma';

export type JciPartnerPublicLink = {
  jciInvitationId: string;
  giInvitationId: string;
  published: boolean;
  shareSlug: string | null;
  sharePath: string | null;
};

/// STEP14: member가 launch로 만든 초대장의 GI 공개 링크(/i/{shareSlug})를 조회한다. 읽기 전용.
export async function getJciPartnerInvitationPublicLink(jciInvitationId: string): Promise<JciPartnerPublicLink | null> {
  const mapping = await prisma.jciPartnerInvitation.findUnique({
    where: { jciInvitationId },
    select: { giInvitationId: true },
  });
  if (!mapping) return null;
  const invitation = await prisma.invitation.findFirst({
    where: { id: mapping.giInvitationId, isDeleted: false },
    select: { shareSlug: true, isPublished: true },
  });
  if (!invitation) return null;
  const shareSlug = invitation.isPublished ? invitation.shareSlug : null;
  return {
    jciInvitationId,
    giInvitationId: mapping.giInvitationId,
    published: Boolean(invitation.isPublished && invitation.shareSlug),
    shareSlug,
    sharePath: shareSlug ? `/i/${encodeURIComponent(shareSlug)}` : null,
  };
}
