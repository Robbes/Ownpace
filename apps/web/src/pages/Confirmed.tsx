// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The confirmed list (workplan 0117 T2, D10) — the screen.
 *
 * **This is the page somebody deletes their originals on the strength of.**
 * Everything below follows from that sentence, and it is why the server half
 * shipped a month before this one: a list that overstates its evidence by one
 * word is a person emptying a folder they should have kept.
 *
 * ## What is on screen, and why it is not everything
 *
 * > ✅ D10 *"(a): a headline count, every row that is NOT verified, the total
 * > stated, and a full export."*
 *
 * The headline is what CAN be claimed; the table is what somebody can ACT on;
 * the total says nothing has been quietly omitted; the export is the complete
 * account, for reconciling one file at a time. A verified row is not on screen
 * because there is nothing to do about it — which is exactly why the export
 * exists beside it rather than instead of it.
 *
 * ## Behind a button, and never polled
 *
 * `GET .../confirmed-list` WALKS the mapping's items, because the headline is
 * derived at read time rather than stored (slice 1's rule: no stale word in
 * the database). So this screen reads once on mount and re-reads when a pass
 * lands — a `setInterval` on the list itself would walk a family file account
 * every few seconds. The pass's own progress is a run row, which is cheap.
 *
 * That last sentence was true of the design and false of the product until
 * 2026-09-13. The run row said `itemsProcessed: 0` for the whole of a pass,
 * because only `finishRun` ever wrote it — so the cheap thing this screen was
 * sent to poll had nothing in it, and a twenty-seven-minute pass over 7,468
 * real items looked exactly like a hung one. The pass notes its progress now,
 * and `PassLine` shows it moving beside a spinner.
 *
 * ## The states are not a scale
 *
 * `confirmed-list.ts` is explicit: the claims are different QUESTIONS, not
 * confidence levels, and `unchecked` / `missing` / `never-placed` are three
 * different facts a list must never render alike. So each state gets its own
 * word and its own sentence, and none of them is a star rating. The sentence
 * is the word's hover for a mouse, and a fold under the list for everyone
 * else: a phone has no hover, on the page somebody decides from whether
 * their originals can go (the UX sweep).
 *
 * ## Read back, never "the check"
 *
 * This page's pass reads each item back from the destination. *The check* is
 * Verify's run, and on the same day both pages said *Checked <date>* about
 * different runs; this one is *read back* / *teruglezen* (GLOSSARY.md).
 *
 * ## An account that is counted and not named
 *
 * Where the person being migrated connected the account themselves, its items
 * are theirs to name (ADR-0035 decision 5; the owner, 2026-12-24). The server
 * sends numbers (`namesWithheld`) and this page says why, then how many items
 * of each type have which result (`Counts`). Its download is those numbers.
 *
 * ## One list, read on a phone
 *
 * Six columns did not fit a phone: names broke mid-letter and two columns ran
 * off the edge. Below `sm` each row is a small grid (the item on its own
 * line, then where it is, then the result and how it was compared), the same
 * cells restyled rather than drawn twice, so each value is still one text
 * node. From `sm` up it is the table it was, in a box a keyboard can scroll.
 *
 * ## An identifier that is blank, and why it says so
 *
 * `item.natural_key` was written as `''` on every row in the repository's
 * history until 2026-09-12. Rows written before that carry a blank there and
 * cannot be backfilled — the plain text is not recoverable from its sha256 —
 * so they repair one at a time as a pass re-walks the source. A blank cell
 * would read as *this item has no name*, on the one document where that is a
 * frightening thing to read, so the blank is named and its reason is one hover
 * away.
 */

import React from 'react';
import { Link, useParams } from 'react-router';
import { AlertCircle, Download, Loader2 } from 'lucide-react';
import { ROW_STATES } from '@openmig/shared';
import type {
  ClaimKind,
  ConfirmedListQueue,
  ConfirmedRowView,
  RowState,
  RunReport,
} from '@openmig/shared';
import {
  fetchConfirmedList,
  fetchConfirmedListExport,
  fetchRuns,
  startConfirmation,
} from '../services/operating-service.ts';
import { useT, useFormatters } from '../i18n/index.tsx';
import { useDownloadName } from '../i18n/download-name.ts';
import { isSelfHost } from '../services/edition.ts';
import MappingHubLink from '../components/MappingHubLink.tsx';
import type { StringKey } from '../i18n/index.tsx';
import { DOMAIN_STRING_KEY } from '../i18n/domain-words.ts';
import { PAUSE_KEY } from '../i18n/pause-key.ts';
import { serverMessage } from '../services/api.ts';

