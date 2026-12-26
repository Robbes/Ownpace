// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHO STILL WRITES TO A MAILBOX (ADR-0056; workplan 0188 §6).
 *
 * One page per mailbox, the same on both editions. Three things in turn:
 *
 * THE YES, WITH ITS NOTICE (§6.1). Until a yes was given the page shows what
 * will be read, what is kept, who sees it, that nothing is sent, and how long
 * it stays and how it is deleted, and two buttons. Five lines, each a label
 * and what it says, in the order of the privacy policy's §4.7, which on
 * managed is linked beside the yes as it is wherever a person hands Ownpace
 * something (workplan 0139 T4); not on the appliance, whose owner that
 * policy is not for, and not for an account's list, whose term the policy
 * does not say yet (§12.6). Nothing is ticked beforehand and *Not now* leaves
 * nothing behind: it goes up to the migration's own page, as the bar's arrow
 * does, and never back in history, which for a link opened from a mail is
 * out of the product.
 *
 * THE YES NAMES THE NOTICE THESE WORDS ARE (`correspondentNoticeFor`), the
 * one this build of the page shows, and not the one the server last named.
 * So a page left open across a change of the notice is refused, whenever it
 * last asked the server, and reads the new words after a reload: no row says
 * yes to words its person did not have in front of them.
 *
 * NOTHING IS ASKED THAT CANNOT BE DONE. No list is made once its 90 days
 * are over, and the server says so beforehand (`cannotStart`). Then the page
 * asks no yes: it shows the notice and says why, in the place of the two
 * buttons. A list that is still there keeps what it shows, and its start
 * button gives way to the same sentence. The owner's first reading on the
 * OTA stack (2026-12-26) was a yes, and then a refusal that looked like a
 * fault: the reading then still waited for the first copy of the mailbox's
 * mail, which it no longer does.
 *
 * THE LIST (§6.2). Which of the two it is (a new address is confirmed, or
 * none is), how far the reading came, how many senders are settled, and the
 * senders in three groups. Where none is confirmed the page says so and
 * where one is confirmed, and never that the address stays: no row is not
 * that news. A row is a name WITH its domain, never a name alone: a name is
 * whatever its sender wrote. The list holds no link.
 *
 * A LIST TO WORK DOWN, AS THE SHARING CHECKLIST IS (the review of
 * 2026-12-26). A row is one press that opens it, with a mark before its
 * name that says whether it is settled, as a row of that checklist has; a
 * settled row is quieter, and the count above says how many are. Until then
 * each row carried a button of its own, *What can I do?*, and was about 120
 * pixels high on a phone, where it is about 75 now: sixty senders were nine
 * screens, and are under six.
 *
 * ONE SENDER, OPENED (§6.3). The press reads that sender's last message again
 * from the old mailbox and shows what its own lines offer: a link the person
 * opens, a mail from the person's own mail program. Ownpace sends nothing.
 * A link is the server's, shown with its host; this page builds none. Where
 * the old provider did not confirm the sender, none is shown and the page
 * says why. Then the person marks what they did, and the row closes on that
 * mark: the next sender is the next press.
 *
 * A failed read says so, never an empty list (hard rule 9), and a refusal is
 * the server's sentence in the reader's language. Each in the shape the
 * queues give it: a failure red, a refusal amber, since a refusal is the
 * product working (`WhoWritesNotRead`). No heading names a mailbox the
 * page does not know: under a migration the bar names the screen, and an
 * account's page says the page's name until its answer is in.
 *
 * A MIGRATION'S LIST, OR ONE MADE FROM AN ACCOUNT (§12). The same page serves
 * both: under a migration (`/mappings/‹id›/who-writes`), or, for an account
 * that is in no migration, under the menu's page
 * (`/who-writes/accounts/‹id›`). What differs is what the yes says. An
 * account is with no person, so its yes also says whose mailbox it is, in a
 * first line of its own, and its list is kept 90 days from that yes: other
 * words, and so another notice. There the page has no migration's bar above
 * it, so its heading is the page's first, with the way back to the menu's
 * page above it, as a person's page has to Migrations, and *Not now* goes
 * back to Accounts. An account that was put into a migration since has its
 * list on that migration's page, and the page goes there.
 */

