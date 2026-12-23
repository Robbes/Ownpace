// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * "This organisation was closed", at the top of every page of its members
 * (workplan 0144 T8).
 *
 * A close stops the service for everybody in the organisation, and only
 * whoever pressed it was told: a colleague met it one refused press at a time.
 * So it is said above whatever page they are on, in the sentence every closed
 * door answers with (`organisationClosedRefusal`): since when, until which day
 * the data is there, and that its owner can reopen it until then. The owner
 * gets the way to that press.
 *
 * The shape is the platform hold's (`PlatformPauseBanner`), and so is its
 * silence: a read that failed says nothing, because "we could not ask" is not
 * "it is closed". Nothing on the appliance, which has no organisation.
 */

import React from 'react';
import { Link } from 'react-router';
import { organisationClosedRefusal } from '@openmig/shared';
import { useLocale } from '../i18n/index.tsx';
import { useOrganisationClosure } from '../services/organisation-closure.ts';
import { useAuthStore } from '../stores/auth-store.ts';
import { CLOSE_ORGANISATION_ANCHOR } from './CloseOrganisation.tsx';

const OrganisationClosedBanner: React.FC = () => {
  const { t, locale } = useLocale();
  const tenantId = useAuthStore((s) => s.tenantId);
  const isOwner = useAuthStore((s) => s.user?.role === 'owner');
  const { data: state } = useOrganisationClosure(tenantId);
  if (!state?.closed) return null;

  const day = (iso: string | null) => (iso === null ? null : new Date(iso));
  const purgeAfter = day(state.purgeAfter);
  const reopenable = purgeAfter !== null && purgeAfter.getTime() > Date.now();
  return (
    <div role="note" className="mb-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <p>{organisationClosedRefusal({ closedAt: day(state.closedAt), purgeAfter })[locale]}</p>
      {isOwner && reopenable && (
        <p className="mt-1">
          <Link to={`/tenants#${CLOSE_ORGANISATION_ANCHOR}`} className="font-medium underline">
            {t('tenants.closed.toReopen')}
          </Link>
        </p>
      )}
    </div>
  );
};

export default OrganisationClosedBanner;
