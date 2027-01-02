// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Connect with Google / Microsoft / Dropbox — one path, both doors.
 *
 * ## The dead end this closes
 *
 * A refresh token is the credential most likely to need replacing: it is the
 * one a provider revokes, expires, or invalidates when somebody changes a
 * password. Replace credentials on the connection card offered a box for it
 * and a Check and replace button — and no way to OBTAIN one. On a managed
 * deployment, where the person never had the client pair to run a consent
 * themselves, that made the panel unusable for exactly the credential it
 * exists to fix; the owner met it on a Google connection and a Microsoft one.
 *
 * The add form had the button (workplan 0089 T1, then #719 and Dropbox). The
 * rotate panel is the same question asked by the same person about the same
 * connection, so it must be the same path — not a second implementation that
 * can drift. Hence this module: the add form and the rotate panel now import
 * one hook and one component, and neither knows a provider's name.
 *
 * ## What stays the descriptor's answer
 *
 * WHOSE consent mints this kind's token is `consent` on the refresh-token
 * field (2026-09-02): Google's kinds say google, Dropbox says dropbox, and a
 * kind that says nothing gets no button at all. Not a list of kinds kept in a
 * page — that would be a second copy of the same table, and the reason this
 * whole file exists is that a second copy drifts.
 *
 * ## Whose sign-in came back (2026-12-23, workplan 0108 T8 (e))
 *
 * The provider's window signs in whoever its browser knows, which need not be
 * the account the form names. So the press sends the account, the server
 * compares it with the one that signed in, and its answer is one of three: the
 * named account's token, which the door stores at once, as before; another
 * account's, which arrives as a refusal without a token; or a token nobody can
 * vouch for, which waits until the person has read whose it is and pressed the
 * door's own button (`toCheck`).
 *
 * ## Which press an answer is for (2026-12-24)
 *
 * Every door on the page that offers a provider's consent listens for its
 * window's answer: each Google row on Accounts, the form for a new account,
 * and on *Start a migration* one door per account to connect. Each of them
 * took it once, which would store one person's sign-in on every account of
 * that provider. So an answer names its press: the `state` of the address that
 * press was given, which the server made for it and ends with it. A door waits
 * for its own press's and takes no other, whichever window it comes from.
 *
 * ## A window that went without an answer (workplan 0189 T11, F9)
 *
 * After a no at the provider, or a window that was closed, the page said
 * nothing at all. The window's own last page says what happened, but a closed
 * window says nothing, and the page behind it still looked as it did before
 * the press. So a door that waits for a press's answer also looks at the
 * window it sent to the provider (`WINDOW_LOOK_MS`). Once that window is gone
 * and no answer came, the door says so, as one alert, and waits no longer.
 *
 * - An answer the window posted as its last act is still on its way when the
 *   window is found closed, so the door waits a moment for it first
 *   (`LAST_ANSWER_MS`).
 * - Only a window this page holds can be looked at. One that the browser
 *   opened from the link (`ConsentWindowLink`) is not this page's to see.
 * - Nothing is asked of the provider's own page, which is another origin:
 *   whether a window is closed is one of the few things a page may read of it.
 * - After a no, the window stays open on our own ending, which says what
 *   happened and asks the person to close it. The page behind speaks once
 *   they have. Telling it at once would need a script on a refusal's page,
 *   which carries none (`callbackPageHeaders`).
 *
 * ## Where the answer stands (0189 T11, F9)
 *
 * Directly under the button, before the lines about the button, and brought
 * into view when it lands (`landsInView`). Back from the provider's window, a
 * phone shows the screen it showed before. The line that says the sign-in
 * landed stood 300 pixels under the button, and the result of the test 470.
 *
 * ## One choice more, at Dropbox (workplan 0055 T6; the owner, 2027-01-01)
 *
 * Who somebody shares with there has a permission of its own, and Dropbox
 * refuses the whole sign-in when it is asked for and the app's console does not
 * carry it. So it is a tick box, and off: whoever leaves it alone signs in as
 * before. A permission stays with the sign-in it was given to, so *Reconnect*
 * has the box too, and the Sharing page leads to it (`allow-sharing-link.ts`).
 */

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  PROVIDER_ACCOUNT_DOMAINS,
  googleConsentAllowsChanges,
  isAddress,
  isProviderAccountKind,
  sourceTypeDomains,
  type CredentialField,
  type DiscoveryDomain,
  type ProviderAccountKind,
  type WizardSourceType,
  CONSENT_STATE_TTL_MS,
} from '@openmig/shared';
import {
  mappingApi,
  providerAccountsApi,
  providerClientsApi,
} from '../services/mapping-service.ts';
import {
  closeConsentWindow,
  type ConsentWindow,
  consentLinkText,
  consentProviderName,
  consentWindowName,
  openConsentWindow,
  sendConsentWindow,
} from '../services/consent-window.ts';
import { consentToFollow } from '../services/address-to-follow.ts';
import { useLocale, useT, type StringKey } from '../i18n/index.tsx';
import { isSelfHost } from '../services/edition.ts';
import { Hint } from './Hint.tsx';
import LegalLinks from './LegalLinks.tsx';

/** How often a door looks whether the window it waits for is still there. */
const WINDOW_LOOK_MS = 500;
/** How long a door waits, once that window is gone, for an answer it posted as its last act. */
const LAST_ANSWER_MS = 400;

/**
 * WHAT JUST LANDED, BROUGHT INTO VIEW (workplan 0189 T11, F9). A `ref` for
 * the line that answers a press: when it is put on the page it is scrolled
 * into the window, and where the window already shows it nothing moves
 * (`block: 'nearest'`). What it is scrolled to keeps clear of the bar at the
 * top of the app (`scroll-margin-top`, `index.css`).
 *
 * A line shown again without a new press is not brought into view: each door
 * clears its answer when it is shown again (`ConsentNote`), so there is none.
 */
