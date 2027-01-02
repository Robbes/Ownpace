// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * *Remove all old copies* on *Moved in the old account* (workplan 0058 T31).
 *
 * A folder that got another name is a row for each file in it, and each has an old copy in the new account beside the one
 * in its new place. The press for one is refused while so many wait, for so many at once can be a mistake in how the old
 * account was read. This press is for the rows where nothing of that is in doubt: the old account gives the file a number, and
 * both copies have the same one and the same content (`oldCopiesOf` in shared, which the server counts them by as well).
 *
 * IT IS AN ORDER, AND NOT A RUN OF THIS PAGE, as *Delete all of these here too* is one (`DeleteAllPanel`). Thousands of files
 * take longer than anybody keeps a page open. The migration's own passes carry it out, and the page says how far it is. So it
 * can be closed, and *Stop* is a press of its own that the pass under way obeys.
 *
 * ONE CONFIRMATION, A CONTROL OF ITS OWN, as there: it names how many, over the rows as they were when it opened. *Cancel*
 * comes first and has the focus, Escape closes it, and the click that ends a double click is no answer. What is sent is how
 * many there were and up to when they were told (`askedFor`). Where the server's list is another one by then, nothing goes.
 *
 * WHILE IT GOES THE ROWS HAVE NO BUTTONS. A press on one of them would run beside it. The line that says it is there from the
 * start, so a screen reader says what comes into it. The count stands beside that line and not in it, or it would be said
 * again every few seconds.
 *
 * AND THEN IT SAYS WHAT CAME OF IT: how many went, how many were left and why, and why it ended early where it did. Each of
 * those left is on the list still, with its own press. It stays until somebody presses again.
 */

import React from 'react';
import { Square, Trash2 } from 'lucide-react';
import { NO_ANSWER, OLD_COPIES_NOT_RUNNING, STOPPED_BY_HAND, askedFor, type ItemMove, type OldCopiesOrder } from '@openmig/shared';
import { useFormatters, useLocale, type StringKey } from '../../i18n/index.tsx';
import { DecisionRefusedError, fetchOldCopies, orderOldCopies, stopOldCopies } from '../../services/operating-service.ts';
import { serverMessage } from '../../services/api.ts';
import { confirmGuard } from './confirm-guard.ts';
import { refusedRemovalWords } from './DeleteAllPanel.tsx';
import { ActionButton, Refused } from './primitives.tsx';

/** How often the page asks how far an order is, while one goes. */
export const OLD_COPIES_POLL_MS = 4_000;

const askedAbout = ({ removed, stayed }: OldCopiesOrder): number => stayed.reduce((all, { count }) => all + count, removed);

/**
 * What is known of the last order, from the list as it was read and from what a press or a question was answered since.
 * The later order is the one there is, and of one order the answer that is further.
 */
export function theLatest(a: OldCopiesOrder | undefined, b: OldCopiesOrder | undefined): OldCopiesOrder | undefined {
  if (a === undefined || b === undefined) return a ?? b;
  if (a.orderedAt !== b.orderedAt) return Date.parse(a.orderedAt) > Date.parse(b.orderedAt) ? a : b;
  if ((a.state === 'going') !== (b.state === 'going')) return a.state === 'going' ? b : a;
  return askedAbout(a) >= askedAbout(b) ? a : b;
}

/** The order of one migration, as its list, its press and its status line know it. */
export interface OldCopiesHere {
  readonly order: OldCopiesOrder | undefined;
  /** An order is being carried out, or waits for the next pass. Then no row has a button. */
  readonly going: boolean;
  /** The press is on its way to the server. */
  readonly sending: boolean;
  readonly stopping: boolean;
  /** Why the last press, or the last *Stop*, was not taken. */
  readonly refused: string | undefined;
  /** How far it is could not be read, so many times in a row. */
  readonly unread: { readonly count: number; readonly error: string } | undefined;
  readonly press: (rows: readonly ItemMove[]) => void;
  readonly stop: () => void;
  /** Where the status line stands. Focus goes there when a button of this press goes with the focus in it. */
  readonly line: React.RefObject<HTMLParagraphElement | null>;
}

