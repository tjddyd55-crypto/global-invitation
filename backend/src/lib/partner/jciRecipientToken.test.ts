import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateJciRecipientToken,
  hashJciRecipientToken,
  isJciRecipientTokenActive,
} from './jciRecipientToken';

test('hashJciRecipientToken is stable sha256 hex', () => {
  const token = 'sample-token-value';
  const hash = hashJciRecipientToken(token);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(hash, hashJciRecipientToken(token));
  assert.notEqual(hash, hashJciRecipientToken('other'));
});

test('generateJciRecipientToken returns base64url of sufficient length', () => {
  const token = generateJciRecipientToken();
  assert.ok(token.length >= 32);
  assert.ok(!token.includes('+'));
  assert.ok(!token.includes('/'));
});

test('isJciRecipientTokenActive respects revoked and expiry', () => {
  const future = new Date(Date.now() + 60_000);
  const past = new Date(Date.now() - 60_000);
  assert.equal(
    isJciRecipientTokenActive({ revokedAt: null, expiresAt: future }),
    true
  );
  assert.equal(
    isJciRecipientTokenActive({ revokedAt: past, expiresAt: future }),
    false
  );
  assert.equal(
    isJciRecipientTokenActive({ revokedAt: null, expiresAt: past }),
    false
  );
});