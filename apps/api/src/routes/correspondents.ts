// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE LIST OF WHO WRITES TO A MAILBOX, ON MANAGED (ADR-0056;
 * workplan 0188 §8.5, T5).
 *
 * `/api/correspondents`: the yes for one mailbox, the scan a person starts,
 * the list, one sender opened, what the person marked, and the list deleted.
 * The appliance answers the same shapes at `/correspondents` (ADR-0026;
 * `@openmig/shared`, `correspondent-list.ts`).
 *
 * ## Every door asks three things first, in this order
 *
 *  1. **Is it switched on here?** `OWNPACE_WHO_WRITES`, off by default
 *     (`whoWritesAvailability`). Off, the first door says so in its answer,
 *     so the app shows no entry, and every other door refuses `not_enabled`.
 *     On managed the switch may be set only after the privacy texts that say
 *     the feature are approved and merged (0188 §5.3).
 *  2. **Is the mailbox yours?** Only the person signed in, for their own
 *     mailbox (0188 §4, D4): the migration is with the person you said you
 *     are. No role changes that: an owner or an admin gets `not_your_mailbox`
 *     for another member's mailbox, as anybody does (`whoseMailbox`, held by
 *     `whose-mailbox.unit.test.ts`).
 *  3. **Does the migration copy mail?** Otherwise there is no mailbox.
 *
 * ## Nothing is read before the yes, and nothing is sent at all
 *
 * `PUT …/consent` records the yes, naming the notice it was given to. The
 * scan's door refuses without it, and the scan's job asks again before it
 * reads. No door here, and nothing they start, sends a request to an address
 * or a link found in a message: opening a sender reads its last message's
 * header lines again from the mailbox and answers what the PERSON can do.
 *
 * ## No name in a path, a log or the audit log
 *
 * A sender is named by its row's id in every path. What is logged is a
 * category. `recordCorrespondentEvent` names ids only.
 *
 * A CLOSED ORGANISATION: the scan's door refuses through the one enqueue, and
 * opening a sender, which uses the stored access, asks the close itself.
 * Reading the list and deleting it stay open: deleting ends something.
 */

import { Router } from 'express';
import type { Response } from 'express';
import { idsThatAreNoUuid } from '../an-id-that-is-no-uuid.ts';
import {
  deleteCorrespondentList,
  endScan,
  giveConsent,
  markScanQueued,
  moveAccountListIntoMigration,
  readConsentedAnchors,
  readCorrespondent,
  readCorrespondentList,
  readCorrespondents,
  recordCorrespondentAction,
  recordCorrespondentEvent,
} from '@openmig/ledger';
import type { PgDatabase } from '@openmig/ledger/db';
import { memberOfMigrationsPerson, migrationsOfMember, nextScanByPace } from '@openmig/managed';
import { buildDomainDepsFromMapping } from '@openmig/orchestration/build-deps-from-mapping';
import { accountOfMigration } from '@openmig/orchestration/correspondent-account';
import { readCorrespondentMailbox } from '@openmig/orchestration/correspondent-mailbox';
import { stoppedBecauseOf } from '@openmig/orchestration/correspondent-scan';
import {
  CORRESPONDENT_NOTICE,
  HEADER_LINES_READ,
  alreadyScanning,
  correspondentRowOf,
  isCorrespondentAction,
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
  scanPace,
  scanViewOf,
  senderNotFound,
  stampOf,
  waysOf,
  whoWritesAvailability,
  wrongNotice,
  type CorrespondentAddress,
  type CorrespondentDetail,
  type CorrespondentListView,
  type CorrespondentMailboxFacts,
  type CorrespondentOverview,
  type CorrespondentRefusal,
  type CorrespondentScanStarted,
  type MessageRead,
} from '@openmig/shared';
import { authenticate, withTenantDb } from '../middleware/auth.ts';
import type { AuthenticatedRequest } from '../types/api.ts';
import { refusedAsClosed } from '../closed-organisation.ts';
import { notWhileItStartsOver } from './migrations/not-while-it-starts-over.ts';
import { enqueueUnlessHeld } from '../enqueue-unless-held.ts';
import { serverFault } from '../server-fault.ts';
import accountRoutes, { offeredAccounts } from './correspondents/accounts.ts';
import { addressOfKeys, paramOf, pool, refuse, stampedMailbox, switchedOn, tenantOf } from './correspondents/doors.ts';
import { whoseMailbox } from './correspondents/whose-mailbox.ts';

