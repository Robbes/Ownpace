// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * PRIVACY AND CONDITIONS: WHAT A PERSON ACCEPTED, AND WHEN (workplan 0189 T6,
 * finding F5).
 *
 * The screen that asks for the yes says that we record which version of each
 * text was accepted, in which language, and when. After the yes the texts
 * stood in no menu, and nobody could read that record back. This page is
 * where: each text linked in the reader's language, and under it the version
 * and the day, from the record's own time.
 *
 * - **The record is the server's.** `GET /api/me` sends each text's current
 *   version, whether this person accepted it in the organisation they act as,
 *   and since this page when. The page reads it under the gate's own key
 *   (`acceptanceQueryKey`), so a yes given a moment ago is what it shows, and
 *   the question is not asked twice.
 * - **A deployment that asks nobody** sends no record. The page then links
 *   the texts that apply and claims no yes.
 * - **A read that failed says so,** with a way to try again. It is never an
 *   empty page that reads as *nothing accepted* (hard rule 9).
 * - **The texts open in a new tab,** named as they name themselves, as
 *   `LegalLinks` does wherever a text is linked.
 */

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useFormatters, useLocale } from '../i18n/index.tsx';
import type { StringKey } from '../i18n/strings.ts';
import { acceptanceQueryKey } from '../components/AcceptanceGate.tsx';
import { isAlpha } from '../components/AlphaNote.tsx';
import { acceptanceFailure, type Acceptance, type DocumentAcceptance } from '../services/acceptance.ts';
import { legalUrl, type LegalPage } from '../services/legal-links.ts';
import { fetchMeSignedIn } from '../services/session.ts';
import { useAuthStore } from '../stores/auth-store.ts';

/** Each text's own title, in the reader's language: the acceptance screen's names. */
const NAME: Readonly<Record<LegalPage, StringKey>> = {
  alpha: 'acceptance.doc.alpha',
  privacy: 'acceptance.doc.privacy',
  terms: 'acceptance.doc.terms',
};

/** A text on this page: one the record names, or one that applies where nobody is asked. */
type Listed = Pick<DocumentAcceptance, 'document'> & Partial<DocumentAcceptance>;

const Conditions: React.FC = () => {
  const { t, locale } = useLocale();
  const { dayOf } = useFormatters();
  const tenantId = useAuthStore((s) => s.tenantId);
  const reading = useQuery({
    queryKey: acceptanceQueryKey(tenantId),
    // `null` where the deployment asks nobody. A failed read throws.
    queryFn: async (): Promise<Acceptance | null> => (await fetchMeSignedIn()).acceptance ?? null,
    staleTime: 5 * 60_000,
  });

  const card = 'max-w-2xl bg-white rounded-lg border border-gray-200 p-4 sm:p-6';
  const title = <h1 className="text-2xl font-bold text-gray-900">{t('nav.conditions')}</h1>;

  if (reading.isPending) {
    return (
      <div className="space-y-6">
        {title}
        <p className={`${card} text-gray-500`}>{t('common.loading')}</p>
      </div>
    );
  }
  if (reading.isError) {
    return (
      <div className="space-y-6">
        {title}
        <div className={card}>
          <p role="alert" className="text-red-800">
            {t('acceptance.readFailed')} {acceptanceFailure(reading.error, 'read', t)}
          </p>
          <button
            type="button"
            onClick={() => void reading.refetch()}
            className="mt-4 min-h-[44px] px-5 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700"
          >
            {t('acceptance.retry')}
          </button>
        </div>
      </div>
    );
  }

  const texts: ReadonlyArray<Listed> =
    reading.data?.documents ??
    (isAlpha() ? (['alpha', 'privacy', 'terms'] as const) : (['privacy', 'terms'] as const)).map((document) => ({
      document,
    }));

  /** What the record says of one text, or nothing where there is no yes to say. */
  const said = (text: Listed): string | null => {
    if (!text.accepted || text.version === undefined) return null;
    return text.acceptedAt
      ? t('acceptance.kept.on', { version: text.version, day: dayOf(text.acceptedAt) })
      : t('acceptance.kept.version', { version: text.version });
  };

  return (
    <div className="space-y-6">
      {title}
      <div className={`${card} space-y-4`}>
        {reading.data && <p className="text-gray-700">{t('acceptance.kept.intro')}</p>}
        <ul className="space-y-4">
          {texts.map((text) => {
            const line = said(text);
            return (
              <li key={text.document}>
                <a
                  href={legalUrl(text.document, locale)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center font-medium text-blue-700 underline hover:no-underline focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
                >
                  {t(NAME[text.document])}
                  <span className="sr-only"> {t('common.newTab')}</span>
                </a>
                {line && <p className="text-sm text-gray-700">{line}</p>}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};

export default Conditions;
