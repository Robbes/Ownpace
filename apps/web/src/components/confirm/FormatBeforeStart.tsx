// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE FORMAT, WHERE THE COUNT SAYS TO CHOOSE ONE (workplan 0189 T13, finding
 * F14).
 *
 * The count before Start names what a migration will not copy: *"412 Google
 * Docs will not be copied with this migration's export format. Choose one
 * that covers them, or accept leaving them behind."* Under it stood a
 * tick-box and nothing else. On the last screen of *Start a migration* the
 * format was chosen three screens back, and there is no way back to that
 * screen once the migration is set up. So the screen said to choose, and
 * offered only the tick.
 *
 * ## The one chooser, a third time
 *
 * The question is now asked in three places: where a migration is made, on
 * its own page, and here. All three draw `NativeFilePolicyChooser`, or
 * `PaperFormatChooser` for a Dropbox migration, and the two that change a
 * migration that exists share one save (`useFormats`). A chooser of this
 * screen's own would bring back the defect that the one chooser ended.
 *
 * ## Only where the count asks
 *
 * With every kind on a format, the count names nothing and this draws
 * nothing: the last screen is long enough. It appears with the sentence that
 * says *choose one*, and only for kinds a format can carry. Forms, Sites and
 * My Maps are counted too, and no choice helps them.
 *
 * Once it is on screen it stays, though the next count names nothing. The
 * selects then show what was chosen, with the chooser's own line under them.
 * A control that went away at the press would leave no trace of the choice.
 *
 * ## A save starts a new count
 *
 * The count on screen answers the format that was. So a save asks for the
 * count again (`countAgain`) and takes back the tick, which was given to
 * numbers that no longer hold. Start waits for the new count, as it waited
 * for the first.
 *
 * ## What a new format does to copies, only where there are copies
 *
 * *Review and start* opens the same count on a migration that ran before.
 * There a new format copies each changed document again under its new name,
 * and the old copy stays. The panel's sentence says so before the press. On a
 * migration that never ran there is no copy, and the sentence would be about
 * nothing.
 */
import React from 'react';
import {
  GOOGLE_EDITOR_KINDS,
  carriesGoogleNativeFiles,
  mayRevise,
  wizardTypeForConnectionKind,
  type DropboxPaperPolicy,
} from '@openmig/shared';
import { useT } from '../../i18n/index.tsx';
import { Hint } from '../Hint.tsx';
import { EXPORT_FORMAT_WORDS, useFormats } from '../ExportPolicyPanel.tsx';
import { NativeFilePolicyChooser, type NativeFilePolicyByKind } from '../NativeFilePolicyChooser.tsx';
import { PaperFormatChooser } from '../PaperFormatChooser.tsx';
import type { MigrationCount } from '../ConfirmMigration.tsx';
import { refusedByKind } from './native-refusals.tsx';

/** A press a finger finds: the last screen is read on a phone. */
const SAVE =
  'inline-flex min-h-[44px] items-center rounded border border-blue-300 px-4 text-sm font-medium text-blue-800 hover:bg-blue-50 disabled:opacity-50';

interface Props {
  mappingId: string;
  /** The count this stands in, with the migration's own settings. */
  count: MigrationCount;
  /** A format was saved: the tick belonged to the count before. */
  onSaved: () => void;
}

/**
 * Nothing until the migration has answered. Whose formats these are, Google's
 * four kinds or Dropbox's one, is the migration's to say, and a chooser drawn
 * before it is known would hold the wrong kinds.
 */
export const FormatBeforeStart: React.FC<Props> = (props) =>
  props.count.sourceKind === undefined ? null : <FormatOf {...props} sourceKind={props.count.sourceKind} />;

const FormatOf: React.FC<Props & { sourceKind: string }> = ({ mappingId, count, onSaved, sourceKind }) => {
  const t = useT();
  const { paper, chosen, setChosen, changed, saving, saved, refused, failed, save } = useFormats(
    mappingId,
    sourceKind,
    count.sourceConfig,
  );
  // The kinds the count names that a format of this migration's can carry.
  const left = refusedByKind(count.domains).map(([kind]) => kind);
  const asks = paper
    ? left.includes('paper')
    : carriesGoogleNativeFiles(wizardTypeForConnectionKind(sourceKind)) &&
      left.some((kind) => (GOOGLE_EDITOR_KINDS as ReadonlyArray<string>).includes(kind));
  const [asked, setAsked] = React.useState(false);
  React.useEffect(() => {
    if (asks) setAsked(true);
  }, [asks]);
  if (!asks && !asked) return null;

  const verdict = mayRevise('source.nativeFilePolicy');
  // The rule lives in `shared` and is asked, as the panel asks it. Should it
  // ever refuse, the reason is said here and no press is offered.
  if (!verdict.allowed) return <p className="mt-3 text-sm text-amber-800">{verdict.reason}</p>;

  const words = EXPORT_FORMAT_WORDS[paper ? 'paper' : 'google'];
  // One per migration on a page that draws several: the ids must not meet.
  const id = `format-before-start-${mappingId}`;
  return (
    <div className="mt-3" data-format-before-start={mappingId}>
      {paper ? (
        <PaperFormatChooser
          id={id}
          value={chosen.paper as DropboxPaperPolicy}
          onChange={(next) => setChosen({ paper: next })}
          disabled={saving}
        />
      ) : (
        <NativeFilePolicyChooser
          id={id}
          value={chosen as NativeFilePolicyByKind}
          onChange={setChosen}
          disabled={saving}
        />
      )}
      {changed && count.copiedBefore === true && verdict.consequence !== undefined && (
        <Hint tone="caution" className="mt-3" text={t(words.consequence)} why={t(words.consequenceWhy)} />
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={SAVE}
          disabled={saving || !changed}
          onClick={() =>
            void save((answer, formats) => {
              onSaved();
              count.countAgain(answer.updatedAt, formats);
            })
          }
        >
          {saving ? t('settings.exportPolicy.saving') : t('settings.exportPolicy.save')}
        </button>
        {saved !== null && (
          <span role="status" className="text-sm text-green-700">
            {/* The numbers above went with the press. The second sentence
                says why, until the new count is in. */}
            {count.stillCounting ? `${t('confirm.format.saved')} ${t('confirm.format.countingAgain')}` : t('confirm.format.saved')}
          </span>
        )}
      </div>
      {refused.length > 0 && (
        <div role="alert" className="mt-2 text-sm text-amber-800">
          <p>{t('settings.exportPolicy.refused')}</p>
          <ul className="mt-1 list-disc pl-5">
            {refused.map((r) => (
              <li key={r.field}>{r.reason}</li>
            ))}
          </ul>
        </div>
      )}
      {failed !== null && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {t('settings.exportPolicy.failed')} {failed}
        </p>
      )}
    </div>
  );
};

export default FormatBeforeStart;
