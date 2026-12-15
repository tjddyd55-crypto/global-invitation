import { Router } from 'express';
import prisma from '../lib/prisma';
import { getAuthUser, setAuthSessionCookie } from '../lib/auth';
import { getJciPartnerRuntimeConfig } from '../lib/partner/jciPartnerConfig';
import { verifyJciLaunchJwt } from '../lib/partner/jciLaunchJwt';
import {
  consumeJciLaunchToken,
  createPartnerAuthSession,
  isJciPartnerFreeInvitation,
  resolveJciPartnerEditorInvitation,
  upsertJciPartnerUserId,
} from '../lib/partner/jciPartnerService';

const router = Router();

function normalizeText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

router.post('/launch', async (req, res) => {
  const runtime = getJciPartnerRuntimeConfig();
  if (!runtime) {
    return res.status(503).json({ error: 'JCI_PARTNER_DISABLED' });
  }

  const token = normalizeText(req.body?.token);
  if (!token) {
    return res.status(401).json({ error: 'GI_LAUNCH_INVALID' });
  }

  const verified = verifyJciLaunchJwt(token, runtime.launchSecret);
  if (!verified.ok) {
    return res.status(401).json({ error: 'GI_LAUNCH_INVALID' });
  }

  const consumed = await consumeJciLaunchToken(runtime, token);
  if (!consumed.ok) {
    const status = consumed.status === 401 ? 401 : 502;
    return res.status(status).json({
      error: status === 401 ? 'GI_LAUNCH_INVALID' : 'JCI_CONSUME_FAILED',
    });
  }

  const body = consumed.body;
  if (
    body.groupId !== verified.claims.groupId ||
    body.invitationId !== verified.claims.invitationId ||
    body.scope !== verified.claims.scope
  ) {
    return res.status(401).json({ error: 'GI_LAUNCH_INVALID' });
  }

  try {
    const userId = await upsertJciPartnerUserId(body.groupId);
    const sessionToken = await createPartnerAuthSession(userId);
    setAuthSessionCookie(res, sessionToken);

    const editor = await resolveJciPartnerEditorInvitation({
      scope: body.scope,
      groupId: body.groupId,
      jciInvitationId: body.invitationId,
      eventId: body.eventId,
      prefill: body.prefill ?? verified.claims.prefill,
      userId,
    });

    if (!editor.ok) {
      if (editor.code === 'GROUP_MISMATCH') {
        return res.status(403).json({ error: 'JCI_GROUP_MISMATCH' });
      }
      return res.status(503).json({ error: 'JCI_INVITATION_CREATE_FAILED' });
    }

    return res.status(200).json({
      editorPath: `/editor/${editor.slug}`,
      invitationId: editor.invitationId,
      slug: editor.slug,
      free: true,
    });
  } catch (error) {
    console.error('[partner/jci] launch failed', {
      code: error instanceof Error ? error.message : 'UNKNOWN',
    });
    return res.status(503).json({ error: 'JCI_LAUNCH_FAILED' });
  }
});

router.get('/status/:invitationId', async (req, res) => {
  const runtime = getJciPartnerRuntimeConfig();
  if (!runtime) {
    return res.status(503).json({ error: 'JCI_PARTNER_DISABLED' });
  }

  const invitationId = normalizeText(req.params.invitationId);
  if (!invitationId) {
    return res.status(400).json({ error: 'INVITATION_ID_REQUIRED' });
  }

  const user = await getAuthUser(req);
  if (!user) {
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }

  const invitation = await prisma.invitation.findFirst({
    where: { id: invitationId, isDeleted: false, userId: user.id },
    select: { id: true },
  });
  if (!invitation) {
    return res.status(404).json({ error: 'NOT_FOUND' });
  }

  const partnerFree = await isJciPartnerFreeInvitation(invitation.id);
  return res.status(200).json({ partnerFree });
});

export default router;