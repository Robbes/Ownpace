// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The front door somebody can actually knock on (workplan 0093 T3).
 *
 * **Why this lives in the app and not on the website.** The obvious home for a
 * request form is `www.ownpace.eu`, and it cannot go there: the site is served
 * with `default-src 'none'; … form-action 'none'` (`www-nginx.conf`), which is
 * a deliberate hardening of a document that has no scripts and submits nowhere.
 * Putting a form on it would mean relaxing that CSP for every page. The app
 * already has JS, an API client and form plumbing, and the request page belongs
 * beside the sign-in page anyway — they are the same front door, one for people
 * who have an account and one for people who do not. So the site's call to
 * action becomes a LINK here, and its CSP does not move.
 *
 * Managed-only, like `/login`: an appliance has an owner who already has it.
 *
 * **What it keeps, said under the form** (workplan 0139 T4). The form stores
 * an address, a name, an organisation and a note in the person's own words
 * (managed migration 0002), so under the button it says why and for how long,
 * in privacy §9's terms (`access.privacy`), and links the privacy policy in
 * the reader's language. During the alpha it links the Alpha conditions
 * beside it: that is what the person is asking to join. Whether this bundle
 * runs the alpha is `isAlpha()`, the same answer the note above the form and
 * the acceptance screen use (0131 T1). The links open in a new tab, so a
 * half-typed request is still here afterwards (`LegalLinks`).
 *
 * **One field is not for people** (workplan 0093 T2d; the owner, 2026-10-04,
 * *"Honeypot now"*). See `TRAP_FIELD` below.
 *
 * **One page, in a language, that says why it waits** (the UX sweep,
 * 2026-10-17). The title is the page's `<h1>` inside its `<main>`, in the form
 * and once the request has gone, and the browser's tab names it. The form has
 * the language switch beside the way back to the site, as the sign-in page
 * has. And *Send request* stays pale until an address is typed, so it says so
 * under it, tied to it, as the wizard does (0145 T7 (a)).
 *
 * **A code has a door of its own** (workplan 0177 T1, §5). *I have a code* is
 * a link to it, `/code`, so that one place checks a code; this form takes
 * none, and its request still waits for the owner (0177 §17). An address
 * that still carries 0172's `?gift=1` lands on that door too. Its questions
 * are unchanged.
 */
import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import axios from 'axios';
import apiClient, { serverMessage } from '../services/api.ts';
import { useT, useLocale } from '../i18n/index.tsx';
import type { StringKey } from '../i18n/index.tsx';
import BuildStamp from '../components/BuildStamp.tsx';
import AlphaNote, { isAlpha } from '../components/AlphaNote.tsx';
import SupportLine from '../components/SupportLine.tsx';
import LegalLinks from '../components/LegalLinks.tsx';
import SiteMark from '../components/SiteMark.tsx';
import BackToSite from '../components/BackToSite.tsx';
import LanguageSwitch from '../components/LanguageSwitch.tsx';
import { answersSentence } from '../services/request-answers.ts';

/**
 * ADR-0014's four, by name only: Free, Small, Medium and Large (the owner
 * decided on 2026-11-24 that Extra large goes; past Large, a person talks to
 * us, and nothing here offers it).
 *
 * Deliberately NOT imported from `@openmig/managed`'s pricing: this is a text
 * field a person fills in as a guess, the server stores it verbatim without
 * validating it, and a build-time coupling to the price table would make a
 * rename of a tier a code change on both sides for no gain. The tier that gets
 * BILLED is derived from what actually runs (ADR-0014) and never from this.
 */
const TIERS = ['Free', 'Small', 'Medium', 'Large'] as const;

/** Each tier's name on the page, in its language (the owner's decisions of 2026-11-26). */
const TIER_NAME: Record<(typeof TIERS)[number], StringKey> = {
  Free: 'access.tier.free',
  Small: 'access.tier.small',
  Medium: 'access.tier.medium',
  Large: 'access.tier.large',
};

/**
 * THE TRAP (workplan 0093 T2d). A field a bot fills and a person never meets:
 * drawn off-screen (not `display: none`, which some bots skip), under
 * `aria-hidden`, out of the tab order, with autofill off. The API answers a
 * request that fills it as received and keeps nothing
 * (`apps/api/src/routes/access-requests.ts`, which names it the same).
 */
const TRAP_FIELD = 'website';

interface AccessRequestBody {
  email: string;
  name?: string;
  organisation?: string;
  note?: string;
  tier?: string;
  locale: string;
  [TRAP_FIELD]?: string;
}

