// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE WAY TO *WHO STILL WRITES TO A MAILBOX* (ADR-0056; workplan
 * 0188 §6, §6.4).
 *
 * On a person's own page, on a migration's own page and under Finish's step
 * 4, and nowhere else: not on a grant or progress link's page, not on
 * somebody else's migration. The menu's entry and the page it opens
 * (`WhoWritesOverview`) read the same answer under the same key.
 *
 * It is drawn only for a mailbox the server names (`GET /correspondents`):
 * the list is on here (`enabled`), the mailbox copies mail, and on managed it
 * is the signed-in member's own. So on a colleague's page, where the switch
 * is off, and on a migration without mail, this draws nothing, and nobody is
 * offered a page that would refuse them.
 *
 * AN OFFER, NOT A STATE. A read of the overview that fails draws nothing
 * either: the page around it says nothing about this list, so nothing false
 * is said. The list's own page says a failure as one (hard rule 9).
 */
import React from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useT } from '../i18n/index.tsx';
import { fetchWhoWritesOverview, type WhoWritesOverview } from '../services/correspondent-service.ts';

/** Where a mailbox's list is, in the app. */
export function whoWritesPath(mappingId: string): string {
  return `/mappings/${encodeURIComponent(mappingId)}/who-writes`;
}

/**
 * Where the list made from an account is, in the app (workplan 0188 §12): an
 * account in no migration has no migration's page to stand under, so its
 * list stands under the menu's page.
 */
export function whoWritesAccountPath(accountId: string): string {
  return `/who-writes/accounts/${encodeURIComponent(accountId)}`;
}

/** The menu's page, which names every mailbox the reader can make a list for. */
const WHO_WRITES_PATH = '/who-writes';

/**
 * THE WAY TO AN ACCOUNT'S LIST, ON THE ACCOUNTS PAGE (0188 §12). The owner:
 * *"having the option to start the read on a mailbox added through Accounts
 * tab"*, and of a mailbox that is in a migration already: *"Why not include
 * mailboxes that also are already in a migration?"* So the link stands on
 * the row of every account the reader can make a list for, and leads to the
 * one list that mailbox has:
 *
 *  - an account the server names among those a list can be made from
 *    (`accounts` of `GET /correspondents`): a list from an account is turned
 *    on here, the account is one mail is copied from, in no migration of
 *    mail, and its list is the reader's or nobody's yet. To the account's
 *    own list;
 *  - an account one of the reader's own mailboxes is read from (`accountId`
 *    of `mailboxes`): to that migration's list, which is where a list of a
 *    mailbox in a migration is. Where several of the reader's migrations
 *    read the one account, to the menu's page, which names each.
 *
 * On every other row, and wherever the list is off, it draws nothing. An
 * offer, not a state: a read that fails draws nothing either.
 */
export const WhoWritesAccountLink: React.FC<{
  accountId: string;
  /** What stands before the link where it is drawn, and not where it is not: a separator on a line of facts. */
  before?: React.ReactNode;
}> = ({ accountId, before }) => {
  const t = useT();
  const { data } = useQuery<WhoWritesOverview>({
    queryKey: ['who-writes'],
    queryFn: fetchWhoWritesOverview,
    retry: false,
    staleTime: 60_000,
  });
  if (!data?.enabled) return null;
  const to = whereItsListIs(data, accountId);
  if (to === null) return null;
  return (
    <>
      {before}
      <Link data-who-writes-account={accountId} className="text-blue-700 underline" to={to}>
        {t('whoWrites.account.entry')}
      </Link>
    </>
  );
};

/** Where the list of an account's mailbox is for this reader, or null where there is none to offer. */
function whereItsListIs(overview: WhoWritesOverview, accountId: string): string | null {
  // In a migration of the reader's own: the list is that migration's, never a second one.
  const inMigrations = overview.mailboxes.filter((mailbox) => mailbox.accountId === accountId);
  if (inMigrations.length === 1) return whoWritesPath(inMigrations[0]!.mappingId);
  if (inMigrations.length > 1) return WHO_WRITES_PATH;
  return overview.accounts.some((offered) => offered.accountId === accountId) ? whoWritesAccountPath(accountId) : null;
}

export const WhoWritesEntry: React.FC<{
  /** The migrations this place is about: a person's, or the one being finished. */
  mappingIds: ReadonlyArray<string>;
  /** A card of its own (a person's page), or lines inside a step (Finish). */
  as?: 'card' | 'lines';
  /** The card's heading: a person's page has `h2` sections, a migration's page `h3`. */
  level?: 2 | 3;
}> = ({ mappingIds, as = 'card', level = 2 }) => {
  const t = useT();
  const { data } = useQuery<WhoWritesOverview>({
    queryKey: ['who-writes'],
    queryFn: fetchWhoWritesOverview,
    retry: false,
    staleTime: 60_000,
  });
  if (!data?.enabled) return null;
  const mailboxes = data.mailboxes.filter((mailbox) => mappingIds.includes(mailbox.mappingId));
  if (mailboxes.length === 0) return null;
  const links = (
    <ul className="mt-2 space-y-1">
      {mailboxes.map((mailbox) => (
        <li key={mailbox.mappingId}>
          <Link className="text-sm text-blue-700 underline" to={whoWritesPath(mailbox.mappingId)}>
            {t('whoWrites.heading', { address: mailbox.mailbox })}
          </Link>
        </li>
      ))}
    </ul>
  );
  if (as === 'lines') {
    return (
      <div className="mt-2">
        <p className="text-gray-800">
          {t('whoWrites.entry.text')} {t('whoWrites.entry.when')}
        </p>
        {links}
      </div>
    );
  }
  return (
    <section aria-labelledby="who-writes" className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6">
      {level === 3 ? (
        <h3 id="who-writes" className="text-base font-semibold text-gray-900">
          {t('whoWrites.name')}
        </h3>
      ) : (
        <h2 id="who-writes" className="text-lg font-semibold text-gray-900">
          {t('whoWrites.name')}
        </h2>
      )}
      <p className="mt-1 text-sm text-gray-600">
        {t('whoWrites.entry.text')} {t('whoWrites.entry.when')}
      </p>
      {links}
    </section>
  );
};
