// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE LIST OF WHO WRITES TO A MAILBOX, ON THE APPLIANCE (ADR-0056;
 * workplan 0188 §7, T4, T5).
 *
 * `/correspondents`: the same doors and the same shapes as the managed
 * `/api/correspondents` (ADR-0026; `@openmig/shared`, `correspondent-list.ts`),
 * over the same tables and the same scan. What differs is what the appliance
 * is:
 *
 * NOBODY SIGNS IN. Whoever types on the appliance's page is its owner (0168
 * §7), so the list is there for every mailbox set up on it, each behind its
 * own yes (0188 §11 A1). A yes and a mark are recorded as `operator`'s, as its
 * decisions are. `listIsYours` is asked all the same, with nobody signed in,
 * so the rule is the one both editions answer by.
 *
 * THE SWITCH IS ITS OWNER'S: `OWNPACE_WHO_WRITES=true` in its `.env`, off by
 * default as on managed (`whoWritesAvailability`). Off, the first door says so
 * and every other door refuses `not_enabled`.
 *
 * THE SCAN RUNS ON ITS OWN SCHEDULER, started by the same press, under an id
 * of its own (`who-writes:‹migration›`), so that it never joins a pass, which
 * runs under the migration's id. The scheduler is single-flight per id, and
 * the row's own mark refuses a second press before that. No plan and no pace:
 * one scan at a time per mailbox is its only limit (0188 §7).
 *
 * A MIGRATION IS NAMED BY ITS CONFIGURATION'S ID in a path, as on every other
 * door of the appliance, and by its stored row's id in the ledger
 * (`mailboxMappingId`). A sender is named by its row's id, never by its name.
 *
 * NO NAME IN A LOG. What is logged here is a migration's id and a category.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  PgLedger,
  deleteCorrespondentList,
  endScanLeftOpen,
  giveConsent,
  markScanQueued,
  readConsentedAnchors,
  readCorrespondent,
  readCorrespondentList,
  readCorrespondents,
  readFirstCopyFacts,
  readMailMigrationEnd,
  recordCorrespondentAction,
  recordCorrespondentEvent,
  requeueStoppedScan,
  withTenant,
  type LedgerDriver,
  type PgDatabase,
} from '@openmig/ledger';
import { accountAddressesOf } from '@openmig/orchestration/address-changes-for-pass';
import { ledgerScanStore, scanCorrespondents, stoppedBecauseOf } from '@openmig/orchestration/correspondent-scan';
import {
  CORRESPONDENT_NOTICE,
  CORRESPONDENT_OPERATOR,
  HEADER_LINES_READ,
  PASS_SOFT_DEADLINE_MS,
  addressOfMailbox,
  alreadyScanning,
  correspondentRefusalStatus,
  correspondentRowOf,
  isCorrespondentAction,
  listIsYours,
  log,
  mailboxNotFound,
  mailboxNotReadable,
  noMailHere,
  noYes,
  notAnAction,
  notYourMailbox,
  nothingToMove,
  noticeMissing,
  readsHeaderLines,
  scanMayStart,
  termOver,
  listTermOver,
  whyNoReadingNow,
  scanViewOf,
  senderNotFound,
  stampOf,
  waysOf,
  whoWritesAvailability,
  whoWritesNotEnabled,
  wrongNotice,
  type CorrespondentAddress,
  type CorrespondentDetail,
  type CorrespondentListView,
  type CorrespondentMailboxFacts,
  type CorrespondentOverview,
  type CorrespondentRefusal,
  type CorrespondentScanStarted,
  type MessageRead,
  type SourceConnector,
  type TenantId,
} from '@openmig/shared';
import type { LoadedMapping } from './config-dir.ts';
import { writeRefusal } from './write-refusal.ts';

/**
 * How many parts one press reads at most on the appliance, each fifty
 * minutes of work (`PASS_SOFT_DEADLINE_MS`, as a pass and as on managed): a
 * day and more of reading. A bound, so that a clock or a source that
 * misbehaves cannot keep a task going for ever; the row then says its time
 * was up, and *Go on* reads from where it stopped.
 */
export const SCAN_PARTS_A_PRESS = 30;

