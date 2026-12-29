// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE TAB SAYS THE PAGE (workplan 0189 T17, finding F37; criterion 2.4.2).
 *
 * A tab's title is what a screen reader says first on a new page, what a
 * phone lists when a person holds Back, and what tells six open tabs apart.
 * Three screens kept `index.html`'s English *Ownpace - Sovereign Data
 * Migration*, also in Dutch: an address that is no screen, an invitation, and
 * the acceptance screen. And every screen of *Start a migration* was called
 * *Migrations*, as were a person's page and their report.
 *
 * Two hooks, for the two places a page can stand.
 *
 * OUTSIDE THE FRAME (`useTabTitle`) a page sets the tab itself. When it
 * leaves, the tab says *Ownpace* again, as `Layout` does, and never the page
 * that is gone.
 *
 * INSIDE THE FRAME (`usePageNamesTheTab`) the frame writes the tab, from the
 * part of the menu a page belongs to. A page with a heading of its own tells
 * the frame what the tab says. It cannot write the tab itself: the frame's
 * own effect runs after its page's, and would write over it.
 */
import React from 'react';

const PRODUCT = 'Ownpace';

/** A page's name as its tab says it. Without a name, or with the product's alone, the tab says the product. */
export const tabTitle = (page: string | null | undefined): string =>
  page && page !== PRODUCT ? `${page} — ${PRODUCT}` : PRODUCT;

/** For a page outside the frame: the tab says this page, and says the product again when the page leaves. */
export function useTabTitle(page: string): void {
  React.useEffect(() => {
    document.title = tabTitle(page);
  }, [page]);
  React.useEffect(
    () => () => {
      document.title = PRODUCT;
    },
    [],
  );
}

const NamesTheTab = React.createContext<((page: string | null) => void) | null>(null);

/** The frame's half: it hands its page the way to name the tab. */
export const TabNamedByThePage = NamesTheTab.Provider;

/**
 * For a page inside the frame that has a heading of its own. `null` or
 * nothing while the page has no name yet: the frame then says the part of the
 * menu, as it did.
 */
export function usePageNamesTheTab(page: string | null | undefined): void {
  const name = React.useContext(NamesTheTab);
  React.useEffect(() => {
    if (!name) return undefined;
    name(page ?? null);
    return () => name(null);
  }, [name, page]);
}