export const landsInView = (line: HTMLElement | null): void => {
  line?.scrollIntoView({ block: 'nearest' });
};

/** What a form holds, without this token where it still holds it: one typed over it is the person's own. */
export const withoutToken =
  (refreshToken: string) =>
  (values: Record<string, string>): Record<string, string> =>
    values.refreshToken === refreshToken ? { ...values, refreshToken: '' } : values;

/** A consent address no window was opened for, and when it was pressed for. */
export interface UnopenedConsent {
  readonly url: string;
  /** `Date.now()` in the press, before the server began the consent. */
  readonly pressedAt: number;
}

/** A sign-in the person looks at before it is stored: who signed in, and who was named. */
export interface SignInToCheck {
  /** As the provider names the account, or null when it did not say. */
  readonly signedInAs: string | null;
  readonly named: string;
}

/**
 * What the provider's window posts. Everything is optional: it is read off a
 * message, and one that does not say `same: true` is not the named account's.
 */
interface ConsentAnswer {
  readonly type?: string;
  /** The press it answers: the `state` of the address that press was given. */
  readonly state?: string;
  readonly refreshToken?: string;
  readonly same?: boolean;
  readonly signedInAs?: string | null;
  readonly named?: string | null;
  /** Another account signed in: the server's sentence, and no token. */
  readonly refused?: { readonly message: string; readonly messageNl: string };
}

export interface ProviderConsent {
  /** The provider whose consent mints this kind's token, or undefined. */
  readonly provider: string | undefined;
  /** Whether this kind has a consent at all — the button's whole condition. */
  readonly isGrantKind: boolean;
  /** Whether the deployment carries its own application for that provider. */
  readonly deploymentClient: boolean;
  readonly isAccountKind: boolean;
  readonly faces: ReadonlyArray<DiscoveryDomain>;
  readonly domains: DiscoveryDomain[];
  /**
   * Whether the door decided the faces before this consent (`fixedDomains`),
   * so the panel draws no ticks of its own.
   */
  readonly facesFixed: boolean;
  /**
   * What this consent asks the provider for: an account's ticked faces, or
   * the one type a single-purpose card is. What the lines beside the button
   * describe (`ConsentLines`, workplan 0144 T3 (a)).
   */
  readonly asked: ReadonlyArray<DiscoveryDomain>;
  readonly setDomains: React.Dispatch<React.SetStateAction<DiscoveryDomain[]>>;
  /** Whether Dropbox is asked, too, who folders and files are shared with. Off until somebody ticks it. */
  readonly readSharing: boolean;
  readonly setReadSharing: (on: boolean) => void;
  readonly note: string | null;
  readonly redirect: string | null;
  /**
   * The consent address, when the browser opened no window for it (0145 T5):
   * the door then offers it as a link (`ConsentWindowLink`). Null otherwise.
   */
  readonly unopened: UnopenedConsent | null;
  readonly pairMissing: boolean;
  readonly facesMissing: boolean;
  readonly accountMissing: boolean;
  readonly start: () => Promise<void>;
  /**
   * What the landed token was used for is known: the line that says it is being
   * saved and tested goes, and the door says how it went.
   */
  readonly settled: () => void;
  /**
   * The sign-in that landed is one the person has to look at first, and the
   * door stores it on its own button's press; or null, and the door stores it
   * at once.
   */
  readonly toCheck: SignInToCheck | null;
  /** That button was pressed, so the question is answered. */
  readonly checked: () => void;
  /**
   * Put the ticks back where the door started them (`fixedDomains`,
   * `initialDomains`, or none; Dropbox's own, off) and forget what came back,
   * and what was asked:
   * a consent that lands after it is not this door's any more. The door calls
   * it when its question changes, and when it is shown again, so an old refusal
   * is not drawn (and announced) as a new one (0145 T4, `ConsentNote`).
   */
  readonly reset: () => void;
  /** Rises by one each time a token lands, so a SECOND consent submits again. */
  readonly landed: number;
  /** The provider's own words for the button, fold and hints. */
  readonly words: (suffix: ConsentWord) => string;
}

type ConsentWord =
  | 'connect'
  | 'connect.hint'
  | 'connect.needsClient'
  | 'connect.halfClient'
  | 'deploymentClient'
  | 'ownClient'
  | 'redirectUri';

