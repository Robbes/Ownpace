// Copyright 2026 The Ownpace authors (Apache-2.0)

import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { addressFromRegistrationLink } from '@openmig/shared';
import { useAuthStore } from '../stores/auth-store.ts';
import { useLocale } from '../i18n/index.tsx';
import { LOCALES, type Locale } from '../i18n/strings.ts';
import { beginSignIn, oidcConfig } from '../services/oidc.ts';
import { fetchAuthMode, type AuthMode } from '../services/auth-mode.ts';
import { endSession, fetchMe, startSession } from '../services/session.ts';
import { rememberSignIn } from '../services/acceptance.ts';
import { serverMessage } from '../services/api.ts';
import { aPageWasAskedFor, belongedNowhere, pageToReturnTo, signInHasEnded } from '../services/sign-in-ended.ts';
import StatusLink from '../components/StatusLink.tsx';
import AccessibilityLink from '../components/AccessibilityLink.tsx';
import BuildStamp from '../components/BuildStamp.tsx';
import AlphaNote from '../components/AlphaNote.tsx';
import SupportLine from '../components/SupportLine.tsx';
import SiteMark from '../components/SiteMark.tsx';
import BackToSite from '../components/BackToSite.tsx';
import LanguageSwitch from '../components/LanguageSwitch.tsx';

interface TokenClaims {
  sub: string;
  email: string;
  tenantId: string;
  role: string;
  /** Seconds since epoch; optional — a token without exp never expires here. */
  exp?: number;
}

/**
 * Decode a JWT payload (no verification — the API verifies the signature on
 * every request). Returns the tenant/user claims the app needs, or null if the
 * token is malformed or missing required claims.
 */
export function decodeTokenClaims(token: string): TokenClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '='));
    const claims = JSON.parse(json) as Partial<TokenClaims>;
    if (!claims.sub || !claims.email || !claims.tenantId || !claims.role) return null;
    return claims as TokenClaims;
  } catch {
    return null;
  }
}

/**
 * Managed-edition sign-in (ADR-0042).
 *
 * **This was a textarea.** The whole of sign-in was: the owner runs
 * `seed-managed.sh`, emails somebody a JWT that expires in seven days, and they
 * paste it in here. That is now the fallback rather than the flow — when an
 * issuer is configured, this is a button that starts authorization-code + PKCE
 * against it.
 *
 * THE PASTE BOX STAYS, and is not vestigial. A deployment that has not run the
 * identity setup script yet has no issuer, and taking away the only way in
 * before the replacement is configured would strand it. So the page renders
 * whichever is actually available — an empty screen with no explanation is the
 * worst version of this.
 *
 * But it stays FOLDED AWAY once there is a provider, behind a disclosure and
 * under its own label. Two buttons both reading "Sign in", one starting the
 * real flow and one submitting a pasted token, is a coin toss rather than a
 * choice — and a token field on the front page of a product about custody is
 * the wrong first impression besides.
 *
 * Either way the token is stored and sent as `Authorization: Bearer` on every
 * API call, where it is signature-verified server-side.
 *
 * **In the reader's language** (the UX sweep, 2026-10-17). The grant and
 * invitation mails link here with `?locale=` and the mail's language, so a
 * Dutch tester whose browser is set to English reads this page in Dutch; and
 * the page has the language switch the request page and the guides have, for
 * whoever arrives another way. The choice is the stored one, so the pages
 * after sign-in follow it. The title is the page's `<h1>` inside its `<main>`,
 * and the browser's tab says it too.
 *
 * **Opened from the grant mail, it offers registration first** (0095 T6; the
 * owner, 2026-10-29: they had typed their address on the request form and
 * then again at the sign-in service). The mail's link ends in `#register=`
 * and the address it was granted to; see the block above the buttons. The
 * invitation mail has the same link since 2026-12-23.
 */
