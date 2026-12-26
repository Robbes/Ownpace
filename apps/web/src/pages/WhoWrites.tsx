// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHO STILL WRITES TO A MAILBOX (ADR-0056; workplan 0188 §6).
 *
 * One page per mailbox, the same on both editions. Three things in turn:
 *
 * THE YES, WITH ITS NOTICE (§6.1). Until a yes was given the page shows what
 * will be read, what is kept, who sees it, how it is deleted, that nothing is
 * sent and how long it stays, and two buttons. Nothing is ticked beforehand
 * and *Not now* leaves nothing behind: it goes up to the migration's own
 * page, as the bar's arrow does, and never back in history, which for a link
 * opened from a mail is out of the product. The yes names the
 * notice the server handed this page, so a page left open across a change of
 * the notice is refused and reads the new one.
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
 * none is), how far the reading came, and the senders in three groups. Where
 * none is confirmed the page says so and where one is confirmed, and never
 * that the address stays: no row is not that news. A row is a name WITH its
 * domain, never a name alone: a name is whatever its sender wrote. The list
 * holds no link.
 *
 * ONE SENDER, OPENED (§6.3). The press reads that sender's last message again
 * from the old mailbox and shows what its own lines offer: a link the person
 * opens, a mail from the person's own mail program. Ownpace sends nothing.
 * A link is the server's, shown with its host; this page builds none. Where
 * the old provider did not confirm the sender, none is shown and the page
 * says why. Then the person marks what they did.
 *
 * A failed read says so, never an empty list (hard rule 9), and a refusal is
 * the server's sentence in the reader's language.
 *
 * A MIGRATION'S LIST, OR ONE MADE FROM AN ACCOUNT (§12). The same page serves
 * both: under a migration (`/mappings/‹id›/who-writes`), or, for an account
 * that is in no migration, under the menu's page
 * (`/who-writes/accounts/‹id›`). What differs is what the yes says. An
 * account is with no person, so its yes also says whose mailbox it is, in a
 * first line of its own, and its list is kept 90 days from that yes: other
 * words, and so another notice, which the server names. There the page has
 * no migration's bar above it, so its heading is the page's first, and *Not
 * now* goes back to Accounts. An account that was put into a migration since
 * has its list on that migration's page, and the page goes there.
 */

import React from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useFormatters, useT, type StringKey } from '../i18n/index.tsx';
import { GuideLink } from '../components/GuideLink.tsx';
import { whoWritesPath } from '../components/WhoWritesEntry.tsx';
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

