// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Ending the service on the appliance (workplan 0085 T9).
 *
 * ## Why this is a command and not a screen
 *
 * On the managed service, erasure is a staged flow — close, a window in which
 * to change your mind, then a purge that leaves a receipt. Three quarters of
 * that does not transfer, and pretending otherwise would be theatre:
 *
 *   - **the window** exists so a mistaken click can be caught. The operator of
 *     an appliance has root. They do not need our permission to delete, and we
 *     could not withhold it;
 *   - **the receipt** is evidence WE produce for a customer. Here the operator
 *     is the customer. A receipt we generate proves nothing to them that they
 *     did not already know;
 *   - **invoice retention** is a tax obligation on us as a processor. A
 *     self-hoster has their own, different one, and it is not ours to guess.
 *
 * Hard rule 5 says the editions must not differ. They genuinely do here, and
 * the workplan's instruction was to decide that rather than inherit it.
 *
 * ## What DOES transfer, and is the whole reason this exists
 *
 * `docker compose down -v` destroys our copy of a credential and does nothing
 * whatever to the grant it authenticates with. A Google refresh token still
 * mints access tokens. A Nextcloud app password still logs in. The operator
 * wipes the disk, believes they are finished, and has left working ways into
 * their own accounts behind — which is precisely what 0085 T4a/T4b exist to
 * prevent, and the appliance had no way to do either.
 *
 * ## Where the appliance keeps them: its environment, not its database
 *
 * The appliance never writes a credential to its database. A mapping names
 * its secrets by environment variable, and the Google sources read their
 * refresh tokens from four of them (`GOOGLE_TOKENS_IN_THE_ENVIRONMENT`). Until
 * 2026-12-01 this command read only the database's credential columns, so on
 * an appliance it withdrew nothing, said every connection "had nothing
 * stored", and then said "Done" (an outside, read-only check of 2026-12-01,
 * RSK-01 F1). It now hands each of those tokens it finds in its own
 * environment to the same revoker, one outcome per token, and a mapping that
 * reads one this command cannot see is a failure with its reason, never a
 * quiet nothing. The database is still read, for a deployment old enough to
 * hold a credential there.
 *
 * What only the operator can remove is listed from the sources and targets the
 * mapping files name, read from the directory the appliance reads. The
 * connection rows the appliance writes say `imap` and `jmap` whatever the
 * source is, and a list built from them sent a Gmail migration to look for a
 * mail password and never to Google.
 *
 * ## The ordering is the point, and it is not recoverable
 *
 * Revocation needs the credentials the wipe destroys. Run it FIRST and the
 * tokens are withdrawn at the provider; wipe first and there is nothing left to
 * revoke with — permanently. So this refuses, loudly, when there is nothing to
 * read, rather than printing a cheerful summary of zero connections and letting
 * somebody believe they were done. A refusal that explains the loss is the only
 * useful thing left to say at that point.
 *
 * And it never says "Done" over a failure. One outcome that could not be
 * withdrawn ends the run in NOT DONE, with a non-zero exit, because the next
 * thing an operator does after "Done" is delete the data.
 *
 * Usage:
 *   pnpm --filter @openmig/selfhost forget-me            # revoke, then report
 *   pnpm --filter @openmig/selfhost forget-me --dry-run  # report only
 */

import { createPgDb, pgDriver, createPgliteDb, type LedgerDriver } from '@openmig/ledger';
import { HttpTokenRevoker } from '@openmig/connectors';
import {
  NO_REVOCATION,
  accessThatOutlivesErasure,
  summariseRevocations,
  type MappingConfig,
  type RevocationOutcome,
  type SourceConfig,
  type TargetConfig,
  type TokenRevoker,
} from '@openmig/shared';
import { revokeStoredCredentials } from '@openmig/orchestration/revoke-stored-credentials';
import { ENV_GMAIL_CREDENTIAL_NAMES } from '@openmig/orchestration/gmail-source-factory';
import { ENV_GOOGLE_CREDENTIAL_NAMES } from '@openmig/orchestration/drive-source-factory';
import {
  ENV_GOOGLE_CALENDAR_CREDENTIAL_NAMES,
  ENV_GOOGLE_CONTACTS_CREDENTIAL_NAMES,
} from '@openmig/orchestration/google-dav-source-factory';
import { ENV_GOOGLE_DWD_KEY_NAME } from '@openmig/orchestration/google-dwd';
import { DEFAULT_CONFIG_DIR, loadConfigDir, type LoadedMapping } from './config-dir.ts';