export function useProviderConsent(opts: {
  readonly role: 'source' | 'target';
  readonly type: string;
  readonly fields: ReadonlyArray<CredentialField>;
  /** What is currently typed into the form this consent belongs to. */
  readonly values: Record<string, string>;
  /** The saved account a *Reconnect* is for: its own address is the one compared. */
  readonly connectionId?: string;
  /**
   * What a landed consent fills in: the token, in the SAME field a pasted one
   * fills (ADR-0037), and the address where the box does not hold the one that
   * was compared, or holds no address and the provider says whose it is.
   */
  readonly onToken: (filled: { readonly refreshToken: string; readonly username?: string }) => void;
  /**
   * Take this token out of the form again (`withoutToken`): it is a sign-in the
   * person was asked about (`toCheck`) and did not say yes to.
   */
  readonly onForget: (refreshToken: string) => void;
  /** Turn an error into the sentence this form shows. */
  readonly refusalText: (err: unknown) => string;
  /**
   * The faces an account's consent asks for, where the door already asked:
   * *Start a migration* decides them on *What moves?*, so each consent asks
   * for exactly what was ticked (0153 T4, T1 (c)). Left out, the panel offers
   * its own ticks, starting from `initialDomains`, or from every face served.
   */
  readonly fixedDomains?: ReadonlyArray<DiscoveryDomain>;
  /**
   * Where the panel's own ticks start, for a door that knows what the account
   * already carries: given the faces this deployment serves for the kind, the
   * ones to start ticked. *Reconnect* passes it (the owner, 2026-11-15); a new
   * account has nothing to start from and leaves it out, so its ticks start
   * from every face this deployment serves: by default a person moves it all
   * (the owner, 2026-12-22: *"Yes. By default a user want to be able to
   * migrate all. So tick all by default."*), and unticks what should stay.
   * Only a face the panel draws can start ticked.
   */
  readonly initialDomains?: (served: ReadonlyArray<DiscoveryDomain>) => ReadonlyArray<DiscoveryDomain>;
}): ProviderConsent {
  const { role, type, fields, values, connectionId, onToken, onForget, refusalText, fixedDomains, initialDomains } = opts;
  const { t, locale } = useLocale();

  const provider = role === 'source' ? fields.find((f) => f.key === 'refreshToken')?.consent : undefined;
  const isGrantKind = provider !== undefined;

  // Does this deployment carry its own application for THAT provider
  // (ADR-0041)? One fact per provider, read over the wire, never compiled in,
  // and defaulting to "no" while the answer is on its way — the direction
  // that cannot under-ask.
  const { data: providerClients } = useQuery({
    queryKey: ['provider-clients'],
    queryFn: providerClientsApi.get,
    retry: false,
    staleTime: Infinity,
  });
  const deploymentClient = provider !== undefined && providerClients?.[provider] === 'deployment';

  // An account kind is the one the table calls an account, and nothing else —
  // `type === provider` was true of `dropbox` too, which is a SINGLE-face
  // source, and disabled its button waiting for face ticks it never shows.
  const isAccountKind = isProviderAccountKind(type);
  const { data: providerAccounts } = useQuery({
    queryKey: ['provider-accounts'],
    queryFn: providerAccountsApi.get,
    enabled: isAccountKind,
  });
  const faces: ReadonlyArray<DiscoveryDomain> = isAccountKind
    ? (providerAccounts?.[type]?.domains ?? PROVIDER_ACCOUNT_DOMAINS[type as ProviderAccountKind] ?? [])
    : [];

  // WHERE THE TICKS START: the door's own faces, else what the door says the
  // account carries, else every face drawn (a new account, the owner,
  // 2026-12-22). What the door says is kept to the faces drawn: a tick nobody
  // can see would still be asked for, and the server refuses a face this
  // deployment does not serve.
  const startingDomains = (): DiscoveryDomain[] =>
    fixedDomains !== undefined
      ? [...fixedDomains]
      : initialDomains !== undefined
        ? initialDomains(faces).filter((face) => faces.includes(face))
        : [...faces];
  // The ticks the person has changed since the door last started them, or
  // null while they stand where it started them. Until then they are read
  // again on every render, so they follow facts that arrive after the door
  // opened: the faces this deployment serves come over the wire, and a Test
  // rewrites the record *Reconnect* starts from.
  const [picked, setPicked] = React.useState<DiscoveryDomain[] | null>(null);
  const domains = picked ?? startingDomains();
  const setDomains: React.Dispatch<React.SetStateAction<DiscoveryDomain[]>> = (action) =>
    setPicked((prev) => (typeof action === 'function' ? action(prev ?? startingDomains()) : action));
  const asked = consentAsks(type, domains, faces);
  const [readSharing, setReadSharing] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  const [redirect, setRedirect] = React.useState<string | null>(null);
  const [unopened, setUnopened] = React.useState<UnopenedConsent | null>(null);
  const [toCheck, setToCheck] = React.useState<SignInToCheck | null>(null);
  const [landed, setLanded] = React.useState(0);

  const clientIdTyped = (values.clientId ?? '').trim() !== '';
  const clientSecretTyped = (values.clientSecret ?? '').trim() !== '';
  // One half typed is a pair being typed, never a pair left to the deployment
  // (ADR-0041): both or neither, as every door refuses it.
  const pairRequired = !deploymentClient || clientIdTyped !== clientSecretTyped;
  const ownPair =
    clientIdTyped && clientSecretTyped
      ? { clientId: (values.clientId ?? '').trim(), clientSecret: values.clientSecret ?? '' }
      : {};
  const pairMissing = pairRequired && !(clientIdTyped && clientSecretTyped);
  const tenantTyped = (values.tenantId ?? '').trim();
  const ownTenant = tenantTyped === '' ? {} : { tenantId: tenantTyped };
  const facesMissing = isAccountKind && domains.length === 0;
  // Every required field but the token the consent fills. Pressed before the
  // address was typed, the add door answered "Still needed: username" to a
  // form whose button had just said yes; the rotate route validates every
  // required field too, so the same check serves both.
  const accountMissing = fields.some(
    (f) => f.required && f.key !== 'refreshToken' && (values[f.key] ?? '').trim() === '',
  );

  // The popup hands the token back over postMessage — same origin, the flow's
  // own shape, a non-empty token. THIS kind's provider is read at the moment a
  // message lands: a Google popup left open behind a Dropbox form must not
  // hand its token to Dropbox's box. And a door takes only the answer to its
  // own press, once (the header).
  const providerRef = React.useRef(provider);
  providerRef.current = provider;
  /** The press whose answer is waited for, and its `state` once the server gave one. Null when none is. */
  const waiting = React.useRef<{ state: string | null } | null>(null);
  const onTokenRef = React.useRef(onToken);
  onTokenRef.current = onToken;
  const onForgetRef = React.useRef(onForget);
  onForgetRef.current = onForget;

  // A SIGN-IN NOBODY SAID YES TO DOES NOT OUTLIVE ITS QUESTION. While the page
  // asks whose it is, it is in its box, because the door's button stores what
  // the boxes hold. Once Connect is pressed again, or the panel or the form is
  // closed, that button is still there or comes back, and nothing on the screen
  // says any more what it would store.
  const unanswered = React.useRef<string | null>(null);
  const forget = React.useRef(() => {
    const token = unanswered.current;
    unanswered.current = null;
    if (token !== null) onForgetRef.current(token);
  }).current;
  React.useEffect(() => forget, [forget]);

  // THE WINDOW WENT AND NO ANSWER CAME (the header). Each press that sent a
  // window to the provider has it looked at until its answer comes, another
  // press takes over, or the door stops waiting. What a look started is
  // stopped when the door leaves the page.
  const tRef = React.useRef(t);
  tRef.current = t;
  const stops = React.useRef(new Set<() => void>()).current;
  React.useEffect(
    () => () => {
      for (const stop of [...stops]) stop();
    },
    [stops],
  );
  const lookAtTheWindow = (press: { state: string | null }, sent: ConsentWindow, at: string): void => {
    const timers: { looking?: ReturnType<typeof setInterval>; last?: ReturnType<typeof setTimeout> } = {};
    const stop = (): void => {
      clearInterval(timers.looking);
      clearTimeout(timers.last);
      stops.delete(stop);
    };
    stops.add(stop);
    timers.looking = setInterval(() => {
      if (waiting.current !== press) return stop();
      if (!sent.closed) return;
      // Gone. An answer it posted as its last act is read first.
      clearInterval(timers.looking);
      timers.last = setTimeout(() => {
        stop();
        if (waiting.current !== press) return;
        waiting.current = null;
        setNote(
          tRef.current('account.consent.notFinished', {
            provider: consentProviderName(at),
            button: tRef.current(`account.${at}.connect` as StringKey),
          }),
        );
      }, LAST_ANSWER_MS);
    }, WINDOW_LOOK_MS);
  };

  const typedRef = React.useRef('');
  typedRef.current = (values.username ?? '').trim();
  React.useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as ConsentAnswer | null;
      if (event.origin !== window.location.origin) return;
      const p = providerRef.current;
      if (p === undefined) return;
      if (!data || data.type !== `ownpace-${p}-consent`) return;
      const { refused, refreshToken } = data;
      if (!refused && (typeof refreshToken !== 'string' || refreshToken.length === 0)) return;
      if (typeof data.state !== 'string' || data.state !== waiting.current?.state) return;
      waiting.current = null;
      if (refused) {
        setNote(locale === 'nl' ? refused.messageNl : refused.message);
        return;
      }
      const signedInAs = data.signedInAs ?? null;
      const typed = typedRef.current;
      const same = data.same === true;
      // Stored under what was compared, not under what was typed since. And a
      // name in the box gives way to the address the provider says it is.
      const username = same ? data.named : !isAddress(typed) && isAddress(signedInAs ?? '') ? signedInAs : null;
      onTokenRef.current({ refreshToken: refreshToken!, ...(username ? { username } : {}) });
      unanswered.current = same ? null : refreshToken!;
      setNote(same ? 'received' : null);
      setToCheck(same ? null : { signedInAs, named: data.named ?? typed });
      setLanded((n) => n + 1);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [forget, locale]);

  const start = async () => {
    setNote(null);
    setUnopened(null);
    setToCheck(null);
    forget();
    const press: { state: string | null } = { state: null };
    waiting.current = press;
    let consentWindow: ConsentWindow | null = null;
    /**
     * Nobody waits for this press any more: Connect was pressed again, whose
     * window this is now, or the panel was closed, and the window goes with it.
     */
    const over = (): boolean => {
      if (waiting.current === press) return false;
      if (waiting.current === null) closeConsentWindow(consentWindow);
      return true;
    };
    try {
      // ONE ASK PER PROVIDER, off a table rather than a `?:` chain (workplan
      // 0114). A chain's else branch ran GOOGLE's authorize for anything that
      // was not Dropbox — so a third provider would not have failed to
      // compile, it would have asked the wrong company for a consent and
      // reported success.
      // Each ask names the page's language, so the ending the provider sends
      // the person back to is in it too (workplan 0145 T6), and the account
      // the sign-in is for, which the server compares (the header).
      const forAccount = {
        account: (values.username ?? '').trim(),
        ...(connectionId === undefined ? {} : { connectionId }),
      };
      const beginConsent: Record<string, () => Promise<{ url: string; redirectUri?: string }>> = {
        dropbox: () =>
          mappingApi.dropboxAuthorize({ ...forAccount, ...ownPair, ...(readSharing ? { readSharing } : {}), locale }),
        // The ACCOUNT asks for exactly the faces ticked, so the consent screen
        // and the ticks cannot disagree; the single-purpose kinds ask for
        // their own one scope.
        // With the person's own pair goes their own directory, where one was
        // typed: a single-tenant registration consenting against `common`
        // gets *application not found* (0153 open question 5).
        microsoft: () =>
          mappingApi.microsoftAuthorize({ domains, ...forAccount, ...ownPair, ...ownTenant, locale }),
        google: () =>
          mappingApi.googleAuthorize(
            isAccountKind
              ? { domains, ...forAccount, ...ownPair, locale }
              : {
                  sourceType: type as
                    | 'gmail'
                    | 'google-calendar'
                    | 'google-contacts'
                    | 'google-drive',
                  ...forAccount,
                  ...ownPair,
                  locale,
                },
          ),
      };
      const begin = provider === undefined ? undefined : beginConsent[provider];
      if (provider === undefined || !begin) {
        // Never silently Google's. A descriptor naming a provider this table
        // has no row for is a defect, and saying so beats consenting to the
        // wrong company on somebody's behalf.
        setNote(t('account.consent.noProvider'));
        return;
      }
      // THE WINDOW OPENS IN THE PRESS (workplan 0145 T5), before anything is
      // awaited: after the server's answer, Safari is reported no longer to
      // count the press, and blocks the window without a word. It is sent to
      // the provider below, closed if the server refuses, and when the
      // browser opened none the panel offers the address as a link.
      consentWindow = openConsentWindow(consentWindowName(provider));
      const pressedAt = Date.now();
      const { url, redirectUri } = await begin();
      if (over()) return;
      // The address this consent used, shown on every attempt: it has to be
      // registered with the provider BEFORE the first one can work — by whoever
      // owns the application. With a pair the person typed, that is them; with
      // none, the consent ran on the deployment's own, whose addresses are the
      // operator's to register, so the line would send them to a console they
      // have no app in (workplan 0148 T2 (a)).
      setRedirect('clientId' in ownPair ? (redirectUri ?? null) : null);
      // Sent or linked only when it is the provider's own page, `https:` on
      // its host (0163 T4, finding 9): the window goes wherever it is sent,
      // and a `javascript:` address would run in this page. Anything else
      // closes the blank window and says so.
      const address = consentToFollow(provider, url);
      if (address === null) {
        closeConsentWindow(consentWindow);
        setNote(t('account.consent.notTheProvider', { provider: consentProviderName(provider) }));
        return;
      }
      press.state = new URL(address).searchParams.get('state');
      if (!sendConsentWindow(consentWindow, address)) setUnopened({ url: address, pressedAt });
      // A window that was sent is looked at until its answer comes (the header).
      else if (consentWindow !== null) lookAtTheWindow(press, consentWindow, provider);
    } catch (err) {
      if (over()) return;
      closeConsentWindow(consentWindow);
      setNote(refusalText(err));
    }
  };

  const settled = () => setNote((n) => (n === 'received' ? null : n));
  const checked = () => {
    unanswered.current = null;
    setToCheck(null);
  };

  const reset = () => {
    waiting.current = null;
    setPicked(null);
    setReadSharing(false);
    setNote(null);
    setRedirect(null);
    setUnopened(null);
    setToCheck(null);
    forget();
  };

  const words = (suffix: ConsentWord) => t(`account.${provider ?? 'google'}.${suffix}` as StringKey);

  return {
    provider,
    isGrantKind,
    deploymentClient,
    isAccountKind,
    faces,
    domains,
    facesFixed: fixedDomains !== undefined,
    setDomains,
    readSharing,
    setReadSharing,
    asked,
    note,
    redirect,
    unopened,
    pairMissing,
    facesMissing,
    accountMissing,
    start,
    settled,
    toCheck,
    checked,
    reset,
    landed,
    words,
  };
}

