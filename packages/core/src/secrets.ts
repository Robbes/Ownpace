// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Secret encryption/decryption for multi-tenant credential storage.
 *
 * Uses AES-256-GCM authenticated encryption to protect sensitive credentials
 * (OAuth2 tokens, passwords, API keys) stored in the database.
 *
 * ## Threat Model
 *
 * **Protects against:**
 * - Database-at-rest exposure (DB dump, backup theft)
 * - Accidental SELECT queries revealing plaintext credentials
 * - Log leakage of credential values
 * - Tampering with stored credentials (GCM auth tag verification)
 *
 * **Does NOT protect against:**
 * - Fully compromised host that can read SECRET_ENCRYPTION_KEY
 * - Memory dumps of the running application
 * - Social engineering / insider threats with key access
 *
 * The keys must be provided by the operator via environment variables and
 * MUST NOT be committed to version control.
 *
 * ## Two keys, during a rotation only (workplan 0186 §4; ADR-0037 decision 4)
 *
 * - `SECRET_ENCRYPTION_KEY` is the current key. Every write uses it.
 * - `SECRET_ENCRYPTION_KEY_PREVIOUS` is one previous key, held while a
 *   rotation moves the rows off it. It is read with, never written with, and
 *   empty outside a rotation.
 *
 * Both are 32 bytes, as 64 hex or 44 base64 characters, and read on every
 * call. The same key in both is refused, and so is a previous key without a
 * current one. Each process says at start which keys it holds, by id and never
 * by value (`secretKeysAtStart`).
 *
 * A key's id is the first 8 bytes of HMAC-SHA-256 of a fixed label under the
 * key, in hex: derived, so nobody configures it and two processes cannot
 * disagree about it, and it says nothing about the key.
 *
 * ## The version byte dispatches
 *
 * `decryptSecret` reads `v` and hands the blob to that format's reader:
 *
 * | `v` | Blob | Which key reads it | Written |
 * |---|---|---|---|
 * | 1 | `{"v":1,"n","t","c"}` | Not named: the current key, then the previous one; GCM's tag tells which | By every release before alpha.32, never since |
 * | 2 | `{"v":2,"k","n","t","c"}` | The key whose id is `k`, and no other | Every write from alpha.32 |
 *
 * Both are AES-256-GCM with a fresh 96-bit nonce and a 128-bit tag, and no
 * associated data (0186 decision 7). A format-2 blob under a key this process
 * does not hold is refused before any decryption ("Key not held: …"), and a
 * format this release does not know is refused in a sentence naming it, never
 * tried as another. A later key is format 2 again with another `k`: the
 * version byte moves only when the algorithm or the blob's layout does.
 *
 * Format 2 is one-way: no release before alpha.32 reads it. A rotation moves
 * every row onto the current key with `operator.sh secrets rotate`
 * (`apps/api/src/scripts/secret-rotation.ts`), between
 * `rotate-secret-key.sh begin` and `retire` (workplan 0186 §5 to §7).
 *
 * ## What no error says
 *
 * No error, refusal or log line this module makes carries a blob, a key, a
 * plaintext or any part of one. A key is named only by its id. That includes
 * JSON's own parse errors, which quote the start of what they read, so they
 * are never passed on.
 *
 * ## Storage Format
 *
 * Encrypted secrets are stored as a JSON object with base64-encoded fields:
 * ```json
 * {
 *   "v": 2,                    // The format
 *   "k": "<16 hex characters>", // The id of the key that wrote it (format 2 only)
 *   "n": "<nonce>",            // 12-byte nonce (base64)
 *   "t": "<tag>",              // 16-byte auth tag (base64)
 *   "c": "<ciphertext>"        // Encrypted data (base64)
 * }
 * ```
 *
 * @module secrets
 */

import { randomBytes, createCipheriv, createDecipheriv, createHmac } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32; // 256 bits
const NONCE_LENGTH = 12; // 96 bits (recommended for GCM)
const AUTH_TAG_LENGTH = 16; // 128 bits
/** The format every write makes. */
const VERSION = 2;
const CURRENT_KEY = 'SECRET_ENCRYPTION_KEY';
const PREVIOUS_KEY = 'SECRET_ENCRYPTION_KEY_PREVIOUS';
const KEY_ID = /^[0-9a-f]{16}$/;

/**
 * The fixed label a key's id is the HMAC of. Fixed for good: changing it
 * changes every id, and every stored format-2 blob names its key by one.
 */
export const KEY_ID_LABEL = 'ownpace credentials key id';

/**
 * Encrypted secret blob structure.
 */
