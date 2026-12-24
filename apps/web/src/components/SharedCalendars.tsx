// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * CALENDARS SOMEBODY ELSE SHARES WITH THE ACCOUNT (workplan 0171 T6, D1 (a);
 * the owner's "yes to all", 2026-12-24).
 *
 * A calendar that is not the account's own is left to its owner's migration,
 * and a person has to be told that before *Start*: a calendar missing from the
 * new account after the switch is found out too late. So each one stands under
 * the count with its owner and how much is in it, and each has its own *Copy
 * anyway*, for the calendar whose owner is not moving. On a migration that is
 * already running the same list stands on its page, where a tick may still be
 * set or taken away.
 *
 * ## Nothing here where there is nothing to choose
 *
 * The rows are the count's (`notOwned`), and only a migration that was made
 * with the choice has them. A migration from before it, an account nobody
 * shares a calendar with, and a source that does not say whose a calendar is
 * all draw nothing.
 *
 * ## The whole choice, with every press
 *
 * The route takes the full list of calendars to copy anyway, so a press while
 * another is being saved would send a list that lacks it. It is let go instead,
 * and the box is not disabled for it: that would take the keyboard's place on
 * the page away from somebody who tabbed to it.
 *
 * What was pressed is shown until the count, read again after the save, says
 * the same; a save that failed puts the tick back and says why (hard rule 9).
 *
 * ## An account a person connected themselves
 *
 * The organisation is told how many calendars there are and how much is in
 * them, never which (ADR-0035 decision 5), so there is one tick, for all of
 * them. Some copied and some not, which only the API can bring about here, is
 * a half tick.
 *
 * ## The appliance reads, and says where to write
 *
 * Its choice stands in the migration's mapping file, which no screen writes. So
 * the list there names each calendar's path, which is what the file takes.
 */
import React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import type { DiscoveryCollection, DiscoveryRecord } from '@openmig/shared';
import { mappingApi } from '../services/mapping-service.ts';
import { forgetTheCount } from '../services/mapping-cache.ts';
import { serverMessage } from '../services/api.ts';
import { useFormatters, useT, type StringKey } from '../i18n/index.tsx';
import { GuideLink } from './GuideLink.tsx';
import { Hint } from './Hint.tsx';

/** A count's row for a calendar that is not the account's own. */
export type SharedCalendar = DiscoveryCollection & {
  readonly notOwned: NonNullable<DiscoveryCollection['notOwned']>;
};

type CountedRow = Pick<DiscoveryRecord, 'domain' | 'perCollection'>;

/** The calendars of a count that somebody else shares with the account. */
export function sharedCalendarsOf(domains: ReadonlyArray<CountedRow>): SharedCalendar[] {
  return domains
    .filter((d) => d.domain === 'calendar')
    .flatMap((d) => (d.perCollection ?? []).filter((c): c is SharedCalendar => c.notOwned !== undefined));
}

/** `{count} event` / `{count} events`, the dictionary's convention. */
const plural = (base: string, n: number): StringKey => `${base}.${n === 1 ? 'one' : 'many'}` as StringKey;

/** What is chosen, as the route takes it: paths, or all of them. */
type Choice = 'all' | ReadonlyArray<string>;

/** One calendar as both editions show it: its name, whose it is, how much is in it. */
const CalendarFacts: React.FC<{ readonly calendar: SharedCalendar; readonly nameId?: string }> = ({
  calendar,
  nameId,
}) => {
  const t = useT();
  const { number } = useFormatters();
  const { owner } = calendar.notOwned;
  return (
    <>
      <p id={nameId} className="text-sm font-medium text-gray-900 break-words">
        {calendar.name}
      </p>
      <p className="text-sm text-gray-600 break-words">
        {owner !== undefined && <>{t('start.check.notOwned.owner', { owner })} · </>}
        {t(plural('start.check.notOwned.events', calendar.items), { count: number(calendar.items) })}
      </p>
    </>
  );
};

/** One *Copy anyway*, named by the calendar it is about where there is one. */
const CopyAnyway: React.FC<{
  readonly id: string;
  /** The element that names the calendar; the tick for all of them needs none. */
  readonly nameId?: string;
  readonly label: string;
  readonly checked: boolean;
  /** Some of what this tick stands for is copied and some is not. */
  readonly some?: boolean;
  readonly busy: boolean;
  readonly onPress: () => void;
}> = ({ id, nameId, label, checked, some = false, busy, onPress }) => (
  <label className="mt-1 flex items-start gap-2 py-1 text-sm text-gray-800 cursor-pointer">
    <input
      type="checkbox"
      checked={checked}
      ref={(box) => {
        if (box) box.indeterminate = some;
      }}
      onChange={onPress}
      aria-disabled={busy}
      {...(nameId === undefined ? {} : { 'aria-labelledby': `${nameId} ${id}` })}
      className="mt-0.5 flex-shrink-0"
    />
    <span id={id}>{label}</span>
  </label>
);

