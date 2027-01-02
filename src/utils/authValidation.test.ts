import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateNumericOtp,
  isSafeAvatarUrl,
  parseAuthIdentifier,
  validateRegistrationInput,
} from './authValidation.ts';

test('parseAuthIdentifier accepts valid email addresses and rejects phone numbers or malformed values', () => {
  const emailRes = parseAuthIdentifier('  User.Name@Gmail.COM ');
  assert.equal(emailRes.valid, true);
  assert.equal(emailRes.kind, 'email');
  assert.equal(emailRes.normalized, 'user.name@gmail.com');

  assert.equal(parseAuthIdentifier('0912-345-678').valid, false);
  assert.equal(parseAuthIdentifier('+84901234567').valid, false);
  assert.equal(parseAuthIdentifier('').valid, false);
  assert.equal(parseAuthIdentifier('bad-email@').valid, false);
  assert.equal(parseAuthIdentifier('123').valid, false);
  assert.equal(parseAuthIdentifier('not_an_id').valid, false);
});

test('isSafeAvatarUrl allows empty, HTTPS URLs, and raster base64 images while blocking SVG and script URLs', () => {
  assert.equal(isSafeAvatarUrl(''), true);
  assert.equal(isSafeAvatarUrl('https://cdn.example.com/avatar.png'), true);
  assert.equal(isSafeAvatarUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeAvatarUrl('data:image/webp;base64,UklGRh4AAABXRUJQ'), true);
  assert.equal(isSafeAvatarUrl('http://insecure.example.com/a.png'), false);
  assert.equal(isSafeAvatarUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAvatarUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
});

test('validateRegistrationInput enforces email-only identifier, strong password symbol, safe avatar, and mandatory terms', () => {
  const invalid = validateRegistrationInput(
    {
      displayName: 'A',
      identifier: '0901234567',
      password: 'Password123', // missing special char
      confirmPassword: 'Password123!',
      avatarUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
      language: 'vi',
      timezone: 'Invalid/Zone',
      acceptedTerms: false,
    },
    true
  );
  assert.equal(invalid.valid, false);
  assert.ok(invalid.fieldErrors.displayName);
  assert.ok(invalid.fieldErrors.identifier);
  assert.ok(invalid.fieldErrors.password);
  assert.ok(invalid.fieldErrors.confirmPassword);
  assert.ok(invalid.fieldErrors.avatarUrl);
  assert.ok(invalid.fieldErrors.timezone);
  assert.ok(invalid.fieldErrors.acceptedTerms);

  const valid = validateRegistrationInput(
    {
      displayName: 'Nguyễn Minh Quân',
      identifier: '  Quan.Nguyen@Gmail.com ',
      password: 'TaiChinh#2026',
      confirmPassword: 'TaiChinh#2026',
      avatarUrl: 'https://example.com/me.jpg',
      language: 'vi',
      timezone: 'Asia/Ho_Chi_Minh',
      acceptedTerms: true,
    },
    true
  );
  assert.equal(valid.valid, true);
  assert.equal(valid.identifierKind, 'email');
  assert.equal(valid.normalizedIdentifier, 'quan.nguyen@gmail.com');
  assert.equal(valid.sanitizedDisplayName, 'Nguyễn Minh Quân');
});

test('generateNumericOtp returns 6-digit numeric strings', () => {
  const codes = new Set(Array.from({ length: 20 }, () => generateNumericOtp(6)));
  for (const code of codes) {
    assert.match(code, /^\d{6}$/);
  }
  assert.ok(codes.size > 15);
});
