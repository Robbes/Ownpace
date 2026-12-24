// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A NEW PAGE STARTS AT THE TOP (workplan 0145 T3 (a)).
 *
 * `BrowserRouter` neither resets nor restores the scroll, so a page opened
 * from further down a list opened part of the way down. Now a new path is
 * sent to the top, at once, before it is painted. Two cases keep their
 * scroll:
 *
 * - Back and Forward (`POP`, which is also the first load): the scroll is
 *   left to the browser's own restoration, which is what a person expects;
 * - a new query or a new `#section` on the same path: not a new page, as
 *   `Layout`'s `followLink` treats it. Keyed on the path alone for that reason.
 *
 * An address that names a section on a new path goes to the top as well.
 * The page with the section scrolls to it afterwards (`GuideArticle`, for
 * `/docs/<guide>#<section>`), in a passive effect, and React runs this
 * layout effect before any passive one of the same commit. So the reader
 * lands on the section, and on the top where the section is missing, not
 * at the old page's offset. That order is why this is a layout effect.
 *
 * Focus is not this hook's: on a new page it is `useNewPageTakesFocus`'s,
 * below (0145 T3 (b)), and the drawer's is T1's (`Layout`).
 *
 * Called by every frame a page is drawn in: `Layout`, and `PublicDocs`, where
 * a visitor without a session reads the guides (workplan 0152, 2026-10-04),
 * and a link from one guide to another is followed as often as inside the app.
 */
import React from 'react';
import { useLocation, useNavigationType } from 'react-router';
import { onceTheReaderActs } from './once-the-reader-acts.tsx';

/** The attribute a heading carries once it has taken focus for its page; `index.css` draws no ring for it. */
export const PAGE_HEADING_ATTRIBUTE = 'data-new-page-heading';

export function useNewPageAtTheTop(): void {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  React.useLayoutEffect(() => {
    if (navigationType === 'POP') return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]); // the path alone: a new query or hash on the same path is not a new page
}

/**
 * A NEW PAGE'S HEADING TAKES FOCUS (workplan 0145 T3 (b)).
 *
 * A link to another page changed what was drawn, and focus stayed where it
 * was: on the link in the sidebar, or on nothing when the link went with the
 * old page. A screen reader said nothing about the new page, and a keyboard
 * went on from the menu. The accessibility statement listed it as a known gap
 * (*"a new screen is not announced"*). Now the new page's heading takes
 * focus, the way a step of *Start a migration* does (T3 (a)), so the reader
 * hears where they are and the keyboard goes on from there:
 *
 * - **the heading** is the frame's `<h1>`: the bar's, or the page's own where
 *   the page draws one (`Layout`'s `OWN_H1_PREFIXES`). A page that draws it
 *   once its data is read is waited for, until it comes or focus moves. An
 *   address that names a section of the new page (`/docs/<guide>#<section>`)
 *   gives focus to that section, where the guide has scrolled;
 * - **and the heading that takes its place**: a page that draws its title over
 *   *Loading…*, and again once its data is read, draws two elements, and the
 *   first took the focus with it when it went (Accounts, Billing, Migrations
 *   and a person's page, 2026-12-24). The second takes it, for as long as the
 *   reader has pressed nothing: from their first key or press on, focus is
 *   theirs;
 * - **when**, as `useNewPageAtTheTop`: a new path, reached by a link or by
 *   the app. Not on the first load, and not on Back and Forward (`POP`, both),
 *   where focus is the browser's to put; not for a new query or `#section` on
 *   the same path, which is not a new page;
 * - **not over the page's own choice**: where the new page has put focus
 *   itself (a field it focuses on arrival, a heading of its own) or a dialog
 *   holds it, focus stays. Only focus left on the frame (the sidebar, the
 *   bar, the skip link) or on nothing is moved;
 * - **without a jump**: `preventScroll`, since the page is at its top
 *   already, or at the section the guide scrolled to. The heading is made
 *   focusable with `tabindex="-1"`, so Tab does not stop on it, and carries
 *   `PAGE_HEADING_ATTRIBUTE`, for which `index.css` draws no ring, as for
 *   `<main>` after the skip link.
 *
 * `frame` is the element the frame draws: its sidebar or bar, and its
 * `<main>`. A passive effect, so a page's own focus, made while it is drawn
 * or in its own effects, comes first: React runs a child's effects before
 * its parent's.
 */
export function useNewPageTakesFocus(frame: React.RefObject<HTMLElement | null>): void {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  React.useEffect(() => {
    if (navigationType === 'POP') return;
    const root = frame.current;
    if (!root) return;
    const before = document.activeElement;
    if (!focusIsTheFrames(root, before)) return;
    const heading = (): HTMLElement | null => sectionIn(root, hash) ?? root.querySelector('h1');
    /** The heading that was given focus last; nothing yet where none is drawn. */
    let given: HTMLElement | null = null;
    let untilPressed: () => void = () => {};
    const observer = new MutationObserver(() => {
      // Moved to somewhere, not dropped to nothing: a link that went inert
      // with the phone menu drops focus to the body, as a heading that went
      // with *Loading…* does, and is still owed.
      const active = document.activeElement;
      if (active !== (given ?? before) && active !== null && active !== document.body) {
        stop();
        return;
      }
      if (!given?.isConnected) give(heading());
    });
    const stop = (): void => {
      observer.disconnect();
      untilPressed();
    };
    const give = (to: HTMLElement | null): void => {
      if (!to) return;
      takeFocus(to);
      if (!given) untilPressed = onceTheReaderActs(['keydown', 'pointerdown'], stop);
      given = to;
    };
    give(heading());
    observer.observe(root, { childList: true, subtree: true });
    return stop;
  }, [pathname]); // the path alone, as `useNewPageAtTheTop`: a new query or hash on the same path is not a new page
}

/**
 * Whether focus is on nothing, or on the frame rather than on the page: the
 * sidebar, the bar, the skip link. Focus on the page itself (inside `<main>`,
 * `<main>` aside) or outside the frame (a dialog) is somebody's choice.
 */
function focusIsTheFrames(root: HTMLElement, active: Element | null): boolean {
  if (!active || active === document.body || active === document.documentElement) return true;
  if (!root.contains(active)) return false;
  const main = root.querySelector('main');
  return !main || active === main || !main.contains(active);
}

/** The element the address's `#section` names, inside the frame; nothing without one. */
function sectionIn(root: HTMLElement, hash: string): HTMLElement | null {
  if (hash.length < 2) return null;
  let id = hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // Not valid percent-encoding: taken as written, as `GuideArticle` takes it.
  }
  const found = document.getElementById(id);
  return found && root.contains(found) ? found : null;
}

function takeFocus(heading: HTMLElement): void {
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
  heading.setAttribute(PAGE_HEADING_ATTRIBUTE, '');
  heading.focus({ preventScroll: true });
}
