// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The sharing checklist (ADR-0032, workplan 0052).
 *
 * Every grant the §14.2 inventory discovered, as a list the owner WORKS
 * rather than a report the owner reads: open rows wait, settled rows keep who
 * decided and when, and the progress line says how much is left. Three ways
 * to settle a row — and only one of them is the tool acting:
 *
 *  - **apply**: re-create the share on the target through its own share API.
 *    The target then notifies the grantee itself; the button says so, because
 *    pressing it sends a real invitation to a real person. That is why apply
 *    gets the two-step arm-then-confirm ceremony (outward-facing, ADR-0032),
 *    and why the grantee address sits in an editable field beside it — the
 *    machine proposes the source's address, a person confirms or corrects it
 *    (§6) before anything is sent. A calendar is shared over CalDAV instead
 *    (workplan 0171 T7): with an account there, whole, and whether anybody is
 *    told is the target's to say, so its press and its note have their own words.
 *  - **done**: the owner did it by hand on the target and ticks it off.
 *  - **skip**: it deliberately does not carry over; recorded, not forgotten.
 *
 * Before the switch there is no **apply**, and one line near the top says so
 * (workplan 0052 T10). The list says which kinds of share wait, by the gate
 * that the press itself is held to (`beforeCutover`).
 *
 * Every refusal the server answers with renders verbatim — the gates' own
 * words (not cut over yet, link share, no share API on this target…) are the
 * explanation, and rephrasing them here would be drift (hard rule 5).
 */

import React from 'react';
import { Link, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  Folder,
  Link2,
  SkipForward,
  Loader2,
  UserPlus,
} from 'lucide-react';
import {
  CALENDAR_SHARE_HOLDERS,
  addressKey,
  calendarShareIn,
  fileShareIn,
  groupShareGrants,
  readGrant,
  type CalendarAccess,
  type CalendarShareHolder,
  type FileMark,
  type NotRead,
  type ShareGrantRow,
  type ShareGroup,
  type ShareStandalone,
} from '@openmig/shared';
import { ActionButton, ConfirmButton, Refused } from '../components/queues/primitives.tsx';
import {
  DecisionRefusedError,
  applyShareFolder,
  decideSharing,
  fetchSharing,
  rescanSharing,
  type RescanAnswer,
  type ShareLimitReached,
  type ShareRowRefused,
  type ShareRowWaiting,
} from '../services/operating-service.ts';
import { useT, useFormatters, useLocale, type StringKey } from '../i18n/index.tsx';
import { formatDateTime } from '../i18n/datetime.ts';
import { serverMessage } from '../services/api.ts';
import { refusalSentence, refusalWords } from '../services/refusal-words.ts';
import { Hint } from '../components/Hint.tsx';
import { allowSharingPage } from '../services/allow-sharing-link.ts';
import { fetchAddressChanges } from '../services/address-change-service.ts';

/** Where the keyboard is, drawn on what takes focus without being a button. */
const FOCUS_RING = 'rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';

/**
 * AFTER A PRESS WHOSE BUTTON GOES (workplan 0189 T17, finding F35).
 *
 * Every press on this page took its own buttons away while it was on its way,
 * and again once it was answered. Focus was on a button that went, so it fell
 * to the top of the page: somebody who settles forty shares with a keyboard
 * started from the top forty times.
 *
 * The buttons now stay while a press is on its way (`pending`). They go when
 * the list says the share is settled, and then focus lands on what says so:
 * `lands`, a line or a group by its name, never a button. A key held down a
 * moment too long would press that one too.
 *
 * - **Only the button whose press was sent** (`sent`). A first press that only
 *   asks *press again* sends nothing, and moves nothing later.
 * - **Only while its person is still there.** Focus on anything else is
 *   somebody who went on, and nothing is taken from them. Focus nowhere is
 *   the button that went, or a phone, which gives a pressed button none.
 * - **A press that is answered with its button still there** is over: a
 *   refusal. What takes that button away later is not its doing.
 */
function useFocusAfterPress<T extends HTMLElement>(working = false) {
  const lands = React.useRef<T>(null);
  /** The button last pressed here. */
  const last = React.useRef<Element | null>(null);
  /** The button whose press was sent, until that press is over. */
  const button = React.useRef<Element | null>(null);
  /** A press was sent from here: its refusal is this place's to say aloud. */
  const [pressed, setPressed] = React.useState(false);
  const wasWorking = React.useRef(working);
  // After every draw, because what takes a button away is the list read again.
  React.useEffect(() => {
    const over = wasWorking.current && !working;
    wasWorking.current = working;
    const its = button.current;
    if (!its) return;
    if (!its.isConnected) {
      button.current = null;
      const active = document.activeElement;
      if (active === null || active === document.body) lands.current?.focus();
    } else if (over) {
      button.current = null;
    }
  });
  return {
    lands,
    pressed,
    onClickCapture: (event: React.MouseEvent): void => {
      last.current = event.target instanceof Element ? event.target.closest('button') : null;
    },
    sent: (): void => {
      button.current = last.current;
      setPressed(true);
    },
  };
}

/**
 * A grant, as copy — never as the key it is compared on.
 *
 * `grantSet` builds `grantee:role` so two items can be checked for carrying
 * exactly the same rights. That string reached the screen: the owner read
 * `k.devries@example.com:writer` beside a folder called `2017 Q2` and asked why
 * an email address had grown a month on the end of it. A comparison key is
 * machinery; a screen shows words.
 *
 * `readGrant` is the builder's own inverse and lives beside it in
 * `@openmig/shared`, so the words here cannot drift from the key there. The
 * ROLE stays the source's own word, exactly as it is on every row below — ours
 * would be a translation of a claim we did not make.
 */
const useGrantText = (): ((key: string) => string) => {
  const t = useT();
  return (key: string): string => {
    const g = readGrant(key);
    const who = g.viaLink ? t('sharing.grant.link') : (g.grantee ?? '');
    return g.role ? `${who} (${fileRoleSaid(g.role, t)})` : who;
  };
};

/** What stands beside a file's right, in words (`fileRole`; workplan 0055 T6). */
const MARK_WORDS: Readonly<Record<FileMark, StringKey>> = {
  group: 'sharing.role.holder.group',
  domain: 'sharing.role.holder.domain',
  name: 'sharing.role.noAddress',
  elsewhere: 'sharing.role.elsewhere',
  partly: 'sharing.role.partly',
  twins: 'sharing.role.twins',
};

/**
 * A file's or a folder's right: the old account's own word, and what we say
 * beside it, as that a group has it, which is ours and so is said in the
 * reader's language.
 */
function fileRoleSaid(role: string, t: (key: StringKey) => string): string {
  const { word, marks } = fileShareIn(role);
  return [word, ...marks.map((mark) => t(MARK_WORDS[mark]))].join(', ');
}

/**
 * A row a folder press did not share, in the reader's language: the Dutch the
 * server wrote where it came (managed, workplan 0136 T3), the English as
 * served otherwise, which a Dutch page marks as English.
 */
const notSharedSaid = (
  r: ShareRowRefused,
  locale: string,
): { readonly text: string; readonly english: boolean } =>
  locale === 'nl' && r.reasonNl
    ? { text: r.reasonNl, english: false }
    : { text: r.reason, english: locale === 'nl' };

/**
 * WHAT A FOLDER PRESS COULD NOT SHARE, AND WHY (workplan 0136 T3's row-level
 * half). The press went ahead and answered 200, and these rows were not
 * shared: the new system refused them, or a gate of ours did. They stay open,
 * so they are said under the folder, whose lid covers them.
 *
 * ONE LINE PER PERSON AND REASON, not per row. A folder is items carrying the
 * same grants, so a person the new system has no account for is refused on
 * every item in it, in one sentence: two hundred files would be two hundred
 * identical lines, the wall the fold removed (0123 T4). A line names the
 * person, then the item, or how many.
 */
