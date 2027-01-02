// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A MIGRATION THAT STOPPED UNTIL SOMEBODY ACTS IS TOLD, ONCE (2026-12-23).
 *
 * Until then managed told nobody. A Google connection ends after about seven
 * days while the service's app is in Google's test phase; from then on every
 * pass failed, the back-off slowed the tries to one a day, and the people who
 * run the migration found out when they next opened the app. The mail about a
 * migration that keeps failing (`runs_failing`) was the appliance's only.
 *
 * Asked by a pass that failed, once its run row is closed
 * (`run-delta-sync.ts`):
 *
 * 1. **For which causes.** The ones only a person can end (`onlyAPersonEnds`):
 *    the same the back-off slows a migration for. A rate limit, a spent day and
 *    a fault of ours send nothing. Nor does an account's server that is away,
 *    until it has been away for a day (2026-12-30): a night's work on it ends by
 *    itself, and one that was closed or moved does not.
 * 2. **When.** At once for a sign-in that ended (`auth_expired`): nothing but a
 *    person brings it back. At the third pass that fails for the other causes,
 *    the appliance's threshold, since one bad pass is usually a blip.
 * 3. **Once.** Read from the run rows, which say of every pass which data types
 *    got through and why the others failed ({@link whatIsNewlyStopped}). A pass
 *    is said by the row in which a data type's streak reaches that moment, and
 *    a streak reaches it in one row only. No other row of the migration is
 *    being written meanwhile: its passes are a queue of one.
 * 4. **To whom.** The organisation's active owners and admins, in its language,
 *    as the first-copy email reads them.
 * 5. **What it says.** Which migration and whose, which provider, that nothing
 *    was lost, and the page and the button that bring it back
 *    (`migration_needs_you` in `@openmig/shared`). Never what the provider
 *    said: it can name a person's folders and files (ADR-0035 decision 5).
 *
 * **A mail is owed until it went.** The first-copy email is claimed whatever
 * its send does, because it is about something that happened. This one is about
 * something that stands: the migration is still stopped an hour later. So the
 * pass closes its row saying that nobody was told (`run.stats.notTold`, in the
 * same write that says why it failed), and that goes once the mail server took
 * the mail, or when there was nothing new to say. A row that keeps it is owed:
 * its mail was refused, had no channel or found nobody to go to, or the worker
 * stopped before it was sent. The next pass that fails sends it, the queue's
 * next try of the same pass first.
 *
 * **What can still happen is a second copy, not a lost one.** It takes a worker
 * or a database that stops between the mail server taking the mail and the note
 * going, or an answer of the mail server that never came. Until 2026-12-24 the
 * row was written off as it was closed, and a worker stopped before the mail
 * lost it. A second copy costs somebody a moment. A mail nobody got costs the
 * days until they open the app, which is what this mail is for.
 */
