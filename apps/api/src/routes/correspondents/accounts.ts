// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE LIST OF WHO WRITES, MADE FROM AN ACCOUNT (ADR-0056 and its amendment
 * log; workplan 0188 §12).
 *
 * The owner, on first using the list (2026-12-26): *"I want to use this new
 * features after a mailbox was added as an account. So, even before it was
 * added within a migration."* `/api/correspondents/accounts/{accountId}`: the
 * same six doors a migration's list has, in the same shapes (`of: 'account'`),
 * for an account that is in no migration of mail. Managed only: the appliance
 * has no account apart from its migrations.
 *
 * ## Every door asks four things first, in this order
 *
 *  1. **Is the list switched on here?** `OWNPACE_WHO_WRITES`, as every door of
 *     the list asks (`not_enabled`).
 *  2. **And a list from an account?** `OWNPACE_WHO_WRITES_ACCOUNTS`, a switch
 *     of its own, off by default (`accounts_not_enabled`). The privacy policy
 *     speaks of a mailbox's mail migration, and an account in no migration
 *     has none: this may be set on managed only once the policy says it.
 *  3. **May a list be made from this account at all?** `accountListMayBe`: an
 *     account mail is copied FROM, that carries mail, holds its own sign-in,
 *     is in no migration of mail, and not in a test organisation. An account
 *     in a migration of mail is answered with that migration
 *     (`in_a_migration`): its list is that migration's, by that migration's
 *     rules, and a list made here before moves into it.
 *  4. **Is its list yours?** `accountListIsYours`: while there is none, the
 *     member who asks; once there is one, only the member whose yes it
 *     carries. No role changes that.
 *
 * ## The yes says whose mailbox it is
 *
 * An account in no migration is with no person, so nothing here knows whose
 * mailbox it is. The yes for an account's list is therefore given to another
 * notice than a migration's (`CORRESPONDENT_ACCOUNT_NOTICE`), whose first
 * line is that the mailbox is the member's own; the row records that notice.
 * What this rests on is that member's word (0188 §11 A23).
 *
 * ## Kept 90 days from the yes
 *
 * `pruneCorrespondentLists` deletes an account's list 90 days after its yes.
 * Nothing here refuses for that: a list that is gone can be made again, with
 * a new yes.
 *
 * Nothing is read before the yes, nothing is sent at all, and no name reaches
 * a path, a log or the audit log: as for a migration's list, whose doors'
 * header says why.
 */

import { Router } from 'express';
import type { Response } from 'express';
import { idsThatAreNoUuid } from '../../an-id-that-is-no-uuid.ts';
import {
  deleteCorrespondentList,
  endScan,
  giveConsent,
  markScanQueued,
  readCorrespondent,
  readCorrespondentList,
  readCorrespondents,
  recordCorrespondentAction,
  recordCorrespondentEvent,
} from '@openmig/ledger';
import type { PgDatabase } from '@openmig/ledger/db';
import { nextScanByPace, testMarkerOfOrganisation } from '@openmig/managed';
import { buildMailSourceForAccount } from '@openmig/orchestration/build-deps-from-mapping';
import { readCorrespondentAccount, readSourceAccounts } from '@openmig/orchestration/correspondent-account';
import { stoppedBecauseOf } from '@openmig/orchestration/correspondent-scan';
import {
  CORRESPONDENT_ACCOUNT_NOTICE,
  HEADER_LINES_READ,
  accountListIsYours,
  accountListMayBe,
  accountNotFound,
  accountsNotEnabled,
  alreadyScanning,
  correspondentRowOf,
  isCorrespondentAction,
  listIsSomebodyElses,
  log,
  mailboxNotReadable,
  noYes,
  notAnAction,
  nothingToMove,
  noticeMissing,
  readsHeaderLines,
  scanPace,
  scanViewOf,
  senderNotFound,
  stampOf,
  waysOf,
  whoWritesFromAccountsAvailability,
  wrongNotice,
  type CorrespondentAccount,
  type CorrespondentAccountFacts,
  type CorrespondentDetail,
  type CorrespondentListView,
  type CorrespondentRefusal,
  type CorrespondentScanStarted,
  type MessageRead,
  type StoredCorrespondentList,
} from '@openmig/shared';
import { authenticate, withTenantDb } from '../../middleware/auth.ts';
import type { AuthenticatedRequest } from '../../types/api.ts';
import { refusedAsClosed } from '../../closed-organisation.ts';
import { enqueueUnlessHeld } from '../../enqueue-unless-held.ts';
import { serverFault } from '../../server-fault.ts';
import { addressOfKeys, paramOf, pool, refuse, stampedMailbox, switchedOn, tenantOf } from './doors.ts';

