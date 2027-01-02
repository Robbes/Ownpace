// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * FREE SPACE AT THE DESTINATION, BEFORE START (workplan 0171 §6.3, T9).
 *
 * One line per pool, under a migration's counts, read live once its count is
 * in (the need is the count's bytes). Shared by every screen that has a Start:
 * *Start a migration*'s check step, *Review and start*, and the appliance's
 * own confirm page.
 *
 * What Start does (the owner's decisions of 2026-11-24):
 * - known and enough: the line, nothing in the way;
 * - unknown: said, with what to check, and Start allowed (D3 (a));
 * - known and too little: said, and Start reads *Start anyway* (D4 (a)).
 *
 * What a line says of the need goes by what the count knows (T14, 2027-01-02).
 * Microsoft's listing of mail gives no size, and the line told of a full
 * mailbox that there was 0 B to copy:
 * - a size of everything: that much to copy;
 * - a size, and mail or files without one: at least that much, and which has none;
 * - no size at all: what is free, or where to look, and never *0 B to copy*.
 *
 * Two kinds of answer draw no line. A pool of calendars, contacts or tasks
 * alone: their destinations are not asked (§6.2), being small beside mail and
 * files, and "does not tell us" would be a line about a question nobody put.
 * An `unlimited` answer: the destination says there is no limit, so nothing
 * is in the way, and "check it" would send a person to look for one.
 */
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { spaceHoldsStart, spaceVerdict, type DiscoveryDomain, type DiscoveryRecord } from '@openmig/shared';
import { fetchDestinationSpace, type DestinationSpacePool } from '../services/operating-service.ts';
import { serverMessage } from '../services/api.ts';
import { useFormatters, useLocale } from '../i18n/index.tsx';
import { formatBytes } from '../i18n/bytes.ts';
import { DOMAIN_STRING_KEY } from '../i18n/domain-words.ts';

const NOT_ASKED: ReadonlySet<DiscoveryDomain> = new Set(['calendar', 'contact', 'task']);

/** What a line says by what is known of its need: all of it, a part of it, or nothing. */
const ROOM_ENOUGH = {
  whole: 'start.check.space.fits',
  atLeast: 'start.check.space.fits.atLeast',
  none: 'start.check.space.free',
} as const;
const ROOM_UNKNOWN = {
  whole: 'start.check.space.unknown.why',
  atLeast: 'start.check.space.unknown.why.atLeast',
  none: 'start.check.space.unknown.look',
} as const;

/** The lines a person is shown: see the header for the two kinds left out. */
export function spaceLinesShown(pools: ReadonlyArray<DestinationSpacePool>): DestinationSpacePool[] {
  return pools.filter(
    (p) =>
      !p.dataTypes.every((d) => NOT_ASKED.has(d)) && !(p.capacity.known === false && p.capacity.why === 'unlimited'),
  );
}

/** Whether Start reads *Start anyway* for these lines (D4 (a)). */
export function spaceHolds(pools: ReadonlyArray<DestinationSpacePool> | undefined): boolean {
  return pools !== undefined && spaceHoldsStart(spaceLinesShown(pools));
}

/**
 * The data types of a line whose size nobody said, so that its need is without
 * them: mail or files the count found something of, or stopped on, with no
 * size. Not one that has not been counted: of that there is nothing to say yet.
 */
function withoutASize(line: DestinationSpacePool, counted: ReadonlyArray<DiscoveryRecord>): DiscoveryDomain[] {
  return line.dataTypes.filter((type) => {
    const row = NOT_ASKED.has(type) ? undefined : counted.find((d) => d.domain === type);
    if (row === undefined || row.bytes != null) return false;
    return row.items > 0 || Boolean(row.lastError) || row.lastErrorWithheld === true;
  });
}

/**
 * The lines for one migration. `enabled` waits for its count, which is the
 * need; read once, not polled: each read opens a connection to the
 * destination. `counted` is that count, by which a line says what its need is
 * without. `onHolds` tells the screen's Start what to say.
 */
export const DestinationSpaceLines: React.FC<{
  readonly mappingId: string;
  readonly enabled: boolean;
  readonly counted?: ReadonlyArray<DiscoveryRecord>;
  readonly onHolds?: (mappingId: string, holds: boolean) => void;
}> = ({ mappingId, enabled, counted = [], onHolds }) => {
  const { t, locale } = useLocale();
  const { list } = useFormatters();
  const space = useQuery({
    queryKey: ['destination-space', mappingId],
    queryFn: () => fetchDestinationSpace(mappingId),
    enabled,
    retry: false,
    staleTime: 60_000,
  });
  const holds = spaceHolds(space.data);
  React.useEffect(() => onHolds?.(mappingId, holds), [mappingId, holds, onHolds]);

  if (!enabled) return null;
  // The question failed as a whole: said (hard rule 9), and Start allowed,
  // as for any destination that does not say (D3 (a)).
  if (space.isError) {
    return (
      <p className="mt-2 text-sm text-gray-600" data-space-line="not-read">
        {t('start.check.space.notRead')} {serverMessage(space.error)}
      </p>
    );
  }
  const lines = spaceLinesShown(space.data ?? []);
  if (lines.length === 0) return null;
  const size = (n: number) => formatBytes(n, locale);
  return (
    <ul className="mt-2 space-y-1 text-sm break-words" data-space-lines>
      {lines.map((line) => {
        const verdict = spaceVerdict(line);
        const unsized = withoutASize(line, counted);
        const need = line.needBytes === 0 ? 'none' : unsized.length > 0 ? 'atLeast' : 'whole';
        const words = {
          need: size(line.needBytes),
          free: line.capacity.known ? size(line.capacity.freeBytes) : '',
          destination: line.destination,
        };
        return (
          <li key={line.pool} data-space-line={verdict}>
            {verdict === 'fits' && <p className="text-gray-700">{t(ROOM_ENOUGH[need], words)}</p>}
            {verdict === 'short' && (
              <div role="note" className="text-amber-800">
                <p className="font-medium">{t('start.check.space.short', words)}</p>
                <p>{t('start.check.space.short.why')}</p>
              </div>
            )}
            {verdict === 'unknown' && (
              <div className="text-gray-700">
                <p>{t('start.check.space.unknown', words)}</p>
                <p className="text-gray-600">{t(ROOM_UNKNOWN[need], words)}</p>
              </div>
            )}
            {verdict !== 'short' && unsized.length > 0 && (
              <p className="text-gray-600">
                {t('start.check.space.noSize', { types: list(unsized.map((d) => t(DOMAIN_STRING_KEY[d]))) })}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
};
