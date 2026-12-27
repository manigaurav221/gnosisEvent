import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://raven:raven_dev_password@localhost:5439/raven_db'),
  SESSION_SECRET: z.string().min(8).default('dev-session-secret-change-me'),
  ALLOWED_EMAIL_DOMAINS: z.string().default('mnnit.ac.in'),
  OTP_EXPIRY_MINUTES: z.coerce.number().int().positive().default(10),
  ADMIN_EMAIL: z.string().email().default('admin@mnnit.ac.in'),
  ADMIN_PASSWORD: z.string().min(6).default('Admin@1234'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().default('Project R.A.V.E.N <noreply@college.edu>'),
  R2_ACCOUNT_ID: z.string().optional().default(''),
  R2_ACCESS_KEY_ID: z.string().optional().default(''),
  R2_SECRET_ACCESS_KEY: z.string().optional().default(''),
  R2_BUCKET_NAME: z.string().default('raven-assets'),
  AWS_ENDPOINT_URL_S3: z.string().optional().default(''),
  AWS_REGION: z.string().optional().default('auto'),
  AWS_ACCESS_KEY_ID: z.string().optional().default(''),
  AWS_SECRET_ACCESS_KEY: z.string().optional().default(''),
  S3_BUCKET_NAME: z.string().default('uploads'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const hasNeonS3Config = Boolean(
  parsed.data.AWS_ENDPOINT_URL_S3 &&
    parsed.data.AWS_ACCESS_KEY_ID &&
    parsed.data.AWS_SECRET_ACCESS_KEY
);

const hasR2Config = Boolean(
  parsed.data.R2_ACCOUNT_ID &&
    parsed.data.R2_ACCESS_KEY_ID &&
    parsed.data.R2_SECRET_ACCESS_KEY &&
    parsed.data.R2_BUCKET_NAME
);

export const env = {
  ...parsed.data,
  allowedDomains: parsed.data.ALLOWED_EMAIL_DOMAINS.split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean),
  hasNeonS3Config,
  hasR2Config,
  hasObjectStorage: hasNeonS3Config || hasR2Config,
};