export interface CorrespondentRouteContext {
  /** The appliance's driver, which drops to `app_user` inside `withTenant`. */
  readonly driver: LedgerDriver;
  /** Every migration the config directory holds, in its order. */
  readonly mappings: () => ReadonlyArray<LoadedMapping>;
  /** The migration's mail source, as a pass builds it. */
  readonly openSource: (m: LoadedMapping) => Promise<{ source: SourceConnector; close: () => Promise<void> }>;
  /** Start a task on the appliance's scheduler, single-flight under `jobId`. */
  readonly runOnce: (jobId: string, task: () => Promise<void>) => Promise<void>;
  readonly sendJson: (res: ServerResponse, code: number, body: unknown) => void;
  readonly readJson: (req: IncomingMessage) => Promise<unknown>;
  readonly drain: (req: IncomingMessage) => Promise<void>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly now?: () => Date;
}

const PATH = /^\/correspondents(?:\/([^/?]+)(?:\/(consent|scan|senders)(?:\/([^/?]+)(?:\/(actions))?)?)?)?(?:\?.*)?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The id a scan runs under on the scheduler: never the migration's own, which a pass runs under. */
export function scanJobId(mappingId: string): string {
  return `who-writes:${mappingId}`;
}

const record = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;

/** The mailbox a migration reads, from its configuration and its ledger rows. */
async function mailboxOf(db: PgDatabase, m: LoadedMapping): Promise<CorrespondentMailboxFacts> {
  const source = record(m.config.source) ?? {};
  // Every address the source's settings name, under a key that names no
  // secret, one level down too: an IMAP source keeps its login under `auth`.
  const ownKeys = accountAddressesOf(source, record(source.auth));
  const facts = await readFirstCopyFacts(db, m.config.tenantId, m.mailboxMappingId);
  const mail = facts.dataTypes.find((type) => type.domain === 'email');
  return {
    mappingId: m.config.mappingId,
    shown: ownKeys[0] ?? m.config.mappingId,
    ownKeys,
    sourceKind: typeof source.type === 'string' ? source.type : 'unknown',
    copiesMail: mail !== undefined,
    mailMigrationEndedAt: await readMailMigrationEnd(db, m.config.tenantId, m.mailboxMappingId),
  };
}

async function addressOf(db: PgDatabase, tenantId: string, mailbox: CorrespondentMailboxFacts): Promise<CorrespondentAddress> {
  return addressOfMailbox(mailbox.ownKeys, await new PgLedger(db).listConfirmedAddressChanges(tenantId as TenantId));
}

/** Does this mailbox have a provider that stamps its mail? Without one, no sender is confirmed. */
const stampedMailbox = (list: { stampCounts: Readonly<Record<string, number>>; messagesRead: number } | null): boolean =>
  list !== null && stampOf(list.stampCounts, list.messagesRead) !== null;

async function listView(db: PgDatabase, m: LoadedMapping, mailbox: CorrespondentMailboxFacts, now: Date): Promise<CorrespondentListView> {
  const tenantId = m.config.tenantId;
  const list = await readCorrespondentList(db, tenantId, m.mailboxMappingId);
  const senders = list === null ? [] : await readCorrespondents(db, tenantId, m.mailboxMappingId);
  return {
    // On the appliance a list is always its migration's: it has no account apart from one (0188 §12).
    of: 'migration',
    mappingId: m.config.mappingId,
    accountId: null,
    mailbox: mailbox.shown,
    notice: CORRESPONDENT_NOTICE,
    consent: list === null ? null : { at: list.consentedAt.toISOString(), notice: list.notice },
    scan: list === null ? null : scanViewOf(list, now),
    cannotStart: whyNoReadingNow(mailbox, now),
    address: await addressOf(db, tenantId, mailbox),
    senders: senders.map((sender) => correspondentRowOf(sender, stampedMailbox(list))),
  };
}

/**
 * Answer a `/correspondents` request, or return false when the path is not
 * one. Every answer is the managed API's, shape for shape.
 */
