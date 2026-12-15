import assert from 'node:assert/strict';
import test from 'node:test';
import { signJciPartnerWebhookBody } from './jciWebhookSignature';

const TEST_SECRET = 'test-webhook-secret-for-hmac-sha256';

test('signJciPartnerWebhookBody returns deterministic hex HMAC-SHA256', () => {
  const rawBody = JSON.stringify({ rsvpId: 'rsvp-1', revision: 2 });
  const sig = signJciPartnerWebhookBody(rawBody, TEST_SECRET);
  assert.match(sig, /^[a-f0-9]{64}$/);
  assert.equal(sig, signJciPartnerWebhookBody(rawBody, TEST_SECRET));
  assert.notEqual(sig, signJciPartnerWebhookBody(`${rawBody}x`, TEST_SECRET));
  assert.notEqual(sig, signJciPartnerWebhookBody(rawBody, 'other-secret'));
});