// An id that is no UUID is refused under the code its door refuses a row it
// does not find with (0182 T3).
const router = idsThatAreNoUuid(Router(), {
  answers: {
    mappingId: (res) => refuse(res, mailboxNotFound()),
    correspondentId: (res) => refuse(res, senderNotFound()),
  },
});

/** Whether the mailbox's address changes, from the organisation's confirmed address changes (ADR-0055). */
const addressOf = (db: PgDatabase, tenantId: string, mailbox: CorrespondentMailboxFacts): Promise<CorrespondentAddress> =>
  addressOfKeys(db, tenantId, mailbox.ownKeys);

/**
 * What every door but the first asks before it does anything: the switch,
 * the mailbox, whose it is, and that it holds mail. Answers the refusal and
 * returns null, or returns the mailbox. Inside the caller's transaction.
 */
async function yourMailbox(
  db: PgDatabase,
  req: AuthenticatedRequest,
  tenantId: string,
  mappingId: string,
): Promise<{ readonly mailbox: CorrespondentMailboxFacts } | { readonly refusal: CorrespondentRefusal }> {
  const mailbox = await readCorrespondentMailbox(db, tenantId, mappingId);
  if (mailbox === null) return { refusal: mailboxNotFound() };
  const yours = whoseMailbox({
    viewer: req.userId,
    personIsMember: await memberOfMigrationsPerson(db, tenantId, mappingId),
  });
  if (!yours) return { refusal: notYourMailbox() };
  if (!mailbox.copiesMail) return { refusal: noMailHere() };
  return { mailbox };
}

/**
 * A LIST MADE FROM THE ACCOUNT GOES ALONG INTO ITS MIGRATION (0188 §12). A
 * member can make the list from an account before it is in any migration.
 * Once that account is read by a migration of theirs, its list is the
 * migration's: the same row, with its senders and what was marked, moved here
 * the first time one of the migration's doors is asked. Only their own list,
 * only where the migration has none, and not while it is being read
 * (`moveAccountListIntoMigration`); answers whether the member has a list on
 * the account that could NOT be moved yet, which the yes then waits for.
 */
async function takeAlongTheAccountsList(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
  viewer: string | undefined,
): Promise<{ readonly stillOnTheAccount: boolean }> {
  if (viewer === undefined || viewer === '') return { stillOnTheAccount: false };
  const connectionId = await accountOfMigration(db, tenantId, mappingId);
  if (connectionId === null) return { stillOnTheAccount: false };
  const onTheAccount = await readCorrespondentList(db, tenantId, connectionId);
  if (onTheAccount === null || onTheAccount.of !== 'account' || onTheAccount.consentedBy !== viewer) {
    return { stillOnTheAccount: false };
  }
  const moved = await moveAccountListIntoMigration(db, tenantId, { connectionId, mappingId, by: viewer });
  return { stillOnTheAccount: !moved };
}

/**
 * A LIST IS ITS YES'S PERSON'S, AND NOBODY ELSE'S (0188 §4). Whose mailbox a
 * migration is can change after a list was made: a person is unlinked from
 * their member, a migration is given to another person. The rows hang on the
 * migration, so the mailbox's new person would otherwise open the list the
 * earlier one made. Every door that shows or uses a list therefore reads it
 * through here: the list of this mailbox whose yes this member gave, or
 * null, which every door treats as no list. The earlier person's list is
 * deleted when the new one says their own yes, and either of them can delete
 * it before that (the last door).
 */