import React from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, ChevronDown, ChevronRight, CircleDashed, Loader2 } from 'lucide-react';
import { correspondentNoticeFor } from '@openmig/shared';
import { useFormatters, useT, type StringKey } from '../i18n/index.tsx';
import { GuideLink } from '../components/GuideLink.tsx';
import LegalLinks from '../components/LegalLinks.tsx';
import { whoWritesPath } from '../components/WhoWritesEntry.tsx';
import { WhoWritesNotRead } from '../components/WhoWritesNotRead.tsx';
import { serverMessage } from '../services/api.ts';
import { isSelfHost } from '../services/edition.ts';
import {
  deleteWhoWrites,
  fetchSender,
  fetchWhoWrites,
  giveWhoWritesConsent,
  markSender,
  startWhoWritesScan,
  type Sender,
  type SenderAction,
  type SenderDetail,
  type SenderWay,
  type WhoWritesAddress,
  type WhoWritesAt,
  type WhoWritesCannotStart,
  type WhoWritesList,
  type WhoWritesScan,
} from '../services/correspondent-service.ts';

const BUTTON =
  'min-h-[44px] rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-800 hover:bg-gray-50 disabled:opacity-50';
const PRIMARY =
  'min-h-[44px] rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50';
/** A press that leads to a delete, before its confirmation: red words, as *Delete* on the Accounts page. */
const LEADS_TO_DELETE =
  'min-h-[44px] rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50';

/** How often the page asks again while a reading is under way. */
const WHILE_READING_MS = 3000;

const underWay = (scan: WhoWritesScan | null | undefined): boolean =>
  scan?.state === 'queued' || scan?.state === 'reading';

/** The server's category of a stop, in the page's words; one it does not know is said as a failure. */
const STOPPED: Readonly<Record<string, StringKey>> = {
  time: 'whoWrites.stopped.time',
  source_refused: 'whoWrites.stopped.source_refused',
  access_ended: 'whoWrites.stopped.access_ended',
  source_cannot: 'whoWrites.stopped.source_cannot',
  switched_off: 'whoWrites.stopped.switched_off',
  held: 'whoWrites.stopped.held',
  interrupted: 'whoWrites.stopped.interrupted',
  failed: 'whoWrites.stopped.failed',
};

const GROUPS: ReadonlyArray<{ readonly kind: Sender['kind']; readonly title: StringKey }> = [
  { kind: 'list', title: 'whoWrites.group.list' },
  { kind: 'automated', title: 'whoWrites.group.automated' },
  { kind: 'unsure', title: 'whoWrites.group.unsure' },
];

const OFTEN: Readonly<Record<string, StringKey>> = {
  daily: 'whoWrites.often.daily',
  weekly: 'whoWrites.often.weekly',
  monthly: 'whoWrites.often.monthly',
  less: 'whoWrites.often.less',
};

const MARK: Readonly<Record<string, StringKey>> = {
  stopped: 'whoWrites.mark.stopped',
  moved: 'whoWrites.mark.moved',
  kept: 'whoWrites.mark.kept',
};

/** Why no reading can start now, in the page's words: the doors' own refusals, said beforehand. */
const CANNOT_START: Readonly<Record<NonNullable<WhoWritesCannotStart>, StringKey>> = {
  term_over: 'whoWrites.scan.termOver',
};

const WITHHELD: Readonly<Record<string, StringKey>> = {
  not_confirmed: 'whoWrites.withheld.not_confirmed',
  message_gone: 'whoWrites.withheld.message_gone',
};

/** A sender as a row names it: its name with its domain, or the domain alone. */
function nameOf(sender: Pick<Sender, 'name' | 'domain'>): string {
  return sender.name === null || sender.name === '' ? sender.domain : `${sender.name} (${sender.domain})`;
}