/** The yes, with its notice (§6.1). */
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
  return (
    <section aria-labelledby="who-writes-heading" className="mt-4 rounded-lg border border-gray-200 bg-white p-4 sm:p-6">
      <ul className="list-disc space-y-2 pl-5 text-sm text-gray-800">
        {/* An account is with no person: the yes says whose mailbox it is (§12). */}
        {ofAccount && <li className="font-medium">{t('whoWrites.yes.yours', { address: list.mailbox })}</li>}
        <li>{t('whoWrites.yes.read', { address: list.mailbox })}</li>
        <li>{t('whoWrites.yes.kept')}</li>
        <li>{t(isSelfHost() ? 'whoWrites.yes.sees.appliance' : 'whoWrites.yes.sees')}</li>
        <li>{t('whoWrites.yes.delete')}</li>
        <li>{t('whoWrites.yes.sends')}</li>
        <li>{t(ofAccount ? 'whoWrites.yes.howLong.account' : 'whoWrites.yes.howLong')}</li>
      </ul>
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
      <p className="flex items-center gap-2 text-sm text-gray-700" aria-live="polite">
        {reading && <Loader2 className="h-4 w-4 animate-spin text-gray-400" aria-hidden="true" />}
        <span>{line}</span>
      </p>
      {!reading && cannotStart !== null && <p className="mt-2 text-sm text-gray-800">{t(CANNOT_START[cannotStart])}</p>}
      {!reading && cannotStart === null && (
        <button type="button" className={`${BUTTON} mt-2`} disabled={busy} onClick={() => void onScan()}>
          {t(state === 'never' ? 'whoWrites.scan.start' : state === 'stopped' ? 'whoWrites.scan.goOn' : 'whoWrites.scan.again')}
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
  onMarked: () => void;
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
      await markSender(which, sender.id, action);
      onMarked();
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
  return (
    <div className="mt-3 rounded-lg bg-gray-50 p-3 text-sm text-gray-800">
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
              {sender.lastSeenAt !== null && (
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

/** One row: the name with its domain, the last day, how many, how often, and the mark. */
const SenderRow: React.FC<{
  which: WhoWritesAt;
  listKey: string;
  sender: Sender;
  open: boolean;
  onToggle: () => void;
  onMarked: () => void;
}> = ({ which, listKey, sender, open, onToggle, onMarked }) => {
  const t = useT();
  const f = useFormatters();
  const name = nameOf(sender);
  const facts = [
    sender.lastSeenAt === null ? null : t('whoWrites.row.last', { day: f.day(sender.lastSeenAt.slice(0, 10)) }),
    sender.messages === 1 ? t('whoWrites.row.count.one') : t('whoWrites.row.count.many', { count: f.number(sender.messages) }),
    sender.howOften === null || OFTEN[sender.howOften] === undefined ? null : t(OFTEN[sender.howOften]!),
  ].filter((fact): fact is string => fact !== null);
  return (
    <li className="rounded-lg border border-gray-200 bg-white p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words text-sm font-medium text-gray-900">{name}</p>
          <p className="text-xs text-gray-600">{facts.join(' · ')}</p>
        </div>
        <div className="flex items-center gap-2">
          {sender.mark !== null && MARK[sender.mark] !== undefined && (
            <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-800">{t(MARK[sender.mark]!)}</span>
          )}
          <button
            type="button"
            className={BUTTON}
            aria-expanded={open}
            aria-label={open ? undefined : t('whoWrites.row.openFor', { name })}
            onClick={onToggle}
          >
            {t(open ? 'whoWrites.row.close' : 'whoWrites.row.open')}
          </button>
        </div>
      </div>
      {open && <SenderOpened which={which} listKey={listKey} sender={sender} onMarked={onMarked} />}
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
        <button type="button" className={BUTTON} onClick={() => setArmed(true)}>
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
    if (await press('yes', () => giveWhoWritesConsent(which, data.notice))) await scan();
  };
  const remove = async (): Promise<void> => {
    if (await press('delete', () => deleteWhoWrites(which))) setOpen(null);
  };
  const failedAt = (at: 'yes' | 'scan' | 'delete'): unknown => (failed?.at === at ? failed.error : null);

  const senders = data?.senders ?? [];
  const finishedWithNothing = data?.scan?.state === 'finished' && senders.length === 0;

  // The account was put into a migration since: its list is that migration's now, and is there.
  const itsMigration = ofAccount ? migrationOfTheList(error) : null;
  if (itsMigration !== null) return <Navigate to={whoWritesPath(itsMigration)} replace />;

  const heading = t('whoWrites.heading', { address: data?.mailbox ?? '…' });
  return (
    <div className="max-w-3xl">
      {ofAccount ? (
        // No migration's bar stands above an account's list: this is the page's first heading.
        <h1 id="who-writes-heading" className="text-2xl font-bold text-gray-900">
          {heading}
        </h1>
      ) : (
        <>
          <p className="text-sm text-gray-600">{t('whoWrites.name')}</p>
          <h2 id="who-writes-heading" className="text-lg font-semibold text-gray-900">
            {heading}
          </h2>
        </>
      )}

      {isLoading && (
        <p role="status" className="mt-6">
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" aria-hidden="true" />
          <span className="sr-only">{t('common.loading')}</span>
        </p>
      )}
      {error != null && <Said what={t('whoWrites.loadFailed')} error={error} />}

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
          {GROUPS.map(({ kind, title }) => {
            const rows = senders.filter((sender) => sender.kind === kind);
            if (rows.length === 0) return null;
            return (
              <section key={kind} aria-labelledby={`who-writes-${kind}`} className="mt-6">
                <h3 id={`who-writes-${kind}`} className="text-base font-semibold text-gray-900">
                  {t(title)}
                </h3>
                <ul className="mt-2 space-y-2">
                  {rows.map((sender) => (
                    <SenderRow
                      key={sender.id}
                      which={which}
                      listKey={listKey}
                      sender={sender}
                      open={open === sender.id}
                      onToggle={() => setOpen((now) => (now === sender.id ? null : sender.id))}
                      onMarked={() => void refresh()}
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
          letters): the guide this page is the tool for (0188 T0). And every
          mailbox of the reader's, on the menu's page. Only once this
          mailbox's answer is in: a page that was refused (the list is not
          turned on here, the mailbox is somebody else's) offers nothing. */}
      {data && (
        <div className="mt-6 border-t border-gray-200 pt-4 text-sm">
          <GuideLink handle="new-address#tell-them" className="block text-blue-700 hover:underline" />
          <Link to="/who-writes" className="mt-2 block text-blue-700 hover:underline">
            {t('whoWrites.overview.all')}
          </Link>
        </div>
      )}
    </div>
  );
};

export default WhoWrites;
