// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Where the issuer sends the browser back (ADR-0042).
 *
 * Three things happen here and the order matters: the code is exchanged (which
 * checks the state first — see `completeSignIn`), then `GET /api/me` answers
 * who this is and which organisation they may act on, and only then does a
 * session exist. A token alone is not a session: it proves who signed in, and
 * `tenant_member` decides what that means.
 *
 * It renders almost nothing on purpose. This is a redirect target somebody is
 * passing through, and the only states worth drawing are "working on it" and
 * "it did not work, here is what the service said".
 *
 * ## The one page here that stays is one to come back to (2026-12-23)
 *
 * Somebody in no organisation yet is told so here, and reloads the page to see
 * whether that changed, or comes *Back* to it from the request form. The answer
 * that was used stood in the address still, so each of them exchanged it a
 * second time: the page called a sign-in that had worked a failure, and signed
 * them out. So the address loses the answer once it is used, and this page
 * opened without one, by somebody who is signed in, asks who they are again.
 * Whoever was let in or invited meanwhile goes on from there.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { completeSignIn } from '../services/oidc.ts';
import { endSession, fetchMe, fetchMeSignedIn, startSession, type Me } from '../services/session.ts';
import { rememberSignIn } from '../services/acceptance.ts';
import { serverMessage } from '../services/api.ts';
import { requestAccessHref } from '../services/no-organisation.ts';
import { pageToReturnTo } from '../services/sign-in-ended.ts';
import { useAuthStore } from '../stores/auth-store.ts';
import { useT } from '../i18n/index.tsx';
import { Hint } from '../components/Hint.tsx';
import { useSignOut } from '../components/SignOut.tsx';
import SupportLine from '../components/SupportLine.tsx';

/** This page's own address, without the sign-in service's answer in it. */
const HERE = '/auth/callback';

/** Whether an address carries an answer of the sign-in service's: a code, or a refusal. */
const isAnAnswer = (search: string): boolean => {
  const params = new URLSearchParams(search);
  return ['code', 'error', 'state'].some((name) => params.has(name));
};

