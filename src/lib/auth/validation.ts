const GMAIL_REGEX = /^[^\s@]+@(gmail|googlemail)\.com$/i;
const GOOGLE_OAUTH_PREFIX = "google-oauth:";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isGmailAddress(email: string): boolean {
  return GMAIL_REGEX.test(normalizeEmail(email));
}

export function validatePassword(password: string): {
  valid: boolean;
  message?: string;
} {
  if (typeof password !== "string" || password.length < 8) {
    return {
      valid: false,
      message: "Password must be at least 8 characters long.",
    };
  }

  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      message: "Password must contain both letters and numbers.",
    };
  }

  return { valid: true };
}

export function isGoogleOAuthPlaceholder(storedPassword: string): boolean {
  return storedPassword.startsWith(GOOGLE_OAUTH_PREFIX);
}
