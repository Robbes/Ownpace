// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT HAPPENS WHEN YOU START (workplan 0189 T3, F12), above *Start* on the two
 * screens that have one: the check step of *Start a migration*, and *Review
 * and start* on a migration.
 *
 * Those screens said what they hold a person to: the counts, how long, the
 * limits. They said nothing of what Ownpace promises, and at that button the
 * question is what can go wrong and whether it can be undone. So: what is
 * copied, that the page may be closed, that nothing is deleted in the old
 * account, that mail keeps arriving there, and that a pause is possible.
 *
 * EACH SENTENCE IS A PROMISE, AND HOLDS FOR EVERY SOURCE. Ownpace only reads
 * at a source (the glossary's *only reads*), and closes no account. The
 * sentence about mail stands only where mail is copied: said of a Dropbox
 * folder it would be true and mean nothing. No sentence says when the copying
 * begins: a migration that waits for its person's link begins when they
 * connect, and the screen says that beside it. The page a start lands on says
 * when (`JustStarted.tsx`).
 *
 * The old account is said as the Finish page's box says it (`finish.switch.body`),
 * so the promise reads the same before the first press and before the last.
 */
import React from 'react';
import type { DiscoveryDomain } from '@openmig/shared';
import { useT } from '../../i18n/index.tsx';

export const WhatStartDoes: React.FC<{
  /** The data types being started; undefined until they are known, and then nothing is left out. */
  readonly carries: ReadonlyArray<DiscoveryDomain> | undefined;
}> = ({ carries }) => {
  const t = useT();
  const headingId = React.useId();
  const mail = carries === undefined || carries.includes('email');
  return (
    <section
      aria-labelledby={headingId}
      data-what-start-does
      className="p-4 bg-white border border-gray-200 rounded-lg"
    >
      <h3 id={headingId} className="text-sm font-medium text-gray-900">
        {t('start.happens.title')}
      </h3>
      <p className="mt-2 text-sm text-gray-700">
        {t('start.happens.body')}
        {mail && <> {t('start.happens.mail')}</>} {t('start.happens.pause')}
      </p>
    </section>
  );
};