async function yourList(db: PgDatabase, tenantId: string, mappingId: string, viewer: string | undefined) {
  const list = await readCorrespondentList(db, tenantId, mappingId);
  return list !== null && viewer !== undefined && viewer !== '' && list.consentedBy === viewer ? list : null;
}

/** The list as its page shows it to the member whose yes it carries. */
async function listView(
  db: PgDatabase,
  tenantId: string,
  mailbox: CorrespondentMailboxFacts,
  viewer: string | undefined,
  now: Date,
): Promise<CorrespondentListView> {
  const list = await yourList(db, tenantId, mailbox.mappingId, viewer);
  const senders = list === null ? [] : await readCorrespondents(db, tenantId, mailbox.mappingId);
  return {
    of: 'migration',
    mappingId: mailbox.mappingId,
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


// A list made from an account (0188 §12): its own doors, under a fixed first
// segment, mounted before the doors whose first segment is a migration's id.
router.use('/accounts', accountRoutes);

// ---------------------------------------------------------------------------
// GET / : is it on here, and which mailboxes are yours
// ---------------------------------------------------------------------------

router.get('/', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = tenantOf(req, res);
    if (!tenantId) return;
    if (!whoWritesAvailability(process.env)) {
      const off: CorrespondentOverview = { enabled: false, mailboxes: [], accounts: [] };
      res.json(off);
      return;
    }
    const overview = await withTenantDb(tenantId, pool(), async (db): Promise<CorrespondentOverview> => {
      const mine = await migrationsOfMember(db, tenantId, req.userId);
      // A list this member made from an account that is in one of their
      // migrations now is that migration's (0188 §12): moved before anything
      // is said of it, so that it is named once, under its migration.
      for (const mappingId of mine) await takeAlongTheAccountsList(db, tenantId, mappingId, req.userId);
      // A yes this member gave: somebody else's on the same mailbox is not theirs to see.
      const consented = new Set(await readConsentedAnchors(db, tenantId, req.userId ?? ''));
      const mailboxes = [];
      for (const mappingId of mine) {
        const mailbox = await readCorrespondentMailbox(db, tenantId, mappingId);
        if (mailbox === null || !mailbox.copiesMail) continue;
        mailboxes.push({
          mappingId,
          mailbox: mailbox.shown,
          consented: consented.has(mappingId),
          cannotStart: whyNoReadingNow(mailbox, new Date()),
          // So that the Accounts page leads from this account's row to this list (0188 §12.4).
          accountId: await accountOfMigration(db, tenantId, mappingId),
        });
      }
      // And the accounts a list can be made from before they are in any migration.
      return { enabled: true, mailboxes, accounts: await offeredAccounts(db, tenantId, req.userId) };
    });
    res.json(overview);
  } catch (error) {
    serverFault(res, 'correspondents_read_failed', 'reading your mailboxes for the list of who writes', error);
  }
});

// ---------------------------------------------------------------------------
// GET /:mappingId : the yes, the scan's state, and the senders
// ---------------------------------------------------------------------------

router.get('/:mappingId', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = tenantOf(req, res);
    if (!tenantId) return;
    if (!switchedOn(res)) return;
    const mappingId = paramOf(req, 'mappingId');
    const answer = await withTenantDb(tenantId, pool(), async (db) => {
      const mine = await yourMailbox(db, req, tenantId, mappingId);
      if ('refusal' in mine) return mine;
      await takeAlongTheAccountsList(db, tenantId, mappingId, req.userId);
      return { view: await listView(db, tenantId, mine.mailbox, req.userId, new Date()) };
    });
    if ('refusal' in answer) return refuse(res, answer.refusal);
    res.json(answer.view);
  } catch (error) {
    serverFault(res, 'correspondent_list_read_failed', 'reading the list of who writes to this mailbox', error);
  }
});

// ---------------------------------------------------------------------------
// PUT /:mappingId/consent : the yes
// ---------------------------------------------------------------------------

