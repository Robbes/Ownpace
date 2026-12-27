// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE WAY ON TO THE NEXT STEP, under every step page of a migration (the UX
 * sweep, `journey-step-pages-no-next`).
 *
 * The hub lists the seven steps before a switch in cutover order, and each
 * opens a page of its own; none of those pages led on. Check ended on *"This
 * migration is ready to cut over."* and stopped, and the only way to step 7
 * was back up to the hub. `Layout` draws this under the page, so every step
 * page has one without each page carrying it.
 *
 * The order and the names are the hub's own list (`hub-screens.ts`), the one
 * `CutoverSteps` reads, so the three cannot disagree. Finish is the last step
 * and has no next; Review and the report are not in the list and have none.
 *
 * WHERE THE PAGE IS IN THAT LIST (workplan 0189 T1, F22). The hub says to work
 * the steps from the top, in order, and no step page said where in the order
 * it stands. People leave and come back over days. So the line says *Step 5
 * of 7* before the way on. Finish says that it is the last, and links back to
 * the list of them, where it had nothing.
 */
import React from 'react';
import { Link } from 'react-router';
import { useT } from '../i18n/index.tsx';
import { SCREENS } from '../pages/hub-screens.ts';
import type { MappingScreen } from './layout-context.ts';

const NextStepLink: React.FC<{ mappingId: string; screen: MappingScreen }> = ({ mappingId, screen }) => {
  const t = useT();
  const here = SCREENS.findIndex((s) => s.path === screen);
  if (here === -1) return null;
  const next = SCREENS[here + 1];
  const link = 'font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900';
  return (
    <p className="mt-8 text-sm">
      <span className="text-gray-600">{t('hub.stepOf', { n: here + 1, total: SCREENS.length })}</span>{' '}
      {next ? (
        <Link to={`/mappings/${encodeURIComponent(mappingId)}/${next.path}`} className={link}>
          {t('hub.nextStep', { step: t(next.nameKey) })}
        </Link>
      ) : (
        <Link to={`/mappings/${encodeURIComponent(mappingId)}`} className={link}>
          {t('hub.allSteps')}
        </Link>
      )}
    </p>
  );
};

export default NextStepLink;
