// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Can every stored secret still be read?
 *
 * ## Why this exists
 *
 * A credential encrypted under a key the deployment no longer holds is not
 * corrupt, missing, or invalid in any way a query can see. The row is present,
 * the JSON parses, the base64 decodes and the lengths are right. It fails at
 * exactly one moment: when AES-GCM checks the auth tag, inside a sync pass, on
 * somebody's migration.
 *
 * On the reference deployment (2026-09-08) that cost about a tenth of every run
 * for several hours, repeating once a minute:
 *
 *     run-delta-sync|Authentication failed: encrypted secret may be tampered
 *                    or encrypted with different key
 *
 * and nothing anywhere named the connection. `SECRET_ENCRYPTION_KEY` was
 * identical on the host, in the api container, and in the task environment, so
 * every check an operator would think to run said the configuration was fine.
 * The rows were simply older than a key rotation nobody has a record of.
 *
 * The standing-failure surface (0094 T5) does show it — but only AFTER a pass
 * has already failed against it, which is a diagnosis you get by suffering the
 * symptom. This is the same question asked on purpose, in a second, before
 * anything runs.
 *
 * ## What it will not do
 *
 * **It never returns, logs or stores a plaintext.** `readSecretAt` returns a
 * verdict and nothing else; the decrypted value is discarded inside the
 * function that produced it. An operator tool that prints credentials to a
 * terminal — and therefore to a scrollback buffer, a screen share and whatever
 * captures CI logs — is a worse problem than the one it diagnoses.
 *
 * It also never touches the key material, prints ciphertext, or writes
 * anything at all. It is a read and an arithmetic answer.
 *
 * ## What it cannot fix
 *
 * Nothing here recovers an unreadable secret. AES-GCM without the key is not a
 * puzzle, it is an absence: the plaintext is gone and the credential has to be
 * entered again. Saying so is the entire remedy, and saying WHICH connection
 * is the entire value.
 */

import {
  decryptSecretNamingKey,
  heldKeyIds,
  isKeyId,
  parseEncryptedSecret,
  type EncryptedSecret,
} from '@openmig/core/secrets';

/**
 * A column that holds an encrypted envelope, and can therefore rot.
 *
 * FOUR OF THEM, and the list was arrived at by asking the database rather than
 * by grepping: `information_schema` for every column matching `%secret%` or
 * `%credential%`. Two of the five it found are not in this list and both
 * omissions are deliberate — see `mapping_link.secret_hash` below.
 *
 * A check that covered only `connection.secret_ref` — the obvious one, and the
 * one the incident was about — would leave three other columns rotting
 * silently, which is the shape of half a check.
 */
export interface SecretSite {
  /** `table.column`, as an operator would say it. */
  readonly at: string;
  /**
   * How the column stores its envelope: `text` (a JSON string) or `jsonb` (an
   * object, the driver's). The rotation job (workplan 0186 T3) writes each
   * row back in the shape it read; the integration test holds this to
   * `information_schema`.
   */
  readonly stored: 'text' | 'jsonb';
  /** What the row IS, in a sentence fragment that finishes "an unreadable …". */
  readonly what: string;
  /**
   * Written by nothing current, still READ by something. A legacy column is
   * not a column that can be skipped: `revoke-stored-credentials.ts` reads
   * `encrypted_credentials`, so a row that cannot be decrypted there is a
   * credential an erasure believes it revoked and did not.
   */
  readonly legacy: boolean;
  /**
   * Returns `id, label, ref` — the runner reads no other columns.
   *
   * `ref IS NOT NULL` in every one of these: a null is not a failure. Several
   * connection kinds legitimately store no secret at all (the credential is a
   * location, or the deployment carries the client), and counting those as
   * unreadable would bury the real ones under noise.
   */
  readonly find: string;
  /** What to do about one, ready to act on. Never a value, only a name. */
  readonly remedy: (label: string) => string;
}

