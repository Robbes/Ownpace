// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SAVED ACCOUNT'S ADDRESS, PUT RIGHT (2026-12-24; workplan 0108 T8 (e)).
 *
 * *Reconnect* compares the account that signs in with the address the account
 * is saved under (`migrations/own-sign-in.ts`), and no screen changed that
 * address. So an account saved with a typing mistake, or under another address
 * of the same person's, was turned away at every *Reconnect*. The owner, asked
 * on 2026-12-24 whether somebody may change it: *"yes to all"*. The username
 * box of the panel is where: what is typed there is what the account becomes.
 *
 * ## The rule
 *
 * A change never makes a migration read, or write, somebody else's account.
 * What was copied from the first would be missing at the second, which this
 * service reports as deleted there, and both would end in one destination. So
 * another address is taken in two cases, and refused in words in every other:
 *
 *  - NOTHING WAS COPIED through the account, and no pass of it runs: no
 *    migration on it, whoever's data it names, holds an item. Whoever the new
 *    address is, there is nothing of the old one to lose. What was noted of
 *    the old one (how far it was read, its counts, its check, its list of
 *    shares) is taken back, so the migration begins again.
 *  - THE PROVIDER SAYS THAT BOTH ARE ONE ACCOUNT: the sign-in the account has
 *    is the same account's as the new one, which is read already, whatever
 *    address stood beside it. Where it turns out to be somebody else's, theirs
 *    is what was copied. Where it no longer works nobody can tell, and an
 *    address alone does not: one that Microsoft names for the new sign-in too
 *    can have been somebody else's before, and a personal and a work account
 *    can have the same one. And not at Google where mail, a calendar or a
 *    contact was copied: Google is asked for those by the address, and serves
 *    a calendar somebody shared, so what was read under the old one was that
 *    account's.
 *
 * A server that takes a password says that a login and a password fit, and not
 * whose a second login is; a service account's key and an organisation's own
 * app read whichever mailbox is named; an app password names nobody. For those
 * only the first case is left. An account can have two logins: Infomaniak's
 * mailbox signs in apart, and an earlier replacement could leave two names
 * (`savedAs`). Each is judged by the data types that go by it.
 *
 * NOT WHILE ONE OF ITS MIGRATIONS STARTS OVER (workplan 0190, 2027-01-02), in
 * either case. What goes was counted in the account as it was, and is asked of
 * it again before each removal. Until then the order went with the cursors,
 * and its page said nothing. A new password or sign-in for the account as it
 * is saved is no change, and is what an order that got no answer waits for.
 *
 * A Microsoft tenant goes by the same rule, and so does dropping it, as another
 * app without one does: a guest in another directory has the same mail address
 * there and none of the files. Where the old sign-in no longer works, the
 * directory the new one is in can still be the one that was saved
 * (`inTheSavedDirectory`). One stored in a form that is refused since
 * v0.2.0-alpha.27 can be asked nothing any more, and typing the right one ends
 * that, as that release promised.
 *
 * An account saved without an address, as a Dropbox and a single Google Drive
 * one were until 2026-12-23, has none to compare with, and only the sign-in it
 * has says whose was copied. Somebody else's goes by the same rule. Where that
 * one says nothing any more nobody can tell, and the page has shown the person
 * who signed in, and asked: a refusal would leave each of those accounts
 * without a way back.
 *
 * ## One transaction, and a pass that begins meanwhile
 *
 * The account's row and its migrations' rows are locked, the question is asked
 * once more, and every copy of the address is written together
 * (`takeTheChange`). A pass writes its run row before it reads the account, and
 * that row waits for the lock its migration's row is under. So it either ran
 * already, and the change waits for it, or it begins after and reads the new
 * address. A pass of an account that is demonstrably the same goes on and ends
 * as it would have; but at Google, where it may be copying the first calendar
 * item under the old address, the change waits for that one too. A plain
 * *Reconnect* asks one thing there as well: whether the account is still the
 * one it was tested for.
 *
 * ## What had started over before
 *
 * What a start over took out comes again without being counted (0190 §4). That
 * goes on where the provider says that both are one account. For any other
 * nothing of it is left: what comes is somebody else's, or goes to another
 * account, and counts as a first copy does.
 */