/** Everything this command needs to know about the appliance's storage. */
async function openStorage(): Promise<{ driver: LedgerDriver; close: () => Promise<void> }> {
  if (process.env.SELFHOST_PERSISTENCE === 'pglite') {
    const made = await createPgliteDb({
      dataDir: process.env.SELFHOST_PGLITE_DIR ?? '/data/pglite',
    });
    return { driver: made.driver, close: made.close };
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set, and SELFHOST_PERSISTENCE is not `pglite`. This command has to ' +
        'read the credentials before they are destroyed, so it needs to reach the same storage ' +
        'the appliance uses.',
    );
  }
  const db = createPgDb(url);
  return { driver: pgDriver(db.$pool), close: () => db.close() };
}

/**
 * The Google refresh tokens the appliance reads from its environment: the
 * variable, the connection kind the revoker knows the token by, and the
 * mapping source type that reads it. The names come from the factories that
 * read them, so this list cannot name a variable the appliance does not use.
 */
export const GOOGLE_TOKENS_IN_THE_ENVIRONMENT: ReadonlyArray<{
  readonly variable: string;
  readonly kind: string;
  readonly sourceType: SourceConfig['type'];
}> = [
  { variable: ENV_GMAIL_CREDENTIAL_NAMES.refreshToken, kind: 'gmail', sourceType: 'gmail' },
  { variable: ENV_GOOGLE_CREDENTIAL_NAMES.refreshToken, kind: 'google_drive', sourceType: 'google-drive' },
  {
    variable: ENV_GOOGLE_CALENDAR_CREDENTIAL_NAMES.refreshToken,
    kind: 'google_calendar',
    sourceType: 'google-calendar',
  },
  {
    variable: ENV_GOOGLE_CONTACTS_CREDENTIAL_NAMES.refreshToken,
    kind: 'google_contacts',
    sourceType: 'google-contacts',
  },
];

/** Where Google lists the apps an account has let in, and takes one out. */
const GOOGLE_PERMISSIONS = 'https://myaccount.google.com/permissions';

/** One token from the environment, and what became of it. */
export interface EnvironmentOutcome {
  readonly variable: string;
  readonly outcome: RevocationOutcome;
}

/**
 * The identifier `accessThatOutlivesErasure` knows a source by. A switch over
 * every type, so a new source type is a compile error here rather than a
 * provider this list silently never names.
 */
export function sourceIdentifier(source: SourceConfig): string {
  switch (source.type) {
    case 'imap-oauth2':
      // OAuth on this type is Microsoft's (the token comes from an Entra
      // registration); a login is a mail password, wherever the server is.
      return source.auth.kind === 'xoauth2' ? 'o365' : 'imap';
    case 'graph-mail':
    case 'graph-calendar':
    case 'graph-contacts':
    case 'graph-todo':
    case 'graph-drive':
      return 'graph';
    case 'gmail':
    case 'google-drive':
    case 'google-calendar':
    case 'google-contacts':
    case 'google':
    case 'microsoft':
    case 'dropbox':
    case 'box':
    case 'archive':
    case 'caldav':
    case 'carddav':
    case 'webdav':
      return source.type;
  }
}

/** The same, for a target: every target authenticates with a password or a token of its own. */
export function targetIdentifier(target: TargetConfig): string {
  switch (target.type) {
    case 'imap-dav':
      return 'imap';
    case 'jmap':
    case 'caldav':
    case 'carddav':
    case 'webdav':
      return target.type;
  }
}

/** Every source and target a mapping names: its own, and each domain's, switched on or not. */
function everyEnd(config: MappingConfig): { sources: SourceConfig[]; targets: TargetConfig[] } {
  const domains = Object.values(config.domains ?? {});
  return {
    sources: [config.source, ...domains.map((d) => d.source)],
    targets: [config.target, ...domains.map((d) => d.target)],
  };
}

/** The sources the appliance reads: the mapping's own, and each switched-on domain's. */
function sourcesInUse(config: MappingConfig): SourceConfig[] {
  const domains = Object.values(config.domains ?? {}).filter((d) => d.enabled);
  return [config.source, ...domains.map((d) => d.source)];
}

/**
 * Withdraw the Google refresh tokens in `env`, one outcome per token.
 *
 * Every one that is set goes to the revoker, read by a mapping or not: a token
 * no mapping reads any more still works at Google. One that a mapping reads
 * and that is NOT set is a failure with its reason — this command cannot see
 * it, so nothing was withdrawn — except under domain-wide delegation, which
 * holds no refresh token at all and is ended in the Workspace Admin console.
 */
