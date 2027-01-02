// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The sharing queue (ADR-0032, accepted 2026-08-16; workplan 0052).
 *
 * §14.2's write half, finally — but shaped as a CHECKLIST, which was the
 * owner's own addition to the acceptance: every grant the inventory found is
 * a row the owner settles, whether the tool can act on it or not. `applied`
 * is the tool doing it through the target's share API; `done_manual` is the
 * owner doing it by hand and ticking it off; `skipped` is the owner deciding
 * it does not carry over — and all three keep who and when, so "what still
 * needs doing" is a query, not a memory.
 *
 * THE INVITE IS THE NOTIFICATION (ADR-0032 §4). `applyShareGrant` never
 * emails anybody: it asks the TARGET to create the share, and the target's
 * own machinery tells the grantee — the message comes from the platform the
 * person will actually use, carrying a working link, and it cannot disagree
 * with the access because it IS the access. This module refuses everything
 * that would break that promise: applying before cutover (an invite into a
 * half-filled target), applying a link share (an unknown audience cannot be
 * notified), applying a `manual` verdict (no clean equivalent exists), and
 * applying on a target with no share API (the row stays a manual step, with
 * the protocol gap named).
 *
 * Refusals are answers, verbatim, per item — the same posture as apply on a
 * deletion (ADR-0024) even though nothing here destroys: a share is
 * OUTWARD-FACING, and outward-facing is why it gets the ceremony.
 */

import { createHash } from 'node:crypto';
import type {
  ConfirmedAddressChange,
  DiscoveryDomain,
  Ledger,
  MappingId,
  NotRead,
  NotReadLine,
  NotReadListing,
  PermissionGrant,
  PermissionListing,
  PermissionSubject,
  ShareGrantRow,
  ShareLimit,
  ShareRefusalKind,
  SharesBeforeCutover,
  SharingCount,
  SharingReading,
  TenantId,
} from '@openmig/shared';
import {
  DISCOVERY_DOMAINS,
  PRESS_REFUSAL,
  SHARE_REFUSAL,
  countSharing,
  dataTypeOfShare,
  fileRole,
  fileShareIn,
  groupShareGrants,
  limitAfterRefusals,
  newAddressFor,
  nextcloudHolder,
  reasonPair,
  spentTheLimit,
} from '@openmig/shared';
import { mapGrant, type CalendarTarget, type PermissionMapping, type ReportLanguage } from './permission-map.ts';

/**
 * A grant's identity across rescans: what it is on, who holds it, at what
 * level, and whether it is a link. NOT the raw blob — Drive re-serialising a
 * permission (field order, an added attribute) must not make yesterday's
 * decided row look like a new grant.
 */
export function shareGrantHash(grant: PermissionGrant): string {
  return createHash('sha256')
    .update(
      [grant.subject, grant.on, grant.grantee ?? '', grant.role, grant.viaLink ? 'link' : 'person'].join(
        '\u0000',
      ),
      'utf8',
    )
    .digest('hex');
}

/**
 * What the ledger's upsert wants, derived from one inventory grant.
 * `calendars` is where this migration's calendars go (`mapGrant`).
 */
export function shareGrantRowFrom(grant: PermissionGrant, calendars?: CalendarTarget): {
  grantHash: string;
  subject: string;
  onLabel: string;
  grantee?: string;
  role: string;
  viaLink: boolean;
  raw: string;
  verdict: 'clean' | 'manual';
  verdictTarget: string;
  itemKey?: string;
  parentKey?: string;
  isContainer?: boolean;
} {
  const mapping = mapGrant(grant, 'en', calendars);
  return {
    grantHash: shareGrantHash(grant),
    subject: grant.subject,
    onLabel: grant.on,
    ...(grant.grantee ? { grantee: grant.grantee } : {}),
    role: grant.role,
    viaLink: grant.viaLink === true,
    raw: grant.raw,
    verdict: mapping.verdict,
    verdictTarget: storedLine(mapping),
    // Where the source says it sits (workplan 0123 T4), carried through
    // UNCHANGED and never defaulted. A source that did not say leaves these
    // absent all the way to the column, so the queue lists that row on its own
    // instead of folding it under a container nobody reported.
    //
    // `isContainer` is compared to undefined rather than spread on truthiness:
    // `false` is a source saying "not a folder", which must not be dropped as
    // if it had said nothing.
    ...(grant.itemKey !== undefined ? { itemKey: grant.itemKey } : {}),
    ...(grant.parentKey !== undefined ? { parentKey: grant.parentKey } : {}),
    ...(grant.isContainer !== undefined ? { isContainer: grant.isContainer } : {}),
  };
}

/** What the table says of a grant, as the row stores it: the target with its note. */
const storedLine = (m: PermissionMapping): string => (m.note ? `${m.target} — ${m.note}` : m.target);

type RowFacts = Pick<ShareGrantRow, 'subject' | 'onLabel' | 'grantee' | 'role' | 'viaLink' | 'raw' | 'itemKey'>;

/**
 * A row that alpha.60 read at a Nextcloud says what may be done, and not who may: a group `admin` was there as a person
 * of that name. Its evidence says it, and once the old account is closed nobody reads the list again (0055 T6).
 */
function rightOf({ subject, role, raw }: RowFacts): string {
  if (subject !== 'drive_item' || fileShareIn(role).marks.length > 0) return role;
  try {
    const said = (JSON.parse(raw) ?? {}) as { readonly share_type?: unknown };
    const mark = said.share_type === undefined ? undefined : nextcloudHolder(said.share_type);
    return mark === undefined ? role : fileRole(role, mark);
  } catch {
    return role;
  }
}

/** The grant a stored row was made from, as far as the table reads one. */
const grantOf = (row: RowFacts): PermissionGrant => ({
  // The row stores the subject as plain text; mapGrant only compares it.
  subject: row.subject as PermissionSubject,
  on: row.onLabel,
  ...(row.grantee ? { grantee: row.grantee } : {}),
  role: rightOf(row),
  viaLink: row.viaLink,
  raw: row.raw,
  // Which calendar it is, without which nothing can share it (workplan 0171 T7).
  ...(row.itemKey === undefined ? {} : { itemKey: row.itemKey }),
});

/**
 * A stored row with the verdict the table gives it NOW, on this destination.
 *
 * A row's verdict is written when the list is read from the source, so a
 * calendar's row found before 2026-12-23 still says `clean`, and does not say
 * which calendar it is on, which a press has to know. Whatever applies, counts
 * or shows rows reads them through here. Only ever towards `manual`: a row a
 * person was told is theirs is not taken over because the table changed. It is
 * once they have the list read again (`upsertShareGrants`).
 *
 * A calendar's row that is a person's is said as the table says it now: what
 * it was stored with can say that Ownpace cannot share a calendar at all.
 */
