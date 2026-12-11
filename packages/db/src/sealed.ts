/**
 * Field-level encryption for identity and bank numbers (PAN, Aadhaar, bank account) stored in the database.
 * AES-256-GCM with a random 12-byte IV per value; the format is `v1.<iv>.<tag>.<ciphertext>` (base64url), so a
 * tampered or truncated value fails to open instead of decrypting to garbage.
 *
 * The key is CONSULTANT_DATA_KEY: 32 random bytes, base64 (`openssl rand -base64 32`). It must be the same in every
 * app that writes or reads these columns (customer writes, admin reads) and must never change once data exists:
 * losing it makes every stored number unreadable. Server-only: never import this from client code.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

const VERSION = "v1"

function key(): Buffer {
  const raw = process.env.CONSULTANT_DATA_KEY
  if (!raw) throw new Error("Missing environment variable CONSULTANT_DATA_KEY")
  const k = Buffer.from(raw, "base64")
  if (k.length !== 32) throw new Error("CONSULTANT_DATA_KEY must be 32 bytes, base64 encoded (openssl rand -base64 32)")
  return k
}

/** Throws when the key is missing or malformed, so a caller can fail before accepting any data. */
export function assertSealKey() {
  key()
}

export function seal(plain: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key(), iv)
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
  return [VERSION, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".")
}

export function unseal(sealed: string): string {
  const [version, iv, tag, body] = sealed.split(".")
  if (version !== VERSION || !iv || !tag || body === undefined) throw new Error("Not a sealed value")
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"))
  decipher.setAuthTag(Buffer.from(tag, "base64url"))
  return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8")
}