// An id that is no UUID is refused under the code its door refuses a row it
// does not find with (0182 T3).
const router = idsThatAreNoUuid(Router(), {
  answers: {
    accountId: (res) => refuse(res, accountNotFound()),
    correspondentId: (res) => refuse(res, senderNotFound()),
  },
});

/** Both switches: the list, and a list from an account. Off, the door is refused and false is returned. */
function accountsSwitchedOn(res: Response): boolean {
  if (!switchedOn(res)) return false;
  if (whoWritesFromAccountsAvailability(process.env)) return true;
  refuse(res, accountsNotEnabled());
  return false;
}

/** The account as a list reads it. A test organisation is the managed package's to say. */
async function accountOf(db: PgDatabase, tenantId: string, accountId: string): Promise<CorrespondentAccountFacts | null> {
  return readCorrespondentAccount(db, tenantId, accountId, {
    testOrganisation: (await testMarkerOfOrganisation(db, tenantId)) !== undefined,
  });
}

/**
 * The list that hangs on this ACCOUNT, or null. A migration's id is never an
 * account's, so a row of the other kind under this key cannot be: the check
 * is the row's own word (`of`), kept so that this file never reads a
 * migration's list as an account's.
 */
async function listOfAccount(db: PgDatabase, tenantId: string, accountId: string): Promise<StoredCorrespondentList | null> {
  const list = await readCorrespondentList(db, tenantId, accountId);
  return list !== null && list.of === 'account' ? list : null;
}

/**
 * What every door but the last asks before it does anything, after the
 * switches: the account, whether a list may be made from it, and whose its
 * list is. Answers the refusal, or the account with the list of the member
 * who asks (null while they gave no yes). Inside the caller's transaction.
 */
async function yourAccount(
  db: PgDatabase,
  req: AuthenticatedRequest,
  tenantId: string,
  accountId: string,
): Promise<
  | { readonly account: CorrespondentAccountFacts; readonly list: StoredCorrespondentList | null }
  | { readonly refusal: CorrespondentRefusal }
> {
  const account = await accountOf(db, tenantId, accountId);
  if (account === null) return { refusal: accountNotFound() };
  const not = accountListMayBe(account);
  if (not !== null) return { refusal: not };
  const list = await listOfAccount(db, tenantId, accountId);
  if (!accountListIsYours({ viewer: req.userId ?? null, listBy: list?.consentedBy ?? null })) {
    return { refusal: listIsSomebodyElses() };
  }
  return { account, list };
}

/** The list as its page shows it to the member whose yes it carries, or the page before a yes. */
async function accountView(
  db: PgDatabase,
  tenantId: string,
  account: CorrespondentAccountFacts,
  list: StoredCorrespondentList | null,
  now: Date,
): Promise<CorrespondentListView> {
  const senders = list === null ? [] : await readCorrespondents(db, tenantId, account.accountId);
  return {
    of: 'account',
    mappingId: null,
    accountId: account.accountId,
    mailbox: account.shown,
    notice: CORRESPONDENT_ACCOUNT_NOTICE,
    consent: list === null ? null : { at: list.consentedAt.toISOString(), notice: list.notice },
    scan: list === null ? null : scanViewOf(list, now),
    // An account's list has no day after which none is made: one that is gone can be made again.
    cannotStart: null,
    address: await addressOfKeys(db, tenantId, account.ownKeys),
    senders: senders.map((sender) => correspondentRowOf(sender, stampedMailbox(list))),
  };
}

