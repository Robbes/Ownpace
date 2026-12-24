// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * SOMEBODY ELSE HAS SIGNED IN, IN ANOTHER TAB (workplan 0099, 2026-12-24).
 *
 * Families share a computer, and every tab of a browser sends the one session
 * cookie. A page one person left open went on after another had signed in: it
 * showed the first one's migrations, and whatever was pressed on it was the
 * second one's doing. The API refuses such a page (`whose-page.ts`), and this
 * stands in its place. It says who this browser is signed in as now, and gives
 * the two ways on: as them, or as the person the page was opened by.
 *
 * Around every signed-in page, the invitation's too (`ProtectedRoute`). The
 * appliance has no accounts, so there it is not asked.
 *
 * ## Before the first refusal
 *
 * A sign-in leaves who it was in the browser's storage, which its tabs share
 * (`last-signed-in.ts`), and the browser tells the other tabs of a change. It
 * tells a tab that sleeps nothing, as one in the background of a phone does, so
 * the storage is read again when the tab is looked at. Where it says nothing,
 * because the browser refuses storage or because the other sign-in is not
 * finished yet, the API's refusal brings this up, without a name; and the way
 * on as somebody nobody can name is not offered.
 *
 * ## The page is taken away, not hidden
 *
 * It belongs to somebody who is not signed in here any more. Once they are
 * again, in whichever tab, the page is there again, read afresh.
 *
 * ## Signed out in another tab
 *
 * Then this tab is signed out as well, and goes to the sign-in page. It kept
 * their page on the screen until its next request was refused, on a computer
 * they had just signed out of. The page is kept for them (`sign-in-ended.ts`).
 */

import React from 'react';
import { Users } from 'lucide-react';
import { useT } from '../i18n/index.tsx';
import { isSelfHost } from '../services/edition.ts';
import { onUnauthorized } from '../services/api.ts';
import { onSomebodyElse } from '../services/whose-page.ts';
import { useAuthStore } from '../stores/auth-store.ts';
import { KEPT_SIGN_IN, lastSignedIn } from '../stores/last-signed-in.ts';
import { useSignInAgain } from './SignOut.tsx';
import LanguageSwitch from './LanguageSwitch.tsx';
import SupportLine from './SupportLine.tsx';
import BuildStamp from './BuildStamp.tsx';

/** Whoever this browser is signed in as in the place of the page's own person; null for an address not known. */
interface Other {
  readonly email: string | null;
}

/** Somebody else than `mine` whom the browser's storage names, or null. */
function otherThan(mine: string | undefined): Other | null {
  const last = lastSignedIn();
  return last && mine !== undefined && last.id !== mine ? { email: last.email } : null;
}

const SomebodyElse: React.FC<{ readonly children: React.ReactNode }> = ({ children }) => {
  const selfhost = isSelfHost();
  const mine = useAuthStore((s) => s.user?.id);
  const [other, setOther] = React.useState<Other | null>(() => (selfhost ? null : otherThan(mine)));

  React.useEffect(() => {
    if (selfhost) return undefined;
    const look = (): void => {
      if (lastSignedIn() === null) onUnauthorized();
      else setOther(otherThan(mine));
    };
    const changed = (e: StorageEvent): void => {
      // `null` is the whole storage, cleared.
      if (e.key === KEPT_SIGN_IN || e.key === null) look();
    };
    const seen = (): void => {
      if (document.visibilityState === 'visible') look();
    };
    window.addEventListener('storage', changed);
    document.addEventListener('visibilitychange', seen);
    // A page the browser kept whole, and puts back at *Back*.
    window.addEventListener('pageshow', look);
    const stop = onSomebodyElse(() => setOther(otherThan(mine) ?? { email: null }));
    return () => {
      window.removeEventListener('storage', changed);
      document.removeEventListener('visibilitychange', seen);
      window.removeEventListener('pageshow', look);
      stop();
    };
  }, [selfhost, mine]);

  return other === null ? <>{children}</> : <InTheirPlace other={other.email} />;
};

/** What stands in the place of the page. */
const InTheirPlace: React.FC<{ readonly other: string | null }> = ({ other }) => {
  const t = useT();
  const you = useAuthStore((s) => s.user?.email) ?? '';
  const signInAgain = useSignInAgain();
  const heading = React.useRef<HTMLHeadingElement>(null);
  const them = other ?? t('somebodyElse.somebody');

  // The page they were on is gone from under them, so focus moves to this
  // one's heading and a screen reader announces where they are.
  React.useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-8">
      <main className="max-w-lg w-full space-y-6">
        <LanguageSwitch className="justify-end" />
        <div className="flex items-start gap-3">
          <Users className="mt-1 w-6 h-6 shrink-0 text-gray-500" aria-hidden="true" />
          <div className="min-w-0 space-y-2">
            <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold text-gray-900 focus:outline-none">
              {t('somebodyElse.title')}
            </h1>
            <p className="break-words text-sm text-gray-700">{t('somebodyElse.now', { you, other: them })}</p>
          </div>
        </div>

        <div className="space-y-3">
          {other !== null && (
            // A link and not the router's: the whole app is loaded again, so
            // nothing of the page's person is left in it.
            <a
              href="/"
              className="block w-full break-words rounded-md bg-blue-600 px-4 py-3 text-center text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              {t('somebodyElse.goOn', { other })}
            </a>
          )}
          <button
            type="button"
            onClick={signInAgain}
            className="block w-full break-words rounded-md border border-gray-300 bg-white px-4 py-3 text-center text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            {t('somebodyElse.signIn', { you })}
          </button>
          <p className="break-words text-sm text-gray-600">{t('somebodyElse.signInHelp', { other: them })}</p>
        </div>

        <div className="text-center space-y-2">
          <SupportLine />
          <BuildStamp />
        </div>
      </main>
    </div>
  );
};

export default SomebodyElse;