export function useOldCopies({
  mappingId,
  listed,
  closed,
  refresh,
  pollMs,
  keyFor,
}: {
  mappingId: string;
  /** What the list said of it when it was read. */
  listed: OldCopiesOrder | undefined;
  /** The migration is finished: no pass runs any more, so nothing goes on. */
  closed: boolean;
  /** Reads the list again. */
  refresh: () => void;
  pollMs: number;
  /** The page's own sentence for a refusal's code. */
  keyFor: (code: string) => StringKey | undefined;
}): OldCopiesHere {
  const { t, locale } = useLocale();
  const [answered, setAnswered] = React.useState<OldCopiesOrder>();
  const [sending, setSending] = React.useState(false);
  const [stopping, setStopping] = React.useState(false);
  const [refused, setRefused] = React.useState<string>();
  const [unread, setUnread] = React.useState<{ count: number; error: string }>();
  const line = React.useRef<HTMLParagraphElement>(null);

  const order = theLatest(listed, answered);
  const going = order?.state === 'going' && !closed;
  const byHand = order?.stoppedBecause === STOPPED_BY_HAND;

  const wordsOf = (err: unknown): string =>
    err instanceof DecisionRefusedError
      ? refusedRemovalWords(err.refusal, locale, t, keyFor)
      : err instanceof Error
        ? serverMessage(err)
        : t('common.requestFailed');
  // The timers below outlive the render they were made in, and read these as they are when they fire.
  const now = React.useRef({ refresh, wordsOf });
  now.current = { refresh, wordsOf };

  // HOW FAR IT IS, asked while it goes, and of its own door: the list itself can be thousands of rows.
  React.useEffect(() => {
    if (!going) return;
    let over = false;
    let misses = 0;
    let timer: ReturnType<typeof setTimeout>;
    const askLater = () => {
      timer = setTimeout(() => {
        fetchOldCopies(mappingId)
          .then(
            ({ oldCopies }) => {
              if (over) return;
              misses = 0;
              setUnread(undefined);
              setAnswered((before) => theLatest(before, oldCopies));
            },
            (err: unknown) => {
              if (!over) setUnread({ count: (misses += 1), error: now.current.wordsOf(err) });
            },
          )
          .finally(() => {
            if (!over) askLater();
          });
      }, pollMs);
    };
    askLater();
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, [going, mappingId, pollMs]);

  // AND ONCE IT IS OVER THE LIST IS READ AGAIN. After a *Stop* a moment later: what was under way then still ends, and is counted.
  const went = React.useRef(false);
  React.useEffect(() => {
    if (going) {
      went.current = true;
      return;
    }
    if (!went.current) return;
    went.current = false;
    setStopping(false);
    setUnread(undefined);
    const timer = setTimeout(() => now.current.refresh(), byHand ? pollMs : 0);
    return () => clearTimeout(timer);
  }, [going, byHand, pollMs]);

  const busy = React.useRef(false);
  const press = (rows: readonly ItemMove[]) => {
    const asked = askedFor(rows);
    if (asked === undefined || busy.current) return;
    busy.current = true;
    setSending(true);
    setRefused(undefined);
    orderOldCopies(mappingId, asked)
      .then(
        ({ oldCopies }) => setAnswered(oldCopies),
        (err: unknown) => {
          setRefused(wordsOf(err));
          // A list that changed is the usual reason, and then the page shows the old one.
          refresh();
        },
      )
      .finally(() => {
        busy.current = false;
        setSending(false);
      });
  };
  const stop = () => {
    if (stopping) return;
    setStopping(true);
    setRefused(undefined);
    stopOldCopies(mappingId).then(
      ({ oldCopies }) => setAnswered((before) => theLatest(before, oldCopies)),
      (err: unknown) => {
        setStopping(false);
        setRefused(wordsOf(err));
      },
    );
  };

  return { order, going, sending, stopping, refused, unread, press, stop, line };
}

/** When this goes while it has the focus, the focus goes on to where the person can read what became of it. */
export const HandsItsFocusOn: React.FC<{
  to: () => HTMLElement | null | undefined;
  className?: string;
  children: React.ReactNode;
}> = ({ to, className, children }) => {
  const place = React.useRef<HTMLDivElement>(null);
  const where = React.useRef(to);
  where.current = to;
  React.useLayoutEffect(() => {
    const here = place.current;
    return () => {
      if (here?.contains(document.activeElement)) where.current()?.focus();
    };
  }, []);
  return (
    <div ref={place} className={className}>
      {children}
    </div>
  );
};

/**
 * The press, and its confirmation. Beside *Leave them all where they are*, from two rows on: one row's own button says it.
 */
export const RemoveOldCopies: React.FC<{
  here: OldCopiesHere;
  /** The rows it is for, with nothing pressed for them on this page yet. */
  rows: readonly ItemMove[];
  /** A press on a row is on its way, so this one waits. */
  busy: boolean;
}> = ({ here, rows, busy }) => {
  const { t } = useLocale();
  const [armed, setArmed] = React.useState<{ readonly rows: readonly ItemMove[]; readonly at: number }>();
  const button = React.useRef<HTMLDivElement>(null);
  const dialog = React.useRef<HTMLDivElement>(null);
  const cancel = React.useRef<HTMLButtonElement>(null);
  const focusBack = React.useRef(false);
  const [question, lead] = [React.useId(), React.useId()];
  const offered = rows.length > 1;
  const asking = armed !== undefined && offered;

  React.useLayoutEffect(() => {
    if (armed) {
      cancel.current?.focus();
    } else if (focusBack.current) {
      focusBack.current = false;
      button.current?.querySelector('button')?.focus();
    }
  }, [armed]);

  // While the question stands the focus stays in it, but for the question of another migration on the same page.
  React.useEffect(() => {
    if (!asking) return;
    const keepIn = (event: FocusEvent) => {
      if (!(event.target instanceof Element) || event.target.closest('[role="alertdialog"]')) return;
      cancel.current?.focus();
    };
    document.addEventListener('focusin', keepIn);
    return () => document.removeEventListener('focusin', keepIn);
  }, [asking]);

  const close = () => {
    focusBack.current = true;
    setArmed(undefined);
  };
  const confirm = (event: React.MouseEvent<HTMLButtonElement>) => {
    // The second click of a double click, or one that landed as the question opened, is no answer.
    if (armed === undefined || event.detail > 1 || Date.now() - armed.at < confirmGuard.ms) return;
    close();
    here.press(armed.rows);
  };
  /** Tab and Shift+Tab go round its two buttons, and Escape closes it. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    const [first, last] = [buttons[0], buttons[buttons.length - 1]];
    const at = document.activeElement;
    if (event.shiftKey ? at === first || at === dialog.current : at === last || at === dialog.current) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  };

  if (!offered) return null;
  const count = String((asking ? armed.rows : rows).length);
  return (
    <HandsItsFocusOn to={() => here.line.current} className="mt-2">
      {asking ? (
        <div
          ref={dialog}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={question}
          aria-describedby={lead}
          tabIndex={-1}
          className="p-3 rounded-lg border border-red-300 bg-red-50 space-y-2 outline-none"
          onKeyDown={onKeyDown}
        >
          <p id={question} className="font-medium text-red-900 text-sm">
            {t('moves.removeAll.question', { count })}
          </p>
          <div id={lead} className="space-y-1 text-xs text-gray-700">
            <p>{t('moves.removeAll.lead.both')}</p>
            <p>{t('moves.removeAll.lead.only')}</p>
            <p>{t('moves.removeAll.lead.stays')}</p>
            <p>{t('moves.removeAll.lead.bin')}</p>
          </div>
          {/* Cancel first, and focused: the end of a double click lands on nothing that removes. */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              ref={cancel}
              type="button"
              onClick={close}
              className="inline-flex items-center px-3 py-1 text-xs font-medium rounded border border-gray-300 text-gray-700 bg-white hover:bg-gray-50"
            >
              {t('moves.removeAll.no')}
            </button>
            <button
              type="button"
              onClick={confirm}
              className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded border border-red-600 bg-red-600 text-white hover:bg-red-700"
            >
              <Trash2 className="w-3 h-3" />
              {t('moves.removeAll.yes', { count })}
            </button>
          </div>
        </div>
      ) : (
        <div ref={button}>
          <ActionButton pending={busy || here.sending} onClick={() => setArmed({ rows, at: Date.now() })}>
            <Trash2 className="w-3 h-3 text-red-700" />
            <span className="text-red-700">{t('moves.removeAll', { count })}</span>
          </ActionButton>
        </div>
      )}
      {here.refused !== undefined && !asking && (
        <p role="alert" className="mt-2">
          <Refused text={here.refused} />
        </p>
      )}
    </HandsItsFocusOn>
  );
};

