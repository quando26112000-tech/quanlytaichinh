import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeSupabaseUrl,
  isSecretOrServiceRoleKey,
  evaluateSupabaseConfig,
  classifyAndTranslateAuthError,
  isMissingSchemaError,
  isPermissionOrRlsError,
  normalizeIsoDateOnly,
  getFriendlyDatabaseErrorVi,
} from './supabaseConfig.ts';

function makeFakeJwt(role: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ role, iss: 'supabase' })).toString('base64url');
  return `${header}.${payload}.signature_part_123456`;
}

test('sanitizeSupabaseUrl strips quotes, trailing slashes, and accidental API paths', () => {
  assert.equal(
    sanitizeSupabaseUrl('  "https://demo123.supabase.co/rest/v1/"  '),
    'https://demo123.supabase.co'
  );
  assert.equal(
    sanitizeSupabaseUrl("'https://demo123.supabase.co/auth/v1'"),
    'https://demo123.supabase.co'
  );
  assert.equal(sanitizeSupabaseUrl('https://demo123.supabase.co///'), 'https://demo123.supabase.co');
});

test('isSecretOrServiceRoleKey rejects service_role JWTs and sb_secret_ keys', () => {
  assert.equal(isSecretOrServiceRoleKey(makeFakeJwt('service_role')), true);
  assert.equal(isSecretOrServiceRoleKey('sb_secret_abcdef1234567890abcdef'), true);
  assert.equal(isSecretOrServiceRoleKey(makeFakeJwt('anon')), false);
  assert.equal(isSecretOrServiceRoleKey('sb_publishable_abcdef1234567890abcdef'), false);
});

test('evaluateSupabaseConfig validates missing, invalid, secret, anon, and publishable configs', () => {
  const missing = evaluateSupabaseConfig('', '');
  assert.equal(missing.configured, false);
  assert.equal(missing.reason, 'missing_env');

  const noUrl = evaluateSupabaseConfig('', makeFakeJwt('anon'));
  assert.equal(noUrl.configured, false);
  assert.equal(noUrl.reason, 'missing_url');

  const badUrl = evaluateSupabaseConfig('ftp://bad.host', makeFakeJwt('anon'));
  assert.equal(badUrl.configured, false);
  assert.equal(badUrl.reason, 'invalid_url');

  const secretKey = evaluateSupabaseConfig('https://abc.supabase.co', makeFakeJwt('service_role'));
  assert.equal(secretKey.configured, false);
  assert.equal(secretKey.reason, 'forbidden_secret_key');

  const validAnon = evaluateSupabaseConfig(
    '  "https://abc.supabase.co/rest/v1/"  ',
    ` "${makeFakeJwt('anon')}" `
  );
  assert.equal(validAnon.configured, true);
  assert.equal(validAnon.mode, 'cloud');
  assert.equal(validAnon.host, 'abc.supabase.co');
  assert.equal(validAnon.url, 'https://abc.supabase.co');

  const validPublishable = evaluateSupabaseConfig(
    'https://xyz.supabase.co',
    'sb_publishable_1234567890abcdefghij'
  );
  assert.equal(validPublishable.configured, true);
  assert.equal(validPublishable.mode, 'cloud');
});

test('classifyAndTranslateAuthError never locks out users on network/config/schema errors', () => {
  const netErr = classifyAndTranslateAuthError('Load failed', true);
  assert.equal(netErr.kind, 'network');
  assert.equal(netErr.shouldCountFailure, false);

  const keyErr = classifyAndTranslateAuthError('Invalid API key', true);
  assert.equal(keyErr.kind, 'config');
  assert.equal(keyErr.shouldCountFailure, false);

  const dbErr = classifyAndTranslateAuthError('Database error saving new user', true);
  assert.equal(dbErr.kind, 'schema');
  assert.equal(dbErr.shouldCountFailure, false);

  const rateErr = classifyAndTranslateAuthError('email rate limit exceeded', true);
  assert.equal(rateErr.kind, 'rate_limit');
  assert.equal(rateErr.shouldCountFailure, false);

  const dupErr = classifyAndTranslateAuthError('User already registered', true);
  assert.equal(dupErr.kind, 'already_exists');
  assert.equal(dupErr.shouldCountFailure, false);

  const unconfirmed = classifyAndTranslateAuthError('Email not confirmed', true);
  assert.equal(unconfirmed.kind, 'unconfirmed');
  assert.equal(unconfirmed.shouldCountFailure, false);

  const wrongCreds = classifyAndTranslateAuthError('Invalid login credentials', true);
  assert.equal(wrongCreds.kind, 'credentials');
  assert.equal(wrongCreds.shouldCountFailure, true);
});

test('database error helpers detect missing schema, RLS denial, UUID mismatch, and normalize dates', () => {
  assert.equal(isMissingSchemaError('column "tx_date" does not exist', '42703'), true);
  assert.equal(isMissingSchemaError("Could not find the table 'public.user_ledgers' in the schema cache", 'PGRST205'), true);
  assert.equal(isPermissionOrRlsError('new row violates row-level security policy', '42501'), true);

  assert.match(getFriendlyDatabaseErrorVi('invalid input syntax for type uuid', '22P02'), /UUID/i);
  assert.match(getFriendlyDatabaseErrorVi('null value in column "date" violates not-null constraint', '23502'), /NOT NULL/i);
  assert.match(getFriendlyDatabaseErrorVi('new row for relation "transactions" violates check constraint', '23514'), /CHECK/i);
  assert.match(getFriendlyDatabaseErrorVi('there is no unique or exclusion constraint matching the ON CONFLICT specification', '42P10'), /user_id, id/i);
  assert.match(getFriendlyDatabaseErrorVi('Failed to fetch'), /Supabase/);
  assert.match(getFriendlyDatabaseErrorVi('relation "public.user_ledgers" does not exist', '42P01'), /schema\.sql/);

  assert.equal(normalizeIsoDateOnly('2026-05-12'), '2026-05-12');
  assert.equal(normalizeIsoDateOnly('2026-05-12T08:30:00Z'), '2026-05-12');
  assert.match(normalizeIsoDateOnly('not-a-date'), /^\d{4}-\d{2}-\d{2}$/);
});