const NotShared: React.FC<{ refused: ReadonlyArray<ShareRowRefused> }> = ({ refused }) => {
  const { t, locale } = useLocale();
  const lines = new Map<
    string,
    { who?: string; items: string[]; text: string; english: boolean }
  >();
  for (const r of refused) {
    const said = notSharedSaid(r, locale);
    const key = `${r.grantee ?? ''}\u0000${said.text}`;
    const line = lines.get(key);
    if (line) line.items.push(r.on);
    else lines.set(key, { ...(r.grantee ? { who: r.grantee } : {}), items: [r.on], ...said });
  }
  return (
    <div className="p-2 rounded border border-amber-200 bg-amber-50">
      <p className="text-xs font-medium text-amber-900">
        {refused.length === 1
          ? t('sharing.group.refused.one')
          : t('sharing.group.refused.many', { count: String(refused.length) })}
      </p>
      <ul className="mt-1 space-y-1">
        {[...lines].map(([key, line]) => {
          const what =
            line.items.length === 1
              ? line.items[0]
              : t('sharing.group.items.many', { count: String(line.items.length) });
          return (
            <li key={key} className="text-xs text-amber-800">
              <span className="font-medium">{line.who ? `${line.who} · ${what}` : what}</span>
              <span className="block" lang={line.english ? 'en' : undefined}>
                {line.text}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/**
 * The server's line about a row, as a sentence of its own. It comes without a capital and without a full stop, because it
 * also stands inside the sentence of a refusal (`verdictTargetFor` in core).
 */
const asSentence = (line: string): string => {
  const text = line.trim();
  return text === '' ? text : `${text.charAt(0).toUpperCase()}${text.slice(1)}${/[.!?…]$/.test(text) ? '' : '.'}`;
};

/** The rows a folder press stopped before at the new system's limit, that limit, and when it answered. */
interface WaitingRows {
  readonly rows: ReadonlyArray<ShareRowWaiting>;
  readonly limit: ShareLimitReached;
  /** When the press's answer came: the line stays until the folder is pressed again. */
  readonly at: Date;
}

/**
 * WHAT A FOLDER PRESS STOPPED BEFORE (workplan 0104, Status of 2026-10-25).
 *
 * Nextcloud lets one account create a limited number of shares in ten
 * minutes and answers the next one 429. The press stops there, and the rows
 * from there on were not refused and were not tried: they wait for the
 * limit. So they are not said under *did not work*, which a person reads as a
 * share to correct, but here, with when to apply again.
 *
 * The line stays on the page until this folder is pressed again, so *in ten
 * minutes* soon counts from nothing anybody can see: it ends with the moment,
 * on the reader's clock, to apply again after when the new system named a
 * wait, and the moment it answered otherwise.
 */
const WaitingForLimit: React.FC<{ waiting: WaitingRows }> = ({ waiting }) => {
  const { t, locale } = useLocale();
  const count = waiting.rows.length;
  const nl = locale === 'nl' && waiting.limit.reasonNl !== undefined;
  const wait = waiting.limit.retryAfterSeconds;
  const clock = (at: Date) => formatDateTime(at, locale, { dateStyle: undefined });
  return (
    <div className="p-2 rounded border border-sky-200 bg-sky-50">
      <p className="text-xs font-medium text-sky-900">
        {count === 1
          ? t('sharing.group.waitingForLimit.one')
          : t('sharing.group.waitingForLimit.many', { count: String(count) })}
      </p>
      <p className="mt-1 text-xs text-sky-800" lang={locale === 'nl' && !nl ? 'en' : undefined}>
        {nl ? waiting.limit.reasonNl : waiting.limit.reason}
      </p>
      <p className="mt-1 text-xs text-sky-800">
        {wait === undefined
          ? t('sharing.group.waitingForLimit.answeredAt', { time: clock(waiting.at) })
          : // Up to the next whole minute, since the clock shows no seconds.
            t('sharing.group.waitingForLimit.after', {
              time: clock(new Date(Math.ceil((waiting.at.getTime() + wait * 1000) / 60_000) * 60_000)),
            })}
      </p>
    </div>
  );
};

/** Whether a row is a calendar's: no item of a folder, and shared in a way of its own (workplan 0171 T7). */
const isCalendar = (row: ShareGrantRow): boolean => row.subject === 'calendar';

/** How often the page looks whether a reading has ended whose answer it did not get, and for how long: as long as one may take. */
const LOOKED_AGAIN_EVERY_MS = 10_000;
const AWAITED_MS = 300_000;

/** Whether a press of ours could share it: not settled, no link, and no step that a person has to do themselves. */
const canBeShared = (row: ShareGrantRow): boolean => row.state === 'open' && row.verdict === 'clean' && !row.viaLink;

/**
 * A CALENDAR'S RIGHT, IN WORDS (workplan 0189 T7, small finding j).
 *
 * A row showed `read-write` and `reader (group)` on a Dutch page. The right
 * keeps the old system's own word, because a word of ours would be a claim we
 * did not make. For a calendar the claim is made already: `calendarShareIn`
 * reads the word apart, and the row is judged by that reading. So the row says
 * that reading in words, then whose right it is where that is not one
 * person's, and the old system's word after it in brackets, as it came.
 *
 * A word that reading does not know stays as it came. So does a file's right
 * (`fileRoleSaid`): the row says no more than the app reads.
 */
const ACCESS_WORDS: Readonly<Record<Exclude<CalendarAccess, 'unknown'>, StringKey>> = {
  read: 'sharing.role.read',
  write: 'sharing.role.write',
  part: 'sharing.role.part',
};
const HOLDER_WORDS: Readonly<Partial<Record<CalendarShareHolder, StringKey>>> = {
  group: 'sharing.role.holder.group',
  domain: 'sharing.role.holder.domain',
  'not answered': 'sharing.role.holder.notAnswered',
};

function calendarRoleSaid(row: ShareGrantRow, t: (key: StringKey) => string): string {
  const { access, holder } = calendarShareIn({ role: row.role, ...(row.grantee ? { grantee: row.grantee } : {}) });
  if (access === 'unknown') return row.role;
  // The old system's word, without what `calendarRole` wrote behind it.
  const behind = CALENDAR_SHARE_HOLDERS.find((one) => row.role.endsWith(` (${one})`));
  const word = behind === undefined ? row.role : row.role.slice(0, -` (${behind})`.length);
  const whose = holder !== undefined && HOLDER_WORDS[holder] ? `, ${t(HOLDER_WORDS[holder])}` : '';
  return `${t(ACCESS_WORDS[access])}${whose} (${word})`;
}

const StateBadge: React.FC<{ row: ShareGrantRow }> = ({ row }) => {
  const t = useT();
  const { relativeToNow, dateTime } = useFormatters();
  if (row.state === 'open') return null;
  const label =
    row.state === 'applied'
      ? t('sharing.state.applied')
      : row.state === 'done_manual'
        ? t('sharing.state.doneManual')
        : t('sharing.state.skipped');
  // Who settled it and when, said as Setup says it: they were this line's
  // hover text, though the page's intro promises them (0145 T7 (b)).
  return (
    <span className="text-xs text-gray-500">
      {label}
      {row.decidedAt ? (
        <>
          {' · '}
          {row.decidedBy ? `${row.decidedBy} ` : ''}
          {relativeToNow(row.decidedAt)} <time dateTime={row.decidedAt}>({dateTime(row.decidedAt)})</time>
        </>
      ) : null}
    </span>
  );
};

const Row: React.FC<{
  row: ShareGrantRow;
  busy: boolean;
  /** Then it has no press that shares, and the line near the top of the page says when. */
  waitsForSwitch: boolean;
  onDecide: (
    row: ShareGrantRow,
    action: 'apply' | 'done' | 'skip',
    grantee?: string,
  ) => void;
  refusal?: string;
  /** `en` when the refusal is English on a page in another language. */
  refusalLang?: 'en';
  /** The sentence is what a folder press was told, and the folder says it aloud itself. */
  refusalFromFolder?: boolean;
  /** A pair the owner already confirmed on another row of the same grantee. */
  confirmedGrantee?: string;
  /** The pair is a confirmed row of the address changes (0168 T6), and says so. */
  fromAddressChanges?: boolean;
  /**
   * Why this row is not under a folder's lid — rendered INSIDE this card.
   *
   * It used to sit above the card, a loose line between two tiles, and the
   * owner asked whether the sentences outside the tiles were meant to be
   * there. They were not: a sentence about a row belongs to the row it is
   * about, or the reader has to guess which one it points at.
   */
  note?: React.ReactNode;
}> = ({
  row,
  busy,
  waitsForSwitch,
  onDecide,
  refusal,
  refusalLang,
  refusalFromFolder = false,
  confirmedGrantee,
  fromAddressChanges = false,
  note,
}) => {
  // The grantee box and its label are joined by id (0067 T7 (a)); one Row per share.
  const granteeId = React.useId();
  const { t, locale } = useLocale();
  // The row's buttons go once it is settled, and focus lands on the line that says how.
  const after = useFocusAfterPress<HTMLSpanElement>(busy);
  const decide = (action: 'apply' | 'done' | 'skip', to?: string): void => {
    after.sent();
    onDecide(row, action, to);
  };
  // The line under the row in the reader's language: the Dutch the server
  // said beside the English where it sent one, the English as served where it
  // did not (an older server), marked as English so a reader of Dutch hears it
  // as such.
  const dutchLine = locale === 'nl' && row.verdictTargetNl ? asSentence(row.verdictTargetNl) : undefined;
  // The machine proposes; a person confirms or edits before anything is sent
  // (ADR-0032 §6). Confirm ONCE: an address the owner already corrected for
  // this grantee — anna@old → anna@new on some other file — prefills their
  // remaining rows, so nobody retypes the same correction ten times. Local
  // state beyond that: nothing is stored until apply succeeds.
  const [grantee, setGrantee] = React.useState(confirmedGrantee ?? row.grantee ?? '');
  const [edited, setEdited] = React.useState(false);
  React.useEffect(() => {
    // A confirmation arriving from ANOTHER row updates this one only while
    // the owner has not typed here themselves — their edit always wins.
    if (!edited && confirmedGrantee) setGrantee(confirmedGrantee);
  }, [confirmedGrantee, edited]);
  const settled = row.state !== 'open';
  const applicable = canBeShared(row) && !waitsForSwitch;
  // A calendar is shared in another way than a file, and its press says so. So
  // does a folder's, for it is for all that the folder holds in the new account.
  const calendar = isCalendar(row);
  const folder = !calendar && row.isContainer === true;

  return (
    <li className="p-3 bg-white border border-gray-200 rounded-lg">
      <div className="flex items-center gap-2 flex-wrap">
        {settled ? (
          row.state === 'skipped' ? (
            <SkipForward className="w-4 h-4 text-gray-400 flex-shrink-0" />
          ) : (
            <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          )
        ) : (
          <CircleDashed className="w-4 h-4 text-amber-500 flex-shrink-0" />
        )}
        {/* No `title={row.raw}`: the grant as the source wrote it is JSON,
            and a tooltip of it said nothing to anyone. It stays in the API
            answer and the report, where it is evidence. */}
        <span className={`truncate font-medium ${settled ? 'text-gray-500' : 'text-gray-900'}`}>
          {row.onLabel}
        </span>
        {calendar && (
          <span className="px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-700 flex-shrink-0">
            {t('domain.calendar')}
          </span>
        )}
        <span className="text-xs text-gray-500 flex-shrink-0">
          {calendar ? calendarRoleSaid(row, t) : fileRoleSaid(row.role, t)}
        </span>
        {row.viaLink ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-amber-100 text-amber-800 flex-shrink-0">
            <Link2 className="w-3 h-3" />
            {t('sharing.linkShare')}
          </span>
        ) : (
          row.grantee && <span className="text-sm text-gray-700 truncate">{row.grantee}</span>
        )}
        {row.verdict === 'manual' && !settled && (
          <span className="px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-700 flex-shrink-0">
            {t('sharing.manualBadge')}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {/* How the row was settled. It takes focus when the row's own press
              settled it (`useFocusAfterPress`). The buttons say that a press
              is on its way, so nothing spins here any more. */}
          <span ref={after.lands} tabIndex={-1} className={`empty:hidden ${FOCUS_RING}`}>
            <StateBadge row={row} />
          </span>
        </div>
      </div>
      {note}
      {/* The mapping table's verdict: what this right corresponds to on the
          target, or what to do instead (0029 T2), in the reader's language. */}
      {dutchLine ? (
        <p className="mt-1 text-xs text-gray-500">{dutchLine}</p>
      ) : (
        <p className="mt-1 text-xs text-gray-500" lang={locale === 'nl' ? 'en' : undefined}>
          {asSentence(row.verdictTarget)}
        </p>
      )}
      {!settled && (
        <div className="mt-2 flex items-center gap-2 flex-wrap" onClickCapture={after.onClickCapture}>
          {applicable && (
            <>
              <label htmlFor={granteeId} className="text-xs text-gray-500">
                {t('sharing.granteeLabel')}
              </label>
              <input
                id={granteeId}
                type="text"
                value={grantee}
                onChange={(e) => {
                  setEdited(true);
                  setGrantee(e.target.value);
                }}
                className="input text-sm py-1 w-56"
              />
              {fromAddressChanges && !edited && (
                <span className="text-xs text-emerald-700">{t('addresses.sharing.fromTable')}</span>
              )}
              {/* Two presses, because the new system emails a real person the
                  moment this lands and that cannot be unsent — but NOT the
                  destructive dressing: this creates access, it removes
                  nothing. See ConfirmButton's header. A calendar's mails
                  nobody from here, and shows somebody all of it. */}
              <ConfirmButton
                pending={busy}
                tone="outward"
                icon={<UserPlus className="w-3 h-3" />}
                label={t('sharing.apply')}
                armedLabel={t(calendar ? 'sharing.applyArmed.calendar' : folder ? 'sharing.applyArmed.folder' : 'sharing.applyArmed')}
                onClick={() => decide('apply', grantee.trim() || undefined)}
              />
            </>
          )}
          {/* Both settle the row; they record DIFFERENT things, and after a
              cutover "we rebuilt it" and "we decided to drop it" are
              different answers to why somebody can no longer open this. The
              titles say which is which, because the labels cannot. */}
          <ActionButton pending={busy} title={t('sharing.done.why')} onClick={() => decide('done')}>
            {t('sharing.done')}
          </ActionButton>
          <ActionButton pending={busy} title={t('sharing.skip.why')} onClick={() => decide('skip')}>
            {t('sharing.skip')}
          </ActionButton>
        </div>
      )}
      {applicable && !settled && (
        <p className="mt-1 text-xs text-gray-500">
          {t(calendar ? 'sharing.inviteNote.calendar' : 'sharing.inviteNote')}
          {folder && ` ${t('sharing.wholeFolder')}`}
        </p>
      )}
      {/* An alert where it answers this row's own press: the button that was
          pressed is still there, with focus, and this is why. A row that is
          drawn with what an earlier press was told says it to nobody again. */}
      {refusal && (
        <div className="mt-2" lang={refusalLang} role={after.pressed && !refusalFromFolder ? 'alert' : undefined}>
          <Refused text={refusal} />
        </div>
      )}
    </li>
  );
};

/**
 * One address a folder press would invite, to check and to confirm (ADR-0032
 * §6, at folder scale). *Confirm* goes when it is pressed, and the word that
 * says so takes focus where it stood, with the address right before it
 * (workplan 0189 T17, F35).
 */
const AddressToConfirm: React.FC<{
  id: string;
  value: string;
  onChange: (typed: string) => void;
  /** What stands beside the address once it is confirmed. Null while it is not. */
  confirmed: string | null;
  onConfirm: () => void;
}> = ({ id, value, onChange, confirmed, onConfirm }) => {
  const t = useT();
  const after = useFocusAfterPress<HTMLSpanElement>();
  return (
    <li className="flex items-center gap-2 flex-wrap" onClickCapture={after.onClickCapture}>
      <label htmlFor={id} className="text-xs text-gray-500">
        {t('sharing.group.addressLabel')}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input text-sm py-1 w-56"
      />
      <span ref={after.lands} tabIndex={-1} className={`empty:hidden inline-flex items-center gap-1 text-xs text-emerald-700 ${FOCUS_RING}`}>
        {confirmed !== null && (
          <>
            <Check className="w-3 h-3" />
            {confirmed}
          </>
        )}
      </span>
      {confirmed === null && (
        <ActionButton
          onClick={() => {
            // An empty box is no confirmation, and its button stays.
            if (value.trim()) after.sent();
            onConfirm();
          }}
        >
          {t('sharing.group.confirmOne')}
        </ActionButton>
      )}
    </li>
  );
};

/**
 * One folder's worth of shares, as one row the owner can read (0123 T4).
 *
 * THE COMPLAINT THIS ANSWERS. The owner's Sharing page showed 482 rows for a
 * handful of shared folders, because Drive populates `permissions` on every
 * child of a shared folder as well as on the folder. Every row was true. The
 * wall of them was unreadable — and an unreadable list is where a forgotten
 * "anyone with the link" survives a cutover.
 *
 * NOTHING IS HIDDEN, only folded. The group opens to the very same `Row`s,
 * with the very same presses; the summary is a lid, not a replacement. A
 * deviation never gets under the lid at all (see the page below).
 *
 * WHY THE GROUP PRESS IS `done` AND `skip` AND NOT `apply`. Those two RECORD a
 * decision and reach nobody. `apply` re-creates the share on the target, which
 * emails a real person the moment it lands — which is why it carries the
 * arm-then-confirm ceremony and an editable address per row (ADR-0032 §6). One
 * press that sent eleven invitations would be a different decision about blast
 * radius than the one that ceremony was designed around, so `apply` stays
 * exactly where it is: inside the group, one row at a time.
 */
const GroupCard: React.FC<{
  group: ShareGroup;
  rows: ReadonlyArray<ShareGrantRow>;
  busy: boolean;
  /** One of its rows does, and so does the press for all of them: that is refused whole, as the door has it. */
  waitsForSwitch: boolean;
  onDecideMany: (group: ShareGroup, rows: ReadonlyArray<ShareGrantRow>, action: 'done' | 'skip') => void;
  /** Addresses a person has confirmed this session, by the source's grantee. */
  confirmed: Readonly<Record<string, string>>;
  /** Whether a grantee's confirmed address is a row of the address changes (0168 T6). */
  fromAddressChanges?: (grantee: string) => boolean;
  onConfirm: (grantee: string, address: string) => void;
  onApplyFolder: (group: ShareGroup, grantees: readonly string[]) => void;
  /** The server's own words when a press for the whole folder was refused. */
  refusal?: string;
  /** The rows the last folder press here went ahead without (the 200's `refused`). */
  notShared?: ReadonlyArray<ShareRowRefused>;
  /** The rows the last folder press here stopped before at the new system's limit. */
  waiting?: WaitingRows;
  children: React.ReactNode;
}> = ({
  group,
  rows,
  busy,
  waitsForSwitch,
  onDecideMany,
  confirmed,
  fromAddressChanges = () => false,
  onConfirm,
  onApplyFolder,
  refusal,
  notShared,
  waiting,
  children,
}) => {
  const t = useT();
  const grantText = useGrantText();
  const [open, setOpen] = React.useState(false);
  const [asking, setAsking] = React.useState(false);
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  // Once a press for the whole folder took its buttons away, focus lands on
  // the folder, by its name. Not on its lid, which is a button.
  const after = useFocusAfterPress<HTMLDivElement>(busy);
  // The press that opens the addresses goes, and what it opened takes focus.
  const panel = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (asking) panel.current?.focus();
  }, [asking]);
  const openRows = rows.filter((r) => r.state === 'open');
  // Only rows still open: one settled since, by hand or by somebody else, no
  // longer stays open, and the heading would say it does.
  const stillOpen = new Set(openRows.map((r) => r.id));
  const notSharedOpen = (notShared ?? []).filter((r) => stillOpen.has(r.id));
  const waitingOpen = waiting && { ...waiting, rows: waiting.rows.filter((r) => stillOpen.has(r.id)) };
  const sharedWith = group.grants.map((g) => grantText(g)).join(', ');

  // EVERYONE ONE PRESS OVER THIS FOLDER WOULD INVITE. A link has no
  // addressable audience and a manual verdict has no clean equivalent the tool
  // may create, so neither is in the press — and neither is somebody to ask
  // about. A folder holding only those has nobody to confirm, and offering a
  // press there would be offering to do nothing.
  const toShare = openRows.filter(canBeShared);
  const grantees = [...new Set(toShare.filter((r) => r.grantee).map((r) => r.grantee!))].sort();
  const draftFor = (g: string): string => drafts[g] ?? confirmed[g] ?? g;
  const unconfirmed = grantees.filter((g) => !confirmed[g]);
  // An empty box is not a confirmation, here or at the server. Recording
  // nothing keeps the address in `unconfirmed`, so the line below still
  // counts it and the press stays shut.
  const confirmOne = (g: string) => {
    const address = draftFor(g).trim();
    if (address) onConfirm(g, address);
  };

  // WHAT THE PRESS SHARES, IN ITS OWN NAME. Where the folder itself is among what it shares, that is the folder. Else it is
  // each of these items and never the folder around them (`applyShareGrantsInFolder`), and the press said the folder there.
  const theFolder = group.containerShared && toShare.some((r) => r.itemKey === group.parentKey);
  const isOneItem = (some: ReadonlyArray<ShareGrantRow>): boolean => new Set(some.map((r) => r.itemKey ?? r.id)).size === 1;
  const applyAll = t(
    theFolder ? 'sharing.group.applyFolder' : isOneItem(toShare) ? 'sharing.group.applyItems.one' : 'sharing.group.applyItems.many',
  );

  // A folder nobody named is told apart by what is in it, here as on the screen.
  const named =
    group.label ??
    `${t('sharing.group.unnamedFolder')}${group.sample !== undefined ? ` ${t('sharing.group.holds')} ${group.sample}` : ''}`;

  return (
    <li className="bg-white border border-gray-200 rounded-lg">
      <div ref={after.lands} role="group" aria-label={named} tabIndex={-1} className={`p-3 ${FOCUS_RING}`}>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="flex items-center gap-2 min-w-0 text-left"
            aria-expanded={open}
          >
            {open ? (
              <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
            )}
            <Folder className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <span className="truncate font-medium text-gray-900">
              {/* A container we never listed has no name we may print: a folder
                  can hold shared files without being shared itself, and
                  inventing one would be a claim about a folder nobody read. */}
              {group.label ?? t('sharing.group.unnamedFolder')}
            </span>
          </button>
          {/* ...so it is identified by something demonstrably INSIDE it. Five
              folders all reading "one folder (not itself shared)" identify
              none of them, and one of the owner's five was the Drive root. */}
          {group.label === undefined && group.sample !== undefined && (
            <span className="text-xs text-gray-500 truncate">
              {t('sharing.group.holds')} {group.sample}
            </span>
          )}
          <div className="ml-auto flex items-center gap-2">
            <span className="text-xs text-gray-500 flex-shrink-0">
              {group.items === 1 ? t('sharing.group.items.one') : t('sharing.group.items.many', { count: String(group.items) })}
            </span>
          </div>
        </div>
        {/* Who it is shared with, on a line of its own. The folder's NAME and
            its grants are two different facts, and run together on one line
            they read as one — which is exactly how the owner read them. */}
        <p className="mt-1 text-sm text-gray-700 truncate" title={sharedWith}>
          <span className="text-gray-500">{t('sharing.group.sharedWith')}</span> {sharedWith}
        </p>
      </div>
      {/* The buttons stay while a press is on its way, and say so
          (`useFocusAfterPress`). */}
      {openRows.length > 0 && (
        <div className="px-3 pb-3 flex items-center gap-2 flex-wrap" onClickCapture={after.onClickCapture}>
          <ActionButton
            pending={busy}
            title={t('sharing.done.why')}
            onClick={() => {
              after.sent();
              onDecideMany(group, openRows, 'done');
            }}
          >
            {t('sharing.group.doneAll')} ({openRows.length})
          </ActionButton>
          <ActionButton
            pending={busy}
            title={t('sharing.skip.why')}
            onClick={() => {
              after.sent();
              onDecideMany(group, openRows, 'skip');
            }}
          >
            {t('sharing.group.skipAll')} ({openRows.length})
          </ActionButton>
          {/* THE FOLDER PRESS IS NOT BESIDE THE OTHER TWO AS AN EQUAL. `done`
              and `skip` record a decision and reach nobody; this one invites
              every person in the folder the moment it lands. So it opens a
              panel rather than acting, and the panel is the ceremony: one
              address per grantee, each shown and editable, each confirmed
              (ADR-0032 §6), and only then a two-step press. */}
          {grantees.length > 0 && !waitsForSwitch && !asking && (
            <ActionButton pending={busy} onClick={() => setAsking(true)}>
              {applyAll}
            </ActionButton>
          )}
          {/* Links and a person's own steps only, and no switch changes that.
              What to do about each stands in its row. */}
          {toShare.length === 0 && (
            <span className="text-xs text-gray-500">
              {t(isOneItem(openRows) ? 'sharing.group.byHand.one' : 'sharing.group.byHand.many')}
            </span>
          )}
        </div>
      )}
      {asking && grantees.length > 0 && !waitsForSwitch && (
        <div
          ref={panel}
          role="group"
          aria-label={applyAll}
          tabIndex={-1}
          className={`px-3 pb-3 space-y-2 ${FOCUS_RING}`}
          onClickCapture={after.onClickCapture}
        >
          <Hint
            tone="caution"
            className="mt-0"
            text={t('sharing.group.confirmFirst')}
            why={t('sharing.group.confirmFirst.why')}
          />
          {/* The folder itself is among what one press shares, where it was
              shared itself: then all of it is, and not what is listed here.
              Else a folder can be one of the items, and then it is that one. */}
          {toShare.some((r) => r.isContainer === true) && (
            <p className="text-xs text-amber-800">{t(theFolder ? 'sharing.wholeFolder' : 'sharing.wholeFolder.items')}</p>
          )}
          <ul className="space-y-1">
            {grantees.map((g) => (
              <AddressToConfirm
                key={g}
                id={`${group.parentKey}-${g}`}
                value={draftFor(g)}
                onChange={(typed) => setDrafts((d) => ({ ...d, [g]: typed }))}
                confirmed={
                  confirmed[g]
                    ? fromAddressChanges(g) && drafts[g] === undefined
                      ? t('addresses.sharing.fromTable')
                      : t('sharing.group.confirmed')
                    : null
                }
                onConfirm={() => confirmOne(g)}
              />
            ))}
          </ul>
          {unconfirmed.length > 0 ? (
            <p className="text-xs text-amber-800">
              {unconfirmed.length === 1
                ? t('sharing.group.stillToConfirm.one')
                : t('sharing.group.stillToConfirm.many', { count: String(unconfirmed.length) })}
            </p>
          ) : (
            <ConfirmButton
              pending={busy}
              tone="outward"
              icon={<UserPlus className="w-3 h-3" />}
              // How many people, which behind *these items* would be read as how many items.
              label={theFolder ? `${applyAll} (${grantees.length})` : applyAll}
              armedLabel={t('sharing.group.applyFolderArmed')}
              onClick={() => {
                after.sent();
                onApplyFolder(group, grantees);
              }}
            />
          )}
        </div>
      )}
      {/* Why a press for the whole folder did not work, as an alert: it
          arrives as that press's answer, and the button has focus still. Only
          while the folder has a row left to press for: once all are settled,
          what an earlier press was told is about nothing. */}
      {refusal && openRows.length > 0 && (
        <div className="px-3 pb-3" role="alert">
          <Refused text={refusal} />
        </div>
      )}
      {/* A live region that is there before the answer lands, so a screen
          reader says what the press could not share when it is filled. */}
      <div role="status">
        {notSharedOpen.length > 0 && (
          <div className="px-3 pb-3">
            <NotShared refused={notSharedOpen} />
          </div>
        )}
        {waitingOpen && waitingOpen.rows.length > 0 && (
          <div className="px-3 pb-3">
            <WaitingForLimit waiting={waitingOpen} />
          </div>
        )}
      </div>
      {open && <ul className="px-3 pb-3 space-y-2">{children}</ul>}
    </li>
  );
};

/** Why a row refused to fold — printed inside it, never instead of it. */
const WhyAlone: React.FC<{ row: ShareStandalone }> = ({ row }) => {
  const t = useT();
  const grantText = useGrantText();
  if (row.reason === 'unplaced') {
    return <p className="mt-1 text-xs text-gray-500">{t('sharing.alone.unplaced')}</p>;
  }
  const against =
    row.comparedWith === 'folder'
      ? t('sharing.alone.vsFolder')
      : t('sharing.alone.vsSiblings');
  // What it carries that its folder does not, and what is on its folder alone —
  // both in words, for the same reason the group header is.
  const list = (keys: readonly string[]): string => keys.map((k) => grantText(k)).join(', ');
  return (
    <p className="mt-1 text-xs text-amber-800">
      {against}
      {row.extra && row.extra.length > 0
        ? ` · ${t('sharing.alone.extra')} ${list(row.extra)}`
        : ''}
      {row.missing && row.missing.length > 0
        ? ` · ${t(row.comparedWith === 'folder' ? 'sharing.alone.onFolderOnly' : 'sharing.alone.missing')} ${list(row.missing)}`
        : ''}
    </p>
  );
};

/** What a refresh came back with: the last of this visit, or the one that the server kept. */
type Refreshed =
  | { readonly as: 'read'; readonly answer: RescanAnswer }
  | { readonly as: 'refused'; readonly en: string; readonly nl?: string | undefined }
  /** Nothing of ours answered: no network, a reading that took too long, a proxy in between. */
  | { readonly as: 'unanswered' };

/**
 * WHAT WAS NOT READ, EACH THING SAID ONCE (the owner, 2027-01-01). Three long
 * paragraphs under each other said one thing three times, and told somebody
 * whose migration was finished to note it *before you switch over*. So a title
 * says what to do, a short line what it is about, and one closing line what it
 * means for whoever had access.
 *
 * `past` is that there is nothing left to note beforehand: the migration is
 * finished, or that kind of data has switched. Mail can have switched while the
 * files have not, and then there are two boxes.
 */
const NotReadBox: React.FC<{
  readonly lines: ReadonlyArray<string>;
  readonly past: boolean;
  /** An older server's own paragraphs, which each say the closing line themselves. */
  readonly whole?: boolean;
}> = ({ lines, past, whole = false }) => {
  const t = useT();
  if (lines.length === 0) return null;
  return (
    <div className="mt-3 p-3 rounded-lg border border-amber-200 bg-amber-50 text-sm">
      <p className="font-medium text-amber-900">{t(past ? 'sharing.notRead.after' : 'sharing.notRead.before')}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-amber-900">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {!whole && (
        <p className="mt-2 text-amber-900">{t(past ? 'sharing.notRead.after.end' : 'sharing.notRead.before.end')}</p>
      )}
    </div>
  );
};

/** What an empty list means after a refresh, or nothing where the box says all there is to say. */
function emptyAfter(read: number, unread: number): StringKey | undefined {
  if (read > 0) return unread === 0 ? 'sharing.empty.read' : 'sharing.empty.rest';
  return unread === 0 ? 'sharing.empty.none' : undefined;
}

/**
 * What the last refresh came back with, as far as it is not on the list: what
 * it could not read, what would help, a refusal of the whole of it, or what an
 * empty list means. `empty` is the list as it was read last, which is a moment
 * before this answer. So nothing is said to be shared with nobody while the
 * answer itself counts a row.
 */
const WhatCameBack: React.FC<{
  readonly refreshed: Refreshed;
  readonly finished: boolean;
  readonly empty: boolean;
}> = ({ refreshed, finished, empty }) => {
  const { t, locale } = useLocale();
  const said = (words: { readonly en: string; readonly nl?: string | undefined }): string =>
    locale === 'nl' ? (words.nl ?? words.en) : words.en;
  if (refreshed.as !== 'read') {
    return (
      <p className="mt-3 p-3 rounded-lg border border-amber-200 bg-amber-50 text-sm text-amber-900">
        {refreshed.as === 'refused' ? said(refreshed) : t('sharing.reading.noAnswer')}
      </p>
    );
  }
  const { open, notRead, kindsRead = 0, fromOthers = false, apartInTheirs = false, blindSpots, blindSpotsNl = blindSpots } = refreshed.answer;
  if (notRead === undefined) {
    // A server from before the parts, which always says what it did not read.
    return <NotReadBox whole past={finished} lines={locale === 'nl' ? blindSpotsNl : blindSpots} />;
  }
  // WHAT SOMEBODY CAN STILL PUT RIGHT is no thing to note by hand: a permission
  // to give, or a sign-in that has ended. It says what to do itself, with the
  // way there where this edition has one, and once where it is about two kinds
  // of data of one account.
  const toDo = [...new Map(notRead.filter((line) => line.needs !== undefined).map((line) => [line.en, line])).values()];
  const rest = notRead.filter((line) => line.needs === undefined);
  const past = (line: NotRead): boolean => finished || line.switched;
  // Nobody is told that they share nothing where something was seen and is not on the list.
  const nothing = empty && open === 0 && !apartInTheirs ? emptyAfter(kindsRead, notRead.length) : undefined;
  return (
    <>
      {toDo.map((line) => (
        <p key={line.en} className="mt-3 p-3 rounded-lg border border-amber-200 bg-amber-50 text-sm text-amber-900">
          {said(line)}
          {line.connectionId !== undefined && (
            <>
              {' '}
              <Link
                to={line.needs === 'permission' ? allowSharingPage(line.connectionId) : '/connections'}
                className="font-medium underline underline-offset-2"
              >
                {t('failure.openAccounts')}
              </Link>
            </>
          )}
        </p>
      ))}
      <NotReadBox past={false} lines={rest.filter((line) => !past(line)).map(said)} />
      <NotReadBox past lines={rest.filter(past).map(said)} />
      {nothing !== undefined && <p className="mt-6 text-sm text-gray-500">{t(nothing)}</p>}
      {apartInTheirs && <p className="mt-3 text-sm text-gray-600">{t('sharing.apartInTheirs')}</p>}
      {fromOthers && <p className="mt-3 text-sm text-gray-600">{t('sharing.fromOthers')}</p>}
    </>
  );
};

const Sharing: React.FC = () => {
  const { mappingId } = useParams<{ mappingId: string }>();
  const { t, locale } = useLocale();
  const queryClient = useQueryClient();
  // The rows with a press on its way. A set, because a second row can be
  // pressed while the first one's answer is not there yet.
  const [busyIds, setBusyIds] = React.useState<ReadonlySet<string>>(new Set());
  /**
   * ANSWERED, AND NOT YET READ AGAIN (workplan 0189 T17, F35). The server said
   * yes, and the list is read again a moment later. Until then a row is still
   * drawn open, and its buttons, which now stay, would send a second answer
   * for a share that is settled. So a row the server said yes to keeps working
   * until the list was read again, whatever that read says and also when it
   * fails: a row never waits longer than one read. By whose press, since a
   * row's own press is not the folder working.
   */
  const [saidYesTo, setSaidYesTo] = React.useState<ReadonlyMap<string, { by: 'row' | 'folder'; at: number }>>(new Map());
  const saidYes = (ids: ReadonlyArray<string>, by: 'row' | 'folder'): void => {
    const at = Date.now();
    if (ids.length > 0) setSaidYesTo((m) => new Map([...m, ...ids.map((id) => [id, { by, at }] as const)]));
  };
  const [busyGroup, setBusyGroup] = React.useState<string | null>(null);
  const [refusals, setRefusals] = React.useState<Record<string, string>>({});
  // Confirm-once address mapping (ADR-0032 §6): a corrected address, applied
  // successfully, prefills the same grantee's other rows this session. Never
  // stored server-side — each apply still sends its address explicitly.
  const [confirmedPairs, setConfirmedPairs] = React.useState<Record<string, string>>({});
  // A folder press is refused as a whole, so its reason belongs to the folder
  // and not to any row in it. Keyed by container, cleared before each press.
  const [folderRefusals, setFolderRefusals] = React.useState<Record<string, string>>({});
  // A folder press that went ahead answers with the rows it did not share
  // (workplan 0136 T3's row-level half). Kept raw, so the page follows a
  // language switch; keyed by container, cleared before each press.
  const [folderNotShared, setFolderNotShared] = React.useState<
    Record<string, ReadonlyArray<ShareRowRefused>>
  >({});
  // The rows a folder press stopped before at the new system's limit on new
  // shares (workplan 0104), and when to apply again. Kept raw like the above.
  const [folderWaiting, setFolderWaiting] = React.useState<Record<string, WaitingRows | undefined>>({});
  const [busyFolder, setBusyFolder] = React.useState<string | null>(null);
  const [rescanning, setRescanning] = React.useState(false);
  const { dateTime } = useFormatters();
  // What it answered, in both languages, so the page follows a language switch
  // (the owner, 2026-10-16). Null until somebody refreshes in this visit.
  const [refreshed, setRefreshed] = React.useState<Refreshed | null>(null);
  // A READING CAN END WITHOUT ITS ANSWER REACHING THE PAGE (workplan 0052 T10).
  // A phone that shows another app for a moment cuts the request, and the server
  // reads on: the page said that it had failed, over a list that was read. The
  // list says when it was last read, so the page looks there until that is
  // another moment than before the press. `until`: and no longer than this.
  const [awaited, setAwaited] = React.useState<{ readonly before: string | undefined; readonly until: number } | null>(null);

  const queryKey = ['sharing', mappingId];
  const { data, isLoading, error, dataUpdatedAt, errorUpdatedAt } = useQuery({
    queryKey,
    queryFn: () => fetchSharing(mappingId!),
    enabled: Boolean(mappingId),
    refetchOnWindowFocus: true,
    staleTime: 30_000,
    refetchInterval: awaited === null ? false : LOOKED_AGAIN_EVERY_MS,
  });
  React.useEffect(() => {
    if (awaited === null) return;
    const at = data?.lastRead?.at;
    if (at !== undefined && at !== awaited.before) {
      setAwaited(null);
      setRefreshed(null);
    } else if (Date.now() >= awaited.until) {
      setAwaited(null);
      setRefreshed({ as: 'unanswered' });
    }
  }, [awaited, data, dataUpdatedAt, errorUpdatedAt]);
  /** Whose press a row waits on: the server said yes, and no read has ended since. */
  const settling = (id: string): 'row' | 'folder' | undefined => {
    const yes = saidYesTo.get(id);
    return yes !== undefined && dataUpdatedAt < yes.at && errorUpdatedAt < yes.at ? yes.by : undefined;
  };
  // THE ORGANISATION'S ADDRESS CHANGES (workplan 0168 §2.4, T6; ADR-0055
  // decision 7): a CONFIRMED row is a person's confirmation of a grantee's new
  // address, as a correction typed here is. It pre-fills the grantee and
  // counts as confirmed for a folder press; each press still sends its
  // address. One typed here this session wins over it. A table that could not
  // be read pre-fills nothing, and the person confirms as before.
  const addressTable = useQuery({ queryKey: ['address-changes'], queryFn: fetchAddressChanges, retry: false });
  const fromTable: Readonly<Record<string, string>> = React.useMemo(() => {
    const confirmedRows = (addressTable.data?.rows ?? []).filter((r) => r.state === 'confirmed');
    if (confirmedRows.length === 0 || !data) return {};
    const byKey = new Map(confirmedRows.map((r) => [r.oldKey, r.newAddress] as const));
    const out: Record<string, string> = {};
    for (const grant of data.grants) {
      const to = grant.grantee ? byKey.get(addressKey(grant.grantee)) : undefined;
      if (grant.grantee && to !== undefined) out[grant.grantee] = to;
    }
    return out;
  }, [addressTable.data, data]);
  const pairs: Readonly<Record<string, string>> = { ...fromTable, ...confirmedPairs };
  /** Whether a grantee's address is the table's, not one typed here. */
  const tableSays = (grantee: string | undefined): boolean =>
    grantee !== undefined && fromTable[grantee] !== undefined && confirmedPairs[grantee] === undefined;

  if (!mappingId) return <p className="text-sm text-amber-800">{t('hub.noId')}</p>;

  const refresh = () => void queryClient.invalidateQueries({ queryKey });

  /**
   * A press is sent, and says its own answer where it stands. So the line of a
   * refresh that got none goes: on top of the page it was read as this one's.
   */
  const aPressIsSent = () => setRefreshed((r) => (r?.as === 'unanswered' ? null : r));

  /**
   * What a refused press says. The server's refusal as served; its Dutch half
   * to a Dutch reader where it sent one, as it does for a share the new
   * system refused on managed (workplan 0136 T3) and for the API's rate limit
   * (0182 §2.4). Read by `refusalWords`, the one reader of a refused press.
   */
  const refusalText = (err: unknown): string => {
    if (err instanceof DecisionRefusedError) return refusalWords(err.refusal, locale);
    return err instanceof Error ? serverMessage(err) : t('common.requestFailed');
  };

  const onDecide = (row: ShareGrantRow, action: 'apply' | 'done' | 'skip', grantee?: string) => {
    aPressIsSent();
    setBusyIds((ids) => new Set([...ids, row.id]));
    setRefusals((r) => ({ ...r, [row.id]: '' }));
    decideSharing(mappingId, row.id, { action, ...(grantee ? { grantee } : {}) })
      .then(() => {
        saidYes([row.id], 'row');
        // A successful apply IS a confirmation of the address it used —
        // remember the pair for this grantee's remaining rows (ADR-0032 §6).
        // Recorded even when the address was left unchanged: §6 asks for a
        // person's judgement on the address, not for it to be different, and
        // the folder press below needs to know the judgement was made.
        if (action === 'apply' && grantee && row.grantee) {
          setConfirmedPairs((p) => ({ ...p, [row.grantee!]: grantee }));
        }
        refresh();
      })
      .catch((err: unknown) => {
        setRefusals((r) => ({
          ...r,
          [row.id]:
            refusalText(err),
        }));
      })
      .finally(() => setBusyIds((ids) => new Set([...ids].filter((id) => id !== row.id))));
  };

  /**
   * One press over a whole folder (0123 T4). `done` and `skip` only — see
   * GroupCard's header for why `apply` is not offered here.
   *
   * Sequential, not Promise.all: each one is a write the server records, and a
   * burst of eleven would race the same mapping's rows through the decision
   * gate for no benefit a person can perceive. A refusal on any row is shown
   * against THAT row, and the rest still go — settling ten of eleven is a
   * better outcome than abandoning the press because one was already decided.
   */
  const onDecideMany = (group: ShareGroup, rows: ReadonlyArray<ShareGrantRow>, action: 'done' | 'skip') => {
    const key = rows.map((r) => r.id).join(',');
    aPressIsSent();
    setBusyGroup(key);
    setFolderRefusals((r) => ({ ...r, [group.parentKey]: '' }));
    void (async () => {
      const failures: Record<string, string> = {};
      const yes: string[] = [];
      for (const row of rows) {
        try {
          await decideSharing(mappingId, row.id, { action });
          yes.push(row.id);
        } catch (err: unknown) {
          failures[row.id] = refusalText(err);
        }
      }
      setRefusals((r) => ({ ...r, ...failures }));
      // WHY, AT THE FOLDER TOO (workplan 0189 T17, F35). The rows are under
      // its lid, so a press that was refused seemed to do nothing, to a
      // screen reader and to the eye alike. Each sentence once: a closed
      // organisation refuses every row in the same words.
      const why = [...new Set(Object.values(failures))];
      if (why.length > 0) setFolderRefusals((r) => ({ ...r, [group.parentKey]: why.join(' ') }));
      saidYes(yes, 'folder');
      setBusyGroup(null);
      refresh();
    })();
  };

  /**
   * ONE PRESS OVER ONE FOLDER (owner's call 2026-09-19), confirm-first.
   *
   * Every address it will reach has been shown, edited if needed, and
   * confirmed before this runs — and the request carries them, so the server
   * gate and the screen are checking the same thing rather than the screen
   * vouching for itself. A refusal lands against the FOLDER, in the server's
   * own words: a press refused as a whole did not half-happen.
   *
   * A press that went ahead may still not have shared every row: the new
   * system refuses one person, or every row at once (a sign-in it did not
   * accept). Those rows stay open, and the answer's `refused` says each in
   * the server's words; the folder says them, and so does each row.
   */
  const onApplyFolder = (group: ShareGroup, grantees: readonly string[]) => {
    aPressIsSent();
    setBusyFolder(group.parentKey);
    setFolderRefusals((r) => ({ ...r, [group.parentKey]: '' }));
    setFolderNotShared((r) => ({ ...r, [group.parentKey]: [] }));
    setFolderWaiting((r) => ({ ...r, [group.parentKey]: undefined }));
    // ONLY THIS FOLDER'S PEOPLE. The session may hold confirmations for
    // grantees in other folders; sending those would put addresses on the wire
    // that this press has no business with (§17, least disclosure) — and would
    // quietly let a press carry a confirmation the screen never showed for it.
    const confirmed: Record<string, string> = {};
    for (const grantee of grantees) {
      const address = pairs[grantee];
      if (address) confirmed[grantee] = address;
    }
    applyShareFolder(mappingId, group.parentKey, confirmed)
      .then((outcome) => {
        const refused = outcome.refused ?? [];
        const waiting = outcome.waitingForLimit ?? [];
        // The press's answer is the newest word on every row it shared,
        // refused or stopped before, so what a row's own earlier press was
        // told goes. A row it did not reach (a link, a manual row) keeps its
        // own answer.
        const answered = new Set([...(outcome.applied ?? []), ...refused, ...waiting].map((r) => r.id));
        setRefusals((r) => Object.fromEntries(Object.entries(r).filter(([id]) => !answered.has(id))));
        saidYes((outcome.applied ?? []).map((r) => r.id), 'folder');
        setFolderNotShared((r) => ({ ...r, [group.parentKey]: refused }));
        const limit = outcome.limit;
        setFolderWaiting((r) => ({
          ...r,
          [group.parentKey]: waiting.length > 0 && limit ? { rows: waiting, limit, at: new Date() } : undefined,
        }));
        refresh();
      })
      .catch((err: unknown) => {
        setFolderRefusals((r) => ({
          ...r,
          [group.parentKey]:
            refusalText(err),
        }));
      })
      .finally(() => setBusyFolder(null));
  };

  const rescan = () => {
    const before = data?.lastRead?.at;
    setRescanning(true);
    rescanSharing(mappingId)
      .then((r) => {
        setRefreshed({ as: 'read', answer: r });
        refresh();
      })
      // A refused rescan says why, where the server wrote the reason itself,
      // with its Dutch beside it: a test migration's sharing none of which
      // could be kept (workplan 0162), a migration whose old account is not to
      // be found, or a closed organisation. Only a refusal, a 4xx: a fault of
      // ours, a 500, carries an English sentence only, and is said in the
      // reader's language with its reference (`serverMessage`). Where no answer
      // came at all, or a proxy gave up on it, the reading can still be going on
      // (`awaited`). Where something else than ours answered, it is not.
      .catch((err: unknown) => {
        const answer = (err as { response?: { status?: unknown; data?: unknown } })?.response;
        // The sentence and its Dutch, read as every refused press is read
        // (`refusalSentence`): both editions' `message` and `messageNl`
        // (workplan 0182 T3, T4, T7).
        const said = refusalSentence(answer?.data);
        if (said === undefined && (answer === undefined || answer.status === 504)) {
          setAwaited({ before, until: Date.now() + AWAITED_MS });
          refresh();
        } else if (said === undefined) setRefreshed({ as: 'unanswered' });
        else if (Number(answer?.status) >= 500) setRefreshed({ as: 'refused', en: serverMessage(err) });
        else setRefreshed({ as: 'refused', en: said.en, nl: said.nl });
      })
      .finally(() => setRescanning(false));
  };

  const isReading = rescanning || awaited !== null;
  const finished = Boolean(data?.reportingClosed);
  const summary = data?.summary;
  const settledCount = summary ? summary.total - summary.open : 0;

  // The fold is a PRESENTATION over the rows this page already has — no second
  // request, and the same pure rule `@openmig/shared` gives the appliance's
  // own report, so the two surfaces cannot disagree about what a folder covers.
  const grants = data?.grants ?? [];
  const grouped = groupShareGrants(grants);
  // EVERY ROW UNPLACED IS NOT THE SAME FINDING AS ONE ROW UNPLACED.
  //
  // A mapping last scanned before migration 0053 carries no placement at all,
  // so every row comes back `unplaced` and is correct to list on its own. What
  // would NOT be correct is printing "the old system did not say where this
  // sits" 482 times: that sentence earns its place when the absence is
  // SELECTIVE — these rows placed, that one not — and degenerates into noise
  // when it is universal, which is the wall this task exists to remove.
  //
  // So when nothing at all is placed, the page says it once at the top, names
  // the remedy, and renders exactly as it did before this feature existed. A
  // calendar sits in no folder, so it is no sign of either.
  const nothingPlaced =
    grants.some((g) => !isCalendar(g)) &&
    grouped.groups.length === 0 &&
    grouped.standalone.every((a) => a.reason === 'unplaced');
  const byId = new Map(grants.map((r) => [r.id, r]));
  const rowById = (id: string): ShareGrantRow | undefined => byId.get(id);
  const isRow = (r: ShareGrantRow | undefined): r is ShareGrantRow => r !== undefined;
  // WHAT WAITS FOR THE SWITCH (workplan 0052 T10), as the door's own gate has it:
  // the page offered every press before it, and only the last one was refused. A
  // server that does not say it holds nothing back here, and its door decides.
  const waitsForSwitch = (row: ShareGrantRow): boolean => canBeShared(row) && data?.beforeCutover?.includes(row.subject) === true;
  const heldBack = grants.filter(waitsForSwitch);
  // A row the last folder press did not share says why in its own card too,
  // for as long as it stays open; a press of its own says its own answer.
  const notSharedById = new Map(
    Object.values(folderNotShared)
      .flat()
      .map((r) => [r.id, r] as const),
  );
  const notSharedLine = (row: ShareGrantRow) => {
    const r = notSharedById.get(row.id);
    return r && row.state === 'open' ? notSharedSaid(r, locale) : undefined;
  };
  const renderRow = (row: ShareGrantRow, note?: React.ReactNode) => {
    // Only while the row is open: once it is settled, by whoever, what an
    // earlier press was told is about nothing.
    const own = row.state === 'open' ? refusals[row.id] : undefined;
    const fromFolder = own ? undefined : notSharedLine(row);
    return (
      <Row
        key={row.id}
        row={row}
        busy={busyIds.has(row.id) || settling(row.id) !== undefined}
        waitsForSwitch={waitsForSwitch(row)}
        onDecide={onDecide}
        refusal={own || fromFolder?.text}
        refusalLang={fromFolder?.english ? 'en' : undefined}
        refusalFromFolder={fromFolder !== undefined}
        confirmedGrantee={row.grantee ? pairs[row.grantee] : undefined}
        fromAddressChanges={tableSays(row.grantee)}
        note={note}
      />
    );
  };

  return (
    <div>
      {/* No hub link above the heading: the header names this migration and
          links to its page (UX sweep, 2026-10-17); a second link here printed
          the migration's raw id. */}
      <h2 className="text-lg font-semibold text-gray-900">{t('sharing.title')}</h2>
      <Hint className="mt-1" label="more" text={t('sharing.intro')} why={t('sharing.intro.more')} />

      <div className="mt-3 flex items-center gap-3 flex-wrap">
        {/* HOW FAR THE LIST IS, SAID (workplan 0189 T17, F35). Every press on
            this page changes this count, and it was plain text. It is a
            status line now, there from the start and empty on a list with no
            shares yet, so that the first count is said as well. Empty, it
            takes no room: its own gap is taken back. Not hidden, which would
            take it away from a screen reader until its words arrive. */}
        <span role="status" className="text-sm font-medium text-gray-900 empty:-mr-3">
          {summary && summary.total > 0 ? `${settledCount} / ${summary.total} ${t('sharing.progressSettled')}` : null}
        </span>
        <ActionButton pending={isReading} onClick={rescan}>
          {t('sharing.rescan')}
        </ActionButton>
        {/* How old the list is: the old account goes on, and what is shared there with it. */}
        {data?.lastRead !== undefined && data.lastRead.kindsRead > 0 && !isReading && (
          <span className="text-sm text-gray-600">{t('sharing.lastRead', { at: dateTime(data.lastRead.at) })}</span>
        )}
      </div>
      {/* Once for the whole page, in place of each press that is not there. */}
      {heldBack.length > 0 && (
        <p className="mt-2 text-sm text-gray-600">
          {t('sharing.beforeSwitch', {
            what: [
              ...(heldBack.some(isCalendar) ? [t('sharing.beforeSwitch.calendars')] : []),
              ...(heldBack.every(isCalendar) ? [] : [t('sharing.beforeSwitch.files')]),
            ].join(', '),
          })}
        </p>
      )}
      {summary && summary.openManual > 0 && (
        <p className="mt-1 text-sm text-gray-600">
          {summary.openManual === 1
            ? t('sharing.openManualNote.one')
            : t('sharing.openManualNote.many', { count: summary.openManual })}
        </p>
      )}
      {/* The server says THAT it is finished, and the page says it in the reader's language. */}
      {finished && <p className="mt-2 text-sm text-gray-500">{t('queue.reportingClosed')}</p>}
      {/* What a refresh came back with, said: a place that is there before the
          answer, so that a screen reader says what is put into it. */}
      <div role="status">
        {isReading ? (
          <p className="mt-3 text-sm text-gray-600">{t('sharing.reading')}</p>
        ) : (
          refreshed !== null && (
            <WhatCameBack refreshed={refreshed} finished={finished} empty={data !== undefined && data.grants.length === 0} />
          )
        )}
      </div>
      {/* What the last one said, on every later visit: what to note by hand before the switch was gone with the page. */}
      {data?.lastRead !== undefined && !isReading && refreshed === null && (
        <WhatCameBack
          refreshed={{ as: 'read', answer: { ...data.lastRead, open: data.summary.open, blindSpots: [] } }}
          finished={finished}
          empty={data.grants.length === 0}
        />
      )}

      {isLoading && <Loader2 className="mt-6 w-5 h-5 animate-spin text-gray-400" />}
      {error != null && (
        <p className="mt-4 text-sm text-amber-800">
          {t('sharing.loadFailed')}{' '}
          {serverMessage(error)}
        </p>
      )}
      {/* Only before a refresh. After one, the places above have said what is true. */}
      {data && data.grants.length === 0 && data.lastRead === undefined && !isReading && refreshed === null && (
        <p className="mt-6 text-sm text-gray-500">{t('sharing.empty')}</p>
      )}
      {nothingPlaced && (
        <p className="mt-3 text-sm text-gray-500">{t('sharing.notPlacedYet')}</p>
      )}
      {data && data.grants.length > 0 && (
        <ul className="mt-4 space-y-2">
          {/* Folded folders first, then everything that refused to fold. The
              order is the point: a deviation must never end up below three
              screens of collapsed folders, because it is the row somebody
              actually has to look at before a cutover. */}
          {grouped.groups.map((g) => (
            <GroupCard
              key={`${g.parentKey}\u0000${g.grants.join(',')}`}
              group={g}
              rows={g.rowIds.map(rowById).filter(isRow)}
              waitsForSwitch={g.rowIds.map(rowById).filter(isRow).some(waitsForSwitch)}
              busy={
                busyFolder === g.parentKey ||
                busyGroup === g.rowIds.filter((id) => rowById(id)?.state === 'open').join(',') ||
                // A press for the folder was answered, and the list is not read again yet.
                g.rowIds.some((id) => settling(id) === 'folder')
              }
              onDecideMany={onDecideMany}
              confirmed={pairs}
              fromAddressChanges={(grantee) => tableSays(grantee)}
              onConfirm={(grantee, address) =>
                setConfirmedPairs((p) => ({ ...p, [grantee]: address }))
              }
              onApplyFolder={onApplyFolder}
              refusal={folderRefusals[g.parentKey] || undefined}
              notShared={folderNotShared[g.parentKey]}
              waiting={folderWaiting[g.parentKey]}
            >
              {g.rowIds.map(rowById).filter(isRow).map((r) => renderRow(r))}
            </GroupCard>
          ))}
          {grouped.standalone.map((alone) => {
            // ONE explanation, on the FIRST of this item's rows. An item shared
            // with three people is three rows and a single reason it stands
            // apart; against each of them it is the wall again, in a smaller
            // font. Each card carries its own, so none of them is a line
            // floating between two tiles with nothing saying which it means.
            const aloneRows = alone.rowIds.map(rowById).filter(isRow);
            const why = nothingPlaced || aloneRows.every(isCalendar) ? undefined : <WhyAlone row={alone} />;
            return (
              <React.Fragment key={alone.rowIds.join(',')}>
                {aloneRows.map((r, i) => renderRow(r, i === 0 ? why : undefined))}
              </React.Fragment>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default Sharing;
