// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A LIVE MIGRATION MAY CHANGE ABOUT ITSELF (workplan 0125 T1).
 *
 * ## Why this exists at all
 *
 * The owner's live Google migration refused twenty-one files with a sentence
 * telling him to *"set an export policy on the mapping"*. Neither edition
 * could carry that out the way its own operator would try:
 *
 *  - **Managed** has the picker, in the creation wizard, and nowhere else.
 *    `PUT /api/migrations/:mappingId` parsed a `sourceConfig` and dropped it,
 *    saying so in a comment. An interface with no changeability.
 *  - **The appliance** has no picker at all — `nativeFilePolicy` appears
 *    nowhere in `apps/selfhost/src` — but its config is a file its operator
 *    owns, so it can change anything at all, including things a ledger full of
 *    items cannot survive. Changeability with no interface, and no rule.
 *
 * Neither had "change it later" as a feature; the appliance got it for free
 * and unguarded. `config.ts` already states the rule both were breaking:
 * hard rule 5 says the editions do not differ in behaviour, and *"a
 * `nativeFilePolicy` the appliance refuses must not be a `nativeFilePolicy`
 * the managed edition silently accepts and then ignores"*. That is enforced
 * for what a value MEANS — one parser, both editions. It was not enforced for
 * whether a value may CHANGE. This is the same rule, one step along.
 *
 * ## A table, not a switch
 *
 * The fields are not alike, and a boolean over "config" would have to pick the
 * strictest of them or the loosest. Each row below carries its own answer and
 * its own reason, and the reason is the product: a refusal that does not say
 * what to do instead is how somebody concludes the tool is broken.
 *
 * ## Refusing is the safe direction
 *
 * Two rows — the source's root folder and the target account — are the ones
 * where the plan said *this must answer, not assume*. Both are refused, and
 * the asymmetry is deliberate: permitting a change that orphans copied items
 * is irreversible for the person it happens to, and loosening a rule later is
 * a line in this table. Neither refusal claims the change is impossible in
 * principle; each says it is not something this product will do to a ledger
 * that already holds items, and names the way round it.
 */

import type { CalendarsSetting } from './calendars-not-owned.ts';
import type { GoogleNativeFilePolicy } from './config.ts';
import {
  GOOGLE_EDITOR_KINDS,
  nativeFilePoliciesOf,
  type NativeFilePolicies,
} from './google-native-coverage.ts';
import type { DropboxNativeFilePolicies } from './dropbox-native-policy.ts';

/**
 * The fields a revision rule exists for, in the vocabulary BOTH editions can
 * speak.
 *
 * Dotted paths rather than either edition's own spelling: the appliance reads
 * `source.nativeFilePolicy` out of a mapping file and managed reads
 * `sourceConfig.nativeFilePolicy` out of a request body, and a rule keyed to
 * one of those would have to be translated — badly — for the other. The
 * caller maps its own names onto these once, at its own edge.
 */
export const REVISABLE_FIELDS = [
  'name',
  'schedule',
  'source.nativeFilePolicy',
  'source.rootFolderId',
  'source.type',
  'source.account',
  'source.tenantId',
  'target.type',
  'target.account',
  'target.folderPrefix',
  'recentOnly',
  'calendars.copyNotOwned',
] as const;

export type RevisableField = (typeof REVISABLE_FIELDS)[number];

/** Whether a field is one this rule has an answer for. */
export function isRevisableField(value: unknown): value is RevisableField {
  return (REVISABLE_FIELDS as ReadonlyArray<unknown>).includes(value);
}

/**
 * What a proposed change to one field is answered with.
 *
 * `allowed` carries a `consequence` where there is one worth saying out loud
 * — not a warning to click past, a fact the caller may show. `refused` always
 * carries a reason, and the reason always names something the reader can do
 * instead.
 */
export type RevisionVerdict =
  | { readonly allowed: true; readonly consequence?: string }
  | { readonly allowed: false; readonly reason: string };

