// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FAULT IS SAID, NEVER A BLANK PAGE (workplan 0145).
 *
 * React takes the whole tree away when a component throws and nothing above it
 * catches. Nothing in the app did, so any fault was a white page. The
 * likeliest was a deploy: a tab left open across one asks for a part it had
 * not loaded yet by a name that is gone (`lazy-part.tsx`).
 *
 * One of these stands around the app (`App.tsx`), and one around each part
 * that is loaded on its own, so the rest of the page stays. It says one of
 * three things, and offers *Reload the page* with each:
 *
 * - **Ownpace has been updated**, when a part did not load AND the site serves
 *   another build than this page's;
 * - **this part could not be loaded**, when it did not and nobody can say why.
 *   A line that dropped, most likely, so never *updated*;
 * - **something went wrong**, for any other fault. The error's own words are
 *   for whoever reads the browser's console, where React writes them.
 *
 * IT RELOADS BY ITSELF ONCE, WHERE NOTHING CAN BE LOST. A reload loses what
 * somebody typed, so all of these must hold: the site serves another build, so
 * it was just reached and the reload brings something new; the part is the
 * whole page (`page`), so nothing on it was typed yet; nothing else on the
 * screen can be typed into; and this tab has not done so before. The tab
 * remembers that in its own storage, and a browser that keeps nothing is one
 * where it never does. Everywhere else the moment is the person's, as with
 * `NewVersionPrompt`.
 */

import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useT, type StringKey } from '../i18n/index.tsx';

/** What `lazy-part.tsx` throws for a part whose file did not load. */
export class PartNotLoaded extends Error {
  /** Whether the site serves another build than this page's. */
  readonly updated: boolean;
  constructor(updated: boolean, why: unknown) {
    super(`a part of the page did not load: ${String(why)}`);
    this.name = 'PartNotLoaded';
    this.updated = updated;
  }
}

/** Set once a page in this tab has reloaded by itself. */
const RELOADED_ITSELF = 'ownpace.reloadedItself';

/** Whether this tab may reload by itself now. Saying yes is remembered, so it says so once. */
function firstTimeInThisTab(): boolean {
  try {
    if (window.sessionStorage.getItem(RELOADED_ITSELF) !== null) return false;
    window.sessionStorage.setItem(RELOADED_ITSELF, 'yes');
    return true;
  } catch {
    // Not remembered would be a reload that can repeat.
    return false;
  }
}

const nothingToTypeInto = (): boolean =>
  document.querySelector('form, input, textarea, select, [contenteditable]') === null;

interface Props {
  readonly children: React.ReactNode;
  /** The heading of the page, where what stands inside is the whole page. */
  readonly page?: StringKey | undefined;
  /** Around the app itself: nothing is left beside the sentence. */
  readonly app?: boolean;
}

interface State {
  readonly fault: { readonly error: unknown } | null;
}

export class FaultBoundary extends React.Component<Props, State> {
  override state: State = { fault: null };

  static getDerivedStateFromError(error: unknown): State {
    return { fault: { error } };
  }

  override componentDidCatch(error: unknown): void {
    if (!(error instanceof PartNotLoaded) || !error.updated || this.props.page === undefined) return;
    if (nothingToTypeInto() && firstTimeInThisTab()) window.location.reload();
  }

  override render(): React.ReactNode {
    const { children, page, app = false } = this.props;
    const { fault } = this.state;
    return fault === null ? children : <FaultSaid error={fault.error} page={page} app={app} />;
  }
}

const FaultSaid: React.FC<{ error: unknown; page: StringKey | undefined; app: boolean }> = ({ error, page, app }) => {
  const t = useT();
  const what = t(
    !(error instanceof PartNotLoaded) ? 'fault.wrong' : error.updated ? 'fault.updated' : 'fault.notLoaded',
  );
  const button = (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="min-h-[44px] rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
    >
      {t('reload.button')}
    </button>
  );
  // Nothing else is left of the app, so this is the page: its `main` and its heading.
  if (app) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div role="alert" className="mb-8">
          <h1 className="mb-3 text-2xl font-semibold">{what}</h1>
          <p className="text-gray-600">{t('fault.reload')}</p>
        </div>
        {button}
      </main>
    );
  }
  return (
    // Two parts side by side, as the notes at *Start* are, are gone at once
    // after a deploy. The first says it for both: the way out is the same.
    <div data-fault className="space-y-6 [[data-fault]~&]:hidden">
      {page !== undefined && <h1 className="text-2xl font-bold text-gray-900">{t(page)}</h1>}
      <div
        role="alert"
        className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
      >
        <RefreshCw className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
        {/* A width of its own, so on a phone the button wraps under the
            sentence, as in `NewVersionPrompt`. */}
        <p className="min-w-0 flex-1 basis-60">
          <span className="font-medium">{what}</span> {t('fault.reload')}
        </p>
        {button}
      </div>
    </div>
  );
};
