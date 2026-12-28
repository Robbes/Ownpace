// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Locale context (workplan 0024 T1, ADR-0013).
 *
 * The locale is a CLIENT concern: persisted per browser
 * (localStorage `ownpace.locale`), defaulting from `navigator.language`
 * (`nl*` → Dutch, everything else → English). No server state — a per-member
 * preference can join the managed edition later without changing callers.
 */

import React from 'react';
import type { Register } from '@openmig/shared';
import { STRINGS, type Locale, type StringKey } from './strings.ts';
import { NL_JE } from './informal.ts';
import { OPERATOR_STRINGS, type OperatorKey } from './operator-strings.ts';
import {
  formatRelativeToNow,
  formatDateTime,
  formatTime,
  formatDay,
  formatDayOf,
  formatMonth,
  formatNumber,
  formatCurrency,
  formatList,
} from './datetime.ts';
import { publishLocale, publishRegister } from './active-locale.ts';
import { fill, type TemplateVars } from './fill.ts';

const STORAGE_KEY = 'ownpace.locale';

/**
 * What the key was called before the name changed.
 *
 * A storage key is an INTERFACE to a browser that already has data in it, not
 * a private name: renaming it without reading the old one silently discards
 * the choice of every person who ever set their language, and they discover it
 * as the app quietly reverting to whatever `navigator.language` says. Read
 * both, and the rename costs nobody anything.
 *
 * Nothing writes this. The value migrates the first time somebody changes
 * language; until then the old key is simply still true. It can go once no
 * browser plausibly still holds it.
 */
const LEGACY_STORAGE_KEY = 'openmig.locale';

/** The language a reader picked with the switch, kept in this browser; null when they never did. */
function pickedLocale(): Locale | null {
  try {
    const stored =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (stored === 'en' || stored === 'nl') return stored;
  } catch {
    // Storage unavailable (private mode, embedded) — fall through to detection.
  }
  return null;
}

export function detectLocale(): Locale {
  return pickedLocale() ?? (navigator.language?.toLowerCase().startsWith('nl') ? 'nl' : 'en');
}

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: StringKey, vars?: TemplateVars) => string;
}

const LocaleContext = React.createContext<LocaleContextValue | null>(null);

/**
 * A language offered for the screen, which it takes unless the reader picked
 * one with the switch (`InTheirVoice`). Null outside a provider.
 */
const OfferLocaleContext = React.createContext<((locale: Locale) => void) | null>(null);

export const LocaleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = React.useState<Locale>(detectLocale);
  // Whether the reader picked a language with the switch in this visit, for
  // a browser that keeps nothing (private mode): their pick wins there too.
  const picked = React.useRef(false);

  // For the words chosen outside React (`active-locale.ts`). During render,
  // not in an effect: a parent renders before its children, and a child that
  // words a failure as it renders must already see the language it is in.
  // Assigning the same value again is harmless.
  publishLocale(locale);
  // Unmounted, the screen is in no language of ours: back to the English an
  // un-provided render uses, so an isolated render after this one is too. The
  // body publishes again because StrictMode unmounts and remounts once, and
  // the cleanup must not be the last word.
  React.useEffect(() => {
    publishLocale(locale);
    return () => publishLocale('en');
  }, [locale]);

  // WCAG 3.1.1 (SAD §23): the document's language follows the UI's, or a
  // screen reader reads Dutch with an English voice. index.html says `en`.
  React.useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = React.useCallback((next: Locale) => {
    picked.current = true;
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not persisting is acceptable; the session keeps the chosen locale.
    }
  }, []);

  // Taken, never kept: an offer is the page's, and the next page of this
  // browser, the member's own screens among them, starts from the reader's
  // pick or the browser's language again.
  const offer = React.useCallback((next: Locale) => {
    if (picked.current || pickedLocale() !== null) return;
    setLocaleState(next);
  }, []);

  const t = React.useCallback(
    (key: StringKey, vars?: TemplateVars) => fill(STRINGS[locale][key], vars),
    [locale],
  );

  const value = React.useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return (
    <OfferLocaleContext.Provider value={offer}>
      <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
    </OfferLocaleContext.Provider>
  );
};

/**
 * The full locale handle. Outside a LocaleProvider it degrades to a fixed
 * English handle (with setLocale a no-op) instead of throwing: the app always
 * mounts the provider, so the un-provided case is an isolated render — a
 * component test, a storybook-style harness — where crashing over a missing
 * language context would punish exactly the wrong caller. English output in
 * that situation is correct, not a bug mask: it is the dictionary's source
 * language.
 */
export function useLocale(): LocaleContextValue {
  const ctx = React.useContext(LocaleContext);
  if (!ctx) {
    return {
      locale: 'en',
      setLocale: () => {},
      t: (key: StringKey, vars?: TemplateVars) => fill(STRINGS.en[key], vars),
    };
  }
  return ctx;
}

/** Shorthand for components that only read strings. */
export function useT(): (key: StringKey, vars?: TemplateVars) => string {
  return useLocale().t;
}

/** A key an operator's screen says: one of its own, or one the dictionary has. */
export type OperatorScreenKey = OperatorKey | StringKey;

