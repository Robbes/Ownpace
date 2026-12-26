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