/**
 * A word and a sentence per state — total over `RowState`, so a ninth state is
 * a compile error here rather than an unlabelled row on this page.
 *
 * `verified` is in the map and not on the table: the server sends only
 * non-verified rows, and a record that omitted it would stop being total the
 * day that changes.
 */
const STATE: Readonly<
  Record<RowState, { nameKey: StringKey; helpKey: StringKey; className: string }>
> = {
  verified: {
    nameKey: 'confirmed.state.verified',
    helpKey: 'confirmed.help.verified',
    className: 'text-emerald-700',
  },
  differs: {
    nameKey: 'confirmed.state.differs',
    helpKey: 'confirmed.help.differs',
    className: 'text-red-700',
  },
  present: {
    nameKey: 'confirmed.state.present',
    helpKey: 'confirmed.help.present',
    className: 'text-gray-700',
  },
  yours: {
    nameKey: 'confirmed.state.yours',
    helpKey: 'confirmed.help.yours',
    className: 'text-gray-700',
  },
  missing: {
    nameKey: 'confirmed.state.missing',
    helpKey: 'confirmed.help.missing',
    className: 'text-red-700 font-medium',
  },
  'never-placed': {
    nameKey: 'confirmed.state.neverPlaced',
    helpKey: 'confirmed.help.neverPlaced',
    className: 'text-amber-800',
  },
  'name-taken': {
    nameKey: 'confirmed.state.nameTaken',
    helpKey: 'confirmed.help.nameTaken',
    className: 'text-amber-800',
  },
  removed: {
    nameKey: 'confirmed.state.removed',
    helpKey: 'confirmed.help.removed',
    className: 'text-gray-500',
  },
  unchecked: {
    nameKey: 'confirmed.state.unchecked',
    helpKey: 'confirmed.help.unchecked',
    className: 'text-gray-500',
  },
};

/** Why a pass stopped, each with its own sentence: total, so a new reason is a compile error here. */
const PASS_STOPPED: Readonly<
  Record<Extract<ConfirmedListQueue['lastPass'], { state: 'stopped' }>['because'], StringKey>
> = {
  'organisation-closed': 'confirmed.passStopped.closed',
  'grant-withdrawn': 'confirmed.passStopped.withdrawn',
  'cut-off': 'confirmed.passStopped.cutOff',
};

/** What was compared. Named, never scored — see the file header. */
const CLAIM: Readonly<Record<ClaimKind, StringKey>> = {
  'byte-hash': 'confirmed.claim.byteHash',
  fingerprint: 'confirmed.claim.fingerprint',
  'container-parts': 'confirmed.claim.containerParts',
  none: 'confirmed.claim.none',
};

/**
 * THE ORDER THE REST OF THE ACCOUNT IS READ IN.
 *
 * Annotated as a total record over every state but `verified`, so a tenth state
 * cannot be added without deciding where in this sentence it belongs — a state
 * missing from the order would be items missing from the account.
 *
 * Ranked by what it asks of the reader, not by size: `missing` is the loudest
 * row on the page and goes first however few there are, `yours` asks nothing
 * and goes last however many. `verified` is absent because it IS the headline;
 * repeating it here would invite adding the two together.
 */
const BREAKDOWN_RANK: Readonly<Record<Exclude<RowState, 'verified'>, number>> = {
  missing: 1,
  differs: 2,
  'never-placed': 3,
  'name-taken': 4,
  unchecked: 5,
  removed: 6,
  present: 7,
  yours: 8,
};

const BREAKDOWN_ORDER = ROW_STATES.filter((state) => state !== 'verified').sort(
  (a, b) =>
    BREAKDOWN_RANK[a as Exclude<RowState, 'verified'>] -
    BREAKDOWN_RANK[b as Exclude<RowState, 'verified'>],
);

/** What was verified first, then the rest in the order above. */
const READING_ORDER: readonly RowState[] = ['verified', ...BREAKDOWN_ORDER];

