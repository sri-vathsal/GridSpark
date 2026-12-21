import "server-only";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const HASH_PREFIX = "scrypt";

/** Generates a 16-char URL-safe share code matching ^[A-Za-z0-9_-]{10,24}$. */
export function generateShareCode(): string {
  return randomBytes(12).toString("base64url");
}

/** Hashes a group passcode with a random 16-byte salt using Node scrypt. */
export function hashSpacePasscode(passcode: string): string {
  const clean = passcode.trim();
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(clean, salt, 32).toString("hex");
  return `${HASH_PREFIX}$${salt}$${derived}`;
}

/**
 * Verifies a plaintext passcode against a stored scrypt hash using timing-safe comparison.
 * Returns true immediately if the space has no passcode configured (`storedHash === null`).
 */
export function verifySpacePasscode(
  passcode: string | null | undefined,
  storedHash: string | null
): boolean {
  if (!storedHash) {
    return true;
  }

  const clean = passcode?.trim() ?? "";
  if (clean.length === 0) {
    return false;
  }

  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== HASH_PREFIX) {
    return false;
  }

  const [, saltHex, hashHex] = parts;
  if (!saltHex || !hashHex) {
    return false;
  }

  try {
    const expectedBuffer = Buffer.from(hashHex, "hex");
    const candidateBuffer = scryptSync(clean, saltHex, expectedBuffer.length);
    if (candidateBuffer.length !== expectedBuffer.length) {
      return false;
    }
    return timingSafeEqual(candidateBuffer, expectedBuffer);
  } catch {
    return false;
  }
}
