// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE LIMITS, BEFORE *START* (2026-12-23), in one short list: the largest
 * file, the mail that stays behind, how many migrations an organisation may
 * have, and that they take turns. Each was said only when somebody met it.
 *
 * The numbers are the server's (`GET /api/limits`), never typed here. Trash
 * and Spam stands here too, though the lists above name it, because this is
 * the one place that says every limit. Shared by *Review and start* and the
 * check step of *Start a migration*; nothing on the appliance.
 */
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import type { DiscoveryDomain } from '@openmig/shared';
import { fetchServiceLimits } from '../../services/limits-service.ts';
import { isSelfHost } from '../../services/edition.ts';
import { useFormatters, useT } from '../../i18n/index.tsx';

const MB = 1024 ** 2;
const GB = 1024 ** 3;

export const LimitsBeforeStart: React.FC<{
  /** The data types being started; undefined until they are known, and then nothing is left out. */
  readonly carries: ReadonlyArray<DiscoveryDomain> | undefined;
}> = ({ carries }) => {
  const t = useT();
  const { number } = useFormatters();
  const headingId = React.useId();
  const limits = useQuery({
    queryKey: ['service-limits'],
    queryFn: fetchServiceLimits,
    enabled: !isSelfHost(),
  });
  const has = (domain: DiscoveryDomain) => carries === undefined || carries.includes(domain);
  if (limits.isError) return <p className="text-sm text-gray-600">{t('limits.notRead')}</p>;
  if (!limits.data) return null;
  const { largestFileBytes, unfinishedMigrations, copiedAtOnce } = limits.data;
  // As it was set, in whole megabytes (`LARGEST_FILE_MB`): *10 GB*, and *500
  // MB*, which read *0.488 GB* (2026-12-23).
  const largest =
    largestFileBytes % GB === 0 ? `${number(largestFileBytes / GB)} GB` : `${number(Math.floor(largestFileBytes / MB))} MB`;
  return (
    <section aria-labelledby={headingId} className="p-4 bg-white border border-gray-200 rounded-lg">
      <h3 id={headingId} className="text-sm font-medium text-gray-900">
        {t('limits.title')}
      </h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
        {has('file') && <li>{t('limits.file', { size: largest })}</li>}
        {has('email') && <li>{t('limits.trashAndSpam')}</li>}
        <li>{t('limits.migrations', { n: unfinishedMigrations })}</li>
        <li>{t('limits.turns', { n: copiedAtOnce })}</li>
      </ul>
    </section>
  );
};
