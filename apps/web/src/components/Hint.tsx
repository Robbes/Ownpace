// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * One line on screen, the rest behind a fold (workplan 0118 T1).
 *
 * Why a component: the owner read the wizard on 2026-09-05 and found every
 * field carrying three thoughts — what goes in the box, why, and a caveat —
 * all visible at once. The rule since then is one sentence under a control,
 * and everything else under a native `<details>` that says "Why?" until it
 * is opened. Field hints share this one shape, so a screen cannot grow a
 * second one with a different fold or a hint that runs on.
 *
 * The fold is native `<details>/<summary>`: no state, no script, keyboard
 * and screen-reader behaviour for free, and `toBeVisible` in a test knows
 * its content is hidden until opened. Its label is one of three words,
 * because a fold that has to explain itself is already too long.
 */
import React from 'react';
import { useT, type StringKey } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';
import { usePersonsPage } from './persons-page.tsx';

export type FoldLabel = 'why' | 'how' | 'more';

export const Hint: React.FC<{
  /**
   * The one sentence that stays on screen. Left out only where that line is
   * already on screen somewhere a fold cannot go: the *Experimental* tag, whose
   * word sits inside a card's `<button>` while its why folds beside the card
   * (0131 T2, 0145 T2). The fold alone renders then.
   */
  text?: string;
  /** What folds away — omitted, there is no fold at all. */
  why?: string;
  /** A link that belongs to the why, on a line of its own under it, inside the fold. */
  more?: React.ReactNode;
  /** The word on the fold: "Why?" for a hint, "How?" for a step, "More" for a choice. */
  label?: FoldLabel;
  /** Grey by default; `caution` for the one line that must be read before typing. */
  tone?: 'muted' | 'caution' | 'info' | 'note' | 'body';
  /** Wraps the pair; defaults to the field-hint spacing. */
  className?: string;
  /** Open on first render — for the step somebody is on right now. */
  open?: boolean;
  /**
   * The id of the on-screen sentence, for a control that must be described by
   * it (`aria-describedby`) because the sentence comes after it in the page.
   */
  id?: string;
}> = ({ text, why, more, label = 'why', tone = 'muted', className = 'mt-1', open, id }) => {
  const t = useT();
  // On a person's own page a sentence is 18 pixels and 7 to 1, and the fold a
  // target a finger finds (workplan 0176 T9); the member's screens are unchanged.
  const personsPage = usePersonsPage() !== null;
  const toneClass = personsPage
    ? { muted: 'text-gray-700', caution: 'text-amber-900', info: 'text-blue-900', note: 'text-yellow-900', body: 'text-gray-900' }[tone]
    : {
        muted: 'text-gray-500',
        caution: 'text-amber-800',
        info: 'text-blue-900',
        note: 'text-yellow-800',
        body: 'text-gray-700',
      }[tone];
  const foldClass = personsPage
    ? tone === 'note'
      ? 'text-yellow-900'
      : 'text-gray-800'
    : tone === 'note'
      ? 'text-yellow-800'
      : 'text-gray-500';
  const textSize = personsPage ? 'text-lg' : 'text-sm';
  const summarySize = personsPage ? 'inline-flex min-h-[44px] min-w-[44px] items-center underline' : '';
  return (
    <div className={className}>
      {text && (
        <p id={id} className={`${textSize} ${toneClass}`}>
          {text}
        </p>
      )}
      {why && (
        <details className={`${text ? 'mt-1 ' : ''}${textSize}`} open={open}>
          <summary className={`cursor-pointer select-none ${summarySize} ${foldClass}`}>
            {t(`fold.${label}` as StringKey)}
          </summary>
          <p className={`mt-1 ${foldClass}`}>{why}</p>
          {more && <p className="mt-1">{more}</p>}
        </details>
      )}
    </div>
  );
};

/**
 * The folded twin of a descriptor's hint, by convention: `x.hint` (or the
 * one `x.width`) folds `x.why` when the dictionary has it. Descriptors are
 * shared with the server and carry keys, not prose, so the fold is found
 * here rather than declared there — a hint with nothing to fold simply has
 * no `.why`, and the component renders no fold.
 */
export function whyKeyOf(hintKey: string): StringKey | undefined {
  const candidate = hintKey.replace(/\.[^.]+$/, '.why');
  return candidate in STRINGS.en ? (candidate as StringKey) : undefined;
}