export interface EncryptedSecret {
  v: number; // The format: 1 or 2
  k?: string; // The id of the key that wrote it; format 2 only
  n: string; // Nonce (base64)
  t: string; // Auth tag (base64)
  c: string; // Ciphertext (base64)
}

/** A key this process holds, and its id. */
interface HeldKey {
  readonly key: Buffer;
  readonly id: string;
}

/** The keys this process holds: the current one, and a previous one during a rotation. */
interface HeldKeys {
  readonly current: HeldKey | null;
  readonly previous: HeldKey | null;
}

/** The id of a key: the first 8 bytes of HMAC-SHA-256 of `KEY_ID_LABEL` under it, in hex. */
export function keyIdOf(key: Buffer): string {
  return createHmac('sha256', key).update(KEY_ID_LABEL).digest().subarray(0, 8).toString('hex');
}

const HOW_TO_GENERATE =
  'Generate a key using: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"';

/** One variable's key, validated. Its value is never repeated in an error. */
function keyFrom(name: string, value: string): HeldKey {
  let keyBuffer: Buffer;
  // Support both hex and base64 encoding
  if (value.length === 64) {
    // Hex encoding (32 bytes = 64 hex chars)
    keyBuffer = Buffer.from(value, 'hex');
  } else if (value.length === 44) {
    // Base64 encoding (32 bytes = 44 base64 chars)
    keyBuffer = Buffer.from(value, 'base64');
  } else {
    throw new Error(
      `${name} must be 32 bytes (64 hex chars or 44 base64 chars). ` +
        `Got ${value.length} characters. ${HOW_TO_GENERATE}`,
    );
  }
  if (keyBuffer.length !== KEY_LENGTH) {
    throw new Error(
      `${name} must be 32 bytes (256 bits). Got ${keyBuffer.length} bytes. ${HOW_TO_GENERATE}`,
    );
  }
  return { key: keyBuffer, id: keyIdOf(keyBuffer) };
}

/**
 * Read and validate both variables. Empty is unset, as Compose passes an
 * unset `${…:-}`.
 *
 * @throws Error if a key is malformed, both hold the same key, or only the
 *   previous one is set
 */
function heldKeys(env: NodeJS.ProcessEnv = process.env): HeldKeys {
  const currentRaw = env[CURRENT_KEY] ?? '';
  const previousRaw = env[PREVIOUS_KEY] ?? '';
  if (currentRaw === '' && previousRaw !== '') {
    throw new Error(
      `${PREVIOUS_KEY} is set and ${CURRENT_KEY} is not. A previous key is held only during a ` +
        `rotation, beside the current one: set ${CURRENT_KEY}, or empty ${PREVIOUS_KEY}.`,
    );
  }
  const current = currentRaw === '' ? null : keyFrom(CURRENT_KEY, currentRaw);
  const previous = previousRaw === '' ? null : keyFrom(PREVIOUS_KEY, previousRaw);
  if (current && previous && current.id === previous.id) {
    throw new Error(
      `${CURRENT_KEY} and ${PREVIOUS_KEY} hold the same key (id ${current.id}). The previous key ` +
        `is the one a rotation moves rows off: empty ${PREVIOUS_KEY} outside a rotation.`,
    );
  }
  return { current, previous };
}

/**
 * The keys, with the current one required.
 *
 * @throws Error if the current key is missing or either is invalid
 */
function heldKeysWithCurrent(): HeldKeys & { current: HeldKey } {
  const keys = heldKeys();
  if (!keys.current) {
    throw new Error(
      `${CURRENT_KEY} environment variable is required. ` +
        'Generate a 32-byte (256-bit) key using: crypto.randomBytes(32).toString("hex")',
    );
  }
  return keys as HeldKeys & { current: HeldKey };
}

/**
 * Encrypt a plaintext secret using AES-256-GCM, in format 2 under the current key.
 *
 * Generates a fresh random nonce for each encryption call.
 * The nonce, auth tag, and ciphertext are combined into a versioned blob
 * that names its key by id.
 *
 * @param plaintext - The secret value to encrypt
 * @returns An EncryptedSecret blob with key id, nonce, tag, and ciphertext
 * @throws Error if encryption fails
 */
export function encryptSecret(plaintext: string): EncryptedSecret {
  const { current } = heldKeysWithCurrent();
  const key = current.key;

  // Generate fresh random nonce for THIS encryption
  const nonce = randomBytes(NONCE_LENGTH);

  // Create cipher
  // The tag's length is named on both sides, so Node itself holds GCM to it
  // (workplan 0163 T4): a decipher left to the default accepts a shorter tag
  // at `setAuthTag`, and only the length check in `openBlob` stood
  // between that and a truncated tag.
  const cipher = createCipheriv(ALGORITHM, key, nonce, { authTagLength: AUTH_TAG_LENGTH });

  // Encrypt the plaintext
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  // Get the authentication tag (16 bytes for GCM)
  const authTag = cipher.getAuthTag();

  // Format 2: the key's id first, then the same three fields as format 1.
  return {
    v: VERSION,
    k: current.id,
    n: nonce.toString('base64'),
    t: authTag.toString('base64'),
    c: ciphertext.toString('base64'),
  };
}