/**
 * WHERE THE REST OF THE ACCOUNT STANDS (owner, 2026-09-17).
 *
 * The headline claims what was re-read and matched, and must not widen. This
 * is everything else, counted: the owner's first real migration put roughly six
 * thousand items on his destination as `yours` — his own copies, already there,
 * never written by us — and read
 *
 *     0 of 7,480 items … verified by hash
 *     Checking since 10:10 PM — 6,300 of 7,480 checked so far
 *
 * Both numbers true, and the page said nothing at all about the six thousand.
 * The only other figure visible was progress, which read as a contradiction:
 * *"this seems double."*
 *
 * Each state keeps the word and the hover sentence the table gives it, so the
 * line teaches the same vocabulary rather than a second one. Nought is not
 * printed: a row of seven zeroes hides the one number that is not.
 */
function Breakdown({ q }: { q: ConfirmedListQueue }): React.ReactElement | null {
  const t = useT();
  const { number } = useFormatters();
  const shown = BREAKDOWN_ORDER.filter((state) => q.byState[state] > 0);
  if (shown.length === 0) return null;
  return (
    <p className="mt-1 text-sm text-gray-700">
      {t('confirmed.breakdown')}{' '}
      {shown.map((state, i) => (
        <span key={state}>
          {i > 0 && <span className="text-gray-400"> · </span>}
          <span className={STATE[state].className} title={t(STATE[state].helpKey)}>
            {t(STATE[state].nameKey)}
          </span>{' '}
          <span className="tabular-nums">{number(q.byState[state])}</span>
        </span>
      ))}
    </p>
  );
}

/**
 * The legend: what each result word means, in a fold a finger can open
 * (0145 T7 (b)'s rule: a `title` that carries information shown nowhere
 * else moves into text or a fold). Only the results this account has, in
 * the order the breakdown reads them; the hover stays for a mouse. Then, where
 * a row of the list says *name not recorded*, what that means: it was that
 * cell's hover text.
 */
function Legend({ q }: { q: ConfirmedListQueue }): React.ReactElement | null {
  const t = useT();
  const shown = READING_ORDER.filter((state) => q.byState[state] > 0);
  if (shown.length === 0) return null;
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer select-none text-gray-500">{t('confirmed.legend')}</summary>
      <ul className="mt-1 space-y-1 text-gray-600">
        {shown.map((state) => (
          <li key={state}>
            <span className={STATE[state].className}>{t(STATE[state].nameKey)}</span>: {t(STATE[state].helpKey)}
          </li>
        ))}
        {q.namesWithheld === undefined && q.rows.some((r) => r.displayName === undefined && r.naturalKey === '') && (
          <li>
            <span className="text-gray-500 italic">{t('confirmed.noKey')}</span>: {t('confirmed.noKey.help')}
          </li>
        )}
      </ul>
    </details>
  );
}

/**
 * A Type and a Where cell: small on a phone, under the item; a column from `sm`. A folder may break anywhere, and the type is a
 * word: in a column that may break anywhere it stood in two pieces, for such a column gets no width of its own (2027-01-01).
 */
const SIDE_CELL = 'text-xs text-gray-600 sm:table-cell sm:py-2 sm:pr-3 sm:text-sm';

/**
 * A DECLARED CHANGE, NEVER A SILENT ONE (workplan 0168 §3.1, T5; ADR-0055):
 * a verified item written with the organisation's current address table is
 * *Matches, with your new address*. The mark is said on a VERIFIED row only:
 * on any other it would put *Matches* beside *Missing* or *Differs*, on the
 * list people delete their originals by (the review's B2). The server sends
 * no verified row today, so the account's address changes are said as counts
 * beside the headline (`AddressCounts`), and the export carries each row's.
 */
function AddressLine({ r }: { r: ConfirmedRowView }): React.ReactElement | null {
  const t = useT();
  if (r.state !== 'verified' || r.address !== 'changed') return null;
  return <span className="block text-xs text-emerald-700">{t('addresses.confirmedList.changed')}</span>;
}

/**
 * THE ACCOUNT'S ADDRESS CHANGES, COUNTED (ADR-0055; workplan 0168 T5, §6.3):
 * how many copies carry a new address under the table as it is now, and how
 * many were copied before its latest change, from the list's own counts over
 * every item (`addressChanges`), never tallied from the rows it was sent.
 * Nought is not printed, as in the breakdown.
 */
