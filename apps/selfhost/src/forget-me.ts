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
 * tokens are withdrawn at the provider; wipe first and anything the database
 * held is gone, with nothing left to revoke it with — permanently.
 *
 * But `down -v` takes only the database. The appliance's own credentials are in
 * its environment, `.env` beside the compose file, and the mapping files are in
 * the operator's `config/`: both survive it, and the Google tokens in `.env`
 * still work at Google. Until alpha.27 a run after the wipe refused and
 * withdrew nothing all the same (0006 §X, RSK-01 F1, left as it was in
 * alpha.26). Now, when it cannot read the database (nothing answers at the
 * address, there is none to name, it holds none of the appliance's tables or no
 * organisation, or there is no database in the PGlite directory), it withdraws
 * what its environment holds, as it does before
 * a wipe; says plainly what it could not read and why; lists what only the
 * operator can remove from the mapping files, or every provider's page when
 * those are gone too; and ends WITHOUT THE DATA, exit 2, never "Done": the
 * same empty database is also what the wrong address looks like, and the
 * ending says to run it again before deleting anything if nothing was deleted
 * yet. It never opens PGlite where there is no database, which would make one.
 *
 * And it never says "Done" over a failure. One outcome that could not be
 * withdrawn ends the run in NOT DONE, with exit 1, because the next thing an
 * operator does after "Done" is delete the data. Done is exit 0, and WITHOUT
 * THE DATA exit 2.
 *
 * ## Where it runs
 *
 * Where the appliance does, with the appliance's own settings: `forget-me.mjs`
 * beside `appliance.mjs`, in the image and in the Windows zip, from
 * 0.2.0-alpha.43 on (`scripts/package-appliance.mjs`). Until then it was in
 * neither, and the page sent an owner to a checkout, where the standard
 * appliance's database cannot be reached: its PostgreSQL publishes no port, and
 * its address is in no file but `compose.yml`. Followed to the letter, the
 * commands ended WITHOUT THE DATA over a database that was there.
 *
 * Usage, with docs/selfhost-ending-the-service.md for the whole of it (add
 * `-f deploy/selfhost/compose.pglite.yml` for the appliance without a server):
 *   docker compose -f deploy/selfhost/compose.yml run --rm app forget-me.mjs --dry-run  # report only
 *   docker compose -f deploy/selfhost/compose.yml run --rm app forget-me.mjs            # revoke, then report
 *   node.exe forget-me.mjs [--dry-run]                   # on Windows, in the appliance's folder
 *   pnpm --filter @openmig/selfhost forget-me [--dry-run]  # from a checkout
 */

import { existsSync, realpathSync } from 'node:fs';
import { posix, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createPgDb,
  pgDriver,
  createPgliteDb,
  CARRIED_FROM_POSTGRES_MAJOR,
  PGLITE_POSTGRES_MAJOR,
  holdPgliteLock,
  keptDirectories,
  pgVersionOf,
  pgliteLayout,
  PgliteLockHeld,
  type PgliteLock,
  type LedgerConnection,
  type LedgerDriver,
} from '@openmig/ledger';
import { HttpTokenRevoker } from '@openmig/connectors';
import {
  NO_REVOCATION,
  accessThatOutlivesErasure,
  identifiersWithRetirableCredentials,
  identifiersWithStandingGrants,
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

/** PostgreSQL's `undefined_table`: a database without the appliance's tables. */
const UNDEFINED_TABLE = '42P01';

/**
 * The connection errors that mean nothing answered at the address: the shape a
 * wipe leaves, its database container gone with it. A database that answers,
 * if only to refuse (a wrong password, no such database, too many
 * connections), is there, and stops the run before anything is withdrawn.
 */
const NO_ANSWER = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'ETIMEDOUT']);

/**
 * What this command could read of the appliance's database: its organisations
 * and the connection they came on, or, when it read none, why — in a sentence
 * for the operator. `done` gives back whatever was opened.
 */