export function asJudgedNow(row: ShareGrantRow, calendars?: CalendarTarget): ShareGrantRow {
  if (row.verdict === 'manual' && row.subject !== 'calendar') return row;
  const now = mapGrant(grantOf(row), 'en', calendars);
  return now.verdict === 'clean' ? row : { ...row, verdict: now.verdict, verdictTarget: storedLine(now) };
}

/**
 * The line under a checklist row, in the reader's language (UX sweep,
 * 2026-10-17).
 *
 * The stored `verdictTarget` is English, with mapGrant's developer note glued
 * on, and a Dutch reader read that under every row of the *Deel-checklist*.
 * This says the target again from the row's own facts, in `lang`, and leaves
 * the note off: it is for whoever reads this table, not for the owner. The
 * stored line is left as it is, because `applyShareGrant`'s manual-only
 * refusal quotes it.
 *
 * The language never touches the verdict, and a row whose stored verdict the
 * table no longer gives is served as the table has it (`asJudgedNow`).
 */
export function verdictTargetFor(row: RowFacts, lang: ReportLanguage, calendars?: CalendarTarget): string {
  return mapGrant(grantOf(row), lang, calendars).target;
}

/** Every kind of thing that a row can be about. */
const SUBJECTS: readonly PermissionSubject[] = ['mailbox', 'calendar', 'drive_item'];

export interface RefreshShareGrantsDeps {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly ledger: Pick<Ledger, 'upsertShareGrants' | 'recordAuditEvent'>;
  /** Who asked for the reading: it is recorded with their name to it (`lastSharingReading`). */
  readonly readBy: string;
  /** Called, not thrown, when the reading cannot be recorded. */
  readonly onError?: (message: string, err: unknown) => void;
  /** Where this migration's calendars go (`mapGrant`). Not said, a calendar's row is a person's to do. */
  readonly calendars?: CalendarTarget;
  /**
   * The inventory scans to draw from — the same functions the §14.2 report
   * composes (calendar sharing, drive sharing), so the queue can never know
   * MORE than the report.
   */
  readonly scans: ReadonlyArray<() => Promise<PermissionListing>>;
  /**
   * Why mailbox delegation could not be inventoried, in the source's words.
   *
   * REQUIRED, and not one of `scans`, for the same reason
   * `runPermissionInventory` refuses to make it a dep: no connector emits a
   * `mailbox` grant on any provider, so this section is always true and the
   * way it would get lost is the way sections always get lost — a caller that
   * forgot to pass one. The report has enforced that since 0029 T1; this
   * queue did not, and the two surfaces answering the same question
   * differently is what the owner found on his first live run: the report
   * named mailbox delegation, and the checklist beside it said nothing, so
   * "nobody looked" read as "nothing to find" on the screen built to keep
   * those apart (hard rule 9).
   */
  readonly delegationReason: string;
  /**
   * `delegationReason` in Dutch, where the caller has it (the owner,
   * 2026-10-16). Absent, the Dutch list says the English as it came.
   */
  readonly delegationReasonNl?: string;
  /** And as the page lists it: one short line. */
  readonly delegationLine?: NotReadLine;
  /**
   * What the migration copies. Its page speaks of nothing else (the owner,
   * 2027-01-01): a Dropbox migration was told of a mailbox and of calendars,
   * and has neither. Not said, nothing is left out.
   */
  readonly copies?: ReadonlySet<DiscoveryDomain>;
  /**
   * Whether a kind of thing is past its own switch, as `ApplyShareDeps` asks
   * it. What was not read is then looked up in the old account, and no longer
   * noted beforehand. Not said, it is before the switch.
   */
  readonly isCutOver?: (subject: string) => boolean;
}

export interface RefreshShareGrantsResult {
  /** Rows now waiting on the owner (new + still-open known rows). */
  readonly open: number;
  /**
   * What could NOT be turned into rows, verbatim — a blind spot is a
   * checklist item too, just one the tool cannot enumerate for you.
   */
  readonly blindSpots: ReadonlyArray<string>;
  /**
   * The same blind spots, in the same order, for a Dutch screen (the owner,
   * 2026-10-16): each one's Dutch where the sentence is ours and has it, and
   * the English as it came where it has none (a provider's own words). Never
   * shorter than `blindSpots`, so a reader of either list misses nothing.
   */
  readonly blindSpotsNl: ReadonlyArray<string>;
  /**
   * The same again for the page, in parts (the owner, 2027-01-01): what each
   * is about, one short sentence in both languages, whether that is past its
   * switch, and what would help. Only of what the migration copies. The two
   * lists above stay as they were for whoever reads them.
   */
  readonly notRead: ReadonlyArray<NotRead>;
  /**
   * How many kinds of thing were read, with anything shared among them or not.
   * Without it an empty list has two meanings, and a page can only guess:
   * nobody shares anything, or nothing was read. A migration of contacts alone
   * has nothing to read, and nothing that was not read either (hard rule 9).
   */
  readonly kindsRead: number;
  /**
   * Whether the migration copies things that somebody else shares with this
   * account. Those are not on the list, for who can open them is theirs to say,
   * and the page tells that the others do not come along.
   */
  readonly fromOthers: boolean;
  /**
   * Whether a file among those is shared by itself too, by this account or by
   * another: then no page says that nothing is shared.
   */
  readonly apartInTheirs: boolean;
}

/**
 * Run the scans and write the queue's rows. Decisions survive (ADR-0032).
 *
 * A READING TAKES THE PLACE OF THE LAST ONE (2027-01-01). A list kept what was on
 * it, so somebody whose access was taken back in the old account since was still
 * there, and a press gave it to them in the new one. Now a kind that was read
 * whole loses the open rows that this reading did not bring. One that could not
 * be read, or not to its end, loses none. And a kind that the migration does not
 * copy has no business on the list, whatever an earlier release put there.
 *
 * BEFORE THE SWITCH ALONE. After it people clear out the old account, and then a
 * reading would empty the list just when it is worked down, and nobody would
 * know any more who had what. So from then on it only adds and refreshes. The
 * books ask that as they write (`upsertShareGrants`), for a reading takes minutes.
 */