/** A refusal or a failure under the thing it is about: what failed, and the server's sentence. */
const Said: React.FC<{ what: string; error: unknown }> = ({ what, error }) => (
  <p role="alert" className="mt-2 text-sm text-amber-800">
    <span className="font-medium">{what}</span> {serverMessage(error)}
  </p>
);

/** The yes, with its notice (§6.1): five lines, each a label and what it says. */
const TheYes: React.FC<{ list: WhoWritesList; onYes: () => Promise<void>; failed: unknown; busy: boolean }> = ({
  list,
  onYes,
  failed,
  busy,
}) => {
  const t = useT();
  const navigate = useNavigate();
  const ofAccount = list.of === 'account';
  // Up, as the bar's arrow goes: to the migration's own page, or to Accounts.
  const up = list.mappingId !== null ? `/mappings/${encodeURIComponent(list.mappingId)}` : '/connections';
  // In the order the privacy policy's §4.7 says them.
  const lines: ReadonlyArray<{ readonly label: StringKey; readonly says: string }> = [
    { label: 'whoWrites.yes.read.label', says: t('whoWrites.yes.read', { address: list.mailbox }) },
    { label: 'whoWrites.yes.kept.label', says: t('whoWrites.yes.kept') },
    { label: 'whoWrites.yes.sees.label', says: t(isSelfHost() ? 'whoWrites.yes.sees.appliance' : 'whoWrites.yes.sees') },
    { label: 'whoWrites.yes.sends.label', says: t('whoWrites.yes.sends') },
    { label: 'whoWrites.yes.howLong.label', says: t(ofAccount ? 'whoWrites.yes.howLong.account' : 'whoWrites.yes.howLong') },
  ];
  return (
    <section aria-labelledby="who-writes-heading" className="mt-4 rounded-lg border border-gray-200 bg-white p-4 sm:p-6">
      {/* An account is with no person: the yes says whose mailbox it is, first (§12). */}
      {ofAccount && <p className="mb-3 text-sm font-medium text-gray-900">{t('whoWrites.yes.yours', { address: list.mailbox })}</p>}
      <dl className="space-y-2 text-sm">
        {lines.map(({ label, says }) => (
          <div key={label}>
            <dt className="inline font-medium text-gray-900">{t(label)}</dt>{' '}
            <dd className="inline text-gray-800">{says}</dd>
          </div>
        ))}
      </dl>
      {list.cannotStart !== null ? (
        // No yes is asked for a reading that cannot start.
        <p className="mt-4 text-sm text-gray-800">{t(CANNOT_START[list.cannotStart])}</p>
      ) : (
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className={PRIMARY} disabled={busy} onClick={() => void onYes()}>
            {t(ofAccount ? 'whoWrites.yes.button.account' : 'whoWrites.yes.button')}
          </button>
          <button type="button" className={BUTTON} disabled={busy} onClick={() => navigate(up)}>
            {t('whoWrites.yes.notNow')}
          </button>
        </div>
      )}
      {failed != null && <Said what={t('whoWrites.yes.failed')} error={failed} />}
      {/* The policy these lines are the short of (its §4.7), beside the yes
          (0139 T4). Not on the appliance, whose owner it is not for; and not
          for an account's list, whose term it does not say yet (§12.6). */}
      {!isSelfHost() && !ofAccount && (
        <p className="mt-3 text-sm text-gray-500">
          {t('whoWrites.yes.policy')} <LegalLinks pages={['privacy']} />
        </p>
      )}
    </section>
  );
};

/**
 * Which of the two it is (§1.2): a new address is confirmed, or none is. Never
 * that the address stays. An account in no migration has nowhere to confirm
 * one yet, and its list says that and not where a migration's person does it
 * (§12).
 */
