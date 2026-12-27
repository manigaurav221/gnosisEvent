import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';

const activeBucket = env.hasNeonS3Config ? env.S3_BUCKET_NAME : env.R2_BUCKET_NAME;

const s3Client = env.hasNeonS3Config
  ? new S3Client({
      region: env.AWS_REGION || 'auto',
      endpoint: env.AWS_ENDPOINT_URL_S3,
      forcePathStyle: true,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
    })
  : env.hasR2Config
    ? new S3Client({
        region: 'auto',
        endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: env.R2_ACCESS_KEY_ID,
          secretAccessKey: env.R2_SECRET_ACCESS_KEY,
        },
      })
    : null;

const LOCAL_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

export async function getProtectedAssetUrl(
  assetId: string,
  r2Key: string,
  expiresInSeconds = 300
): Promise<string> {
  if (s3Client) {
    const command = new GetObjectCommand({
      Bucket: activeBucket,
      Key: r2Key,
    });
    return getSignedUrl(s3Client, command, { expiresIn: expiresInSeconds });
  }

  // Local dev fallback: short-lived HMAC-signed URL served by /api/assets/:assetId/file
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const sig = signLocalAssetToken(assetId, exp);
  return `/api/assets/${assetId}/file?exp=${exp}&sig=${sig}`;
}

export function signLocalAssetToken(assetId: string, exp: number): string {
  return crypto
    .createHmac('sha256', env.SESSION_SECRET)
    .update(`${assetId}:${exp}`)
    .digest('hex');
}

export function verifyLocalAssetToken(assetId: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = signLocalAssetToken(assetId, exp);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function saveAssetFile(
  r2Key: string,
  buffer: Buffer,
  mimeType: string
): Promise<void> {
  if (s3Client) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: activeBucket,
        Key: r2Key,
        Body: buffer,
        ContentType: mimeType,
      })
    );
    return;
  }

  const safePath = path.resolve(LOCAL_UPLOAD_DIR, r2Key);
  if (!safePath.startsWith(LOCAL_UPLOAD_DIR)) {
    throw new Error('Invalid asset path');
  }
  await fs.mkdir(path.dirname(safePath), { recursive: true });
  await fs.writeFile(safePath, buffer);
}

export async function readLocalAssetFile(r2Key: string): Promise<Buffer> {
  const safePath = path.resolve(LOCAL_UPLOAD_DIR, r2Key);
  if (!safePath.startsWith(LOCAL_UPLOAD_DIR)) {
    throw new Error('Invalid asset path');
  }
  return fs.readFile(safePath);
}