const AUTHENTICATION_FAILED =
  'Authentication failed: encrypted secret may be tampered or encrypted with different key';

/** The three decoded fields, their lengths checked. */
interface Sealed {
  readonly nonce: Buffer;
  readonly authTag: Buffer;
  readonly ciphertext: Buffer;
}

function sealedFrom(encrypted: EncryptedSecret): Sealed {
  if (!encrypted.n || !encrypted.t || !encrypted.c) {
    throw new Error('Invalid encrypted secret: missing nonce, tag, or ciphertext');
  }
  // Decode base64 components
  const nonce = Buffer.from(encrypted.n, 'base64');
  const authTag = Buffer.from(encrypted.t, 'base64');
  const ciphertext = Buffer.from(encrypted.c, 'base64');
  // Validate lengths
  if (nonce.length !== NONCE_LENGTH) {
    throw new Error(`Decryption failed: Invalid nonce length: ${nonce.length} (expected ${NONCE_LENGTH})`);
  }
  if (authTag.length !== AUTH_TAG_LENGTH) {
    throw new Error(`Decryption failed: Invalid auth tag length: ${authTag.length} (expected ${AUTH_TAG_LENGTH})`);
  }
  return { nonce, authTag, ciphertext };
}

/**
 * Open the sealed fields under one key. Returns null when GCM's tag does not
 * check, which is a wrong key or tampering; anything else throws.
 */