export async function refreshShareGrants(
  deps: RefreshShareGrantsDeps,
): Promise<RefreshShareGrantsResult> {
  const rows: Array<ReturnType<typeof shareGrantRowFrom>> = [];
  const blindSpots: string[] = [];
  const blindSpotsNl: string[] = [];
  const notRead: NotRead[] = [];
  /** Whether another reading can bring what this one did not: after a permission, a sign-in, or by itself. */
  let anotherHelps = false;
  const say = ({ reason, reasonNl = reason, line, needs, connectionId }: NotReadListing): void => {
    blindSpots.push(reason);
    blindSpotsNl.push(reasonNl);
    const kind = line && dataTypeOfShare(line.about);
    if (kind !== undefined && deps.copies?.has(kind) === false) return;
    const { mayPass, ...shown } = line ?? { en: reason, nl: reasonNl, mayPass: undefined };
    if (needs !== undefined || mayPass === true) anotherHelps = true;
    notRead.push({
      // A reason that nobody made a line of is said as it came. It is long,
      // and a reading that failed must not go by in silence (hard rule 9).
      ...shown,
      // For one that is about nothing in particular, the whole migration's.
      switched: deps.isCutOver?.(line?.about ?? '') === true,
      ...(needs === undefined ? {} : { needs }),
      ...(connectionId === undefined ? {} : { connectionId }),
    });
  };
  // First and always, whatever the caller passed. See `delegationReason`.
  say({
    kind: 'not_discoverable',
    reason: deps.delegationReason,
    ...(deps.delegationReasonNl === undefined ? {} : { reasonNl: deps.delegationReasonNl }),
    ...(deps.delegationLine === undefined ? {} : { line: deps.delegationLine }),
  });
  let kindsRead = 0;
  let fromOthers = false;
  let apartInTheirs = false;
  const notCopied = SUBJECTS.filter((subject) => deps.copies?.has(dataTypeOfShare(subject)!) === false);
  const replaced: PermissionSubject[] = [];
  for (const scan of deps.scans) {
    const listing = await scan();
    if (listing.kind === 'listed') {
      kindsRead += 1;
      fromOthers ||= listing.fromOthers === true;
      apartInTheirs ||= listing.apartInTheirs === true;
      if (listing.about !== undefined) replaced.push(listing.about);
      rows.push(...listing.grants.map((grant) => shareGrantRowFrom(grant, deps.calendars)));
    } else say(listing);
  }
  const open = await deps.ledger.upsertShareGrants(deps.tenantId, deps.mappingId, rows, replaced, notCopied);
  // WHAT A READING SAID IS KEPT, ALSO OF ONE THAT FOUND NOTHING (`SharingReading`).
  // Not where another one would bring more: then the list stays asked for.
  if (!anotherHelps) {
    const kept = notRead.map(({ about, en, nl }) => ({ ...(about === undefined ? {} : { about }), en, nl }));
    try {
      await deps.ledger.recordAuditEvent(deps.tenantId, {
        actor: deps.readBy,
        action: SHARE_READ,
        entity: 'share_grant',
        detail: { mappingId: deps.mappingId, kindsRead, found: rows.length, fromOthers, apartInTheirs, notRead: kept },
      });
    } catch (err) {
      deps.onError?.('recording what the reading of the sharing said failed (the list itself stands)', err);
    }
  }
  return { open, blindSpots, blindSpotsNl, notRead, kindsRead, fromOthers, apartInTheirs };
}

/** What the record calls a reading of who has access in the old account. */
const SHARE_READ = 'share.read';

/**
 * What the last reading of the old account's sharing said, or undefined where
 * nobody asked for one yet, or another one would bring more. Every line in the
 * tense of before the switch: `inTheTenseOfNow` is for a page.
 */
export async function lastSharingReading(
  ledger: Pick<Ledger, 'latestAuditEvent'>,
  tenantId: TenantId,
  mappingId: MappingId,
): Promise<SharingReading | undefined> {
  const kept = await ledger.latestAuditEvent(tenantId, { action: SHARE_READ, mappingId });
  if (kept === undefined) return undefined;
  const said = kept.detail as unknown as Omit<SharingReading, 'at' | 'notRead'> & { readonly notRead: ReadonlyArray<Omit<NotRead, 'switched'>> };
  return {
    at: kept.at,
    kindsRead: said.kindsRead,
    fromOthers: said.fromOthers,
    apartInTheirs: said.apartInTheirs,
    notRead: said.notRead.map((line) => ({ ...line, switched: false })),
  };
}

/** The same for a page that is opened now: what has switched since is looked up in the old account, and no longer noted beforehand. */
export function inTheTenseOfNow(reading: SharingReading, isCutOver: (subject: string) => boolean): SharingReading {
  return { ...reading, notRead: reading.notRead.map((line) => ({ ...line, switched: isCutOver(line.about ?? '') })) };
}

/** What the screens say of a migration's sharing: the open rows, and whether somebody still has to ask for the list. One read for both editions. */
export async function readSharingCount(
  ledger: Pick<Ledger, 'listShareGrants' | 'latestAuditEventAt'>,
  tenantId: TenantId,
  mappingId: MappingId,
): Promise<SharingCount> {
  const rows = await ledger.listShareGrants(tenantId, mappingId);
  // The record is asked only where the rows cannot say it. Somebody who shares
  // nothing has a list without a row, and the steps before a switch went on
  // asking them for it (2027-01-02).
  const readAt = rows.length === 0 ? await ledger.latestAuditEventAt(tenantId, { action: SHARE_READ, mappingId }) : undefined;
  return countSharing(rows, readAt);
}

/** The checklist's progress line: what is settled, what still waits. */
export interface ShareChecklistSummary {
  readonly total: number;
  readonly open: number;
  readonly applied: number;
  readonly doneManual: number;
  readonly skipped: number;
  /** Open rows the tool cannot apply — the owner's own remaining steps. */
  readonly openManual: number;
}

export function summariseShareGrants(
  rows: ReadonlyArray<ShareGrantRow>,
  calendars?: CalendarTarget,
): ShareChecklistSummary {
  return {
    total: rows.length,
    open: rows.filter((r) => r.state === 'open').length,
    applied: rows.filter((r) => r.state === 'applied').length,
    doneManual: rows.filter((r) => r.state === 'done_manual').length,
    skipped: rows.filter((r) => r.state === 'skipped').length,
    openManual: rows.filter((r) => r.state === 'open' && asJudgedNow(r, calendars).verdict === 'manual').length,
  };
}