export async function handleCorrespondents(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: CorrespondentRouteContext,
): Promise<boolean> {
  const match = PATH.exec(req.url ?? '');
  if (!match) return false;
  const [, rawId, sub, rawSender, tail] = match;
  const method = req.method ?? 'GET';
  const now = ctx.now ?? (() => new Date());
  const refuse = (r: CorrespondentRefusal): true => {
    const { error, message, messageNl, ...names } = r;
    writeRefusal(res, correspondentRefusalStatus(r), { error, message, messageNl }, names);
    return true;
  };
  // The appliance's own `.env`, or what a test hands in its place.
  const on = ctx.env === undefined ? whoWritesAvailability(process.env) : whoWritesAvailability(ctx.env);

  // GET /correspondents : is it on here, and the mailboxes.
  if (rawId === undefined) {
    if (method !== 'GET') return false;
    if (!on) {
      ctx.sendJson(res, 200, { enabled: false, mailboxes: [], accounts: [] } satisfies CorrespondentOverview);
      return true;
    }
    const mailboxes = [];
    for (const m of ctx.mappings()) {
      const row = await withTenant(ctx.driver, m.config.tenantId, async (db) => ({
        mailbox: await mailboxOf(db, m),
        consented: (await readConsentedAnchors(db, m.config.tenantId)).includes(m.mailboxMappingId),
      }));
      if (!row.mailbox.copiesMail) continue;
      mailboxes.push({
        mappingId: m.config.mappingId,
        mailbox: row.mailbox.shown,
        consented: row.consented,
        cannotStart: whyNoReadingNow(row.mailbox, now()),
        // The appliance has no page of accounts to lead here from (0188 §12.5).
        accountId: null,
      });
    }
    ctx.sendJson(res, 200, { enabled: true, mailboxes, accounts: [] } satisfies CorrespondentOverview);
    return true;
  }

  const door =
    sub === undefined
      ? method === 'GET' || method === 'DELETE'
        ? method
        : null
      : sub === 'consent' && rawSender === undefined
        ? method === 'PUT'
          ? 'consent'
          : null
        : sub === 'scan' && rawSender === undefined
          ? method === 'POST'
            ? 'scan'
            : null
          : sub === 'senders' && rawSender !== undefined
            ? tail === 'actions'
              ? method === 'POST'
                ? 'mark'
                : null
              : method === 'GET'
                ? 'sender'
                : null
            : null;
  if (door === null) return false;

  // A door with a body is read before it is answered, and one without is drained.
  let body: unknown;
  if (door === 'consent' || door === 'mark') body = await ctx.readJson(req);
  else await ctx.drain(req);

  // Taking a yes back is never switched off: the list can be deleted while
  // the switch is off again, and for a mailbox whose mail is out of scope now.
  if (!on && door !== 'DELETE') return refuse(whoWritesNotEnabled());
  const id = decodeURIComponent(rawId);
  const m = ctx.mappings().find((x) => x.config.mappingId === id);
  if (m === undefined) return refuse(mailboxNotFound());
  // The one rule both editions answer by. Nobody signs in here (0188 §11 A1).
  if (!listIsYours({ signedIn: false })) return refuse(notYourMailbox());
  const tenantId = m.config.tenantId;
  const mappingId = m.mailboxMappingId;
  const by = CORRESPONDENT_OPERATOR;
  const correspondentId = rawSender === undefined ? '' : decodeURIComponent(rawSender);
  if ((door === 'sender' || door === 'mark') && !UUID.test(correspondentId)) return refuse(senderNotFound());

  if (door === 'GET') {
    const answer = await withTenant(ctx.driver, tenantId, async (db) => {
      const mailbox = await mailboxOf(db, m);
      return mailbox.copiesMail ? { view: await listView(db, m, mailbox, now()) } : { refusal: noMailHere() };
    });
    if (answer.refusal !== undefined) return refuse(answer.refusal);
    ctx.sendJson(res, 200, answer.view);
    return true;
  }

  if (door === 'consent') {
    const notice = (record(body) ?? {}).notice;
    if (typeof notice !== 'string' || notice === '') return refuse(noticeMissing());
    if (notice !== CORRESPONDENT_NOTICE) return refuse(wrongNotice());
    const answer = await withTenant(ctx.driver, tenantId, async (db) => {
      const mailbox = await mailboxOf(db, m);
      if (!mailbox.copiesMail) return { refusal: noMailHere() };
      // No yes is taken for a list that could not be kept: its 90 days are
      // over, and the clean-up would delete it the same night.
      if (listTermOver(mailbox, now())) return { refusal: termOver() };
      const { given } = await giveConsent(db, tenantId, mappingId, { by, notice });
      if (given) await recordCorrespondentEvent(db, tenantId, mappingId, by, { what: 'consent', notice });
      return { view: await listView(db, m, mailbox, now()) };
    });
    if (answer.refusal !== undefined) return refuse(answer.refusal);
    ctx.sendJson(res, 200, answer.view);
    return true;
  }

  if (door === 'scan') {
    const startedAt = now();
    const before = await withTenant(ctx.driver, tenantId, async (db) => {
      const mailbox = await mailboxOf(db, m);
      if (!mailbox.copiesMail) return { refusal: noMailHere() };
      if ((await readCorrespondentList(db, tenantId, mappingId)) === null) return { refusal: noYes() };
      const waits = scanMayStart(mailbox, startedAt);
      if (waits !== null) return { refusal: waits };
      const marked = await markScanQueued(db, tenantId, mappingId, startedAt);
      if (marked === 'no_list') return { refusal: noYes() };
      if (marked === 'under_way') return { refusal: alreadyScanning() };
      await recordCorrespondentEvent(db, tenantId, mappingId, by, { what: 'scan' });
      return { mailbox };
    });
    if (before.refusal !== undefined) return refuse(before.refusal);

    // On the appliance's own scheduler, under an id of its own, and not
    // awaited: the press answers at once and the list's row says how far the
    // reading came. Every way out of the engine ends the scan on that row.
    //
    // ONE TASK A MAILBOX, AND IT LEAVES NO ROW OPEN BEHIND IT. The scheduler
    // runs one task under an id: a press made while a task is still in
    // flight joins it, and its own task is never run. That is a person who
    // deletes the list while it is read, says yes again and presses: the
    // row of the new yes waits, and the task in flight ends for the old one.
    // So the task goes round again for a row that waits when a turn ends,
    // and when it ends for good it ends whatever scan is still open on the
    // row, since nothing else will.
    const task = async (): Promise<void> => {
      let opened: { source: SourceConnector; close: () => Promise<void> } | undefined;
      try {
        opened = await ctx.openSource(m);
        // One reading of a large mailbox is as many parts as it needs. On
        // managed the next part is a job on its queue; here it is the next
        // turn of this loop, as a read-back's is. Each part says on the row
        // how far it came, so a restart in between loses nothing.
        for (let part = 1; part <= SCAN_PARTS_A_PRESS; part += 1) {
          const outcome = await scanCorrespondents({
            source: opened.source,
            // Its own store each turn: a turn reads under the yes it began under.
            store: ledgerScanStore(ctx.driver, tenantId, mappingId),
            ownAddress: before.mailbox.ownKeys,
            deadline: new Date(now().getTime() + PASS_SOFT_DEADLINE_MS),
            ...(ctx.now ? { now: ctx.now } : {}),
          });
          log.info('[who-writes] a scan ended', { mappingId: m.config.mappingId, ended: outcome.ended, part });
          // The last turn a press gets: the row keeps what the engine said (its time was up).
          if (part === SCAN_PARTS_A_PRESS) break;
          const waits = await withTenant(ctx.driver, tenantId, async (db) => {
            // Its time was up: the same reading goes on in the next turn.
            if (outcome.ended === 'stopped' && outcome.because === 'time') {
              return requeueStoppedScan(db, tenantId, mappingId, now(), ['time']);
            }
            // A press that joined this task while it read: its row waits.
            return (await readCorrespondentList(db, tenantId, mappingId))?.scanState === 'queued';
          });
          if (!waits) break;
        }
      } catch (error) {
        // The engine recorded why on the row where it had begun. A source that
        // could not be opened never reached it, so the row is ended here.
        if (opened === undefined) {
          await ledgerScanStore(ctx.driver, tenantId, mappingId).end({
            state: 'stopped',
            because: stoppedBecauseOf(error),
            now: now(),
          });
        }
        log.error('[who-writes] a scan stopped on an error', {
          mappingId: m.config.mappingId,
          because: stoppedBecauseOf(error),
        });
      } finally {
        await opened?.close();
        // Bookkeeping, like the row itself: never worth an unhandled rejection.
        await withTenant(ctx.driver, tenantId, (db) => endScanLeftOpen(db, tenantId, mappingId, now()))
          .then((left) => {
            if (left) log.warn('[who-writes] a scan was still open when its task ended, and is said to be interrupted', { mappingId: m.config.mappingId });
          })
          .catch(() => undefined);
      }
    };
    void ctx.runOnce(scanJobId(m.config.mappingId), task);

    const started = await withTenant(ctx.driver, tenantId, async (db): Promise<CorrespondentScanStarted | null> => {
      const list = await readCorrespondentList(db, tenantId, mappingId);
      const scan = list === null ? null : scanViewOf(list, now());
      return scan === null ? null : { started: true, scan };
    });
    if (started === null) return refuse(noYes());
    ctx.sendJson(res, 202, started);
    return true;
  }

  if (door === 'sender') {
    const found = await withTenant(ctx.driver, tenantId, async (db) => {
      const mailbox = await mailboxOf(db, m);
      if (!mailbox.copiesMail) return { refusal: noMailHere() };
      const list = await readCorrespondentList(db, tenantId, mappingId);
      if (list === null) return { refusal: noYes() };
      const sender = await readCorrespondent(db, tenantId, mappingId, correspondentId);
      if (sender === null) return { refusal: senderNotFound() };
      return {
        mailbox,
        sender,
        // The server that stamps this mailbox's mail: only its line confirms a sender.
        stamp: stampOf(list.stampCounts, list.messagesRead),
        address: await addressOf(db, tenantId, mailbox),
      };
    });
    if (found.refusal !== undefined) return refuse(found.refusal);

    let message: MessageRead | null = null;
    if (found.sender.lastRef !== null) {
      try {
        const opened = await ctx.openSource(m);
        try {
          message = readsHeaderLines(opened.source)
            ? await opened.source.readHeaderLinesOf(found.sender.lastRef, HEADER_LINES_READ)
            : null;
        } finally {
          await opened.close();
        }
      } catch (error) {
        log.warn('[who-writes] a sender was opened and its mailbox could not be read', {
          mappingId: m.config.mappingId,
          because: stoppedBecauseOf(error),
        });
        return refuse(mailboxNotReadable());
      }
    }
    const { ways, withheld } = waysOf(message, found.sender, found.stamp, found.mailbox.sourceKind);
    ctx.sendJson(res, 200, {
      sender: correspondentRowOf(found.sender, found.stamp !== null),
      ways,
      withheld,
      address: found.address,
    } satisfies CorrespondentDetail);
    return true;
  }

  if (door === 'mark') {
    const action = (record(body) ?? {}).action;
    if (!isCorrespondentAction(action)) return refuse(notAnAction());
    const answer = await withTenant(ctx.driver, tenantId, async (db) => {
      const mailbox = await mailboxOf(db, m);
      if (!mailbox.copiesMail) return { refusal: noMailHere() };
      if (action === 'moved' && !(await addressOf(db, tenantId, mailbox)).changes) return { refusal: nothingToMove() };
      const marked = await recordCorrespondentAction(db, tenantId, mappingId, correspondentId, { action, by });
      if (marked === null) return { refusal: senderNotFound() };
      if (marked.changed) {
        await recordCorrespondentEvent(db, tenantId, mappingId, by, { what: 'marked', correspondentId, action });
      }
      return { sender: correspondentRowOf(marked.sender, stampedMailbox(await readCorrespondentList(db, tenantId, mappingId))) };
    });
    if (answer.refusal !== undefined) return refuse(answer.refusal);
    ctx.sendJson(res, 200, answer.sender);
    return true;
  }

  // DELETE /correspondents/{id}: the list goes, and the yes with it.
  const view = await withTenant(ctx.driver, tenantId, async (db) => {
    const mailbox = await mailboxOf(db, m);
    const gone = await deleteCorrespondentList(db, tenantId, mappingId);
    if (gone.deleted) await recordCorrespondentEvent(db, tenantId, mappingId, by, { what: 'deleted', senders: gone.senders });
    return listView(db, m, mailbox, now());
  });
  ctx.sendJson(res, 200, view);
  return true;
}