router.put('/:mappingId/consent', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = tenantOf(req, res);
    if (!tenantId) return;
    if (!switchedOn(res)) return;
    const mappingId = paramOf(req, 'mappingId');
    const notice = (req.body as { notice?: unknown } | undefined)?.notice;
    if (typeof notice !== 'string' || notice === '') return refuse(res, noticeMissing());
    // A yes is given to the words on the screen now, never to others.
    if (notice !== CORRESPONDENT_NOTICE) return refuse(res, wrongNotice());
    const by = req.userId ?? '';
    const answer = await withTenantDb(tenantId, pool(), async (db) => {
      const mine = await yourMailbox(db, req, tenantId, mappingId);
      if ('refusal' in mine) return mine;
      // No yes is taken for a list that could not be kept: its 90 days are
      // over, and the clean-up would delete it the same night.
      if (listTermOver(mine.mailbox, new Date())) return { refusal: termOver() };
      // Their list made from the account comes along first. One that is being
      // read cannot move yet, and a second list beside it is not made: the
      // yes waits for that reading, as a second scan would.
      if ((await takeAlongTheAccountsList(db, tenantId, mappingId, by)).stillOnTheAccount) return { refusal: alreadyScanning() };
      // A list an earlier person of this mailbox made goes before this yes
      // is written: it was theirs, and is never this member's to read.
      const earlier = await readCorrespondentList(db, tenantId, mappingId);
      if (earlier !== null && earlier.consentedBy !== by) {
        const gone = await deleteCorrespondentList(db, tenantId, mappingId);
        if (gone.deleted) await recordCorrespondentEvent(db, tenantId, mappingId, by, { what: 'deleted', senders: gone.senders });
      }
      const { given } = await giveConsent(db, tenantId, mappingId, { by, notice });
      if (given) await recordCorrespondentEvent(db, tenantId, mappingId, by, { what: 'consent', notice });
      return { view: await listView(db, tenantId, mine.mailbox, by, new Date()) };
    });
    if ('refusal' in answer) return refuse(res, answer.refusal);
    res.json(answer.view);
  } catch (error) {
    serverFault(res, 'correspondent_consent_failed', 'recording your yes for this list', error);
  }
});

// ---------------------------------------------------------------------------
// POST /:mappingId/scan : a person starts a scan
// ---------------------------------------------------------------------------

router.post('/:mappingId/scan', authenticate, notWhileItStartsOver, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = tenantOf(req, res);
    if (!tenantId) return;
    // A closed or held organisation starts nothing, and is told so before
    // anything else, as at every door that starts work (the one enqueue asks).
    const enqueue = await enqueueUnlessHeld(res, tenantId, pool());
    if (!enqueue) return;
    if (!switchedOn(res)) return;
    const mappingId = paramOf(req, 'mappingId');
    const now = new Date();
    const by = req.userId ?? '';

    // What may refuse the press, and then the mark, in one transaction: whose
    // mailbox it is, the yes, the list's 90 days, on Free the pace, and that no
    // scan is under way. The row is read FOR UPDATE by the mark, so a second
    // press at once finds the first one's.
    const before = await withTenantDb(tenantId, pool(), async (db) => {
      const mine = await yourMailbox(db, req, tenantId, mappingId);
      if ('refusal' in mine) return mine;
      const list = await yourList(db, tenantId, mappingId, req.userId);
      if (list === null) return { refusal: noYes() };
      const waits = scanMayStart(mine.mailbox, new Date());
      if (waits !== null) return { refusal: waits };
      // The pace counts readings that came to their end. One that stopped
      // short (its time, a hold, a refusal, a fault) may be gone on with at
      // once: on Free the next whole reading is a day after this one began.
      const next =
        list.scanState === 'finished'
          ? await nextScanByPace(db, tenantId, list.scanStartedAt, now, process.env.OWNPACE_STAGE)
          : null;
      if (next !== null) return { refusal: scanPace(next) };
      const marked = await markScanQueued(db, tenantId, mappingId, now);
      if (marked === 'no_list') return { refusal: noYes() };
      if (marked === 'under_way') return { refusal: alreadyScanning() };
      await recordCorrespondentEvent(db, tenantId, mappingId, by, { what: 'scan' });
      return { mailbox: mine.mailbox };
    });
    if ('refusal' in before) return refuse(res, before.refusal);

    // Ids only in the payload (ADR-0004), and one run per mailbox on the queue.
    try {
      await enqueue(
        'run-correspondent-scan',
        { tenantId, mappingId },
        // No idempotency key: the row's own mark is what keeps a second press out.
        { tags: [`tenant:${tenantId}`, `mapping:${mappingId}`], concurrencyKey: `correspondents:${mappingId}` },
      );
    } catch (error) {
      // Nothing was queued, so the row must not say a scan is under way
      // (hard rule 10): it is ended as a fault of ours, and the fault answered.
      await withTenantDb(tenantId, pool(), (db) =>
        endScan(db, tenantId, mappingId, { state: 'stopped', because: 'failed', now: new Date() }),
      );
      throw error;
    }
    const started = await withTenantDb(tenantId, pool(), async (db): Promise<CorrespondentScanStarted | null> => {
      const list = await yourList(db, tenantId, mappingId, req.userId);
      const scan = list === null ? null : scanViewOf(list, new Date());
      return scan === null ? null : { started: true, scan };
    });
    if (started === null) return refuse(res, noYes());
    res.status(202).json(started);
  } catch (error) {
    serverFault(res, 'correspondent_scan_failed', 'starting to read this mailbox for the list', error);
  }
});

