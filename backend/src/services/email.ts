import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

const transporter = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER
        ? {
            user: env.SMTP_USER,
            pass: env.SMTP_PASS,
          }
        : undefined,
    })
  : null;

export async function sendOtpEmail(toEmail: string, otp: string): Promise<void> {
  if (!transporter) {
    console.log(`\n[DEV OTP] Verification code for ${toEmail}: ${otp} (valid for ${env.OTP_EXPIRY_MINUTES}m)\n`);
    return;
  }

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to: toEmail,
    subject: 'Project R.A.V.E.N — Your Verification Code',
    text: `Your Project R.A.V.E.N verification code is: ${otp}\n\nThis code expires in ${env.OTP_EXPIRY_MINUTES} minutes. Do not share it with anyone.`,
    html: `
      <div style="font-family: monospace; background: #0a0b0e; color: #e4e4e7; padding: 24px; border: 1px solid #27272a;">
        <h2 style="color: #38bdf8; margin-top: 0;">PROJECT R.A.V.E.N</h2>
        <p>Use the following one-time verification code to access the archive:</p>
        <div style="font-size: 28px; font-weight: bold; letter-spacing: 6px; padding: 12px 16px; background: #171a23; border: 1px solid #3f3f46; display: inline-block; color: #ffffff;">
          ${otp}
        </div>
        <p style="color: #a1a1aa; font-size: 12px; margin-top: 16px;">
          Expires in ${env.OTP_EXPIRY_MINUTES} minutes.
        </p>
      </div>
    `,
  });
}
