// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * "Copying is paused for your organisation", at the top of every page of its
 * members (workplan 0143 T2d).
 *
 * An operator can stop one organisation's migrations, because of a report or a
 * mistake of ours that touches its data alone. Then no pass of theirs starts,
 * one that was copying stopped, and every button that would start work is
 * refused. Nothing else on their screen says so, and without this line a
 * migration that stands still reads as one that has died.
 *
 * A sibling of the platform's line (`PlatformPauseBanner`), in the same amber,
 * with words of its own. That one says that running passes finish and that
 * copying goes on once an update is done, and neither is true of this one. Both
 * can be open, and then both are said, because they are lifted apart.
 *
 * The operator's own words REPLACE the default, as they do there: two sentences
 * that say nearly the same are how a notice stops being read. What folds under
 * *Why?* says nothing about whether something is wrong. Whoever typed the
 * sentence above it knows that, and this line does not.
 *
 * Nothing on a read that failed, and nothing on the appliance.
 */

import React from 'react';
import { useFormatters, useT } from '../i18n/index.tsx';
import { useOrganisationHold } from '../services/organisation-hold.ts';
import { useAuthStore } from '../stores/auth-store.ts';
import { Hint } from './Hint.tsx';

const OrganisationHeldBanner: React.FC = () => {
  const t = useT();
  const { dateTime } = useFormatters();
  const tenantId = useAuthStore((s) => s.tenantId);
  const { data } = useOrganisationHold(tenantId);
  if (!data?.held || !data.since) return null;

  return (
    <div role="note" className="mb-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <p className="font-medium">{t('pause.organisation.heading')}</p>
      <Hint
        text={data.message ?? t('pause.organisation.default')}
        why={t('pause.organisation.why')}
        tone="caution"
        className="mt-1"
      />
      <p className="mt-1 text-amber-800">
        {t('pause.hold.since')} {dateTime(data.since)}
      </p>
    </div>
  );
};

export default OrganisationHeldBanner;