const WhichOfTheTwo: React.FC<{ address: WhoWritesAddress; ofAccount: boolean }> = ({ address, ofAccount }) => {
  const t = useT();
  return (
    <p className="mt-3 text-sm text-gray-800">
      {address.changes
        ? t('whoWrites.address.changes', { new: address.newAddress })
        : t(ofAccount ? 'whoWrites.address.notConfirmed.account' : 'whoWrites.address.notConfirmed')}
    </p>
  );
};

/**
 * How far the reading came, and the button that starts the next one. Where
 * none can start (the list's 90 days are over), why is said in the button's
 * place: a press would only be refused.
 */
const TheReading: React.FC<{
  scan: WhoWritesScan | null;
  cannotStart: WhoWritesCannotStart;
  onScan: () => Promise<void>;
  refused: unknown;
  busy: boolean;
}> = ({ scan, cannotStart, onScan, refused, busy }) => {
  const t = useT();
  const f = useFormatters();
  const state = scan?.state ?? 'never';
  const reading = state === 'queued' || state === 'reading';
  const stopped = state === 'stopped';
  let line: React.ReactNode;
  if (scan === null || state === 'never') line = t('whoWrites.scan.never');
  else if (state === 'queued') line = t('whoWrites.scan.queued');
  else if (state === 'reading') {
    line =
      scan.foldersTotal === null
        ? t('whoWrites.scan.readingNoTotal')
        : t('whoWrites.scan.reading', {
            read: f.number(scan.foldersRead),
            total: f.number(scan.foldersTotal),
            messages: f.number(scan.messagesRead),
          });
  } else if (state === 'finished') {
    line = t('whoWrites.scan.finished', {
      day: scan.endedAt === null ? '' : f.dateTime(scan.endedAt),
      messages: f.number(scan.messagesRead),
      from: scan.periodFrom === null ? '' : f.day(scan.periodFrom.slice(0, 10)),
    });
  } else {
    line = (
      <>
        {t('whoWrites.scan.stopped', { read: f.number(scan.foldersRead), total: f.number(scan.foldersTotal ?? 0) })}{' '}
        {t(STOPPED[scan.stoppedBecause ?? ''] ?? 'whoWrites.stopped.failed')}
      </>
    );
  }
  return (
    <div className="mt-3">
      {/* A reading that stopped short is amber, as a refusal is: the list below is not whole,
          and *Go on* is what it waits for. Every other state is a plain line. */}
      <p className={`flex items-start gap-2 text-sm ${stopped ? 'text-amber-800' : 'text-gray-700'}`} aria-live="polite">
        {reading && <Loader2 className="mt-0.5 h-4 w-4 flex-shrink-0 animate-spin text-gray-400" aria-hidden="true" />}
        {stopped && <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />}
        <span>{line}</span>
      </p>
      {!reading && cannotStart !== null && <p className="mt-2 text-sm text-gray-800">{t(CANNOT_START[cannotStart])}</p>}
      {!reading && cannotStart === null && (
        <button type="button" className={`${BUTTON} mt-2`} disabled={busy} onClick={() => void onScan()}>
          {t(state === 'never' ? 'whoWrites.scan.start' : stopped ? 'whoWrites.scan.goOn' : 'whoWrites.scan.again')}
        </button>
      )}
      {refused != null && <Said what={t('whoWrites.scan.refused')} error={refused} />}
    </div>
  );
};

/** One way a sender's own mail offers. The link is the server's; nothing here builds one. */
const Way: React.FC<{ way: SenderWay }> = ({ way }) => {
  const t = useT();
  if (way.kind === 'mail') {
    return (
      <a className="text-blue-700 underline" href={way.href}>
        {t('whoWrites.way.mail', { address: way.address })}
      </a>
    );
  }
  return (
    <a className="text-blue-700 underline" href={way.url} target="_blank" rel="noopener noreferrer nofollow">
      {way.kind === 'link' ? t('whoWrites.way.link', { host: way.host }) : t('whoWrites.way.providerPage', { provider: way.provider })}
    </a>
  );
};