export type ShareActionOutcome =
  | { readonly ok: true; readonly row: ShareGrantRow }
  | {
      readonly ok: false;
      readonly code: string;
      readonly reason: string;
      /**
       * The same in Dutch. Every refusal of ours has it (0055 T6), and the
       * target's where the edition said it in both languages. Absent, `reason`
       * is shown as served.
       */
      readonly reasonNl?: string;
      /**
       * Set with `target_limited`: the target's limit on new shares was
       * reached (`ShareLimit`), and nothing about this row was refused.
       */
      readonly limited?: ShareLimit;
      /**
       * Set with `target_refused` when the edition said which refusal it was
       * (`shareRefusalKind`): a press reads it when it meets the limit after
       * refusals (`limitAfterRefusals`). Never on the wire.
       */
      readonly refusedAs?: ShareRefusalKind;
    };

export interface ShareQueueDeps {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly ledger: Pick<
    Ledger,
    'listShareGrants' | 'decideShareGrant' | 'recordAuditEvent'
  >;
  /** Who is acting — attribution is required, the checklist has no anonymous ticks. */
  readonly decidedBy: string;
  /** Called, not thrown, when the audit row cannot be written. */
  readonly onError?: (message: string, err: unknown) => void;
}

export interface ApplyShareDeps extends ShareQueueDeps {
  /**
   * The cutover gate (ADR-0032 §5), resolved by the edition: an invite is an
   * announcement that the new system is live, so a share applied into a
   * half-filled target is the wrong announcement from the right channel.
   * Asked of each share's own data type (0128 T5, slice 6, the owner's D8):
   * whether it is at or past its cutover (`shareMayBeApplied`, by subject).
   */
  readonly isCutOver: (subject: string) => boolean;
  /**
   * The target's share API for files, when it has one — absent means the row
   * stays a manual step. The implementation notifies the grantee itself; that
   * is the point (§4).
   */
  readonly createShare?: CreateShare;
  /**
   * The share of a calendar on the target (workplan 0171 T7), when its
   * calendars can be shared from here, which a Nextcloud's can. A calendar's
   * row goes to this and never to `createShare`, whose shares are of files:
   * absent, a calendar's row is a person's step, whatever it was stored as.
   */
  readonly createCalendarShare?: CreateShare;
  /**
   * The organisation's CONFIRMED address changes (ADR-0055 decision 7;
   * workplan 0168 §2.4, T6). A row is a person's confirmation of a grantee's
   * new address, so a grantee whose old address has one is sent to the new
   * address, on every press. An address the request does carry wins: a person
   * typed it on the page. The press is still a person's, and the record says
   * where each share went.
   */
  readonly addressChanges?: ReadonlyArray<ConfirmedAddressChange>;
}

/**
 * WHICH KINDS OF SHARE ON A LIST WAIT FOR THE SWITCH, for the page (workplan 0052
 * T10). It let somebody confirm each address of a folder and press twice, and only
 * then said that it was too early. So the list says it beforehand, and asks the
 * gate that every press is held to, with what each row is on: the page and the
 * door cannot answer differently. One read for both editions.
 */
export function sharesBeforeCutover(
  rows: ReadonlyArray<Pick<ShareGrantRow, 'subject'>>,
  isCutOver: ApplyShareDeps['isCutOver'],
): SharesBeforeCutover {
  return { beforeCutover: [...new Set(rows.map((row) => row.subject))].filter((subject) => !isCutOver(subject)).sort() };
}

/** One share asked of the target: what came of it, in the edition's words when it was refused. */
type CreateShare = (
  row: ShareGrantRow,
  /**
   * Where to actually send it, when a person confirmed an address that is
   * not the one the source recorded (ADR-0032 §6). Absent means the row's
   * own grantee — the implementation decides, so a target with no notion of
   * an address override is not obliged to grow one.
   */
  shareWith?: string,
) => Promise<
  | { readonly ok: true }
  /**
   * `reasonNl` beside `reason` when the edition says the refusal in both
   * languages; `limited` when the target answered with its limit on new
   * shares rather than with a refusal (`ShareLimit`, `@openmig/shared`);
   * `refusedAs`, which refusal it was, when the edition knows.
   */
  | {
      readonly ok: false;
      readonly reason: string;
      readonly reasonNl?: string;
      readonly limited?: ShareLimit;
      readonly refusedAs?: ShareRefusalKind;
    }
>;

/** A press judges a calendar's row by what it can do: with no share for one, it is a person's step. */
const calendarsOf = (deps: Pick<ApplyShareDeps, 'createCalendarShare'>): CalendarTarget =>
  deps.createCalendarShare ? 'nextcloud' : 'other';

async function findOpenRow(
  deps: ShareQueueDeps,
  grantId: string,
  calendars?: CalendarTarget,
): Promise<ShareActionOutcome> {
  const rows = await deps.ledger.listShareGrants(deps.tenantId, deps.mappingId);
  const row = rows.find((r) => r.id === grantId);
  if (!row) return { ok: false, code: 'not_found', ...reasonPair(PRESS_REFUSAL.rowGone) };
  if (row.state !== 'open') return { ok: false, code: 'already_settled', ...reasonPair(PRESS_REFUSAL.rowAnswered) };
  return { ok: true, row: asJudgedNow(row, calendars) };
}

async function audit(
  deps: ShareQueueDeps,
  action: string,
  row: ShareGrantRow,
  /** Where it actually went, when that is not the address the source named. */
  sentTo?: string,
): Promise<void> {
  try {
    await deps.ledger.recordAuditEvent(deps.tenantId, {
      actor: deps.decidedBy,
      action,
      entity: 'share_grant',
      detail: {
        mappingId: deps.mappingId,
        grantId: row.id,
        on: row.onLabel,
        ...(row.grantee ? { grantee: row.grantee } : {}),
        // THE RECORD SAYS WHERE IT WENT, not only where the source pointed.
        // A corrected address (§6) used to leave `grantee: anna@old` in the
        // log while the invitation landed at anna@new — a record of an act
        // that names the wrong recipient is worse than one that names none.
        ...(sentTo && sentTo !== row.grantee ? { sentTo } : {}),
        role: row.role,
      },
    });
  } catch (err) {
    // The decision row itself carries the attribution; a failed audit write
    // must not undo a settled checklist item.
    deps.onError?.('[share-queue] audit write failed', err);
  }
}

/**
 * Re-create one grant on the target, through its own share API — the target
 * notifies the grantee (the invite IS the notification). Every gate answers
 * with a reason the queue shows verbatim.
 */