export const SECRET_SITES: readonly SecretSite[] = [
  {
    at: 'connection.secret_ref',
    stored: 'text',
    what: "connection's stored credentials",
    legacy: false,
    find: `
      SELECT c.id::text AS id,
             coalesce(t.name, '(no organisation)') || ' — ' ||
               c.display_name || ' (' || c.kind || ', ' || c.role || ')' AS label,
             c.secret_ref AS ref
        FROM connection c
        LEFT JOIN tenant t ON t.id = c.tenant_id
       WHERE c.secret_ref IS NOT NULL
       ORDER BY t.name NULLS FIRST, c.display_name`,
    remedy: (label) =>
      `Re-enter the credentials on ${label} — nothing can decrypt the stored ones.`,
  },
  {
    at: 'connection.encrypted_credentials',
    stored: 'jsonb',
    what: "connection's legacy credentials",
    legacy: true,
    find: `
      SELECT c.id::text AS id,
             coalesce(t.name, '(no organisation)') || ' — ' ||
               c.display_name || ' (' || c.kind || ')' AS label,
             c.encrypted_credentials AS ref
        FROM connection c
        LEFT JOIN tenant t ON t.id = c.tenant_id
       WHERE c.encrypted_credentials IS NOT NULL
       ORDER BY t.name NULLS FIRST, c.display_name`,
    remedy: (label) =>
      `${label} carries a LEGACY credential nothing writes any more, and it cannot be ` +
      'read. Revocation reads this column (revoke-stored-credentials.ts), so an erasure ' +
      'would report revoking a token it could not decrypt. Re-enter the credentials, or ' +
      'clear the column once you are satisfied the token is dead at the provider.',
  },
  {
    at: 'mailbox_mapping.source_secret_ref',
    stored: 'text',
    what: "mapping's own source credentials",
    legacy: false,
    find: `
      SELECT m.id::text AS id,
             coalesce(t.name, '(no organisation)') || ' — mapping ' || m.id::text AS label,
             m.source_secret_ref AS ref
        FROM mailbox_mapping m
        LEFT JOIN tenant t ON t.id = m.tenant_id
       WHERE m.source_secret_ref IS NOT NULL
       ORDER BY t.name NULLS FIRST, m.id`,
    remedy: (label) =>
      `Re-enter the source credentials on ${label} — every pass it runs will fail first.`,
  },
  {
    at: 'backup_target.secret_ref',
    stored: 'text',
    what: "backup target's credentials",
    legacy: false,
    find: `
      SELECT b.id::text AS id,
             coalesce(t.name, '(no organisation)') || ' — backup target ' || b.id::text AS label,
             b.secret_ref AS ref
        FROM backup_target b
        LEFT JOIN tenant t ON t.id = b.tenant_id
       WHERE b.secret_ref IS NOT NULL
       ORDER BY t.name NULLS FIRST, b.id`,
    remedy: (label) =>
      `Re-enter the credentials on ${label}. A backup that cannot authenticate is a ` +
      'backup that is not happening, and that is a failure nobody notices until a restore.',
  },
];

/**
 * `mapping_link.secret_hash` is the fifth column the schema search found and it
 * is deliberately NOT here. It holds a HASH, not an envelope: there is no key,
 * nothing to decrypt, and a rotation cannot break it. Adding it would mean
 * reporting every link as unreadable forever — a check that cries wolf about
 * something working correctly is worse than no check.
 *
 * `person_link.secret_hash` (managed migration 0034) is the same: the sha256 of
 * a person link's secret half. It was in neither list until the guard of
 * workplan 0186 T4 (`every-encrypted-column-is-a-site.unit.test.ts`, and its
 * twin in the integration test) compared both lists with the schema.
 */
export const NOT_A_DECRYPTABLE_SECRET = ['mapping_link.secret_hash', 'person_link.secret_hash'] as const;

/**
 * The envelope a column holds: a JSON string (the text columns), an object
 * (the jsonb column, as the driver returns it), or the legacy column's
 * `{encrypted, encryptedAt}` wrapper, unwrapped as `SecretStore.decrypt` does.
 *
 * @throws Error, naming none of the input, if it is not an envelope
 */
