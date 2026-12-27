// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A SIGN-IN THAT ENDED, AND THE PAGE THE PERSON WAS ON (2026-12-23).
 *
 * A sign-in lasts a day at most (the API's cookie, workplan 0158 T2). The first
 * request after that is answered 401, and the browser goes to the sign-in page
 * (`onUnauthorized` in `api.ts`). It went there without a word, and whoever
 * signed in again was on the list of migrations, wherever they had been. So
 * the page is kept until they do: while it is, the sign-in page says that the
 * sign-in has ended, and the pages after a sign-in go back to it.
 *
 * KEPT IN THE TAB, as the sign-in's own two values are (`oidc.ts`): it survives
 * the way to the sign-in service and back, each tab has its own, and closing
 * the tab forgets it. A browser that refuses storage keeps nothing, and the
 * person lands where they always did.
 *
 * FOR THE PERSON WHO WAS ON IT, by their subject: somebody else who signs in on
 * that computer lands where everybody lands, and the page is gone.
 *
 * A PAGE OF THIS APP, NEVER AN ADDRESS FROM OUTSIDE. It is written from the
 * browser's own address and from nothing else: no link and no parameter can
 * name one. It is read back through `ownPage` all the same, because what
 * stands in storage is not this module's word.
 *
 * AND THE OTHER WAY SOMEBODY IS SENT THERE (2026-12-24): their account belongs
 * to no organisation here. They were removed, or the organisation was erased,
 * and the API's `not_a_member` signs them out (`api.ts`). No page is kept,
 * since signing in again finds the same; only that it was so, for the sign-in
 * page to say it.
 *
 * AND A PAGE SOMEBODY ASKED FOR WHILE NOBODY WAS SIGNED IN (2026-12-27,
 * workplan 0189, F32). A mail's link opened on a phone that was never signed
 * in went to the sign-in page without a word, and afterwards to the list of
 * migrations. That page is kept too, for whoever signs in next in this tab:
 * there is no subject to keep it for, and the tab is the one the link opened.
 * It is written from the address the router was at, as the page above is from
 * the browser's, and never over what is kept already: a sign-in that ended
 * has its own sentence, and its page is that person's.
 */

const KEY = 'ownpace.signInEnded';

/** Whose sign-in ended, and the page they were on; null for a page there is no going back to. */
interface Ended {
  /** Null when nobody was signed in: the page was asked for, and is whoever's signs in next. */
  readonly userId: string | null;
  readonly page: string | null;
  /** They were signed out because they belong to no organisation here. Absent for a sign-in that ended. */
  readonly nowhere?: true;
}

/** The browser's own window, typed as `oidc.ts` types it, and for the same reason. */
const browser = globalThis as unknown as {
  location: { origin: string; pathname?: string; search?: string; hash?: string };
};

/** One slash and no second, of either kind: with two, the browser reads the name of a site. */
const ONE_SLASH = /^\/(?![/\\])/;

/** The sign-in's own pages, and the invitation's, which a sign-in opens by itself while one waits. */
const NOT_TO_RETURN_TO = /^\/(login|auth|invitations)(\/|$)/i;

/**
 * Where a sign-in lands by itself, with nothing asked of the list: nobody who
 * opened one of these asked for a page.
 */
const WHERE_A_SIGN_IN_LANDS = /^\/(mappings\/?)?$/i;

/** A path as the router reads it, whatever its capitals: decoded, where it can be. */
function asTheRouterReads(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

/**
 * `page` when it is a page of this app to go back to, or null.
 *
 * One slash and no second, read the way the browser reads it: `//site` and
 * `/\site` are another site's addresses, and so is one with a tab in it, which
 * the browser drops. Whatever is left must be at this origin, and the same rule
 * holds for what it is written back as: the browser takes `.` and `..` out of a
 * path, which can leave two slashes in front.
 */
export function ownPage(page: unknown): string | null {
  if (typeof page !== 'string' || !ONE_SLASH.test(page)) return null;
  let url: URL;
  try {
    url = new URL(page, browser.location.origin);
  } catch {
    return null;
  }
  if (url.origin !== browser.location.origin) return null;
  const own = `${url.pathname}${url.search}${url.hash}`;
  return !ONE_SLASH.test(own) || NOT_TO_RETURN_TO.test(asTheRouterReads(url.pathname)) ? null : own;
}

/** Keep the page `userId` is on now. Called as their sign-in ends, before the browser leaves it. */
export function keepThePage(userId: string): void {
  const { pathname = '', search = '', hash = '' } = browser.location;
  keep({ userId, page: ownPage(`${pathname}${search}${hash}`) });
}

/**
 * Keep the page somebody asked for while nobody was signed in. `page` is the
 * address the router was at. Never over what is kept already, and not the page
 * a sign-in lands on by itself, which nobody needs to be told they asked for.
 */
export function keepThePageAskedFor(page: string): void {
  if (read() !== null) return;
  const own = ownPage(page);
  if (own === null || WHERE_A_SIGN_IN_LANDS.test(asTheRouterReads(own))) return;
  keep({ userId: null, page: own });
}

/** Keep that `userId` belongs to no organisation here, as the API's answer to that signs them out. */
export function keepThatTheyBelongNowhere(userId: string): void {
  keep({ userId, page: null, nowhere: true });
}

function keep(ended: Ended): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(ended));
  } catch {
    // Refused storage: the sign-in page then says nothing, and they land where they always did.
  }
}

function read(): Ended | null {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (!kept || typeof kept !== 'object') return null;
    const { userId, page, nowhere } = kept as { userId?: unknown; page?: unknown; nowhere?: unknown };
    if (userId === null) {
      // Asked for while nobody was signed in: a page of this app, or nothing is kept.
      const asked = ownPage(page);
      return asked === null ? null : { userId: null, page: asked };
    }
    if (typeof userId !== 'string') return null;
    return { userId, page: ownPage(page), ...(nowhere === true ? { nowhere } : {}) };
  } catch {
    return null;
  }
}

/** Whether a sign-in ended in this tab, and nobody has signed in since. */
export function signInHasEnded(): boolean {
  const ended = read();
  return ended !== null && ended.userId !== null && ended.nowhere !== true;
}

/** Whether somebody asked for a page of this app in this tab while nobody was signed in, and nobody has signed in since. */
export function aPageWasAskedFor(): boolean {
  return read()?.userId === null;
}

/** Whether somebody was signed out in this tab because they belong to no organisation, and nobody has signed in since. */
export function belongedNowhere(): boolean {
  return read()?.nowhere === true;
}

/** Forget it: somebody signed out, or signed in. */
export function forgetThePage(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Refused storage: nothing was kept.
  }
}

/**
 * The page `userId` was on when their sign-in ended, or the page that was
 * asked for while nobody was signed in, which is whoever's signs in next; or
 * null. Asked once: it is forgotten with the answer.
 */
export function pageToReturnTo(userId: string): string | null {
  const ended = read();
  forgetThePage();
  return ended !== null && (ended.userId === null || ended.userId === userId) ? ended.page : null;
}