/** One sender, opened (§6.3): read again from its last message. */
const SenderOpened: React.FC<{
  which: WhoWritesAt;
  /** This list's own key in the page's cache. */
  listKey: string;
  sender: Sender;
  /** The mark went through: what was marked, and the sender's row as the server answered it. */
  onMarked: (action: SenderAction, row: Sender) => void;
}> = ({ which, listKey, sender, onMarked }) => {
  const t = useT();
  const f = useFormatters();
  const { data, error, isLoading } = useQuery<SenderDetail>({
    queryKey: ['who-writes', listKey, 'sender', sender.id],
    queryFn: () => fetchSender(which, sender.id),
    // Read at the press and never kept: a second opening reads again.
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<unknown>(null);
  const mark = async (action: SenderAction): Promise<void> => {
    setBusy(true);
    setFailed(null);
    try {
      onMarked(action, await markSender(which, sender.id, action));
    } catch (err) {
      setFailed(err);
    } finally {
      setBusy(false);
    }
  };
  const address = data?.address;
  const actions: ReadonlyArray<{ action: SenderAction; label: StringKey }> = [
    { action: 'stopped', label: 'whoWrites.do.stopped' },
    // Only where the address changes (§1.2): the server refuses it otherwise.
    ...(address?.changes ? [{ action: 'moved' as const, label: 'whoWrites.do.moved' as const }] : []),
    { action: 'kept', label: 'whoWrites.do.kept' },
    ...(sender.mark !== null ? [{ action: 'cleared' as const, label: 'whoWrites.do.cleared' as const }] : []),
  ];
  // The mail's own link at its bottom is the way where its header lines offer no page to
  // open (§6.3). Beside a page that can be opened it is one way too many.
  const offersAPage = data?.ways.some((way) => way.kind !== 'mail') ?? false;
  return (
    <div className="mx-3 mb-3 rounded-lg bg-gray-50 p-3 text-sm text-gray-800">
      {isLoading && (
        <p className="flex items-center gap-2 text-gray-600">
          <Loader2 className="h-4 w-4 animate-spin text-gray-400" aria-hidden="true" />
          {t('whoWrites.sender.reading')}
        </p>
      )}
      {error != null && <Said what={t('whoWrites.sender.failed')} error={error} />}
      {data && (
        <>
          {data.withheld !== null && (
            <p className="text-amber-900">
              {t(WITHHELD[data.withheld] ?? 'whoWrites.withheld.message_gone', { domain: sender.domain })}
            </p>
          )}
          {data.withheld === null && (
            <>
              <p className="font-medium">{t('whoWrites.sender.nothingSent')}</p>
              {data.ways.length === 0 ? (
                <p className="mt-1 text-gray-700">{t('whoWrites.way.none')}</p>
              ) : (
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {data.ways.map((way, i) => (
                    <li key={i}>
                      <Way way={way} />
                    </li>
                  ))}
                </ul>
              )}
              {!offersAPage && sender.lastSeenAt !== null && (
                <p className="mt-2 text-gray-700">{t('whoWrites.way.inMail', { day: f.day(sender.lastSeenAt.slice(0, 10)) })}</p>
              )}
            </>
          )}
          {data.address.changes && (
            <p className="mt-2 text-gray-700">{t('whoWrites.way.keep', { new: data.address.newAddress })}</p>
          )}
        </>
      )}
      <fieldset className="mt-3" disabled={busy}>
        <legend className="text-sm font-medium text-gray-900">{t('whoWrites.do.label')}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {actions.map(({ action, label }) => (
            <button key={action} type="button" className={BUTTON} onClick={() => void mark(action)}>
              {t(label)}
            </button>
          ))}
        </div>
      </fieldset>
      {failed != null && <Said what={t('whoWrites.do.failed')} error={failed} />}
    </div>
  );
};

/**
 * One row: a press that opens the sender, with a mark that says whether it
 * is settled, the name with its domain, and under it what the person marked,
 * the last day, how many and how often. The row of the Sharing checklist,
 * with the press of its folders: one press a row, and nothing else to aim
 * at. The press's name is what the row says, so a screen reader hears the
 * sender, its facts and whether it opened.
 */
const SenderRow: React.FC<{
  which: WhoWritesAt;
  listKey: string;
  sender: Sender;
  open: boolean;
  onToggle: () => void;
  onMarked: (action: SenderAction, row: Sender) => void;
}> = ({ which, listKey, sender, open, onToggle, onMarked }) => {
  const t = useT();
  const f = useFormatters();
  const panel = React.useId();
  const press = React.useRef<HTMLButtonElement>(null);
  const name = nameOf(sender);
  const mark = sender.mark !== null ? MARK[sender.mark] : undefined;
  const facts = [
    sender.lastSeenAt === null ? null : t('whoWrites.row.last', { day: f.day(sender.lastSeenAt.slice(0, 10)) }),
    sender.messages === 1 ? t('whoWrites.row.count.one') : t('whoWrites.row.count.many', { count: f.number(sender.messages) }),
    sender.howOften === null || OFTEN[sender.howOften] === undefined ? null : t(OFTEN[sender.howOften]!),
  ].filter((fact): fact is string => fact !== null);
  const Fold = open ? ChevronDown : ChevronRight;
  return (
    <li className="rounded-lg border border-gray-200 bg-white">
      <button
        ref={press}
        type="button"
        // The grey under a pointer is the closed row's: an open one has its panel in that grey.
        className={`flex min-h-[44px] w-full items-start gap-2 rounded-lg p-3 text-left ${open ? '' : 'hover:bg-gray-50'}`}
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        onClick={onToggle}
      >
        <Fold className="mt-0.5 h-4 w-4 flex-shrink-0 text-gray-400" aria-hidden="true" />
        {mark !== undefined ? (
          <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" aria-hidden="true" />
        ) : (
          <CircleDashed className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-500" aria-hidden="true" />
        )}
        <span className="min-w-0 flex-1">
          <span className={`block break-words text-sm font-medium ${mark !== undefined ? 'text-gray-600' : 'text-gray-900'}`}>{name}</span>{' '}
          {mark !== undefined && (
            <>
              <span className="block text-xs font-medium text-emerald-800">{t(mark)}</span>{' '}
            </>
          )}
          <span className="block text-xs text-gray-600">{facts.join(' · ')}</span>
        </span>
      </button>
      {open && (
        <div id={panel}>
          <SenderOpened
            which={which}
            listKey={listKey}
            sender={sender}
            onMarked={(action, row) => {
              // A mark settles the sender, and the row closes on it: focus goes to
              // the row's own press, which stays, before the panel that held it goes.
              if (action !== 'cleared') press.current?.focus();
              onMarked(action, row);
            }}
          />
        </div>
      )}
    </li>
  );
};

/** *Delete this list*: one confirmation, and the yes goes with it. */
const DeleteTheList: React.FC<{ onDelete: () => Promise<void>; failed: unknown; busy: boolean }> = ({ onDelete, failed, busy }) => {
  const t = useT();
  const [armed, setArmed] = React.useState(false);
  return (
    <div className="mt-6 border-t border-gray-200 pt-4">
      {armed ? (
        <div role="group" aria-label={t('whoWrites.delete.confirm')}>
          <p className="text-sm text-gray-900">{t('whoWrites.delete.confirm')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-[44px] rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              disabled={busy}
              onClick={() => void onDelete()}
            >
              {t('whoWrites.delete.yes')}
            </button>
            <button type="button" className={BUTTON} disabled={busy} onClick={() => setArmed(false)}>
              {t('whoWrites.delete.no')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={LEADS_TO_DELETE} onClick={() => setArmed(true)}>
          {t('whoWrites.delete')}
        </button>
      )}
      {failed != null && <Said what={t('whoWrites.delete.failed')} error={failed} />}
    </div>
  );
};

/** The migration an account's refusal names: its list is on that migration's page (`in_a_migration`). */
function migrationOfTheList(error: unknown): string | null {
  const body = (error as { response?: { data?: { error?: unknown; mappingId?: unknown } } } | null)?.response?.data;
  return body?.error === 'in_a_migration' && typeof body.mappingId === 'string' && body.mappingId !== '' ? body.mappingId : null;
}

const WhoWrites: React.FC = () => {
  const { mappingId = '', accountId } = useParams<{ mappingId: string; accountId: string }>();
  const t = useT();
  const queryClient = useQueryClient();
  // Which list: a migration's, or one made from an account in no migration (§12).
  const ofAccount = accountId !== undefined && accountId !== '';
  const which: WhoWritesAt = React.useMemo(() => (ofAccount ? { accountId } : mappingId), [ofAccount, accountId, mappingId]);
  const listKey = ofAccount ? `account:${accountId}` : mappingId;
  const queryKey = React.useMemo(() => ['who-writes', listKey] as const, [listKey]);
  const { data, error, isLoading } = useQuery<WhoWritesList>({
    queryKey,
    queryFn: () => fetchWhoWrites(which),
    // While a reading is under way the list says how far it came.
    refetchInterval: (query) => (underWay(query.state.data?.scan) ? WHILE_READING_MS : false),
    retry: false,
  });
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<{ readonly at: 'yes' | 'scan' | 'delete'; readonly error: unknown } | null>(null);
  const [open, setOpen] = React.useState<string | null>(null);

  const refresh = (): Promise<void> => queryClient.invalidateQueries({ queryKey });
  const press = async (at: 'yes' | 'scan' | 'delete', act: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setFailed(null);
    try {
      await act();
      return true;
    } catch (err) {
      setFailed({ at, error: err });
      return false;
    } finally {
      setBusy(false);
      // A yes given or taken back changes what the overview says of this
      // mailbox (the menu's page, a person's page), so those are asked again
      // too: every key under `who-writes`, this page's own among them.
      await (at === 'scan' ? refresh() : queryClient.invalidateQueries({ queryKey: ['who-writes'] }));
    }
  };
  const scan = (): Promise<boolean> => press('scan', () => startWhoWritesScan(which));
  // The yes, and then the reading it was given for. No yes is asked where
  // no reading can start, so the reading starts with it. A start the server
  // refuses all the same (the pace on Free, a hold) is said under the list,
  // and the yes stands: it can be started later, or deleted.
  const yes = async (): Promise<void> => {
    if (data === undefined || data.cannotStart !== null) return;
    // The notice these words are, not the one the server last named: see the header.
    if (await press('yes', () => giveWhoWritesConsent(which, correspondentNoticeFor(data.of)))) await scan();
  };
  const remove = async (): Promise<void> => {
    if (await press('delete', () => deleteWhoWrites(which))) setOpen(null);
  };
  const failedAt = (at: 'yes' | 'scan' | 'delete'): unknown => (failed?.at === at ? failed.error : null);
  // A mark that went through: the row is the server's own answer, so it is shown at once,
  // and the list is asked again. A mark settles its sender and closes it; taking a mark
  // off leaves it open, for the mark that comes instead.
  const marked = (action: SenderAction, row: Sender): void => {
    queryClient.setQueryData<WhoWritesList>(queryKey, (list) =>
      list === undefined ? list : { ...list, senders: list.senders.map((sender) => (sender.id === row.id ? row : sender)) },
    );
    if (action !== 'cleared') setOpen(null);
    void refresh();
  };

  const senders = data?.senders ?? [];
  const finishedWithNothing = data?.scan?.state === 'finished' && senders.length === 0;
  const settled = senders.filter((sender) => sender.mark !== null).length;

  // The account was put into a migration since: its list is that migration's now, and is there.
  const itsMigration = ofAccount ? migrationOfTheList(error) : null;
  if (itsMigration !== null) return <Navigate to={whoWritesPath(itsMigration)} replace />;

  // The mailbox is named once the answer is in, and never as a gap in a question.
  const heading = data ? t('whoWrites.heading', { address: data.mailbox }) : null;
  // An account's page has its heading for the page's first, so its groups are the second level.
  const GroupHeading = ofAccount ? 'h2' : 'h3';
  return (
    <div className="max-w-3xl">
      {ofAccount ? (
        // No migration's bar stands above an account's list: this is the page's first heading,
        // with the way back to the menu's page above it, as a person's page has to Migrations.
        // Until the answer is in it says the page's name, and no way back to a page of that name.
        <>
          {data && (
            <Link to="/who-writes" className="inline-block text-sm text-blue-700 hover:underline">
              {t('whoWrites.back')}
            </Link>
          )}
          <h1 id="who-writes-heading" className={`${data ? 'mt-2 ' : ''}text-2xl font-bold text-gray-900`}>
            {heading ?? t('whoWrites.name')}
          </h1>
        </>
      ) : (
        // Under a migration the bar says the page's name; the page says only whose list this is.
        heading !== null && (
          <h2 id="who-writes-heading" className="text-lg font-semibold text-gray-900">
            {heading}
          </h2>
        )
      )}

      {isLoading && (
        <p role="status" className="mt-6">
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" aria-hidden="true" />
          <span className="sr-only">{t('common.loading')}</span>
        </p>
      )}
      {error != null && <WhoWritesNotRead error={error} />}

      {data && data.consent === null && <TheYes list={data} onYes={yes} failed={failedAt('yes')} busy={busy} />}

      {data && data.consent !== null && (
        <>
          <WhichOfTheTwo address={data.address} ofAccount={data.of === 'account'} />
          <TheReading
            scan={data.scan}
            cannotStart={data.cannotStart}
            onScan={async () => void (await scan())}
            refused={failedAt('scan')}
            busy={busy}
          />
          {finishedWithNothing && <p className="mt-4 text-sm text-gray-600">{t('whoWrites.empty')}</p>}
          {senders.length > 0 && (
            // How many are settled, as the Sharing checklist counts, and once, above the
            // senders, what opening one is for.
            <div className="mt-6">
              <p className="text-sm font-medium text-gray-900">
                {t('whoWrites.progress', { done: settled, total: senders.length })}
              </p>
              <p className="mt-1 text-sm text-gray-600">{t('whoWrites.list.how')}</p>
            </div>
          )}
          {GROUPS.map(({ kind, title }) => {
            const rows = senders.filter((sender) => sender.kind === kind);
            if (rows.length === 0) return null;
            return (
              // Named by its title alone; the count beside it is the heading's, as on the queues.
              <section key={kind} aria-labelledby={`who-writes-${kind}`} className="mt-4">
                <GroupHeading className="text-base font-semibold text-gray-900">
                  <span id={`who-writes-${kind}`}>{t(title)}</span> <span className="font-normal text-gray-500">({rows.length})</span>
                </GroupHeading>
                <ul className="mt-2 space-y-2">
                  {rows.map((sender) => (
                    <SenderRow
                      key={sender.id}
                      which={which}
                      listKey={listKey}
                      sender={sender}
                      open={open === sender.id}
                      onToggle={() => setOpen((now) => (now === sender.id ? null : sender.id))}
                      onMarked={marked}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
          <DeleteTheList onDelete={remove} failed={failedAt('delete')} busy={busy} />
        </>
      )}

      {/* The way by hand, and what no mailbox shows (passwords, the bank,
          letters): the guide this page is the tool for (0188 T0). And, under
          a migration, every mailbox of the reader's on the menu's page; an
          account's page has that way above its heading. Only once this
          mailbox's answer is in: a page that was refused (the list is not
          turned on here, the mailbox is somebody else's) offers nothing. */}
      {data && (
        <div className="mt-6 border-t border-gray-200 pt-4 text-sm">
          <GuideLink handle="new-address#tell-them" className="block text-blue-700 hover:underline" />
          {!ofAccount && (
            <Link to="/who-writes" className="mt-2 block text-blue-700 hover:underline">
              {t('whoWrites.overview.all')}
            </Link>
          )}
        </div>
      )}
    </div>
  );
};

export default WhoWrites;