export function envelopeIn(ref: StoredRef): EncryptedSecret {
  if (ref !== null && typeof ref === 'object' && 'encrypted' in ref) {
    return parseEncryptedSecret((ref as { encrypted: object }).encrypted);
  }
  return parseEncryptedSecret(ref);
}

/** What a site's `ref` column comes back as: text, or jsonb as an object. */
export type StoredRef = string | object;

/**
 * Why one row could not be read, told apart because the remedies differ.
 *
 *  - `readable`    — it decrypted. Nothing to do.
 *  - `wrong-key`   — the envelope is well formed and the auth tag does not
 *                    check out. The key that wrote it is not the key we hold.
 *                    UNRECOVERABLE; the credential must be entered again.
 *  - `malformed`   — it is not an envelope at all: not JSON, or missing the
 *                    version/nonce/tag/ciphertext fields, or a nonce or tag of
 *                    the wrong length. That is corruption or a hand-edited row,
 *                    and it points at a different investigation entirely.
 *  - `later-format` — a well-formed envelope in a format this release does not
 *                    read (`v` 3 or more): a later release wrote it, and this
 *                    one is older than the data (workplan 0186 T3). Nothing is
 *                    lost; nothing here can read it, and re-entering it would
 *                    replace a good credential.
 */
export type SecretVerdict = 'readable' | 'wrong-key' | 'malformed' | 'later-format';

/**
 * Try to read one stored envelope. Returns a verdict and NOTHING ELSE.
 *
 * The plaintext is not returned, not logged, and not held beyond the statement
 * that produced it — see the module header. The two failure verdicts are told
 * apart by `decryptSecret`'s own message, which distinguishes a GCM
 * authentication failure from everything else; matching on the message is
 * unlovely but it is the only thing that crosses the function boundary, and
 * the alternative — treating every failure as a wrong key — would send an
 * operator to re-enter credentials over a truncated column.
 */
export function readSecretAt(ref: StoredRef): SecretVerdict {
  return readSecretNamingKey(ref).verdict;
}

/**
 * `readSecretAt`, and for a readable row which held key read it (workplan 0186
 * T4): a rotation is finished when no row needs the previous key.
 *
 * A format-2 row under a key this deployment does not hold ("Key not held: …")
 * is `wrong-key`, with the same remedy: no key here reads it.
 */
function readSecretNamingKey(ref: StoredRef): { verdict: SecretVerdict; underPrevious: boolean } {
  let envelope;
  try {
    envelope = envelopeIn(ref);
  } catch {
    return { verdict: 'malformed', underPrevious: false };
  }

  try {
    // The value is deliberately discarded. Only which key read it is kept;
    // assigning the plaintext to a name that outlives this line is how a
    // credential ends up in a log.
    const { key } = decryptSecretNamingKey(envelope);
    return { verdict: 'readable', underPrevious: key === 'previous' };
  } catch (error) {
    return { verdict: verdictOfFailure(error), underPrevious: false };
  }
}

/**
 * The verdict a failed decryption earns, from `decryptSecret`'s own message:
 * the only thing that crosses the boundary (see `readSecretAt`).
 */
export function verdictOfFailure(error: unknown): Exclude<SecretVerdict, 'readable'> {
  const message = error instanceof Error ? error.message : String(error);
  if (message.startsWith('Authentication failed:') || message.startsWith('Key not held:')) return 'wrong-key';
  if (message.startsWith('This credential was written in format')) return 'later-format';
  return 'malformed';
}

/**
 * The rows of one site by format and key, read from the blobs alone: nothing
 * is decrypted, so it answers in the time a query takes (workplan 0186 §5, the
 * proof's first half). Counts and key ids only.
 */
export interface FormatCounts {
  /** Format-2 rows, by the id of the key that wrote them. */
  readonly formatTwo: Readonly<Record<string, number>>;
  /** Format-1 rows, which name no key: every release before alpha.32 wrote them. */
  readonly formatOne: number;
  /** Rows in a format this release does not read, by format. */
  readonly later: Readonly<Record<number, number>>;
  /** Rows that are not an envelope at all. */
  readonly notAnEnvelope: number;
}