const AuthCallback: React.FC = () => {
  const t = useT();
  const navigate = useNavigate();
  const { search } = useLocation();
  const signOut = useSignOut();
  // Known or not: this page loaded again asks who it is itself, below.
  const signedIn = useAuthStore((s) => s.signIn !== null);
  const loginToStore = useAuthStore((s) => s.login);
  /** What went wrong, and at which of the two: a sign-in, or asking again who is signed in. */
  const [failure, setFailure] = useState<{ readonly at: 'signIn' | 'reading'; readonly text: string } | null>(null);
  /**
   * NOT an error, and it used to be drawn as one.
   *
   * A sign-in that completes and finds no membership is an ANSWER, and the
   * screen said "That sign-in did not complete" over it — on 2026-09-01, to
   * the owner, about his own working Google button. Its own state so it gets
   * its own heading, no `role="alert"`, and the way out (see
   * `services/no-organisation.ts` for why the app cannot say more than this).
   *
   * Holds the verified address, or null where the issuer asserted none.
   */
  const [noOrganisation, setNoOrganisation] = useState<{ email: string | null } | null>(null);

  // React 18's StrictMode mounts effects twice in development, and an
  // authorization code is single-use — the second exchange would fail and show
  // an error over a sign-in that actually worked.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    void (async () => {
      const reading = signedIn && !isAnAnswer(search);
      // Whether the token went to the API: from then on there may be a cookie
      // for a sign-in this screen goes on to call failed.
      let handedOver = false;
      try {
        let me: Me;
        if (reading) {
          me = await fetchMeSignedIn();
        } else {
          const token = await completeSignIn(search);
          // The ID token is handed to the API once, which keeps it in a cookie
          // no script reads (workplan 0158 T2); this page keeps nothing of it.
          handedOver = true;
          await startSession(token);
          me = await fetchMe();
        }

        // The sidebar shows `name` and `email`; `Login.tsx` derives the display
        // name from the local part, and this does the same so the two ways in
        // produce the same header. The subject is the fallback rather than the
        // default — it is an opaque id and reads as one.
        const email = me.email ?? me.userId;
        loginToStore(
          {
            id: me.userId,
            email,
            name: email.split('@')[0],
            // No organisation, so no role: nobody who may manage one.
            role: me.role ?? '',
          },
          me.tenantId ?? '',
          me.operator === true,
          me.tenants.length,
        );
        // Whether the texts wait to be accepted (0139 T3), for the page this
        // lands on, which would otherwise ask the same question again.
        rememberSignIn(me);

        // Where to land (Migrations, since the Dashboard went: 0153 T3 (b)),
        // and the two cases that are not Migrations.
        //
        // A PLATFORM OPERATOR belongs to no organisation by design (workplan
        // 0093 T6), so Migrations would 403 on its first request. The queue
        // is the screen they came for.
        //
        // Somebody in NO organisation and not an operator is either waiting on
        // a grant or holding an invitation that has not bound — an unverified
        // email, most likely. Sending them to a screen that cannot load is
        // the version of this that generates a support ticket; saying so is not.
        // An UNANSWERED INVITATION comes first, ahead of both cases below
        // (workplan 0099). It used to bind itself silently on this very
        // request, so there was nothing to route to; now it is a question, and
        // somebody holding one is neither lost nor stuck — they simply have not
        // been asked yet. Checked even when they already belong somewhere: an
        // invitation to a SECOND organisation is exactly the case the old
        // shortcut could not see.
        if ((me.invitations ?? []).length > 0) {
          void navigate('/invitations', { replace: true });
          return;
        }
        // BACK WHERE THEY WERE, when they are here because their sign-in ended
        // on a page of theirs (`sign-in-ended.ts`); after the invitation, which
        // is a question, and which goes there too once it is answered.
        const back = pageToReturnTo(me.userId);
        if (me.tenants.length === 0) {
          if (me.operator === true) {
            void navigate(back ?? '/access-requests', { replace: true });
            return;
          }
          setNoOrganisation({ email: me.email ?? null });
          // This page stays, and its answer is used: out of the address with it.
          if (search !== '') void navigate(HERE, { replace: true });
          return;
        }
        void navigate(back ?? '/mappings', { replace: true });
      } catch (err) {
        // A cookie the hand-over may already have set must not outlive a
        // sign-in the screen calls failed (workplan 0158 T2). And only that
        // one: a sign-in that never got to the API set none, and the browser's
        // own is not this page's to end.
        if (handedOver) void endSession();
        // Why, in the reader's language: "Sign-in failed" tells somebody
        // nothing they can act on. The API's own sentence, or a fault with its
        // reference; and what went wrong at the sign-in service, from the
        // dictionary (`oidc.ts`).
        setFailure({ at: reading ? 'reading' : 'signIn', text: serverMessage(err) });
      }
    })();
  }, [loginToStore, navigate, search, signedIn]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <main className="max-w-md w-full text-center space-y-4">
        {noOrganisation !== null ? (
          <>
            <h1 className="text-xl font-semibold text-gray-900">{t('login.noOrganisation')}</h1>
            {/* WHICH IDENTITY ARRIVED. A social button can sign somebody in as
                an account they did not mean to use, and a screen that names no
                address makes that invisible — which is exactly how an hour
                goes into wondering why the app cannot see you. */}
            {noOrganisation.email !== null && (
              <p className="text-sm text-gray-600">
                {t('login.noOrganisation.signedInAs', { email: noOrganisation.email })}
              </p>
            )}
            <Link
              to={requestAccessHref(noOrganisation.email)}
              className="inline-block rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              {t('login.noOrganisation.ask')}
            </Link>
            <Hint className="" text={t('login.noOrganisation.already')} why={t('login.noOrganisation.already.why')} />
            {/* THE WAY OUT, of the sign-in service too, as every signed-in
                screen has. Without it somebody who arrived as an account they
                did not mean to use came back here on every sign-in: the
                service still had them signed in. */}
            <button
              type="button"
              onClick={signOut}
              className="text-sm text-gray-600 underline hover:text-gray-900"
            >
              {t('nav.signOut')}
            </button>
            {/* A person to write to (workplan 0144 T6 (a)), when the
                deployment names one: here and under a failed sign-in below,
                and not while the page is still working. */}
            <SupportLine />
          </>
        ) : failure === null ? (
          <p className="text-sm text-gray-600">{t('login.callback.working')}</p>
        ) : (
          <>
            <h1 className="text-xl font-semibold text-gray-900">
              {t(failure.at === 'signIn' ? 'login.callback.failed' : 'acceptance.readFailed')}
            </h1>
            <p role="alert" className="text-sm text-red-600">
              {failure.text}
            </p>
            <button
              type="button"
              // A sign-in starts at the sign-in page; a reading starts here, again.
              onClick={() => void (failure.at === 'signIn' ? navigate('/login', { replace: true }) : navigate(0))}
              className="text-sm text-blue-600 hover:text-blue-500"
            >
              {t('login.callback.again')}
            </button>
            <SupportLine />
          </>
        )}
      </main>
    </div>
  );
};

export default AuthCallback;