/**
 * Whether the server refused what was filled in, rather than the request. Its
 * sentence is then the schema's English, summed up for a program
 * (`refuseInvalid` in the API, its issues as `details`).
 */
function refusedAField(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false;
  const body = err.response?.data as { details?: unknown } | null | undefined;
  return Array.isArray(body?.details);
}

/** What the press leaves in the browser's history for this address: that it was sent, and no more. */
const SENT = { requestSent: true } as const;

const RequestAccess: React.FC = () => {
  const t = useT();
  const { locale, setLocale } = useLocale();
  const [search] = useSearchParams();
  /**
   * `?locale=` rides on the site's Request access link (`site/build.mjs`
   * `orderHref`), so a visitor reading the Dutch site gets the Dutch form, and
   * the locale this form sends is the one their grant email is written in.
   * The switch beside the way back changes it afterwards. Matched against the
   * list like `?tier=`: an unknown value is ignored. Once, on arrival.
   */
  React.useEffect(() => {
    const asked = search.get('locale');
    if ((asked === 'en' || asked === 'nl') && asked !== locale) setLocale(asked);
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
  // The tab's name.
  React.useEffect(() => {
    document.title = `${t('access.title')} — Ownpace`;
  }, [locale, t]);
  /**
   * Pre-filled from `?email=` when somebody arrived from the dead end at the
   * end of a good sign-in — see `services/no-organisation.ts`.
   *
   * NOT matched against a list, the way `tier` below is, because there is no
   * list an address could be matched against. What makes that safe is that
   * this is a visible text field the person reads and edits before sending,
   * `type="email"` refuses an obvious non-address, and the server validates it
   * again on arrival. What it BUYS is more than a saved retype: it shows which
   * identity signed in, which a social button can get wrong silently.
   */
  const navigate = useNavigate();
  const location = useLocation();
  const here = { pathname: location.pathname, search: location.search };
  const sent = (location.state as { requestSent?: unknown } | null)?.requestSent === true;
  const [email, setEmail] = useState(() => search.get('email')?.trim() ?? '');
  const [name, setName] = useState('');
  const [organisation, setOrganisation] = useState('');
  /**
   * Arrives with the answers the site's estimate or a *Leaving…* page already
   * had (`?from=`, `?what=`, `?who=`; workplan 0152 T7 (a)), as one sentence
   * the person edits like anything else they type. Matched against lists, as
   * `?tier=` is, in `services/request-answers.ts`.
   */
  const [note, setNote] = useState(() => {
    const asked = search.get('locale');
    return answersSentence(search, asked === 'en' || asked === 'nl' ? asked : locale) ?? '';
  });
  /**
   * Pre-filled from `?tier=` when the visitor got here by clicking "Start with
   * Medium" on the pricing page — asking them the same question twice is how a
   * form loses somebody. Matched against the list rather than trusted: this
   * value is in a URL anybody can edit, and an unrecognised one simply leaves
   * the field on "not sure yet" rather than putting a stranger's text in a
   * select.
   */
  const [tier, setTier] = useState(() => {
    const asked = search.get('tier');
    return TIERS.find((name) => name.toLowerCase() === asked?.toLowerCase()) ?? '';
  });

  const send = useMutation({
    mutationFn: async (trap: string) => {
      const body: AccessRequestBody = { email: email.trim(), locale };
      // Sent only when filled: an empty string is not the same as "left blank",
      // and the column is nullable precisely so the difference survives.
      if (name.trim()) body.name = name.trim();
      if (organisation.trim()) body.organisation = organisation.trim();
      if (note.trim()) body.note = note.trim();
      if (tier) body.tier = tier;
      // The same rule for the trap, so a person's request is the one it was
      // before the trap existed.
      if (trap.trim()) body[TRAP_FIELD] = trap.trim();
      return (await apiClient.post('/access-requests', body)).data;
    },
    // That it was sent is kept with this address in the browser's history,
    // so a reload still says so. No address is kept: `SENT` is all of it.
    onSuccess: () => navigate(here, { replace: true, state: SENT }),
  });

  /** The form again, with what was typed still in it. */
  const again = () => {
    send.reset();
    void navigate(here, { replace: true, state: null });
  };

  // The heading of what happened takes the focus, so a screen reader starts
  // there, and the sentences under it are announced as they arrive.
  const sentHeading = React.useRef<HTMLHeadingElement>(null);
  React.useLayoutEffect(() => {
    if (sent) sentHeading.current?.focus();
  }, [sent]);

  const field =
    'appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 ' +
    'text-gray-900 rounded-md focus:outline-none focus:ring-2 focus:ring-site-teal focus:border-site-teal sm:text-sm';
  const label = 'block text-sm font-medium text-gray-700 mb-1';
  const hint = 'mt-1 text-xs text-gray-500';

  // 0172's way in with a code (`?gift=1`) is the door's now, in the page's language.
  if (search.get('gift') === '1') {
    const asked = search.get('locale');
    return <Navigate to={asked === 'en' || asked === 'nl' ? `/code?locale=${asked}` : '/code'} replace />;
  }

  if (sent) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4">
        <main className="max-w-md w-full text-center space-y-4">
          <div className="text-left">
            <BackToSite />
          </div>
          <div className="flex justify-center">
            <SiteMark className="w-12 h-12" />
          </div>
          <h1 ref={sentHeading} tabIndex={-1} className="text-2xl font-extrabold text-gray-900 focus:outline-none">
            {t('access.sent')}
          </h1>
          {/* WHAT A WAITING PERSON NEEDS (workplan 0189 T7, F4): where the
              answer goes, how long it can take, and what a yes brings. No
              address is repeated here: it was shown back above the button,
              where a mistake could still be mended. */}
          <div role="status" className="space-y-3 text-left text-base text-gray-800">
            <p>{t('access.sent.answer')}</p>
            <p>{t('access.sent.when')}</p>
          </div>
          <p className="text-left text-base text-gray-800">
            <span>{t('access.sent.wrong')}</span>{' '}
            <button
              type="button"
              onClick={again}
              className="text-site-teal underline hover:no-underline focus:outline-none focus:ring-2 focus:ring-site-teal rounded"
            >
              {t('access.sent.again')}
            </button>
          </p>
          {/* THE WELCOME LEAVES THIS ONE STATE (0189 T7; it stood here since
              0131 T1). Under *we have your request* it read as *you are in*,
              and nobody is in yet. What the note linked stays, to read while
              waiting: the Alpha conditions and the guide. */}
          {isAlpha() && (
            <p className="text-left text-sm text-gray-700">
              <span>{t('access.sent.meanwhile')}</span> <LegalLinks pages={['alpha']} guide />
            </p>
          )}
          <Link to="/login" className="inline-block text-sm text-site-teal hover:underline">
            {t('access.backToSignIn')}
          </Link>
          {/* A person to write to (workplan 0144 T6 (a)), here too: waiting
              for an answer is when somebody wonders whether the request
              arrived. */}
          <SupportLine />
        </main>
      </div>
    );
  }

  // Why the button is pale, while it is pale for that reason (0145 T7 (a)).
  const needsEmail = !send.isPending && email.trim() === '';

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <main className="max-w-md w-full space-y-8">
        <div>
          {/* The site's look, and the way back to it (workplan 0152 T9): a
              visitor arrives here from the site's Request access. The
              language switch beside it, as on the sign-in page. */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <BackToSite />
            <LanguageSwitch />
          </div>
          <div className="mt-6 flex justify-center">
            <SiteMark className="w-16 h-16" />
          </div>
          <h1 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
            {t('access.title')}
          </h1>
          <p className="mt-2 text-center text-sm text-gray-600">{t('access.intro')}</p>
        </div>

        {/* The alpha note (workplan 0131 T1), under the title: somebody asking
            to be let in is welcomed, and finds the Alpha conditions and the
            guide, before they ask. What the Alpha means reaches them in the
            grant mail and on the acceptance screen (the owner, 2026-10-04). */}
        <AlphaNote />

        <form
          className="mt-8 space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            // The trap is read from the form, not kept in state: a script
            // that writes the value straight into the page fires no change
            // event, and its value must still be sent.
            const trap = new FormData(e.currentTarget).get(TRAP_FIELD);
            send.mutate(typeof trap === 'string' ? trap : '');
          }}
        >
          <div>
            <label htmlFor="email" className={label}>
              {t('access.email')}
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={field}
            />
            <p className={hint}>{t('access.emailHint')}</p>
          </div>

          {/* The way to a code's own door (workplan 0177 §5): one place checks a code. */}
          <p>
            <Link to="/code" className="text-sm text-site-teal hover:underline">
              {t('access.gift.toggle')}
            </Link>
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="name" className={label}>
                {t('access.name')}{' '}
                <span className="font-normal text-gray-500">({t('access.optional')})</span>
              </label>
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={field}
              />
            </div>
            <div>
              <label htmlFor="organisation" className={label}>
                {t('access.organisation')}{' '}
                <span className="font-normal text-gray-500">({t('access.optional')})</span>
              </label>
              <input
                id="organisation"
                name="organisation"
                type="text"
                autoComplete="organization"
                value={organisation}
                onChange={(e) => setOrganisation(e.target.value)}
                className={field}
              />
            </div>
          </div>

          <div>
            <label htmlFor="note" className={label}>
              {t('access.note')}
            </label>
            <textarea
              id="note"
              name="note"
              rows={4}
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={field}
            />
            <p className={hint}>{t('access.noteHint')}</p>
          </div>

          <div>
            <label htmlFor="tier" className={label}>
              {t('access.tier')}{' '}
              <span className="font-normal text-gray-500">({t('access.optional')})</span>
            </label>
            <select
              id="tier"
              name="tier"
              value={tier}
              onChange={(e) => setTier(e.target.value)}
              className={field}
            >
              <option value="">{t('access.tierUnsure')}</option>
              {/* Named in the page's language; the value is the English name the
                  server stores and `?tier=` carries (the owner's decisions of 2026-11-26). */}
              {TIERS.map((name) => (
                <option key={name} value={name}>
                  {t(TIER_NAME[name])}
                </option>
              ))}
            </select>
            {/* The question stays during the alpha, because it tells the owner
                roughly how large a request is. Its hint adds that nothing is
                charged meanwhile (workplan 0131 T3): the Billing line's first
                sentence, from the same key. */}
            <p className={hint}>
              {t('access.tierHint')}
              {isAlpha() && (
                <>
                  {' '}
                  {t('alpha.nothingCharged')}
                </>
              )}
            </p>
          </div>

          {/* The trap (workplan 0093 T2d; `TRAP_FIELD` above). Off-screen
              rather than undisplayed; the label is for the rare reader who
              meets it anyway. The data- attributes ask password managers to
              leave it alone too. */}
          <div aria-hidden="true" className="absolute left-[-10000px] top-auto w-px h-px overflow-hidden">
            <label htmlFor={TRAP_FIELD}>{t('access.trap')}</label>
            <input
              id={TRAP_FIELD}
              name={TRAP_FIELD}
              type="text"
              tabIndex={-1}
              autoComplete="off"
              defaultValue=""
              data-1p-ignore=""
              data-lpignore="true"
              data-bwignore=""
            />
          </div>

          {/* WHAT IS KEPT, ABOVE THE BUTTON (workplan 0189 T7, small finding
              b): it stood under it in 12-pixel grey, after the press it is
              about. Privacy §4.4's two purposes and §9's period (0139 T4),
              and the texts the line stands on, in the reader's language: the
              policy, and during the alpha the conditions. */}
          <div className="space-y-1 text-sm text-gray-600">
            <p>{t('access.privacy')}</p>
            <p>
              <LegalLinks pages={isAlpha() ? ['privacy', 'alpha'] : ['privacy']} />
            </p>
          </div>

          {/* The address, shown back where the eye is before the press, as
              the code door shows it (0189 T7, F4). */}
          {email.trim() !== '' && (
            <p data-shown-back className="text-sm font-medium text-gray-900 break-words">
              {t('access.shownBack', { email: email.trim() })}
            </p>
          )}

          {send.isError && (
            <p role="alert" className="text-sm text-red-600">
              {t('access.failed')}{' '}
              {/* The server's own sentence, in the reader's language: a 429
                  says what to do instead, and paraphrasing it would lose that.
                  A field it could not use is the page's to say. */}
              {refusedAField(send.error) ? t('access.checkFields') : serverMessage(send.error)}
            </p>
          )}

          <div>
            <button
              type="submit"
              disabled={send.isPending || email.trim() === ''}
              aria-describedby={needsEmail ? 'access-submit-needs' : undefined}
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-site-teal hover:bg-site-teal/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-site-teal disabled:opacity-50"
            >
              {send.isPending ? t('access.sending') : t('access.submit')}
            </button>
            {needsEmail && (
              <p id="access-submit-needs" className="mt-2 text-sm text-gray-600">
                {t('access.submitNeeds')}
              </p>
            )}
          </div>

          <p className="text-center">
            <Link to="/login" className="text-sm text-site-teal hover:underline">
              {t('access.backToSignIn')}
            </Link>
          </p>
        </form>

        {/* Outside `Layout`, so the sidebar's stamp never reaches this page —
            and this is a page somebody sees BEFORE they are inside the app,
            which makes it where "what build is this?" gets asked most. See
            components/BuildStamp.tsx. */}
        {/* A person to write to (workplan 0144 T6 (a)), when the deployment
            names one: somebody without an account has no report form. */}
        <div className="text-center space-y-2">
          <SupportLine />
          <BuildStamp />
        </div>
      </main>
    </div>
  );
};

export default RequestAccess;
