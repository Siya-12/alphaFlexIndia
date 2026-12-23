import crypto from "crypto";

export const OTP_EXPIRY_MINUTES = 10;
export const OTP_EXPIRY_SECONDS = OTP_EXPIRY_MINUTES * 60;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const VERIFICATION_TOKEN_EXPIRY_MINUTES = 15;

function getOtpSecret(): string {
  const secret = process.env.OTP_SECRET || process.env.AUTH_SECRET;

  if (!secret) {
    throw new Error(
      "Missing OTP_SECRET or AUTH_SECRET environment variable."
    );
  }

  return secret;
}

/**
 * Cryptographically secure 6-digit OTP.
 */
export function generateOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Single-use proof token returned after OTP verification.
 */
export function generateVerificationToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Hash an OTP or verification token with HMAC-SHA256 using server secret.
 */
export function hashSecretValue(value: string): string {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(value)
    .digest("hex");
}

/**
 * Constant-time comparison between a raw value and its stored HMAC-SHA256 hash.
 */
export function verifySecretHash(
  value: string,
  expectedHash: string
): boolean {
  const actualHash = hashSecretValue(value);
  const actualBuf = Buffer.from(actualHash, "hex");
  const expectedBuf = Buffer.from(expectedHash, "hex");

  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Returns remaining resend cooldown in whole seconds (0 if resend is allowed).
 */
export function getRemainingCooldownSeconds(
  lastSentAt: Date,
  now: Date = new Date()
): number {
  const elapsedMs = now.getTime() - lastSentAt.getTime();
  const remainingMs = OTP_RESEND_COOLDOWN_SECONDS * 1000 - elapsedMs;

  if (remainingMs <= 0) {
    return 0;
  }

  return Math.ceil(remainingMs / 1000);
}