/**
 * THE ACCOUNTS THE FIRST DOOR OFFERS A MEMBER (`GET /api/correspondents`):
 * every account a list may be made from, whose list is theirs or is nobody's
 * yet. An account whose list another member made is not named to them at
 * all. Empty wherever a list from an account is not turned on.
 */
export async function offeredAccounts(db: PgDatabase, tenantId: string, viewer: string | undefined): Promise<CorrespondentAccount[]> {
  if (!whoWritesFromAccountsAvailability(process.env)) return [];
  const about = { testOrganisation: (await testMarkerOfOrganisation(db, tenantId)) !== undefined };
  const offered: CorrespondentAccount[] = [];
  for (const account of await readSourceAccounts(db, tenantId, about)) {
    if (accountListMayBe(account) !== null) continue;
    const list = await listOfAccount(db, tenantId, account.accountId);
    if (!accountListIsYours({ viewer: viewer ?? null, listBy: list?.consentedBy ?? null })) continue;
    offered.push({ accountId: account.accountId, mailbox: account.shown, consented: list !== null });
  }
  return offered;
}

// ---------------------------------------------------------------------------
// GET /accounts/:accountId : the yes, the scan's state, and the senders
// ---------------------------------------------------------------------------

router.get('/:accountId', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = tenantOf(req, res);
    if (!tenantId) return;
    if (!accountsSwitchedOn(res)) return;
    const accountId = paramOf(req, 'accountId');
    const answer = await withTenantDb(tenantId, pool(), async (db) => {
      const mine = await yourAccount(db, req, tenantId, accountId);
      if ('refusal' in mine) return mine;
      return { view: await accountView(db, tenantId, mine.account, mine.list, new Date()) };
    });
    if ('refusal' in answer) return refuse(res, answer.refusal);
    res.json(answer.view);
  } catch (error) {
    serverFault(res, 'correspondent_list_read_failed', 'reading the list of who writes to this mailbox', error);
  }
});

// ---------------------------------------------------------------------------
// PUT /accounts/:accountId/consent : the yes, which says the mailbox is theirs
// ---------------------------------------------------------------------------

router.put('/:accountId/consent', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = tenantOf(req, res);
    if (!tenantId) return;
    if (!accountsSwitchedOn(res)) return;
    const accountId = paramOf(req, 'accountId');
    const notice = (req.body as { notice?: unknown } | undefined)?.notice;
    if (typeof notice !== 'string' || notice === '') return refuse(res, noticeMissing());
    // A yes is given to the words on the screen now, and an account's are its own:
    // a migration's notice does not say that the mailbox is the member's.
    if (notice !== CORRESPONDENT_ACCOUNT_NOTICE) return refuse(res, wrongNotice());
    const by = req.userId ?? '';
    const answer = await withTenantDb(tenantId, pool(), async (db) => {
      const mine = await yourAccount(db, req, tenantId, accountId);
      if ('refusal' in mine) return mine;
      const { list, given } = await giveConsent(db, tenantId, accountId, { by, notice }, 'account');
      // Two members at once: the row is the first one's, and the second is told so.
      if (list.consentedBy !== by) return { refusal: listIsSomebodyElses() };
      if (given) await recordCorrespondentEvent(db, tenantId, accountId, by, { what: 'consent', notice }, 'account');
      return { view: await accountView(db, tenantId, mine.account, list, new Date()) };
    });
    if ('refusal' in answer) return refuse(res, answer.refusal);
    res.json(answer.view);
  } catch (error) {
    serverFault(res, 'correspondent_consent_failed', 'recording your yes for this list', error);
  }
});

// ---------------------------------------------------------------------------
// POST /accounts/:accountId/scan : a person starts a scan
// ---------------------------------------------------------------------------

