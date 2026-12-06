// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE PROVIDERS HELD TO TLS 1.3 (workplan 0185 T2; ADR-0037 decision 5, its
 * first half, decided 2026-08-19).
 *
 * Microsoft, Google and Dropbox all serve TLS 1.3, and the hybrid
 * post-quantum key exchange that Node's OpenSSL offers by default
 * (X25519MLKEM768, workplan 0185 T1) needs it. So a connection this code
 * starts to one of them has no reason ever to go lower, and refuses to: the
 * floor is set where the connection is made (`tls-floor.ts` for `fetch`,
 * `tenantFetch` and the Microsoft sign-in library; the IMAP and SMTP clients
 * take `tlsFloorFor`). Apple, the customers' own servers and everything else
 * keep Node's default floor, TLS 1.2: a legacy mail server is the normal case
 * for a product that moves people off one (ADR-0037, the flagged adjustment).
 *
 * THE LIST IS SUFFIX RULES, each taken from a host the code reaches:
 *
 * - Microsoft: Graph (`graph.microsoft.com`) and its sign-in and token
 *   endpoints (`login.microsoftonline.com`), the two ADR-0037 decision 5 names.
 *   NOT Exchange Online's IMAP and SMTP (`outlook.office365.com:993`,
 *   `smtp.office365.com:587`): they keep the default floor, TLS 1.2 with 1.3
 *   where the server offers it. Nothing in this repository has read the
 *   version either negotiates; Microsoft's own documentation gives "TLS 1.2
 *   or TLS 1.3" for client submission and for IMAP and POP, and a report on
 *   Microsoft's Q&A in 2024 says the IMAP endpoint did not negotiate TLS 1.3
 *   (both read in the review of workplan 0185 T2, 2026-12-06). Held to 1.3 and
 *   speaking only 1.2, they would refuse every Microsoft IMAP and SMTP
 *   connection. What brings them back: a reading that both negotiate TLS 1.3,
 *   which a Test against them now shows (`tls`).
 * - Google: its APIs and OAuth token endpoint (`*.googleapis.com`), CalDAV and
 *   CardDAV (`apidata.googleusercontent.com`), its sign-in pages
 *   (`accounts.google.com`), Gmail's IMAP and SMTP (`imap.gmail.com`,
 *   `smtp.gmail.com`), and its DNS-over-HTTPS resolver (`dns.google`).
 * - Dropbox: its API and content hosts (`*.dropboxapi.com`) and its own
 *   (`www.dropbox.com`).
 *
 * A rule matches its own name and every name under it, by whole labels:
 * `googleapis.com` holds `www.googleapis.com` and not `notgoogleapis.com`.
 * An address is never a provider's name; a connection by address keeps the
 * default floor. `the-providers-held-to-tls-1-3.unit.test.ts` lists them.
 *
 * NOTHING HERE NAMES A KEY-EXCHANGE GROUP OR A CIPHER. A floor (`minVersion`)
 * names neither, and naming a group would replace OpenSSL's list, the hybrid
 * with it (T1's guard, `a-key-exchange-recorded-today-stays-closed`).
 *
 * BROWSER-SAFE: no Node module is imported, so the web reads the refusal's
 * type and the version's label from the package's index.
 */

/** The three providers whose connections are held to TLS 1.3. */
export type NamedProvider = 'Microsoft' | 'Google' | 'Dropbox';

/** The floor those connections are held to, as Node's TLS options spell it. */
export const NAMED_PROVIDER_TLS_FLOOR = 'TLSv1.3';

/** One rule: a host name and every name under it. */
export interface TlsFloorRule {
  readonly suffix: string;
  readonly provider: NamedProvider;
}

/** Every rule, in the order the module comment gives them. */
export const TLS_1_3_HOSTS: ReadonlyArray<TlsFloorRule> = [
  { suffix: 'graph.microsoft.com', provider: 'Microsoft' },
  { suffix: 'microsoftonline.com', provider: 'Microsoft' },
  { suffix: 'googleapis.com', provider: 'Google' },
  { suffix: 'googleusercontent.com', provider: 'Google' },
  { suffix: 'google.com', provider: 'Google' },
  { suffix: 'gmail.com', provider: 'Google' },
  { suffix: 'dns.google', provider: 'Google' },
  { suffix: 'dropboxapi.com', provider: 'Dropbox' },
  { suffix: 'dropbox.com', provider: 'Dropbox' },
];

/**
 * The provider whose rule holds `host`, or `undefined` for a host that keeps
 * the default floor. Case and one closing dot do not matter; an address, in
 * brackets or not, is never a provider's name.
 */
export function namedProviderOf(host: string): NamedProvider | undefined {
  const name = host.toLowerCase().replace(/\.$/, '');
  if (name === '' || name.includes(':') || /^[\d.]+$/.test(name)) return undefined;
  return TLS_1_3_HOSTS.find(({ suffix }) => name === suffix || name.endsWith(`.${suffix}`))?.provider;
}

/**
 * The TLS options a client that opens its own socket (IMAP, SMTP) adds for
 * `host`: the floor for a named provider, nothing for any other host.
 */
export function tlsFloorFor(host: string): { readonly minVersion?: typeof NAMED_PROVIDER_TLS_FLOOR } {
  return namedProviderOf(host) === undefined ? {} : { minVersion: NAMED_PROVIDER_TLS_FLOOR };
}

/**
 * THE REFUSAL, in both languages (the class-4 pattern of
 * `docs/i18n-prose-boundary.md`: the Dutch beside its English, updated
 * together or neither). It names the provider and never an address, and says
 * what matters to the reader: their data did not travel on it.
 *
 * `reason` and `reasonNl` are the pair a Test answer carries (`probe-outcome`,
 * `tlsOlderThanWeAccept`); `message` is the English, so a log and every caller
 * that only knows `Error` read the same sentence.
 */
export class TlsOlderThanWeAccept extends Error {
  /** A code a program matches. */
  readonly code = 'tls_older_than_we_accept';
  readonly provider: NamedProvider;
  /** The host as the request named it. */
  readonly host: string;
  readonly reason: string;
  readonly reasonNl: string;

  constructor(provider: NamedProvider, host: string, options?: { readonly cause?: unknown }) {
    const reason = `${provider}'s connection is older than we accept (below TLS 1.3), so nothing was sent.`;
    super(reason);
    this.name = 'TlsOlderThanWeAccept';
    // Set by hand: the web's TypeScript library has no `cause` option, and
    // this class is read there too.
    if (options?.cause !== undefined) (this as { cause?: unknown }).cause = options.cause;
    this.provider = provider;
    this.host = host;
    this.reason = reason;
    this.reasonNl = `De verbinding van ${provider} is ouder dan wij accepteren (lager dan TLS 1.3), dus er is niets verzonden.`;
    Object.setPrototypeOf(this, TlsOlderThanWeAccept.prototype);
  }
}

/**
 * What OpenSSL says when a connection held to TLS 1.3 meets a server below
 * it: the server's `protocol_version` alert (it speaks nothing we offered),
 * or a server that answered with an older version anyway.
 */
const BELOW_THE_FLOOR: ReadonlySet<string> = new Set([
  'ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION',
  'ERR_SSL_UNSUPPORTED_PROTOCOL',
]);

/**
 * The refusal for a TLS failure at `host`, or `undefined` when the host keeps
 * the default floor or the failure is anything else (a certificate, a reset,
 * a timeout), which then reaches its reader as it was.
 */
export function tlsBelowTheFloor(host: string, error: unknown): TlsOlderThanWeAccept | undefined {
  const provider = namedProviderOf(host);
  const code = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
  if (provider === undefined || typeof code !== 'string' || !BELOW_THE_FLOOR.has(code)) return undefined;
  return new TlsOlderThanWeAccept(provider, host, { cause: error });
}

/**
 * The refusal, wherever it sits in a chain of causes: `fetch` wraps it in
 * `fetch failed`, and a token provider wraps that in a sentence of its own.
 */
export function tlsOlderThanWeAcceptIn(error: unknown): TlsOlderThanWeAccept | undefined {
  let at: unknown = error;
  for (let depth = 0; depth < 8 && typeof at === 'object' && at !== null; depth++) {
    if (at instanceof TlsOlderThanWeAccept) return at;
    at = (at as { cause?: unknown }).cause;
  }
  return undefined;
}

/**
 * One connection a Test made, and the TLS version it used: `null` for a
 * connection without TLS (a plain `http://` or an IMAP server on 143 without
 * STARTTLS). `host` is the name the request used, never the address a
 * lookup gave.
 */
export interface TlsVersionSeen {
  readonly host: string;
  readonly version: string | null;
}

/**
 * What two parts of one Test saw, as one list: each host and version once,
 * in the order first seen (the probe's, then what the measuring added).
 */
export function mergeTlsSeen(...lists: ReadonlyArray<readonly TlsVersionSeen[] | undefined>): TlsVersionSeen[] {
  const merged = new Map<string, TlsVersionSeen>();
  for (const list of lists) {
    for (const seen of list ?? []) {
      const key = `${seen.host} ${seen.version ?? ''}`;
      if (!merged.has(key)) merged.set(key, seen);
    }
  }
  return [...merged.values()];
}

/**
 * A version as people write it: `TLSv1.3` → `TLS 1.3`, `TLSv1` → `TLS 1.0`.
 * `null` (no TLS) stays `null`, for the screen to say in its own words.
 */
export function tlsVersionLabel(version: string | null): string | null {
  if (version === null) return null;
  const match = /^TLSv(\d)(?:\.(\d))?$/.exec(version);
  return match ? `TLS ${match[1]}.${match[2] ?? '0'}` : version;
}
