import { getJciPartnerRuntimeConfig } from './jciPartnerConfig';
import { signJciPartnerWebhookBody } from './jciWebhookSignature';

export type JciRsvpWebhookPayload = {
  idempotencyKey: string;
  rsvpId: string;
  revision: number;
  jciInvitationId: string;
  giInvitationId: string;
  groupId: string;
  eventId: string | null;
  recipientId: string | null;
  recipientRef: string | null;
  attendance: string;
  guestCount: number;
  occurredAt: string;
  source: 'recipient' | 'public';
};

const WEBHOOK_TIMEOUT_MS = 5_000;

async function postWebhookOnce(
  url: string,
  secret: string,
  rawBody: string
): Promise<{ ok: boolean; status: number }> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-gi-partner-secret': secret,
        'x-gi-signature': signJciPartnerWebhookBody(rawBody, secret),
      },
      body: rawBody,
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    return { ok: response.ok || response.status === 404, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

export function dispatchJciPartnerRsvpWebhook(payload: JciRsvpWebhookPayload): void {
  const runtime = getJciPartnerRuntimeConfig();
  if (!runtime) {
    return;
  }

  const base = runtime.apiBaseUrl.replace(/\/$/, '');
  const url = `${base}/api/integrations/global-invitation/rsvp-events`;
  const rawBody = JSON.stringify(payload);

  void (async () => {
    const first = await postWebhookOnce(url, runtime.launchSecret, rawBody);
    if (first.ok) {
      return;
    }
    const second = await postWebhookOnce(url, runtime.launchSecret, rawBody);
    if (!second.ok) {
      console.warn('[partner/jci] rsvp webhook delivery failed', {
        rsvpId: payload.rsvpId,
        revision: payload.revision,
        status: second.status,
      });
    }
  })();
}