router.post('/:accountId/scan', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = tenantOf(req, res);
    if (!tenantId) return;
    // A closed or held organisation starts nothing, and is told so before
    // anything else, as at every door that starts work (the one enqueue asks).
    const enqueue = await enqueueUnlessHeld(res, tenantId, pool());
    if (!enqueue) return;
    if (!accountsSwitchedOn(res)) return;
    const accountId = paramOf(req, 'accountId');
    const now = new Date();
    const by = req.userId ?? '';

    // What may refuse the press, and then the mark, in one transaction. The
    // row is read FOR UPDATE by the mark, so a second press at once finds the
    // first one's.
    const before = await withTenantDb(tenantId, pool(), async (db) => {
      const mine = await yourAccount(db, req, tenantId, accountId);
      if ('refusal' in mine) return mine;
      if (mine.list === null) return { refusal: noYes() };
      // On Free the pace counts readings that came to their end, as for a migration's list.
      const next =
        mine.list.scanState === 'finished'
          ? await nextScanByPace(db, tenantId, mine.list.scanStartedAt, now, process.env.OWNPACE_STAGE)
          : null;
      if (next !== null) return { refusal: scanPace(next) };
      const marked = await markScanQueued(db, tenantId, accountId, now);
      if (marked === 'no_list') return { refusal: noYes() };
      if (marked === 'under_way') return { refusal: alreadyScanning() };
      await recordCorrespondentEvent(db, tenantId, accountId, by, { what: 'scan' }, 'account');
      return { queued: true as const };
    });
    if ('refusal' in before) return refuse(res, before.refusal);

    // Ids only in the payload (ADR-0004), and one run per mailbox on the queue.
    try {
      await enqueue(
        'run-correspondent-scan',
        { tenantId, accountId },
        // No idempotency key: the row's own mark is what keeps a second press out.
        { tags: [`tenant:${tenantId}`, `account:${accountId}`], concurrencyKey: `correspondents:${accountId}` },
      );
    } catch (error) {
      // Nothing was queued, so the row must not say a scan is under way
      // (hard rule 10): it is ended as a fault of ours, and the fault answered.
      await withTenantDb(tenantId, pool(), (db) =>
        endScan(db, tenantId, accountId, { state: 'stopped', because: 'failed', now: new Date() }),
      );
      throw error;
    }
    const started = await withTenantDb(tenantId, pool(), async (db): Promise<CorrespondentScanStarted | null> => {
      const list = await listOfAccount(db, tenantId, accountId);
      const scan = list === null || list.consentedBy !== by ? null : scanViewOf(list, new Date());
      return scan === null ? null : { started: true, scan };
    });
    if (started === null) return refuse(res, noYes());
    res.status(202).json(started);
  } catch (error) {
    serverFault(res, 'correspondent_scan_failed', 'starting to read this mailbox for the list', error);
  }
});

// ---------------------------------------------------------------------------
// GET /accounts/:accountId/senders/:correspondentId : one sender, and what can be done
// ---------------------------------------------------------------------------

/** Read one message's header lines again from the account's own mailbox. */
async function readAgain(tenantId: string, accountId: string, ref: string): Promise<MessageRead | null> {
  const built = await buildMailSourceForAccount(pool(), tenantId, accountId);
  try {
    if (!readsHeaderLines(built.source)) return null;
    return await built.source.readHeaderLinesOf(ref, HEADER_LINES_READ);
  } finally {
    await built.close();
  }
}

