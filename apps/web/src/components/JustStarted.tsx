// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AFTER START, A WORD (workplan 0189 T3, F12). A press on *Start* landed on the
 * person's page, or on Migrations, and nothing there said that it had worked,
 * or when anything would be seen. The page a start lands on says it once:
 * started, when the copying begins, and that the page keeps itself up to date
 * (its lines are read again every ten to thirty seconds, `progress-poll.ts`).
 *
 * HANDED OVER WITH THE ADDRESS (`STARTED`, the navigation's own state), so no
 * page has to know which press came before it. TAKEN OUT OF THE ADDRESS ONCE
 * READ, as a person's progress page does with its step: a browser keeps that
 * state over a reload, and a page reloaded a day later must not say *Started*.
 * The words stay for whoever is reading them now.
 *
 * *Usually within a few minutes*: Start runs the first pass itself
 * (`POST /api/migrations/:id/start`), and a pass can still wait its turn, which
 * the migration's lines then say (`people.line.waitsForItsTurn`).
 */
import React from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useT } from '../i18n/index.tsx';

/** What a start hands to the page it lands on: `navigate(page, { state: STARTED })`. */
export const STARTED = { started: true } as const;

const saysStarted = (state: unknown): boolean =>
  typeof state === 'object' && state !== null && (state as { started?: unknown }).started === true;

export const JustStarted: React.FC<{ className?: string }> = ({ className }) => {
  const t = useT();
  const location = useLocation();
  const navigate = useNavigate();
  const [said] = React.useState(() => saysStarted(location.state));
  const here = `${location.pathname}${location.search}${location.hash}`;
  React.useEffect(() => {
    if (saysStarted(location.state)) void navigate(here, { replace: true, state: null });
  }, [here, location.state, navigate]);
  if (!said) return null;
  return (
    <p
      role="status"
      data-just-started
      className={['rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900', className]
        .filter(Boolean)
        .join(' ')}
    >
      {t('start.started')}
    </p>
  );
};
