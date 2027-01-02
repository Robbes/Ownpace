// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A MIGRATION'S LINES, ONE PER DATA TYPE (workplan 0153 T3, T5; 0154 T1 (b)
 * to (d)): the data type, where from and where to as two tiles, its stage in
 * words, and one sentence under it. A person's card on Migrations and the
 * person's own page draw them alike, so they cannot say two things about one
 * migration.
 *
 * With the progress read (`progress-service.ts`), each data type has its own
 * stage, from its own phase, stop and pass, and the sentence says how far it
 * is: *18,234 of ~19,000 · last pass 2 minutes ago*, or *The check passed
 * yesterday* (`stage-line.ts`). Without it, while it loads or where it failed,
 * a line falls back to what the list carries: the migration's stage, and its
 * last pass. That reading cannot say *Ready to switch*, since the list does not
 * carry the check, and says *Kept in step* instead.
 *
 * ON A PHONE THE TILES ARE DRAWN ONCE (workplan 0159 row 19; the owner,
 * 2026-10-19: always, not only for a migration of several data types): below
 * `sm` every line repeating *Microsoft 365 account → Nextcloud* under a
 * migration already named for it took three rows a line. There the caller
 * draws the pair once, right under the migration's name (`MigrationTiles`),
 * and each line keeps its data type, chip and sentence; from `sm` up each line
 * draws it as before, and the caller's pair is gone. Only CSS chooses, so the
 * words in the page are the same at both widths, and the copy not shown is
 * `display: none`, which a screen reader does not read either: it hears the
 * pair once a migration on a phone, and once a line on a computer. A page that
 * draws `MigrationLines` draws `MigrationTiles` with it, or on a phone its
 * lines say neither where from nor where to.
 *
 * A SIGN-IN THAT ENDED (workplan 0189 T2): the line's chip says *Needs you* in
 * amber, where it said *Failed*, and the migration says once under its lines
 * what happened and where it is mended (`SignInEnded.tsx`).
 */
import React from 'react';
import { Link } from 'react-router';
import { stageOf, type DiscoveryDomain, type Stage } from '@openmig/shared';
import type { MappingListItem } from '../services/mapping-service.ts';
import {
  chipOf,
  fitLine,
  lineChip,
  lineParts,
  lineStage,
  type ChipStage,
  type LineFacts,
  type LinePart,
  type LinesProgress,
  type SentenceFacts,
} from '../services/stage-line.ts';
import StateChip from './StateChip.tsx';
import { SignInEnded } from './SignInEnded.tsx';
import { StartingOverLine } from './StartingOverLine.tsx';
import { StoppedUnconfirmed } from './StoppedUnconfirmed.tsx';
import ProviderTile from './ProviderTile.tsx';
import { DataTypeIcon, DataTypeLabel } from './icons/data-type-icons.tsx';
import { useT, useFormatters, useLocale } from '../i18n/index.tsx';
import { formatNumber } from '../i18n/datetime.ts';
import { usePersonsPage } from './persons-page.tsx';

/** A migration's stage, from what the list carries (see the header). */
export function listStage(m: Pick<MappingListItem, 'status' | 'lastSyncAt'>): Stage | undefined {
  return stageOf({ phase: m.status, completedOnce: Boolean(m.lastSyncAt) });
}

/**
 * What a migration's lines read: the list's row on managed, and the status's
 * on the appliance, which has no list (0153 T8).
 */
export type MigrationLineFacts = Pick<MappingListItem, 'sourceType' | 'targetType' | 'status' | 'domains' | 'lastSyncAt'> &
  // Managed only: an appliance has no plan, so nothing of it stops for want of a confirmation (0189 T21).
  Partial<Pick<MappingListItem, 'id' | 'stoppedUnconfirmed'>>;

