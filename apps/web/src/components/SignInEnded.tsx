// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A SIGN-IN THAT ENDED, SAID ONCE UNDER A MIGRATION (workplan 0189 T2, F15):
 * what happened, that nothing is lost, and where it is mended, in amber. Drawn
 * where a data type's chip says *Needs you* (`chipOf`), on a person's card on
 * Migrations and on their page.
 *
 * | what the accounts list says (`endedSignInOf`) | the sentences | the link |
 * |---|---|---|
 * | it ended at a Google account the member connected | *Google ended the sign-in…* *Reconnect and it carries on…* | *Reconnect*, to Accounts, where that account's button says the same |
 * | it ended at an account its person signed in to | the first, then *{name} signed in… Make {name} a new link.* | to that person's page, where a link is made |
 * | anything else | *The sign-in to an account of this migration no longer works…* *Accounts shows which…* | *Open Accounts* |
 *
 * THE ACCOUNTS ARE READ ONLY HERE, so only by a page that shows a migration
 * whose sign-in ended. Nothing is drawn until they are, so the sentence never
 * changes under the reader. A read that failed says the last row, which is true
 * of every case.
 *
 * SELF-HOSTED HAS NO ACCOUNTS PAGE (`Layout.tsx`): its accounts are in a
 * mapping file. It says what happened and names no page.
 */
import React from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { connectionsApi } from '../services/mapping-service.ts';
import { endedSignInOf } from '../services/ended-account-sign-in.ts';
import { isSelfHost } from '../services/edition.ts';
import { useT } from '../i18n/index.tsx';

const LINK = 'font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900';

/** The card on a person's page that makes their link (`Person.tsx`), as an address names it. */
export const FOR_THEM_ANCHOR = 'for-them';

/** Where a new link for this person is made. */
export const theirLinkPage = (personId: string): string => `/people/${encodeURIComponent(personId)}#${FOR_THEM_ANCHOR}`;

export const SignInEnded: React.FC<{ mappingId: string; className?: string }> = ({ mappingId, className }) => {
  const t = useT();
  const selfHost = isSelfHost();
  const accounts = useQuery({ queryKey: ['connections'], queryFn: connectionsApi.list, enabled: !selfHost });
  if (!selfHost && accounts.isLoading) return null;
  const { byGoogle, mends } = endedSignInOf(mappingId, accounts.data);
  // A card on Migrations opens its migration wherever it is pressed: a link
  // inside it goes its own way, as the migration's name does.
  const own = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <p
      data-sign-in-ended={selfHost ? 'unknown' : mends.by}
      data-tone="amber"
      className={['text-amber-900', className].filter(Boolean).join(' ')}
    >
      {t(byGoogle ? 'people.signIn.endedByGoogle' : 'people.signIn.ended')} {t('people.signIn.nothingLost')}
      {selfHost ? null : mends.by === 'person' ? (
        <>
          {' '}
          {t('people.signIn.newLink', { name: mends.name })}{' '}
          <Link to={theirLinkPage(mends.personId)} onClick={own} className={LINK}>
            {t('people.signIn.toTheirLink', { name: mends.name })}
          </Link>
        </>
      ) : mends.by === 'member' && byGoogle ? (
        <>
          {' '}
          {t('people.signIn.reconnect')}{' '}
          <Link to="/connections" onClick={own} className={LINK}>
            {t('connections.reconnect')}
          </Link>
        </>
      ) : (
        <>
          {' '}
          {t('people.signIn.onAccounts')}{' '}
          <Link to="/connections" onClick={own} className={LINK}>
            {t('failure.openAccounts')}
          </Link>
        </>
      )}
    </p>
  );
};
