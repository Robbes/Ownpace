// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHY A MIGRATION STANDS STILL WHEN NOBODY PRESSED PAUSE (terms §8, *We do not
 * bill beyond twelve months without your explicit confirmation*; workplan 0189
 * T21). For a year nobody chose for it, so it stopped, and it gave its place in
 * the plan back. The server says on which day (`stoppedUnconfirmed`), until
 * somebody takes it up again.
 *
 * It stands where a pause says what it means (`PausedNote`), and in its place: a
 * pause somebody pressed keeps its place in the plan, and this one does not.
 * The way on is a link in the sentence. Before its switch that is *Review and
 * start*, which says what a start brings back before the press; after it, the
 * Finish page, where its copying was kept the first time.
 */
import React from 'react';
import { Link } from 'react-router';
import { useFormatters, useT } from '../i18n/index.tsx';

const LINK = 'font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900';

export const StoppedUnconfirmed: React.FC<{
  mappingId: string;
  /** The day it stopped, `YYYY-MM-DD`; undefined for one that did not. */
  stoppedFrom: string | undefined;
  /** It had been kept copying after its switch, and has ended. */
  afterTheSwitch: boolean;
  /** Drawn on the Finish page itself, where the way on after a switch stands under it. */
  onTheFinishPage?: boolean;
  className?: string;
}> = ({ mappingId, stoppedFrom, afterTheSwitch, onTheFinishPage, className }) => {
  const t = useT();
  const { day } = useFormatters();
  if (stoppedFrom === undefined) return null;
  const page = `/mappings/${encodeURIComponent(mappingId)}`;
  return (
    <p className={className} data-stopped-unconfirmed>
      {t('stoppedUnconfirmed.said', { date: day(stoppedFrom) })}{' '}
      {afterTheSwitch && onTheFinishPage ? (
        t('stoppedUnconfirmed.keepCopying.here')
      ) : (
        <>
          {t(afterTheSwitch ? 'stoppedUnconfirmed.keepCopying.pre' : 'stoppedUnconfirmed.start.pre')}{' '}
          <Link to={`${page}/${afterTheSwitch ? 'finish' : 'confirm'}`} className={LINK}>
            {t(afterTheSwitch ? 'stoppedUnconfirmed.keepCopying.link' : 'mappings.action.reviewAndStart')}
          </Link>
          .
        </>
      )}
    </p>
  );
};