const Login: React.FC = () => {
  const { t, locale, setLocale } = useLocale();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  /**
   * `?locale=`, as `PublicDocs` and `RequestAccess` take it: matched against
   * the list, so an unknown value is ignored; once, on arrival, and before the
   * first paint, so the page is not drawn in the other language first.
   */
  React.useLayoutEffect(() => {
    const asked = search.get('locale');
    const known = LOCALES.find((l): l is Locale => l === asked);
    if (known && known !== locale) setLocale(known);
  }, []);
  // The tab's name goes back to what it was when this page leaves, so the
  // next screen is not called after this one. Its own effect, run once: a
  // language switch renames the tab and must not bring the old name back.
  React.useEffect(() => {
    const before = document.title;
    return () => {
      document.title = before;
    };
  }, []);
  // The tab's name; the title already names Ownpace.
  React.useEffect(() => {
    document.title = t('login.title');
  }, [locale, t]);
  const loginToStore = useAuthStore((s) => s.login);
  const [token, setToken] = useState('');
  // Two paths, two errors. One shared `error` put the same sentence under both
  // buttons — and two elements with role="alert" for one failure is a screen
  // reader saying it twice.
  const [oidcError, setOidcError] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);
  // Which button is on its way to the issuer, so only that one says so.
  const [redirecting, setRedirecting] = useState<'signIn' | 'create' | null>(null);
  /** The line under *Sign in* that says where the press goes, which the button points at. */
  const leavesId = React.useId();
  const [verifying, setVerifying] = useState(false);
  // Read once, on arrival: whether they are here because their sign-in ended,
  // because their account belongs to no organisation here, or because they
  // opened a page of the app while nobody was signed in (0189, F32).
  const [why] = useState<'login.ended' | 'login.nowhere' | 'login.asked' | null>(() =>
    signInHasEnded() ? 'login.ended' : belongedNowhere() ? 'login.nowhere' : aPageWasAskedFor() ? 'login.asked' : null,
  );

  // Read once at render: this is a build-time value, and a page that could
  // change its mind about whether authentication exists would not be a
  // boundary (the reasoning `services/edition.ts` gives for the same choice).
  //
  // IT IS NO LONGER WHAT DECIDES WHAT IS OFFERED. It says what this BUILD can
  // start — an authorization-code flow needs an issuer and a client id, and
  // only the bundle has them. What the API will ACCEPT is a different question
  // with a different answer, asked below.
  const issuer = oidcConfig();

  /**
   * THE ADDRESS THE GRANT MAIL'S LINK CARRIES, or null (0095 T6).
   *
   * Read from the fragment, which no request carries, so it reaches neither
   * the API nor any server's log; and this page never sends it to the API
   * either, so it cannot be used to learn whether an address was granted.
   * Anything that is not an address gives null and today's page.
   *
   * The fragment stays in the address bar: clearing it would take the button
   * away on a reload or a Back. It leaves the browser only when somebody
   * presses "Create your account", as the issuer's `login_hint`.
   *
   * A BUTTON, NOT A REDIRECT: a mail scanner that runs scripts would otherwise
   * start registrations, and somebody who already has an account gets the
   * choice. Guarded by a-grant-link-that-opens-registration.unit.test.tsx.
   */
  const { hash } = useLocation();
  const registerAs = React.useMemo(() => addressFromRegistrationLink(hash), [hash]);

  /**
   * WHAT THIS DEPLOYMENT WILL ACCEPT, ASKED RATHER THAN ASSUMED (0102 T1).
   *
   * `null` while the answer is outstanding, and nothing is rendered in that
   * window on purpose: a page that shows the paste box and then removes it has
   * offered a way in that was never there, which is the flicker this whole task
   * is about.
   *
   * A FAILURE IS NOT A FALLBACK. If the API cannot be asked, the page says so
   * and offers neither — because on a managed stack the box is refused anyway,
   * so falling back to it would invent a way in rather than provide one. And
   * an API that cannot answer this is an API that cannot verify a token either.
   */
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [modeError, setModeError] = useState<string | null>(null);

  useEffect(() => {
    // Guarded against a resolution after unmount: React 18's StrictMode mounts
    // this twice in development, and setting state on the dead one is a warning
    // in the console of the page somebody is debugging.
    let cancelled = false;
    void fetchAuthMode()
      .then((mode) => {
        if (!cancelled) setAuthMode(mode);
      })
      .catch((err: unknown) => {
        if (!cancelled) setModeError(serverMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // BACK FROM THE ISSUER can bring this page back from the browser's
  // back/forward cache with its state as it was when it left: the button
  // pressed still saying it is on its way, and both held. Neither leaves
  // again until a reload. So a page shown again from that cache lets go of
  // them (0095 T6's review: the issuer's "how do you want to register" page
  // is where somebody changes their mind).
  useEffect(() => {
    const shownAgain = (event: PageTransitionEvent) => {
      if (event.persisted) setRedirecting(null);
    };
    window.addEventListener('pageshow', shownAgain);
    return () => window.removeEventListener('pageshow', shownAgain);
  }, []);

  /**
   * With an address, registration at the issuer with it filled in. Without
   * one, plain sign-in. Both in this page's language (workplan 0189 T18, small
   * finding h): a plain sign-in passed none, so somebody who chose Dutch here
   * read the sign-in page in their browser's language.
   */
  const startSignIn = (as?: string) => {
    setOidcError(null);
    setRedirecting(as === undefined ? 'signIn' : 'create');
    const leaving =
      as === undefined
        ? beginSignIn(undefined, { uiLocales: locale })
        : beginSignIn(undefined, { create: true, loginHint: as, uiLocales: locale });
    void leaving.catch((err: unknown) => {
      setRedirecting(null);
      // What went wrong and what to do, from the dictionary (`oidc.ts`).
      setOidcError(serverMessage(err));
    });
  };

  /**
   * ASK THE SERVER BEFORE DECLARING A SESSION.
   *
   * The two checks below are worth keeping and were never enough. Decoding a
   * JWT says how it is SHAPED; only the API can say whether it will accept it,
   * and on a stack with an issuer configured the answer for a pasted seed token
   * is always no. `selectAuthMode` puts the API in managed mode the moment
   * `JWT_ISSUER` is set, and managed mode verifies against the provider's JWKS
   * and never falls back to `JWT_SECRET` — deliberately, so a lingering secret
   * cannot silently downgrade verification. A seed token is signed with that
   * secret. It is well-formed, unexpired, and unusable.
   *
   * This path used to log in on the strength of the decode alone, navigate to
   * the dashboard, and let the first real request discover the truth — where a
   * 401 sent the browser back here with nothing written on it. Reported from
   * the live test host on 2026-08-25: "with a valid seed, i see it fast
   * flashing and back at the login". The comment above the expiry check
   * describes that same bounce, for the one cause that CAN be seen client-side;
   * this is the rest of it.
   *
   * `fetchMe` also makes this path obey ADR-0042 like the other one: who
   * somebody is comes from `GET /api/me`, not from claims this decoder read.
   * Reading `tenantId` and `role` off the token was the pre-ADR-0042 design,
   * left behind here when the OIDC path replaced it.
   */
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setTokenError(null);

    const pasted = token.trim();
    const claims = decodeTokenClaims(pasted);
    if (!claims) {
      setTokenError(t('login.invalidToken'));
      return;
    }
    // Say "expired" at paste time (release-readiness, 2026-08-10): an expired
    // token used to "log in" here and then 401 on the first real call — the
    // user saw a dashboard flash and a bounce back to this screen, with no
    // sentence naming the actual problem. exp is seconds since epoch.
    if (typeof claims.exp === 'number' && claims.exp * 1000 <= Date.now()) {
      setTokenError(t('login.expiredToken'));
      return;
    }

    setVerifying(true);
    void (async () => {
      try {
        // Handed to the API once, which keeps it in a cookie no script reads
        // (workplan 0158 T2). Both calls go through `signInClient`, so a
        // refusal REJECTS here instead of redirecting to this very page.
        await startSession(pasted);
        const me = await fetchMe();
        if (me.tenants.length === 0 && me.operator !== true) {
          // The same state AuthCallback names, reached the same way. Routing
          // for invitations is deliberately not duplicated here: an invitation
          // binds on a verified email from the provider, which is not something
          // a pasted seed token carries. Not signed in, so no cookie stays.
          void endSession();
          setTokenError(t('login.noOrganisation'));
          return;
        }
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
        // THE SAME LANDING AuthCallback CHOOSES, and for the same reason: a
        // platform operator belongs to no organisation by design, so the
        // landing page's first request 403s. This door was left sending them
        // there — the refusal above only covers a NON-operator with no
        // organisation — so the one person who can answer the queue reached it
        // by being thrown out of a screen that was never theirs.
        // Unless their sign-in ended on a page of theirs, or they asked for a
        // page while nobody was signed in: then to that page.
        void navigate(pageToReturnTo(me.userId) ?? (me.tenants.length === 0 ? '/access-requests' : '/mappings'));
      } catch (err: unknown) {
        // A cookie the hand-over may already have set must not outlive a
        // sign-in the screen refused (workplan 0158 T2).
        void endSession();
        // The API's own sentence — "Invalid token" and "Token expired" are
        // different problems with different remedies, and on a stack with an
        // issuer the answer names the real one.
        setTokenError(serverMessage(err));
      } finally {
        setVerifying(false);
      }
    })();
  };



  // Held as an element rather than duplicated, because it renders in two
  // places: on its own when there is no provider, and inside the disclosure
  // when there is.
  const tokenForm = (
    <form className="mt-8 space-y-6" onSubmit={handleLogin}>
      <div>
        <label htmlFor="token" className="block text-sm font-medium text-gray-700 mb-1">
          {t('login.tokenLabel')}
        </label>
        <textarea
          id="token"
          name="token"
          required
          rows={4}
          value={token}
          onChange={(e) => setToken(e.target.value)}
          className="appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-2 focus:ring-site-teal focus:border-site-teal sm:text-sm font-mono"
          placeholder="eyJhbGciOi..." // i18n-exempt: a token's opening characters, not words
        />
      </div>

      {tokenError && (
        <p role="alert" className="text-sm text-red-600">
          {tokenError}
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={verifying}
          className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-site-teal hover:bg-site-teal/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-site-teal disabled:opacity-50"
        >
          {verifying ? t('login.verifying') : t('login.submit')}
        </button>
      </div>

      <div className="text-center text-sm text-gray-600">
        <p>
          {t('login.help.pre')} (<code>./deploy/compose/seed-managed.sh</code>). {t('login.help.post')}
        </p>
      </div>
    </form>
  );

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <main className="max-w-md w-full space-y-8">
        <div>
          {/* The site's look, and the way back to it (workplan 0152 T9): a
              visitor arrives here from the site's Sign in. The language
              switch beside it, as on the guides (`PublicDocs`). */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <BackToSite />
            <LanguageSwitch />
          </div>
          <div className="mt-6 flex justify-center">
            <SiteMark className="w-16 h-16" />
          </div>
          <h1 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
            {t('login.title')}
          </h1>
          <p className="mt-2 text-center text-sm text-gray-600">{t('login.tagline')}</p>
        </div>

        {/* Why they are here, when they did not ask to be (2026-12-23). A
            status: they are on this page to read it, and nothing failed. */}
        {why && (
          <p role="status" className="rounded border border-gray-300 bg-white p-3 text-center text-sm text-gray-900">
            {t(why)}
          </p>
        )}

        {/* The alpha note (workplan 0131 T1), under the title and outside the
            auth-mode branches below: it is there while the page is still
            asking what the API accepts, and when the API cannot be asked. */}
        <AlphaNote />

        {modeError !== null ? (
          <p role="alert" className="mt-8 text-sm text-red-600">
            {t('login.modeUnavailable')} {modeError}
          </p>
        ) : authMode === null ? (
          <p className="mt-8 text-center text-sm text-gray-500">{t('login.checking')}</p>
        ) : (
          <>
            {issuer && (
              <div className="mt-8 space-y-3">
                {/* THE GRANT MAIL'S LINK (0095 T6): registration first, with
                    the address it carries, and sign-in as the second choice
                    for somebody who already has an account. Behind the same
                    gate as the request link below, for the same reason: only
                    where the API has an issuer does a verified address bind
                    anybody to anything. */}
                {registerAs !== null && !authMode.acceptsSeedToken && (
                  <>
                    <button
                      type="button"
                      onClick={() => startSignIn(registerAs)}
                      disabled={redirecting !== null}
                      className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-site-teal hover:bg-site-teal/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-site-teal disabled:opacity-50"
                    >
                      {redirecting === 'create'
                        ? t('login.createAccount.redirecting')
                        : t('login.createAccount')}
                    </button>
                    <p className="text-center text-sm text-gray-600">
                      {t('login.createAccount.as', { email: registerAs })}
                    </p>
                    <p className="pt-3 text-center text-sm text-gray-600">{t('login.haveAccount')}</p>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => startSignIn()}
                  disabled={redirecting !== null}
                  aria-describedby={leavesId}
                  className={
                    registerAs !== null && !authMode.acceptsSeedToken
                      ? 'group relative w-full flex justify-center py-2 px-4 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-site-teal disabled:opacity-50'
                      : 'group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-site-teal hover:bg-site-teal/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-site-teal disabled:opacity-50'
                  }
                >
                  {redirecting === 'signIn' ? t('login.redirecting') : t('login.withProvider')}
                </button>
                {/* WHERE THE PRESS GOES (workplan 0189 T18, small finding h).
                    The sign-in is on another address, and the button did not
                    say that the person leaves this page and comes back. */}
                <p id={leavesId} className="text-center text-sm text-gray-600">
                  {t('login.withProvider.leaves')}
                </p>
                {oidcError !== null && (
                  <p role="alert" className="text-sm text-red-600">
                    {oidcError}
                  </p>
                )}
                {/* A DOOR FOR SOMEBODY WITHOUT AN ACCOUNT (workplan 0144 T7).
                    Before this, the only way from the app to the request page
                    was the callback page, after a sign-in that worked and found
                    no organisation. It carries the reader's language, which the
                    request page reads, so the request and its answer are in it.
                    Only here, under the button: a granted request is taken up
                    at the first sign-in only when the issuer verified the
                    address (`claimRequestedMembership`), so a stack without an
                    issuer has nowhere to lead. That is the API's issuer, not
                    the bundle's: `acceptsSeedToken: false` is the API saying it
                    has one, the same reading as `login.providerNotBuilt` below.
                    Where the bundle has an issuer and the API has none, the
                    button is drawn and nothing verifies what the issuer says
                    about the address, so there is no link. And only on managed,
                    by the route table: `/login` and `/request-access` are both
                    `ManagedOnly` in AppRoutes.
                    Guarded by a-door-from-the-sign-in-page.unit.test.tsx.
                    Not under the buttons of a link that carries an address:
                    that person was let in, or invited (0095 T6). */}
                {!authMode.acceptsSeedToken && registerAs === null && (
                  <p className="text-center text-sm">
                    <Link
                      to={`/request-access?locale=${locale}`}
                      className="text-site-teal hover:underline"
                    >
                      {t('login.requestAccess')}
                    </Link>
                  </p>
                )}
              </div>
            )}

            {/* THE STATE #562 LEFT BEHIND, NAMED. The API is in managed mode —
                so a seed token is refused — and this build was never given the
                issuer's address, so there is no button either. Falling back to
                the box here would offer a credential this API will not take;
                an empty screen would say nothing at all. */}
            {!authMode.acceptsSeedToken && !issuer && (
              <p role="alert" className="mt-8 text-sm text-red-600">
                {t('login.providerNotBuilt')}
              </p>
            )}

            {/* THE BOX APPEARS ONLY WHERE THE API WILL TAKE WHAT IT HOLDS. It
                used to appear whenever the BUNDLE had no issuer, which is a
                different question with a different answer — and on a stack
                where they disagreed it accepted a token, signed somebody in,
                and bounced them straight back here. */}
            {authMode.acceptsSeedToken &&
              (issuer ? (
                <details className="mt-6">
                  <summary className="cursor-pointer text-sm text-gray-500 hover:text-gray-700">
                    {t('login.pasteToggle')}
                  </summary>
                  <p className="mt-2 text-xs text-gray-500">{t('login.pasteFallback')}</p>
                  {tokenForm}
                </details>
              ) : (
                tokenForm
              ))}
          </>
        )}

        {/* Outside `Layout`, so the sidebar's stamp never reaches this page —
            and this is a page somebody sees BEFORE they are inside the app,
            which makes it where "what build is this?" gets asked most. See
            components/BuildStamp.tsx. */}
        {/* The status link belongs HERE above all: somebody who cannot sign
            in is the person asking "is it me or is it them". */}
        {/* And a person to write to (workplan 0144 T6 (a)), when the
            deployment names one. Outside the auth-mode branches above, so it
            is there while the page asks the API and when the API cannot be
            asked, which is when nobody can sign in. */}
        <div className="text-center space-y-2">
          <SupportLine />
          <div>
            <StatusLink />
          </div>
          {/* Where to read how far the app is accessible, and report a
              barrier (workplan 0145 T9 (b)). */}
          <div>
            <AccessibilityLink className="text-sm text-gray-600 underline hover:text-gray-800" />
          </div>
          <BuildStamp />
        </div>
      </main>
    </div>
  );
};

export default Login;