/*
 * IF A BULK APPLY IS EVER WRITTEN, IT STARTS SILENT (0103 T6, ADR-0043).
 * Today every grant is applied one at a time by a person, and the button is
 * labelled outward-facing — that design IS the notification policy, and the
 * owner's cutover intent (2026-08-25) is one deliberate announcement moment,
 * not per-item mail. The per-API silence flags for that future verb, recorded
 * here so it is born silent rather than patched later:
 *   Google Drive  permissions.create?sendNotificationEmail=false
 *   MS Graph      driveItem:invite  body {"sendInvitation": false}
 *   Box           POST /collaborations?notify=false
 *   Dropbox       sharing/add_folder_member {"quiet": true}
 * (Graph/Drive verified against vendor references in workplan 0103; Box and
 * Dropbox to be re-verified at build time.)
 */
/**
 * One sentence, one source: every press refuses a share applied before its
 * cutover in these words, the per-row apply, the one-go press and the folder
 * press alike. Two copies would drift, and a gate paraphrasing its own rule
 * eventually disagrees with it (workplan 0084, run #18).
 *
 * This one is the whole migration's: a share the gate cannot place, and the
 * announcement of the shares carried by hand (0104 T3), which waits for every
 * data type. A share of one data type is refused in its own words
 * (`notCutOverReason`).
 */
export const NOT_CUT_OVER_REASON =
  'Shares are applied at or after cutover, not before: the share invite is an ' +
  'announcement that the new account is live, and this migration is not cut over yet. ' +
  'Work the sharing checklist once it is (ADR-0032).';

/** How a refusal names a data type: its shares are "on this migration's calendars". */
const SHARED_DATA: Record<DiscoveryDomain, { readonly noun: string; readonly nl: string; readonly plural: boolean }> = {
  email: { noun: 'mail', nl: 'e-mail', plural: false },
  calendar: { noun: 'calendars', nl: "agenda's", plural: true },
  contact: { noun: 'contacts', nl: 'contacten', plural: true },
  file: { noun: 'files', nl: 'bestanden', plural: true },
  task: { noun: 'tasks', nl: 'taken', plural: true },
};

/**
 * The data types a refusal names for these shares, in the order the product
 * lists data types; none when there are no shares, or one it cannot place (a
 * refusal then speaks of the whole migration).
 */
export function sharedDataNamed(
  subjects: readonly string[],
): ReadonlyArray<{ readonly noun: string; readonly nl: string; readonly plural: boolean }> | undefined {
  const domains = subjects.map(dataTypeOfShare);
  if (domains.length === 0 || domains.includes(undefined)) return undefined;
  return DISCOVERY_DOMAINS.filter((d) => domains.includes(d)).map((d) => SHARED_DATA[d]);
}

/**
 * The refusal of shares whose own data types are not cut over yet (0128 T5,
 * slice 6), naming them: each share waits for its own data type's cutover,
 * while the others may already be applied.
 */
export function notCutOverReason(subjects: readonly string[]): string {
  const named = sharedDataNamed(subjects);
  if (named === undefined) return NOT_CUT_OVER_REASON;
  if (named.length === 1) {
    const { noun, plural } = named[0]!;
    const be = plural ? 'are' : 'is';
    return (
      `Shares on this migration's ${noun} are applied once the ${noun} ${be} cut over, not before: ` +
      'the share invite is an announcement that the new account is live, and the ' +
      `${noun} ${be} not cut over yet. Work these rows once ${plural ? 'they are' : 'it is'} (ADR-0032).`
    );
  }
  const nouns = named.map((n) => n.noun);
  const list = `${nouns.slice(0, -1).join(', ')} and ${nouns[nouns.length - 1]}`;
  return (
    `Shares on this migration's ${list} are applied once each is cut over, not before: ` +
    'the share invite is an announcement that the new account is live, and none of them ' +
    'is cut over yet. Work these rows once they are (ADR-0032).'
  );
}

/** The same in Dutch. */
export function notCutOverReasonNl(subjects: readonly string[]): string {
  const nouns = (sharedDataNamed(subjects) ?? []).map(({ nl }) => nl);
  const last = nouns[nouns.length - 1];
  const ofThese = last === undefined ? '' : ` van de ${nouns.length === 1 ? last : `${nouns.slice(0, -1).join(', ')} en ${last}`}`;
  return (
    `Delen kan pas na de overstap${ofThese}, en die is nog niet geweest. Wie een uitnodiging krijgt, denkt dat het ` +
    'nieuwe account al in gebruik is. Werk dit daarom na de overstap af.'
  );
}

/** That refusal, as every press answers it. */
const notCutOver = (subjects: readonly string[]) =>
  ({ ok: false, code: 'not_cut_over', reason: notCutOverReason(subjects), reasonNl: notCutOverReasonNl(subjects) }) as const;

