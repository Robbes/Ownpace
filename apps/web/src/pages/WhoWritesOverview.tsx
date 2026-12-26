// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * SUBSCRIPTIONS/SERVICES: THE MAILBOXES A LIST CAN BE MADE FOR (ADR-0056;
 * workplan 0188 §6.5).
 *
 * The page behind the menu's entry, the same on both editions. It names each
 * mailbox the server offers (`GET /correspondents`): on managed the signed-in
 * member's own mailboxes that copy mail, on the appliance every one it is
 * configured with. For each: whether a yes was given, which is what the
 * server says of a mailbox here and not yet that a list was read, and the way
 * to its page (`WhoWrites`), where the yes is asked and the list is. Where no
 * list can be made for a mailbox any more (its 90 days are over), that is
 * said beside it in the yes's place; and under the heading, when a list can
 * be made at all (the owner, 2026-12-26: *"That should be made more clear"*).
 *
 * AND THE ACCOUNTS (0188 §12). Where the server offers them, the accounts
 * that are in no migration yet stand in the same list, each leading to its
 * own list's page, with whether the reader gave a yes for it. An account
 * another member made a list for is not among them: the server does not name
 * it.
 *
 * It holds no sender and no count: those are on a mailbox's own page, behind
 * its own yes. So this page reads nothing that needs one.
 *
 * THREE ANSWERS THAT ARE NOT A LIST, each said as what it is (hard rule 9):
 * the list is not switched on here; it is, and no mailbox here is the
 * reader's; the read failed, which is said in the shape the queues say a
 * failure in (`WhoWritesNotRead`). The menu's entry is drawn only when there is a
 * mailbox to offer, so the first two are for somebody who typed the address
 * or kept a bookmark. Where the list is not turned on, the page says that
 * sentence and nothing else of it: no description, and no guide.
 */

import React from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { GuideLink } from '../components/GuideLink.tsx';
import { whoWritesAccountPath, whoWritesPath } from '../components/WhoWritesEntry.tsx';
import { WhoWritesNotRead } from '../components/WhoWritesNotRead.tsx';
import { useT } from '../i18n/index.tsx';
import { fetchWhoWritesOverview, type WhoWritesOverview } from '../services/correspondent-service.ts';

const WhoWritesOverviewPage: React.FC = () => {
  const t = useT();
  const { data, error, isLoading } = useQuery<WhoWritesOverview>({
    // The key the menu's entry and a person's page ask under: one answer for all three.
    queryKey: ['who-writes'],
    queryFn: fetchWhoWritesOverview,
    retry: false,
    staleTime: 60_000,
  });
  const mailboxes = data?.enabled ? data.mailboxes : [];
  // The accounts in no migration yet that a list can be made from (0188 §12):
  // named only where the server offers them.
  const accounts = data?.enabled ? data.accounts : [];

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{t('whoWrites.name')}</h1>
        {data?.enabled && (
          // What it is for, and then when: two things, so two short paragraphs.
          <>
            <p className="mt-1 text-sm text-gray-600">{t('whoWrites.entry.text')}</p>
            <p className="mt-2 text-sm text-gray-600">
              {t(accounts.length > 0 ? 'whoWrites.entry.when.accounts' : 'whoWrites.entry.when')}
            </p>
          </>
        )}
      </div>

      {isLoading && (
        <div role="status" className="flex h-32 items-center justify-center">
          <div aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600"></div>
          <span className="sr-only">{t('common.loading')}</span>
        </div>
      )}
      {error != null && <WhoWritesNotRead error={error} className="" />}

      {data && !data.enabled && <p className="text-sm text-gray-800">{t('whoWrites.overview.off')}</p>}
      {data?.enabled && mailboxes.length === 0 && accounts.length === 0 && (
        <p className="text-sm text-gray-800">{t('whoWrites.overview.none')}</p>
      )}

      {mailboxes.length + accounts.length > 0 && (
        <ul className="space-y-2">
          {mailboxes.map((mailbox) => (
            <li
              key={mailbox.mappingId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white p-4"
            >
              <Link className="min-w-0 break-words text-sm font-medium text-blue-700 underline" to={whoWritesPath(mailbox.mappingId)}>
                {t('whoWrites.heading', { address: mailbox.mailbox })}
              </Link>
              {/* Why no list can be made any more comes first: beside it a yes changes nothing. */}
              <span className="text-xs text-gray-600">
                {t(
                  mailbox.cannotStart === 'term_over'
                    ? 'whoWrites.overview.termOver'
                    : mailbox.consented
                      ? 'whoWrites.overview.yes'
                      : 'whoWrites.overview.noYes',
                )}
              </span>
            </li>
          ))}
          {accounts.map((account) => (
            <li
              key={account.accountId}
              data-who-writes-account={account.accountId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white p-4"
            >
              <Link
                className="min-w-0 break-words text-sm font-medium text-blue-700 underline"
                to={whoWritesAccountPath(account.accountId)}
              >
                {t('whoWrites.heading', { address: account.mailbox })}
              </Link>
              <span className="text-xs text-gray-600">
                {t(account.consented ? 'whoWrites.overview.yes' : 'whoWrites.overview.noYes')}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* The way by hand: what no mailbox shows is in the guide (0188 T0). */}
      {data?.enabled && <GuideLink handle="new-address#make-the-list" className="block text-sm text-blue-700 hover:underline" />}
    </div>
  );
};

export default WhoWritesOverviewPage;