/**
 * What a consent for this source asks for: the faces ticked, for a provider
 * ACCOUNT (the only kind whose consent is a set), and otherwise the one type
 * the card is. Shared by both doors, so the wizard and the Connections page
 * describe the same ask the same way.
 *
 * An account's ticks count only inside `served`, the faces this deployment
 * serves for the kind (`/api/provider-accounts`, read by the door). The
 * Connections panel offers only those, but the wizard's source step offers all
 * five, and a tick outside the answer is refused by the server before Google
 * is asked for anything, so it is no part of the ask. `undefined` means the
 * door has no answer that bounds this kind, and the ticks stand.
 */
export function consentAsks(
  type: string,
  ticked: ReadonlyArray<DiscoveryDomain>,
  served: ReadonlyArray<DiscoveryDomain> | undefined,
): ReadonlyArray<DiscoveryDomain> {
  if (isProviderAccountKind(type)) {
    return served === undefined ? ticked : ticked.filter((d) => served.includes(d));
  }
  return sourceTypeDomains(type as WizardSourceType) ?? [];
}

/**
 * THE LINES BESIDE A CONNECT BUTTON, laid out once for both doors.
 *
 * The wizard's source step draws its own button and the Connections page
 * draws the panel below; what sits under either is this, so the two cannot
 * say different things about the same consent. That is the button's own hint
 * and, by provider, the consent screens' own lines: for Google, what the
 * permission allows (workplan 0144 T3 (a)) and the in-app browser (0140 T3
 * (a)); for Microsoft, what an organisation may ask (0140 T6 (b)). What the
 * picked card IS stays one line higher, where the wizard says it (0148 T2 (a)'s
 * about-line), so nothing here repeats whose app it is.
 *
 * **The line beside *Connect with Google*.** Google's screen, one click later,
 * describes `https://mail.google.com/`, `auth/calendar` and `auth/carddav` as
 * allowing changes and permanent deletion. That is the first a tester heard of
 * it, on a page they have never seen, from a company that is not us. So the
 * line says it first, with what is true of Ownpace: it only reads, and changes
 * and deletes nothing. Shown when the consent asks for mail, calendars or
 * contacts, and not for Drive or Tasks, whose scopes Google holds to reading
 * (`googleConsentAllowsChanges`, from shared, held to the scope tables by their
 * tests). It is §3's two sentences, whole: a promise about a consent, which the
 * owner's copy rule keeps verbatim (0118 §2), not a field hint to be cut to
 * twelve words, and so it has no fold.
 *
 * Whose app asks (the deployment's or one the person typed in) changes nothing
 * here: the scope Google describes is the same. What the deployment decides is
 * which faces an account consent may ask for at all, and `asked` is kept
 * inside that answer by `consentAsks`: the Connections panel offers only the
 * faces `/api/provider-accounts` returned, and the wizard's source step offers
 * all five, so there the door hands the answer in.
 *
 * **The in-app browser, beside *Connect with Google*** (0140 T3 (a)). A link
 * tapped in a chat or mail app opens in that app's own browser, where Google
 * is reported to refuse its consent (*"Error 403: disallowed_useragent"*,
 * outside knowledge, 0140 §1). One plain line, always shown for Google, with
 * no sniffing for user agents: that is T3's optional part, not built. It ends
 * by signing in to Ownpace again, because these doors have no grant link to
 * reopen; the grant page carries its own twin above its button. Dropbox and
 * Microsoft get none, because how they behave there is not known (§1).
 *
 * **What an organisation may ask, beside *Connect with Microsoft*** (0140 T6
 * (b)). The deployment's registration serves every organisation (authority
 * `common`), and an organisation decides who in it may consent to an app like
 * that. A tester from one met it only after the button, as
 * `microsoftConsentRefusal`'s sentence. The line says it before, and holds
 * whether or not publisher verification (T5) is done. It is shown with a pair
 * the person typed too, where it still holds: an organisation's consent
 * settings decide for a registration of its own as well, and the line says
 * "may".
 *
 * **Heard before the button is pressed** (the review of 2026-09-26). Both
 * lines come after the button in the page, so a keyboard or screen-reader user
 * reaches the button first; T6's whole point is that the line is known before
 * pressing. So each door's button points at them (`aria-describedby`, as 0148
 * did for its select), through `consentLineIds`, which names the ids this
 * component gives them.
 *
 * **The privacy policy and the terms, beside every provider's button**
 * (workplan 0139 T4). `docs/google-oauth-verification.md` §5 asks it of the
 * Google button in those words: *"Links to the privacy policy and terms sit
 * beside the button, not in a footer."* A Microsoft or Dropbox consent hands
 * over a mailbox or a drive just the same, so every provider gets the line,
 * here, where both doors draw it. The links are `LegalLinks`', in the
 * reader's language, and open in a new tab so a consent half set up is not
 * lost. Not on the appliance: its owner runs it with their own app, and this
 * policy is not theirs (the share mail's rule, `privacy-policy-link.ts`).
 */