export async function revokeEnvironmentTokens(
  mappings: ReadonlyArray<LoadedMapping>,
  env: Readonly<Record<string, string | undefined>>,
  revoker: TokenRevoker,
): Promise<EnvironmentOutcome[]> {
  const read = new Set(mappings.flatMap((m) => sourcesInUse(m.config).map((s) => s.type)));
  const delegated = Boolean(env[ENV_GOOGLE_DWD_KEY_NAME]?.trim());
  const outcomes: EnvironmentOutcome[] = [];
  for (const { variable, kind, sourceType } of GOOGLE_TOKENS_IN_THE_ENVIRONMENT) {
    const token = env[variable]?.trim();
    if (token) {
      outcomes.push({ variable, outcome: await revoker.revoke({ kind, credentials: { refreshToken: token } }) });
    } else if (read.has(sourceType) && delegated) {
      outcomes.push({
        variable,
        outcome: {
          kind,
          status: 'unsupported',
          reason:
            `${variable} is not set and ${ENV_GOOGLE_DWD_KEY_NAME} is: the appliance reads Google as a ` +
            'service account under domain-wide delegation, which holds no refresh token to withdraw. ' +
            'A Workspace administrator ends it by deleting the entry in the Admin console (Security → ' +
            'Access and data control → API controls → Domain-wide delegation), and the key with it.',
        },
      });
    } else if (read.has(sourceType)) {
      outcomes.push({
        variable,
        outcome: {
          kind,
          status: 'failed',
          reason:
            `a mapping reads Google with the refresh token in ${variable}, and ${variable} is not set ` +
            'where forget-me runs, so nothing was withdrawn. Run forget-me again with the ' +
            `appliance's environment, or remove the access yourself at ${GOOGLE_PERMISSIONS}.`,
        },
      });
    }
  }
  return outcomes;
}

/** The mapping files, or a refusal that says nothing has been withdrawn. */
function readMappings(dir: string): LoadedMapping[] {
  let mappings: LoadedMapping[];
  try {
    mappings = loadConfigDir(dir);
  } catch (err) {
    throw new Error(
      `Could not read the mapping files in ${dir} (CONFIG_DIR): ` +
        `${err instanceof Error ? err.message : String(err)}. Nothing has been withdrawn. This ` +
        'command takes the providers to list, and the Google tokens to expect, from the sources ' +
        'and targets those files name, so set CONFIG_DIR to the directory the appliance reads.',
      { cause: err },
    );
  }
  if (mappings.length === 0) {
    throw new Error(
      `There is no mapping file in ${dir} (CONFIG_DIR). Nothing has been withdrawn. This command ` +
        'takes the providers to list, and the Google tokens to expect, from the sources and ' +
        'targets the mapping files name, so set CONFIG_DIR to the directory the appliance reads.',
    );
  }
  return mappings;
}

function writeOutcomes(lines: ReadonlyArray<{ label: string; outcome: RevocationOutcome }>): void {
  const summary = summariseRevocations(lines.map((l) => l.outcome));
  process.stdout.write(
    `\nrevocation: ${summary.revoked} revoked, ${summary.unsupported} not supported by the ` +
      `provider, ${summary.failed} failed, ${summary.no_credential} had nothing stored\n`,
  );
  for (const { label, outcome } of lines) {
    const reason = outcome.reason ? ` — ${outcome.reason}` : '';
    process.stdout.write(`  - ${label}: ${outcome.status}${reason}\n`);
  }
}

