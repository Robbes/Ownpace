// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Types for the outside probe, so its guard can run it with a fake network.
 *
 * `.mjs` beside this for the reason `audit-advisories.d.mts` gives: the probe
 * runs in a CI step on a bare checkout and needs no type stripping.
 */

export declare const PRODUCTION_NAMES: readonly string[];
export declare const OTA_NAMES: readonly string[];
export declare const ISSUER: string;
export declare const DISCOVERY: string;
/** The form that founds an organisation at live's issuer, which answers 404 once 0135 T1 holds. */
export declare const ORG_REGISTRATION: string;
export declare const OTA_MODES: readonly string[];
/** The app's page, whose headers are held to its template (workplan 0158 T4). */
export declare const APP_PAGE: string;
/** The web app's own build stamp, which names the commit the template is read at. */
export declare const APP_VERSION: string;
/** The production site's name (workplan 0139 T10), tried only on live's front. */
export declare const SITE_NAME: string;
export declare const SITE_MODES: readonly string[];
export declare const TLS_PORT: number;

/** A name the owner switched NetBird's sign-in off for, the page a visitor asks it first, and what answers it. */
export interface SignInPage {
  readonly name: string;
  readonly path: string;
  readonly what: string;
}
/** app., id., status. and www.ownpace.eu (workplan 0139, item 8). */
export declare const SIGN_IN_PAGES: readonly SignInPage[];
/** Where NetBird's proxy serves the assets of its own pages. */
export declare const NETBIRD_ASSETS: string;

export type OtaMode = 'report' | 'internet' | 'mesh-only';

/** What www.ownpace.eu must do: `report` records it, `required` fails on it. */
export type SiteMode = 'report' | 'required';

export interface ProbeConfig {
  /** Every port tried on every address, sorted, once each. */
  readonly ports: readonly number[];
  /**
   * Whether EXPOSURE_PROBE_FRONT_PORTS is still set. It listed the ports the
   * front answers by itself until 2026-12-25, and is not read since: a port
   * that answers on the front is asked what it is. Set, it is said once, so
   * that the variable can be deleted.
   */
  readonly frontListSet?: boolean;
  /** EXPOSURE_PROBE_HOST: the machine's own address or name, or ''. */
  readonly host: string;
  readonly otaMode: OtaMode;
  /** EXPOSURE_PROBE_SITE_NAME, the dispatch input `site_name`. */
  readonly siteMode: SiteMode;
}

/** What a TCP connection attempt met. `untried`: this runner could not try (its code). */
export type ConnectAnswer = 'open' | 'closed' | 'silent' | { readonly untried: string };

/** What 443 on a name met: a TLS session, a TCP connection only, or nothing. */
export interface TlsAnswer {
  readonly state: 'tls' | 'tcp-only' | 'none';
  readonly why?: string;
}

/**
 * What one page answered, no redirect followed: its status, a redirect's
 * Location, and whether it loads NetBird's own assets; or, when nothing
 * answered, why (an error's code).
 */
export interface PageAnswer {
  readonly status?: number;
  readonly location?: string;
  readonly netbird?: boolean;
  readonly why?: string;
}

/** What PostgreSQL's SSLRequest met: PostgreSQL's answer, other bytes (how many), nothing, or not tried. */
export type PostgresAnswer =
  | { readonly kind: 'postgres' }
  | { readonly kind: 'other'; readonly bytes: number }
  | { readonly kind: 'silent' }
  | { readonly kind: 'closed' }
  | { readonly untried: string };

/** A page's status and its headers as they arrived, a header sent twice listed twice; or why nothing answered. */
export interface HeadersAnswer {
  readonly status?: number;
  readonly headers?: ReadonlyArray<readonly [string, string]>;
  readonly why?: string;
}

/** PostgreSQL's SSLRequest: eight bytes, answered by PostgreSQL with `S` or `N`. */
export declare const SSL_REQUEST: Buffer;

/**
 * What a TLS hello with no server name met: a certificate, by its issuer's
 * common names only; a connection that finished no handshake; or not tried.
 */
export type CertificateAnswer =
  | { readonly kind: 'tls'; readonly issuer: readonly string[] }
  | { readonly kind: 'not-tls' }
  | { readonly untried: string };

/** The name Caddy's own local CA gives itself, the issuer of the Trigger.dev dashboard front's certificate. */
export declare const CADDY_LOCAL_CA: string;

/** The OTA stack's issuer: the other sign-in service a forward from the front could reach. */
export declare const OTA_ISSUER: string;
/** How much of an answer's body is read, in bytes. */
export declare const ANSWER_BYTES: number;
/** The group the stack's status page gives its own rows. */
export declare const STATUS_GROUP: string;