const englishT = (key: StringKey, vars?: TemplateVars) => fill(STRINGS.en[key], vars);

/**
 * The operator's screens, in English whatever language the app is in
 * (`operator-strings.ts`; ADR-0013, amended 2026-10-11). Everything rendered
 * under it reads the English half of the dictionary and formats dates and
 * numbers in English, so a shared button or the log's table on such a screen
 * does not turn Dutch inside an English page. `lang="en"` tells a screen
 * reader in a Dutch app which voice to use (WCAG 3.1.2), on a box that draws
 * nothing. Choosing a language still works: it is the menu's, outside this.
 */
export const EnglishOnly: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { setLocale } = useLocale();
  const value = React.useMemo<LocaleContextValue>(() => ({ locale: 'en', setLocale, t: englishT }), [setLocale]);
  return (
    <LocaleContext.Provider value={value}>
      <div lang="en" className="contents">
        {children}
      </div>
    </LocaleContext.Provider>
  );
};

/** A person's Dutch with *je*: the informal layer's twin, else the Dutch, which needs none. */
const informalT = (key: StringKey, vars?: TemplateVars): string => fill(NL_JE[key] ?? STRINGS.nl[key], vars);

/**
 * A PERSON'S OWN PAGE, IN THE VOICE CHOSEN FOR THEM (workplan 0176 §11, T7;
 * D8 (a); the owner, 2026-11-26: *"Yes"*).
 *
 * The member chooses, per person, how that person's link page and progress
 * page speak to them: Dutch with *u*, Dutch with *je*, or English. The
 * page's answer says it as a `language` and a `register`, and everything
 * drawn under this reads by them:
 *
 *  - **The register.** In Dutch with *je*, `t` reads the informal layer
 *    first (`informal.ts`), then the Dutch, which needs no twin where it
 *    says no *u*; `tActive` does too, for the words a page chooses outside
 *    React (`active-locale.ts`). English has one *you*: nothing changes.
 *  - **The language.** The page opens in the language chosen for the
 *    person, until the reader picks another with the switch, which then
 *    wins, as it always has (§11). A pick made before, in this browser, is
 *    the reader's own and wins too. The offer is never kept: the member's
 *    own screens in the same browser are in the member's language.
 *
 * Absent, as from a server before step B, the page is as it was: the
 * browser's language, with *u*. The member's own screens never mount this.
 */
export const InTheirVoice: React.FC<{
  readonly language?: Locale | null;
  readonly register?: Register;
  readonly children: React.ReactNode;
}> = ({ language, register, children }) => {
  const outer = useLocale();
  const offer = React.useContext(OfferLocaleContext);
  React.useEffect(() => {
    if (language) offer?.(language);
  }, [language, offer]);
  const informal = register === 'informal' && outer.locale === 'nl';
  // During render, as `LocaleProvider` publishes its locale: a part that
  // words a failure as it renders must already see the register it is in.
  publishRegister(informal ? 'informal' : 'formal');
  React.useEffect(() => {
    publishRegister(informal ? 'informal' : 'formal');
    return () => publishRegister('formal');
  }, [informal]);
  const value = React.useMemo<LocaleContextValue>(() => (informal ? { ...outer, t: informalT } : outer), [informal, outer]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
};

const operatorT = (key: OperatorScreenKey, vars?: TemplateVars): string =>
  fill(key in OPERATOR_STRINGS ? OPERATOR_STRINGS[key as OperatorKey] : STRINGS.en[key as StringKey], vars);

/**
 * `t` for an operator's screen: its own words (English only), and the
 * dictionary's English for the words it shares with every screen. English
 * whatever the app's language, inside `EnglishOnly` or not.
 */
export function useOperatorT(): (key: OperatorScreenKey, vars?: TemplateVars) => string {
  return operatorT;
}

/**
 * The date/time/number formatters bound to the active locale — the only form
 * components should reach for (workplan 0024 T3). The pure functions live in
 * `datetime.ts`; outside a LocaleProvider this inherits `useLocale()`'s
 * documented English fallback, so isolated renders keep working.
 */
export function useFormatters(): {
  relativeToNow: (when: string | Date) => string;
  dateTime: (when: string | Date) => string;
  time: (when: string | Date) => string;
  day: (day: string) => string;
  dayOf: (when: string | Date) => string;
  month: (month: string) => string;
  number: (n: number) => string;
  currency: (cents: number, currency: string) => string;
  list: (items: ReadonlyArray<string>) => string;
} {
  const { locale } = useLocale();
  return React.useMemo(
    () => ({
      relativeToNow: (when: string | Date) => formatRelativeToNow(when, locale),
      dateTime: (when: string | Date) => formatDateTime(when, locale),
      time: (when: string | Date) => formatTime(when, locale),
      day: (day: string) => formatDay(day, locale),
      dayOf: (when: string | Date) => formatDayOf(when, locale),
      month: (month: string) => formatMonth(month, locale),
      number: (n: number) => formatNumber(n, locale),
      currency: (cents: number, currency: string) => formatCurrency(cents, currency, locale),
      list: (items: ReadonlyArray<string>) => formatList(items, locale),
    }),
    [locale],
  );
}

export type { Locale, StringKey, TemplateVars, OperatorKey };
