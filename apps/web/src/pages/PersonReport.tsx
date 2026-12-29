// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PERSON'S REPORT: EACH OF THEIR MIGRATIONS, ONE SECTION EACH (workplan 0154 T5).
 *
 * `/people/:personId/report`, linked from the person's page: what a move did,
 * migration by migration, in the same section a migration's own report page
 * draws (`MigrationReport`), each with its own download and its own page.
 *
 * Each migration's report is read on its own, so one that could not be read
 * says so in its section and the others still stand. A person the people read
 * does not hold is said as that, never as a person with nothing moved.
 */
import React from 'react';
import { usePageNamesTheTab } from '../components/tab-title.tsx';
import { Link, useParams } from 'react-router';
import { useQueries, useQuery } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { fetchPeople, fetchVerifyReport } from '../services/operating-service.ts';
import { fetchReport } from '../services/report-service.ts';
import { serverMessage } from '../services/api.ts';
import { MigrationReport } from '../components/MigrationReport.tsx';
import CompletionReportDownload from '../components/CompletionReportDownload.tsx';
import { useLocale, useT } from '../i18n/index.tsx';
import { OFF_PAPER, PrintOrSave, useReportOnPaper } from '../components/ReportOnPaper.tsx';

const PersonReport: React.FC = () => {
  const { personId } = useParams<{ personId: string }>();
  const t = useT();
  const { locale } = useLocale();
  // On paper the reports stand alone (workplan 0189 T16, F23).
  useReportOnPaper();
  const people = useQuery({ queryKey: ['people'], queryFn: fetchPeople });
  const person = people.data?.people.find((p) => p.id === personId);
  const ids = person?.migrations.map((m) => m.id) ?? [];
  // The tab says whose report it is, once that is read (0189 T17, F37).
  usePageNamesTheTab(
    person ? t('migrationReport.person.title', { name: person.displayName ?? t('people.implicit') }) : null,
  );
  const reports = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['report', id],
      queryFn: () => fetchReport(id),
      retry: false,
    })),
  });
  const checks = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['verify-report', id],
      queryFn: () => fetchVerifyReport(id),
      retry: false,
    })),
  });

  const back = personId ? (
    <Link
      to={`/people/${encodeURIComponent(personId)}`}
      className="inline-block text-sm text-blue-700 hover:underline"
      {...OFF_PAPER}
    >
      ← {person?.displayName ?? t('people.implicit')}
    </Link>
  ) : null;

  // ONE HEADING ON EVERY STATE (the UX sweep's follow-ups). The frame's bar
  // is a line of text here, because this page draws its own `<h1>` (`Layout`'s
  // OWN_H1_PREFIXES); a state with no person to name still says what the page
  // is, or it had no heading at all.
  const untitled = <h1 className="text-2xl font-bold text-gray-900">{t('migrationReport.title')}</h1>;

  if (people.isPending) {
    return (
      <div className="space-y-4">
        {untitled}
        <div role="status" className="flex items-center justify-center h-64">
          <div aria-hidden="true" className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
          <span className="sr-only">{t('common.loading')}</span>
        </div>
      </div>
    );
  }
  if (people.error != null) {
    return (
      <div className="space-y-4">
        {untitled}
        <div role="alert" className="flex items-start gap-2 p-4 rounded-lg bg-red-50 text-red-800 text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">{t('person.loadFailed')}</p>
            <p className="mt-1">{serverMessage(people.error)}</p>
          </div>
        </div>
      </div>
    );
  }
  if (!person) {
    return (
      <div className="space-y-4">
        {untitled}
        <p className="text-gray-700">{t('person.notFound')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-report-page>
      {back}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {t('migrationReport.person.title', { name: person.displayName ?? t('people.implicit') })}
          </h1>
          <p className="mt-1 text-sm text-gray-600">{t('migrationReport.lead')}</p>
          {/* THE FILES ARE IN ENGLISH, SAID ONCE (workplan 0189 T16; the owner,
              2026-12-29). The page is in the reader's language and each
              download is not. It stood beside every download, once per
              migration. Here it is said once, to a reader of another language
              only, and not on paper, which has no download. */}
          {locale !== 'en' && person.migrations.length > 0 && (
            <p className="mt-1 text-sm text-gray-600" {...OFF_PAPER}>
              {t('migrationReport.person.downloadsEnglish')}
            </p>
          )}
        </div>
        {/* Every migration's report on paper, in one go, in the reader's language. */}
        <PrintOrSave />
      </div>
      {person.migrations.length === 0 && <p className="text-sm text-gray-500">{t('people.noneYet')}</p>}
      {person.migrations.map((m, i) => {
        const read = reports[i];
        const check = checks[i];
        const id = encodeURIComponent(m.id);
        return (
          <section
            key={m.id}
            aria-labelledby={`report-${m.id}`}
            className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id={`report-${m.id}`} className="text-lg font-semibold text-gray-900">
                <Link to={`/mappings/${id}/report`} className="hover:underline">
                  {read?.data?.report.name ?? t('migrationReport.title')}
                </Link>
              </h2>
              <span {...OFF_PAPER}>
                {/* What language the file is in is said once, at the top. */}
                <CompletionReportDownload mappingId={m.id} />
              </span>
            </div>
            <div className="mt-3">
              {read?.isPending && <p className="text-sm text-gray-500">{t('common.loading')}</p>}
              {read?.error != null && (
                <p role="alert" className="text-sm text-red-800">
                  {t('migrationReport.loadFailed')} {serverMessage(read.error)}
                </p>
              )}
              {read?.data && (
                <MigrationReport
                  report={read.data.report}
                  check={check?.isSuccess ? check.data : undefined}
                  level={3}
                />
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};

export default PersonReport;