interface Rule {
  readonly field: RevisableField;
  readonly verdict: RevisionVerdict;
  /**
   * Allowed only when the change BROADENS (workplan 0170 §5.3): asked through
   * `RevisionFacts.recentOnly`, and `verdict` is the answer every other
   * direction gets, a caller that cannot say included.
   */
  readonly broadening?: RevisionVerdict;
  /**
   * Refused only once the migration has copied something (0153 open question
   * 5, item 4). Before that nothing sits outside the new value, so the reason
   * the row gives is not yet true. Asked through `RevisionFacts`; a caller
   * that cannot say is answered as if something was copied.
   */
  readonly onceCopied?: true;
}

/**
 * What a caller knows about the migration, for the rows whose answer depends
 * on it. Absent fields are read in the safe direction.
 */
export interface RevisionFacts {
  /** Whether its ledger holds an item. Absent means it may. */
  readonly copiedAnything?: boolean;
  /**
   * Which way `recentOnly` moves (workplan 0170 §5.3): from the last 90 days
   * to everything, or from everything to the last 90 days. Absent is read as
   * narrowing, the direction that is refused.
   */
  readonly recentOnly?: 'broadening' | 'narrowing';
}

const RULES: ReadonlyArray<Rule> = [
  {
    // A label. Nothing reads it to decide anything — `mappingId` is the seed
    // the ledger row is keyed by, and `name` was added (2026-09-05) precisely
    // so somebody could fix what their emails say without re-keying.
    field: 'name',
    verdict: { allowed: true },
  },
  {
    // The next pass simply happens sooner or later. Nothing already copied is
    // described by a cadence.
    field: 'schedule',
    verdict: { allowed: true },
  },
  {
    /**
     * THE FIELD THE OWNER NEEDS, and the one this plan was opened for.
     *
     * Safe BECAUSE of ADR-0046, which is not a coincidence: 0042 T7(d) made
     * the rendering scheme travel with the content hash so no comparison
     * crosses schemes. A file exported under `export-odf` and the same file
     * under `export-office` are distinguishable to every later pass, so a
     * policy change cannot be read as a content change — which is exactly what
     * would otherwise make this the most dangerous row in the table rather
     * than the safest. Somebody left this door ajar on purpose.
     *
     * The consequence is real and is stated rather than hidden: items already
     * copied under the old policy keep the rendering they were copied as. This
     * product does not delete or overwrite on a target (hard rule 2), so the
     * new policy applies to what is copied from here on. And since a Google
     * document's name is its format's (0042 T8 (b)), every one is copied again
     * under its new name, and the old copy stays as an earlier export.
     *
     * ONE FIELD FOR THE FORMAT OF ALL FOUR KINDS, also since each kind can
     * have its own (0042 T9). What may change, and why it is safe, is the same
     * for a Doc as for a deck, so a second row would be a second copy of this
     * one. The consequence says "whose format changes" because a change to one
     * kind re-copies that kind and leaves the other three alone.
     *
     * AND FOR A DROPBOX PAPER DOC's (workplan 0150 T3, D7): the same key,
     * with a `paper` kind, and the same reason it is safe, since a Paper
     * doc's name is its format's too (D4).
     */
    field: 'source.nativeFilePolicy',
    verdict: {
      allowed: true,
      consequence:
        'Items already copied keep the format they were copied in — this tool never ' +
        'overwrites what is in the new account. Every exported document whose format ' +
        'changes, a Google document or a Dropbox Paper doc, is copied again under the name ' +
        'the new format gives it; the copy in the old format stays, and the Deletions ' +
        'screen lists it as an earlier export, never as a deletion.',
    },
  },
  {
    /**
     * NARROWING SCOPE LEAVES COPIED ITEMS OUTSIDE IT, and there is no good
     * answer to what they then are.
     *
     * The ledger holds them as migrated, and they are: the copies exist on the
     * destination. But a verification pass scoped to the new root would not
     * find their sources, so every one of them reads as an item that vanished
     * — which is the shape a deletion detector acts on. Widening has the
     * mirror problem in a milder form: the newly-in-scope items are copied on
     * the next pass, which is probably what was wanted and is not what anybody
     * was told would happen.
     *
     * Refused rather than guessed at. A new migration keys a new ledger, and
     * the items already copied stay exactly where they are.
     */
    field: 'source.rootFolderId',
    // Before the first item, nothing is outside the new folder: a migration set
    // up and not started may still choose it (0153 open question 5, item 4).
    onceCopied: true,
    verdict: {
      allowed: false,
      reason:
        'The folder this migration copies from cannot be changed once it has copied ' +
        'anything. Items already copied would sit outside the new folder, and nothing ' +
        'could then say whether they are still yours to keep. Start a second migration ' +
        'for the other folder — what this one has already copied stays where it is.',
    },
  },
  {
    /**
     * A ledger full of items keyed against one system, pointed at another.
     *
     * Every natural key, cursor and content hash in it was produced by the old
     * source's reader. The next pass would compare what a different provider
     * says against them, find nothing it recognises, and copy the whole
     * account again beside the first copy.
     */
    field: 'source.type',
    verdict: {
      allowed: false,
      reason:
        'The system this migration copies FROM cannot be changed. Everything it has ' +
        'recorded so far is keyed to the old one, so the next pass would copy the whole ' +
        'account again alongside what is already there. Start a new migration for the ' +
        'other system.',
    },
  },
  {
    /**
     * WHOSE ACCOUNT IT READS, AND AT WHICH TENANT (2026-12-24). Both are the
     * saved account's, which other migrations may share, and it is put right
     * where it is saved: there somebody signs in, and the provider can say
     * whether the two are one account. Managed answered 200 with either and
     * stored neither.
     *
     * Not in `revisionSnapshotOf`: a snapshot the appliance stored before this
     * has neither, so its next boot would read every running migration as
     * changed, and refuse it.
     */
    field: 'source.account',
    verdict: {
      allowed: false,
      reason:
        'Whose account this migration copies from is not changed here: it belongs to the saved ' +
        'account. To put its address right, use Reconnect or Replace credentials on the Accounts ' +
        'page and fill in the right one. To copy from another account, start a new migration.',
    },
  },
  {
    // As the row above, for the directory a Microsoft account is asked at.
    field: 'source.tenantId',
    verdict: {
      allowed: false,
      reason:
        'The Microsoft tenant this migration asks for its account is not changed here: it belongs ' +
        'to the saved account. To put it right, use Reconnect or Replace credentials on the Accounts ' +
        'page and fill in the right one. To copy from an account in another tenant, start a new ' +
        'migration.',
    },
  },
  {
    // The same, from the other end: the ledger records what is on THIS target.
    field: 'target.type',
    verdict: {
      allowed: false,
      reason:
        'The system this migration copies TO cannot be changed. What it has recorded is ' +
        'a description of the old destination, and pointing it at a new one would make ' +
        'every one of those records a claim about a place that has never been written ' +
        'to. Start a new migration for the new destination.',
    },
  },
  {
    /**
     * The account within the destination — same shape as `rootFolderId`, and
     * refused for the same reason from the other side: the copies are in the
     * old account, and the ledger says they are on "the target".
     *
     * Not the same as the CREDENTIAL. Rotating a password or re-granting an
     * expired token is a different act on a different surface (the Connections
     * page), it is what `auth_expired` tells somebody to go and do, and
     * nothing here refuses it.
     */
    field: 'target.account',
    verdict: {
      allowed: false,
      reason:
        'The account this migration copies into cannot be changed once it has copied ' +
        'anything — what is already there would be left behind in the old one, with ' +
        'nothing recording that it is there. Reconnecting the same account with a new ' +
        'password or a renewed sign-in is a different thing and is done on the ' +
        'Connections page. To copy into a different account, start a new migration.',
    },
  },
  {
    /**
     * WHERE THE COPIES LAND in the destination (0153 open question 5, item 4):
     * *Put it in a folder of its own* on *Where does it go?*. Moved after the
     * first item, the copies already made would stay in the old folder with
     * nothing recording that they are there: the root folder's problem, from
     * the destination's side. Before it, nothing is anywhere yet.
     */
    field: 'target.folderPrefix',
    onceCopied: true,
    verdict: {
      allowed: false,
      reason:
        'The folder this migration copies into cannot be changed once it has copied anything — ' +
        'what is already there would be left in the old folder, with nothing recording that it ' +
        'is there. To copy into another folder, start a new migration.',
    },
  },
  {
    /**
     * ONLY THE LAST 90 DAYS, ONE WAY (workplan 0170 §5.3, the owner's D2:
     * *"One should be able to broaden the migration from 'only 90 days' to
     * 'all'. We dont do the other way around"*).
     *
     * Broadening needs nothing of the ledger: phase A wrote no content cursor
     * and a 90-day migration kept its own apart, so the next pass of each
     * windowed data type lists in full and copies the older items beside what
     * is there. Narrowing would leave copied items outside the window with
     * nothing to say whether they are still wanted, the root folder's
     * problem, and is refused whether or not anything was copied.
     */
    field: 'recentOnly',
    broadening: {
      allowed: true,
      consequence: 'The older items are copied next; what is already there stays.',
    },
    verdict: {
      allowed: false,
      reason:
        'A migration of everything cannot be changed to only the last 90 days: what it has ' +
        'copied from before them would sit outside it, with nothing recording whether it is ' +
        'still wanted. To try a destination with the last 90 days, start a new migration ' +
        'and choose Only the last 90 days.',
    },
  },
  {
    /**
     * WHICH CALENDARS SOMEBODY ELSE SHARES ARE COPIED ANYWAY (workplan 0171 T6).
     *
     * Either way, at any time. One chosen is copied from the next pass on, as
     * a calendar made yesterday would be. One no longer chosen is simply not
     * listed: a pass concludes nothing about a calendar it did not list, so
     * its copies are neither counted as deleted nor touched, and nothing sits
     * in doubt the way a narrowed folder's files would, because the choice
     * says for itself that the calendar was never this account's own.
     */
    field: 'calendars.copyNotOwned',
    verdict: {
      allowed: true,
      consequence:
        'A calendar chosen here is copied from the next pass on. One no longer chosen stops being ' +
        'copied: what was copied from it stays where it is, and nothing is deleted.',
    },
  },
];