export const ConsentLines: React.FC<{
  /** The provider whose consent the button runs, from the descriptor. */
  readonly provider: string | undefined;
  /** What the consent asks for (`consentAsks`). */
  readonly asked: ReadonlyArray<DiscoveryDomain>;
  /** The door's own `useId()`, which its button hands to `consentLineIds`. */
  readonly idBase: string;
  /**
   * Whether the refresh-token box is in plain view: no application of the
   * deployment's folds it away (`AccountForm`'s `folded`, and a row's
   * *Reconnect* panel's since 2026-11-15). Only then does the fold say the
   * button fills that box, and that pasting still works.
   */
  readonly tokenInView: boolean;
}> = ({ provider, asked, idBase, tokenInView }) => {
  const t = useT();
  if (provider === undefined) return null;
  const beforePressing = consentLineIds(provider, idBase);
  // What folds under the button's line (the owner, 2026-10-14). Microsoft's
  // own reason holds for everybody. The token's sentence only where the token
  // box is on screen: on the managed service Ownpace's app folds it away with
  // the client pair, and a tester never types or sees a token.
  const why =
    [
      provider === 'microsoft' ? t('account.microsoft.connect.why') : undefined,
      tokenInView ? t('account.consent.pasteToken') : undefined,
    ]
      .filter((s): s is string => s !== undefined)
      .join(' ') || undefined;
  return (
    <>
      <Hint text={t(`account.${provider}.connect.hint` as StringKey)} why={why} />
      {provider === 'google' && googleConsentAllowsChanges(asked) && (
        <Hint text={t('account.google.readsOnly')} />
      )}
      {provider === 'google' && <Hint id={beforePressing} text={t('account.google.inAppBrowser')} />}
      {provider === 'microsoft' && <Hint id={beforePressing} text={t('account.microsoft.orgApproval')} />}
      {!isSelfHost() && (
        <p className="mt-1 text-sm text-gray-500">
          {t('account.consent.legal')} <LegalLinks pages={['privacy', 'terms']} />
        </p>
      )}
    </>
  );
};

