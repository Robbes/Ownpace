// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Secret Store service for managing encrypted credentials.
 *
 * Provides a secure interface for storing and retrieving tenant-scoped
 * credentials using AES-256-GCM encryption.
 *
 * ## Threat Model
 *
 * **Protects against:**
 * - Database-at-rest exposure (DB dumps, backup theft)
 * - Accidental SELECT queries revealing plaintext credentials
 * - Log leakage of credential values
 * - Tampering with stored credentials (GCM auth tag verification)
 *
 * **Does NOT protect against:**
 * - Fully compromised host that can read SECRET_ENCRYPTION_KEY
 * - Memory dumps of the running application
 * - Social engineering / insider threats with key access
 *
 * ## Key Storage
 *
 * The keys are provided via environment variables: `SECRET_ENCRYPTION_KEY`,
 * the current key every write uses, and `SECRET_ENCRYPTION_KEY_PREVIOUS`, one
 * previous key held during a rotation only and read with, never written with
 * (workplan 0186 §4). `deploy/compose/managed.yml` passes both to the api and
 * the worker:
 * ```yaml
 * services:
 *   api:
 *     environment:
 *       SECRET_ENCRYPTION_KEY: ${SECRET_ENCRYPTION_KEY:?set a 32-byte key in .env}
 *       SECRET_ENCRYPTION_KEY_PREVIOUS: ${SECRET_ENCRYPTION_KEY_PREVIOUS:-}
 * ```
 *
 * The keys MUST NOT be committed to version control.
 *
 * ## Key Rotation
 *
 * Every write is format 2, which names the key that wrote it by id; rows
 * written before alpha.32 are format 1 and name none (`secrets.ts` has the
 * table). A rotation, as workplan 0186 §5 to §7 designs it: the current key
 * becomes `SECRET_ENCRYPTION_KEY_PREVIOUS` and a new one
 * `SECRET_ENCRYPTION_KEY`; both are read; every ordinary write moves its row
 * onto the new key, and a job moves the rest; `operator.sh secrets` counts the
 * rows by format and key id, and the previous key is removed once no row and
 * no copy of the databases needs it. Rows are never rewritten on read.
 *
 * The commands: `deploy/compose/rotate-secret-key.sh begin` (the new key,
 * the old one kept as the previous), `operator.sh secrets rotate` (every row
 * onto the new key, under its row lock, with the compare a Cirrux write-back
 * uses), `operator.sh secrets` (the proof), `rotate-secret-key.sh retire` (the
 * old key gone). The steps: `docs/operator-runbook.md`, "Rotating the
 * credentials key". Changing `SECRET_ENCRYPTION_KEY` by hand, without keeping
 * the old value in `SECRET_ENCRYPTION_KEY_PREVIOUS`, strands every row written
 * under it.
 *
 * @module secret-store
 */

import {
  encryptSecret as doEncrypt,
  decryptSecret as doDecrypt,
  validateSecretKey,
  parseEncryptedSecret,
  type EncryptedSecret,
} from '@openmig/core/secrets';

/**
 * Encrypted credential blob for storage.
 */
export interface EncryptedCredential {
  /** The encrypted secret blob */
  encrypted: EncryptedSecret;
  /** Timestamp of encryption */
  encryptedAt: string;
}

/**
 * Secret store for managing encrypted credentials.
 */
export class SecretStore {
  /**
   * Validate that the encryption key is properly configured.
   * Call this at application startup.
   *
   * @throws Error if key is missing or invalid
   */
  static validate(): void {
    validateSecretKey();
  }

  /**
   * Encrypt a credential value for storage.
   *
   * @param plaintext - The credential value to encrypt
   * @returns An EncryptedCredential blob ready for storage
   */
  static encrypt(plaintext: string): EncryptedCredential {
    return {
      encrypted: doEncrypt(plaintext),
      encryptedAt: new Date().toISOString(),
    };
  }

  /**
   * Decrypt a stored credential blob.
   *
   * @param encryptedCredential - The encrypted credential blob
   * @returns The decrypted plaintext credential
   * @throws Error if decryption fails or auth tag verification fails
   */
  static decrypt(encryptedCredential: EncryptedCredential | string | object): string {
    const parsed = typeof encryptedCredential === 'string'
      ? parseEncryptedSecret(encryptedCredential)
      : 'encrypted' in encryptedCredential
        ? encryptedCredential.encrypted
        : parseEncryptedSecret(encryptedCredential);

    return doDecrypt(parsed);
  }

  /**
   * Encrypt and store credentials in a connection config.
   *
   * Takes a credentials object and returns an encrypted blob that can be
   * stored in the connection table's encrypted_credentials field.
   *
   * @param credentials - The credentials to encrypt
   * @returns An encrypted blob with metadata
   */
  static encryptCredentials(credentials: Record<string, string>): EncryptedCredential {
    const json = JSON.stringify(credentials);
    return this.encrypt(json);
  }

  /**
   * Decrypt credentials from a stored blob.
   *
   * @param encryptedCredential - The encrypted credential blob
   * @returns The decrypted credentials as an object
   */
  static decryptCredentials(encryptedCredential: EncryptedCredential | string | object): Record<string, string> {
    const plaintext = this.decrypt(encryptedCredential);
    try {
      return JSON.parse(plaintext);
    } catch {
      // Not JSON's own message, and not as a cause: it quotes the start of what
      // it read, which here is the plaintext credential (workplan 0186 §9).
      throw new Error('Failed to parse decrypted credentials: the plaintext is not valid JSON');
    }
  }
}

/**
 * Initialize the secret store at application startup.
 *
 * This should be called once when the application starts to validate
 * that the encryption key is properly configured.
 *
 * @throws Error if the encryption key is missing or invalid
 */
export function initSecretStore(): void {
  SecretStore.validate();
}