export const SharedCalendars: React.FC<{
  /** The migration the choice is saved on. */
  readonly mappingId: string;
  /** Its counts, as the discovery read answers them. */
  readonly domains: ReadonlyArray<CountedRow>;
  /** `page` on the migration's own page, where the list is its last count's; under a count otherwise. */
  readonly place?: 'count' | 'page';
}> = ({ mappingId, domains, place = 'count' }) => {
  const t = useT();
  const { number } = useFormatters();
  const queryClient = useQueryClient();
  const id = React.useId();
  const rows = sharedCalendarsOf(domains);
  // What was pressed, until the count says it too.
  const [pressed, setPressed] = React.useState<Choice | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);

  // The count is the source of truth, and it changes under this list each time
  // a save lands and the read is made again.
  const counted = rows.map((r) => `${r.notOwned.path ?? ''}:${r.notOwned.copied}`).join('\n');
  React.useEffect(() => setPressed(null), [counted]);

  if (rows.length === 0) return null;

  const copied = (row: SharedCalendar): boolean =>
    pressed === null
      ? row.notOwned.copied
      : pressed === 'all' || (row.notOwned.path !== undefined && pressed.includes(row.notOwned.path));

  const save = async (choice: Choice) => {
    if (saving) return;
    setPressed(choice);
    setSaving(true);
    setSaved(false);
    setFailed(null);
    try {
      await mappingApi.setCalendarsCopiedAnyway(mappingId, choice);
      await forgetTheCount(queryClient, mappingId);
      setSaved(true);
    } catch (err) {
      setPressed(null);
      setFailed(serverMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const named = rows.every((r) => r.notOwned.path !== undefined);
  const chosen = rows.filter(copied);
  const calendars = rows.reduce((sum, r) => sum + (r.notOwned.calendars ?? 1), 0);
  const events = rows.reduce((sum, r) => sum + r.items, 0);
  const every = chosen.length === rows.length;

  const Heading = place === 'page' ? 'h3' : 'h4';
  return (
    <section
      aria-labelledby={`${id}-title`}
      className={place === 'page' ? 'mt-8 p-4 bg-white border border-gray-200 rounded-lg' : 'mt-4'}
    >
      <Heading
        id={`${id}-title`}
        className={
          place === 'page'
            ? 'flex items-center gap-2 text-sm font-semibold text-gray-900'
            : 'text-sm font-medium text-gray-700'
        }
      >
        {place === 'page' && <CalendarDays className="w-4 h-4 flex-shrink-0 text-gray-500" />}
        {t('start.check.notOwned.title')}
      </Heading>
      <Hint
        text={t('start.check.notOwned.hint')}
        why={t('start.check.notOwned.why')}
        {...(place === 'page' ? { more: t('start.check.notOwned.later') } : {})}
      />
      {named ? (
        <ul className="mt-3 space-y-3">
          {rows.map((row, i) => {
            const path = row.notOwned.path!;
            const others = chosen.map((r) => r.notOwned.path!).filter((p) => p !== path);
            return (
              <li key={path}>
                <CalendarFacts calendar={row} nameId={`${id}-name-${i}`} />
                <CopyAnyway
                  id={`${id}-copy-${i}`}
                  nameId={`${id}-name-${i}`}
                  label={t('start.check.notOwned.copy')}
                  checked={copied(row)}
                  busy={saving}
                  onPress={() => void save(copied(row) ? others : [...others, path])}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-3">
          <p className="text-sm font-medium text-gray-900">
            {t(plural('start.check.notOwned.calendars', calendars), { count: number(calendars) })} ·{' '}
            {t(plural('start.check.notOwned.events', events), { count: number(events) })}
          </p>
          <p className="text-sm text-gray-600">{t('start.check.notOwned.unnamed')}</p>
          <CopyAnyway
            id={`${id}-copy`}
            label={t(calendars === 1 ? 'start.check.notOwned.copy' : 'start.check.notOwned.copyAll')}
            checked={every}
            some={!every && chosen.length > 0}
            busy={saving}
            onPress={() => void save(every ? [] : 'all')}
          />
        </div>
      )}
      {/* Said while something is ticked, so it is read before a tick is taken away. */}
      {chosen.length > 0 && <p className="mt-2 text-sm text-gray-600">{t('start.check.notOwned.untick')}</p>}
      {/* Always in the page, so a screen reader hears what is put into it. */}
      <p role="status" className="text-sm text-gray-700">
        {saving ? t('start.check.notOwned.saving') : saved ? t('start.check.notOwned.saved') : ''}
      </p>
      {failed !== null && (
        <p role="alert" className="text-sm text-red-700">
          {t('start.check.notOwned.failed')} {failed}
        </p>
      )}
      <GuideLink handle="start#shared-calendars" />
    </section>
  );
};

/** The same calendars on the appliance, whose choice stands in the mapping file. */
export const SharedCalendarsInTheFile: React.FC<{ readonly domains: ReadonlyArray<CountedRow> }> = ({ domains }) => {
  const t = useT();
  const id = React.useId();
  const rows = sharedCalendarsOf(domains);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby={`${id}-title`} className="mt-4">
      <h4 id={`${id}-title`} className="text-sm font-medium text-gray-700">
        {t('start.check.notOwned.title')}
      </h4>
      <Hint text={t('start.check.notOwned.file')} why={t('start.check.notOwned.why')} />
      <ul className="mt-3 space-y-3">
        {rows.map((row, i) => (
          <li key={row.notOwned.path ?? i}>
            <CalendarFacts calendar={row} />
            {row.notOwned.path !== undefined && (
              <p>
                <code className="text-sm text-gray-700 break-all">{row.notOwned.path}</code>
              </p>
            )}
            {row.notOwned.copied && (
              <p className="text-sm text-gray-800">{t('start.check.notOwned.file.copied')}</p>
            )}
          </li>
        ))}
      </ul>
      <GuideLink handle="start#self-hosted" />
    </section>
  );
};