/**
 * The id of the line beside a provider's Connect button that must be heard
 * before it is pressed (0140 T3 (a) for Google, T6 (b) for Microsoft), for the
 * button's `aria-describedby`; undefined where `ConsentLines` draws none.
 */
export function consentLineIds(provider: string | undefined, idBase: string): string | undefined {
  if (provider === 'google') return `${idBase}-in-app-browser`;
  if (provider === 'microsoft') return `${idBase}-org-approval`;
  return undefined;
}

/**
 * WHAT CAME BACK FROM A CONSENT, SAID OUT LOUD (workplan 0145 T4), for both
 * doors.
 *
 * `note` is the door's own state: null before anything came back, `'received'`
 * when the popup handed a token over, and otherwise the refusal's sentence.
 * The line used to be plain text, so a person using a screen reader pressed
 * *Connect with …* and heard nothing, whether the server refused or the
 * consent landed.
 *
 * - A refusal is an alert. A consent that landed is a status: good news is
 *   said, but not as an alarm.
 * - Each has its own `key`. When a consent lands after a refusal, React then
 *   puts a new element on the page instead of changing the role of the one
 *   already there, which screen readers do not reliably announce.
 * - Nothing is drawn while there is no note. Both doors clear the note before
 *   they ask again, so a second refusal is a new alert and is heard again.
 * - **A door shown again starts without a note.** The note lives in the
 *   door's state, which outlives the block that draws this line. A line put
 *   on the page with its text already in it is announced as if it had just
 *   happened, so a refusal drawn again without a new press is a failure
 *   nobody just caused. So each door clears the note when it is shown again
 *   or asks something else: the add form when it opens, a row's
 *   *Reconnect* fold when it closes or opens, the wizard on another card,
 *   another stored connection, or another step.
 * - One alert element per failure (`Login.tsx`:73). Neither door draws the
 *   line inside another live region: a live region inside another one can be
 *   announced by both, so the line would be heard twice.
 */