function factsOf(m: Pick<MigrationLineFacts, 'status'>, domain: string, progress: LinesProgress): LineFacts {
  return {
    row: progress.report.domains.find((d) => d.domain === domain),
    migrationStatus: m.status,
    check: progress.report.check,
    failuresWaiting: progress.failuresWaiting,
    // Only the last 90 days: the read says it, so the list, a person's page and
    // the migration's own page all say *Kept in step* (workplan 0170, D8).
    ...(progress.report.recentOnly === true ? { recentOnly: true } : {}),
    ...(progress.report.startingOver !== undefined ? { startingOver: true } : {}),
  };
}

/**
 * Each line's stage, as the lines draw them: what a person's stage is the least
 * advanced of. Without the progress read, the migration's one stage.
 */
export function lineStages(
  m: Pick<MigrationLineFacts, 'status' | 'domains' | 'lastSyncAt'>,
  progress?: LinesProgress,
): (Stage | undefined)[] {
  if (!progress) return [listStage(m)];
  return m.domains.map((domain) => lineStage(factsOf(m, domain, progress)));
}

/**
 * Each line's chip, as the lines draw them: what a person's chip is the least
 * advanced of (`leastAdvancedChip`). A stage, or *Needs you* for a sign-in that
 * ended (workplan 0189 T2). Without the progress read, the migration's stage.
 */
export function lineChips(
  m: Pick<MigrationLineFacts, 'status' | 'domains' | 'lastSyncAt'>,
  progress?: LinesProgress,
): (ChipStage | undefined)[] {
  if (!progress) return [listStage(m)];
  return m.domains.map((domain) => lineChip(factsOf(m, domain, progress)));
}

/** Whether a data type of it waits for a sign-in that ended: what `SignInEnded` is drawn for. */
export function waitsForASignIn(m: Pick<MigrationLineFacts, 'status' | 'domains'>, progress?: LinesProgress): boolean {
  return progress !== undefined && m.domains.some((domain) => lineChip(factsOf(m, domain, progress)) === 'needs_you');
}

/**
 * The same stages by data type, for a migration's own page (0154 T1), which
 * draws one beside each row of its strip: from the facts a line reads, so the
 * page and the card say one thing about one data type.
 */
export function stagesByDomain(
  m: Pick<MigrationLineFacts, 'status' | 'domains'>,
  progress: LinesProgress,
): Partial<Record<DiscoveryDomain, Stage>> {
  const out: Partial<Record<DiscoveryDomain, Stage>> = {};
  for (const domain of m.domains) {
    const stage = lineStage(factsOf(m, domain, progress));
    if (stage) out[domain] = stage;
  }
  return out;
}

/** A line's sentence, and which parts it kept within the budget. */
export interface LineSentence {
  readonly text: string;
  readonly says: readonly LinePart['kind'][];
}

/**
 * The sentence under a stage, in the reader's language. The owner's lines and
 * a person's progress page (0154 T8) say it with these words, so somebody on
 * the phone to the person who sent them the link reads the same sentence.
 */
export function useLineSentence(): (stage: Stage | undefined, facts: SentenceFacts) => LineSentence {
  const t = useT();
  const { locale } = useLocale();
  const { relativeToNow } = useFormatters();
  // On a person's own page the line says *kopiëren*, never *migreren* or
  // *ronde* (workplan 0176 D14 (a)). The numbers are the same on both.
  const personsPage = usePersonsPage() !== null;
  const say = (part: LinePart): string => {
    switch (part.kind) {
      case 'ofAbout':
        return t('confirm.progress.ofAbout', {
          done: formatNumber(part.done, locale),
          total: formatNumber(part.total, locale),
        });
      case 'allCopied':
        // One is said as one (small finding r): never *All 1 copied*.
        return part.count === 1
          ? t('confirm.progress.allCopied.one')
          : t('confirm.progress.allCopied', { count: formatNumber(part.count, locale) });
      case 'bytesOfAbout':
        return t('confirm.progress.ofAbout', { done: part.done, total: part.total });
      case 'totalNotKnown':
        return t(personsPage ? 'view.person.line.totalNotKnown' : 'confirm.progress.totalNotKnown', {
          done: formatNumber(part.done, locale),
        });
      case 'noneFound':
        return t(personsPage ? 'view.person.line.noneFound' : 'confirm.progress.noneFound');
      case 'listedButEmpty':
        return part.count === 1
          ? t('confirm.progress.listedButEmpty.one')
          : t('confirm.progress.listedButEmpty.many', { count: formatNumber(part.count, locale) });
      case 'leftAsIs':
        return t('people.line.leftAsIs', { count: formatNumber(part.count, locale) });
      case 'lastPass':
        return t(personsPage ? 'view.person.line.lastPass' : 'people.line.lastPass', { when: relativeToNow(part.at) });
      case 'lastActive':
        return t('people.line.lastActive', { when: relativeToNow(part.at) });
      case 'checkPassed':
        return t('people.line.checkPassed', { when: relativeToNow(part.at) });
    }
  };
  return (stage, facts) => {
    // A person's own page says when a pass last worked in a line of its own,
    // with the date (`view.lastWorked`), so its sentence does not say it twice.
    const parts = lineParts(stage, facts, locale).filter((part) => !(personsPage && part.kind === 'lastActive'));
    // `fitLine` drops from the end, so what it keeps is the first parts.
    const kept = fitLine(parts.map(say));
    return { text: kept.join(' · '), says: parts.slice(0, kept.length).map((p) => p.kind) };
  };
}

