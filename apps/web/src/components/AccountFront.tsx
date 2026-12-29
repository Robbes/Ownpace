// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT STANDS IN FRONT OF A PAGE while the server is asked about the account
 * (`GET /api/me`), and when it did not answer. One screen for the three places
 * that ask before a page is shown: `AcceptanceGate`, whose screen it was,
 * `WhoIsSignedIn` and `SomebodyElse`.
 */
import React from 'react';
import { useT } from '../i18n/index.tsx';
import { acceptanceFailure } from '../services/acceptance.ts';
import { useSignOut } from './SignOut.tsx';
import SupportLine from './SupportLine.tsx';
import StatusLink from './StatusLink.tsx';
import BuildStamp from './BuildStamp.tsx';

/** The question is out. */
export const AccountAsked: React.FC = () => {
  const t = useT();
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <main>
        <p role="status" className="text-sm text-gray-600">
          {t('acceptance.checking')}
        </p>
      </main>
    </div>
  );
};

/** It was not answered: why, asking again, and the way out. */
export const AccountUnread: React.FC<{ readonly error: unknown; readonly onRetry: () => void }> = ({ error, onRetry }) => {
  const t = useT();
  const signOut = useSignOut();
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <main className="max-w-md w-full text-center space-y-4">
        <p role="alert" className="text-sm text-red-600">
          {t('acceptance.readFailed')} {acceptanceFailure(error, 'read', t)}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="text-sm text-blue-600 hover:text-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
        >
          {t('acceptance.retry')}
        </button>
        <button
          type="button"
          onClick={signOut}
          className="block mx-auto text-sm text-gray-700 underline hover:text-gray-900"
        >
          {t('nav.signOut')}
        </button>
        <SupportLine />
        <div>
          <StatusLink />
        </div>
        <BuildStamp />
      </main>
    </div>
  );
};