/**
 * May this field be revised on a migration that already exists?
 *
 * Called by BOTH editions, for the reason `parseGoogleDriveSource` is: a
 * revision the appliance refuses must not be one the managed edition quietly
 * performs, and the way that stops being true is two implementations of the
 * same table.
 *
 * Deliberately answers per FIELD and not per value. "May this change at all"
 * is a property of what the field describes — a ledger keyed to one source, a
 * folder scope copied items sit inside — and it does not become safe because
 * the new value happens to be a nice one. Whether a VALUE is acceptable is
 * `parseGoogleDriveSource`'s question, and it is asked as well as this, never
 * instead of it.
 */
export function mayRevise(field: RevisableField, facts: RevisionFacts = {}): RevisionVerdict {
  const rule = RULES.find((r) => r.field === field);
  // Unreachable while the union and the table agree, and the guard test holds
  // that. `throw` rather than a permissive default: a field this table has no
  // opinion on must not be revised because nobody wrote a row for it.
  if (!rule) throw new Error(`no revision rule for "${field}" — add one to config-revision.ts`);
  // Only a caller that KNOWS nothing was copied is let through: `undefined`
  // is the appliance's comparison, which cannot say, and keeps its refusal.
  if (rule.onceCopied && facts.copiedAnything === false) return { allowed: true };
  if (rule.broadening && facts.recentOnly === 'broadening') return rule.broadening;
  return rule.verdict;
}