// ---------------------------------------------------------------------------
// GET /:mappingId/senders/:correspondentId : one sender, and what can be done
// ---------------------------------------------------------------------------

/** Read one message's header lines again from the mailbox, as a pass would open it. */
async function readAgain(tenantId: string, mappingId: string, ref: string): Promise<MessageRead | null> {
  const deps = await buildDomainDepsFromMapping(pool(), tenantId, mappingId, 'mail');
  try {
    if (!readsHeaderLines(deps.source)) return null;
    return await deps.source.readHeaderLinesOf(ref, HEADER_LINES_READ);
  } finally {
    await deps.close();
  }
}

router.get('/:mappingId/senders/:correspondentId', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = tenantOf(req, res);
    if (!tenantId) return;
    if (!switchedOn(res)) return;
    const mappingId = paramOf(req, 'mappingId');
    const correspondentId = paramOf(req, 'correspondentId');

    const found = await withTenantDb(tenantId, pool(), async (db) => {
      const mine = await yourMailbox(db, req, tenantId, mappingId);
      if ('refusal' in mine) return mine;
      const list = await yourList(db, tenantId, mappingId, req.userId);
      if (list === null) return { refusal: noYes() };
      const sender = await readCorrespondent(db, tenantId, mappingId, correspondentId);
      if (sender === null) return { refusal: senderNotFound() };
      return {
        mailbox: mine.mailbox,
        sender,
        // The server that stamps this mailbox's mail: only its line confirms a sender.
        stamp: stampOf(list.stampCounts, list.messagesRead),
        address: await addressOf(db, tenantId, mine.mailbox),
      };
    });
    if ('refusal' in found) return refuse(res, found.refusal);

    // Opening a sender uses the access the organisation gave: a closed one is refused first.
    if (await refusedAsClosed(res, tenantId, pool())) return;

    let message: MessageRead | null = null;
    if (found.sender.lastRef !== null) {
      try {
        message = await readAgain(tenantId, mappingId, found.sender.lastRef);
      } catch (error) {
        // In our own words: what the provider said stays out of the answer and the log.
        log.warn('[who-writes] a sender was opened and its mailbox could not be read', {
          tenantId,
          mappingId,
          because: stoppedBecauseOf(error),
        });
        return refuse(res, mailboxNotReadable());
      }
    }
    const { ways, withheld } = waysOf(message, found.sender, found.stamp, found.mailbox.sourceKind);
    const detail: CorrespondentDetail = {
      sender: correspondentRowOf(found.sender, found.stamp !== null),
      ways,
      withheld,
      address: found.address,
    };
    res.json(detail);
  } catch (error) {
    serverFault(res, 'correspondent_read_failed', 'reading this sender', error);
  }
});

