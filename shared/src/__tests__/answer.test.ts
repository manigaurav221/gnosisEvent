import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTeamSchema,
  isAnswerMatch,
  joinTeamSchema,
  normalizeAnswer,
  requestOtpSchema,
  submitAnswerSchema,
  verifyOtpSchema,
} from '../index.js';

test('normalizeAnswer trims, collapses whitespace, and lowercases by default', () => {
  assert.equal(normalizeAnswer('  The   Raven  Flies  '), 'the raven flies');
  assert.equal(
    normalizeAnswer('  The   Raven ', { caseSensitive: true, stripSpaces: true }),
    'The Raven'
  );
});

test('isAnswerMatch handles normalized, exact, and regex modes', () => {
  assert.equal(
    isAnswerMatch('  THE   RAVEN  ', {
      acceptedAnswersJson: ['the raven', 'raven'],
      caseSensitive: false,
      stripSpaces: true,
      validationMode: 'normalized',
    }),
    true
  );

  assert.equal(
    isAnswerMatch('The Raven', {
      acceptedAnswersJson: ['the raven'],
      caseSensitive: true,
      stripSpaces: true,
      validationMode: 'exact',
    }),
    false
  );

  assert.equal(
    isAnswerMatch('case-9473', {
      acceptedAnswersJson: ['^case-\\d{4}$'],
      caseSensitive: false,
      stripSpaces: true,
      validationMode: 'regex',
    }),
    true
  );
});

test('Zod schemas validate auth, team, and submission inputs', () => {
  assert.equal(requestOtpSchema.safeParse({ email: 'alice@college.edu' }).success, true);
  assert.equal(requestOtpSchema.safeParse({ email: 'not-an-email' }).success, false);

  assert.equal(verifyOtpSchema.safeParse({ email: 'a@b.edu', otp: '123456' }).success, true);
  assert.equal(verifyOtpSchema.safeParse({ email: 'a@b.edu', otp: '12345' }).success, false);

  assert.equal(createTeamSchema.safeParse({ name: 'Night Watch_1' }).success, true);
  assert.equal(createTeamSchema.safeParse({ name: 'ab' }).success, false);

  assert.equal(joinTeamSchema.safeParse({ inviteCode: 'a1b2c3d4' }).success, true);
  assert.equal(submitAnswerSchema.safeParse({ answer: '  ' }).success, false);
});
