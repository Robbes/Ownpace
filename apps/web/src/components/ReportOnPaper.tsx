// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A REPORT, PRINTED OR SAVED AS A PDF (workplan 0189 T16, finding F23).
 *
 * The report is the page people trust because they can check it, and the one
 * they hand to somebody else: an accountant, a successor, the person whose
 * mail it was. As a page it is in the reader's language. The file it offered
 * was the other one: Markdown, in English, with raw ids. So the page itself
 * goes on paper, and the file is the quieter second way.
 *
 * `useReportOnPaper` puts `printing-report` on the body while a report's page
 * is open. `index.css` then prints the report alone: no menu, no bar's
 * buttons, no banner above it, and none of the page's own presses, which this
 * module marks with `OFF_PAPER`. A class on the body, as the gift card's
 * (`printing-gift`): the app's policy refuses a style of the page's own.
 *
 * The press is the browser's own print, which every browser also offers as
 * *Save as PDF*, and its words say both, as the gift card's do.
 */
import React from 'react';
import { Printer } from 'lucide-react';
import { useT } from '../i18n/index.tsx';

/** What the print rule hides: the attribute for anything on a report's page that is not for paper. */
export const OFF_PAPER = { 'data-not-on-paper': '' } as const;

/** The report alone on paper, for as long as its page is open. */
export function useReportOnPaper(): void {
  React.useEffect(() => {
    document.body.classList.add('printing-report');
    return () => document.body.classList.remove('printing-report');
  }, []);
}

/** *Print or save as PDF*: a press a finger finds, and never on the paper itself. */
export const PrintOrSave: React.FC = () => {
  const t = useT();
  return (
    <button
      type="button"
      {...OFF_PAPER}
      onClick={() => window.print()}
      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-blue-300 px-4 text-sm font-medium text-blue-800 hover:bg-blue-50"
    >
      <Printer className="h-4 w-4" aria-hidden="true" />
      {t('migrationReport.print')}
    </button>
  );
};
