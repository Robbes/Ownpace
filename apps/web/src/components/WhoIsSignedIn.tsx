// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHO IS SIGNED IN, ASKED BEFORE A SIGNED-IN PAGE IS SHOWN (workplan 0189 T18,
 * F31; the owner, 2026-12-29: keep less).
 *
 * The browser's storage keeps that somebody signed in, and not who
 * (`last-signed-in.ts`). So a page loaded again asks the server, as the cookie
 * allows. Until that is answered nothing stands here but that it is asked: no
 * page, no sign-in page, and no guide in its public look, since each of them
 * may be the wrong one.
 *
 * Around the pages of whoever is signed in, and not around the rest: a link
 * somebody was sent, the sign-in and the request form ask nobody who they are.
 * Where no mark is kept nobody is signed in, and nothing is asked. The
 * appliance has no accounts.
 *
 * - **A sign-in that ended** goes to the sign-in page, as it does from every
 *   page (`onUnauthorized`).
 * - **An answer that cannot be read** is said, with a way to ask again. It is
 *   never taken for nobody (hard rule 9).
 * - **Another tab may sign somebody in or out meanwhile.** Then the answer is
 *   about a sign-in that is over, and the server is asked again.
 */
import React from 'react';
import { isSelfHost } from '../services/edition.ts';
import { onUnauthorized } from '../services/api.ts';
import { rememberSignIn } from '../services/acceptance.ts';
import { fetchMe } from '../services/session.ts';
import { useAuthStore } from '../stores/auth-store.ts';
import { lastSignedIn } from '../stores/last-signed-in.ts';
import { AccountAsked, AccountUnread } from './AccountFront.tsx';

/** Whether an error is the API's answer that nobody is signed in. */
export const isSignedOut = (error: unknown): boolean =>
  (error as { response?: { status?: number } }).response?.status === 401;

const WhoIsSignedIn: React.FC<{ readonly children: React.ReactNode }> = ({ children }) => {
  const mark = useAuthStore((s) => (s.isAuthenticated ? null : s.signIn));
  const itIs = useAuthStore((s) => s.itIs);
  const asking = mark !== null && !isSelfHost();
  const [failure, setFailure] = React.useState<{ readonly error: unknown } | null>(null);

  React.useEffect(() => {
    // `failure` stands until it is asked again, which clears it.
    if (!asking || mark === null || failure !== null) return undefined;
    let gone = false;
    const ask = async (): Promise<void> => {
      const of = lastSignedIn();
      if (of === null) return onUnauthorized();
      const me = await fetchMe();
      if (gone) return;
      if (lastSignedIn() !== of) return ask();
      // For the page this lands on, which would otherwise ask the same again.
      rememberSignIn(me);
      itIs(me, of || mark);
    };
    void ask().catch((error: unknown) => {
      if (gone) return;
      if (isSignedOut(error)) onUnauthorized();
      else setFailure({ error });
    });
    return () => {
      gone = true;
    };
  }, [asking, mark, failure, itIs]);

  if (!asking) return <>{children}</>;
  return failure === null ? <AccountAsked /> : <AccountUnread error={failure.error} onRetry={() => setFailure(null)} />;
};

export default WhoIsSignedIn;