export async function applyShareGrant(
  deps: ApplyShareDeps,
  grantId: string,
  /**
   * The address a person confirmed for this row's grantee (ADR-0032 §6).
   * Absent means the source's own address is used, unchanged — the caller
   * that has no confirmation passes nothing rather than guessing one.
   */
  shareWith?: string,
): Promise<ShareActionOutcome> {
  const found = await findOpenRow(deps, grantId, calendarsOf(deps));
  if (!found.ok) return found;
  const row = found.row;

  // A link's audience is unknown: made again it opens the thing to whoever has it, and nobody can be told (ADR-0032 §7).
  if (row.viaLink) return { ok: false, code: 'link_share', ...reasonPair(PRESS_REFUSAL.link) };
  if (row.verdict !== 'clean') {
    return {
      ok: false,
      code: 'manual_only',
      reason: `This right has no clean equivalent the tool may create. What to do instead: ${row.verdictTarget}`,
      reasonNl: `Ownpace kan dit niet voor u delen. Wat u wel kunt doen: ${verdictTargetFor(row, 'nl', calendarsOf(deps))}.`,
    };
  }
  if (!deps.isCutOver(row.subject)) return notCutOver([row.subject]);
  // A calendar has a share of its own, and the files' takes a path: a
  // calendar's name sent for one shares a folder of that name, if there is one.
  const create = row.subject === 'calendar' ? deps.createCalendarShare : deps.createShare;
  // Plain WebDAV, CalDAV and JMAP have no portable share verb.
  if (!create) return { ok: false, code: 'no_share_api', ...reasonPair(PRESS_REFUSAL.noShareApi) };

  // The address a person confirmed: on the page, or in the organisation's table
  // of addresses that change (`addressChanges`). Else the source's own.
  const sendTo = shareWith ?? (row.grantee ? newAddressFor(deps.addressChanges ?? [], row.grantee) : undefined);
  let created: Awaited<ReturnType<CreateShare>>;
  try {
    created = await create(row, sendTo);
  } catch (err) {
    created = { ok: false, reason: err instanceof Error ? err.message : String(err), reasonNl: SHARE_REFUSAL.unknown.nl };
  }
  if (!created.ok && created.limited) {
    // NOT A REFUSAL (workplan 0104, Status of 2026-10-25). The target counts
    // the shares one account creates and answered this one with its limit:
    // the same request succeeds once its window has passed. The row stays
    // open, and its own code tells a press to stop here.
    return {
      ok: false,
      code: 'target_limited',
      reason: created.reason,
      ...(created.reasonNl === undefined ? {} : { reasonNl: created.reasonNl }),
      limited: created.limited,
    };
  }
  if (!created.ok) {
    // The row stays OPEN: the target refused, so nothing was carried over and
    // the checklist must keep saying so. The refusal travels as the edition
    // wrote it: the target's words on the appliance, our sentence in both
    // languages on managed (workplan 0136 T3).
    return {
      ok: false,
      code: 'target_refused',
      reason: created.reason,
      ...(created.reasonNl === undefined ? {} : { reasonNl: created.reasonNl }),
      ...(created.refusedAs === undefined ? {} : { refusedAs: created.refusedAs }),
    };
  }

  const settled = await deps.ledger.decideShareGrant(deps.tenantId, deps.mappingId, grantId, {
    state: 'applied',
    decidedBy: deps.decidedBy,
  });
  if (!settled) return { ok: false, code: 'already_settled', ...reasonPair(PRESS_REFUSAL.answeredMeanwhile) };
  await audit(deps, 'share.applied', settled, sendTo);
  return { ok: true, row: settled };
}

/** What one press did, row by row — the moment's receipt. */
export interface ApplyAllOutcome {
  readonly ok: true;
  /** Rows the press applied — each one a share the TARGET now announces itself. */
  readonly applied: ReadonlyArray<ShareGrantRow>;
  /** Rows the target refused; they stay OPEN with the server's words. */
  readonly refused: ReadonlyArray<{
    readonly id: string;
    readonly on: string;
    readonly grantee?: string;
    readonly code: string;
    readonly reason: string;
    /** Its Dutch, when the refusal came with it (workplan 0136 T3). */
    readonly reasonNl?: string;
  }>;
  /**
   * Rows the press deliberately does not touch: links (no addressable
   * audience) and manual verdicts. They are the fallback digest's audience
   * (0104 T3) and the checklist's to settle — a press that converted them to
   * refusals would bury the checklist in noise about its own design.
   */
  readonly leftForChecklist: { readonly links: number; readonly manual: number };
  /**
   * Rows left open because their own data type is not cut over yet (0128 T5,
   * slice 6): they are announced by a press at that data type's cutover, not
   * by this one.
   */
  readonly waitingForCutover: number;
  /**
   * Rows left open because the target's limit on new shares was reached
   * (workplan 0104, Status of 2026-10-25): the row it was reached on and
   * every row the press had not tried yet, in the order it would have tried
   * them. Empty when the press met no limit. None of them was refused, and a
   * press after the window has passed tries each of them again, but only
   * after the rows still open before them: the rows this press refused come
   * first again, and each attempt counts toward the same limit, so `limit`
   * says to settle those first (`limitAfterRefusals`).
   */
  readonly waitingForLimit: ReadonlyArray<ShareRowWaiting>;
  /**
   * The limit the press stopped at, said as the edition said it for the row
   * it was reached on: when to apply again. When the press was refused rows
   * before it, the sentence goes on to say so, and to settle those rows
   * first (`limitAfterRefusals`). Present exactly when `waitingForLimit` is
   * not empty.
   */
  readonly limit?: {
    readonly retryAfterSeconds?: number;
    readonly reason: string;
    readonly reasonNl?: string;
  };
}

/** A row a press left open and did not finish: where it is, and who it is for. */
export interface ShareRowWaiting {
  readonly id: string;
  readonly on: string;
  readonly grantee?: string;
}

/** What one press did to its rows, before it is counted and recorded. */
interface Pressed {
  readonly applied: ShareGrantRow[];
  readonly refused: Array<ApplyAllOutcome['refused'][number]>;
  readonly waitingForLimit: ShareRowWaiting[];
  readonly limit?: ApplyAllOutcome['limit'];
}

/**
 * Every row, one after the other, through `applyShareGrant`: both presses'
 * loop, so the two cannot differ about what a refusal or a limit does.
 *
 * A refusal never stops the next row: the grantee whose share failed is who
 * a retry press is for, and the rows that succeed must not wait on them.
 *
 * THE TARGET'S LIMIT DOES (workplan 0104, Status of 2026-10-25). Nextcloud
 * 31 to 35 let one account create 20 shares in 10 minutes and answer every
 * call after that 429, so a press that went on would spend the rest of its
 * rows on answers that say only "not yet", and report each one as refused.
 * It stops at the first, and leaves that row and every one after it open and
 * untried.
 *
 * A refused row stays open and unchanged, and the rows come in the same order
 * on every press, so the rows refused before the limit are tried again first
 * next time and spend the same calls (failed ones count). The limit's
 * sentence then says so (`limitAfterRefusals`): settle them first, or the
 * rows that waited may never be reached.
 */
async function pressRows(
  deps: ApplyShareDeps,
  rows: ReadonlyArray<ShareGrantRow>,
  addressFor: (row: ShareGrantRow) => string | undefined = () => undefined,
): Promise<Pressed> {
  const applied: ShareGrantRow[] = [];
  const refused: Array<ApplyAllOutcome['refused'][number]> = [];
  const where = (row: ShareGrantRow): ShareRowWaiting => ({
    id: row.id,
    on: row.onLabel,
    ...(row.grantee ? { grantee: row.grantee } : {}),
  });
  // What the target refused before any limit: the share calls it counted,
  // and whether it refused the sign-in (`limitAfterRefusals`).
  let spent = 0;
  let signIn = false;
  for (const [at, row] of rows.entries()) {
    const outcome = await applyShareGrant(deps, row.id, addressFor(row));
    if (outcome.ok) {
      applied.push(outcome.row);
    } else if (outcome.code === 'target_limited') {
      const after = limitAfterRefusals({ refused: spent, signIn });
      return {
        applied,
        refused,
        waitingForLimit: rows.slice(at).map(where),
        limit: {
          ...(outcome.limited?.retryAfterSeconds === undefined
            ? {}
            : { retryAfterSeconds: outcome.limited.retryAfterSeconds }),
          reason: after === undefined ? outcome.reason : `${outcome.reason} ${after.en}`,
          ...(outcome.reasonNl === undefined
            ? {}
            : { reasonNl: after === undefined ? outcome.reasonNl : `${outcome.reasonNl} ${after.nl}` }),
        },
      };
    } else {
      if (outcome.code === 'target_refused') {
        if (outcome.refusedAs === 'signIn') signIn = true;
        else if (spentTheLimit(outcome.refusedAs)) spent++;
      }
      refused.push({
        ...where(row),
        code: outcome.code,
        reason: outcome.reason,
        ...(outcome.reasonNl === undefined ? {} : { reasonNl: outcome.reasonNl }),
      });
    }
  }
  return { applied, refused, waitingForLimit: [] };
}

