// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The reader's own first act on a page, after which the page moves neither
 * their focus nor their place any more: a heading that takes focus
 * (`useNewPageTakesFocus`) and a card a link names (`useBroughtIntoView`) both
 * wait for a read, and somebody who has gone on meanwhile is not called back.
 *
 * What they did, and not what moved: a scroll and a change of focus happen
 * without them too, from the page. A key held down is the press that brought
 * them here, repeated.
 */
export type ReaderActs = 'keydown' | 'pointerdown' | 'touchmove' | 'wheel';

/** Calls `then` once, at the first of these; what it answers stops the waiting. */
export function onceTheReaderActs(acts: readonly ReaderActs[], then: () => void): () => void {
  const heard = (event: Event): void => {
    if (event instanceof KeyboardEvent && event.repeat) return;
    stop();
    then();
  };
  const stop = (): void => {
    for (const act of acts) window.removeEventListener(act, heard, true);
  };
  for (const act of acts) window.addEventListener(act, heard, { capture: true, passive: true });
  return stop;
}
