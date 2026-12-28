// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE FORMAT, SAID BEFORE START, AND CHOSEN THERE (workplan 0189 T13, finding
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
 * ## Always said, and open where the count asks (the owner, 2026-12-28)
 *
 * This drew nothing until the count named a kind left behind: the last screen
 * is long enough. Then the screens began to start each kind on a format that
 * can be edited, so the count names nothing, and the last screen named no
 * format at all. Somebody who pressed on at the third screen was not asked
 * again. The owner: *"always say which format Google Docs, Sheets, Slides and
 * Drawings come along in, with a press to change it there. It informs and
 * does not block."*
 *
 * So a migration that carries files from Google, or from Dropbox for its
 * Paper docs, says under its count what each kind arrives as. It says so as
 * soon as the migration has answered, whatever the count says and before it
 * is in: the format is the migration's own, and the count only says how many
 * files it touches. One press under the sentence opens the chooser.
 *
 * Where the count names a kind that a format can carry, the chooser is open
 * without a press, as it was. Forms, Sites and My Maps are counted too, and
 * no choice helps them, so they open nothing.
 *
 * THE SENTENCE WHILE FOLDED, THE SELECTS WHILE OPEN. Open, each select says
 * its kind's format and the chooser's own line says what stays behind. The
 * sentence beside them would say it twice, a few lines apart.
 *
 * NOTHING WAITS FOR IT. Start is held by the count and by the tick, as it
 * was, and by nothing here.
 *
 * ## In the chooser's own words
 *
 * Kinds that arrive as the same kind of file share a sentence, in the order
 * the chooser lists them: *"Google Docs, Sheets, and Slides arrive as
 * Microsoft Office files (.docx, .xlsx, and .pptx)."* Each list is joined as
 * the page's language joins one (`useFormatters().list`). What a file is
 * called is the chooser's rule (`formatFamilyOf`), so a select and this
 * sentence cannot name one file two ways. A kind left behind is said last, in
 * the sentence the chooser has for it.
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
  NATIVE_POLICY_EXTENSIONS,
  carriesGoogleNativeFiles,
  mayRevise,
  wizardTypeForConnectionKind,
  type DropboxPaperPolicy,
  type GoogleEditorKind,
} from '@openmig/shared';
import { useFormatters, useT } from '../../i18n/index.tsx';
import type { StringKey } from '../../i18n/strings.ts';
import { nativeKindKey } from '../../i18n/native-kind-key.ts';
import { Hint } from '../Hint.tsx';
import { EXPORT_FORMAT_WORDS, useFormats } from '../ExportPolicyPanel.tsx';
import {
  NativeFilePolicyChooser,
  formatFamilyOf,
  kindsLeftBehind,
  type NativeFilePolicyByKind,
  type NativeFormatFamily,
} from '../NativeFilePolicyChooser.tsx';
import { PaperFormatChooser } from '../PaperFormatChooser.tsx';
import type { MigrationCount } from '../ConfirmMigration.tsx';
import { refusedByKind } from './native-refusals.tsx';

/** A press a finger finds: the last screen is read on a phone. */
const SAVE =
  'inline-flex min-h-[44px] items-center rounded border border-blue-300 px-4 text-sm font-medium text-blue-800 hover:bg-blue-50 disabled:opacity-50';

/** The sentence for each kind of file a Google kind can arrive as. */
const ARRIVES_AS: Readonly<Record<NativeFormatFamily, StringKey>> = {
  office: 'confirm.format.office',
  odf: 'confirm.format.odf',
  image: 'confirm.format.image',
  pdf: 'confirm.format.pdf',
};

/** The sentence for what a Dropbox migration's Paper docs arrive as, or that they stay. */
const PAPER_ARRIVES_AS: Readonly<Record<DropboxPaperPolicy, StringKey>> = {
  markdown: 'confirm.format.paper.markdown',
  html: 'confirm.format.paper.html',
  refuse: 'account.paperFormat.leftBehind',
};

/**
 * The formats in force as what arrives: the kinds that arrive as the same
 * kind of file together, in the order the chooser lists the kinds, and the
 * kinds left behind apart.
 */
export function arrivalsOf(inForce: NativeFilePolicyByKind): {
  readonly arrive: ReadonlyArray<{
    readonly as: NativeFormatFamily;
    readonly kinds: ReadonlyArray<GoogleEditorKind>;
    readonly extensions: ReadonlyArray<string>;
  }>;
  readonly behind: ReadonlyArray<GoogleEditorKind>;
} {
  const behind = kindsLeftBehind(inForce);
  const arrive: Array<{ as: NativeFormatFamily; kinds: GoogleEditorKind[]; extensions: string[] }> = [];
  for (const kind of GOOGLE_EDITOR_KINDS) {
    const policy = inForce[kind];
    if (policy === 'refuse' || behind.includes(kind)) continue;
    const extension = NATIVE_POLICY_EXTENSIONS[policy][kind];
    const as = formatFamilyOf(policy, extension);
    const group = arrive.find((g) => g.as === as);
    if (group === undefined) arrive.push({ as, kinds: [kind], extensions: [extension] });
    else {
      group.kinds.push(kind);
      if (!group.extensions.includes(extension)) group.extensions.push(extension);
    }
  }
  return { arrive, behind };
}