/**
 * THE ONE-GO PRESS (0104 T1). Every open, clean, addressable grant applied
 * in one recorded human action, each at or after its own data type's cutover
 * (0128 T5, slice 6) — and because creating a share is what makes the target
 * notify its grantee, this press IS the chosen moment: one wave of
 * platform-native announcements per data type, exactly when a person
 * decided.
 *
 * Each row still walks through `applyShareGrant`, gates and all — the press
 * batches the decision, never the rules. A refusal on one row never stops
 * the next (the grantee whose share failed is exactly who a retry press is
 * for; the rows that succeeded must not wait on them); the target's limit on
 * new shares does, and the rows from there wait for it (`pressRows`).
 * Applied rows carry `decidedBy`/`decidedAt` per row, and the press itself
 * lands once in the audit log with its counts — who pressed, when, what
 * happened.
 */
export async function applyAllOpenShareGrants(deps: ApplyShareDeps): Promise<
  ApplyAllOutcome | { ok: false; code: 'not_cut_over'; reason: string; reasonNl: string }
> {
  const rows = await deps.ledger.listShareGrants(deps.tenantId, deps.mappingId);
  const open = rows.filter((r) => r.state === 'open').map((r) => asJudgedNow(r, calendarsOf(deps)));
  const links = open.filter((r) => r.viaLink).length;
  const manual = open.filter((r) => !r.viaLink && r.verdict !== 'clean').length;
  const addressable = open.filter((r) => !r.viaLink && r.verdict === 'clean');

  // EACH DATA TYPE'S SHARES AT ITS OWN CUTOVER (0128 T5, slice 6, D8). The
  // press is the moment for every data type that is cut over, and leaves the
  // others for the press at their own cutover: one wave per data type, never
  // a trickle. With none of them cut over, the press is refused as before.
  const candidates = addressable.filter((r) => deps.isCutOver(r.subject));
  const waiting = addressable.filter((r) => !deps.isCutOver(r.subject));
  if (candidates.length === 0 && waiting.length > 0) return notCutOver(waiting.map((r) => r.subject));

  const pressed = await pressRows(deps, candidates);
  const { applied, refused, waitingForLimit } = pressed;

  // The press is recorded as its own event — one action, its counts, its
  // presser — beside the per-row `share.applied` entries each success wrote.
  // `attempted` counts the rows it set out to apply, the ones a limit left
  // untried among them, as it always has; `waitingForLimit` says how many.
  try {
    await deps.ledger.recordAuditEvent(deps.tenantId, {
      actor: deps.decidedBy,
      action: 'share.apply_all',
      entity: 'share_grant',
      detail: {
        mappingId: deps.mappingId,
        attempted: candidates.length,
        applied: applied.length,
        refused: refused.length,
        leftForChecklist: { links, manual },
        waitingForCutover: waiting.length,
        waitingForLimit: waitingForLimit.length,
      },
    });
  } catch (err) {
    deps.onError?.('recording the apply-all press failed (the shares themselves stand)', err);
  }

  return {
    ok: true,
    applied,
    refused,
    leftForChecklist: { links, manual },
    waitingForCutover: waiting.length,
    waitingForLimit,
    ...(pressed.limit === undefined ? {} : { limit: pressed.limit }),
  };
}

/** Where to send, per grantee the SOURCE named — one address a person confirmed. */
export type ConfirmedGrantees = Readonly<Record<string, string>>;

export interface ApplyFolderDeps extends ApplyShareDeps {
  /**
   * The address a person confirmed for each grantee in this folder.
   *
   * ADR-0032 §6 confirms once PER GRANTEE — the machine proposes, a person
   * confirms or corrects, and the confirmed pair applies to that grantee's
   * other rows. This is that rule carried to folder scale: one press over
   * eleven files is still one invitation per person, and the person who
   * pressed has seen every address it will reach.
   *
   * An entry may repeat the source's own address unchanged. That is still a
   * confirmation — §6 asks for a person's judgement on the address, not for
   * the address to be different.
   *
   * A grantee it does not carry, whose old address has a confirmed row in
   * `addressChanges`, is sent to the row's new address and is not refused.
   */
  readonly confirmed: ConfirmedGrantees;
}

export type ApplyFolderRefusal =
  | { readonly ok: false; readonly code: 'not_cut_over'; readonly reason: string; readonly reasonNl: string }
  | { readonly ok: false; readonly code: 'no_such_folder'; readonly reason: string; readonly reasonNl: string }
  | {
      readonly ok: false;
      readonly code: 'unconfirmed_grantees';
      readonly reason: string;
      readonly reasonNl: string;
      /** Exactly who has not been confirmed, so the screen can ask for them. */
      readonly grantees: readonly string[];
    };

