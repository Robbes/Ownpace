// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHOSE WORDS a probe result carries (workplan 0080; 0068 T10d asked for it).
 *
 * A probe answers two very different things through one channel. *Connected.
 * 12 folders visible.* is ours — UI copy, and a Dutch operator should read it
 * in Dutch. `invalid_client` from Dropbox is theirs — the exact string you
 * paste into their console, and translating it would destroy its only use
 * (rule 9, `docs/i18n-prose-boundary.md`).
 *
 * Until this existed the client could not tell them apart, so it rendered
 * everything in English and the owner reported it. The outcome is the handle
 * that separates them: our codes carry their DATA and a client builds the
 * sentence in its own language; `providerRefused` says the accompanying text
 * belongs to the provider and must be shown exactly as it arrived.
 *
 * It lives in `shared` rather than in `orchestration` because both ends need
 * it — the probe writes it, the web reads it — and a contract with a copy on
 * each side is a contract that drifts.
 */

import type { BilingualRefusal } from './credential-refusals.ts';
import type { NamedProvider } from './tls-floor-hosts.ts';

/**
 * What a source counts when it lists.
 *
 * `taskList` is its own unit rather than a `calendar` (workplan 0113): on the
 * wire both are calendar collections, but a person reading "5 calendars" on a
 * connection that holds four calendars and a to-do list has been told
 * something false. The unit is what makes the count true.
 */
export type ProbeUnit = 'folder' | 'calendar' | 'addressBook' | 'collection' | 'taskList';

export type ProbeOutcome =
  /**
   * Reached it and it listed. Ours. `floor` says the count is a lower bound:
   * a probe that stopped listing at its cap (Dropbox's top level past its
   * page cap, 2026-09-02) saw at least this many, and a screen says so.
   */
  | {
      readonly code: 'connected';
      readonly count: number;
      readonly unit: ProbeUnit;
      readonly floor?: boolean;
    }
  /** JMAP answered its session document — nothing to count. Ours. */
  | { readonly code: 'connectedSession' }
  /** A target answered a status instead of the document. Ours. */
  | { readonly code: 'targetStatus'; readonly url: string; readonly status: number }
  /** No probe is wired for this kind — a gap in us, not in the credential. */
  | { readonly code: 'noProbe'; readonly kind: string }
  /**
   * The accompanying sentence is the PROVIDER's. Render it verbatim.
   *
   * For an address a tester typed, the managed API's sentence is ours instead
   * (workplan 0136 T3), built from the refusal's parts: its status, and the
   * provider's words only when they came as an error document we recognise.
   * It still renders verbatim; what changed is who wrote it.
   */
  | { readonly code: 'providerRefused' }
  /**
   * Nothing usable answered at an address a tester typed: the connection was
   * refused, the name did not resolve, or no answer came (workplan 0136 T3).
   * Ours, and without the address the socket tried.
   */
  | { readonly code: 'unreachable' }
  /**
   * The rule for a host a tenant gives us refused the address, as typed or as
   * a redirect named it (workplan 0136 T1): it is inside this service's own
   * network. Ours, and without any host, so a screen can say it in its
   * reader's language.
   */
  | { readonly code: 'insideOurNetwork' }
  /**
   * A credential refusal WE wrote, in both languages (workplan 0083).
   *
   * This used to arrive as `providerRefused`, and that was wrong in the one
   * way this file exists to prevent: it is not the provider's string, it is
   * ours — *dropbox source: clientId, clientSecret, refreshToken are not set*
   * was written here, not by Dropbox. Being mislabelled as theirs is precisely
   * why it stayed English for a Dutch operator: the rule for the provider's
   * words is render-verbatim, and it was being applied to our own.
   *
   * The pair rides along rather than a locale being chosen at throw time,
   * because the factory that throws has no idea who reads it — a log on the
   * appliance, a probe panel on a phone, an API response.
   */
  | { readonly code: 'credentialsRefused'; readonly refusal: BilingualRefusal }
  /**
   * The probe did not answer within its deadline (2026-09-02, the owner's
   * whole-Dropbox test): a Test that walked a large tree outlived the
   * browser's 30 s while the API kept walking. Ours, with the seconds as
   * data. UNKNOWN, never a refusal — the credentials may be fine, and the
   * connection is kept so it can be tested again.
   */
  | { readonly code: 'timedOut'; readonly seconds: number }
  /**
   * The archive is inside the migration's own file target, and no migration
   * is in hand (workplan 0116 T4, the relay; owner 2026-09-20: *"Ok, this is
   * correct"*).
   *
   * UNKNOWN, like `timedOut`, and for the same reason: nothing is wrong. A
   * connection is tested before any migration names where it writes, so there
   * is no target to read the export through yet — the counts arrive at the
   * preflight, which is the first moment both halves exist. Saying this
   * plainly is the whole point: the two answers it must never be mistaken for
   * are *your export is empty* (a measured no, the most alarming thing this
   * product can say to somebody who waited a week for 25 GB) and *your
   * credentials are wrong* (there are none — an archive's credential is a
   * location).
   */
  | { readonly code: 'countedAtPreflight' }
  /**
   * An export folder holding fewer parts than the person said it came in
   * (workplan 0171 §2.3, T2): a part not downloaded cannot be seen from the
   * rest, so the reader counts them against the answer. Ours, with both
   * numbers, so a screen says it in its reader's language. A refusal of the
   * folder, not of the export: adding the missing part answers it.
   */
  | { readonly code: 'fewerParts'; readonly found: number; readonly expected: number }
  /**
   * A sign-in account saved for a person, whose sign-in none of their
   * migrations holds yet (workplan 0174 §8.2, 2026-11-25). The row holds no
   * token by design, so a Test has nothing to measure with. UNKNOWN, and
   * nothing is wrong: it waits for the person, whose name is data.
   */
  | { readonly code: 'waitingForPerson'; readonly person: string }
  /**
   * The provider had a temporary error: a 5xx, or 429 (too many requests),
   * with the status as data; or nothing answered from it just now (the
   * connection was cut off, refused or timed out), with no status. Ours, and
   * nothing of the body (2026-11-25: a Google 502 page was printed whole on
   * the Accounts page, and a second Test said only *fetch failed*). UNKNOWN,
   * never a refusal: the account may be fine; test again in a minute.
   */
  | { readonly code: 'providerTemporary'; readonly status?: number }
  /**
   * Microsoft, Google or Dropbox answered below TLS 1.3, and we do not go
   * lower with them (workplan 0185 T2; ADR-0037 decision 5). OURS, and
   * nothing was sent: the sentence and its Dutch ride here as `reason` and
   * `reasonNl` (`TlsOlderThanWeAccept`), and a screen says the one in its
   * reader's language. A refusal, not a fault of the account's.
   */
  | {
      readonly code: 'tlsOlderThanWeAccept';
      readonly provider: NamedProvider;
      readonly reason: string;
      readonly reasonNl: string;
    };