export function countByFormat(refs: readonly StoredRef[]): FormatCounts {
  const formatTwo: Record<string, number> = {};
  const later: Record<number, number> = {};
  let formatOne = 0;
  let notAnEnvelope = 0;
  for (const ref of refs) {
    let envelope: EncryptedSecret;
    try {
      envelope = envelopeIn(ref);
    } catch {
      notAnEnvelope += 1;
      continue;
    }
    if (envelope.v === 1) formatOne += 1;
    else if (envelope.v === 2 && isKeyId(envelope.k)) formatTwo[envelope.k] = (formatTwo[envelope.k] ?? 0) + 1;
    else if (Number.isInteger(envelope.v) && envelope.v > 2) later[envelope.v] = (later[envelope.v] ?? 0) + 1;
    else notAnEnvelope += 1;
  }
  return { formatTwo, formatOne, later, notAnEnvelope };
}

/**
 * The counts as `operator.sh secrets` says them, each key id said as the
 * current key, the previous key, or a key this deployment does not hold. The
 * rows a finished rotation needs at zero (the previous key's, format 1) are
 * said at zero rather than left out; the rest only when there are some.
 */
export function formatCountLines(counts: FormatCounts, env: NodeJS.ProcessEnv): string[] {
  const held = heldKeyIds(env);
  const lines: string[] = [];
  if (held.current) lines.push(`format 2 under the current key ${held.current}: ${counts.formatTwo[held.current] ?? 0}`);
  if (held.previous) lines.push(`format 2 under the previous key ${held.previous}: ${counts.formatTwo[held.previous] ?? 0}`);
  for (const [id, rows] of Object.entries(counts.formatTwo).sort()) {
    if (id === held.current || id === held.previous) continue;
    lines.push(`format 2 under key ${id}, which this deployment does not hold: ${rows}`);
  }
  lines.push(`format 1, which names no key: ${counts.formatOne}`);
  for (const [v, rows] of Object.entries(counts.later)) lines.push(`format ${v}, which this release does not read: ${rows}`);
  if (counts.notAnEnvelope > 0) lines.push(`not an envelope: ${counts.notAnEnvelope}`);
  return lines;
}

/** One row that could not be read, as the report shows it. */
export interface UnreadableSecret {
  readonly at: string;
  readonly id: string;
  readonly label: string;
  readonly verdict: Exclude<SecretVerdict, 'readable'>;
  readonly remedy: string;
}

/** What one site's rows came to. */
export interface SiteTally {
  readonly site: SecretSite;
  readonly checked: number;
  readonly unreadable: readonly UnreadableSecret[];
  /** Readable rows only the previous key read (workplan 0186 T4). */
  readonly readUnderPrevious: number;
}

/**
 * Judge every row of one site.
 *
 * Takes rows rather than a database, so the whole decision is testable without
 * one and the SQL stays in `find` where an operator can read it.
 */
export function tallySite(
  site: SecretSite,
  rows: readonly { id: string; label: string; ref: StoredRef }[],
): SiteTally {
  const unreadable: UnreadableSecret[] = [];
  let readUnderPrevious = 0;
  for (const row of rows) {
    const { verdict, underPrevious } = readSecretNamingKey(row.ref);
    if (underPrevious) readUnderPrevious += 1;
    if (verdict === 'readable') continue;
    unreadable.push(unreadableEntry(site, row.id, row.label, verdict));
  }
  return { site, checked: rows.length, unreadable, readUnderPrevious };
}

/**
 * One unreadable row as every report says it, with the remedy its verdict
 * earns: `operator.sh secrets`, and the rows `secrets rotate` leaves.
 */
