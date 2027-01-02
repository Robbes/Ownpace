// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE ANSWER FOR EVERY ROW (workplan 0164 T6): *Keep all copies* on *Deleted in
 * the old account*, *Leave them all where they are* on *Moved in the old
 * account*, and *Migrate without all of these* on *Could not be copied*. Two
 * rows at least: one row's own button says it.
 *
 * IT ARRIVES, HOWEVER LONG THE LIST. Somebody who gives a folder another name
 * has a row for each file in it. A request for each row, all at the same
 * moment, met the API's limit of 1,200 a minute, and the list was read again
 * after every answer. Now the keys go in pieces, one after the other
 * (`keepDeletions`, `keepMoves`). The rows of a piece get their answer
 * together, and the list is read again once, when it is over.
 *
 * WHERE IT STOPS, IT SAYS SO ONCE, here, and not on every row. The rows that
 * got no answer get their buttons back. Nothing is removed by this press, so
 * pressing again is safe, and a row that did get through is passed over.
 *
 * WHERE IT CANNOT BE TAKEN BACK it asks a second press (`armedLabel`), as
 * *Migrate without all of these* has since 0189 T14, and says so beside it.
 *
 * THE PRESS STAYS WHILE IT WORKS, and keeps its focus (`ActionButton`). Once
 * every row is answered it goes, and focus goes to the heading of its list
 * rather than to the top of the page (workplan 0189 T17, finding F35).
 */

import React from 'react';
import { ActionButton, ConfirmButton, Refused, servedOf } from './primitives.tsx';
import type { ItemOutcome } from './QueueScreen.tsx';
import { useT } from '../../i18n/index.tsx';
import { DecisionRefusedError, type PieceAnswered } from '../../services/operating-service.ts';
import { refusalWords } from '../../services/refusal-words.ts';
import { serverMessage } from '../../services/api.ts';

/** Where the press stands. When it goes with focus in it, its list's heading takes that focus. */
const HandsItsFocusOn: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const place = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const here = place.current;
    const heading = here?.closest('[data-queue-section]')?.querySelector<HTMLElement>('h4');
    return () => {
      if (here?.contains(document.activeElement)) heading?.focus();
    };
  }, []);
  return <div ref={place}>{children}</div>;
};

export const KeepAllPress: React.FC<{
  /** The rows it is for, by key: open, and nothing pressed for them on this page yet. */
  rows: readonly string[];
  /** A press on one of the rows is on its way, so this one waits. */
  busy: boolean;
  /** Its words, with how many it is for. */
  label: (count: number) => string;
  /** One line before it, said only where the press is. */
  line?: string;
  /** Where it asks a second press: what that one says, and the mark before both. */
  armedLabel?: (count: number) => string;
  icon?: React.ReactNode;
  /** One line under it, said only where the press is. */
  under?: string;
  /** Sends the keys in pieces, and tells of each as it lands. */
  keep: (rows: readonly string[], kept: PieceAnswered) => Promise<void>;
  setOutcomes: (rows: readonly string[], outcome: ItemOutcome | undefined) => void;
  refresh: () => void;
}> = ({ rows, busy, label, line, armedLabel, icon, under, keep, setOutcomes, refresh }) => {
  const t = useT();
  /** How many the press under way is for. */
  const [running, setRunning] = React.useState<number>();
  const [stopped, setStopped] = React.useState<{ done: number; count: number; reason: string }>();

  const press = () => {
    // The rows as they are at the press. What comes in meanwhile was not
    // among them, and waits for a press of its own.
    const these = rows;
    let done = 0;
    setRunning(these.length);
    setStopped(undefined);
    setOutcomes(these, { state: 'pending' });
    void keep(these, (piece, answer) => {
      done += piece.length;
      setOutcomes(piece, { state: 'done', served: servedOf(answer) });
    })
      .catch((err: unknown) => {
        setOutcomes(these.slice(done), undefined);
        setStopped({
          done,
          count: these.length,
          // As a row's own press says a refusal, or that nothing answered (`act` in `QueueScreen`).
          reason:
            err instanceof DecisionRefusedError
              ? refusalWords(err.refusal)
              : err instanceof Error
                ? serverMessage(err)
                : t('common.requestFailed'),
        });
      })
      .finally(() => {
        setRunning(undefined);
        refresh();
      });
  };

  const offered = running !== undefined || rows.length > 1;
  const [count, pending] = [running ?? rows.length, busy || running !== undefined];
  if (!offered && stopped === undefined) return null;
  return (
    <div className="space-y-2">
      {offered && line !== undefined && <p className="text-sm text-gray-700">{line}</p>}
      {offered && (
        <HandsItsFocusOn>
          {armedLabel === undefined ? (
            <ActionButton pending={pending} onClick={press}>
              {label(count)}
            </ActionButton>
          ) : (
            <ConfirmButton tone="outward" icon={icon} pending={pending} label={label(count)} armedLabel={armedLabel(count)} onClick={press} />
          )}
        </HandsItsFocusOn>
      )}
      {offered && under !== undefined && <p className="text-xs text-gray-600">{under}</p>}
      {stopped !== undefined && (
        <p role="alert">
          <Refused
            text={`${
              stopped.done === 0
                ? t('queue.keepAll.failed')
                : t('queue.keepAll.stopped', { done: String(stopped.done), count: String(stopped.count) })
            } ${stopped.reason}`}
          />
        </p>
      )}
    </div>
  );
};