import { and, asc, eq, inArray, or } from 'drizzle-orm';
import type { Pool } from 'pg';
import * as schema from '@openmig/ledger';
import { PgCursorStore, isStartingOver, startOverOf, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import { SecretStore } from '@openmig/core/secret-store';
import {
  DISCOVERY_DOMAINS,
  asMappingId,
  asTenantId,
  isAddress,
  isMicrosoftTenant,
  microsoftTenant,
  nothingToCopyAgain,
  type Bilingual,
  type DiscoveryDomain,
} from '@openmig/shared';
import { withTenantDb } from '../middleware/auth.ts';
import { personsSignInFor } from './account-for-a-person.ts';
import { grantProviderOfKind } from './grant-providers.ts';
import { oneSavedName, savedAs, type SavedAs } from './migrations/account-on-connection.ts';
import { forgetWhatTheWindowSaid } from './migrations/copy-everything.ts';
import { MICROSOFT_PERSONAL_TENANT } from './migrations/microsoft-signed-in-account.ts';
import { accountNamed, sameHolder, type SignedInAccount } from './migrations/signed-in-account.ts';

/** A saved account, as the rotation door read it. */
export interface SavedAccountRow {
  readonly id: string;
  readonly role: string;
  readonly kind: string;
  readonly config?: unknown;
  readonly secretRef?: string | null;
}

/** The box of a panel that says which account it is: Box names it by a user id. */
const nameBox = (kind: string): 'username' | 'userId' => (kind === 'box' ? 'userId' : 'username');

/** One of them typed otherwise than it is saved, and the data types that go by it. */
export type AskedChange = { readonly carries: ReadonlyArray<DiscoveryDomain> } & (
  | {
      readonly box: 'username' | 'userId' | 'mailUsername';
      /** Null for an account that was saved without an address. */
      readonly from: string | null;
      readonly to: string;
    }
  /** Null for none: a Microsoft account may have no tenant. */
  | { readonly box: 'tenantId'; readonly from: string | null; readonly to: string | null }
);

/**
 * What somebody typed in place of what the account is saved as; empty for a
 * plain *Reconnect*. `values` holds the tenant that is kept where none is sent
 * (`keptTenant`): without one there, it is dropped.
 */
export function changesAsked(row: SavedAccountRow, values: Readonly<Record<string, string>>): ReadonlyArray<AskedChange> {
  const saved = savedAs(row);
  const changes: AskedChange[] = [];
  const box = nameBox(row.kind);
  const name = accountNamed(values[box]);
  if (name !== null) {
    // An account that goes by two names takes a new secret for the one beside
    // it, and each stays where it is. A sign-in or an app password in its place
    // has no name of its own, and is read for both.
    const staysApart =
      saved.logins.length > 1 &&
      saved.besideTheSecret !== null &&
      oneSavedName(row.kind, saved.besideTheSecret, name) &&
      !(values.refreshToken || values.appPassword);
    for (const login of staysApart ? [] : saved.logins) {
      if (oneSavedName(row.kind, login.name, name)) continue;
      changes.push({ box, from: login.name, to: name, carries: login.carries });
    }
  }
  // Infomaniak's mailbox signs in apart (0161 T1), and its mail is written there.
  const mailLogin = accountNamed(values.mailUsername);
  if (saved.mailLogin !== null && mailLogin !== null && !oneSavedName(row.kind, saved.mailLogin, mailLogin)) {
    changes.push({ box: 'mailUsername', from: saved.mailLogin, to: mailLogin, carries: ['email'] });
  }
  // A Microsoft account that signs in may have no tenant, and is asked at the
  // deployment's own then. Any other keeps the one it has where none is typed.
  const tenant = accountNamed(values.tenantId);
  const mayHaveNone = grantProviderOfKind(row.kind)?.id === 'microsoft';
  const askedAt = (one: string | null) => (one ?? (mayHaveNone ? microsoftTenant() : null))?.toLowerCase();
  if (askedAt(saved.tenantId) !== askedAt(tenant) && (mayHaveNone || (saved.tenantId !== null && tenant !== null))) {
    changes.push({ box: 'tenantId', from: saved.tenantId, to: tenant, carries: DISCOVERY_DOMAINS });
  }
  return changes;
}

/**
 * An account saved without an address has none to change, but whose it becomes
 * is judged all the same (the header): as whoever signed in now.
 */
function withoutAnAddress(row: SavedAccountRow, now: SignedInAccount | null): ReadonlyArray<AskedChange> {
  if (now === null || savedAs(row).name !== null) return [];
  return [{ box: 'username', from: null, to: now.address, carries: DISCOVERY_DOMAINS }];
}

/** Another name for an account that signs in at a provider has to be an address: nothing else can be compared. */
export function noAddressTyped(row: SavedAccountRow, changes: ReadonlyArray<AskedChange>): boolean {
  return grantProviderOfKind(row.kind) !== null && changes.some((c) => c.box === 'username' && !isAddress(c.to));
}

/** Why a change is not made: a code, the sentence, and the box it is about. */
export interface RefusedChange {
  readonly error: 'address_not_changed' | 'pass_running' | 'changed_meanwhile' | 'connected_by_the_person' | 'starting_over';
  readonly said: Bilingual;
  readonly field: AskedChange['box'];
}

/** Whose the sign-in sent is, and whose the one the account has, as the provider says it; null where it does not. */
export interface SaidWhose {
  readonly now: SignedInAccount | null;
  readonly before: SignedInAccount | null;
}

/** What Google is asked for by the account's address, where its other data is the sign-in's own. */
const ASKED_BY_ADDRESS: ReadonlyArray<DiscoveryDomain> = ['email', 'calendar', 'contact'];

/** The migrations on one account, either side, and what they have of it. */
interface OnTheAccount {
  readonly mappings: ReadonlyArray<{
    readonly id: string;
    readonly status: string;
    readonly readsIt: boolean;
    readonly writesIt: boolean;
    readonly sourceSecretRef: string | null;
    readonly sourceConfigOverride: unknown;
    readonly targetConfigOverride: unknown;
  }>;
  /** The data types one of them holds an item of: copied, begun or failed, which its state does not tell apart. */
  readonly copied: ReadonlySet<DiscoveryDomain>;
  readonly running: boolean;
}

async function onTheAccount(
  db: PgDatabase,
  tenantId: string,
  connectionId: string,
  held: 'locked' | 'read',
): Promise<OnTheAccount> {
  const { mailbox, mailboxMapping: mapping, item, run } = schema;
  const boxes = (
    await db
      .select({ id: mailbox.id })
      .from(mailbox)
      .where(and(eq(mailbox.tenantId, tenantId), eq(mailbox.connectionId, connectionId)))
  ).map((b) => b.id);
  const copied = new Set<DiscoveryDomain>();
  if (boxes.length === 0) return { mappings: [], copied, running: false };
  const query = db
    .select({
      id: mapping.id,
      status: mapping.status,
      from: mapping.sourceMailboxId,
      to: mapping.targetMailboxId,
      sourceSecretRef: mapping.sourceSecretRef,
      sourceConfigOverride: mapping.sourceConfigOverride,
      targetConfigOverride: mapping.targetConfigOverride,
    })
    .from(mapping)
    .where(
      and(
        eq(mapping.tenantId, tenantId),
        or(inArray(mapping.sourceMailboxId, boxes), inArray(mapping.targetMailboxId, boxes)),
      ),
    )
    // In one order, so two changes at once wait for each other and never both.
    // `FOR UPDATE`, where an edit of a migration holds its row less: a run that
    // begins names that row, and only this makes it wait (the header).
    .orderBy(asc(mapping.id));
  const mappings = (held === 'locked' ? await query.for('update') : await query).map(({ from, to, ...m }) => ({
    ...m,
    readsIt: boxes.includes(from),
    writesIt: to !== null && boxes.includes(to),
  }));
  const ids = mappings.map((m) => m.id);
  for (const domain of ids.length > 0 ? DISCOVERY_DOMAINS : []) {
    const [one] = await db
      .select({ id: item.id })
      .from(item)
      .where(and(eq(item.tenantId, tenantId), inArray(item.mappingId, ids), eq(item.domain, domain)))
      .limit(1);
    if (one !== undefined) copied.add(domain);
  }
  const running =
    ids.length > 0 &&
    (
      await db
        .select({ id: run.id })
        .from(run)
        .where(and(eq(run.tenantId, tenantId), inArray(run.mappingId, ids), eq(run.status, 'running')))
        .limit(1)
    ).length > 0;
  return { mappings, copied, running };
}

/** Whether this kind is asked for something by its address: Google's, but the card for its files alone. */
const isAskedByAddress = (kind: string): boolean =>
  grantProviderOfKind(kind)?.id === 'google' && kind !== 'google_drive';

/**
 * What the provider shows of a change (the header's second case): that it leads
 * to the account it was, not that it does, or that it does once a pass is done.
 */
type Shown = 'one' | 'once_the_pass_is_done' | 'no';

function shown(row: SavedAccountRow, change: AskedChange, on: OnTheAccount, { now, before }: SaidWhose): Shown {
  const provider = grantProviderOfKind(row.kind)?.id;
  if (provider === undefined) {
    // A tenant nobody can be asked at any more: the address is what is left of
    // the account, and another one of those is judged by itself.
    return change.box === 'tenantId' && change.from !== null && !isMicrosoftTenant(change.from) ? 'one' : 'no';
  }
  if (now === null) return 'no';
  if (before === null) {
    if (change.box === 'tenantId') return change.from !== null && inTheSavedDirectory(change.from, now) ? 'one' : 'no';
    // No address, and nobody can say whose it was: the person was asked. So it
    // goes on, or begins again where nothing had begun.
    return change.from === null && (on.copied.size > 0 || on.running) ? 'one' : 'no';
  }
  if (!sameHolder(provider, before, now)) return 'no';
  if (change.box === 'tenantId' || change.from === null || !isAskedByAddress(row.kind)) return 'one';
  if (ASKED_BY_ADDRESS.some((domain) => on.copied.has(domain))) return 'no';
  return on.running ? 'once_the_pass_is_done' : 'one';
}

/**
 * Whether a Microsoft sign-in is in the directory an account was saved with,
 * for an old one that cannot be asked. The saved tenant is that directory's id,
 * or the domain of the sign-in's own name, which one directory has: a guest's
 * name is not under it, and a personal account is in none. A tenant in a form
 * that is refused now says neither, so a member's own account will do there, or
 * nothing would end it. Whose it is by its address, the door asked before.
 */
function inTheSavedDirectory(tenant: string, { address, directory }: SignedInAccount): boolean {
  if (directory?.toLowerCase() === tenant.toLowerCase()) return true;
  if (directory === MICROSOFT_PERSONAL_TENANT || /#EXT#@/i.test(address)) return false;
  return !isMicrosoftTenant(tenant) || address.toLowerCase().endsWith(`@${tenant.toLowerCase()}`);
}

/** Why this change is not made now, or null when it may be. */
function refusal(
  row: SavedAccountRow,
  changes: ReadonlyArray<AskedChange>,
  on: OnTheAccount,
  said: SaidWhose,
): RefusedChange | null {
  for (const change of changes) {
    if (shown(row, change, on, said) !== 'no') continue;
    if (!change.carries.some((domain) => on.copied.has(domain))) continue;
    return { error: 'address_not_changed', said: notShownToBeOne(row.role, change), field: change.box };
  }
  const waits = on.running ? changes.find((change) => shown(row, change, on, said) !== 'one') : undefined;
  return waits === undefined ? null : { error: 'pass_running', said: PASS_RUNNING, field: waits.box };
}

/**
 * The data types whose migrations begin again: all that go by a login where
 * nobody said that both are one account, since nothing of those was copied
 * then; and at Google those that are asked for by the address, which nothing
 * was copied of either.
 */
function beginningAgain(
  row: SavedAccountRow,
  changes: ReadonlyArray<AskedChange>,
  on: OnTheAccount,
  said: SaidWhose,
): ReadonlyArray<DiscoveryDomain> {
  const again = new Set(
    changes.flatMap((change) => {
      if (shown(row, change, on, said) !== 'one') return change.carries;
      return isAskedByAddress(row.kind) ? ASKED_BY_ADDRESS : [];
    }),
  );
  return DISCOVERY_DOMAINS.filter((domain) => again.has(domain));
}

/**
 * Of those, the data types of which nobody said that both are one account. What a start over took out of the one is not what
 * comes of the other, or not where it went (the header).
 */
const ofAnotherAccount = (
  row: SavedAccountRow,
  changes: ReadonlyArray<AskedChange>,
  on: OnTheAccount,
  said: SaidWhose,
): ReadonlyArray<DiscoveryDomain> => changes.flatMap((change) => (shown(row, change, on, said) === 'one' ? [] : change.carries));

/** One of the migrations on it is starting over (the header). */
async function oneStartsOver(db: PgDatabase, tenantId: string, on: OnTheAccount, change: AskedChange): Promise<RefusedChange | null> {
  for (const { id } of on.mappings) {
    if (await isStartingOver(db, tenantId, id)) return { error: 'starting_over', said: startsOver(change), field: change.box };
  }
  return null;
}

/** A source that a person signed in to through their own link is not the organisation's to change (0174 D6). */
async function signedInByAPerson(
  db: PgDatabase,
  tenantId: string,
  connectionId: string,
  on: OnTheAccount,
  change: AskedChange,
): Promise<RefusedChange | null> {
  if (!on.mappings.some((m) => m.readsIt && m.sourceSecretRef !== null)) return null;
  const theirs = await personsSignInFor(db, tenantId, connectionId);
  const name = theirs?.state === 'granted' ? theirs.person.name : undefined;
  return { error: 'connected_by_the_person', said: signedInThemselves(name, change), field: change.box };
}

const NOBODY_SAYS: SaidWhose = { now: null, before: null };

/**
 * Why a change is refused before anybody is asked anything, or null: an account
 * a person signed in to, or one of a migration that is starting over. And where
 * no provider says whose a sign-in is, what the migrations hold is the whole
 * answer, so no login is tried for it.
 */
export async function refusedAtOnce(
  source: Pool | LedgerDriver,
  tenantId: string,
  row: SavedAccountRow,
  changes: ReadonlyArray<AskedChange>,
  canSayWhose: boolean,
): Promise<RefusedChange | null> {
  const [first] = changes;
  if (first === undefined) return null;
  return withTenantDb(tenantId, source, async (db) => {
    const on = await onTheAccount(db, tenantId, row.id, 'read');
    const refused = (await signedInByAPerson(db, tenantId, row.id, on, first)) ?? (await oneStartsOver(db, tenantId, on, first));
    return refused ?? (canSayWhose ? null : refusal(row, changes, on, NOBODY_SAYS));
  });
}

/** What a name of ours is from now on: the new one for the account's own, and any other but for what nobody can see in it. */
function renaming(row: SavedAccountRow, changes: ReadonlyArray<AskedChange>): (name: string) => string {
  const { logins } = savedAs(row);
  const changed = changes.find((c) => (c.box === 'username' || c.box === 'userId') && c.from !== null);
  return (name) => {
    // Another name is somebody else's, on an account they share, and stays.
    const itsOwn = logins.some((one) => oneSavedName(row.kind, one.name, name));
    return (itsOwn ? changed?.to : undefined) ?? accountNamed(name) ?? name;
  };
}

/** Settings of ours that name the account, with the name they have from now on. */
function renamed(settings: unknown, nameNow: (name: string) => string, tenantId: string | null): Record<string, unknown> {
  const next: Record<string, unknown> = { ...((settings ?? {}) as Record<string, unknown>) };
  for (const key of ['user', 'mailbox', 'userId']) {
    const name = next[key];
    if (typeof name === 'string') next[key] = nameNow(name);
  }
  if (tenantId !== null && typeof next.tenantId === 'string') next.tenantId = tenantId;
  return next;
}

/** The account's own settings as they are once this is stored: what is tested, measured and written. */
export function settingsFrom(
  row: SavedAccountRow,
  changes: ReadonlyArray<AskedChange>,
  values: Readonly<Record<string, string>>,
): Record<string, unknown> {
  return renamed(row.config, renaming(row, changes), accountNamed(values.tenantId));
}

/** What is stored: the settings, where they change, and the migrations that begin again. */
export interface TakenChange {
  readonly config?: Record<string, unknown>;
  readonly beginAgain: ReadonlyArray<{ readonly mappingId: string; readonly updatedAt: Date }>;
}

/**
 * Ask once more with everything held, and write every copy of the address but
 * the account's own two, which the caller stores in this same transaction: its
 * settings, answered here, and its credentials. For a plain *Reconnect*, with
 * nothing to write here, whether the account is still what it was. Undefined
 * for one that is gone.
 *
 * What names the account in the record of what happened stays as it was: the
 * audit log, a migration's own name, the address a person is written to.
 */
export async function takeTheChange(
  db: PgDatabase,
  tenantId: string,
  row: SavedAccountRow,
  asked: ReadonlyArray<AskedChange>,
  values: Readonly<Record<string, string>>,
  said: SaidWhose,
): Promise<TakenChange | { readonly refused: RefusedChange } | undefined> {
  const { connection, mailbox, shareGrant } = schema;
  const itself = and(eq(connection.id, row.id), eq(connection.tenantId, tenantId));
  const [held] = await db
    .select({ config: connection.config, secretRef: connection.secretRef, displayName: connection.displayName })
    .from(connection)
    .where(itself)
    .for('update');
  if (!held) return undefined;
  const saved = savedAs(row);
  const isNow = savedAs({ kind: row.kind, config: held.config, secretRef: held.secretRef });
  const changes = [...asked, ...withoutAnAddress(row, said.now)];
  const names = ({ logins, mailLogin, tenantId: tenant }: SavedAs) =>
    JSON.stringify([logins.map((login) => login.name), mailLogin, tenant]);
  if (
    names(isNow) !== names(saved) ||
    // What the provider said was about the sign-in that was there then.
    (changes.length > 0 && held.secretRef !== row.secretRef)
  ) {
    return { refused: { error: 'changed_meanwhile', said: CHANGED_MEANWHILE, field: asked[0]?.box ?? nameBox(row.kind) } };
  }
  if (changes.length === 0 && !saved.unseen) return { beginAgain: [] };
  const on = await onTheAccount(db, tenantId, row.id, 'locked');
  const again = beginningAgain(row, changes, on, said);
  const [first] = changes;
  const refused =
    (asked[0] === undefined ? null : await signedInByAPerson(db, tenantId, row.id, on, asked[0])) ??
    // An account that had no address and gets one is no other account by that, unless something of it begins again.
    (first !== undefined && (asked.length > 0 || again.length > 0) ? await oneStartsOver(db, tenantId, on, first) : null) ??
    refusal(row, changes, on, said);
  if (refused) return { refused };

  const nameNow = renaming(row, changes);
  const isItsName = (name: string | null): name is string =>
    name !== null && saved.logins.some((one) => oneSavedName(row.kind, one.name, name));
  if (isItsName(held.displayName)) {
    // Named after its address, as an account saved without a name is.
    await db.update(schema.connection).set({ displayName: nameNow(held.displayName) }).where(itself);
  }
  const boxes = await db
    .select({ id: mailbox.id, address: mailbox.primaryAddress })
    .from(mailbox)
    .where(and(eq(mailbox.tenantId, tenantId), eq(mailbox.connectionId, row.id)));
  for (const box of boxes) {
    if (!isItsName(box.address)) continue;
    await db
      .update(schema.mailbox)
      .set({ primaryAddress: nameNow(box.address), updatedAt: new Date() })
      .where(eq(mailbox.id, box.id));
  }

  const beginAgain: Array<{ mappingId: string; updatedAt: Date }> = [];
  const rewrites = saved.unseen || again.length > 0 || changes.some((change) => change.from !== null);
  for (const m of rewrites ? on.mappings : []) {
    const own = (override: unknown) => (override === null ? null : renamed(override, nameNow, null));
    const updatedAt = new Date();
    await db
      .update(schema.mailboxMapping)
      .set({
        ...(m.readsIt ? { sourceConfigOverride: own(m.sourceConfigOverride) } : {}),
        ...(m.writesIt ? { targetConfigOverride: own(m.targetConfigOverride) } : {}),
        updatedAt,
      })
      .where(and(eq(schema.mailboxMapping.id, m.id), eq(schema.mailboxMapping.tenantId, tenantId)));
    // One that is over keeps the record of what it was.
    if (again.length === 0 || m.status === 'done') continue;
    // How far every data type was read, since a place does not say of which it
    // is: one that goes on lists once in full, and copies nothing twice.
    await new PgCursorStore(db).clear(asTenantId(tenantId), asMappingId(m.id));
    await nothingToCopyAgain(startOverOf(db, tenantId, m.id), ofAnotherAccount(row, changes, on, said));
    await forgetWhatTheWindowSaid(db, tenantId, m.id, again);
    if (m.readsIt && again.includes('file')) {
      await db.delete(shareGrant).where(and(eq(shareGrant.tenantId, tenantId), eq(shareGrant.mappingId, m.id)));
    }
    beginAgain.push({ mappingId: m.id, updatedAt });
  }
  return { config: settingsFrom({ ...row, config: held.config }, changes, values), beginAgain };
}

/** The credentials an account has, for asking whose sign-in they hold; none that cannot be read. */
export function credentialsOf(row: SavedAccountRow): Record<string, string> {
  try {
    return row.secretRef ? SecretStore.decryptCredentials(row.secretRef) : {};
  } catch {
    return {};
  }
}

/** Which of the two an audit record says changed, or was asked to and did not: yes or no, never the address. */
export function changedInTheRecord(
  changes: ReadonlyArray<AskedChange>,
  stored: boolean,
): { readonly addressChanged?: boolean; readonly tenantChanged?: boolean } {
  return {
    ...(changes.some((c) => c.box !== 'tenantId') ? { addressChanged: stored } : {}),
    ...(changes.some((c) => c.box === 'tenantId') ? { tenantChanged: stored } : {}),
  };
}

// ==================== The sentences. The Dutch is a proposal the owner reads. ====================

function notShownToBeOne(role: string, change: AskedChange): Bilingual {
  // Begun, since the ledger holds an item that failed as it holds one that was copied.
  const begun =
    role === 'source'
      ? { en: 'copying from it has already begun', nl: 'het kopiëren uit dit account is al begonnen' }
      : { en: 'copying into it has already begun', nl: 'het kopiëren naar dit account is al begonnen' };
  if (change.box === 'tenantId') return notWithAnotherTenant(begun, change);
  const { box, from, to } = change;
  if (box === 'mailUsername') {
    // Which one it has is not said: no page shows it.
    return {
      en:
        'The mailbox of this account has a login of its own, and copying into it has already begun. Nothing shows ' +
        `that ${to} is the same mailbox, so nothing was changed. To keep the login it has, leave Mailbox address and ` +
        `Mailbox password empty. To use ${to}, add the account again with it and start a new migration.`,
      nl:
        'De mailbox van dit account heeft een eigen aanmelding, en het kopiëren ernaartoe is al begonnen. Nergens ' +
        `blijkt uit dat ${to} dezelfde mailbox is. Daarom is er niets gewijzigd. Wilt u de aanmelding houden die er is, ` +
        `laat Adres van de mailbox en Wachtwoord van de mailbox dan leeg. Wilt u ${to} gebruiken, voeg het account ` +
        'dan daarmee opnieuw toe en start een nieuwe migratie.',
    };
  }
  if (from === null) {
    return {
      en:
        `This account is saved without an address, and ${begun.en}. The sign-in it has is not ${to}’s, so ` +
        'nothing was changed. To reconnect this account, sign in with the same account as before. Press Test to ' +
        `see which one that is. To use ${to}, add it as an account of its own and start a new migration.`,
      nl:
        `Dit account is opgeslagen zonder adres, en ${begun.nl}. De aanmelding die het heeft, is niet van ${to}. ` +
        'Daarom is er niets gewijzigd. Wilt u dit account opnieuw verbinden, meld u dan aan met hetzelfde account ' +
        `als eerst. Druk op Testen om te zien welk account dat is. Wilt u ${to} gebruiken, voeg dat dan toe als ` +
        'apart account en start een nieuwe migratie.',
    };
  }
  return {
    en:
      `This account is saved as ${from}, and ${begun.en}. Nothing shows that ${to} is the same account, so ` +
      `nothing was changed. To reconnect this account, fill in ${from} again. To use ${to}, add it as an ` +
      'account of its own and start a new migration.',
    nl:
      `Dit account is opgeslagen als ${from}, en ${begun.nl}. Nergens blijkt uit dat ${to} hetzelfde account ` +
      `is. Daarom is er niets gewijzigd. Wilt u dit account opnieuw verbinden, vul dan weer ${from} in. Wilt u ` +
      `${to} gebruiken, voeg dat dan toe als apart account en start een nieuwe migratie.`,
  };
}

/** With this tenant, or without any. */
const withTenant = (tenant: string | null): Bilingual =>
  tenant === null ? { en: 'without a tenant', nl: 'zonder tenant' } : { en: `with the tenant ${tenant}`, nl: `met de tenant ${tenant}` };

function notWithAnotherTenant(begun: Bilingual, { from, to }: { readonly from: string | null; readonly to: string | null }): Bilingual {
  const [was, asked] = [withTenant(from), withTenant(to)];
  const again =
    from === null
      ? { en: ' To reconnect this account, leave the tenant empty.', nl: ' Wilt u dit account opnieuw verbinden, laat de tenant dan leeg.' }
      : isMicrosoftTenant(from)
        ? { en: ` To reconnect this account, fill in ${from} again.`, nl: ` Wilt u dit account opnieuw verbinden, vul dan weer ${from} in.` }
        : // One in a form that is refused now cannot be filled in again.
          {
            en: ' To reconnect this account, fill in its right tenant and sign in with the same account as before.',
            nl:
              ' Wilt u dit account opnieuw verbinden, vul dan de juiste tenant in en meld u aan met hetzelfde ' +
              'account als eerst.',
          };
  return {
    en:
      `This account is saved ${was.en}, and ${begun.en}. Nothing shows that it is the same account ${asked.en}, ` +
      `so nothing was changed.${again.en} To use it ${asked.en}, add the account again that way and start a new migration.`,
    nl:
      `Dit account is opgeslagen ${was.nl}, en ${begun.nl}. Nergens blijkt uit dat het ${asked.nl} hetzelfde ` +
      `account is. Daarom is er niets gewijzigd.${again.nl} Wilt u het ${asked.nl} gebruiken, voeg het account dan zo ` +
      'opnieuw toe en start een nieuwe migratie.',
  };
}

const PASS_RUNNING: Bilingual = {
  // It may have copied its first item by then, so what comes after is not promised.
  en:
    'A pass of a migration with this account is running, so nothing was changed: a pass may not mix two ' +
    'accounts. Try again once it is done. If it has copied something by then, the account may have to stay as ' +
    'it is.',
  nl:
    'Er loopt nu een ronde van een migratie met dit account. Daarom is er niets gewijzigd: een ronde mag geen ' +
    'twee accounts door elkaar halen. Probeer het opnieuw als die ronde klaar is. Is er dan al iets gekopieerd, ' +
    'dan moet het account misschien blijven zoals het is.',
};

/** The account as it is saved can be reconnected all the while, for one that gives no answer. */
function startsOver({ box, from }: AskedChange): Bilingual {
  const asItIs = from !== null && (box === 'username' || box === 'userId') ? from : undefined;
  return {
    en:
      'A migration with this account is starting over, so nothing was changed. Try again once that is done, or once ' +
      `you have pressed Stop there.${asItIs === undefined ? '' : ` To reconnect this account now, fill in ${asItIs} again.`}`,
    nl:
      'Een migratie met dit account begint opnieuw. Daarom is er niets gewijzigd. Probeer het nog een keer als dat ' +
      `klaar is, of als u daar op Stoppen hebt gedrukt.${asItIs === undefined ? '' : ` Wilt u dit account nu opnieuw verbinden, vul dan weer ${asItIs} in.`}`,
  };
}

const CHANGED_MEANWHILE: Bilingual = {
  // Also what a pass that renews a Microsoft sign-in leaves, which reads the same here.
  en:
    'This account, or the sign-in it has, was changed or renewed while the new one was checked. So nothing was ' +
    'changed here. Reload this page and look at the account again.',
  nl:
    'Dit account, of de aanmelding die het heeft, is gewijzigd of vernieuwd terwijl de nieuwe werd ' +
    'gecontroleerd. Daarom is er hier niets gewijzigd. Laad deze pagina opnieuw en bekijk het account nog eens.',
};

function signedInThemselves(name: string | undefined, { box, to }: AskedChange): Bilingual {
  const use = box === 'tenantId' ? { en: `it ${withTenant(to).en}`, nl: `het ${withTenant(to).nl}` } : { en: to, nl: to };
  return {
    en:
      `${name ?? 'Somebody'} signed in to this account themselves, through a link, so it cannot be changed here. ` +
      `To use ${use.en}, add the account again that way and start a new migration.`,
    nl:
      `${name ?? 'Iemand'} heeft zich via een link zelf bij dit account aangemeld. Daarom kunt u het hier niet ` +
      `wijzigen. Wilt u ${use.nl} gebruiken, voeg het account dan zo opnieuw toe en start een nieuwe migratie.`,
  };
}