/** Where from and where to, as two tiles. `className` says at which widths it shows (see the header). */
const Tiles: React.FC<{ migration: Pick<MigrationLineFacts, 'sourceType' | 'targetType'>; className: string }> = ({
  migration: m,
  className,
}) => {
  const t = useT();
  return (
    <span className={`${className} items-center gap-2 text-gray-700`}>
      <ProviderTile type={m.sourceType} role="source" size={20} />
      <span aria-hidden="true">→</span>
      {/* Heard, not seen: the arrow is drawn and the tiles' letters are
          hidden, so without it a screen reader said *Gmail Soverin*. */}
      <span className="sr-only">{t('people.line.to')}</span>
      <ProviderTile type={m.targetType} role="target" size={20} />
    </span>
  );
};

/**
 * The pair once, under a migration's name, on a phone only (see the header).
 * Full width, so in a wrapping row of the name and its actions it takes a row
 * of its own between them.
 */
export const MigrationTiles: React.FC<{
  migration: Pick<MigrationLineFacts, 'sourceType' | 'targetType'>;
  className?: string;
}> = ({ migration, className }) => (
  <Tiles migration={migration} className={['flex w-full text-sm sm:hidden', className].filter(Boolean).join(' ')} />
);

/**
 * WHY A STARTED MIGRATION DOES NOT MOVE (2026-12-23): it is due, and as many
 * passes run as may, so the sync tick starts its pass on a later minute. One
 * line for the migration, under its data types here and on its own page: a
 * person who had pressed *Start* saw nothing of it, and pressed again.
 *
 * Or another migration takes its copies out of the same new account (workplan
 * 0190). Said before the other: room for a pass would not help it then.
 */
export const WaitsForItsTurn: React.FC<{ progress?: LinesProgress; className?: string }> = ({ progress, className }) => {
  const t = useT();
  const { waitsForItsTurn, waitsForAnother } = progress?.report ?? {};
  if (waitsForAnother !== true && waitsForItsTurn !== true) return null;
  return (
    <p className={className} data-waits={waitsForAnother ? 'another' : 'turn'}>
      {t(waitsForAnother ? 'people.line.waitsForAnother' : 'people.line.waitsForItsTurn')}
    </p>
  );
};

/**
 * WHAT PAUSED MEANS (workplan 0189 T3, F18): one line under a paused migration
 * that copied before. Pause is one press, and the card said the word and no
 * more, so a person who pressed it could not tell whether what had arrived was
 * kept. Not for a migration that never started, whose chip says *Not started*
 * and which holds nothing yet. Not for a running migration with one data type
 * stopped, whose own page says what that stop means.
 */