/**
 * Every field a caller proposed that this rule refuses, with its reason.
 *
 * The shape a route or a boot check wants: hand it what somebody asked to
 * change and get back the refusals to report. Empty means every proposed field
 * may change — which is not the same as "nothing was proposed", and a caller
 * that needs to tell those apart already knows what it passed in.
 *
 * ALL of them, never the first: somebody who changed three forbidden fields
 * and is told about one will fix it and be refused again, twice.
 */
export function refusalsFor(
  fields: Iterable<RevisableField>,
  facts: RevisionFacts = {},
): ReadonlyArray<{ readonly field: RevisableField; readonly reason: string }> {
  const refused: Array<{ field: RevisableField; reason: string }> = [];
  for (const field of fields) {
    const verdict = mayRevise(field, facts);
    if (!verdict.allowed) refused.push({ field, reason: verdict.reason });
  }
  return refused;
}

/**
 * WHAT A MIGRATION SAID IT WAS, keyed by the paths this rule already speaks
 * (workplan 0125 T2).
 *
 * The same dotted keys as `RevisableField`, for the reason those exist at all:
 * a snapshot spelled in one edition's own words would have to be translated —
 * badly — before this table could judge it.
 *
 * A field ABSENT from the snapshot means the config did not declare it, which
 * is itself a value worth comparing: dropping `source.rootFolderId` widens the
 * scope to the whole account, and that is exactly the change the rule refuses.
 * So absent-to-present and present-to-absent both count as a change.
 *
 * Callers pass EFFECTIVE values, not raw ones. `nativeFilePolicy` absent means
 * `refuse` to the engine, and a snapshot that recorded the literal absence
 * would report a change the first time somebody wrote the default down.
 */