export const ConsentNote: React.FC<{ readonly note: string | null }> = ({ note }) => {
  const t = useT();
  if (!note) return null;
  // Each is brought into view when it is put on the page (`landsInView`).
  return note === 'received' ? (
    <p key="received" ref={landsInView} role="status" className="mt-1 text-sm text-green-700">
      {t('account.consent.received')}
    </p>
  ) : (
    <p key="refused" ref={landsInView} role="alert" className="mt-1 text-sm text-amber-800">
      {note}
    </p>
  );
};

/**
 * A CONSENT WINDOW THE BROWSER DID NOT OPEN (workplan 0145 T5), for both
 * doors.
 *
 * The window now opens in the press itself (`services/consent-window.ts`).
 * When the browser still opens none (a strict blocker, or an app's own
 * browser that refuses windows), or the blank window was closed while the
 * server answered, this says so in one sentence and offers the provider's page
 * as a link. Tapping it is a new press, so no blocker stops it.
 *
 * - The link opens the consent's own named window, not `_blank`, and carries
 *   `rel="opener"`: the ending hands the result back to the window that
 *   opened it, so the link has to keep that tie. Whether Safari honours it is
 *   0145 T8 (c)'s and T10's to confirm.
 * - Its words are the host it goes to (`accounts.google.com`): short enough
 *   for a phone, and it says whose page it is.
 * - A status, not an alert: nothing was refused, and the line says what to do
 *   next. Nothing is drawn without an address, and each door clears it when it
 *   asks again or is shown again, as it does its note (`ConsentNote`).
 * - It reads on from the in-app browser line above it (0140 T3 (a)): that one
 *   says where to open the page, this one what to do when no window came.
 * - It lives as long as the consent's state (`CONSENT_STATE_TTL_MS`), counted
 *   from the press, which came before the server began it. A tap after that
 *   would end on the server's English *"expired"* refusal, so the link gives
 *   way to a sentence asking for a new press. A timer does it on screen, and
 *   the tap reads the clock too: a phone that slept may run the timer late.
 */
export const ConsentWindowLink: React.FC<{
  readonly provider: string | undefined;
  /** The consent address no window was opened for, and its press; or null. */
  readonly unopened: UnopenedConsent | null;
}> = ({ provider, unopened }) => {
  const t = useT();
  const [expired, setExpired] = React.useState<UnopenedConsent | null>(null);
  React.useEffect(() => {
    if (unopened === null) return;
    const left = unopened.pressedAt + CONSENT_STATE_TTL_MS - Date.now();
    const timer = setTimeout(() => setExpired(unopened), left);
    return () => clearTimeout(timer);
  }, [unopened]);
  if (provider === undefined || unopened === null) return null;
  // Linked only when it is the provider's own page (0163 T4, finding 9).
  // Each door refuses any other address before it gets here, and says so.
  const address = consentToFollow(provider, unopened.url);
  if (address === null) return null;
  const name = consentProviderName(provider);
  if (expired === unopened) {
    const button = t(`account.${provider}.connect` as StringKey);
    return (
      <p role="status" className="mt-1 text-sm text-amber-800">
        {t('account.consent.windowExpired', { provider: name, button })}
      </p>
    );
  }
  return (
    <p ref={landsInView} role="status" className="mt-1 text-sm text-amber-800">
      {t('account.consent.windowBlocked', { provider: name })}{' '}
      <a
        href={address}
        target={consentWindowName(provider)}
        rel="opener"
        className="break-all underline hover:no-underline"
        onClick={(event) => {
          if (Date.now() - unopened.pressedAt < CONSENT_STATE_TTL_MS) return;
          event.preventDefault();
          setExpired(unopened);
        }}
      >
        {consentLinkText(address)}
      </a>
    </p>
  );
};

/**
 * WHY A CONNECT BUTTON IS GREYED OUT, AS TEXT UNDER IT (workplan 0145 T7
 * (a)), for both doors.
 *
 * The reason used to be the button's `title`, a tooltip that shows on a
 * mouse's hover. A phone has no hover, a disabled button takes no focus, and a
 * screen reader need not read a title, so a finger met a grey button and no
 * reason. Now it is a line straight under the button with `role="status"`, the
 * pattern of Next's reason at the foot of *Start a migration*, and it changes
 * as the reason does. Each door decides one reason and derives
 * `disabled` from it, so a greyed-out button always says why.
 */
export const ConnectReason: React.FC<{ readonly reason: string | undefined }> = ({ reason }) =>
  reason === undefined ? null : (
    <p role="status" className="mt-1 text-sm text-amber-800">
      {reason}
    </p>
  );

/**
 * The faces to ask for, the button, and what came back — in the provider's own
 * words. Renders nothing for a kind whose descriptor names no consent.
 */