function AddressCounts({ q }: { q: ConfirmedListQueue }): React.ReactElement | null {
  const t = useT();
  const { number } = useFormatters();
  const counts = q.addressChanges;
  if (counts === undefined || (counts.changed === 0 && counts.older === 0)) return null;
  // Of the older copies, those nothing will change, said apart and never as
  // waiting (the owner, 2026-11-23; ADR-0055 decisions 5 and 6): no safe way
  // to update them on the new system, or changed in the old account after
  // the switch.
  const unguarded = Math.min(counts.unguarded ?? 0, counts.older);
  const left = Math.min(counts.left ?? 0, counts.older - unguarded);
  const older = counts.older - unguarded - left;
  const parts: React.ReactElement[] = [];
  if (counts.changed > 0) {
    parts.push(<span key="changed">{t('addresses.confirmedList.changedCount', { count: number(counts.changed) })}</span>);
  }
  if (older > 0) {
    parts.push(
      <span key="older" className="text-amber-800">
        {t('addresses.confirmedList.olderCount', { count: number(older) })}
      </span>,
    );
  }
  if (unguarded > 0) {
    parts.push(
      <span key="unguarded" data-address-unguarded>
        {t('addresses.confirmedList.unguardedCount', { count: number(unguarded) })}
      </span>,
    );
  }
  if (left > 0) {
    parts.push(
      <span key="left" data-address-left>
        {t('addresses.confirmedList.leftCount', { count: number(left) })}
      </span>,
    );
  }
  return (
    <p className="mt-1 text-sm text-gray-700" data-address-counts>
      {parts.map((part, i) => (
        <React.Fragment key={part.key}>
          {i > 0 && <span className="text-gray-400"> · </span>}
          {part}
        </React.Fragment>
      ))}
    </p>
  );
}

function Row({ r }: { r: ConfirmedRowView }): React.ReactElement {
  const t = useT();
  const { dateTime } = useFormatters();
  const s = STATE[r.state];
  return (
    <tr className="grid grid-cols-2 gap-x-3 gap-y-0.5 border-b border-gray-100 py-2 last:border-0 sm:table-row sm:py-0 align-top">
      <td className={SIDE_CELL}>{t(DOMAIN_STRING_KEY[r.domain])}</td>
      <td className={`${SIDE_CELL} [overflow-wrap:anywhere]`}>{r.collection}</td>
      <td className="col-span-2 order-first font-medium [overflow-wrap:anywhere] sm:order-none sm:table-cell sm:py-2 sm:pr-3">
        {/* THE NAME, WHEN THERE IS ONE (the owner, 2026-09-17: *"Why not show
            calander item names and contact names?"*).
            The identifier moves to the hover rather than onto a second line.
            It is what somebody searches their OLD account with, so it cannot
            just be dropped — but for a calendar event and a contact it is a
            UID, and a UID under every row is the wall of text the owner asked
            us to compress out of this product on the same afternoon. The CSV
            export carries both, in two columns, because a file being
            reconciled offline has room for both and a table cell does not. */}
        {r.displayName !== undefined ? (
          <span className="text-gray-900" title={r.naturalKey === '' ? undefined : r.naturalKey}>
            {r.displayName}
          </span>
        ) : r.naturalKey === '' ? (
          // Not "unknown item" — "we did not record the name". The difference
          // matters on this page more than anywhere else in the product.
          <span className="text-gray-500 italic">{t('confirmed.noKey')}</span>
        ) : (
          // No name, but an identifier: a file's path, a Message-ID, or a row
          // from before names were recorded. Exactly what this page showed
          // before, which is why an old row loses nothing.
          <span className="text-gray-900">{r.naturalKey}</span>
        )}
      </td>
      <td className="sm:table-cell sm:py-2 sm:pr-3">
        <span className={s.className} title={t(s.helpKey)}>
          {t(s.nameKey)}
        </span>
        <AddressLine r={r} />
      </td>
      <td className="text-xs text-gray-600 sm:table-cell sm:py-2 sm:pr-3">{t(CLAIM[r.claim])}</td>
      <td className="text-xs text-gray-600 sm:table-cell sm:py-2 sm:pr-3">
        {r.confirmedAt === null ? '—' : dateTime(r.confirmedAt)}
      </td>
    </tr>
  );
}

/**
 * THE ACCOUNT IN NUMBERS (ADR-0035 decision 5; the owner, 2026-12-24): how many
 * items of each type have which result, where a row would name what is in an
 * account its person connected themselves. The verified ones are in it too,
 * unlike the list's: a number is read at a glance, and per type it says how far
 * each of them is.
 */
