import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordStrength,
  hashPassword,
  verifyPasswordHash,
  recordFailedLogin,
  getLoginLockRemainingMs,
  clearFailedLogins,
  MAX_FREE_LOGIN_ATTEMPTS,
  parseRecoveryUrlParams,
  generateRecoveryCodes,
  hashRecoveryCodes,
  verifyAndConsumeRecoveryCode,
} from './security.ts';
import { evaluateQuickExpression } from './calculator.ts';

test('evaluatePasswordStrength enforces length, complexity, and common blocklist', () => {
  assert.equal(evaluatePasswordStrength('shrt1A!').valid, false);
  assert.equal(evaluatePasswordStrength('alllowercase1!').valid, false);
  assert.equal(evaluatePasswordStrength('NoDigitsHere!').valid, false);
  assert.equal(evaluatePasswordStrength('NoSymbol123A').valid, false);
  assert.equal(evaluatePasswordStrength('NoSymbol123A').reason, 'symbol');
  assert.equal(evaluatePasswordStrength('Pass1234!').valid, false);
  const strong = evaluatePasswordStrength('TaiChinh#2026');
  assert.equal(strong.valid, true);
  assert.equal(strong.score, 4);
});

test('hashPassword and verifyPasswordHash use salted PBKDF2 correctly', async () => {
  const hash1 = await hashPassword('TaiChinh#2026');
  const hash2 = await hashPassword('TaiChinh#2026');
  assert.notEqual(hash1, hash2); // random salt per hash
  assert.equal(await verifyPasswordHash('TaiChinh#2026', hash1), true);
  assert.equal(await verifyPasswordHash('WrongPass#99', hash1), false);
});

test('brute-force login limiter locks after 5 attempts and clears on success', () => {
  let map = {};
  const email = 'User@Gmail.com';
  const now = 1_000_000;
  for (let i = 1; i < MAX_FREE_LOGIN_ATTEMPTS; i += 1) {
    const res = recordFailedLogin(map, email, now);
    map = res.nextMap;
    assert.equal(res.lockMs, 0);
  }
  const locked = recordFailedLogin(map, email, now);
  map = locked.nextMap;
  assert.ok(locked.lockMs >= 30_000);
  assert.ok(getLoginLockRemainingMs(map, 'user@gmail.com', now + 1000) > 0);
  const cleared = clearFailedLogins(map, 'USER@gmail.com');
  assert.equal(getLoginLockRemainingMs(cleared, email, now + 1000), 0);
});

test('parseRecoveryUrlParams detects hash, PKCE query, and token_hash formats', () => {
  const hashRes = parseRecoveryUrlParams(
    'https://example.gitcode.io/app/#access_token=abc&type=recovery'
  );
  assert.equal(hashRes.isRecovery, true);
  assert.equal(hashRes.type, 'recovery');

  const tokenHashRes = parseRecoveryUrlParams(
    'https://example.gitcode.io/app/?token_hash=xyz123&type=recovery'
  );
  assert.equal(tokenHashRes.isRecovery, true);
  assert.equal(tokenHashRes.tokenHash, 'xyz123');

  const pkceRes = parseRecoveryUrlParams('https://example.gitcode.io/app/?code=pkce_code_99');
  assert.equal(pkceRes.code, 'pkce_code_99');
  assert.equal(pkceRes.isRecovery, false);

  const errRes = parseRecoveryUrlParams(
    'https://example.gitcode.io/app/#error=access_denied&error_description=Email+link+expired'
  );
  assert.equal(errRes.errorDescription, 'Email link expired');
});

test('backup recovery codes hash securely and consume only once', async () => {
  const codes = generateRecoveryCodes(4);
  assert.equal(codes.length, 4);
  assert.equal(new Set(codes).size, 4);
  assert.match(codes[0], /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);

  const hashes = await hashRecoveryCodes(codes);
  assert.equal(hashes.length, 4);
  assert.ok(hashes[0].startsWith('pbkdf2_v1$'));

  const ok = await verifyAndConsumeRecoveryCode(codes[1].toLowerCase().replace('-', ' '), hashes);
  assert.equal(ok.matched, true);
  assert.equal(ok.remainingHashes.length, 3);

  // Reusing the same consumed code must fail
  const reuse = await verifyAndConsumeRecoveryCode(codes[1], ok.remainingHashes);
  assert.equal(reuse.matched, false);
  assert.equal(reuse.remainingHashes.length, 3);
});

test('evaluateQuickExpression computes safely without eval', () => {
  assert.equal(evaluateQuickExpression('1500000 * 30%'), 450000);
  assert.equal(evaluateQuickExpression('(250000 + 150000) / 4'), 100000);
  assert.equal(evaluateQuickExpression('12 × 5 − 10'.replace('−', '-')), 50);
  assert.equal(evaluateQuickExpression('10 / 0'), null);
  assert.equal(evaluateQuickExpression('alert(1)'), null);
});