export const ProviderConsentPanel: React.FC<{
  readonly consent: ProviderConsent;
  readonly className?: string;
  /**
   * The button as *Start a migration* draws it (0153 T7 (a)): primary, and at
   * least 44 pixels tall, since there it is the one way forward.
   */
  readonly primary?: boolean;
  /**
   * Whether the door shows the refresh-token box in plain view (`ConsentLines`).
   * Left out, it is wherever no application of the deployment's folds the box
   * away, which is how the account form draws it. A row's *Reconnect* panel
   * folds it the same way (the owner, 2026-11-15) and says what it drew.
   */
  readonly tokenInView?: boolean;
  /** The name of the door's own button, which stores a sign-in that waits (`toCheck`). *Add and test* unless said. */
  readonly saveButton?: string;
  /**
   * How it went with a sign-in that landed and was stored at once: the door's
   * own result, drawn where the answer stands, directly under the button
   * (workplan 0189 T11, F9). A door draws the result of its own button by that
   * button, and leaves this out.
   */
  readonly result?: React.ReactNode;
  /**
   * The lines about the button stand elsewhere, once for several buttons of
   * one provider (workplan 0189 T11, F6: three Google cards each said the same
   * four paragraphs). The door draws `ConsentLines` itself, above its cards,
   * and hands in the `idBase` it gave them. The panel then draws none, and its
   * button is still described by the line that must be heard before pressing.
   */
  readonly linesAt?: string | undefined;
  /** Dropbox's own tick box, for a door that a link opens at it. */
  readonly sharingBox?: React.Ref<HTMLInputElement>;
}> = ({
  consent,
  className = 'mt-4',
  primary = false,
  tokenInView = !consent.deploymentClient,
  saveButton,
  result,
  linesAt,
  sharingBox,
}) => {
  const t = useT();
  const ownLinesId = React.useId();
  const linesId = linesAt ?? ownLinesId;
  if (!consent.isGrantKind) return null;
  const { words, toCheck } = consent;
  const cameBack = consent.note === 'received' || toCheck !== null;
  // Why the button is greyed out, or undefined when it is live (0145 T7 (a)).
  const reason = consent.pairMissing
    ? consent.deploymentClient
      ? words('connect.halfClient')
      : words('connect.needsClient')
    : consent.facesMissing
      ? t('account.google.connect.needsDomains')
      : consent.accountMissing
        ? t('account.consent.needsAccount')
        : undefined;
  return (
    <div className={className}>
      {consent.isAccountKind && !consent.facesFixed && (
        <fieldset className="mb-3">
          <legend className="block text-sm text-gray-700 mb-1">{t('connections.googleFaces')}</legend>
          <div className="flex flex-wrap gap-4">
            {consent.faces.map((face) => (
              <label key={face} className="inline-flex items-center gap-1 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={consent.domains.includes(face)}
                  onChange={() =>
                    consent.setDomains((d) =>
                      d.includes(face) ? d.filter((x) => x !== face) : [...d, face],
                    )
                  }
                />
                {t(`domain.${face}` as StringKey)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {consent.provider === 'dropbox' && (
        <div className="mb-3">
          <label className="flex items-start gap-2 text-sm text-gray-700">
            <input
              ref={sharingBox}
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0"
              checked={consent.readSharing}
              onChange={(event) => consent.setReadSharing(event.target.checked)}
              aria-describedby={`${ownLinesId}-read-sharing`}
            />
            {t('account.dropbox.readSharing')}
          </label>
          <Hint id={`${ownLinesId}-read-sharing`} className="mt-1 pl-6" text={t('account.dropbox.readSharing.hint')} />
        </div>
      )}
      <button
        type="button"
        onClick={consent.start}
        disabled={reason !== undefined}
        aria-describedby={consentLineIds(consent.provider, linesId)}
        className={
          primary
            ? 'min-h-[44px] px-5 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed'
            : 'text-sm px-3 py-1.5 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50'
        }
      >
        {words('connect')}
      </button>
      {/* THE ANSWER STANDS HERE, DIRECTLY UNDER THE BUTTON (workplan 0189
          T11, F9), and before the lines about the button: what came back,
          whose sign-in it is, and how the door's test of it went. Under
          those lines it was out of sight on a phone. A grey button has its
          reason here and no answer. */}
      <ConnectReason reason={reason} />
      <ConsentNote note={consent.note} />
      {/* WHOSE SIGN-IN IT IS, BEFORE IT IS STORED (the header). A status, as
          the consent that landed is: nothing was refused, and the line says
          what to press. */}
      {toCheck !== null && (
        <p key="whose" ref={landsInView} role="status" className="mt-1 text-sm text-amber-800">
          {t(toCheck.signedInAs === null ? 'account.consent.whoseUnknown' : 'account.consent.whose', {
            provider: consentProviderName(consent.provider ?? ''),
            account: toCheck.signedInAs ?? toCheck.named,
            button: saveButton ?? t('connections.addAndTest'),
            connect: words('connect'),
          })}
        </p>
      )}
      {result}
      {linesAt === undefined && (
        <ConsentLines
          provider={consent.provider}
          asked={consent.asked}
          idBase={linesId}
          tokenInView={tokenInView}
        />
      )}
      {/* Where it was: it reads on from the line about an app's own browser,
          above it (`ConsentWindowLink`). Brought into view like an answer,
          since a press that opened no window looks like one that did nothing. */}
      {!cameBack && (
        <ConsentWindowLink provider={consent.provider} unopened={consent.unopened} />
      )}
      {consent.redirect && !cameBack && (
        <p className="mt-1 text-sm text-gray-500">
          {words('redirectUri')}{' '}
          <code className="break-all font-mono text-xs">{consent.redirect}</code>
        </p>
      )}
    </div>
  );
};