router.get('/:accountId/senders/:correspondentId', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = tenantOf(req, res);
    if (!tenantId) return;
    if (!accountsSwitchedOn(res)) return;
    const accountId = paramOf(req, 'accountId');
    const correspondentId = paramOf(req, 'correspondentId');

    const found = await withTenantDb(tenantId, pool(), async (db) => {
      const mine = await yourAccount(db, req, tenantId, accountId);
      if ('refusal' in mine) return mine;
      if (mine.list === null) return { refusal: noYes() };
      const sender = await readCorrespondent(db, tenantId, accountId, correspondentId);
      if (sender === null) return { refusal: senderNotFound() };
      return {
        account: mine.account,
        sender,
        // The server that stamps this mailbox's mail: only its line confirms a sender.
        stamp: stampOf(mine.list.stampCounts, mine.list.messagesRead),
        address: await addressOfKeys(db, tenantId, mine.account.ownKeys),
      };
    });
    if ('refusal' in found) return refuse(res, found.refusal);

    // Opening a sender uses the access the organisation gave: a closed one is refused first.
    if (await refusedAsClosed(res, tenantId, pool())) return;

    let message: MessageRead | null = null;
    if (found.sender.lastRef !== null) {
      try {
        message = await readAgain(tenantId, accountId, found.sender.lastRef);
      } catch (error) {
        // In our own words: what the provider said stays out of the answer and the log.
        log.warn('[who-writes] a sender was opened and its account could not be read', {
          tenantId,
          accountId,
          because: stoppedBecauseOf(error),
        });
        return refuse(res, mailboxNotReadable());
      }
    }
    const { ways, withheld } = waysOf(message, found.sender, found.stamp, found.account.sourceKind);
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
// POST /accounts/:accountId/senders/:correspondentId/actions : what the person did
// ---------------------------------------------------------------------------

router.post('/:accountId/senders/:correspondentId/actions', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = tenantOf(req, res);
    if (!tenantId) return;
    if (!accountsSwitchedOn(res)) return;
    const accountId = paramOf(req, 'accountId');
    const correspondentId = paramOf(req, 'correspondentId');
    const action = (req.body as { action?: unknown } | undefined)?.action;
    if (!isCorrespondentAction(action)) return refuse(res, notAnAction());
    const by = req.userId ?? '';

    const answer = await withTenantDb(tenantId, pool(), async (db) => {
      const mine = await yourAccount(db, req, tenantId, accountId);
      if ('refusal' in mine) return mine;
      if (mine.list === null) return { refusal: noYes() };
      // *I gave them my new address* only where a new address is confirmed (0188 §1.2).
      if (action === 'moved' && !(await addressOfKeys(db, tenantId, mine.account.ownKeys)).changes) {
        return { refusal: nothingToMove() };
      }
      const marked = await recordCorrespondentAction(db, tenantId, accountId, correspondentId, { action, by });
      if (marked === null) return { refusal: senderNotFound() };
      if (marked.changed) {
        await recordCorrespondentEvent(db, tenantId, accountId, by, { what: 'marked', correspondentId, action }, 'account');
      }
      return { sender: correspondentRowOf(marked.sender, stampedMailbox(mine.list)) };
    });
    if ('refusal' in answer) return refuse(res, answer.refusal);
    res.json(answer.sender);
  } catch (error) {
    serverFault(res, 'correspondent_mark_failed', 'recording what you did about this sender', error);
  }
});

// ---------------------------------------------------------------------------
// DELETE /accounts/:accountId : delete the list, and take the yes back
// ---------------------------------------------------------------------------

router.delete('/:accountId', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = tenantOf(req, res);
    if (!tenantId) return;
    // TAKING A YES BACK IS NEVER REFUSED FOR WHAT CHANGED SINCE (0188 §3). Not
    // by either switch, which an operator may turn off again while lists
    // exist; not because the account is in a migration now, or was
    // disconnected. Whoever gave the yes can delete the list, and nobody
    // else: an account's list is its yes's member's. Deleting shows nothing.
    const accountId = paramOf(req, 'accountId');
    const by = req.userId ?? '';
    const answer = await withTenantDb(tenantId, pool(), async (db) => {
      const account = await accountOf(db, tenantId, accountId);
      if (account === null) return { refusal: accountNotFound() };
      const list = await listOfAccount(db, tenantId, accountId);
      if (list !== null && (by === '' || list.consentedBy !== by)) return { refusal: listIsSomebodyElses() };
      if (list !== null) {
        const gone = await deleteCorrespondentList(db, tenantId, accountId);
        if (gone.deleted) {
          await recordCorrespondentEvent(db, tenantId, accountId, by, { what: 'deleted', senders: gone.senders }, 'account');
        }
      }
      return { view: await accountView(db, tenantId, account, null, new Date()) };
    });
    if (answer.refusal !== undefined) return refuse(res, answer.refusal);
    res.json(answer.view);
  } catch (error) {
    serverFault(res, 'correspondent_list_delete_failed', 'deleting this list', error);
  }
});

export default router;
