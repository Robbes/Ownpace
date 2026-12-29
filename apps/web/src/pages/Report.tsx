// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A MIGRATION'S REPORT, AS A PAGE (workplan 0154 T5).
 *
 * `/mappings/:mappingId/report`, on both editions: the completion report
 * (0047) in the reader's language (`MigrationReport`), its download beside
 * it, and the confirmed list one link away. The two say different things and
 * point at each other: the report what happened, the confirmed list what is
 * verified, item by item.
 *
 * A report that could not be read says so, with the server's words; it never
 * draws an empty page that reads as a migration with nothing in it (hard rule
 * 9). The check is read beside it, and a check that could not be read is said
 * as that inside the report, not as one that never ran.
 */
import React from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { fetchReport } from '../services/report-service.ts';
import { fetchVerifyReport } from '../services/operating-service.ts';
import { serverMessage } from '../services/api.ts';
import { MigrationReport } from '../components/MigrationReport.tsx';
import CompletionReportDownload from '../components/CompletionReportDownload.tsx';
import { OFF_PAPER, PrintOrSave, useReportOnPaper } from '../components/ReportOnPaper.tsx';
import { useT } from '../i18n/index.tsx';

const Report: React.FC = () => {
  const { mappingId } = useParams<{ mappingId: string }>();
  const t = useT();
  const report = useQuery({
    queryKey: ['report', mappingId],
    queryFn: () => fetchReport(mappingId!),
    enabled: Boolean(mappingId),
    retry: false,
  });
  const check = useQuery({
    queryKey: ['verify-report', mappingId],
    queryFn: () => fetchVerifyReport(mappingId),
    enabled: Boolean(mappingId),
    retry: false,
  });
  // On paper the report stands alone (workplan 0189 T16, F23).
  useReportOnPaper();
  if (!mappingId) return <p className="text-sm text-amber-800">{t('hub.noId')}</p>;
  const id = encodeURIComponent(mappingId);

  return (
    <div className="space-y-4" data-report-page>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* The frame's header is the page's one h1, and it says the screen and
            the migration's name ("Report — Anna — …"); the page names itself
            under it rather than saying the name a second time. */}
        <h2 className="text-lg font-semibold text-gray-900">{t('migrationReport.open')}</h2>
        {/* The page itself on paper first, in the reader's language. The file
            is the quieter second way, and says that it is in English. */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2" {...OFF_PAPER}>
          <PrintOrSave />
          <CompletionReportDownload mappingId={mappingId} saysItsLanguage />
        </div>
      </div>
      <p className="text-sm text-gray-600">{t('migrationReport.lead')}</p>
      {report.isPending && (
        <div className="flex items-center justify-center h-32">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
        </div>
      )}
      {report.error != null && (
        <div role="alert" className="flex items-start gap-2 p-4 rounded-lg bg-red-50 text-red-800 text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-medium">{t('migrationReport.loadFailed')}</p>
            <p className="mt-1">{serverMessage(report.error)}</p>
          </div>
        </div>
      )}
      {report.data && (
        <MigrationReport level={3} report={report.data.report} check={check.isSuccess ? check.data : undefined} />
      )}
      <p className="text-sm" {...OFF_PAPER}>
        <Link to={`/mappings/${id}/confirmed`} className="text-blue-700 hover:underline">
          {t('migrationReport.toConfirmed')} →
        </Link>
      </p>
    </div>
  );
};

export default Report;
