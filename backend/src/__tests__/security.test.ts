import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { hashSessionToken } from '../middleware/auth.js';
import { signLocalAssetToken, verifyLocalAssetToken } from '../services/storage.js';

test('hashSessionToken produces deterministic SHA-256 hex without leaking raw token', () => {
  const raw = 'secret-raw-session-token';
  const hashed = hashSessionToken(raw);
  assert.equal(hashed.length, 64);
  assert.notEqual(hashed, raw);
  assert.equal(hashed, hashSessionToken(raw));
});

test('local asset HMAC tokens validate unexpired links and reject tampering/expiry', () => {
  const assetId = '11111111-1111-1111-1111-111111111111';
  const futureExp = Math.floor(Date.now() / 1000) + 300;
  const sig = signLocalAssetToken(assetId, futureExp);

  assert.equal(verifyLocalAssetToken(assetId, futureExp, sig), true);
  assert.equal(verifyLocalAssetToken('other-id', futureExp, sig), false);
  assert.equal(verifyLocalAssetToken(assetId, futureExp, '0'.repeat(sig.length)), false);

  const pastExp = Math.floor(Date.now() / 1000) - 10;
  const pastSig = signLocalAssetToken(assetId, pastExp);
  assert.equal(verifyLocalAssetToken(assetId, pastExp, pastSig), false);
});

test('public puzzles route never references puzzleSecrets', async () => {
  const puzzlesRoutePath = path.resolve(
    process.cwd(),
    'src/modules/puzzles/puzzles.routes.ts'
  );
  const source = await fs.readFile(puzzlesRoutePath, 'utf8');
  assert.equal(source.includes('puzzleSecrets'), false);
  assert.equal(source.includes('acceptedAnswers'), false);
});