export function unreadableEntry(
  site: SecretSite,
  id: string,
  label: string,
  verdict: Exclude<SecretVerdict, 'readable'>,
): UnreadableSecret {
  return {
    at: site.at,
    id,
    label,
    verdict,
    remedy:
      verdict === 'wrong-key'
        ? site.remedy(label)
        : verdict === 'later-format'
          ? `${label} was written by a later release, in a format this one does not read. ` +
            'Nothing is lost: run the release that wrote it (a deploy that went back without ' +
            'restoring the copy taken before it is the usual cause). Do not enter it again.'
          : `${label} does not hold an encryption envelope at all — the column is ` +
          'corrupt or was written by hand. Look at the row before changing anything; ' +
          'this is not the wrong-key case and re-entering credentials may not be the fix.',
  };
}

/**
 * The closing line, and it says the good news out loud.
 *
 * A report that lists only problems cannot be told apart from a report that did
 * not run — the same rule `operator.sh check` was written under. "Nothing
 * found" is the answer an operator is hoping for and it has to be printed.
 */
export function secretSummary(tallies: readonly SiteTally[]): string {
  const checked = tallies.reduce((n, t) => n + t.checked, 0);
  const bad = tallies.reduce((n, t) => n + t.unreadable.length, 0);
  if (checked === 0) {
    return 'No stored secrets at all. Nothing was checked, which is not the same as nothing being wrong.';
  }
  const underPrevious = tallies.reduce((n, t) => n + t.readUnderPrevious, 0);
  // Which key read them (workplan 0186 T4): the previous key can go only
  // once no row needs it, so a row it alone reads is said, never folded in.
  const underWhich =
    underPrevious === 0
      ? 'every one under the current key'
      : `${underPrevious} read only under the previous key, which therefore cannot be retired yet`;
  if (bad === 0) {
    return `All ${checked} stored secret(s) decrypt with the keys this deployment holds: ${underWhich}.`;
  }
  const wrongKey = tallies.reduce(
    (n, t) => n + t.unreadable.filter((u) => u.verdict === 'wrong-key').length,
    0,
  );
  const later = tallies.reduce(
    (n, t) => n + t.unreadable.filter((u) => u.verdict === 'later-format').length,
    0,
  );
  const malformed = bad - wrongKey - later;
  const why: string[] = [];
  if (wrongKey > 0) {
    why.push(
      `${wrongKey} of those failed the authentication tag: written under a different key, ` +
        'and unrecoverable. Every pass that needs one fails, once per tick, until the\n' +
        'credential is entered again.',
    );
  }
  if (later > 0) {
    why.push(`${later} of those a later release wrote, in a format this one does not read: nothing is lost.`);
  }
  if (malformed > 0 && wrongKey === 0) {
    why.push('None of them is a wrong-key failure, so this is corruption rather than a rotation.');
  }
  return `${bad} of ${checked} stored secret(s) CANNOT be read. Of the ${checked - bad} that can, ${underWhich}.\n` + why.join('\n');
}

/**
 * The one line `rotate-secret-key.sh` reads from `operator.sh secrets`
 * (workplan 0186 T5): counts and key ids, never a value.
 *
 *  - `unreadable`: rows no held key reads (`begin` refuses unless told how
 *    many to accept);
 *  - `under-previous`: readable rows only the previous key reads;
 *  - `previous-key-rows`: format-2 rows naming the previous key's id, read
 *    from the blobs without decrypting.
 *
 * `retire` refuses while either of the last two is above zero: a row still
 * needs the previous key.
 */
export function secretsProofLine(
  tallies: readonly SiteTally[],
  formats: readonly FormatCounts[],
  env: NodeJS.ProcessEnv,
): string {
  const held = heldKeyIds(env);
  const sum = (f: (t: SiteTally) => number) => tallies.reduce((n, t) => n + f(t), 0);
  const previousRows = held.previous ? formats.reduce((n, f) => n + (f.formatTwo[held.previous!] ?? 0), 0) : 0;
  return (
    `secrets-proof: checked=${sum((t) => t.checked)} unreadable=${sum((t) => t.unreadable.length)} ` +
    `under-previous=${sum((t) => t.readUnderPrevious)} previous-key-rows=${previousRows} ` +
    `format-one=${formats.reduce((n, f) => n + f.formatOne, 0)} ` +
    `current=${held.current ?? 'none'} previous=${held.previous ?? 'none'}`
  );
}
