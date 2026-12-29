// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The completion-report download (workplan 0047), as one component because it
 * renders in two places with one meaning: the mapping hub (a snapshot any
 * time) and the Finish screen's aftermath block (the handover document, beside
 * the permissions handover it belongs with). Client-side blob download — the
 * server never learns where the file was saved.
 *
 * *Download the report* (0154 T5): the format is in the file's name, not on
 * the button, and the word *Markdown* left it in both languages.
 */

import React from 'react';
import { useLocale, useT } from '../i18n/index.tsx';
import { useDownloadName } from '../i18n/download-name.ts';
import { fetchCompletionReport } from '../services/operating-service.ts';
import { serverMessage } from '../services/api.ts';

export const CompletionReportDownload: React.FC<{
  mappingId: string;
  /**
   * On the report's own page (workplan 0189 T16, F23): the page is in the
   * reader's language and the file is in English. Said after the press, to a
   * reader of another language only, for whom it is news.
   */
  saysItsLanguage?: boolean;
}> = ({ mappingId, saysItsLanguage = false }) => {
  const t = useT();
  const { locale } = useLocale();
  const nameFor = useDownloadName();
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);

  return (
    <span>
      <button
        type="button"
        className="text-sm text-blue-700 hover:underline disabled:opacity-50"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setFailed(null);
          fetchCompletionReport(mappingId)
            .then(async ({ markdown }) => {
              // Named for the migration and the day, where its name is known.
              const name = (await nameFor(mappingId, t('download.report'), 'md')) ?? `completion-report-${mappingId}.md`;
              const blob = new Blob([markdown], { type: 'text/markdown' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = name;
              a.click();
              URL.revokeObjectURL(url);
            })
            .catch((err: unknown) => {
              // The reason, inline and verbatim — a download button that
              // silently does nothing is a support ticket (rule 9).
              setFailed(serverMessage(err));
            })
            .finally(() => setBusy(false));
        }}
      >
        {t('migrationReport.download')}
      </button>
      {saysItsLanguage && locale !== 'en' && (
        <span className="ml-2 text-xs text-gray-600">{t('migrationReport.download.english')}</span>
      )}
      {failed && <span className="ml-2 text-sm text-amber-800">{failed}</span>}
    </span>
  );
};

export default CompletionReportDownload;