function openWith(key: Buffer, { nonce, authTag, ciphertext }: Sealed): string | null {
  try {
    // Create decipher
    const decipher = createDecipheriv(ALGORITHM, key, nonce, { authTagLength: AUTH_TAG_LENGTH });
    // Set the auth tag for verification
    decipher.setAuthTag(authTag);
    // Decrypt
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch (error) {
    // GCM authentication failure - likely tampering or wrong key
    if (error instanceof Error && error.message.includes('Unsupported state')) return null;
    // Node's crypto errors name the failure, never the key, nonce, tag or
    // data they were given, so the message and the cause carry none of them.
    throw new Error(`Decryption failed: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

/** Which held key read a credential. */
export type KeyThatRead = 'current' | 'previous';

/**
 * Decrypt, and say which held key read it. The dispatcher: `v` picks the
 * reader, and a format without one is refused, never tried as another.
 *
 * @throws Error if the blob is malformed, its key is not held, its format is
 *   unknown, or GCM's tag does not check
 */
export function decryptSecretNamingKey(encrypted: EncryptedSecret): { plaintext: string; key: KeyThatRead } {
  // Validate structure
  if (!encrypted || typeof encrypted.v !== 'number') {
    throw new Error('Invalid encrypted secret: missing version');
  }
  switch (encrypted.v) {
    case 1:
      return readFormatOne(encrypted);
    case 2:
      return readFormatTwo(encrypted);
    default:
      throw unknownFormat(encrypted.v);
  }
}

function unknownFormat(v: number): Error {
  return Number.isInteger(v) && v > VERSION
    ? new Error(
        `This credential was written in format ${v}, which this release does not read. A later release wrote it.`,
      )
    : new Error(`Invalid encrypted secret: format ${v} is not one any release writes.`);
}

/** Format 1 names no key: the current one, then the previous one. */
function readFormatOne(encrypted: EncryptedSecret): { plaintext: string; key: KeyThatRead } {
  if (encrypted.k !== undefined) {
    throw new Error('Invalid encrypted secret: format 1 names no key, and this one carries a key id.');
  }
  const sealed = sealedFrom(encrypted);
  const { current, previous } = heldKeysWithCurrent();
  const byCurrent = openWith(current.key, sealed);
  if (byCurrent !== null) return { plaintext: byCurrent, key: 'current' };
  if (previous) {
    const byPrevious = openWith(previous.key, sealed);
    if (byPrevious !== null) return { plaintext: byPrevious, key: 'previous' };
  }
  throw new Error(AUTHENTICATION_FAILED);
}

/** Format 2 is read under the key its `k` names, and no other. */
function readFormatTwo(encrypted: EncryptedSecret): { plaintext: string; key: KeyThatRead } {
  const k = encrypted.k;
  if (typeof k !== 'string' || !KEY_ID.test(k)) {
    throw new Error('Invalid encrypted secret: format 2 names its key by an id of 16 hex characters, and this one does not.');
  }
  const sealed = sealedFrom(encrypted);
  const { current, previous } = heldKeysWithCurrent();
  const [held, which]: [HeldKey | null, KeyThatRead] =
    current.id === k ? [current, 'current'] : previous?.id === k ? [previous, 'previous'] : [null, 'current'];
  if (!held) {
    throw new Error(`Key not held: written under key ${k}, which this deployment does not hold.`);
  }
  const plaintext = openWith(held.key, sealed);
  if (plaintext === null) throw new Error(AUTHENTICATION_FAILED);
  return { plaintext, key: which };
}

/**
 * Decrypt an encrypted secret blob, of either format.
 *
 * Verifies the GCM authentication tag and throws if tampering is detected.
 *
 * @param encrypted - The encrypted secret blob
 * @returns The decrypted plaintext
 * @throws Error if decryption fails or auth tag verification fails
 */
export function decryptSecret(encrypted: EncryptedSecret): string {
  return decryptSecretNamingKey(encrypted).plaintext;
}

/**
 * Validate that the encryption keys are properly configured: the current key
 * present, and both well formed and different.
 *
 * Call this at application startup to fail fast if secrets won't work.
 *
 * @throws Error if the current key is missing or either key is invalid
 */
export function validateSecretKey(): void {
  heldKeysWithCurrent(); // Will throw if invalid
}

/**
 * The line a process says at start: the ids of the keys it holds, never the
 * keys. The api and the worker must say the same two ids.
 *
 * A process with no key at all says so rather than refusing: the worker's key
 * is optional (`managed.yml` passes it as `:-`), and a store or read is
 * refused at that moment with the fix named.
 *
 * @throws Error if a key is malformed, both hold the same key, or only the
 *   previous one is set
 */
export function secretKeysAtStart(env: NodeJS.ProcessEnv): string {
  const { current, previous } = heldKeys(env);
  if (!current) return 'credentials keys: none held; storing or reading a credential will be refused';
  return `credentials keys: current ${current.id}, previous ${previous?.id ?? 'none'}`;
}

/**
 * The ids of the keys this process holds, for a report that says which key
 * wrote a row. Never the keys.
 *
 * @throws Error as `secretKeysAtStart` does
 */
export function heldKeyIds(env: NodeJS.ProcessEnv = process.env): { current: string | null; previous: string | null } {
  const { current, previous } = heldKeys(env);
  return { current: current?.id ?? null, previous: previous?.id ?? null };
}

/** A key id as format 2 writes it: 16 lowercase hex characters. */
export function isKeyId(value: unknown): value is string {
  return typeof value === 'string' && KEY_ID.test(value);
}

/**
 * Parse an encrypted secret from a JSON string or object.
 *
 * Helper for deserializing encrypted secrets from database storage. Accepts
 * `k` (16 hex characters) when `v` is 2, and refuses it when `v` is 1. A
 * format this release does not know is parsed and left to `decryptSecret` to
 * refuse in its own sentence.
 *
 * No message repeats any of the input: JSON's own parse error quotes the
 * start of what it read, so it is neither repeated nor passed on as a cause.
 *
 * @param data - JSON string or object containing encrypted secret
 * @returns The parsed EncryptedSecret
 * @throws Error if parsing fails or structure is invalid
 */
export function parseEncryptedSecret(data: string | object): EncryptedSecret {
  let parsed: unknown;

  if (typeof data === 'string') {
    try {
      parsed = JSON.parse(data);
    } catch {
      throw new Error(`Failed to parse encrypted secret JSON: not valid JSON (${data.length} characters)`);
    }
  } else {
    parsed = data;
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Encrypted secret must be an object');
  }

  const enc = parsed as EncryptedSecret;

  if (typeof enc.v !== 'number' || typeof enc.n !== 'string' || typeof enc.t !== 'string' || typeof enc.c !== 'string') {
    throw new Error('Invalid encrypted secret structure: missing or invalid fields');
  }
  if (enc.v === 1 && enc.k !== undefined) {
    throw new Error('Invalid encrypted secret: format 1 names no key, and this one carries a key id.');
  }
  if (enc.v === 2 && (typeof enc.k !== 'string' || !KEY_ID.test(enc.k))) {
    throw new Error('Invalid encrypted secret: format 2 names its key by an id of 16 hex characters, and this one does not.');
  }

  return enc;
}

/**
 * Serialize an encrypted secret to a JSON string for storage.
 *
 * @param encrypted - The encrypted secret
 * @returns JSON string representation
 */
export function serializeEncryptedSecret(encrypted: EncryptedSecret): string {
  return JSON.stringify(encrypted);
}