// ---------------------------------------------------------------------------
// POST /:mappingId/senders/:correspondentId/actions : what the person did
// ---------------------------------------------------------------------------

router.post('/:mappingId/senders/:correspondentId/actions', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = tenantOf(req, res);
    if (!tenantId) return;
    if (!switchedOn(res)) return;
    const mappingId = paramOf(req, 'mappingId');
    const correspondentId = paramOf(req, 'correspondentId');
    const action = (req.body as { action?: unknown } | undefined)?.action;
    if (!isCorrespondentAction(action)) return refuse(res, notAnAction());
    const by = req.userId ?? '';

    const answer = await withTenantDb(tenantId, pool(), async (db) => {
      const mine = await yourMailbox(db, req, tenantId, mappingId);
      if ('refusal' in mine) return mine;
      const list = await yourList(db, tenantId, mappingId, req.userId);
      if (list === null) return { refusal: noYes() };
      // *I gave them my new address* only where the address changes (0188 §1.2).
      if (action === 'moved' && !(await addressOf(db, tenantId, mine.mailbox)).changes) return { refusal: nothingToMove() };
      const marked = await recordCorrespondentAction(db, tenantId, mappingId, correspondentId, { action, by });
      if (marked === null) return { refusal: senderNotFound() };
      if (marked.changed) {
        await recordCorrespondentEvent(db, tenantId, mappingId, by, { what: 'marked', correspondentId, action });
      }
      return { sender: correspondentRowOf(marked.sender, stampedMailbox(list)) };
    });
    if ('refusal' in answer) return refuse(res, answer.refusal);
    res.json(answer.sender);
  } catch (error) {
    serverFault(res, 'correspondent_mark_failed', 'recording what you did about this sender', error);
  }
});

// ---------------------------------------------------------------------------
// DELETE /:mappingId : delete the list, and take the yes back
// ---------------------------------------------------------------------------

router.delete('/:mappingId', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = tenantOf(req, res);
    if (!tenantId) return;
    // TAKING A YES BACK IS NEVER REFUSED FOR WHAT CHANGED SINCE (0188 §3). Not
    // by the switch, which an operator may turn off again while lists exist;
    // not because the mailbox's mail went out of scope; and not because the
    // migration is another person's now. Whoever gave the yes can delete the
    // list, and so can the mailbox's person of today, for whom a list an
    // earlier person made is only ever something to remove. Deleting shows
    // nothing: the answer is the page with no list.
    const mappingId = paramOf(req, 'mappingId');
    const by = req.userId ?? '';
    const answer = await withTenantDb(tenantId, pool(), async (db) => {
      const mailbox = await readCorrespondentMailbox(db, tenantId, mappingId);
      if (mailbox === null) return { refusal: mailboxNotFound() };
      const list = await readCorrespondentList(db, tenantId, mappingId);
      const itsPerson = whoseMailbox({
        viewer: req.userId,
        personIsMember: await memberOfMigrationsPerson(db, tenantId, mappingId),
      });
      const gaveTheYes = list !== null && by !== '' && list.consentedBy === by;
      if (!itsPerson && !gaveTheYes) return { refusal: notYourMailbox() };
      const gone = await deleteCorrespondentList(db, tenantId, mappingId);
      if (gone.deleted) await recordCorrespondentEvent(db, tenantId, mappingId, by, { what: 'deleted', senders: gone.senders });
      return { view: await listView(db, tenantId, mailbox, by, new Date()) };
    });
    if (answer.refusal !== undefined) return refuse(res, answer.refusal);
    res.json(answer.view);
  } catch (error) {
    serverFault(res, 'correspondent_list_delete_failed', 'deleting this list', error);
  }
});

export default router;