/**
 * A list of kinds with the brand said once, as the chooser's own heading has
 * it: *Google Docs, Sheets and Slides*. Each name is the dictionary's. A list
 * whose names do not all open with the first one's first word is left as it
 * is, so a kind that is named otherwise one day is still named in full.
 */
export function brandSaidOnce(names: ReadonlyArray<string>): ReadonlyArray<string> {
  const brand = `${names[0]?.split(' ')[0] ?? ''} `;
  const shared = names.length > 1 && names.every((name) => name.startsWith(brand) && name.length > brand.length);
  return shared ? names.map((name, i) => (i === 0 ? name : name.slice(brand.length))) : names;
}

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
  const { list } = useFormatters();
  const { paper, inForce, chosen, setChosen, changed, saving, saved, refused, failed, save } = useFormats(
    mappingId,
    sourceKind,
    count.sourceConfig,
  );
  // WHOSE QUESTION IT IS: the two things the migration's own page asks before
  // it draws the same chooser (`ExportPolicyPanel`). A migration that carries
  // no files exports no document.
  const applies =
    (paper || carriesGoogleNativeFiles(wizardTypeForConnectionKind(sourceKind))) &&
    (count.expected ?? []).includes('file');
  // The kinds the count names that a format of this migration's can carry.
  const left = refusedByKind(count.domains).map(([kind]) => kind);
  const asks =
    applies &&
    (paper ? left.includes('paper') : left.some((kind) => (GOOGLE_EDITOR_KINDS as ReadonlyArray<string>).includes(kind)));
  // Open where the count asks, and then the reader's to fold. A count that
  // lands later opens it once more: it has just said to choose.
  const [open, setOpen] = React.useState(asks);
  React.useEffect(() => {
    if (asks) setOpen(true);
  }, [asks]);
  if (!applies) return null;

  const verdict = mayRevise('source.nativeFilePolicy');
  const words = EXPORT_FORMAT_WORDS[paper ? 'paper' : 'google'];
  // One per migration on a page that draws several: the ids must not meet.
  const id = `format-before-start-${mappingId}`;

  /** What arrives, and what stays behind, as sentences. */
  const sentences = (): ReadonlyArray<{ readonly text: string; readonly stays: boolean }> => {
    if (paper) {
      const policy = inForce.paper as DropboxPaperPolicy;
      return [{ text: t(PAPER_ARRIVES_AS[policy]), stays: policy === 'refuse' }];
    }
    const names = (kinds: ReadonlyArray<GoogleEditorKind>) =>
      list(brandSaidOnce(kinds.map((kind) => t(nativeKindKey(kind)))));
    const { arrive, behind } = arrivalsOf(inForce as NativeFilePolicyByKind);
    return [
      ...arrive.map((group) => ({
        text: t(ARRIVES_AS[group.as], { kinds: names(group.kinds), exts: list(group.extensions) }),
        stays: false,
      })),
      ...(behind.length > 0
        ? [{ text: t('account.nativePolicy.leftBehind', { kinds: names(behind) }), stays: true }]
        : []),
    ];
  };

  return (
    <div className="mt-3" data-format-before-start={mappingId}>
      {/* Said while the chooser is folded, and where no press is offered. */}
      {(!open || !verdict.allowed) && (
        <div className="space-y-1 text-sm" data-format-in-force>
          {sentences().map((sentence) => (
            <p key={sentence.text} className={sentence.stays ? 'text-amber-800' : 'text-gray-700'}>
              {sentence.text}
            </p>
          ))}
        </div>
      )}
      {/* The rule lives in `shared` and is asked, as the panel asks it. Should
          it ever refuse, the reason is said here and no press is offered. */}
      {!verdict.allowed && <p className="mt-3 text-sm text-amber-800">{verdict.reason}</p>}
      {verdict.allowed && (
        <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
          {/* Its own line of 44 pixels, with the fold's own mark before it.
              THE PRESS MOVES THE PAGE ITSELF. A browser opens a fold at the
              press and says so one step later (`toggle`), and until then the
              sentence stood over the open chooser: both at once, which is
              what this screen is built not to show. So the press is taken
              here, and the sentence and the chooser change places in one
              step. Enter and the space bar arrive as a press too. `toggle`
              still tells of a fold opened any other way, by a search in the
              page or by a test that opens every fold. */}
          <summary
            className="cursor-pointer select-none py-3 text-sm font-medium text-blue-700"
            onClick={(event) => {
              event.preventDefault();
              setOpen((now) => !now);
            }}
          >
            {t('confirm.format.change')}
          </summary>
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
        </details>
      )}
    </div>
  );
};

export default FormatBeforeStart;
