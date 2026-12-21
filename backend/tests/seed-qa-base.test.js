import assert from 'node:assert/strict';
import test from 'node:test';
import { validateTestDatabaseUrl } from '../prisma/seed-qa-base.js';

test('allows only the isolated local idolmate_test database target', () => {
  const target = 'mysql://qa@127.0.0.1:3308/idolmate_test';
  assert.equal(validateTestDatabaseUrl(target), target);
});

test('rejects development, remote, and alternate-port database targets', () => {
  const rejectedTargets = [
    'mysql://qa@127.0.0.1:3308/Mascot_Store',
    'mysql://qa@127.0.0.1:3307/idolmate_test',
    'mysql://qa@db.example.invalid:3308/idolmate_test'
  ];

  for (const target of rejectedTargets) {
    assert.throws(() => validateTestDatabaseUrl(target), /Refusing database access/);
  }
});

test('refuses missing test-only connection configuration', () => {
  assert.throws(() => validateTestDatabaseUrl(undefined), /BLINDBOX_TEST_DATABASE_URL is required/);
});