export type RevisionSnapshot = Readonly<Partial<Record<RevisableField, string>>>;

export interface RevisionComparison {
  /**
   * Nothing was recorded before this, so there is nothing to compare against.
   *
   * NOT "nothing changed" — hard rule 9, at the one moment it decides whether
   * a running migration keeps running. An appliance upgrading into this has a
   * live migration and no snapshot, and refusing it on a comparison that was
   * never made would strand it for something nobody can show it did.
   */
  readonly firstRecord: boolean;
  /** Every field whose effective value differs, refused or not. */
  readonly changed: ReadonlyArray<RevisableField>;
  /** The changed fields this rule refuses, each with what it was and is. */
  readonly refusals: ReadonlyArray<{
    readonly field: RevisableField;
    readonly from: string;
    readonly to: string;
    readonly reason: string;
  }>;
}

/** What a snapshot records for a 90-day migration, and how a refusal names it. */
export const RECENT_ONLY_SNAPSHOT = 'only the last 90 days';

/** How an absent value reads in a refusal, so "gone" never prints as nothing. */
const NOT_DECLARED = '(not set)';

/**
 * Compare what a migration declares NOW against what it declared last time.
 *
 * The half the appliance never had. Managed enforces `mayRevise` at its edit
 * route, where a change arrives as a request with the old values in the
 * database beside it. The appliance's config is a file its operator owns, so
 * there was no request and nothing to compare against — this is the
 * comparison, and `RevisionSnapshot` is the thing it compares against.
 *
 * Refuses NOTHING on a first record, by construction rather than by a caller
 * remembering to check: `previous === undefined` returns no refusals whatever
 * the current values are.
 */
export function compareRevision(
  previous: RevisionSnapshot | undefined,
  current: RevisionSnapshot,
): RevisionComparison {
  if (previous === undefined) return { firstRecord: true, changed: [], refusals: [] };
  const changed = REVISABLE_FIELDS.filter((f) => previous[f] !== current[f]);
  // The one field whose answer depends on its direction: a value dropped is
  // the 90-day setting taken away, which broadens (workplan 0170 §5.3).
  const facts: RevisionFacts = {
    recentOnly:
      previous.recentOnly !== undefined && current.recentOnly === undefined ? 'broadening' : 'narrowing',
  };
  return {
    firstRecord: false,
    changed,
    // `refusalsFor` is the one place that decides WHICH changes are refused;
    // this only adds what each one was and is, so an operator reading the
    // refusal does not have to go and diff the file themselves.
    refusals: refusalsFor(changed, facts).map((r) => ({
      field: r.field,
      from: previous[r.field] ?? NOT_DECLARED,
      to: current[r.field] ?? NOT_DECLARED,
      reason: r.reason,
    })),
  };
}

/**
 * What a mapping FILE declares, as the snapshot this rule compares.
 *
 * Only the appliance needs this: managed's mapping is rows in a database and
 * its edit route already has the old values beside the new ones. Here the
 * config file IS the record, so the fields have to be lifted out of it into
 * the rule's own vocabulary before anything can be compared.
 *
 * Typed against the config unions rather than a loose bag, so a source that
 * grows a root folder or a target that grows an account cannot quietly stop
 * being snapshotted: `in` narrows the union member, and a member without the
 * field contributes nothing rather than `undefined`.
 *
 * `source.nativeFilePolicy` is recorded EFFECTIVE — absent means `refuse` to
 * the engine, and a snapshot of the literal absence would report a change the
 * first time somebody wrote the default down in their own file. See
 * `nativeFilePolicySnapshot` for how a format per kind is recorded.
 */