interface TheData {
  readonly tenants: ReadonlyArray<{ id: string; name: string }>;
  readonly conn: LedgerConnection | null;
  readonly notRead: string | null;
  /**
   * The database is there and this release does not read it (a PostgreSQL 18 one, or one in the
   * middle of its move to 19): what it keeps is not withdrawn, and the run is not done. `notRead`
   * says the way on.
   */
  readonly stillThere?: true;
  readonly done: () => Promise<void>;
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function codeOf(err: unknown): unknown {
  if (typeof err !== 'object' || err === null) return undefined;
  const { code, errors } = err as { code?: unknown; errors?: unknown };
  // Node tries each address a name resolves to and, when all fail, throws an
  // AggregateError, whose own code can be missing: the first attempt's says it.
  if (code === undefined && Array.isArray(errors) && errors.length > 0) return codeOf(errors[0]);
  return code;
}

/**
 * The command an owner gives to stop the appliance, or to delete its data: compose's, with the files
 * the appliance of this storage is started with, or Windows' own task and script. The page gives the
 * same ones (`docs/selfhost-ending-the-service.md`), and its test holds the two together.
 */
export function ownersCommand(
  what: 'stop' | 'delete',
  pglite: boolean,
  windows = process.platform === 'win32',
): string {
  if (windows) {
    return what === 'stop' ? 'schtasks /End /TN OpenMigrateAppliance' : 'scripts\\uninstall-task.cmd -IncludeData';
  }
  const files = `-f deploy/selfhost/compose.yml${pglite ? ' -f deploy/selfhost/compose.pglite.yml' : ''}`;
  return `docker compose ${files} ${what === 'stop' ? 'stop app' : 'down -v'}`;
}

/**
 * The lock's pause between two looks, said once. A lock another container holds, or left, is watched
 * for over a minute before it is taken over or refused: a command that says nothing for that long
 * looks like one that hangs, and the next thing somebody does is stop it.
 */
function sayingThatItWaits(lockPath: string): (ms: number) => Promise<void> {
  let said = false;
  return async (ms) => {
    if (!said) {
      said = true;
      process.stdout.write(
        `The appliance's lock on its database is there (${lockPath}). Looking whether the appliance ` +
          'still runs: this takes up to a minute and a half.\n',
      );
    }
    await new Promise<void>((resolve) => setTimeout(resolve, ms));
  };
}

/** A message as a sentence: one full stop at its end, never two. */
function asSentence(text: string): string {
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

function nothingRead(why: string, close: () => Promise<void> = () => Promise.resolve()): TheData {
  return { tenants: [], conn: null, notRead: why, done: close };
}

/** No database, no kept 18 directory and no carry-over's work area: nothing of one at all. */
function nothingOfADatabase(layout: ReturnType<typeof pgliteLayout>): boolean {
  try {
    return pgVersionOf(layout.dir) === null && keptDirectories(layout).length === 0 && !existsSync(layout.work);
  } catch {
    return false; // what cannot be read is not nothing
  }
}

function thereButNotRead(why: string): TheData {
  return { tenants: [], conn: null, notRead: why, stillThere: true, done: () => Promise.resolve() };
}

/**
 * Open the storage the appliance uses and read its organisations.
 *
 * The shapes a wipe leaves are not failures here, they are answers: no
 * database where PGlite keeps one, no `DATABASE_URL` to name one, a database
 * that cannot be reached, one without the appliance's tables, one with no
 * organisation. Anything else a reachable database says goes up as it was,
 * before anything is withdrawn.
 */
async function readTheData(): Promise<TheData> {
  let opened: { driver: LedgerDriver; close: () => Promise<void> };
  if (process.env.SELFHOST_PERSISTENCE === 'pglite') {
    const dataDir = process.env.SELFHOST_PGLITE_DIR ?? '/data/pglite';
    const layout = pgliteLayout(dataDir);
    const noDatabase = `There is no database in ${dataDir} (SELFHOST_PGLITE_DIR).`;
    // The data root itself gone (`down -v`, a data root deleted): nothing can be writing there, and
    // the lock has nowhere to be made. The wiped-first case this command is for.
    if (!existsSync(layout.root)) return nothingRead(noDatabase);
    // Two processes writing one PGlite database damage it, and at its first start on PostgreSQL
    // 19 the appliance moves its directory: nothing here is looked at while it runs.
    let lock: PgliteLock;
    try {
      lock = await holdPgliteLock(layout.lock, { holder: 'forget-me', sleep: sayingThatItWaits(layout.lock) });
    } catch (err) {
      const code = codeOf(err);
      if (code === 'ENOENT') return nothingRead(noDatabase); // gone between the look and the lock
      // A data root nobody may write in (a read-only volume) cannot be written by the appliance
      // either: with nothing of a database in it, there is nothing to read.
      if ((code === 'EACCES' || code === 'EPERM' || code === 'EROFS') && nothingOfADatabase(layout)) {
        return nothingRead(noDatabase);
      }
      const refusal = `${messageOf(err)} Nothing has been withdrawn.`;
      // The lock's own words say to stop "the other one", of whichever program asks. Who that is on
      // an appliance, and how to stop it, is for this command to say.
      throw new Error(
        err instanceof PgliteLockHeld
          ? `${refusal}\nThe appliance has its database open for as long as it runs. Stop it, and run ` +
            `forget-me again:\n  ${ownersCommand('stop', true)}`
          : refusal,
        { cause: err },
      );
    }
    // Opening PGlite on a directory with no database in it makes one there, so
    // look first: every PostgreSQL data directory has PG_VERSION at its root.
    const major = pgVersionOf(layout.dir);
    if (major !== PGLITE_POSTGRES_MAJOR) {
      lock.release();
      if (major === null) {
        if (keptDirectories(layout).length > 0 || existsSync(layout.work)) {
          return thereButNotRead(
            `There is no database in ${dataDir} (SELFHOST_PGLITE_DIR) itself: it is in the middle of its ` +
              `move to PostgreSQL ${PGLITE_POSTGRES_MAJOR}, which an appliance of this release began and did not ` +
              'finish (workplan 0181). Start the appliance of this release once, so it finishes the move, stop ' +
              'it, and run forget-me again.',
          );
        }
        return nothingRead(`There is no database in ${dataDir} (SELFHOST_PGLITE_DIR).`);
      }
      // A PostgreSQL 18 directory is carried over by the appliance at its start, where its
      // lines are read, not here (workplan 0181 §3.1); this build's PGlite opens 19 only.
      return thereButNotRead(
        `The database in ${dataDir} (SELFHOST_PGLITE_DIR) was made by PostgreSQL ${major}, and this ` +
          `release reads PostgreSQL ${PGLITE_POSTGRES_MAJOR}. ` +
          (major === CARRIED_FROM_POSTGRES_MAJOR
            ? 'Start the appliance of this release once, so it carries the database over, stop it, and run ' +
              'forget-me again; or run the forget-me of 0.2.0-alpha.27 or older, which reads it, from a ' +
              'checkout of its tag.'
            : 'Run the forget-me of the release that made it.'),
      );
    }
    try {
      const made = await createPgliteDb({ dataDir });
      opened = {
        driver: made.driver,
        close: async () => {
          try {
            await made.close();
          } finally {
            lock.release();
          }
        },
      };
    } catch (err) {
      lock.release();
      // A database is there, and it would not open: not what a wipe leaves.
      throw new Error(
        `The database in ${dataDir} (SELFHOST_PGLITE_DIR) could not be opened: ` +
          `${asSentence(messageOf(err))} Nothing has been withdrawn.`,
        { cause: err },
      );
    }
  } else {
    const url = process.env.DATABASE_URL;
    if (!url) {
      return nothingRead(
        'DATABASE_URL is not set, and SELFHOST_PERSISTENCE is not `pglite`, so there is no database to read.',
      );
    }
    const db = createPgDb(url);
    opened = { driver: pgDriver(db.$pool), close: () => db.close() };
  }

  let conn: LedgerConnection;
  try {
    conn = await opened.driver.acquire();
  } catch (err) {
    if (NO_ANSWER.has(codeOf(err) as string)) {
      return nothingRead(`The database could not be reached (${messageOf(err)}).`, opened.close);
    }
    await opened.close();
    throw new Error(
      `The database answered, and refused the connection: ${asSentence(messageOf(err))} Nothing ` +
        'has been withdrawn. Set DATABASE_URL to the one the appliance uses, and run forget-me again. ' +
        'With Docker, compose.yml makes it from the POSTGRES_ lines in deploy/selfhost/.env.',
      { cause: err },
    );
  }
  const done = async (): Promise<void> => {
    conn.release();
    await opened.close();
  };
  try {
    const { rows } = await conn.query<{ id: string; name: string }>(
      `SELECT id, name FROM tenant ORDER BY name`,
      [],
    );
    return {
      tenants: rows,
      conn,
      notRead:
        rows.length === 0
          ? "The database holds no organisation: the data has been deleted, or this is not the appliance's database."
          : null,
      done,
    };
  } catch (err) {
    if (codeOf(err) === UNDEFINED_TABLE) {
      return { tenants: [], conn, notRead: "The database holds none of the appliance's tables.", done };
    }
    await done();
    throw err;
  }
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

/** The mapping files, or why there are none to read. */
function mappingsOrWhy(
  dir: string,
): { readonly mappings: LoadedMapping[] } | { readonly why: string; readonly cause?: unknown } {
  let mappings: LoadedMapping[];
  try {
    mappings = loadConfigDir(dir);
  } catch (err) {
    return {
      why: `The mapping files in ${dir} (CONFIG_DIR) could not be read: ${asSentence(messageOf(err))}`,
      cause: err,
    };
  }
  if (mappings.length === 0) return { why: `There is no mapping file in ${dir} (CONFIG_DIR).` };
  return { mappings };
}

/** The mapping files, or a refusal that says nothing has been withdrawn. */
function readMappings(dir: string): LoadedMapping[] {
  const read = mappingsOrWhy(dir);
  if ('why' in read) {
    throw new Error(
      `${read.why} Nothing has been withdrawn. This command takes the providers to list, and the ` +
        'Google tokens to expect, from the sources and targets the mapping files name, so set ' +
        'CONFIG_DIR to the directory the appliance reads.',
      { cause: read.cause },
    );
  }
  return read.mappings;
}

/** Every identifier the mapping files' sources and targets name. */
function identifiersIn(mappings: ReadonlyArray<LoadedMapping>): string[] {
  const ends = mappings.map((m) => everyEnd(m.config));
  return [
    ...ends.flatMap((e) => e.sources.map(sourceIdentifier)),
    ...ends.flatMap((e) => e.targets.map(targetIdentifier)),
  ];
}

/**
 * The half no software can do for them (T4b): what only the operator can
 * remove, for these identifiers. Credentials before consents: a consent is a
 * permission sitting unused, a live app password is a working way in.
 */
function writeWhatOnlyYouCanRemove(identifiers: Iterable<string>): void {
  const outliving = accessThatOutlivesErasure(identifiers, 'en');
  if (outliving.length === 0) return;
  process.stdout.write('\nOnly you can remove these — they are in your own accounts:\n');
  for (const item of outliving) {
    process.stdout.write(`\n  ${item.heading}\n    ${item.body}\n    Where: ${item.where}\n`);
  }
}

/** The environment's Google tokens, one line each, under their own heading. */
function writeEnvironmentOutcomes(fromEnvironment: ReadonlyArray<EnvironmentOutcome>, dryRun: boolean): void {
  process.stdout.write("\n=== Google refresh tokens in this command's environment ===\n");
  if (dryRun) process.stdout.write('(dry run — nothing has been revoked)\n');
  writeOutcomes(
    fromEnvironment.map((e) => ({ label: `${e.variable} (${e.outcome.kind})`, outcome: e.outcome })),
  );
}

/** How a run that withdrew what it could ends when the database could not be read. */
function withoutTheDataNext(pglite: boolean): string {
  return (
    'If you have already deleted the data, that is all forget-me can withdraw: remove what the ' +
    'list above names, in your own accounts, and then delete the file that holds the ' +
    "appliance's environment.\n" +
    (pglite
      ? 'If you have not deleted it, this is the wrong directory: set SELFHOST_PGLITE_DIR to the one ' +
        'the appliance keeps its database in, and run forget-me again BEFORE deleting anything.'
      : 'If you have not deleted it, this is the wrong database, or it is not running: set ' +
        'DATABASE_URL to the one the appliance uses, and run forget-me again BEFORE deleting anything.') +
    // Under compose nobody sets either: the files do, and one left out is how this comes about (an
    // appliance without a server, run with compose.yml alone, is given a new and empty one).
    ' With Docker that comes from the compose files: name the same -f files as you start the appliance with.\n'
  );
}

/**
 * The run when the database could not be read: after a wipe, or at the wrong
 * address. What the environment holds is withdrawn all the same; nothing is
 * read from the database, and the ending never says Done.
 */
async function forgetWithoutTheData(notRead: string, dryRun: boolean, stillThere = false): Promise<number> {
  process.stdout.write(`\n=== The appliance's database: not read ===\n${notRead}\n`);

  // The mapping files survive `down -v`. Where they are gone too, every token
  // that is set is still withdrawn: only the check for one a mapping reads,
  // and the list's precision, are lost, and the output says so.
  const files = mappingsOrWhy(process.env.CONFIG_DIR ?? DEFAULT_CONFIG_DIR);
  const mappings = 'mappings' in files ? files.mappings : [];

  const revoker = dryRun ? NO_REVOCATION : new HttpTokenRevoker();
  const fromEnvironment = await revokeEnvironmentTokens(mappings, process.env, revoker);
  if (fromEnvironment.length > 0) {
    writeEnvironmentOutcomes(fromEnvironment, dryRun);
  } else {
    process.stdout.write(
      "\nNo Google refresh token is set in this command's environment, so there was none to withdraw here.\n",
    );
  }

  if ('why' in files) {
    process.stdout.write(
      `\n${files.why}\nSo this run could not tell which Google tokens a mapping reads, and one ` +
        'that is not set where it runs may still work at Google. The list below is every provider ' +
        'this software works with, not only the ones you used.\n',
    );
    writeWhatOnlyYouCanRemove([...identifiersWithStandingGrants(), ...identifiersWithRetirableCredentials()]);
  } else {
    writeWhatOnlyYouCanRemove([...identifiersIn(mappings), ...fromEnvironment.map((e) => e.outcome.kind)]);
  }

  const failed = summariseRevocations(fromEnvironment.map((e) => e.outcome)).failed;
  if (failed > 0) {
    process.stdout.write(
      (dryRun
        ? '\nDry run complete. Nothing was revoked.\n' +
          `NOT DONE. A real run could not withdraw ${failed} of the credentials above either (the ` +
          'lines marked failed).\n'
        : `\nNOT DONE. ${failed} of the credentials above could not be withdrawn (the lines marked ` +
          'failed), and may still work at the provider.\n') +
        'Do what each failed line says and run forget-me again, or remove that access yourself ' +
        'where the list above says. If you have not deleted the data, do not delete it until then.\n',
    );
    return 1;
  }

  if (stillThere) {
    // The database is there, and holds what this run did not read: never "Done", never "delete".
    process.stdout.write(
      (dryRun
        ? '\nDry run complete. Nothing was revoked.\n' +
          "NOT DONE. A real run would not read the appliance's database either: it is still there, and " +
          'what it keeps would not be withdrawn. Do what the line about the database above says first.\n'
        : "\nNOT DONE. The appliance's database is still there, and this run did not read it, so what it " +
          'keeps was not withdrawn. Do what the line about the database above says, and run forget-me ' +
          'again. Do not delete the data until then.\n'),
    );
    return 1;
  }

  process.stdout.write(
    (dryRun
      ? '\nDry run complete. Nothing was revoked.\n' +
        "WITHOUT THE DATA. forget-me could not read the appliance's database, so a real run would " +
        'withdraw only what it finds in its own environment, which is where the appliance keeps ' +
        'its credentials.\n'
      : "\nWITHOUT THE DATA. forget-me could not read the appliance's database, so it withdrew only " +
        'what it found in its own environment, which is where the appliance keeps its credentials.\n') +
      withoutTheDataNext(process.env.SELFHOST_PERSISTENCE === 'pglite'),
  );
  return 2;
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
  const data = await readTheData();
  try {
    if (data.notRead !== null || data.conn === null) {
      // The wiped-first case, or the wrong address: say what could not be
      // read, and still withdraw what the environment holds.
      return await forgetWithoutTheData(data.notRead ?? 'The database could not be read.', dryRun, data.stillThere === true);
    }
    const conn = data.conn;

    // Read before anything is withdrawn: a directory that cannot be read
    // stops the run while nothing irreversible has happened yet.
    const mappings = readMappings(process.env.CONFIG_DIR ?? DEFAULT_CONFIG_DIR);

    // `NO_REVOCATION` for a dry run: the reporting is identical, and the whole
    // point of asking first is that nothing is withdrawn yet.
    const revoker = dryRun ? NO_REVOCATION : new HttpTokenRevoker();
    const everything: RevocationOutcome[] = [];

    for (const tenant of data.tenants) {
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
      everything.push(...fromEnvironment.map((e) => e.outcome));
      writeEnvironmentOutcomes(fromEnvironment, dryRun);
    }

    // For the providers the mapping files name, and Google's for a token
    // found in the environment.
    writeWhatOnlyYouCanRemove([...identifiersIn(mappings), ...fromEnvironment.map((e) => e.outcome.kind)]);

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
        : `\nDone. You may now delete the data: ${ownersCommand('delete', process.env.SELFHOST_PERSISTENCE === 'pglite')}\n` +
            '(or the database itself, where the appliance runs another way).\n' +
            'Anything listed above as still yours to remove will survive that — it is not ours to reach.\n',
    );
    return 0;
  } finally {
    await data.done();
  }
}

/**
 * Whether Node was asked to run this file, so the tests can import `forgetMe`
 * without it firing. The script's path against this module's own, each in the
 * platform's form. Until alpha.27 the module's URL was matched against the
 * script's path from its first '/', which a Windows path, having none, never
 * matched: there `forget-me` printed nothing and exited 0.
 */
export function isTheScript(
  scriptPath: string | undefined,
  moduleUrl: string,
  windows = process.platform === 'win32',
): boolean {
  if (!scriptPath) return false;
  const own = fileURLToPath(moduleUrl, { windows });
  if (windows) return own.toLowerCase() === win32.resolve(scriptPath).toLowerCase();
  const given = posix.resolve(scriptPath);
  if (own === given) return true;
  try {
    // Node runs the script by its real path, which a symlink on the way differs from.
    return own === realpathSync(given);
  } catch {
    return false;
  }
}

if (isTheScript(process.argv[1], import.meta.url)) {
  forgetMe(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exit(1);
    });
}