/**
 * ONE PRESS OVER ONE FOLDER, and not one address further (owner's call,
 * 2026-09-19: "folder-scope with a confirm-first gate").
 *
 * ## Why a folder press exists at all
 *
 * The fold (workplan 0123 T4) turned 482 rows into about twenty on the
 * owner's live page. Working them is now readable and still per-row: a folder
 * shared with one person is one line on screen and eleven presses underneath.
 * This is the press that matches what the screen shows.
 *
 * ## Why it is NOT the one-go press with a filter
 *
 * `applyAllOpenShareGrants` is the cutover moment — every remaining share, one
 * wave, deliberately. A folder press is a different decision about blast
 * radius, so it gets a different gate rather than a narrower argument:
 *
 * **Every distinct grantee in the folder must carry a confirmed address, or
 * nothing is sent.** Not one row, not the ones we happen to have — all of
 * them, checked before the first invitation leaves. §6's confirmation is per
 * grantee and this press is per folder, so the only honest join is "every
 * grantee this press would reach". The refusal names exactly who is missing,
 * because "some address is unconfirmed" is not something a person can act on.
 *
 * ## Which rows are IN the folder is not the caller's claim
 *
 * The group is derived here, from `groupShareGrants` in `@openmig/shared` —
 * the same pure rule the screen folds with. A press that took a list of row
 * ids would be acting on the caller's idea of the folder, and the two would
 * drift the first time the grouping rule changed. A container heads at most
 * one group (a bucket that deviates from its container leaves the group and
 * becomes its own row), so `parentKey` names it exactly.
 *
 * Deviating rows are therefore NOT in this press, which is the point of
 * surfacing them above the fold in the first place: the file shared with
 * somebody its siblings are not is the one a person must decide about alone.
 *
 * Links and manual verdicts are counted and left, exactly as the one-go press
 * leaves them — they are the fallback digest's audience (0104 T3).
 */
export async function applyShareGrantsInFolder(
  deps: ApplyFolderDeps,
  parentKey: string,
): Promise<ApplyAllOutcome | ApplyFolderRefusal> {
  const rows = await deps.ledger.listShareGrants(deps.tenantId, deps.mappingId);
  const group = groupShareGrants(rows).groups.find((g) => g.parentKey === parentKey);
  // Its rows were answered, or a reading took them away or put them in another group.
  if (!group) return { ok: false, code: 'no_such_folder', ...reasonPair(PRESS_REFUSAL.folderGone) };

  const inFolder = new Set(group.rowIds);
  const open = rows.filter((r) => inFolder.has(r.id) && r.state === 'open').map((r) => asJudgedNow(r, calendarsOf(deps)));
  const links = open.filter((r) => r.viaLink).length;
  const manual = open.filter((r) => !r.viaLink && r.verdict !== 'clean').length;
  const candidates = open.filter((r) => !r.viaLink && r.verdict === 'clean');

  // Its own data type's cutover first (0128 T5, slice 6), for every row the
  // press would reach: all or nothing, as the grantees' gate below is.
  const early = candidates.filter((r) => !deps.isCutOver(r.subject));
  if (early.length > 0) return notCutOver(early.map((r) => r.subject));

  // THE GATE. Every grantee this press would reach, checked BEFORE the first
  // invitation leaves — an all-or-nothing check, because a press that sent
  // eight of eleven and then refused would have already done the thing the
  // gate exists to prevent. A row with no grantee at all (a domain share) is
  // not checked here: there is nobody to confirm, and the target's own
  // refusal says so per row, in its words.
  const needed = [...new Set(candidates.map((r) => r.grantee).filter((g): g is string => !!g))];
  // The address each grantee is sent to: the one the request confirmed, else
  // the one a confirmed row of the address table gives (ADR-0055), else none.
  const table = deps.addressChanges ?? [];
  const sentTo = (grantee: string): string | undefined =>
    (deps.confirmed[grantee] ?? '').trim() || newAddressFor(table, grantee);
  const fromTable = needed.filter((g) => !(deps.confirmed[g] ?? '').trim() && newAddressFor(table, g) !== undefined);
  const unconfirmed = needed.filter((g) => sentTo(g) === undefined).sort();
  if (unconfirmed.length > 0) {
    return {
      ok: false,
      code: 'unconfirmed_grantees',
      grantees: unconfirmed,
      reason:
        'Applying a whole folder invites every one of these people at once, so each address ' +
        `is confirmed first and ${unconfirmed.length} ${
          unconfirmed.length === 1 ? 'has' : 'have'
        } not been: ${unconfirmed.join(', ')}. Check each one, then press again.`,
      reasonNl:
        'Een hele map delen nodigt al deze mensen tegelijk uit. Controleer daarom eerst elk adres. Nog niet bevestigd: ' +
        `${unconfirmed.join(', ')}. Druk daarna opnieuw.`,
    };
  }

  // Each row to the address a person confirmed for its grantee; the target's
  // limit stops the press as it stops the one-go press (`pressRows`).
  const pressed = await pressRows(deps, candidates, (row) => (row.grantee ? sentTo(row.grantee) : undefined));
  const { applied, refused, waitingForLimit } = pressed;

  // The press is its own event beside the per-row entries. It records WHICH
  // folder and how many people, never the addresses: the per-row rows already
  // carry those, and §17 asks a summary to narrate counts.
  try {
    await deps.ledger.recordAuditEvent(deps.tenantId, {
      actor: deps.decidedBy,
      action: 'share.apply_folder',
      entity: 'share_grant',
      detail: {
        mappingId: deps.mappingId,
        parentKey,
        ...(group.label ? { folder: group.label } : {}),
        attempted: candidates.length,
        applied: applied.length,
        refused: refused.length,
        grantees: needed.length,
        // How many were confirmed by the organisation's address table rather
        // than on the page (ADR-0055): a count, never the addresses.
        ...(fromTable.length > 0 ? { fromAddressChanges: fromTable.length } : {}),
        leftForChecklist: { links, manual },
        waitingForLimit: waitingForLimit.length,
      },
    });
  } catch (err) {
    deps.onError?.('recording the folder press failed (the shares themselves stand)', err);
  }

  return {
    ok: true,
    applied,
    refused,
    leftForChecklist: { links, manual },
    waitingForCutover: 0,
    waitingForLimit,
    ...(pressed.limit === undefined ? {} : { limit: pressed.limit }),
  };
}

/**
 * The checklist tick: `done_manual` ("I did this by hand") or `skipped`
 * ("this deliberately does not carry over"). Any verdict may be ticked —
 * manual rows are exactly what this exists for.
 */
export async function markShareGrant(
  deps: ShareQueueDeps,
  grantId: string,
  state: 'done_manual' | 'skipped',
  reason?: string,
): Promise<ShareActionOutcome> {
  const found = await findOpenRow(deps, grantId);
  if (!found.ok) return found;

  const settled = await deps.ledger.decideShareGrant(deps.tenantId, deps.mappingId, grantId, {
    state,
    decidedBy: deps.decidedBy,
    ...(reason ? { reason } : {}),
  });
  if (!settled) return { ok: false, code: 'already_settled', ...reasonPair(PRESS_REFUSAL.rowAnswered) };
  await audit(deps, state === 'done_manual' ? 'share.done_manual' : 'share.skipped', settled);
  return { ok: true, row: settled };
}