export function revisionSnapshotOf(config: {
  readonly source: {
    readonly type: string;
    readonly rootFolderId?: unknown;
    readonly nativeFilePolicy?: GoogleNativeFilePolicy | undefined;
    readonly nativeFilePolicies?: NativeFilePolicies | DropboxNativeFilePolicies | undefined;
  };
  readonly target: { readonly type: string; readonly user?: unknown };
  readonly recentOnly?: unknown;
  readonly calendars?: CalendarsSetting | undefined;
}): RevisionSnapshot {
  // Declared optional-and-`unknown` rather than narrowed here: every config
  // union member satisfies it (a member without the field simply has it
  // absent), so the call site needs no cast and a source that GROWS a root
  // folder is snapshotted the day it does. The export formats alone are typed,
  // because what is recorded is what they MEAN, and only a typed value can be
  // asked that.
  const { source, target } = config;
  return {
    // Whether, never its anchor: the appliance writes the anchor itself after
    // the first record, and that is not a change (workplan 0170 §5.4).
    ...(config.recentOnly !== undefined ? { recentOnly: RECENT_ONLY_SNAPSHOT } : {}),
    // The choice itself, in one order, so moving a line in the file is no
    // change. No setting is left out: it copies them all, and an empty list none.
    ...(config.calendars !== undefined ? { 'calendars.copyNotOwned': chosenCalendars(config.calendars) } : {}),
    'source.type': source.type,
    'target.type': target.type,
    ...('rootFolderId' in source && typeof source.rootFolderId === 'string'
      ? { 'source.rootFolderId': source.rootFolderId }
      : {}),
    ...('user' in target && typeof target.user === 'string'
      ? { 'target.account': target.user }
      : {}),
    // A Dropbox source's formats are its Paper docs' (0150 T3): the one kind,
    // recorded effective, so a mapping that never set it reads `refuse`, as
    // every Dropbox snapshot stored before this does.
    'source.nativeFilePolicy':
      source.type === 'dropbox'
        ? ((source.nativeFilePolicies as DropboxNativeFilePolicies | undefined)?.paper ?? 'refuse')
        : nativeFilePolicySnapshot(
            source as {
              readonly nativeFilePolicy?: GoogleNativeFilePolicy | undefined;
              readonly nativeFilePolicies?: NativeFilePolicies | undefined;
            },
          ),
  };
}

/** `calendars.copyNotOwned` as a snapshot records it (workplan 0171 T6). */
function chosenCalendars({ copyNotOwned }: CalendarsSetting): string {
  return copyNotOwned === 'all' ? copyNotOwned : JSON.stringify([...copyNotOwned].sort());
}

/**
 * `source.nativeFilePolicy` as a snapshot records it: the format each kind is
 * EFFECTIVELY exported in (workplan 0042 T9), as `nativeFilePoliciesOf`
 * answers it for the connector.
 *
 * One format when all four kinds agree, which is every mapping written before
 * a kind could have its own, so a snapshot already stored does not read as a
 * change on the first boot after this. One `kind: format` pair per kind when
 * they differ, so a change to any one kind is a change to this field. Writing
 * the single setting out per kind is therefore not a change either.
 */
function nativeFilePolicySnapshot(source: {
  readonly nativeFilePolicy?: GoogleNativeFilePolicy | undefined;
  readonly nativeFilePolicies?: NativeFilePolicies | undefined;
}): string {
  const effective = nativeFilePoliciesOf(source);
  const formats = GOOGLE_EDITOR_KINDS.map((kind) => effective[kind]);
  if (formats.every((format) => format === effective.document)) return effective.document;
  return GOOGLE_EDITOR_KINDS.map((kind) => `${kind}: ${effective[kind]}`).join(', ');
}