function Counts({ counts }: { counts: NonNullable<ConfirmedListQueue['namesWithheld']> }): React.ReactElement {
  const t = useT();
  const { number } = useFormatters();
  return (
    <div className="mt-3">
      <p className="text-sm text-gray-600">{t('confirmed.withheld')}</p>
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-gray-500 border-b border-gray-200">
            <th className="py-2 pr-3 font-medium">{t('confirmed.col.domain')}</th>
            <th className="py-2 pr-3 font-medium">{t('confirmed.col.state')}</th>
            <th className="py-2 text-right font-medium">{t('confirmed.col.items')}</th>
          </tr>
        </thead>
        <tbody>
          {counts.flatMap(({ domain, byState }) =>
            READING_ORDER.filter((state) => byState[state] > 0).map((state) => (
              <tr key={`${domain}:${state}`} className="border-b border-gray-100 last:border-0 align-top">
                <td className="py-2 pr-3 text-gray-600">{t(DOMAIN_STRING_KEY[domain])}</td>
                <td className="py-2 pr-3">
                  <span className={STATE[state].className} title={t(STATE[state].helpKey)}>
                    {t(STATE[state].nameKey)}
                  </span>
                </td>
                <td className="py-2 text-right tabular-nums">{number(byState[state])}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>
    </div>
  );
}

function ExportButton({ mappingId, countsOnly }: { mappingId?: string; countsOnly: boolean }): React.ReactElement {
  const t = useT();
  const nameFor = useDownloadName();
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);
  return (
    <span>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setFailed(null);
          fetchConfirmedListExport(mappingId)
            .then(async ({ blob, filename }) => {
              // Named for the migration and the day where its name is known;
              // the server's name otherwise (the appliance's flat list).
              const name = (await nameFor(mappingId, t('download.confirmed'), 'csv')) ?? filename;
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = name;
              a.click();
              URL.revokeObjectURL(url);
            })
            .catch((err: unknown) => {
              // A download button that silently does nothing is a support
              // ticket, and this one hands over the complete account.
              setFailed(serverMessage(err));
            })
            .finally(() => setBusy(false));
        }}
        className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 text-gray-800 hover:bg-gray-50 disabled:opacity-50"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
        {t(countsOnly ? 'confirmed.export.counts' : 'confirmed.export')}
      </button>
      {failed !== null && <span className="ml-2 text-sm text-amber-800">{failed}</span>}
    </span>
  );
}

function PassLine({
  q,
  checked,
}: {
  q: ConfirmedListQueue;
  /** Items this pass has walked so far, when a watch is reading its run row. */
  checked: number | null;
}): React.ReactElement {
  const t = useT();
  const { dateTime, number } = useFormatters();
  const p = q.lastPass;
  if (p.state === 'never-run') {
    return <p className="text-xs text-gray-500">{t('confirmed.neverRun')}</p>;
  }
  if (p.state === 'running') {
    return (
      <p className="flex items-center gap-1.5 text-xs text-gray-500">
        {/*
          A pass over a real account runs for half an hour, and until now the
          only sign it was alive was a start time that never changed. The
          spinner says WORKING and the count says HOW FAR — together they are
          what tells a long pass apart from a hung one, which is the whole of
          what somebody watching this page wants to know.
        */}
        <Loader2 className="w-3 h-3 animate-spin flex-shrink-0" />
        <span>
          {t('confirmed.running')} {dateTime(p.startedAt)}
          {/*
            READ BACK, not verified, and the two are not interchangeable:
            this counts every item the pass has walked, while the headline
            above counts only the ones the target confirmed (by hash, or by
            fingerprint for calendar and contacts). The smaller number is the
            claim; this one is the progress. Labelling both "verified" would
            inflate the claim by everything the pass looked at and did not
            confirm.
          */}
          {checked !== null && (
            <>
              {' — '}
              {number(checked)} {t('confirmed.checked.of')} {number(q.total)}{' '}
              {t('confirmed.checked.rest')}
            </>
          )}
        </span>
      </p>
    );
  }
  if (p.state === 'stopped') {
    // Stopped because the access ended, by the close of this organisation
    // (workplan 0139 T7) or by the person who gave it: not a failure, and not
    // a finished check either. What it confirmed before that stands, and the
    // rest read unchecked, so it is dated by the moment it stopped and says
    // why, in the page's own words. One that was cut off has no such moment,
    // and is dated by its beginning.
    return (
      <p className="text-xs text-gray-500">
        {t(PASS_STOPPED[p.because])} {dateTime(p.because === 'cut-off' ? p.startedAt : p.finishedAt)}
      </p>
    );
  }
  if (p.state === 'failed') {
    // A failed pass is not a result. Saying "checked at …" over a pass that
    // died would date a document by the moment it stopped being trustworthy.
    return (
      <p className="text-xs text-amber-800">
        {t('confirmed.passFailed')} {dateTime(p.finishedAt)}
        {p.error !== undefined ? ` — ${p.error}` : ''}
      </p>
    );
  }
  return (
    <p className="text-xs text-gray-500">
      {t('confirmed.checkedAt')} {dateTime(p.finishedAt)}
    </p>
  );
}

function Mapping({
  mappingId,
  q,
  checked,
}: {
  mappingId: string;
  q: ConfirmedListQueue;
  checked: number | null;
}): React.ReactElement {
  const t = useT();
  const { number } = useFormatters();
  return (
    <section className="mb-8 p-4 bg-white border border-gray-200 rounded-lg">
      <h3 className="font-semibold text-gray-900 mb-2">
        <MappingHubLink mappingId={mappingId} />
      </h3>

      {/*
        D10's headline, and the whole claim of this page. `verified` counts
        only rows re-read from the target that matched — `yours` and `present`
        are not in it, deliberately — and the total beside it is what stops the
        number reading as the whole account.
      */}
      <p className="text-gray-900">
        <span className="text-2xl font-semibold tabular-nums">{number(q.verified)}</span>{' '}
        <span className="text-sm">
          {t('confirmed.headline.of')} {number(q.total)} {t('confirmed.headline.rest')}
        </span>
      </p>
      <AddressCounts q={q} />
      <Breakdown q={q} />
      <PassLine q={q} checked={checked} />

      {/*
        Why the account is only PART checked, when there is a reason. Without
        it "12 of 50 000" reads as a bad result rather than as a day's budget
        spent — §7c's own warning about a list that misleads by omission.
      */}
      {q.pausedAt !== undefined && (
        <p className="mt-2 text-sm text-amber-800">
          {t('confirmed.paused')} {t(PAUSE_KEY[q.pausedAt.kind])}
        </p>
      )}

      {q.rows.length === 0 ? (
        <p className="mt-3 text-sm text-gray-600">
          {q.total === 0 ? t('confirmed.nothingYet') : t('confirmed.allVerified')}
        </p>
      ) : q.namesWithheld !== undefined ? (
        <Counts counts={q.namesWithheld} />
      ) : (
        // The box takes the focus, so a keyboard can scroll it where the
        // table is wider than the screen.
        <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label={t('confirmed.title')}>
          <table className="block w-full text-sm sm:table">
            <thead className="hidden sm:table-header-group">
              <tr className="text-left text-xs uppercase tracking-wide text-gray-500 border-b border-gray-200">
                <th className="py-2 pr-3 font-medium">{t('confirmed.col.domain')}</th>
                <th className="py-2 pr-3 font-medium">{t('confirmed.col.collection')}</th>
                <th className="py-2 pr-3 font-medium">{t('confirmed.col.item')}</th>
                <th className="py-2 pr-3 font-medium">{t('confirmed.col.state')}</th>
                <th className="py-2 pr-3 font-medium">{t('confirmed.col.claim')}</th>
                <th className="py-2 font-medium">{t('confirmed.col.when')}</th>
              </tr>
            </thead>
            <tbody className="block sm:table-row-group">
              {q.rows.map((r, i) => (
                <Row key={`${r.domain}:${r.collection}:${r.naturalKey}:${i}`} r={r} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/*
        Silent truncation reads as "covered everything" (0036 T3). Before any
        pass has run NOTHING is verified, so this is the ordinary case rather
        than an edge one — and the way out of it is the export, which is
        bounded by nothing.
      */}
      {q.truncated === true && (
        <p className="mt-3 text-sm text-amber-800">
          {t('confirmed.truncated.a')} {number(q.rows.length)} {t('confirmed.truncated.b')}
        </p>
      )}

      <Legend q={q} />
    </section>
  );
}

/**
 * How often the watch asks, and the most it will ask. See `watch`.
 *
 * The poll reads `GET .../runs`, which is ONE ROW — the contract sends a
 * screen watching a pass here for exactly that reason. So the cadence is cheap
 * and the cap is a safety net.
 *
 * It used to be the mechanism, and that was the bug. The watch asked *"is any
 * run open"*, which on a mapping in the continuous lane is true for ever, so
 * nothing but a timer could end it — and the timer was five minutes. A pass
 * over 7,468 real items took twenty-seven on 2026-09-13, so the watch expired
 * with the pass a fifth done and the screen went quiet while the work carried
 * on. Now the CONFIRM run's own status ends the watch, and this cap catches
 * only a run row that never closes at all. A read-back of many hours reaches it
 * too (2026-12-23): the list is then read once more, says that it still runs,
 * and the watch begins again.
 */
const POLL_MS = 5000;
const MAX_POLLS = 720;

/** The ledger's word for a confirmation pass — the one run this screen owns. */
const CONFIRM_KIND = 'confirm';

const isConfirm = (r: RunReport): boolean => r.kind === CONFIRM_KIND;
/**
 * The read-back this run is a part of still goes on: the run is open, or it
 * ended to continue in a next one, which has no row yet (2026-12-23).
 */
const goesOn = (r: RunReport): boolean =>
  r.status === 'running' || r.status === 'pending' || r.readBack?.continues === true;

const Confirmed: React.FC = () => {
  const { mappingId } = useParams<{ mappingId: string }>();
  const t = useT();

  const [list, setList] = React.useState<Record<string, ConfirmedListQueue> | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [checking, setChecking] = React.useState(false);
  const [joined, setJoined] = React.useState(false);
  /** How far the watched pass has got, and which mapping it belongs to. */
  const [checked, setChecked] = React.useState<number | null>(null);
  const [watchedId, setWatchedId] = React.useState<string | null>(null);

  const read = React.useCallback(() => {
    setLoading(true);
    return fetchConfirmedList(mappingId)
      .then((r) => {
        setList(r as Record<string, ConfirmedListQueue>);
        setError(null);
      })
      .catch((err: unknown) => setError(serverMessage(err)))
      .finally(() => setLoading(false));
  }, [mappingId]);

  React.useEffect(() => {
    void read();
  }, [read]);

  const pollRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const pollsRef = React.useRef(0);
  const stopPolling = React.useCallback(() => {
    if (pollRef.current !== null) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);
  React.useEffect(() => stopPolling, [stopPolling]);

  /**
   * Watch ONE pass's run row until it closes, reporting how far it has got.
   *
   * The run row is cheap; the list walks every item in the account. So the
   * poll goes to `/runs` and the expensive read happens exactly once, when
   * this pass's run is no longer open — which is the rule the contract states
   * and the reason this screen does not simply poll itself.
   *
   * `priorRunId` is the confirm run that was newest BEFORE the press, when
   * that one had already finished. The worker opens its own row a moment
   * after the press, and a poll landing in that gap would otherwise find the
   * PREVIOUS pass, read its `success`, and call this one done before it had
   * started. An id rather than a timestamp, so the browser's clock and the
   * server's never have to agree.
   */
  const watch = React.useCallback(
    (id: string, priorRunId: string | undefined) => {
      stopPolling();
      pollsRef.current = 0;
      setChecking(true);
      setWatchedId(id);
      const done = (): void => {
        stopPolling();
        setChecking(false);
        setChecked(null);
        setWatchedId(null);
        void read();
      };
      pollRef.current = setInterval(() => {
        pollsRef.current += 1;
        // The cap, which is now only reached by a run row that never closes:
        // re-read anyway, because a list a few minutes stale with its own
        // `lastPass` line saying so beats a spinner that never ends.
        if (pollsRef.current > MAX_POLLS) {
          done();
          return;
        }
        void fetchRuns(id)
          .then(({ runs }) => {
            const pass = runs.find(isConfirm);
            if (pass === undefined || pass.id === priorRunId) return;
            if (goesOn(pass)) {
              // Of the whole read-back: what its earlier parts got through too.
              setChecked((pass.readBack?.before ?? 0) + pass.itemsProcessed);
              return;
            }
            done();
          })
          .catch(() => {
            // A missed poll is not a failed pass — the worker may be busy or
            // the laptop asleep. Keep polling; the run row is authoritative.
          });
      }, POLL_MS);
    },
    [read, stopPolling],
  );

  /**
   * Pick the watch back up on a page that loads while a pass is running.
   *
   * A pass belongs to the SERVER, not to this tab. Somebody who presses the
   * button, closes the laptop and comes back is still owed the sight of it
   * working — and before this, `checking` was client state alone, so a reload
   * mid-pass showed a still page with an enabled button whose only effect was
   * to join the pass already under way.
   *
   * No `priorRunId`: `lastPass` is the confirm run's OWN state, read
   * server-side, so a list that says `running` is saying this pass exists and
   * is open. There is no gap to guard against.
   */
  React.useEffect(() => {
    if (list === null || pollRef.current !== null) return;
    const open = Object.entries(list).find(([, q]) => q.lastPass.state === 'running');
    if (open === undefined) return;
    watch(open[0], undefined);
  }, [list, watch]);

  /**
   * The mapping a press would act on, or `undefined` while there is none.
   *
   * On managed the URL carries it. On the appliance the screen is flat
   * (`/confirmed`, see `queuePathFor`), so the only source is the list — and
   * until that read lands there is no mapping to name. The BUTTON reads this
   * too, because a press with nothing to act on used to return here in
   * silence: on the appliance, for the width of the first read, `Check the
   * destination` was a live button that did nothing and said nothing.
   */
  const pressableId = mappingId ?? Object.keys(list ?? {})[0];

  /** Start a pass — or join the one already running — and watch it. */
  const start = () => {
    const id = pressableId;
    if (id === undefined) return;
    setChecking(true);
    setError(null);
    setJoined(false);
    setChecked(null);
    // Read the runs BEFORE pressing, so `watch` can tell this pass's row from
    // the one that was already there. A prior run still OPEN is deliberately
    // NOT excluded: that is the pass this press will join rather than replace,
    // and it is the one to watch. A read that fails is said, as a failed press
    // is, and nothing is pressed: without the prior run's id the watch could
    // take the last pass for this one.
    void fetchRuns(id)
      .then(({ runs }) => runs.find(isConfirm))
      .then((prior) =>
        startConfirmation(mappingId).then((r) => {
          // `started: false` means a pass was already under way and this
          // request joined it — an outcome, not an error, and the screen says
          // which.
          setJoined(Object.values(r).some((v) => v.started === false));
          watch(id, prior !== undefined && !goesOn(prior) ? prior.id : undefined);
        }),
      )
      .catch((err: unknown) => {
        setChecking(false);
        setWatchedId(null);
        setError(serverMessage(err));
      });
  };

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900">{t('confirmed.title')}</h2>
      <p className="mt-1 mb-4 text-sm text-gray-600">{t('confirmed.intro')}</p>
      {/* What happened, beside what is verified (0154 T5): the report and this
          list point at each other. Per migration, so on the appliance's flat
          list, which answers for every migration, each has its own page. */}
      {mappingId !== undefined && (
        <p className="-mt-2 mb-4 text-sm">
          <Link to={`/mappings/${encodeURIComponent(mappingId)}/report`} className="text-blue-700 hover:underline">
            {t('confirmed.toReport')} →
          </Link>
        </p>
      )}

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <button
          onClick={start}
          disabled={checking || pressableId === undefined}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {checking && <Loader2 className="w-4 h-4 animate-spin" />}
          {t('confirmed.check')}
        </button>
        <ExportButton
          {...(mappingId !== undefined ? { mappingId } : {})}
          countsOnly={Object.values(list ?? {}).some((q) => q.namesWithheld !== undefined)}
        />
        {/*
          Said before they press it. A pass re-reads the TARGET item by item
          and costs a request each — an operator who is not told that will
          assume it has hung and reload.
        */}
        <span className="text-xs text-gray-500">
          {t('confirmed.durationHint')}
          {isSelfHost() && <> {t('confirmed.applianceScope')}</>}
          {joined && <> {t('confirmed.joined')}</>}
        </span>
      </div>

      {error !== null && (
        <div className="flex items-start gap-2 p-4 mb-4 rounded-lg bg-red-50 text-red-800 text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-medium">{t('confirmed.couldNotRead')}</p>
            <p className="mt-1">{error}</p>
          </div>
        </div>
      )}

      {loading && list === null && <p className="text-sm text-gray-500">{t('confirmed.loading')}</p>}

      {list !== null &&
        Object.entries(list).map(([id, q]) => (
          <Mapping
            key={id}
            mappingId={id}
            q={q}
            checked={watchedId === id ? checked : null}
          />
        ))}
    </div>
  );
};

export default Confirmed;