/** Why the last order ended before its end, in the reader's language. */
function whyItEnded(because: string, t: (key: StringKey) => string, keyFor: (code: string) => StringKey | undefined): string {
  if (because === NO_ANSWER) return t('moves.removeAll.stopped.noAnswer');
  if (because === OLD_COPIES_NOT_RUNNING.error) return t('moves.removeAll.stopped.finished');
  const key = keyFor(because);
  return key === undefined ? because : t(key);
}

/**
 * How far the last order is, or what came of it: above the list, and there with an empty one as well, since that is what a
 * list is once all of them went.
 */
export const OldCopiesStatus: React.FC<{
  here: OldCopiesHere;
  /** The migration is paused. The order says so itself where a pass runs and copies no files (`waits`). */
  paused: boolean;
  keyFor: (code: string) => StringKey | undefined;
}> = ({ here, paused, keyFor }) => {
  const { t } = useLocale();
  const { dateTime } = useFormatters();
  const { order, going } = here;
  // One that a finished migration left halfway is over too. Nothing ever said when.
  const over = order !== undefined && !going && (order.endedAt !== undefined || order.removed > 0);
  const left = over ? order.stayed : [];
  const leftInAll = left.reduce((all, { count }) => all + count, 0);
  return (
    <div data-old-copies className={going || over ? 'mb-4 space-y-1 text-sm' : undefined}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p
          ref={here.line}
          role="status"
          tabIndex={-1}
          className="text-gray-900 rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          {going && (
            <>
              {t('moves.removeAll.going')} {t(paused || order?.waits ? 'moves.removeAll.going.waits' : 'moves.removeAll.going.byItself')}
              {here.stopping && ` ${t('moves.removeAll.stopping')}`}
            </>
          )}
          {over && (
            <>
              {order.removed === 0
                ? t('moves.removeAll.removed.none')
                : order.removed === 1
                  ? t('moves.removeAll.removed.one')
                  : t('moves.removeAll.removed.many', { count: String(order.removed) })}
              {order.stoppedBecause === STOPPED_BY_HAND && ` ${t('moves.removeAll.stoppedByHand')}`}
              {order.stoppedBecause !== undefined &&
                order.stoppedBecause !== STOPPED_BY_HAND &&
                ` ${t('moves.removeAll.stopped')} ${whyItEnded(order.stoppedBecause, t, keyFor)}`}
            </>
          )}
        </p>
        {over && order.endedAt !== undefined && (
          <time dateTime={order.endedAt} className="text-xs text-gray-500">
            ({dateTime(order.endedAt)})
          </time>
        )}
        {going && order !== undefined && (
          <span className="text-gray-700">
            {askedAbout(order) === 0
              ? t('moves.removeAll.notYet')
              : t('moves.removeAll.soFar', { removed: String(order.removed), count: String(order.count) })}
          </span>
        )}
        {going && (
          <HandsItsFocusOn to={() => here.line.current}>
            <ActionButton pending={here.stopping} onClick={here.stop}>
              {!here.stopping && <Square className="w-3 h-3" />}
              {t('moves.removeAll.stop')}
            </ActionButton>
          </HandsItsFocusOn>
        )}
      </div>
      {going && here.unread !== undefined && here.unread.count > 1 && (
        <p className="text-xs text-amber-800">
          {t('moves.removeAll.unread', { count: String(here.unread.count) })} {here.unread.error}
        </p>
      )}
      {going && here.refused !== undefined && (
        <p role="alert">
          <Refused text={here.refused} />
        </p>
      )}
      {leftInAll > 0 && (
        <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900">
          <p className="font-medium">
            {leftInAll === 1 ? t('moves.removeAll.left.one') : t('moves.removeAll.left.many', { count: String(leftInAll) })}
          </p>
          <ul className="mt-1 space-y-1">
            {left.map(({ code, count }) => {
              const key = code === NO_ANSWER ? 'moves.refused.noAnswer' : keyFor(code);
              return (
                <li key={code}>
                  <span className="font-medium">{count}:</span> {key === undefined ? code : t(key)}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