export async function forgetMe(argv: readonly string[] = []): Promise<number> {
  const dryRun = argv.includes('--dry-run');
  const { driver, close } = await openStorage();
  const conn = await driver.acquire();
  try {
    const tenants = await conn.query<{ id: string; name: string }>(
      `SELECT id, name FROM tenant ORDER BY name`,
      [],
    );

    if (tenants.rows.length === 0) {
      // The wiped-first case. Say what has been lost rather than reporting a
      // tidy nothing — this is the one moment where a reassuring summary would
      // do real harm.
      process.stderr.write(
        [
          'REFUSING: there are no tenants in this appliance.',
          '',
          'If you have already wiped the data (docker compose down -v, or deleting the PGlite',
          'directory), the credentials this command would have revoked are gone with it. They',
          'were the only copy we held — and the GRANTS they authenticate with are not affected',
          'by deleting them. They are still live, in your providers, right now.',
          '',
          'Nothing here can withdraw them any more. You have to do it by hand, in each',
          "provider's own console:",
          '',
          `  Google      ${GOOGLE_PERMISSIONS}`,
          '  Microsoft   https://entra.microsoft.com -> Enterprise applications -> Permissions',
          '  Dropbox     https://www.dropbox.com/account/connected_apps',
          '  Nextcloud   Settings -> Security -> Devices & sessions (app passwords)',
          '  Proton      Account -> Security -> App passwords',
          '',
          'If instead this is simply the wrong database, set DATABASE_URL (or',
          'SELFHOST_PERSISTENCE=pglite and SELFHOST_PGLITE_DIR) to the one the appliance uses',
          'and run this again BEFORE deleting anything.',
          '',
        ].join('\n'),
      );
      return 2;
    }

    // Read before anything is withdrawn: a directory that cannot be read
    // stops the run while nothing irreversible has happened yet.
    const mappings = readMappings(process.env.CONFIG_DIR ?? DEFAULT_CONFIG_DIR);

    // `NO_REVOCATION` for a dry run: the reporting is identical, and the whole
    // point of asking first is that nothing is withdrawn yet.
    const revoker = dryRun ? NO_REVOCATION : new HttpTokenRevoker();
    const everything: RevocationOutcome[] = [];

    for (const tenant of tenants.rows) {
      // Said in the heading: on an appliance these rows hold nothing, and
      // their kinds are the `imap` and `jmap` it writes whatever the source is.
      process.stdout.write(`\n=== ${tenant.name} (${tenant.id}), credentials kept in the database ===\n`);
      if (dryRun) process.stdout.write('(dry run — nothing has been revoked)\n');

      const outcomes = await revokeStoredCredentials(conn, tenant.id, revoker);
      everything.push(...outcomes);
      writeOutcomes(outcomes.map((o) => ({ label: o.kind, outcome: o })));
    }

    // The appliance's own credentials: one environment, whichever tenant the
    // mappings name, so one block for it.
    const fromEnvironment = await revokeEnvironmentTokens(mappings, process.env, revoker);
    if (fromEnvironment.length > 0) {
      process.stdout.write("\n=== Google refresh tokens in this command's environment ===\n");
      if (dryRun) process.stdout.write('(dry run — nothing has been revoked)\n');
      everything.push(...fromEnvironment.map((e) => e.outcome));
      writeOutcomes(
        fromEnvironment.map((e) => ({ label: `${e.variable} (${e.outcome.kind})`, outcome: e.outcome })),
      );
    }

    // The half no software can do for them (T4b), for the providers the
    // mapping files name, and Google's for a token found in the environment.
    // Credentials before consents: a consent is a permission sitting unused, a
    // live app password is a working way in.
    const ends = mappings.map((m) => everyEnd(m.config));
    const outliving = accessThatOutlivesErasure(
      [
        ...ends.flatMap((e) => e.sources.map(sourceIdentifier)),
        ...ends.flatMap((e) => e.targets.map(targetIdentifier)),
        ...fromEnvironment.map((e) => e.outcome.kind),
      ],
      'en',
    );
    if (outliving.length > 0) {
      process.stdout.write('\nOnly you can remove these — they are in your own accounts:\n');
      for (const item of outliving) {
        process.stdout.write(`\n  ${item.heading}\n    ${item.body}\n    Where: ${item.where}\n`);
      }
    }

    const failed = summariseRevocations(everything).failed;
    if (failed > 0) {
      // NEVER "You may now delete" over a failure: deleting is what somebody
      // does next, and the credential above may still work at the provider.
      process.stdout.write(
        (dryRun
          ? '\nDry run complete. Nothing was revoked.\n' +
            `NOT DONE. A real run could not withdraw ${failed} of the credentials above either (the ` +
            'lines marked failed).\n'
          : `\nNOT DONE. ${failed} of the credentials above could not be withdrawn (the lines marked ` +
            'failed), and may still work at the provider.\n') +
          'Do not delete the data yet. Do what each failed line says and run forget-me again, ' +
          'or remove that access yourself where the list above says. Delete the data only after that.\n',
      );
      return 1;
    }

    process.stdout.write(
      dryRun
        ? '\nDry run complete. Nothing was revoked. Re-run without --dry-run to withdraw what can be withdrawn.\n'
        : '\nDone. You may now delete the data (docker compose down -v, or remove the PGlite directory).\n' +
            'Anything listed above as still yours to remove will survive that — it is not ours to reach.\n',
    );
    return 0;
  } finally {
    conn.release();
    await close();
  }
}

// Only when run directly, so the tests can import `forgetMe` without it firing.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^.*?(?=\/)/, ''))) {
  forgetMe(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exit(1);
    });
}
