// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The texts, before anything else (workplan 0139 T3; the owner's decision of
 * 2026-09-28, terms-acceptance-route (b)).
 *
 * The owner: *"People that are accepted in the Alpha do need to create a login
 * for the app, accepting fits in there and should record what time/version the
 * accepted of what document."* So after the first sign-in, and before any
 * other page, this one: the Alpha conditions, the privacy policy and the
 * terms, each linked in the reader's language with its version, and one button
 * that accepts all three. The server records the version of each, the language
 * and the time (terms §1, Alpha conditions §2, privacy §4.4).
 *
 * It is shown by `AcceptanceGate`, in front of every signed-in page, whenever
 * `GET /api/me` says acceptance is due, so it appears again when a text gets a
 * new version, and an invited member (0099) meets it at their own first
 * sign-in, after joining. Outside `Layout`, like the invitation screen: the
 * sidebar would offer pages this person cannot use yet.
 *
 * The screen is the notice; the server's refusal of every door that stores a
 * credential (`conditions_not_accepted`) is what makes sure no access is kept
 * before it. Not accepting is allowed: *Not now* signs out, of the sign-in
 * service too (`SignOut.tsx`), and nothing is recorded.
 *
 * Since the review of 2026-09-29: when a text changed since this person last
 * accepted, the heading says the texts changed and each changed text is
 * marked inside its link, so a screen reader names it too; the screen is the
 * page's `main` landmark, as the grant and progress pages are; and a failure
 * is said in the reader's language (`acceptanceFailure`).
 */

import React, { useLayoutEffect, useRef, useState } from 'react';
import { useTabTitle } from '../components/tab-title.tsx';
import { FileText, Check } from 'lucide-react';
import { useLocale } from '../i18n/index.tsx';
import type { StringKey } from '../i18n/strings.ts';
import { legalUrl } from '../services/legal-links.ts';
import {
  acceptTexts,
  acceptanceFailure,
  isAcceptanceNotAsked,
  isVersionNotCurrent,
  type Acceptance as AcceptanceState,
  type AcceptedDocument,
} from '../services/acceptance.ts';
import { useSignOut } from '../components/SignOut.tsx';
import LanguageSwitch from '../components/LanguageSwitch.tsx';
import AlphaNote from '../components/AlphaNote.tsx';
import SupportLine from '../components/SupportLine.tsx';
import BuildStamp from '../components/BuildStamp.tsx';

/** The Alpha's facts, in the order the screen says them (`acceptance.short.*`). */
const SHORT: ReadonlyArray<StringKey> = [
  'acceptance.short.free',
  'acceptance.short.backups',
  'acceptance.short.weeks',
  'acceptance.short.after',
  'acceptance.short.stays',
];

/** Each text's name on the screen, in the reader's language. */
const NAME: Readonly<Record<AcceptedDocument, StringKey>> = {
  alpha: 'acceptance.doc.alpha',
  privacy: 'acceptance.doc.privacy',
  terms: 'acceptance.doc.terms',
};

const Acceptance: React.FC<{
  readonly acceptance: AcceptanceState;
  /** The state the server answered with, once recorded. */
  readonly onAccepted: (next: AcceptanceState) => void;
  /** The texts changed while the screen was open: read them again. */
  readonly onStale: () => void;
}> = ({ acceptance, onAccepted, onStale }) => {
  const { locale, t } = useLocale();
  const signOut = useSignOut();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const shortId = React.useId();

  // The page this person was going to is replaced by this one, so focus moves
  // to its heading and a screen reader announces where they are.
  useLayoutEffect(() => {
    heading.current?.focus();
  }, []);

  // Some texts accepted and some not: one of them has a new version since.
  const changed = acceptance.documents.some((d) => d.accepted);

  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      onAccepted(await acceptTexts(acceptance.documents, locale));
    } catch (err) {
      if (isVersionNotCurrent(err)) {
        setError(t('acceptance.notCurrent'));
        onStale();
      } else if (isAcceptanceNotAsked(err)) {
        // Nobody is asked now (a text became a draft, or the switch went
        // off): read again, and the page this stood in front of comes back.
        onStale();
      } else {
        setError(acceptanceFailure(err, 'record', t));
      }
    } finally {
      setBusy(false);
    }
  };

  // The tab says what the page's heading says (0189 T17, F37).
  useTabTitle(t(changed ? 'acceptance.changedTitle' : 'acceptance.title'));

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-8">
      <main className="max-w-lg w-full space-y-6">
        <LanguageSwitch className="justify-end" />
        <div className="flex items-center gap-3">
          <FileText className="w-6 h-6 text-gray-500" aria-hidden="true" />
          <div>
            <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold text-gray-900 focus:outline-none">
              {t(changed ? 'acceptance.changedTitle' : 'acceptance.title')}
            </h1>
            <p className="text-sm text-gray-600">{t('acceptance.lead')}</p>
          </div>
        </div>

        <AlphaNote />

        {changed && <p className="text-sm text-amber-800">{t('acceptance.changed')}</p>}

        {/* THE ALPHA'S FACTS, IN FIVE LINES, ABOVE THE TEXTS (workplan 0189 T6,
            F5). Together the texts are some thirteen thousand words, and the
            one deadline in them is the Alpha's end. Each line is held to the
            conditions' own sentence. Shown where the Alpha's conditions are
            among the texts the server asks for: the lines are theirs, and the
            server's list says so, whatever this bundle was built with. */}
        {acceptance.documents.some((d) => d.document === 'alpha') && (
          <section aria-labelledby={shortId} className="rounded-lg border border-gray-200 bg-white p-4">
            <h2 id={shortId} className="text-sm font-medium text-gray-900">
              {t('acceptance.short.title')}
            </h2>
            {/* Body text, not the small print around it: these are the facts. */}
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-base text-gray-900">
              {SHORT.map((key) => (
                <li key={key}>{t(key)}</li>
              ))}
            </ul>
          </section>
        )}

        <ul aria-label={t('acceptance.list')} className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-200">
          {acceptance.documents.map((d) => (
            <li key={d.document} className="p-4">
              <a
                href={legalUrl(d.document, locale)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-blue-700 underline hover:text-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
              >
                {t(NAME[d.document])}
                <span className="text-gray-600 font-normal">
                  {' · '}
                  {t('acceptance.version', { version: d.version })}
                </span>
                {changed && !d.accepted && (
                  <span className="ml-2 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900 no-underline">
                    {t('acceptance.newVersion')}
                  </span>
                )}
                <span className="sr-only"> {t('common.newTab')}</span>
              </a>
            </li>
          ))}
        </ul>

        <p className="text-sm text-gray-600">{t('acceptance.record')}</p>

        {error !== null && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void accept()}
            className="inline-flex items-center gap-1 px-4 py-2 text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            {busy ? t('acceptance.accepting') : t('acceptance.accept')}
          </button>
          <button
            type="button"
            disabled={busy}
            // Nothing is recorded: the screen is here again at the next sign-in.
            // Out of the sign-in service too, or the next person at this
            // machine would be in this account without signing in.
            onClick={signOut}
            className="inline-flex items-center px-3 py-2 text-sm text-gray-600 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded-md disabled:opacity-50"
          >
            {t('acceptance.notNow')}
          </button>
        </div>
        {/* What the second button does, before it is pressed. */}
        <p className="text-sm text-gray-600">{t('acceptance.notNow.says')}</p>

        <div className="text-center space-y-2">
          <SupportLine />
          <BuildStamp />
        </div>
      </main>
    </div>
  );
};

export default Acceptance;