/**
 * What one HTTP request to an address and port met: an answer, with its
 * status, its headers as they arrived and the start of its body; a connection
 * that gave no HTTP answer; or not tried.
 */
export type HttpAnswer =
  | {
      readonly kind: 'http';
      readonly status: number;
      readonly headers: ReadonlyArray<readonly [string, string]>;
      readonly body: string;
    }
  | { readonly kind: 'no-http' }
  | { readonly untried: string };

/** One request of `ProbeIo.http`: over TLS or plainly, by which name (null: the address itself), and for which path. */
export interface HttpAsk {
  readonly tls: boolean;
  readonly host: string | null;
  readonly path: string;
}

/** One question a port that answers on the front is asked in HTTP, and what an answer says it is. */
export interface ServiceQuestion {
  readonly path: string;
  readonly host: string | null;
  ours(answer: Extract<HttpAnswer, { kind: 'http' }>): boolean;
  /** What a finding says, and all it says. */
  readonly whose: string;
}
export declare const SERVICE_QUESTIONS: readonly ServiceQuestion[];

/** A build stamp as the app's `version.json` and the API's `/api/version` give one. */
export declare function isBuildStamp(body: string): boolean;
/** Whether a discovery document names `issuer` as its own. */
export declare function namesIssuer(body: string, issuer: string): boolean;
/** Whether this is the status page's own list, with a row in the stack's group. */
export declare function isOurStatusList(body: string): boolean;
/** Whether an answer names the product, in a header or in its text. */
export declare function namesOwnpace(answer: Extract<HttpAnswer, { kind: 'http' }>): boolean;

/** An issuer to print: itself when it is a name under ownpace.eu, else a sentence saying it is not printed. */
export declare function shownIssuer<T>(issuer: T): T | string;
/** A redirect's host to print: itself when it is a name, else a sentence saying it is not printed. */
export declare function shownHost(host: string): string;

/** Whether a certificate's issuer, by its common names, is Caddy's own local CA. */
export declare function fromCaddyLocalCa(issuer: readonly string[]): boolean;

/** The network and the log, so a test can hand the probe its own. */
export interface ProbeIo {
  resolve(name: string): Promise<{ readonly addresses: readonly string[]; readonly error?: string }>;
  connect(address: string, port: number): Promise<ConnectAnswer>;
  /** Asked only of a port that answered on the front. */
  postgres(address: string, port: number): Promise<PostgresAnswer>;
  /** A TLS hello with no server name, asked only of a port that answered on the front. */
  certificate(address: string, port: number): Promise<CertificateAnswer>;
  /** One HTTP request, asked only of a port that answered on the front; over TLS only where its hello finished a handshake. */
  http(address: string, port: number, ask: HttpAsk): Promise<HttpAnswer>;
  tls(name: string): Promise<TlsAnswer>;
  issuer(url: string): Promise<{ readonly issuer?: string; readonly why?: string }>;
  page(url: string): Promise<PageAnswer>;
  /** The commit a web build's `version.json` names in full, or why there is none (workplan 0158 T4). */
  version(url: string): Promise<{ readonly commit?: string; readonly why?: string }>;
  /** `apps/web/nginx.conf.template` at that commit, or why it could not be read. */
  template(commit: string): Promise<{ readonly text?: string; readonly why?: string }>;
  /** One page's status and headers, no redirect followed. */
  headers(url: string): Promise<HeadersAnswer>;
  print(line: string): void;
}

/** One name's page as a verdict, with the words the log prints. */
export declare function signInVerdict(
  page: SignInPage,
  answer: PageAnswer,
): { readonly kind: 'itself' | 'signin' | 'silent' | 'other'; readonly words: string };

/** What the form that founds an organisation answered: `closed` for a 404 only, with the words the log prints. */
export declare function orgRegistrationVerdict(answer: PageAnswer): {
  readonly kind: 'closed' | 'open';
  readonly words: string;
};

/** The configuration from the workflow's environment, or why it cannot run. */
export declare function probeConfig(
  env: Readonly<Record<string, string | undefined>>,
  derivedPorts: readonly number[],
): { readonly config?: ProbeConfig; readonly errors: readonly string[] };

/** The probe; resolves to the exit code (0 pass, 1 a finding). */
export declare function runProbe(config: ProbeConfig, io: ProbeIo): Promise<number>;

/** The real network, with its timeouts in milliseconds. */
export declare function realNetwork(timeouts?: {
  readonly connectMs?: number;
  readonly tlsMs?: number;
  readonly fetchMs?: number;
  /** For each git call that reads the app's template (workplan 0158 T4). */
  readonly gitMs?: number;
  /** `tls.connect`, replaceable for the guard: the hello on a front port goes through it. */
  readonly connectTls?: (options: Record<string, unknown>) => unknown;
}): Omit<ProbeIo, 'print'>;
