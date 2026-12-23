// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PART OF THE APP LOADED ON ITS OWN, AND CAUGHT WHEN IT DOES NOT COME
 * (workplan 0145).
 *
 * `React.lazy` throws into the page when the file it asks for does not load,
 * and every deploy makes such a file: the build names each by its contents,
 * so a tab left open across one asks for a name that is gone. So a lazy part
 * is made here and nowhere else (`a-fault-that-left-a-blank-page` holds that),
 * and always comes with the two things around it:
 *
 * - **a `FaultBoundary`**, which says what happened where the part would have
 *   been. Before it does, the site is asked which build it serves
 *   (`served-build.ts`): only another build than this page's is an update. A
 *   dropped line fails the same way, and is not one;
 * - **something to see while it loads**: `loading`, or the line other pages
 *   show. The line waits a second, so on an ordinary connection nothing
 *   flickers and nothing under it moves, *Start* least of all.
 *
 * Written as `VITE_EDITION === 'selfhost' ? null : lazyPart(() => import(…))`,
 * the part stays out of the appliance's bundle: `AppRoutes.tsx` says how.
 */

import React from 'react';
import { useT, type StringKey } from '../i18n/index.tsx';
import { uiBuild } from '../services/build-identity.ts';
import { fetchServedBuild, servesAnotherBuild } from '../services/served-build.ts';
import { FaultBoundary, PartNotLoaded } from './FaultBoundary.tsx';

/** How long the site may take to say which build it serves; then nobody knows. */
const ASK_FOR_MS = 5_000;

/** How long a part may take to load before the line says so. */
export const LATE_MS = 1_000;

const LoadingLine: React.FC = () => {
  const t = useT();
  const [late, setLate] = React.useState(false);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setLate(true), LATE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  // One line for two parts side by side, as `FaultBoundary` has one sentence.
  return late ? (
    <p data-part-loading className="text-sm text-gray-500 [[data-part-loading]~&]:hidden">
      {t('common.loading')}
    </p>
  ) : null;
};

interface Around {
  /** The heading of the page, where the part is the whole page (`FaultBoundary` says what follows from it). */
  readonly page?: StringKey;
  /** What to show while it loads, where the line is not enough. */
  readonly loading?: React.ComponentType;
}

export function lazyPart<P extends object>(
  load: () => Promise<{ readonly default: React.ComponentType<P> }>,
  { page, loading: Loading = LoadingLine }: Around = {},
): React.FC<P> {
  // `React.lazy` keeps a failure for good. So a part that failed is made anew,
  // and asked for again when it is opened again: a dropped line comes back.
  const make = (): React.LazyExoticComponent<React.ComponentType<P>> =>
    React.lazy(async () => {
      try {
        return await load();
      } catch (why) {
        part = make();
        const served = await fetchServedBuild(AbortSignal.timeout(ASK_FOR_MS));
        throw new PartNotLoaded(servesAnotherBuild(uiBuild(), served), why);
      }
    });
  let part = make();
  const LazyPart: React.FC<P> = (props) => {
    // The one there was when it was opened, for as long as it stays open.
    const [Part] = React.useState(() => part);
    return (
      <FaultBoundary page={page}>
        <React.Suspense fallback={<Loading />}>
          <Part {...props} />
        </React.Suspense>
      </FaultBoundary>
    );
  };
  return LazyPart;
}
