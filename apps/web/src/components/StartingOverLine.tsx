// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THIS MIGRATION IS STARTING OVER (workplan 0190 T7): one line, in the place of *Start* and of what *Paused* means, on every page that has
 * those. *Start*, *Resume* and *Sync now* are refused while it stands. So the page says why before anybody presses, and where to look.
 */
import React from 'react';
import { Link } from 'react-router';
import type { StartingOverStep } from '@openmig/shared';
import { useT } from '../i18n/index.tsx';

/** Where the panel stands on the migration's own page. */
export const START_OVER_ID = 'start-over';

export const StartingOverLine: React.FC<{ mappingId: string; step: StartingOverStep; className?: string }> = ({ mappingId, step, className }) => {
  const t = useT();
  return (
    <p className={className} data-starting-over={step}>
      {t(step === 'counted' ? 'startOver.stands.confirm' : 'startOver.stands')}{' '}
      <Link to={`/mappings/${encodeURIComponent(mappingId)}#${START_OVER_ID}`} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900">
        {t('startOver.stands.link')}
      </Link>
    </p>
  );
};