import type { Pool } from 'pg';
import { and, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import { SecretStore } from '@openmig/core/secret-store';
import { organisationIsOpen, ranAsAPass, readPathPhases, withTenant, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import * as schemaPg from '@openmig/ledger/schema-pg';
import { person, personMigration } from '@openmig/managed/schema-managed';
import { BILLABLE_RUN_KINDS, holdsAtCeiling, readGrantedBy, whomToTell } from '@openmig/managed';
import {
  credentialFieldsFor,
  DISCOVERY_DOMAINS,
  FAILURE_CATEGORIES,
  isFailureSide,
  log,
  onlyAPersonEnds,
  providerDisplayName,
  renderEvent,
  wizardTypeForConnectionKind,
  type DiscoveryDomain,
  type FailureCategory,
  type FailureSide,
  type MappingRef,
  type NotificationLocale,
  type StoppedOn,
  loggableWords,
} from '@openmig/shared';
import { firstCopyChannel, type FirstCopyDeps } from './the-first-copy-email.ts';
import { whereTheAppIs } from './where-the-app-is.ts';

/** What asking came to, for the pass's log. */
export type NeedsYouAnswer =
  /** Nothing only a person can end, or not often enough yet, or said before. */
  | 'nothing_new'
  /** The migration runs no passes any more: paused, its grant taken back, or its organisation closed. */
  | 'not_running'
  | 'sent'
  /** No channel is configured to send it on. */
  | 'no_channel'
  /** The organisation has no active owner or admin to send it to. */
  | 'no_recipients';

/**
 * Why one data type failed in a pass, as `run-delta-sync.ts` keeps it on the
 * run row (`run.stats.failed`, by data type): the category and the side, never
 * the words.
 */
export interface WhyItFailed {
  readonly category: FailureCategory;
  readonly side?: FailureSide;
}

/** One run row, as the streaks read it. */
export interface PassRow {
  /** The pass it is of: the runner's id for the job, one for all its quick retries, or the row's own. */
  readonly pass: string;
  /** When it began. */
  readonly at: Date;
  /** The data types that got through. */
  readonly gotThrough: readonly string[];
  /** The data types that failed, and why. */
  readonly failed: Readonly<Record<string, WhyItFailed>>;
  /** Nobody was told of what this row is the first to say: its mail is still owed. */
  readonly notTold: boolean;
}

/** What a migration newly stopped on: one account, or one cause, and its data types. */
export interface NewlyStopped {
  readonly why: 'expired' | 'failing';
  readonly side?: FailureSide;
  readonly domains: readonly DiscoveryDomain[];
}

/** How many passes in a streak make another cause worth a mail: the appliance's (`createFailureStreakGate`). */
const THIRD_PASS = 3;

/** How long an account's server may be away before that is told. */
const A_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How many of a migration's newest rows are read. A streak may have started
 * before them, and that changes nothing: read from any row of it on, a streak
 * that goes on reaches its moment again within the first rows read, so the
 * newest row is never taken for the first to say it. A day of a server that is
 * away is at most 288 of them: a pass every fifteen minutes, the shortest pace
 * there is, with its two quick retries.
 */
const NEWEST_ROWS = 500;

type Cause = Pick<NewlyStopped, 'why' | 'side'>;

/** One account, or one cause: a side the pass could not tell may be either. */
const same = (a: Cause, b: Cause): boolean =>
  a.why === b.why && (a.side === undefined || b.side === undefined || a.side === b.side);

/**
 * What the NEWEST of these rows is the first to say, oldest row first; empty
 * when there is nothing new.
 *
 * **A streak is one data type's**: its rows since it last got through. Not the
 * migration's, because the other data types may be fine: a calendar the
 * destination has refused for weeks must not be why nobody hears that the
 * sign-in ended.
 *
 * It says a cause once: a sign-in that ended by its first row, another cause by
 * the first row of the third pass that failed on one, and a server that is away
 * by the first row of such a third pass that is a day after the first. The
 * runner's quick retries are rows of the same pass and count as one.
 *
 * And one dead account is one mail. It takes the data types down one after the
 * other, over two passes when it dies halfway through the first. So a data type
 * says nothing new while another one, failing in this same row, was told of the
 * same cause and has not got through since.
 */
export function whatIsNewlyStopped(rows: readonly PassRow[]): NewlyStopped[] {
  /** By data type, since it last got through: what was told, the passes that failed on another cause, and those that found a server away. */
  const told = new Map<string, Cause[]>();
  const failing = new Map<string, Set<string>>();
  const away = new Map<string, { readonly since: Date; readonly passes: Set<string> }>();
  let said: Array<Cause & { readonly domain: string }> = [];
  for (const row of rows) {
    for (const domain of row.gotThrough) {
      told.delete(domain);
      failing.delete(domain);
      away.delete(domain);
    }
    const reached: Array<Cause & { readonly domain: string }> = [];
    for (const [domain, { category, side }] of Object.entries(row.failed)) {
      const isAway = category === 'network';
      if (!isAway && !onlyAPersonEnds(category)) continue;
      const cause: Cause = { why: category === 'auth_expired' ? 'expired' : 'failing', ...(side ? { side } : {}) };
      if (isAway) {
        const { since, passes } = away.get(domain) ?? { since: row.at, passes: new Set<string>() };
        away.set(domain, { since, passes: passes.add(row.pass) });
        if (passes.size < THIRD_PASS || row.at.getTime() - since.getTime() < A_DAY_MS) continue;
      } else if (cause.why === 'failing') {
        const passes = failing.get(domain) ?? new Set<string>();
        failing.set(domain, passes.add(row.pass));
        if (passes.size < THIRD_PASS) continue;
      }
      if (!(told.get(domain) ?? []).some((c) => same(c, cause))) reached.push({ ...cause, domain });
    }
    const alreadyTold = Object.keys(row.failed).flatMap((domain) => told.get(domain) ?? []);
    said = reached.filter((cause) => !alreadyTold.some((c) => same(c, cause)));
    if (row.notTold) continue;
    for (const { domain, ...cause } of reached) told.set(domain, [...(told.get(domain) ?? []), cause]);
  }

  // One entry per account or cause, a side the pass could not tell with the one it could.
  const together: Array<Cause & { domains: string[] }> = [];
  for (const { domain, ...cause } of [...said].sort((a, b) => Number(a.side === undefined) - Number(b.side === undefined))) {
    const found = together.find((t) => same(t, cause));
    if (found) found.domains.push(domain);
    else together.push({ ...cause, domains: [domain] });
  }
  return together.map(({ domains, ...cause }) => ({ ...cause, domains: DISCOVERY_DOMAINS.filter((d) => domains.includes(d)) }));
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** `run.stats.failed` as a row carries it, read defensively: a row from before it was kept has none. */
function whyItFailed(kept: unknown): Record<string, WhyItFailed> {
  if (!isRecord(kept)) return {};
  const out: Record<string, WhyItFailed> = {};
  for (const [domain, why] of Object.entries(kept)) {
    if (!isRecord(why)) continue;
    const category = FAILURE_CATEGORIES.find((c) => c === why.category);
    if (category === undefined) continue;
    out[domain] = { category, ...(typeof why.side === 'string' && isFailureSide(why.side) ? { side: why.side } : {}) };
  }
  return out;
}

/** The migration's newest rows up to this pass's own, oldest first: the passes that copy, as the back-off counts them. */
async function rowsUpTo(db: PgDatabase, tenantId: string, mappingId: string, runId: string): Promise<PassRow[]> {
  const { run } = schemaPg;
  const [mine] = await db
    .select({ startedAt: run.startedAt })
    .from(run)
    .where(and(eq(run.id, runId), eq(run.tenantId, tenantId)));
  if (!mine?.startedAt) return [];
  const rows = await db
    .select({
      id: run.id,
      ref: run.orchestratorRef,
      at: run.startedAt,
      gotThrough: sql<unknown>`${run.stats} -> 'domainSeconds'`,
      failed: sql<unknown>`${run.stats} -> 'failed'`,
      notTold: sql<unknown>`${run.stats} -> 'notTold'`,
    })
    .from(run)
    .where(
      and(
        eq(run.tenantId, tenantId),
        eq(run.mappingId, mappingId),
        inArray(run.kind, [...BILLABLE_RUN_KINDS]),
        // One that carried out an order to start over asked no data type anything (0190).
        ranAsAPass,
        lte(run.startedAt, mine.startedAt),
      ),
    )
    .orderBy(desc(run.startedAt))
    .limit(NEWEST_ROWS);
  return rows.reverse().map((r) => ({
    pass: r.ref ?? r.id,
    at: r.at ?? mine.startedAt!,
    gotThrough: isRecord(r.gotThrough) ? Object.keys(r.gotThrough) : [],
    failed: whyItFailed(r.failed),
    notTold: r.notTold === true,
  }));
}

/** One of the migration's two accounts. */
interface Account {
  readonly id: string;
  readonly kind: string;
  readonly secretRef: string | null;
}

async function accountOf(db: PgDatabase, tenantId: string, mailboxId: string | null): Promise<Account | undefined> {
  if (mailboxId === null) return undefined;
  const { connection, mailbox } = schemaPg;
  const [row] = await db
    .select({ id: connection.id, kind: connection.kind, secretRef: connection.secretRef })
    .from(mailbox)
    .innerJoin(connection, eq(connection.id, mailbox.connectionId))
    .where(and(eq(mailbox.id, mailboxId), eq(connection.tenantId, tenantId)));
  return row;
}

/** An account's provider, by the name its row on the Accounts page has (`connectionKindName` in the web). */
const providerOf = (account: Account, locale: NotificationLocale): string =>
  account.kind === 'o365' ? 'Microsoft 365' : providerDisplayName(wizardTypeForConnectionKind(account.kind), locale);

/** Whose consent mints an old account's sign-in, by the descriptor the Accounts page asks (`ProviderConsent.tsx`). */
const consentOf = (account: Account | undefined): string | undefined =>
  account && credentialFieldsFor('source', wizardTypeForConnectionKind(account.kind)).find((f) => f.key === 'refreshToken')?.consent;

/**
 * Whether a pass signs in to this Google account with a consent's token, which
 * is what Google ends after seven days. An app password and a service account's
 * key are not, and the mail then says nothing of seven days. Read for which keys
 * the stored records carry, never for a value; a record that cannot be read is
 * no evidence of one.
 */
function signsInByConsent(secretRefs: ReadonlyArray<string | null | undefined>): boolean {
  try {
    const kept = secretRefs.map((ref) => (ref ? SecretStore.decryptCredentials(ref) : {}));
    return kept.some((k) => Boolean(k.refreshToken)) && !kept.some((k) => Boolean(k.serviceAccountKey));
  } catch {
    return false;
  }
}

/** What the mail says, read in the organisation's own scope. */
interface ToSay {
  readonly to: readonly string[];
  readonly locale: NotificationLocale;
  readonly mapping: MappingRef;
  readonly person?: string;
  readonly stopped: readonly StoppedOn[];
}

/**
 * What stopped, with the account it is, the button that brings it back and the
 * page that button is on. The page's address is `WEB_URL`, which compose hands
 * the worker as it hands it to the API: without it the mail names the page and
 * carries no link, never a guessed one.
 */
async function whatToSay(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
  newly: readonly NewlyStopped[],
): Promise<ToSay | undefined> {
  const { mailboxMapping } = schemaPg;
  const [migration] = await db
    .select({
      name: mailboxMapping.name,
      sourceMailboxId: mailboxMapping.sourceMailboxId,
      targetMailboxId: mailboxMapping.targetMailboxId,
      // Set only by a person's grant link: their own sign-in, which wins over the account's.
      personsOwnSignIn: mailboxMapping.sourceSecretRef,
    })
    .from(mailboxMapping)
    .where(and(eq(mailboxMapping.id, mappingId), eq(mailboxMapping.tenantId, tenantId)));
  if (!migration) return undefined;
  const [whose] = await db
    .select({ id: person.id, name: person.displayName })
    .from(personMigration)
    .innerJoin(person, and(eq(person.id, personMigration.personId), eq(person.tenantId, personMigration.tenantId)))
    .where(and(eq(personMigration.mappingId, mappingId), eq(personMigration.tenantId, tenantId)));
  const source = await accountOf(db, tenantId, migration.sourceMailboxId);
  const target = await accountOf(db, tenantId, migration.targetMailboxId);
  const connectedTarget = target ? await readGrantedBy(db, tenantId, target.id) : null;
  const { to, locale } = await whomToTell(db, tenantId);

  const site = whereTheAppIs();
  const page = (path: string) => (site === undefined ? {} : { url: `${site}${path}` });
  const itsPage = { wayBack: 'its_page', ...page(`/mappings/${mappingId}`) } as const;
  const newLinkFor = (who: { readonly id: string; readonly name: string }) =>
    ({ wayBack: 'new_grant_link', linkFor: who.name, ...page(`/people/${who.id}`) }) as const;

  /** What renews a sign-in that ended: the row's own button, or a new link for whoever connected the account. */
  const renews = (side: FailureSide | undefined, domain: DiscoveryDomain) => {
    const accounts = page('/connections');
    if (side === undefined) return { wayBack: 'either_button', ...accounts } as const;
    if (side === 'source') {
      // A person's own sign-in is the migration's, not the account's: a new one
      // stored on the account would not be the one the pass signs in with.
      if (migration.personsOwnSignIn !== null) return whose ? newLinkFor(whose) : itsPage;
      return { wayBack: consentOf(source) === undefined ? 'replace_credentials' : 'reconnect', ...accounts } as const;
    }
    if (connectedTarget) return newLinkFor({ id: connectedTarget.personId, name: connectedTarget.displayName });
    const itsDrive = target?.kind === 'cirrux' && domain === 'file';
    return { wayBack: itsDrive ? 'connect_cirrux_drive' : 'replace_credentials', ...accounts } as const;
  };

  const stopped = newly.flatMap(({ why, side, domains }): StoppedOn[] => {
    const at = side === undefined ? [source, target] : [side === 'source' ? source : target];
    const about = {
      why,
      ...(side === undefined ? {} : { side }),
      accounts: at.filter((a) => a !== undefined).map((a) => providerOf(a, locale)),
    };
    if (why === 'failing') return [{ ...about, domains, ...itsPage }];
    const googleEndsIt =
      // The Alpha, by the rule the other mails read it (`holdsAtCeiling` is every other stage).
      side !== 'target' &&
      consentOf(source) === 'google' &&
      !holdsAtCeiling(process.env.OWNPACE_STAGE) &&
      signsInByConsent([source?.secretRef, migration.personsOwnSignIn])
        ? { googleEndsIt: true }
        : {};
    // By the button: a Cirrux account's files have one of their own.
    const byButton = new Map<string, StoppedOn>();
    for (const domain of domains) {
      const back = renews(side, domain);
      const found = byButton.get(back.wayBack);
      byButton.set(back.wayBack, {
        ...about,
        ...googleEndsIt,
        ...back,
        domains: [...(found?.domains ?? []), domain],
      });
    }
    return [...byButton.values()];
  });
  return {
    to,
    locale,
    mapping: { id: mappingId, name: migration.name },
    ...(whose ? { person: whose.name } : {}),
    stopped,
  };
}

/**
 * Asked by the pass whose run row `runId` is, once that row is closed: tells
 * the organisation what newly stopped on this migration, if anything did. A
 * send that fails is the caller's to log, and the next failing pass's to do:
 * the row was closed owing the mail, and still does.
 */
export async function sayItNeedsYou(
  pool: Pool | LedgerDriver,
  tenantId: string,
  mappingId: string,
  runId: string,
  deps?: FirstCopyDeps,
): Promise<NeedsYouAnswer> {
  /** Nobody is owed a mail for this row any more: the note its pass closed it with goes. */
  const owesNothing = (db: PgDatabase) =>
    db
      .update(schemaPg.run)
      .set({ stats: sql`${schemaPg.run.stats} - 'notTold'` })
      .where(and(eq(schemaPg.run.id, runId), eq(schemaPg.run.tenantId, tenantId)));

  const found = await withTenant(pool, tenantId, async (db) => {
    const newly = whatIsNewlyStopped(await rowsUpTo(db, tenantId, mappingId, runId));
    if (newly.length === 0) {
      await owesNothing(db);
      return 'nothing_new' as const;
    }
    // Paused, withdrawn or closed while the pass ran: what stopped it is not
    // the sign-in, and there is nothing here for anybody to put right.
    const phases = await readPathPhases(db, tenantId, mappingId);
    const runs = phases?.anyRuns === true && phases.grantWithdrawnAt === null;
    if (!runs || !(await organisationIsOpen(db, tenantId))) return 'not_running' as const;
    return (await whatToSay(db, tenantId, mappingId, newly)) ?? ('not_running' as const);
  });
  // Nothing new owes nobody a mail. Every other way out but the last leaves the
  // row as its pass closed it, which is owing one.
  if (typeof found === 'string') return found;
  // Read only now: a deployment with no SMTP says so once per mail it owes, not per failed pass.
  const { send } = deps ?? firstCopyChannel();
  if (!send) return 'no_channel';
  const { to, locale, ...said } = found;
  if (to.length === 0) return 'no_recipients';
  if (said.stopped.every((s) => s.url === undefined)) {
    log.warn(`[needs-you] ${mappingId}: the worker was given no WEB_URL, so the mail names the page and links none`);
  }
  await send(to, locale, renderEvent({ kind: 'migration_needs_you', ...said }, locale));
  // Only now, with the mail gone: the header says when a second copy still goes out.
  await withTenant(pool, tenantId, owesNothing).catch((err: unknown) =>
    log.error(
      `[needs-you] ${mappingId}: the mail went, but that it did could not be kept, so the next pass that fails sends it again:`,
      loggableWords(err),
    ),
  );
  return 'sent';
}