export const PausedNote: React.FC<{ migration: MigrationLineFacts; progress?: LinesProgress; className?: string }> = ({
  migration,
  progress,
  className,
}) => {
  const t = useT();
  // One that nobody confirmed for a year stopped by itself, and says so (`StoppedUnconfirmed`).
  if (migration.stoppedUnconfirmed !== undefined) return null;
  // One that starts over says that instead: *until you start again* is not for it.
  if (progress?.report.startingOver !== undefined) return <StartingOverLine mappingId={progress.report.mappingId} step={progress.report.startingOver} className={className} />;
  if (migration.status !== 'paused' || !lineStages(migration, progress).includes('paused')) return null;
  return (
    <p className={className} data-paused>
      {t('people.line.paused')}
    </p>
  );
};

const DataTypeLines: React.FC<{ migration: MigrationLineFacts; progress?: LinesProgress }> = ({
  migration: m,
  progress,
}) => {
  const t = useT();
  const { relativeToNow } = useFormatters();
  const sentenceOf = useLineSentence();
  return (
    <ul className="mt-1">
      {m.domains.map((domain) => {
        const facts = progress ? factsOf(m, domain, progress) : undefined;
        const stage = facts ? lineStage(facts) : listStage(m);
        // What the chip says of it: the stage, or *Needs you* (workplan 0189 T2).
        const chip = chipOf(stage, facts?.row?.lastErrorCategory, facts?.startingOver);
        const said = facts ? sentenceOf(stage, facts) : undefined;
        const sentence = said?.text;
        // Calendars found and nothing read from them is not *none found*: it
        // is said in amber, beside whatever the stage says (`listedButEmpty`).
        const amber = said?.says[0] === 'listedButEmpty';
        // AN EXPORT'S LINE (0153 open question 5, item 2; drawn in
        // `wf-person-page.svg`): its files are its photos (owner decision D5),
        // and before it starts it waits for the export, which the line says,
        // with how to make one, rather than *No pass yet*.
        const fromExport = m.sourceType === 'archive';
        const waitsForExport = fromExport && stage === 'not_started';
        return (
          <li
            key={domain}
            data-domain={domain}
            {...(stage ? { 'data-stage': stage } : {})}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 py-1 text-sm"
          >
            {fromExport && domain === 'file' ? (
              <span className="inline-flex items-center gap-2">
                <DataTypeIcon name="photos" size={18} className="shrink-0" />
                <span>{t('start.what.photos')}</span>
              </span>
            ) : (
              <DataTypeLabel domain={domain} size={18} />
            )}
            <Tiles migration={m} className="hidden sm:flex" />
            {chip && <StateChip entity="stage" state={chip} />}
            {waitsForExport ? (
              <span className="text-gray-600">
                {t('people.line.waitsForExport')} ·{' '}
                <Link
                  to="/docs/archive#from-the-flow"
                  className="text-blue-700 underline underline-offset-2 hover:text-blue-900"
                >
                  {t('people.line.howToExport')} →
                </Link>
              </span>
            ) : facts ? (
              sentence && (
                <span className={amber ? 'text-amber-800' : 'text-gray-600'} {...(amber ? { 'data-tone': 'amber' } : {})}>
                  {sentence}
                </span>
              )
            ) : (
              <span className="text-gray-500">
                {m.lastSyncAt ? t('people.lastPass', { when: relativeToNow(m.lastSyncAt) }) : t('people.noPassYet')}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
};

export const MigrationLines: React.FC<{ migration: MigrationLineFacts; progress?: LinesProgress }> = ({
  migration,
  progress,
}) => (
  <>
    <DataTypeLines migration={migration} progress={progress} />
    <WaitsForItsTurn progress={progress} className="py-1 text-sm text-gray-700" />
    <PausedNote migration={migration} progress={progress} className="py-1 text-sm text-gray-700" />
    {migration.id !== undefined && (
      <StoppedUnconfirmed
        mappingId={migration.id}
        stoppedFrom={migration.stoppedUnconfirmed}
        afterTheSwitch={migration.status === 'done'}
        className="py-1 text-sm text-gray-700"
      />
    )}
    {progress && waitsForASignIn(migration, progress) && (
      <SignInEnded mappingId={progress.report.mappingId} className="py-1 text-sm" />
    )}
  </>
);
