import assert from 'node:assert/strict';
import test from 'node:test';
import { signJciLaunchJwtForTest, verifyJciLaunchJwt } from './jciLaunchJwt';

const TEST_SECRET = 'test-partner-launch-secret-32chars-min';

function basePayload(overrides: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: 'jci-korea',
    aud: 'global-invitation',
    sub: 'jci-user-1',
    jti: 'jti-abc',
    groupId: 'group-seoul',
    eventId: null,
    invitationId: 'member-inv-1',
    scope: 'invitation:create',
    templateId: 'ORGANIZATION_02_JCI',
    free: true,
    prefill: { groupName: 'JCI Seoul', title: 'Annual Meeting' },
    exp: now + 300,
    ...overrides,
  };
}

test('verifyJciLaunchJwt accepts valid HS256 token', () => {
  const token = signJciLaunchJwtForTest(basePayload(), TEST_SECRET);
  const result = verifyJciLaunchJwt(token, TEST_SECRET);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.claims.groupId, 'group-seoul');
    assert.equal(result.claims.scope, 'invitation:create');
  }
});

test('verifyJciLaunchJwt rejects signature mismatch', () => {
  const token = signJciLaunchJwtForTest(basePayload(), TEST_SECRET);
  const result = verifyJciLaunchJwt(token, 'wrong-secret-wrong-secret-wrong!!');
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'SIGNATURE_MISMATCH');
});

test('verifyJciLaunchJwt rejects expired token', () => {
  const now = Math.floor(Date.now() / 1000);
  const token = signJciLaunchJwtForTest(basePayload({ exp: now - 10 }), TEST_SECRET);
  const result = verifyJciLaunchJwt(token, TEST_SECRET);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'EXPIRED');
});

test('verifyJciLaunchJwt rejects iss mismatch', () => {
  const token = signJciLaunchJwtForTest(basePayload({ iss: 'other-issuer' }), TEST_SECRET);
  const result = verifyJciLaunchJwt(token, TEST_SECRET);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'ISS_MISMATCH');
});

test('verifyJciLaunchJwt rejects aud mismatch', () => {
  const token = signJciLaunchJwtForTest(basePayload({ aud: 'other-aud' }), TEST_SECRET);
  const result = verifyJciLaunchJwt(token, TEST_SECRET);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'AUD_MISMATCH');
});

test('verifyJciLaunchJwt rejects templateId mismatch', () => {
  const token = signJciLaunchJwtForTest(
    basePayload({ templateId: 'ORGANIZATION_01_OFFICIAL' }),
    TEST_SECRET
  );
  const result = verifyJciLaunchJwt(token, TEST_SECRET);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'TEMPLATE_MISMATCH');
});