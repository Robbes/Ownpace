// Copyright 2026 The Ownpace authors (Apache-2.0)
// JMAP target writer for Stalwart and other JMAP servers.
// Implements TargetWriter interface for mail import with idempotency support.
// T3 from workplan 0001-first-slice-jmap-mail.

import JamClient from "jmap-jam";
import { loadJmapSession } from './jmap-session.ts';
import { fetchWithRateLimitRetry } from './http-rate-limit.ts';
import type {
  CopyThere,
  TargetWriter,
  TargetReindexer,
  TargetEntry,
  MailFolder,
  RawMessage,
  MailKeyword,
  KeywordChange,
  KeywordsPatched,
  UpsertResult,
  RemovalResult,
  LooksBeforeItRemoves,
  PlaceMade,
  PlaceRemoval,
  TargetPlaces,
  TargetRemover,
} from "@openmig/shared";
import { contentHash, dateLineOf, inSeconds, readSentAt, sentAtAnotherMoment } from "@openmig/shared";
import { aNameForAWriter, hasAnotherName, inTurn, LOOK_AGAIN_AFTER_MS, messageIdServersGoBy, unfolded } from '@openmig/shared';
import { arrivalTimeOf, inTheLog, isAboutOneFolder, isUsableMessageId, log, normalizeMessageId, saysNothingOfTheRest, withoutNames, wouldNotMakeIt } from '@openmig/shared';
import type { DestinationCapacity } from '@openmig/shared';
import { assertAPlace, listAll, mostInOneGet } from './jmap-list-all.ts';
import { jmapPool, jmapQuotaAnnounced, readJmapCapacity } from './jmap-quota.ts';

/**
 * Above this many messages already on the target, do not enumerate it, and look
 * at the days about each message's arrival instead (`arrivedAbout`).
 *
 * The snapshot costs one round trip per 100 messages ALREADY THERE, and saves
 * one per message written. For the ordinary case — a fresh or near-empty
 * destination, which is what hard rule 2 assumes — that is one request against
 * hundreds. For a destination already holding a very large mailbox the trade
 * inverts, and enumerating half a million messages to write a thousand is
 * worse than reading the few days that the thousand arrived on.
 *
 * Deliberately generous: at 50k the enumeration is ~500 requests, still cheap
 * next to any migration big enough to care, and the memory is a few MB of
 * strings.
 */
const SNAPSHOT_MAX_ENTRIES = 50_000;

const DAY_MS = 86_400_000;
/** The last one that is asked for with the day after it. A UTCDate has four signs for the year (RFC 3339), and programs of 2000 wrote *19100*. */
const LAST_DAY = Math.floor(Date.UTC(9999, 11, 29) / DAY_MS);

/** A message that `lettersLike` finds, and the mailboxes it is in. */
interface FoundLetter {
  readonly id: string;
  readonly mailboxIds: Record<string, boolean>;
  readonly sentAt: number | undefined;
}

/** What `removeItem` is told of the letter that it is to remove. */
type HowToRemove = NonNullable<Parameters<TargetRemover['removeItem']>[1]>;

/** One message of the account under a Message-ID, and a mailbox it is in. */
interface KeptAs {
  readonly id: string;
  readonly mailboxId: string;
  /** Somebody else put it there during this pass. So it is there for that mailbox alone (`whereItIs`). */
  readonly cameIn?: true;
  /** When it was sent, by its own `Date:` line: which one it is, where several have one Message-ID (0092 T17). */
  readonly sentAt?: number | undefined;
}

/** What the writer knows of the account's messages. */
interface KeptMail {
  /** Message-ID to its messages: every one the account has, or only what came in since this pass began. */
  readonly keys: Map<string, KeptAs[]>;
  /** Whether that is every one. Where it is not, the server is asked about each message as well. */
  readonly all: boolean;
}

/** What `keys` knows a message by: its Message-ID without the brackets, however the server writes them. */
const keyOf = normalizeMessageId;
const NONE: ReadonlyArray<KeptAs> = [];

/** What a letter is marked with that we put in the bin because its migration starts over (`comesAgain`). Any program may show it as a label. */
const STARTED_OVER = 'ownpace-started-over';

/** Keep `one` among the messages under this Message-ID, once. The first stays the first. */
function remember({ keys }: Pick<KeptMail, 'keys'>, messageId: string, one: KeptAs): void {
  const kept = keys.get(keyOf(messageId)) ?? [];
  if (!kept.some(({ id, mailboxId }) => id === one.id && mailboxId === one.mailboxId)) keys.set(keyOf(messageId), [...kept, one]);
}

/** A refusal of the method itself (RFC 8620 §3.6.2), as against a request that did not come through. */
class JmapMethodError extends Error {
  override name = 'JmapMethodError';
  readonly type: string;
  constructor(method: string, type: string, description?: string) {
    super(`JMAP ${method} failed: ${type}${description ? ` - ${description}` : ''}`);
    this.type = type;
  }
}

/** A request that got another answer than a good one. */
class JmapHttpError extends Error {
  override name = 'JmapHttpError';
  readonly httpStatus: number;
  constructor(method: string, httpStatus: number, detail: string) {
    super(`JMAP ${method} failed: HTTP ${httpStatus} - ${detail}`);
    this.httpStatus = httpStatus;
  }
}

/**
 * Whether it can be another answer in a moment: the server is out of order or was asked too much, or the question did
 * not reach it. Not a method that it does not have, nor a request that it refuses, as where the sign-in has ended. A 404 is
 * of what stands in front of a server that starts again: a moment before it was there.
 */
function passes(err: unknown): boolean {
  if (err instanceof JmapMethodError) return /^(?:server|rateLimit)/.test(err.type);
  return !(err instanceof JmapHttpError) || err.httpStatus >= 500 || [404, 408, 429].includes(err.httpStatus);
}
const inWords = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** Where the questions about what came in fail for this long on end, this server does not answer them. Until then each is asked again. */
const LOOKS_FAIL_FOR_MS = 60_000;
const ASKED_AGAIN_AFTER_MS = 2_000;
const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, ASKED_AGAIN_AFTER_MS));

/**
 * JMAP Mailbox object.
 *
 * `parentId` is RFC 8621's ONLY expression of hierarchy — there is no path
 * property in JMAP at all, which is why `targetSegments` below has to define
 * the mapping from our path strings to a tree. `null` means the mailbox sits at
 * the account root; servers vary between `null` and omitting it, so read both.
 * Matching is by name-within-parent (see `matchChild`).
 */
interface Mailbox {
  id: string;
  name: string;
  parentId?: string | null;
  role?: string;
  /** How many letters it holds, as it was read. */
  totalEmails?: number;
}

/** What is asked of each mailbox: the five above, by the names RFC 8621 §2 gives them. */
const MAILBOX_PROPERTIES = ['id', 'name', 'parentId', 'role', 'totalEmails'];

/**
 * JMAP Mailbox set response type.
 */
interface MailboxSetResponse {
  type: string;
  accountId: string;
  created?: Record<string, { id: string }>;
  notCreated?: Record<string, { type: string; description: string }>;
}

/**
 * JMAP Email/import response type.
 */
interface EmailImportResponse {
  type: string;
  accountId: string;
  created?: Record<string, { id: string; blobId: string }>;
  /**
   * `existingId` rides along on an `alreadyExists` SetError, naming the message
   * the server already had. Optional here because it could not be confirmed
   * against the spec from this environment (rfc-editor.org and
   * datatracker.ietf.org are both blocked by egress policy) and servers vary —
   * `upsertEmail` falls back to asking rather than assuming it is present.
   */
  notCreated?: Record<string, { type: string; description: string; existingId?: string }>;
}

/**
 * JMAP Email/query response type.
 */
interface EmailQueryResponse {
  type: string;
  accountId: string;
  ids: string[];
  total: number;
  queryState?: string;
}

/**
 * JMAP Email/get response type.
 */
interface EmailGetResponse {
  type: string;
  accountId: string;
  /** The state of the account's messages as a whole (RFC 8620 §5.1). */
  state?: string;
  list: Array<{
    id: string;
    mailboxIds: Record<string, boolean>;
    headers?: Record<string, string>;
    [key: string]: unknown;
  }>;
  notFound?: string[];
}

/**
 * JMAP Email/changes response type (RFC 8620 §5.2).
 */
interface EmailChangesResponse {
  newState?: string;
  hasMoreChanges?: boolean;
  created?: string[];
  destroyed?: string[];
}

/**
 * Configuration for JMAP connection.
 */
export interface JmapTargetConfig {
  baseUrl: string;
  username: string;
  password: string;
  /** Optional well-known discovery path (default: /.well-known/jmap) */
  wellKnownPath?: string;
  /** The most messages it keeps a list of: an account with more is not listed, and its days are (default: `SNAPSHOT_MAX_ENTRIES`). */
  listsUpTo?: number;
}

/**
 * Special-use role mapping from our internal type to JMAP roles.
 */
/** What a server says of a folder that another place would get as well (RFC 8620 §5.3). */
const NOT_FOR_ITS_PLACE = /"type":"(overQuota|rateLimit)"/;

const SPECIAL_USE_ROLE_MAP: Record<
  string,
  "inbox" | "sent" | "drafts" | "archive" | "junk" | "trash" | undefined
> = {
  inbox: "inbox",
  sent: "sent",
  drafts: "drafts",
  archive: "archive",
  junk: "junk",
  trash: "trash",
  normal: undefined,
};

/**
 * JMAP session type from jmap-jam.
 */
interface JmapSession {
  accounts?: Record<string, {
    id?: string;
    name?: string;
    email?: string;
    isPrimary?: boolean;
    accountCapabilities?: Record<string, unknown>;
  }>;
  primaryAccounts?: Record<string, string>;
  /** The server's capabilities: `urn:ietf:params:jmap:quota` among them when it keeps quotas. */
  capabilities?: Record<string, unknown>;
  apiUrl?: string;
  uploadUrl?: string;
  /**
   * RFC 8620 §2 URI template for blob download, with `{accountId}`, `{blobId}`,
   * `{type}` and `{name}` variables. The PATH SHAPE is server-specific and
   * cannot be guessed — Stalwart's carries a trailing `/{name}` segment that a
   * hand-built `/download/{accountId}/{blobId}` omits, which 404s.
   */
  downloadUrl?: string;
}

/**
 * Whether an account the JMAP server lists is the configured address's own, by EXACT rules
 * (an outside, read-only check of 2026-12-01, RSK-01 F7): its `email` or its
 * `name` is the whole address, in any case, or its `name` is the address's
 * whole local part, which is how Stalwart names an account. Never a substring:
 * `shared` is no name for `target-shared@…`. The pick and the check after it
 * both ask this, so the check can catch what the pick got wrong.
 */
function namesTheLogin(account: { readonly name?: string; readonly email?: string }, address: string): boolean {
  const wanted = address.toLowerCase();
  if (wanted === '') return false;
  const at = wanted.lastIndexOf('@');
  const localPart = at > 0 ? wanted.slice(0, at) : wanted;
  const email = account.email?.toLowerCase();
  const name = account.name?.toLowerCase();
  return email === wanted || name === wanted || (name !== undefined && name !== '' && name === localPart);
}

/**
 * JMAP target writer implementation.
 */
export class JmapTargetWriter implements TargetWriter, TargetReindexer, LooksBeforeItRemoves, TargetPlaces {
  readonly looksBeforeItRemoves = true as const;
  /** Who is told of each mailbox that this writer makes (`tellWhatYouMake`). */
  private told: ((made: PlaceMade) => Promise<void>) | undefined;
  private readonly config: JmapTargetConfig;
  private client: JamClient | null = null;
  private accountId: string | null = null;
  private apiUrl: string | null = null;
  private authHeader: string | null = null;
  /** The session's `downloadUrl` template, if it advertised one. */
  private downloadUrlTemplate: string | null = null;
  private connectPromise: Promise<void> | null = null;
  /** Whether the session lists `urn:ietf:params:jmap:quota` (workplan 0171 T9). */
  private quotaAnnounced = false;
  /**
   * Message-ID -> target email id for what the account already held, built once
   * and kept current as we write, and by what others put there. See `keptMail()`.
   *
   * Held as a PROMISE so concurrent items coalesce onto one enumeration instead
   * of racing to build it N times. `all: false` inside the promise means "could
   * not be built" — never "the account is empty".
   */
  private keySnapshot: Promise<KeptMail> | null = null;
  /** What `Email/changes` is asked from. Undefined where this server cannot say what changed. */
  private mailState: string | undefined;
  /** Whether one of our letters lies in the bin because its migration started over (`someStartedOver`). */
  private startedOver: Promise<boolean> | undefined;
  /** The messages this writer put there since: the server names them too, and they are known. */
  private readonly ours = new Set<string>();
  /** When the server was last asked what came in, and said it. And since when it has not, where it does not. */
  private lookedAt = 0;
  private looksFailSince: number | undefined;
  private failedAt = 0;
  /** Of an account that is not listed: what arrived on each day that was asked for, by the day's number (`arrivedAbout`). */
  private readonly days = new Map<number, { readonly keys: Promise<Map<string, KeptAs[]> | undefined>; holds: number }>();
  /** How many days were read, and how many had been when the server last said what came in. */
  private daysRead = 0;
  private daysLookedAfter = 0;
  /** Whether this server can say what arrived on a day, and the days that it did not say it of for a minute. */
  private saysWhatArrived = true;
  private readonly daysUnknown = new Set<number>();
  /** How many of those came one after the other, and when it last did not say it. */
  private unknownInARow = 0;
  private dayFailedAt = 0;
  /** Whether its search for a header finds what is there, once that was asked (`findsByHeader`). */
  private headersAreFound: boolean | undefined;
  /** The asking itself (`lookAgain`). */
  private look: Promise<void> = Promise.resolve();
  private nextLook: Promise<void> | null = null;
  private listReadTwice = false;
  /** How many messages it keeps in a list. */
  private readonly listsUpTo: number;
  /** This writer, among those that take turns (`inTurn`). */
  private readonly itsName = aNameForAWriter();
  /**
   * The account's mailboxes, read once and kept current as we create. See
   * `allMailboxes()`; `null` means "not read yet", never "the account has none".
   */
  private mailboxes: Mailbox[] | null = null;
  /** The most objects this server gives in one answer, by its session. */
  private mostInOneGet = Number.POSITIVE_INFINITY;

  constructor(config: JmapTargetConfig) {
    this.config = config;
    this.listsUpTo = config.listsUpTo ?? SNAPSHOT_MAX_ENTRIES;
  }

  /**
   * Lazily establish the JMAP session on first use (single-flight). The `TargetWriter`
   * interface has no `connect()`, and the sync path (`runShadowPass`/`runDomainSync`) never
   * calls the concrete `connect()` — so, like `ImapSource` which self-connects on every
   * `listFolders`/`listSince`, this writer must self-connect. Without it every write threw
   * "Not connected to JMAP server" in the real (non-test) path. Concurrent callers share one
   * in-flight connect; a failed connect is not cached, so the next call retries.
   */
  private async ensureConnected(): Promise<void> {
    if (this.accountId && this.client && this.apiUrl && this.authHeader) return;
    if (!this.connectPromise) {
      this.connectPromise = this.connect().catch((err) => {
        this.connectPromise = null;
        throw err;
      });
    }
    await this.connectPromise;
  }

  /**
   * Connect to the JMAP server and discover the session.
   */
  async connect(): Promise<void> {
    // Use basic auth - JMAP typically uses bearer tokens
    this.authHeader = `Basic ${Buffer.from(`${this.config.username}:${this.config.password}`).toString("base64")}`;

    const sessionUrl = `${this.config.baseUrl}${this.config.wellKnownPath || "/.well-known/jmap"}`;

    // Load the session directly
    // `loadJmapSession`, NOT `JamClient.loadSession`. That helper never checks
    // `response.ok`, so a 401 carrying a JSON body resolves as a session with no
    // accounts — and the guard below then blames account resolution for what was
    // only ever a rejected credential. No data was ever at risk (the guard does
    // its job); the DIAGNOSIS was wrong, which costs the reader time exactly
    // when a connection is broken. See `jmap-session.ts`.
    const session = await loadJmapSession(sessionUrl, this.authHeader) as JmapSession;
    
    // Use the base URL + /jmap as the API URL
    // Stalwart's JMAP API is typically at /jmap endpoint
    this.apiUrl = this.config.baseUrl.endsWith('/')
      ? `${this.config.baseUrl}jmap`
      : `${this.config.baseUrl}/jmap`;

    // Keep the session's download template. Its PATH is server-specific and we
    // cannot invent it; its HOST is unreliable on Stalwart (same reason
    // uploadBlob ignores `uploadUrl`), so `blobDownloadUrl` below keeps the
    // path and re-bases it on the origin we know works.
    this.downloadUrlTemplate = typeof session.downloadUrl === 'string' ? session.downloadUrl : null;

    // CRITICAL: Resolve accountId by matching the configured target email against session accounts
    // NEVER take the first account blindly - this caused emails to be written to the wrong account
    //
    // AND NEVER BY A SUBSTRING (an outside, read-only check of 2026-12-01,
    // RSK-01 F7). The match was `username.includes(name + '@')`, and the first
    // account in the server's order that passed it won: `shared` passes for
    // `target-shared@…`. A server listing such an account before the login's
    // own had the whole mailbox written into it, and the check below repeated
    // the same test (F24), so it passed. The rules are now `namesTheLogin`'s,
    // and the login's own mail account (the server's `primaryAccounts` for
    // mail) wins among the accounts they name. When they name only others, this
    // refuses: an account that shares the address's local part and is not
    // this login's own is somebody else's.
    let resolvedAccountId: string | null = null;
    const mailPrimary = session.primaryAccounts?.['urn:ietf:params:jmap:mail'] || undefined;
    const named = Object.entries(session.accounts ?? {})
      .filter(([, accountInfo]) => namesTheLogin(accountInfo, this.config.username))
      .map(([accountId]) => accountId);

    if (mailPrimary !== undefined && named.includes(mailPrimary)) {
      resolvedAccountId = mailPrimary;
    } else if (named.length > 0) {
      if (mailPrimary !== undefined || named.length > 1) {
        throw new Error(
          `Account mismatch: configured target is '${this.config.username}', and the JMAP server ` +
            `names it by account ${named.map((id) => `'${id}'`).join(', ')}, which ` +
            (mailPrimary !== undefined
              ? `is not this login's own mail account ('${mailPrimary}')`
              : 'is more than one, with no primary mail account to choose between them') +
            '. This is a critical safety check to prevent writing emails to the wrong account.',
        );
      }
      resolvedAccountId = named[0]!;
    } else if (mailPrimary !== undefined) {
      // If no match found, try primaryAccounts as fallback; checked below.
      resolvedAccountId = mailPrimary;
    }

    // HARD FAIL if we couldn't resolve an accountId
    if (!resolvedAccountId) {
      throw new Error(
        `Failed to resolve accountId for target account '${this.config.username}'. ` +
        `JMAP session has ${session.accounts ? Object.keys(session.accounts).length : 0} accounts. ` +
        `This is a critical error - refusing to proceed without a valid accountId to prevent ` +
        `writing emails to the wrong account.`
      );
    }
    
    // Verify the resolved account matches expected target, by the same exact
    // rules as the pick above (F24): a substring here could not catch one there.
    const resolvedAccountInfo = session.accounts?.[resolvedAccountId];
    if (resolvedAccountInfo) {
      const resolvedEmail = resolvedAccountInfo.email || resolvedAccountInfo.name;

      // Hard fail if the resolved account doesn't match the configured target
      if (!namesTheLogin(resolvedAccountInfo, this.config.username)) {
        throw new Error(
          `Account mismatch: configured target is '${this.config.username}' but resolved account ` +
          `'${resolvedAccountId}' has email/name '${resolvedEmail}'. This is a critical safety check ` +
          `to prevent writing emails to the wrong account.`
        );
      }
    }
    
    this.accountId = resolvedAccountId;
    this.mostInOneGet = mostInOneGet(session);
    // Quotas: listed on the session, or on the account (RFC 9425 §2).
    this.quotaAnnounced = jmapQuotaAnnounced(session, resolvedAccountId);
    
    // Create the client with the session
    this.client = new JamClient({
      bearerToken: this.authHeader,
      sessionUrl,
    });
  }

  /**
   * `fetch`, but a target that answers "too many requests" gets waited out
   * instead of turning into a failed item.
   *
   * Every JMAP call here went straight to `fetch` with no throttle handling at
   * all. A ~500-message run at concurrency 8 found the consequence: Stalwart
   * answered 429 to blob uploads and to the `Email/query` existence lookup, and
   * because the lookup is deliberately not allowed to fall back to "not
   * present" (that would append a duplicate -- hard rule 1), eight messages
   * failed outright. A 429 is the server asking for a pause, not an error; the
   * only correct response is to pause.
   *
   * The waiting itself lives in `http-rate-limit.ts`, shared with the session
   * loader -- see that file for why a server's `Retry-After` is treated as an
   * upper bound on urgency rather than as a sleep instruction.
   */
  private async fetchWithRateLimitRetry(url: string, init: RequestInit): Promise<Response> {
    return fetchWithRateLimitRetry(url, init, 'jmap');
  }

  /**
   * Make a JMAP API request using the stored apiUrl.
   */
  private async apiRequest<T>(method: string, args: Record<string, unknown>): Promise<T> {
    if (!this.apiUrl || !this.authHeader) {
      throw new Error("Not connected to JMAP server");
    }

    const response = await this.fetchWithRateLimitRetry(this.apiUrl, {
      method: 'POST',
      headers: {
        'Authorization': this.authHeader,
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        using: ['urn:ietf:params:jmap:core', 'urn:ietf:params:jmap:mail'],
        methodCalls: [[method, args, 'c1']],
      }),
    });

    if (!response.ok) {
      // Read as text first. A gateway, a proxy or a rate limiter answers with
      // HTML or plain text, and `response.json()` then threw a parse error that
      // said nothing about the status the server actually returned — the real
      // failure replaced by a misleading one (hard rule 9).
      const body = await response.text().catch(() => '');
      let detail = body.slice(0, 500);
      try {
        const parsed = JSON.parse(body) as { type?: string; detail?: string; description?: string };
        detail = `${parsed.type ?? 'unknown'} - ${parsed.description ?? parsed.detail ?? 'no description'}`;
      } catch {
        // Not JSON; the truncated body is the best description available.
      }
      throw new JmapHttpError(method, response.status, detail);
    }

    const result = await response.json() as { methodResponses?: Array<unknown[]> };
    const firstResponse = result.methodResponses?.[0];
    if (!firstResponse || !Array.isArray(firstResponse) || firstResponse.length < 2) {
      throw new Error('Invalid JMAP response format');
    }

    // A method-level error comes back as ["error", {type, description}, callId]
    // inside methodResponses, with HTTP 200 (RFC 8620 §3.6.2). Returning
    // `firstResponse[1]` blindly handed that error object back AS IF it were the
    // result — so an Email/query that the server rejected produced
    // `{ ids: undefined }`, listEntries yielded nothing, and verification read
    // the target as EMPTY. A silently empty target is reported as total data
    // loss, which is the worst possible way to fail (hard rule 9).
    if (firstResponse[0] === 'error') {
      const err = firstResponse[1] as { type?: string; description?: string };
      throw new JmapMethodError(method, err?.type ?? 'unknown', err?.description);
    }

    return firstResponse[1] as T;
  }

  /**
   * Upload a blob (email message) to the JMAP server.
   */
  private async uploadBlob(accountId: string, blob: Blob): Promise<{ blobId: string }> {
    if (!this.apiUrl || !this.authHeader) {
      throw new Error("Not connected to JMAP server");
    }

    // Stalwart often returns an incorrect uploadUrl (e.g. https://localhost), so we
    // construct the upload endpoint from the resolved apiUrl instead. The session's
    // own uploadUrl is therefore never used — don't pay for a loadSession round-trip
    // per blob just to discard the result.
    const uploadUrl = `${this.apiUrl}/upload/${accountId}`;

    const response = await this.fetchWithRateLimitRetry(uploadUrl, {
      method: 'POST',
      headers: {
        'Authorization': this.authHeader,
        'Content-Type': 'message/rfc822',
      },
      body: blob,
    });

    if (!response.ok) {
      const error = await response.text().catch(() => '');
      log.error(`[jmap-target] Blob upload failed: HTTP ${response.status}`, error);
      throw new Error(`Blob upload failed: HTTP ${response.status} - ${error.slice(0, 500)}`);
    }

    const result = await response.json() as { blobId: string };
    return result;
  }

  /**
   * Ensure a mailbox exists, creating it and any missing ancestors.
   * Returns the mailbox ID.
   *
   * **A ROLE is matched before a NAME, because a role is unique per account and
   * a name is not.** RFC 8621 §2 allows at most one mailbox per role, and
   * Stalwart enforces it: a source "Sent" written into an account that already
   * holds "Sent Items" with `role: "sent"` earned
   * `invalidProperties … "A mailbox with role 'sent' already exists."`, which
   * threw out of `ensureMailbox` and took the whole email domain down with it
   * (observed live, Soverin → Stalwart, after 2 messages). The name lookup
   * could never have found it — the roles carry the SAME meaning under
   * different words, and the words are the server's, sometimes localised.
   *
   * **But only for a folder that lands at the account ROOT.** A role is the
   * account's one Sent; a folder nested under a prefix is a folder that happens
   * to be called Sent, and asking for the role there is asking for the
   * collision above. See `targetSegments`.
   *
   * **At its place in the old account, where the source said it** (`MailFolder.place`,
   * 0092 T7). Until 2026-12-31 a folder of a server that separates with a dot was
   * made as one, called `INBOX.Werk.2024`. One that an earlier pass made so stays the
   * one in use, or the next pass would start a second folder beside it.
   *
   * **What lies in a folder with a role goes with it** (`MailFolder.underRole`, 0092
   * T10): *2019* in *Archief* into this account's own archive, whatever that is called.
   * The mail of *Archief* went there by the role, and *2019* into a second *Archief*
   * beside it. By its own names it still goes where one by those names is there, or
   * others beside it, or where the server takes no folder in its own (`mayCreateChild`).
   * Not into the bin or the junk, which a server empties by itself.
   *
   * **Where the server refuses one**, it is asked for by its own names and without a
   * role, and else as one folder by the path it had: Gmail's sent mail at a server that
   * has no such mailbox and lets no client make one.
   */
  async ensureMailbox(folder: MailFolder): Promise<string> {
    await this.ensureConnected();
    const ways = await this.waysTo(folder);
    let refusal: unknown;
    for (const [names, atTheTop] of ways) {
      try {
        return await this.ensureTree(names, atTheTop);
      } catch (err) {
        if (!isAboutOneFolder(err) || NOT_FOR_ITS_PLACE.test((err as Error).message)) throw err;
        refusal ??= err;
      }
    }
    throw refusal;
  }

  /** Where a folder goes, name by name from the top and by which role there, and the other ways for where the server refuses that one. Makes nothing. */
  private async waysTo(folder: MailFolder): Promise<Array<[names: ReadonlyArray<string>, atTheTop: string | undefined]>> {
    const byItsPath = targetSegments(folder);
    const place = (folder.place ?? []).map((name) => name.trim()).filter((name) => name !== '');
    const segments = place.length > 0 && (await this.find(byItsPath)) === undefined ? place : byItsPath;
    const role = segments.length === 1 ? SPECIAL_USE_ROLE_MAP[folder.specialUse] : await this.roleAround(segments, folder.underRole);
    const ways: Array<[names: ReadonlyArray<string>, atTheTop: string | undefined]> = [[segments, role]];
    if (role !== undefined) ways.push([segments, undefined]);
    if (byItsPath.join('/') !== segments.join('/')) ways.push([byItsPath, undefined]);
    return ways;
  }

  /** The role of the mailbox that a folder in one goes into, or undefined where it goes by its own names. */
  private async roleAround(segments: ReadonlyArray<string>, underRole: MailFolder['underRole']): Promise<string | undefined> {
    if (underRole === undefined || underRole === 'trash' || underRole === 'junk') return undefined;
    const role = SPECIAL_USE_ROLE_MAP[underRole];
    const byItsNames = await this.find(segments);
    const home = (await this.allMailboxes()).find((m) => m.role?.toLowerCase() === role);
    const inIt = home === undefined ? undefined : await this.find(segments.slice(1), home.id);
    if (byItsNames !== undefined && (inIt === undefined || byItsNames.totalEmails !== 0)) return undefined;
    if (inIt !== undefined) return role;
    // One by the old name with no folder in it is nobody's reason to stand there: its
    // own mail goes by the role, and an attempt that was refused may have left it.
    const mailboxes = await this.allMailboxes();
    const byItsName = matchChild(mailboxes, segments[0]!, null);
    return byItsName !== undefined && mailboxes.some((m) => m.parentId === byItsName.id) ? undefined : role;
  }

  /**
   * Walk the tree top-down, adopting what is there and creating what is not. A role
   * belongs to a mailbox at the root, and to nothing else.
   */
  private async ensureTree(segments: ReadonlyArray<string>, roleAtTheTop: string | undefined): Promise<string> {
    // `parentId` stays null until the first level is settled, which is how a
    // root mailbox is expressed in JMAP.
    let parentId: string | null = null;
    let id = '';
    for (const [index, name] of segments.entries()) {
      id = await this.ensureOneLevel(name, parentId, index === 0 ? roleAtTheTop : undefined);
      parentId = id;
    }
    return id;
  }

  /** The mailbox of this folder, name by name from the top, or from the mailbox `within`. Makes nothing. */
  private async find(segments: ReadonlyArray<string>, within: string | null = null): Promise<Mailbox | undefined> {
    const mailboxes = await this.allMailboxes();
    let there: Mailbox | undefined;
    for (const name of segments) {
      there = matchChild(mailboxes, name, there?.id ?? within);
      if (!there) return undefined;
    }
    return there;
  }

  /**
   * One level of the tree: the mailbox called `name` under `parentId`, created
   * if it is not there.
   */
  private async ensureOneLevel(
    name: string,
    parentId: string | null,
    role: string | undefined,
  ): Promise<string> {
    const mailboxes = await this.allMailboxes();

    if (role) {
      const byRole = mailboxes.find((m) => m.role?.toLowerCase() === role.toLowerCase());
      if (byRole) return byRole.id;
    }
    const existing = matchChild(mailboxes, name, parentId, role);
    if (existing) return existing.id;

    return await this.createMailbox(name, parentId, role);
  }

  /**
   * Every mailbox in the account, read once per writer and kept current as we
   * create.
   *
   * `ids: null` rather than a `Mailbox/query` name filter, for the reason
   * `trashMailboxId` already gives: the filter is a CONTAINS match over a name
   * the server chooses and may localise, so it answers "Sent Items" for "Sent"
   * and nothing for "Verzonden". Reading them all is one round trip and the
   * only way to see `role` and `parentId` at all. An account with more folders
   * than the server gives in one answer takes a few more (`jmap-list-all.ts`,
   * 2026-12-24; not at Stalwart, which holds some 250 folders in an account and
   * gives 500 objects at once): a folder past the end would be made again,
   * and refused for being there, and a bin past it would not be found, so that a
   * removal destroyed what it should have put there.
   *
   * Cached because `ensureMailbox` runs per folder and now walks a level at a
   * time, and the previous shape paid a query AND a get for each. A cache can
   * go stale against another client creating a mailbox underneath us; that
   * costs nothing, because `createMailbox` re-reads on either collision the
   * server can report.
   */
  private async allMailboxes(refresh = false, orThrow?: 'or throw'): Promise<Mailbox[]> {
    if (!refresh && this.mailboxes) return this.mailboxes;
    const list = await listAll<Mailbox>(
      (method, args) => this.apiRequest(method, args),
      'Mailbox',
      { accountId: this.accountId!, mostInOneGet: this.mostInOneGet },
      MAILBOX_PROPERTIES,
      orThrow,
    );
    this.mailboxes = [...list];
    return this.mailboxes;
  }

  /**
   * Create one mailbox under `parentId`.
   *
   * `parentId` is sent explicitly, `null` included: omitting it entirely is not
   * the same request, and a server is entitled to read the absence as "no
   * opinion" rather than "at the root".
   */
  private async createMailbox(
    name: string,
    parentId: string | null,
    role?: string,
  ): Promise<string> {
    const mailboxSetResponse = await this.apiRequest<MailboxSetResponse>('Mailbox/set', {
      accountId: this.accountId!,
      create: {
        "0": {
          name,
          parentId,
          role,
          sortOrder: 0,
          // Thunderbird, and others, show only the folders somebody is subscribed to.
          // A server SHOULD take a new one as such (RFC 8621 §2), and need not.
          isSubscribed: true,
        },
      },
    });

    
    const mailboxResponse = mailboxSetResponse as {
      created?: Record<string, { id: string }>;
      // The words are optional (RFC 8620 §5.3): a server may refuse with a type alone.
      notCreated?: Record<string, { type: string; description?: string | null }>;
    };
    // `created["0"].id` — the SERVER's id, keyed by the creation id we sent.
    // This read was `Object.keys(created)[0]`, which is the creation id: every
    // mailbox this function made came back as the literal string "0", and the
    // very next thing the caller does with it is `mailboxIds: { [id]: true }`
    // on an Email/import. Adopted mailboxes were fine (they return a real id),
    // which is why it survived: nothing had successfully CREATED one on a live
    // server. `Email/import` four hundred lines below already reads its own
    // `created["0"]?.id` correctly (RFC 8620 §5.3).
    const createdId = (mailboxResponse.created ?? {})["0"]?.id;
    
    if (!createdId) {
      // Check if it already exists
      const notCreated = mailboxResponse.notCreated || {};
      if (Object.keys(notCreated).length > 0) {
        const errors = Object.values(notCreated);
        if (errors.length > 0 && errors[0]?.type === 'alreadyExists') {
          // Extract existingId from the description - format: "existingId: \"a\""
          const match = errors[0].description?.match(/existingId:\s*"([^"]+)"/);
          if (match && match[1]) {
            return match[1];
          }
          // What used to stand here was a second regex, `/'([a-z0-9]+)'/i`,
          // described as "try to find the ID in the description". It finds the
          // first quoted word, which in `Mailbox 'Sent' already exists` is the
          // NAME — returned as a mailbox id, and then written into
          // `mailboxIds` by the caller. Guessing an identifier out of a
          // sentence a server is free to reword is not a fallback; the
          // re-read below asks the server instead, and answers with an id it
          // actually gave us.
        }
        // The mailbox we asked for exists under another NAME holding the role
        // we asked for, or under this same parent already. The cache we decided
        // from is a pass old — or another client created it — so re-read and
        // adopt. Two servers word this differently and neither names an id, so
        // the recovery is a fresh read rather than a parse of the sentence.
        const conflict = errors.find(
          (e) => e?.type === 'invalidProperties' || e?.type === 'alreadyExists',
        );
        if (conflict) {
          const fresh = await this.allMailboxes(true);
          const adopted =
            (role
              ? fresh.find((m) => m.role?.toLowerCase() === role.toLowerCase())
              : undefined) ?? matchChild(fresh, name, parentId, role);
          if (adopted) {
            log.info(
              `[jmap-target] adopting existing mailbox ${inTheLog(adopted.name)}` +
                (adopted.role ? ` (role ${adopted.role})` : '') +
                ` rather than creating ${inTheLog(name)}: ` +
                withoutNames(conflict.description ?? conflict.type, [adopted.name, name]),
            );
            return adopted.id;
          }
        }
      }
      log.error(
        `[jmap-target] folder ${inTheLog(name)} not created, notCreated:`,
        withoutNames(String(JSON.stringify(mailboxResponse.notCreated)), [name]),
      );
      const refused = new Error("Failed to create mailbox: " + JSON.stringify(mailboxResponse.notCreated));
      throw mailboxResponse.notCreated ? wouldNotMakeIt(refused, [name]) : refused;
    }

    // Keep the cache current so the next folder in this pass does not re-read,
    // and so the next LEVEL of this same path can find the parent we just made.
    // A server that assigned something other than what we asked for is
    // corrected by the refresh a collision forces.
    if (this.mailboxes) {
      this.mailboxes = [
        ...this.mailboxes,
        { id: createdId, name, parentId, ...(role ? { role } : {}), totalEmails: 0 },
      ];
    }
    // The one way out of here with a mailbox that the server made for us. One that was there already, by any of its words for that, left above.
    await this.told?.({ targetId: createdId, name, depth: this.depthOf(parentId) });

    return createdId;
  }

  tellWhatYouMake(tell: (made: PlaceMade) => Promise<void>): void {
    this.told = tell;
  }

  /** In how many mailboxes one lies whose parent this is. */
  private depthOf(parentId: string | null | undefined): number {
    const above = new Set<string>();
    for (let at = parentId ?? null; at !== null && !above.has(at); ) {
      above.add(at);
      at = (this.mailboxes ?? []).find(({ id }) => id === at)?.parentId ?? null;
    }
    return above.size;
  }

  /**
   * Remove a mailbox while it is empty (`TargetPlaces`, workplan 0190). Never one with a role: that is the account's own. What is in it is asked right
   * before, and the server is told to remove no letter with it (RFC 8621 §2.5), though that is what it would do without the word. One that has a
   * mailbox in it it refuses by itself.
   *
   * ONLY THE ONE THAT WAS WRITTEN DOWN (2027-01-02). In an account that was set up anew an id from the books can be that of a mailbox that its owner made. So where it
   * has another name than ours had, it stays.
   */
  async removePlace(targetId: string, options?: Parameters<TargetPlaces['removePlace']>[1]): Promise<PlaceRemoval> {
    assertAPlace(targetId, 'this mailbox');
    await this.ensureConnected();
    const mailboxes = await this.allMailboxes(true, 'or throw');
    const its = mailboxes.find(({ id }) => id === targetId);
    if (its === undefined) return { stays: 'gone' };
    if (its.role) return { stays: 'the_accounts_own' };
    if (hasAnotherName(its.name, options?.was?.name)) return { stays: 'another_one' };
    if (typeof its.totalEmails !== 'number') throw new Error(`The target did not say how many messages mailbox ${targetId} has, so it was not removed.`);
    const inIt = mailboxes.filter(({ parentId }) => parentId === targetId).map(({ id }) => id);
    if (its.totalEmails > 0) return { stays: 'not_empty' };
    if (inIt.length > 0) return { stays: 'not_empty', onlyPlaces: inIt };
    if (options?.onlyLook) return { removed: 'deleted' };

    let response: { destroyed?: ReadonlyArray<string> | null; notDestroyed?: Record<string, { type: string; description?: string | null }> | null };
    try {
      response = await this.apiRequest('Mailbox/set', { accountId: this.accountId, destroy: [targetId], onDestroyRemoveEmails: false });
    } catch (err) {
      // It does not know the word that it is to be held to.
      if (err instanceof JmapMethodError && err.type === 'invalidArguments') return { stays: 'refused' };
      throw err;
    }
    const why = response.notDestroyed?.[targetId]?.type;
    if (why === undefined && !response.destroyed?.includes(targetId)) throw new Error(`JMAP Mailbox/set did not confirm that mailbox ${targetId} is gone.`);
    this.mailboxes = null;
    if (why === undefined) return { removed: 'deleted' };
    return { stays: why === 'notFound' ? 'gone' : why === 'mailboxHasEmail' || why === 'mailboxHasChild' ? 'not_empty' : 'refused' };
  }

  /**
   * The mailbox that a folder's mail went to, and those that it lies in. By the ways of `ensureMailbox`, and each that is there whole counts: a role that
   * the server took on later can have its mail of before in the one that goes by the name.
   */
  async placesOf(folder: { readonly path: string; readonly name?: string }, homes: ReadonlyArray<string> = []): Promise<ReadonlyArray<PlaceMade>> {
    await this.ensureConnected();
    const mailboxes = await this.allMailboxes(true, 'or throw');
    const from = (leaf: Mailbox | undefined): Mailbox[] => {
      const chain: Mailbox[] = [];
      for (let at = leaf; at !== undefined && !chain.includes(at); ) {
        chain.unshift(at);
        const { parentId } = at;
        at = mailboxes.find(({ id }) => id === parentId);
      }
      return chain;
    };
    const its = mailboxes.filter(({ id }) => homes.includes(id));
    if (its.length === 0) {
      const { whole, partly } = await this.whereItsMailWent(folder);
      its.push(...(whole.length === 0 && partly !== undefined ? [partly] : whole));
    }
    const places = new Map(its.flatMap(from).map((one) => [one.id, one]));
    return [...places.values()]
      .map(({ id, name, parentId }) => ({ targetId: id, name, depth: this.depthOf(parentId) }))
      .sort((a, b) => a.depth - b.depth);
  }

  /**
   * The mailboxes that a folder's mail can have been put in, by the ways of `ensureMailbox`, as far as they are there: each that is there whole. Where none
   * is, `partly` is as far as the first way comes that leads anywhere. Makes nothing.
   */
  private async whereItsMailWent(folder: { readonly path: string; readonly name?: string }): Promise<{ readonly whole: Mailbox[]; readonly partly: Mailbox | undefined }> {
    const mailboxes = await this.allMailboxes();
    const whole: Mailbox[] = [];
    let partly: Mailbox | undefined;
    for (const [names, atTheTop] of await this.waysTo({ specialUse: 'normal', ...folder, name: folder.name ?? '' })) {
      let there: Mailbox | undefined;
      for (const [at, name] of names.entries()) {
        const byRole = at === 0 && atTheTop ? mailboxes.find(({ role }) => role?.toLowerCase() === atTheTop) : undefined;
        const next = byRole ?? matchChild(mailboxes, name, there?.id ?? null, at === 0 ? atTheTop : undefined);
        if (next === undefined) break;
        there = next;
        if (at === names.length - 1) whole.push(next);
      }
      partly ??= there;
    }
    return { whole, partly };
  }

  /**
   * What the target account already holds, keyed the way we key it.
   *
   * `upsertEmail` asked the server "is this message already here?" with an
   * `Email/query` PER MESSAGE. That is the same round trip the DAV writers
   * stopped paying, and mail is where it hurts most: the query is a header
   * search across the whole account, so its cost grows with the account. Run
   * #36 measured 119 ms an item at 202 items; run #38 measured 219 ms at 506.
   * The work per item was going UP as the migration progressed.
   *
   * `listEntries` already enumerates exactly this, 100 at a time, and is the
   * same call the ledger reindex and §20 verification use — so reusing it (as
   * opposed to a second enumeration written alongside) is what guarantees the
   * snapshot's keys are the keys everything else compares against.
   *
   * Account-wide, with no mailbox filter, because that is precisely what the
   * per-item probe did: the natural key is unique per MAPPING, not per folder,
   * so a message already filed anywhere on the target must be adopted rather
   * than written a second time (ADR-0020 — even a wiped ledger cannot produce
   * duplicates). Where the account has it more than once, a mail to oneself in
   * *Inbox* and in *Sent*, each folder's is that folder's (0092 T13).
   *
   * Says `all: false`, and never just an empty map, when the account is not
   * enumerated. The difference is the whole ballgame: an empty map reads as
   * "the target holds nothing", which would make us rewrite everything. The
   * caller looks at the days about the message's arrival instead
   * (`arrivedAbout`), and asks the server to search for its header.
   */
  private async keptMail(): Promise<KeptMail> {
    this.keySnapshot ??= this.buildKeySnapshot();
    return this.keySnapshot;
  }

  private async buildKeySnapshot(): Promise<KeptMail> {
    const keys = new Map<string, KeptAs[]>();
    const notAll = (): KeptMail => {
      keys.clear();
      return { keys, all: false };
    };
    const most = this.listsUpTo;
    const tooMany = (): KeptMail => {
      log.info(`[jmap] target holds more than ${most} messages; it is not enumerated, and each message is looked for on the days about its arrival`);
      return notAll();
    };
    // Asked before the list is read: what comes in between the two has changed since.
    const asked = Date.now();
    this.mailState = await this.stateOfTheMail();
    this.lookedAt = asked;
    this.ours.clear();
    try {
      if ((await this.holds(most)) === 'more') return tooMany();
      // With what lies in the bin since a migration started over: whether that counts is asked of each message as it is written (`upsertEmail`).
      for await (const entry of this.listed(undefined)) {
        remember({ keys }, entry.naturalKey, { id: entry.targetId, mailboxId: entry.mailboxId, sentAt: entry.sentAt });
        if (keys.size > most) return tooMany();
      }
      return { keys, all: true };
    } catch (err) {
      // Say why. A silent fallback here looks identical to a fast target and
      // would hide a real problem behind nothing but a slower run (hard rule 9).
      const message = err instanceof Error ? err.message : String(err);
      log.warn(
        `[jmap] could not enumerate the target account (${message}); ` +
          `each message is looked for on the days about its arrival`,
      );
      return notAll();
    }
  }

  /**
   * Whether the account holds more messages than this, known beforehand: reading fifty thousand entries to throw them away took
   * a minute of every pass. Its mailboxes say it, and a message that is in three of them counts three times there. So
   * where they say more, the server is asked for the number itself.
   */
  private async holds(most: number): Promise<'more' | 'fewer'> {
    const inMailboxes = (await this.allMailboxes()).reduce((sum, { totalEmails = 0 }) => sum + totalEmails, 0);
    if (inMailboxes <= most) return 'fewer';
    const { total } = await this.apiRequest<EmailQueryResponse>('Email/query', { accountId: this.accountId, calculateTotal: true, limit: 1 });
    return (total ?? inMailboxes) > most ? 'more' : 'fewer';
  }

  /**
   * THE MESSAGES UNDER THIS MESSAGE-ID THAT ARRIVED ABOUT WHEN THIS ONE DID, of an account that is not listed (0092 T42,
   * 2027-01-01).
   *
   * Each message was looked for there by its header (`findByNaturalKey`). A Stalwart as it comes out of the box does not
   * index the headers, and answers such a search with an empty list. So in an account with more than
   * `SNAPSHOT_MAX_ENTRIES` messages nothing was there, ever: a migration that was made anew, a second old account with the
   * same mail, and what the old account forwards were all written once more.
   *
   * When a message arrived is something every server knows (RFC 8621 §4.4.1). A copy of ours has the time of its original
   * (`arrivalTimeOf`), and the same message in another account came seconds or minutes before or after it. So the day it
   * arrived on is read, with the day before and the day after, and what was read does for the other messages of those days.
   * A copy that an early version made has the time of its `Date:` line, which is another day for a message that was
   * brought into the old account once. So those days are read as well.
   *
   * `unsure` where the server did not say it of one of them (`readDay`).
   */
  private async arrivedAbout(messageId: string, { item, rfc822 }: RawMessage): Promise<{ readonly found: ReadonlyArray<KeptAs>; readonly unsure: boolean }> {
    const wanted = new Set<number>();
    for (const at of [arrivalTimeOf({ rfc822, item }), arrivalTimeOf({ rfc822 })]) {
      const day = Math.floor((at?.getTime() ?? NaN) / DAY_MS);
      if (day <= LAST_DAY) for (const one of [day - 1, day, day + 1]) wanted.add(one);
    }
    this.makeRoomFor(wanted);
    const about = await Promise.all([...wanted].map((day) => this.arrivedOn(day)));
    // What came in during this pass is among what was read. What the server says came in is there for its own mailbox
    // alone (`lookAgain`). So no day is gone by before the server was asked that after it was read.
    const read = this.daysRead;
    if (this.daysLookedAfter < read) {
      await this.lookAgain(true);
      this.daysLookedAfter = Math.max(this.daysLookedAfter, read);
    }
    return { found: about.flatMap((keys) => keys?.get(keyOf(messageId)) ?? NONE), unsure: about.includes(undefined) };
  }

  /** The days that are kept hold no more together than the list of an account does. Whichever was asked for longest ago goes first. */
  private makeRoomFor(wanted: ReadonlySet<number>): void {
    let held = 0;
    for (const { holds } of this.days.values()) held += holds;
    for (const [day, { holds }] of this.days) {
      if (held <= this.listsUpTo) return;
      if (wanted.has(day)) continue;
      held -= holds;
      this.days.delete(day);
    }
  }

  private arrivedOn(day: number): Promise<Map<string, KeptAs[]> | undefined> {
    let known = this.days.get(day);
    if (known) {
      this.days.delete(day);
    } else {
      const asked = { keys: this.readDay(day), holds: 0 };
      void asked.keys.then((read) => {
        if (read) asked.holds = read.size;
        else this.days.delete(day);
      });
      known = asked;
    }
    this.days.set(day, known);
    return known.keys;
  }

  /**
   * What arrived on this day. Undefined where the server did not say it for a minute: then nobody knows of that day in this pass.
   * After three such days in a row it says it of none, and is asked once a minute whether it does again. And where it refused
   * the question itself for three, it is asked for each header alone, as every server was before there was this.
   */
  private async readDay(day: number): Promise<Map<string, KeptAs[]> | undefined> {
    // Without the thousandths: a UTCDate has none where they are nothing (RFC 8620 §1.4).
    const time = (ms: number): string => new Date(ms).toISOString().replace('.000Z', 'Z');
    // From a second before it, for a server that takes *after* for later than.
    const filter = { after: time(day * DAY_MS - 1_000), before: time((day + 1) * DAY_MS) };
    // The minute is one in which it did not get further: a full day takes longer than that to read.
    let [furthest, since] = [0, 0];
    for (; this.saysWhatArrived; await pause()) {
      if (this.daysUnknown.has(day) || (this.unknownInARow >= 3 && Date.now() - this.dayFailedAt < LOOKS_FAIL_FOR_MS)) return undefined;
      const keys = new Map<string, KeptAs[]>();
      try {
        for await (const entry of this.listed(filter)) {
          remember({ keys }, entry.naturalKey, { id: entry.targetId, mailboxId: entry.mailboxId, sentAt: entry.sentAt });
          // Somebody filled the account in one go, with a tool that kept no times. What was read of that day does.
          if (keys.size >= this.listsUpTo) break;
        }
        this.unknownInARow = 0;
        this.daysRead += 1;
        return keys;
      } catch (err) {
        this.dayFailedAt = Date.now();
        if (since === 0 || keys.size > furthest) [furthest, since] = [keys.size, this.dayFailedAt];
        if (passes(err) && this.dayFailedAt - since < LOOKS_FAIL_FOR_MS) continue;
        if (this.unknownInARow === 0) {
          log.warn(`[jmap] the target does not say what arrived on a day (${inWords(err)}); a message of then is looked for by its header alone`);
        }
        this.daysUnknown.add(day);
        this.unknownInARow += 1;
        if (err instanceof JmapMethodError && !passes(err) && this.unknownInARow >= 3) this.saysWhatArrived = false;
      }
    }
    return new Map();
  }

  /**
   * Whether the server's search for a header finds a message that is there. A Stalwart that does not index the headers gives an
   * empty list, and then that says nothing of any other. So its oldest message is looked for.
   */
  private async findsByHeader(): Promise<boolean> {
    if (this.headersAreFound === undefined) {
      const { ids } = await this.apiRequest<EmailQueryResponse>('Email/query', { accountId: this.accountId, sort: [{ property: 'receivedAt', isAscending: true }], limit: 1 });
      const { list } = await this.apiRequest<EmailGetResponse>('Email/get', { accountId: this.accountId, ids: ids ?? [], properties: ['id', 'headers'] });
      const messageId = messageIdOf(list?.[0]?.headers);
      this.headersAreFound = messageId !== '' && (await this.findByNaturalKey('', messageId)) !== undefined;
    }
    return this.headersAreFound;
  }

  /** Every list that is kept of the account's messages. */
  private async lists(mail: KeptMail): Promise<ReadonlyArray<Map<string, KeptAs[]>>> {
    const days = await Promise.all([...this.days.values()].map(({ keys }) => keys));
    return [mail.keys, ...days.filter((keys) => keys !== undefined)];
  }

  /** The state of the account's messages now, or undefined where this server does not say one. */
  private async stateOfTheMail(): Promise<string | undefined> {
    let why: string | undefined;
    for (const since = Date.now(); why === undefined; ) {
      try {
        const said = await this.apiRequest<EmailGetResponse>('Email/get', { accountId: this.accountId, ids: [], properties: ['id'] });
        if (typeof said.state === 'string') return said.state;
        why = 'it gives no state';
      } catch (err) {
        // No answer is not "it cannot say": a pass would go on for an hour without looking. So it is waited out here too.
        if (!passes(err) || Date.now() - since >= LOOKS_FAIL_FOR_MS) why = inWords(err);
        else await pause();
      }
    }
    this.cannotSayWhatCameIn(why);
    return undefined;
  }

  private cannotSayWhatCameIn(why: string): void {
    this.mailState = undefined;
    log.warn(`[jmap] the target does not say what came into the account during this pass (${why}); a message that somebody else puts there meanwhile can be copied beside it`);
  }

  /**
   * WHAT OTHERS PUT IN THE ACCOUNT SINCE ITS LIST WAS READ (0092 T38, 2027-01-01).
   *
   * The list is read once a pass, and a pass can take an hour. In that hour a second old account's
   * pass writes here as well, or the old account forwards what comes in, and what they put there was
   * written a second time: a server takes another copy of a message without a word. So before a
   * message is written the server is asked what was created since (`Email/changes`): every time while
   * somebody else of ours writes here, and now and then while nobody does.
   *
   * Whoever comes while an asking is still to go out shares it. One that is under way may have been
   * answered before this message's turn came.
   *
   * NO ANSWER IS NOT "NOTHING CAME IN". Where the server does not answer for a moment and somebody
   * else of ours writes here, the message waits in its turn and the question is asked again, for a
   * minute at most. It failed the message instead, at first: a second of it stopped both passes, by
   * 25 messages that failed in a row. A pass that is alone goes on.
   */
  private async lookAgain(othersWrite: boolean): Promise<void> {
    while (this.mailState !== undefined && (othersWrite || Date.now() - this.lookedAt >= LOOK_AGAIN_AFTER_MS)) {
      this.nextLook ??= this.look.then(() => {
        this.nextLook = null;
        return this.readWhatCameIn();
      });
      const asked = this.nextLook;
      this.look = asked.catch(() => undefined);
      const answered = await asked.then(
        () => true,
        () => false,
      );
      if (answered || !othersWrite) return;
      await pause();
    }
  }

  private async readWhatCameIn(): Promise<void> {
    const mail = await this.keptMail();
    const asked = Date.now();
    const created: string[] = [];
    const destroyed = new Set<string>();
    let state = this.mailState;
    try {
      for (let more = state !== undefined; more; ) {
        const said = await this.apiRequest<EmailChangesResponse>('Email/changes', { accountId: this.accountId, sinceState: state });
        if (typeof said.newState !== 'string' || !Array.isArray(said.created)) return this.cannotSayWhatCameIn('it gave no answer');
        created.push(...said.created);
        for (const id of said.destroyed ?? []) destroyed.add(id);
        more = said.hasMoreChanges === true && said.newState !== state;
        state = said.newState;
      }
      await this.rememberWhatCameIn(mail, created, destroyed);
    } catch (err) {
      // The server no longer knows that state (RFC 8620 §5.2). Then the list is read anew, with a state of now.
      if (err instanceof JmapMethodError && err.type === 'cannotCalculateChanges' && !this.listReadTwice) {
        this.listReadTwice = true;
        this.keySnapshot = null;
        // And what came in since a day was read is not known either.
        this.days.clear();
        await this.keptMail();
        return;
      }
      // For a minute ON END, up to the answer: one that failed a while before this one says nothing of now.
      const now = Date.now();
      if (this.looksFailSince === undefined || asked - this.failedAt > 5 * ASKED_AGAIN_AFTER_MS) this.looksFailSince = asked;
      this.failedAt = now;
      if (!passes(err) || now - this.looksFailSince >= LOOKS_FAIL_FOR_MS) return this.cannotSayWhatCameIn(inWords(err));
      throw err;
    }
    this.looksFailSince = undefined;
    this.mailState = state;
    this.lookedAt = asked;
  }

  private async rememberWhatCameIn(mail: KeptMail, created: ReadonlyArray<string>, destroyed: ReadonlySet<string>): Promise<void> {
    const news = created.filter((id) => !this.ours.has(id) && !destroyed.has(id));
    const lists = await this.lists(mail);
    const AT_ONCE = 100;
    for (let from = 0; from < news.length; from += AT_ONCE) {
      const found = await this.apiRequest<EmailGetResponse>('Email/get', {
        accountId: this.accountId,
        ids: news.slice(from, from + AT_ONCE),
        properties: ['id', 'mailboxIds', 'headers'],
      });
      // No answer is not "nothing came in" (hard rule 9).
      if (found.list === undefined) throw new Error('the server did not show what came into the account');
      for (const email of found.list) {
        const messageId = messageIdOf(email.headers);
        const mailboxId = Object.keys(email.mailboxIds ?? {})[0];
        if (!messageId || !mailboxId) continue;
        // A message can get another id, as a real Stalwart gives one when two conversations turn out to be one. Then it
        // did not come in: it stands for what it stood for.
        const sentAt = sentAtOf(email.headers);
        const before = lists.flatMap((keys) => keys.get(keyOf(messageId)) ?? NONE).find((one) => destroyed.has(one.id) && !sentAtAnotherMoment(one.sentAt, sentAt));
        remember(mail, messageId, { id: email.id, mailboxId, sentAt, ...(before && !before.cameIn ? {} : { cameIn: true }) });
      }
    }
    // What is gone is there no more, and no copy of it is ours to point at.
    for (const keys of destroyed.size > 0 ? lists : []) {
      for (const [messageId, kept] of keys) {
        const left = kept.filter(({ id }) => !destroyed.has(id));
        if (left.length === 0) keys.delete(messageId);
        else if (left.length < kept.length) keys.set(messageId, left);
      }
    }
    for (const id of created) this.ours.delete(id);
  }

  /**
   * Check if an email with the given Message-ID already exists in the account, or in this
   * mailbox alone (`inThisMailbox`; 0092 T13).
   */
  async findByNaturalKey(
    mailboxId: string,
    naturalKey: string,
    options?: {
      readonly inThisMailbox?: boolean;
      readonly sentAt?: number | undefined;
      /** One that lies in this mailbox and in no other does not count (`notFromTheBin`). */
      readonly notOnlyIn?: string | undefined;
    },
  ): Promise<string | undefined> {
    await this.ensureConnected();

    try {
      // Query emails by Message-ID header
      // JMAP header filter format: [headerName, headerValue]
      //
      // No `properties`: RFC 8621 §4.4 does not define it for Email/query (it
      // belongs to Email/get), and RFC 8620 §3.2 says a server MUST answer an
      // unknown argument with `invalidArguments`. This is the same defect that
      // was fixed in `listEntries` and left here — Stalwart tolerates it, a
      // stricter server would reject every existence check in the migration.
      //
      // THE WHOLE ID, NOT A PART OF IT (2026-12-31). The filter's second element is
      // *"the text to look for in the header field value"* (§4.4.1), and the first
      // answer was taken for the letter itself. An id without brackets (`12@host`)
      // is a part of another (`112@host`), so the letter it belongs to was left out
      // as already there. What was found is read, and its id compared whole. One that
      // is found and does not say its id is no answer: neither there nor absent.
      const wanted = normalizeMessageId(naturalKey);
      const LIMIT = 100;
      for (let position = 0; ; position += LIMIT) {
        const response = await this.apiRequest<EmailQueryResponse>('Email/query', {
          accountId: this.accountId,
          filter: {
            header: ["Message-ID", naturalKey],
            // Conditions in one filter all hold (RFC 8621 §4.4.1).
            ...(options?.inThisMailbox ? { inMailbox: mailboxId } : {}),
          },
          limit: LIMIT,
          position,
        });
        const ids = (response as { ids?: string[] }).ids || [];
        if (ids.length === 0) return undefined;
        const found = await this.apiRequest<EmailGetResponse>('Email/get', {
          accountId: this.accountId!,
          ids,
          properties: ['id', 'headers'],
        });
        // Of several with this id, the one that was sent when this one was (0092 T17).
        const these = (found.list ?? []).filter(
          ({ headers }) => normalizeMessageId(messageIdOf(headers)) === wanted && !sentAtAnotherMoment(sentAtOf(headers), options?.sentAt),
        );
        const lies = options?.notOnlyIn === undefined ? undefined : await this.liesIn(these.map(({ id }) => id));
        const same = lies === undefined ? these[0] : these.find((_, at) => lies[at]?.some((id) => id !== options?.notOnlyIn));
        if (same) return same.id;
        if (found.list === undefined || found.list.some((email) => messageIdOf(email.headers) === '')) {
          throw new Error('the server found a letter and did not say its Message-ID');
        }
        if (ids.length < LIMIT) return undefined;
      }
    } catch (err) {
      // A failed lookup is NOT "not found". upsertEmail reads `undefined` as
      // "this message isn't on the target yet" and APPENDs — so swallowing a
      // transient Email/query failure here silently creates a duplicate, which
      // breaks the one property the whole product rests on (hard rule 1;
      // hard rule 9 forbids turning failures into empty results).
      //
      // Failing loudly is safe and resumable: the pass aborts, the folder keeps
      // its old cursor, and the next pass re-scans from the same point.
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Email/query lookup failed for Message-ID ${naturalKey} in mailbox ${mailboxId}; ` +
          `refusing to treat this as "not present" because that would append a duplicate. ` +
          `Cause: ${message}`,
        { cause: err },
      );
    }
  }

  /**
   * List all entries from the target, streaming them as an async iterable.
   * 
   * This method is used for reindexing - it enumerates all existing emails
   * on the target server and yields their natural keys (Message-ID) along
   * with target IDs. This allows rebuilding the ledger from the target's state.
   *
   * NOT WHAT WE PUT IN THE BIN OURSELVES, because a migration started over (workplan 0190, 2027-01-02). The provider empties its bin, and then it is
   * gone. The check before the switch counts what is listed here, so it said that all was there, of letters that lay in the bin alone. Nor is it there
   * for the check of any other migration. What its owner threw away is listed as ever.
   * 
   * @param mailboxId - Optional mailbox ID to filter entries. If not provided,
   *                    lists all emails across all mailboxes.
   * @returns Async iterable of TargetEntry objects
   */
  async *listEntries(mailboxId?: string): AsyncIterable<TargetEntry> {
    yield* this.listed(mailboxId ? { inMailbox: mailboxId } : undefined, mailboxId, 'without what started over');
  }

  /** Whether a letter lies in the bin, and nowhere else, since we put it there (`comesAgain`). */
  private async startedOverInTheBin({ keywords, mailboxIds }: Partial<EmailGetResponse['list'][number]>): Promise<boolean> {
    if ((keywords as Record<string, unknown> | undefined)?.[STARTED_OVER] !== true) return false;
    const bin = (await this.allMailboxes()).find(({ role }) => role?.toLowerCase() === 'trash')?.id;
    return Object.entries(mailboxIds ?? {}).every(([id, isIn]) => !isIn || id === bin);
  }

  private async *listed(filter: Record<string, unknown> | undefined, mailboxId?: string, but?: 'without what started over'): AsyncIterable<TargetEntry> {
    await this.ensureConnected();

    const LIMIT = 100; // Number of emails to fetch per page
    let position = 0;


    while (true) {
      // Build the query arguments
      // No `properties` here: RFC 8621 §4.4 defines Email/query's arguments as
      // accountId/filter/sort/position/anchor/anchorOffset/limit/calculateTotal
      // /collapseThreads — `properties` belongs to Email/get. A spec-following
      // server MUST answer an unknown argument with `invalidArguments`
      // (RFC 8620 §3.2), which this code then treated as a result: `ids` came
      // back undefined, the loop broke immediately, and the target listed as
      // empty. Email/query returns ids; the properties are fetched below.
      const queryArgs: Record<string, unknown> = {
        accountId: this.accountId,
        limit: LIMIT,
        position: position,
      };

      if (filter) queryArgs.filter = filter;


      const response = await this.apiRequest<EmailQueryResponse>('Email/query', queryArgs);
      const ids = (response as { ids?: string[] }).ids || [];


      if (ids.length === 0) {
        break;
      }

      // Fetch details for each email to get the Message-ID header
      // JMAP Email/get can fetch multiple emails at once
      const getResponse = await this.apiRequest<EmailGetResponse>('Email/get', {
        accountId: this.accountId,
        // `size` comes free with the metadata fetch (RFC 8621 §4.1.1) and is
        // what lets verification report totalBytesTarget as a real measurement
        // instead of null. Still no body: enumeration stays metadata-only.
        ids: ids,
        properties: ["id", "mailboxIds", "headers", "size", ...(but ? ['keywords'] : [])],
      });

      const emails = (getResponse as { list?: EmailGetResponse['list'] }).list || [];

      for (const email of emails) {
        const messageId = messageIdOf(email.headers);

        // If no Message-ID, skip this email (it won't have a natural key)
        if (!messageId) {
          continue;
        }
        if (but && (await this.startedOverInTheBin(email))) continue;

        // Determine the mailbox ID
        // If mailboxId was provided, use it; otherwise infer from the email's mailboxIds
        const entryMailboxId = mailboxId || Object.keys(email.mailboxIds || {})[0] || '';

        if (!entryMailboxId) {
          continue;
        }

        // Yield the entry. No contentHash: a headers-only fetch cannot produce
        // one. `contentHashFor` below reads the blob for sampled items only.
        const size = (email as { size?: unknown }).size;
        const sentAt = sentAtOf(email.headers);
        yield {
          naturalKey: messageId,
          targetId: email.id,
          mailboxId: entryMailboxId,
          ...(typeof size === 'number' ? { sizeBytes: size } : {}),
          ...(sentAt !== undefined ? { sentAt } : {}),
        };

      }

      // Paginate on the ID COUNT alone. A short page is the end; a full page
      // means ask again, and a query past the end returns none (handled above).
      //
      // This used to also break on `totalFetched >= total`, where `total` came
      // from the Email/query response. Two things were wrong with that, and
      // together they capped every mail target at exactly one page:
      //
      //  1. RFC 8621 §4.4 computes `total` only when `calculateTotal: true` is
      //     requested, and it defaults to false. We never asked, so `total` was
      //     absent and `?? 0` made it 0 — so `totalFetched >= 0` was true after
      //     the very first page and the loop always stopped at 100 items. Seen
      //     live at SEED_COUNT=150: `targetCount: 100` against `sourceCount:
      //     150`, reporting 50 perfectly healthy messages as MISSING and
      //     failing the cutover gate on a complete migration.
      //  2. `totalFetched` counts entries YIELDED, not ids seen — messages with
      //     no Message-ID or no mailbox are skipped — so even with a real
      //     `total` it compares two different quantities.
      if (ids.length < LIMIT) {
        break;
      }

      // Move to next page
      position += LIMIT;
    }
  }

  /**
   * Hash a sampled message as it is stored on the target (§20 checksum leg).
   *
   * Mail is the easy case: a JMAP blob is the message as submitted, so hashing
   * it with the same `contentHash` the sync path used on the source is a
   * like-for-like comparison of the actual bytes.
   *
   * This used to add that "CalDAV/CardDAV deliberately do not implement this —
   * servers re-serialize iCalendar and vCard, so every item would look
   * corrupt". CORRECTED 2026-08-05: that WAS the position (#143), and it was
   * reversed, because the consequence was that §20's content leg silently
   * stopped running for two of four domains — 9 of 10 samples came back
   * `checksumUnavailable` on the first real run. Both DAV writers implement it
   * now, against a CANONICAL fingerprint (`dav-canonical.ts`) rather than the
   * returned bytes, precisely so re-serialization does not read as corruption.
   * See `dav-reindexers.unit.test.ts`, "DAV writers hash content canonically".
   *
   * Called only for sampled items, so the two extra round trips are bounded by
   * the sample size, not the mailbox size. Returns undefined when the blob
   * cannot be read: the sample is then counted as unavailable, never as a
   * mismatch — absence of evidence is not evidence of corruption.
   */
  async contentHashFor(entry: TargetEntry): Promise<string | undefined> {
    await this.ensureConnected();
    if (!this.apiUrl || !this.authHeader || !this.accountId) return undefined;

    const getResponse = await this.apiRequest<EmailGetResponse>('Email/get', {
      accountId: this.accountId,
      ids: [entry.targetId],
      properties: ['id', 'blobId'],
    });
    const email = ((getResponse as { list?: Array<{ blobId?: string }> }).list ?? [])[0];
    const blobId = email?.blobId;
    if (!blobId) {
      log.warn(`[jmap] no blobId for ${entry.targetId}; cannot content-verify it`);
      return undefined;
    }

    const url = this.blobDownloadUrl(blobId);
    const response = await this.fetchWithRateLimitRetry(url, {
      headers: { Authorization: this.authHeader },
    });
    if (!response.ok) {
      // Log it. Returning undefined silently made every mail sample come back
      // `checksumUnavailable` with no indication why, so §20's content leg was
      // reported as "not exercised" run after run and nothing said the download
      // was failing (hard rule 9).
      log.warn(`[jmap] blob download failed for ${entry.targetId}: HTTP ${response.status}`);
      return undefined;
    }

    return contentHash(new Uint8Array(await response.arrayBuffer()));
  }

  /**
   * Where to GET a blob.
   *
   * Prefers the session's RFC 8620 §2 `downloadUrl` template, because the path
   * shape is the server's to define and cannot be guessed: Stalwart's ends in a
   * `/{name}` segment, so the hand-built `/download/{accountId}/{blobId}` this
   * used to send was a 404 every time — which is why all ten mail samples in
   * the first full verification run came back `checksumUnavailable`.
   *
   * The template's HOST is not trusted. Stalwart advertises unreachable hosts
   * (e.g. `https://localhost`) in its session object, which is why `uploadBlob`
   * ignores `uploadUrl` and builds from the resolved `apiUrl`. So take the
   * template's path and query, and re-base them on the origin already proven to
   * work. Falls back to the old shape when no template is advertised.
   */
  private blobDownloadUrl(blobId: string): string {
    const origin = new URL(this.apiUrl!).origin;

    if (this.downloadUrlTemplate) {
      const filled = this.downloadUrlTemplate
        .replace(/{accountId}/g, encodeURIComponent(this.accountId!))
        .replace(/{blobId}/g, encodeURIComponent(blobId))
        // `name` is a download filename hint and `type` the requested content
        // type; both are required by the template but neither affects the bytes.
        .replace(/{name}/g, 'message.eml')
        .replace(/{type}/g, encodeURIComponent('application/octet-stream'));
      // Resolve against the origin: an absolute template keeps its own path and
      // gets the trusted host, a relative one is rooted correctly.
      const resolved = new URL(filled, origin);
      resolved.protocol = new URL(origin).protocol;
      resolved.host = new URL(origin).host;
      return resolved.toString();
    }

    return `${this.apiUrl}/download/${encodeURIComponent(this.accountId!)}/${encodeURIComponent(blobId)}`;
  }

  /**
   * Idempotently write a message into the target mailbox.
   * 
   * Uses the Email/import method (RFC 8621 §4.4.2) which is the recommended
   * approach for importing raw RFC822 messages into JMAP servers like Stalwart.
   * 
   * Process:
   * 1. Upload the raw RFC822 message as a blob
   * 2. Use Email/import to parse and create the email from the blob
   * 
   * This avoids the complexity of manually constructing EmailBodyPart objects
   * and ensures proper parsing of the raw message by the server.
   * 
   * In this message's own turn (0092 T38): two passes that write to this account
   * must not both look for it, hear that it is not there, and put it there.
   *
   * @see https://www.rfc-editor.org/rfc/rfc8621.html#section-4.4.2
   */
  async upsertEmail(
    mailboxId: string,
    raw: RawMessage,
    keywords: ReadonlyArray<MailKeyword>,
    options?: { readonly ownCopyHere?: boolean; readonly notFromTheBin?: boolean },
  ): Promise<UpsertResult> {
    const messageId = messageIdServersGoBy(raw.rfc822);
    if (!messageId) return this.upsertInItsTurn(mailboxId, raw, keywords, options, undefined, false);
    return inTurn({ account: this.config.username.toLowerCase(), letter: keyOf(messageId), writer: this.itsName }, async ({ othersWrite }) => {
      const answer = await this.upsertInItsTurn(mailboxId, raw, keywords, options, messageId, othersWrite);
      // Found there already. Where that can be in the bin, and by a migration that started over, it is looked for once more without the bin.
      if (!answer.adopted || options?.notFromTheBin || !(await this.someStartedOver())) return answer;
      return this.upsertInItsTurn(mailboxId, raw, keywords, { ...options, notFromTheBin: true }, messageId, othersWrite);
    });
  }

  private async upsertInItsTurn(
    mailboxId: string,
    raw: RawMessage,
    keywords: ReadonlyArray<MailKeyword>,
    options: { readonly ownCopyHere?: boolean; readonly notFromTheBin?: boolean } | undefined,
    messageId: string | undefined,
    othersWrite: boolean,
  ): Promise<UpsertResult> {
    await this.ensureConnected();

    // Check if email already exists — against the account snapshot when we
    // could build one, otherwise by asking about this message specifically.
    //
    // A COPY OF ITS OWN IN THIS MAILBOX (0092 T13): the old account holds the message in
    // two folders, and the account has the other one's copy. That one does not count. The
    // snapshot says one mailbox of each message, and a message can be in more, so of those
    // with this Message-ID the mailboxes are read. Not a search for its header, which can
    // miss what a server took in a moment ago (a real Stalwart, 2026-12-31).
    //
    // WHAT CAME IN DURING THIS PASS IS THERE FOR ITS OWN MAILBOX ALONE (0092 T38). That a message may
    // be anywhere is for one that its owner filed elsewhere since it was copied. One that came in now
    // is the copy of another old account, from another folder of that one: a mail that somebody wrote
    // to their own second address is in *Sent* of the first and in *Inbox* of the second. Or the
    // server put a forwarded one in its junk.
    const ownCopyHere = options?.ownCopyHere === true;
    const sentAt = readSentAt(raw.rfc822);
    // WHAT WE PUT IN THE BIN OURSELVES IS NOT THERE (workplan 0190, 2027-01-02). This migration started over, and its copies of before lie in the
    // bin. The server empties that by itself, so a message that was found there and called there already would be gone for good. So one
    // that lies there and nowhere else does not count, wherever it is looked for below. But for mail that goes to the bin: there it is in its place.
    //
    // NOR IS WHAT ANOTHER MIGRATION PUT THERE THAT WAY. Somebody can delete the draft and make a new one, and a second old account can have
    // the same letter. Neither knows of the first, and the check before the switch counts what lies in the bin. So each letter is marked
    // as it goes there (`comesAgain`), and while one of those lies there, the bin does not count for anybody (`upsertEmail`).
    const bin = options?.notFromTheBin ? (await this.allMailboxes()).find(({ role }) => role?.toLowerCase() === 'trash')?.id : undefined;
    const binned = bin === mailboxId ? undefined : bin;
    let someIdsAreOld = false;
    const outsideTheBin = async (kept: ReadonlyArray<KeptAs>): Promise<ReadonlyArray<KeptAs>> => {
      if (binned === undefined || kept.length === 0) return kept;
      const lies = await this.liesIn(kept.map(({ id }) => id));
      // And one that the server has no more is not there either, or got another id meanwhile (`updateKeywords`): then it is asked what changed.
      if (lies.includes(undefined)) someIdsAreOld = true;
      return kept.flatMap((one, at) => {
        const now = lies[at]?.filter((id) => id !== binned) ?? [];
        // By where it is now: the list says one mailbox of it, which can be the bin.
        return now.length === 0 ? [] : [{ ...one, mailboxId: now.includes(mailboxId) ? mailboxId : now[0]! }];
      });
    };
    if (messageId) {
      let unsure = false;
      const keptNow = async (): Promise<ReadonlyArray<KeptAs>> => {
        const { keys, all } = await this.keptMail();
        const arrived = all ? undefined : await this.arrivedAbout(messageId, raw);
        unsure = arrived?.unsure === true;
        // A scanner can give every scan one Message-ID. Only the one that was sent when this one was is this one (0092 T17).
        const isThisOne = (one: KeptAs): boolean => !sentAtAnotherMoment(one.sentAt, sentAt);
        const under = keys.get(keyOf(messageId)) ?? NONE;
        const kept = under.every(isThisOne) ? under : under.filter(isThisOne);
        const others = (arrived?.found ?? NONE).filter((one) => isThisOne(one) && !kept.some(({ id }) => id === one.id));
        return outsideTheBin(others.length > 0 ? [...kept, ...others] : kept);
      };
      const whereItIs = async (kept: ReadonlyArray<KeptAs>): Promise<string | undefined> => {
        const here = kept.find((one) => one.mailboxId === mailboxId)?.id;
        if (here !== undefined) return here;
        const anywhere = ownCopyHere ? undefined : kept.find((one) => one.cameIn !== true)?.id;
        return anywhere ?? (await this.whichIsIn(mailboxId, kept));
      };
      await this.lookAgain(false);
      let kept = await keptNow();
      let existingId = await whereItIs(kept);
      if (!existingId && (othersWrite || someIdsAreOld)) {
        await this.lookAgain(true);
        const before = kept;
        kept = await keptNow();
        if (kept !== before) existingId = await whereItIs(kept);
      }
      if (!existingId && !(await this.keptMail()).all) {
        const anywhere = ownCopyHere ? undefined : await this.findByNaturalKey(mailboxId, messageId, { sentAt, notOnlyIn: binned });
        const here = ownCopyHere || kept.some(({ id, cameIn }) => id === anywhere && cameIn === true);
        existingId = here ? await this.findByNaturalKey(mailboxId, messageId, { inThisMailbox: true, sentAt }) : anywhere;
        if (!existingId && unsure && !(await this.findsByHeader())) {
          const nobodyKnows = new Error(
            'the target did not say what arrived on the days of this message, and its search for a header does not find what is there; ' +
              'refusing to treat that as "not present" because that would append a duplicate',
          );
          // Of these days alone, where it does say it of others.
          throw this.unknownInARow < 3 ? saysNothingOfTheRest(nobodyKnows) : nobodyKnows;
        }
      }
      if (existingId) {
        // Already on the target under our natural key: not written, ADOPTED.
        // Distinct from a ledger fast-path skip — see UpsertResult.adopted.
        return { targetId: existingId, created: false, adopted: true };
      }
    }

    // Step 1: Upload the raw RFC822 message as a blob
    // The Blob/upload endpoint expects BodyInit (Blob, File, ArrayBuffer, string, etc.)
    // Note: blobFileName is computed but not used - uploadBlob doesn't require a filename
    
    // Convert Uint8Array to Blob for upload
    // Pass Uint8Array directly - it's a valid BlobPart
    const arrayBuffer = raw.rfc822.buffer.slice(
      raw.rfc822.byteOffset,
      raw.rfc822.byteOffset + raw.rfc822.byteLength
    ) as ArrayBuffer;
    const blob = new Blob([arrayBuffer], { type: 'message/rfc822' });
    
    const blobUploadResponse = await this.uploadBlob(
      this.accountId!,
      blob
    );

    if (!blobUploadResponse.blobId) {
      throw new Error("Failed to upload blob: no blobId returned");
    }

    const blobId = blobUploadResponse.blobId;

    
    // The message's own arrival time: the source's first, then its `Date:`
    // line, then this clock (`arrivalTimeOf` says why, in that order). It was
    // the `Date:` line alone, so a source's INTERNALDATE never reached here.
    const receivedAt = (arrivalTimeOf(raw) ?? new Date()).toISOString();
    
    // Step 2: Import the email from the blob using Email/import
    const importRequest = {
      accountId: this.accountId,
      emails: {
        "0": {
          blobId,
          mailboxIds: { [mailboxId]: true },
          keywords: this.mapKeywords(keywords),
          receivedAt,
        },
      },
    };
    const importResponse = await this.apiRequest<EmailImportResponse>('Email/import', importRequest);


    // Check if import was successful
    if (importResponse.notCreated && Object.keys(importResponse.notCreated).length > 0) {
      const error = importResponse.notCreated["0"];

      // `alreadyExists` means the server already holds this message and
      // declined to make a second copy. That is not a failure — it is the
      // outcome we wanted, reached by the server rather than by our check.
      //
      // It matters more now than it did: the snapshot above is taken once per
      // pass, so the window between "not in the snapshot" and the import is a
      // whole pass wide rather than milliseconds. This is the JMAP counterpart
      // of `If-None-Match: *` on the DAV writes — the server, not our snapshot,
      // is what actually guarantees hard rule 2 here.
      //
      // Adopting requires an ID we can stand behind. Prefer the SetError's own
      // `existingId`; failing that, ask. Never invent one — a fabricated
      // targetId in the ledger is worse than a failed item.
      if (error?.type === 'alreadyExists') {
        const existingId =
          error.existingId ??
          (messageId && binned !== undefined ? await this.findByNaturalKey(mailboxId, messageId, { sentAt, notOnlyIn: binned }) : undefined) ??
          (messageId ? ((await this.findByNaturalKey(mailboxId, messageId, { sentAt })) ?? (await this.findByNaturalKey(mailboxId, messageId))) : undefined);
        // A server that keeps one message for each Message-ID has another one under it, and takes no second (0092 T17).
        if (existingId !== undefined && sentAtAnotherMoment((await this.sentAtOfCopies([{ mailboxId, targetId: existingId }]))[0], sentAt)) {
          throw new Error('The new account keeps one email for each Message-ID, and has another email under the one of this. So it did not take this one.');
        }
        // The one that it has lies in the bin. It takes no second beside that, so that one comes out.
        if (existingId && binned !== undefined) {
          const [lies] = await this.liesIn([existingId]);
          if (lies?.every((id) => id === binned)) {
            await this.alsoShowIn(mailboxId, existingId, binned);
            if (messageId) remember(await this.keptMail(), messageId, { id: existingId, mailboxId, sentAt });
            return { targetId: existingId, created: true };
          }
        }
        if (existingId && ownCopyHere) {
          // This server keeps a message once (RFC 8621 §4.8 lets it), and shows it in
          // every mailbox it is put in: then that is what two folders are here.
          await this.alsoShowIn(mailboxId, existingId);
          if (messageId) remember(await this.keptMail(), messageId, { id: existingId, mailboxId, sentAt });
          return { targetId: existingId, created: true };
        }
        if (existingId) {
          if (messageId) remember(await this.keptMail(), messageId, { id: existingId, mailboxId, sentAt });
          return { targetId: existingId, created: false, adopted: true };
        }
      }

      throw new Error(
        `Failed to import email: ${error?.type} - ${error?.description || 'Unknown error'}`
      );
    }

    if (!importResponse.created || Object.keys(importResponse.created).length === 0) {
      throw new Error("Failed to create email: no created ID in response");
    }

    // `importResponse.created` is keyed by OUR OWN local creation id (the "0"
    // in the `emails: { "0": {...} }` request above) — that key is never a
    // real email id, only the server-assigned `.id` on the VALUE is. Reading
    // `Object.keys(...)[0]` returned the literal string "0" as `targetId` for
    // every mail item ever migrated, silently: nothing downstream fed that id
    // back into a further JMAP call until `removeItem()` (ADR-0024) did,
    // which sent Stalwart `Email/set` updates for an id named "0" and got
    // `notFound` back — the self-host e2e's Apply-Deletion Gate is what
    // finally surfaced this, five rounds of a differently-wrong fix in.
    const createdId = importResponse.created["0"]?.id;
    if (!createdId) {
      throw new Error('Failed to create email: created response is missing the server-assigned id');
    }
    // Keep the snapshot true, so a repeat within the same pass costs nothing
    // and cannot be written twice. The first copy stays the first.
    if (messageId) remember(await this.keptMail(), messageId, { id: createdId, mailboxId, sentAt });
    this.ours.add(createdId);
    return { targetId: createdId, created: true };
  }

  /** Which of these messages is in this mailbox, whatever others it is in, by the server's own word. */
  private async whichIsIn(mailboxId: string, kept: ReadonlyArray<KeptAs>): Promise<string | undefined> {
    if (kept.length === 0) return undefined;
    const found = await this.apiRequest<EmailGetResponse>('Email/get', {
      accountId: this.accountId!,
      ids: [...new Set(kept.map((one) => one.id))],
      properties: ['id', 'mailboxIds'],
    });
    // No answer is not "not there" (hard rule 9).
    if (found.list === undefined) throw new Error('the server did not say which mailboxes a message is in');
    return found.list.find((email) => email.mailboxIds?.[mailboxId])?.id;
  }

  /** When these copies were sent, each by its own `Date:` line (`TargetWriter.sentAtOfCopies`, 0092 T17). An id counts in the whole account. */
  async sentAtOfCopies(copies: ReadonlyArray<CopyThere>): Promise<ReadonlyArray<number | undefined>> {
    await this.ensureConnected();
    const AT_ONCE = 100;
    const ids = [...new Set(copies.map(({ targetId }) => targetId))];
    const sent = new Map<string, number | undefined>();
    for (let from = 0; from < ids.length; from += AT_ONCE) {
      const { list } = await this.apiRequest<EmailGetResponse>('Email/get', { accountId: this.accountId!, ids: ids.slice(from, from + AT_ONCE), properties: ['id', 'headers'] });
      // No answer is not "it is not there" (hard rule 9).
      if (list === undefined) throw new Error('the server did not show the messages that were asked for');
      for (const { id, headers } of list) sent.set(id, sentAtOf(headers));
    }
    return copies.map(({ targetId }) => sent.get(targetId));
  }

  /** Put a message in this mailbox too, and leave it in every other it is in (0092 T13), but for `andNotIn`. */
  private async alsoShowIn(mailboxId: string, targetId: string, andNotIn?: string): Promise<void> {
    interface EmailSetUpdateResponse {
      updated?: Record<string, unknown> | null;
      notUpdated?: Record<string, { type: string; description?: string }> | null;
    }
    const response = await this.apiRequest<EmailSetUpdateResponse>('Email/set', {
      accountId: this.accountId,
      update: { [targetId]: { [`mailboxIds/${mailboxId}`]: true, ...(andNotIn !== undefined ? { [`mailboxIds/${andNotIn}`]: null } : {}) } },
    });
    const failure = response.notUpdated?.[targetId];
    if (failure || !response.updated || !(targetId in response.updated)) {
      throw new Error(
        `JMAP Email/set did not put ${targetId} in a second mailbox: ${failure?.type ?? 'not confirmed'}` +
          (failure?.description ? ` - ${failure.description}` : ''),
      );
    }
  }

  /**
   * Patch one copy's keywords (workplan 0171 §5.3): `Email/set` with
   * `keywords/<name>` set to `true` for what the source set and `null` for what
   * it took off (RFC 8620 §5.3 patch). The other keywords on the message are
   * not named, so they stay as the person left them; `keywords` is never sent
   * as one whole value. `mailboxId` is not needed: a JMAP id names the message
   * in the account.
   *
   * Throws when the server refuses or does not confirm the change (it answers
   * 200 either way, RFC 8620 §3.6.2: a refusal comes back in `notUpdated`), so
   * the sync leaves the copy and its record as they were. But for `notFound`:
   * an id is never given twice, so a message that was thrown away for good is
   * out of reach from then on (0092 T29). One that was filed elsewhere keeps its
   * id, and is patched where it is.
   *
   * ONE THAT GOT ANOTHER ID IS THE SAME MESSAGE (0092 T39, 2027-01-01). By the
   * standard an id is for good. Stalwart makes it of the conversation and the
   * message, and when two conversations turn out to be one, the messages of one
   * of them get another: the one written down is nobody's then. That happens
   * when a mailbox is copied folder by folder, and the answer that ties two
   * messages of the inbox together comes later, from *Sent*. So what is not
   * found is looked for in the mailbox it was put in: the one with its Message-ID
   * that is as long as what we wrote (`lettersLike`). One of its owner's own, or
   * of another old account, came by another way, with other lines of the servers
   * it passed. Nobody is marked where that leaves none, or more than one.
   */
  async updateKeywords(
    mailboxId: string,
    targetId: string,
    change: KeywordChange,
    options?: { readonly naturalKey?: string; readonly sizeBytes?: number; readonly sentAt?: number },
  ): Promise<KeywordsPatched> {
    const patch: Record<string, true | null> = {};
    for (const keyword of change.add) patch[`keywords/${kindToJmapKeyword(keyword)}`] = true;
    for (const keyword of change.remove) patch[`keywords/${kindToJmapKeyword(keyword)}`] = null;
    if (Object.keys(patch).length === 0) return;
    await this.ensureConnected();
    if (await this.patchKeywords(targetId, patch)) return;
    const now = await this.lettersLike(options, mailboxId);
    if (now.length !== 1 || !(await this.patchKeywords(now[0]!.id, patch))) return { outOfReach: true };
  }

  /**
   * The messages with this Message-ID that are as long as the one we wrote, as they are now: of one mailbox, or of the
   * whole account. None where the books do not say both.
   *
   * BY ITS LENGTH AND NOT BY ITS HEADER. A search for a header (`findByNaturalKey`) finds nothing at a Stalwart as it
   * comes out of the box: it does not index them, and answers with an empty list. Of every message it knows the size.
   */
  private async lettersLike(
    { naturalKey, sizeBytes, sentAt }: { naturalKey?: string; sizeBytes?: number; sentAt?: number } = {},
    mailboxId?: string,
  ): Promise<FoundLetter[]> {
    const letters: FoundLetter[] = [];
    if (naturalKey === undefined || !sizeBytes) return letters;
    const LIMIT = 100;
    try {
      for (let position = 0; ; position += LIMIT) {
        const { ids = [] } = await this.apiRequest<EmailQueryResponse>('Email/query', {
          accountId: this.accountId,
          // From this size on, and smaller than the next (RFC 8621 §4.4.1).
          filter: { minSize: sizeBytes, maxSize: sizeBytes + 1, ...(mailboxId !== undefined ? { inMailbox: mailboxId } : {}) },
          limit: LIMIT,
          position,
        });
        if (ids.length === 0) return letters;
        const found = await this.apiRequest<EmailGetResponse>('Email/get', { accountId: this.accountId, ids, properties: ['id', 'headers', 'mailboxIds'] });
        if (found.list === undefined) throw new Error('the server did not show the messages that it named');
        for (const { id, mailboxIds, headers } of found.list) {
          const its = sentAtOf(headers);
          if (keyOf(messageIdOf(headers)) === keyOf(naturalKey) && !sentAtAnotherMoment(its, sentAt)) letters.push({ id, mailboxIds, sentAt: its });
        }
        if (ids.length < LIMIT) return letters;
      }
    } catch (err) {
      // A server that has no such search is as one where nothing was found. One that is out of order for a moment is not.
      if (passes(err)) throw err;
      return letters;
    }
  }

  /** Whether the message was there to be patched. */
  private async patchKeywords(targetId: string, patch: Readonly<Record<string, true | null>>): Promise<boolean> {
    interface EmailSetUpdateResponse {
      updated?: Record<string, unknown> | null;
      notUpdated?: Record<string, { type: string; description?: string }> | null;
    }
    const response = await this.apiRequest<EmailSetUpdateResponse>('Email/set', {
      accountId: this.accountId,
      update: { [targetId]: patch },
    });
    const failure = response.notUpdated?.[targetId];
    if (failure?.type === 'notFound') return false;
    if (failure) {
      throw new Error(
        `JMAP Email/set refused to change the keywords of ${targetId}: ${failure.type}` +
          (failure.description ? ` - ${failure.description}` : '') +
          '. Nothing was changed.',
      );
    }
    if (!response.updated || !(targetId in response.updated)) {
      throw new Error(`JMAP Email/set did not confirm the keyword change of ${targetId}.`);
    }
    return true;
  }

  /** Whether a letter lies in the bin that we put there because its migration started over. Asked once for each pass. */
  private someStartedOver(): Promise<boolean> {
    this.startedOver ??= (async () => {
      const bin = (await this.allMailboxes()).find(({ role }) => role?.toLowerCase() === 'trash')?.id;
      if (bin === undefined) return false;
      try {
        const { ids } = await this.apiRequest<EmailQueryResponse>('Email/query', { accountId: this.accountId, filter: { inMailbox: bin, hasKeyword: STARTED_OVER }, limit: 1 });
        return (ids ?? []).length > 0;
      } catch (err) {
        // It does not search by a keyword, so it cannot say. One that is out of order for a moment is asked again for the next letter.
        if (passes(err)) throw err;
        return false;
      }
    })();
    this.startedOver.catch(() => (this.startedOver = undefined));
    return this.startedOver;
  }

  /**
   * Map our keywords to JMAP keywords.
   */
  private mapKeywords(
    keywords: ReadonlyArray<MailKeyword>,
  ): Record<string, boolean> {
    const result: Record<string, boolean> = {};
    for (const keyword of keywords) {
      result[kindToJmapKeyword(keyword)] = true;
    }
    return result;
  }

  /**
   * Remove a message this writer wrote (implements `TargetRemover`).
   *
   * The only destructive operation this writer has, reached solely through an
   * explicit owner decision in core's `applyDeletion` — see that function for the
   * seven gates in front of it.
   *
   * MOVES TO THE TRASH MAILBOX where the account has one, which is what makes the
   * outcome `binned`: the owner can still get the message back for as long as their
   * server keeps it, and the target genuinely stops showing it. Only when there is
   * no `trash`-role mailbox does this destroy the message outright. That ordering is
   * the point — a recoverable removal and an unrecoverable one are different
   * promises, and the caller is told which it got.
   *
   * `expectedTargetVersion` is accepted for interface symmetry and not used: JMAP
   * gives no per-message ETag, so `upsertEmail` records none and there is nothing to
   * compare. Mail is also the domain where it matters least — a message is immutable
   * apart from its flags and mailbox membership, so "the owner edited our copy" is
   * not a state this domain really reaches.
   *
   * *Not found* is passed on as the refusal it is, since an id that was wrong
   * from the start gets it too, unless the caller says that a copy which is gone
   * counts (`goneCounts`): an earlier try of this removal was sent.
   *
   * NOT FOUND AND STILL THERE (0092 T39, 2027-01-01). A server can give a message
   * another id (`updateKeywords`), and then the second press on a removal said
   * that the copy was gone, with the copy in its place. So before it counts as
   * gone it is looked for (`lettersLike`). What the books have as another copy of it
   * is not it (`otherCopies`). Anything beside those is our copy, or one that its
   * owner made of it there. That cannot be told, so it stays, and the answer is that
   * nothing was removed. Its owner can do that by hand, and then it lies in the bin:
   * where a removal would have put it, so this one is done.
   *
   * AND THERE, BUT ANOTHER LETTER (workplan 0190, 2027-01-02). An id says which letter within one account, and some servers give them out from the
   * same small numbers in each. So after an account was set up anew, or another one signs in under the same connection, an id from the books can be
   * that of somebody else's letter. Where the caller knows the Message-ID, the letter has to have it, and its date. If not, nothing is removed.
   *
   * AND THERE, BUT NO DRAFT ANY MORE (2027-01-02). A mail program can send a draft as it is: the server moves that very message to *Sent* and takes the mark of a
   * draft off (RFC 8621 §7.5). So what was copied as a draft is the letter that its owner finished and sent from here, under the id of our copy. It goes
   * only while it still is a draft (`ofADraft`), and the server is held to that: it removes it only while nothing in the account changed since we read it.
   *
   * NOT FOUND, AND IT COMES AGAIN (2027-01-02). Where a migration starts over, a letter under another id would stay, and a Stalwart gives one to each letter of a
   * conversation that turns out to be a part of another. So then it is looked for as `updateKeywords` does, and with more asked of it
   * (`oursUnderAnotherId`). What is not surely ours stays all the same.
   */
  async removeItem(targetId: string, options?: HowToRemove): Promise<RemovalResult> {
    await this.ensureConnected();
    const gone = options?.onlyLook ? { gone: true as const } : {};
    const [onlyLook, comesAgain] = [options?.onlyLook === true, options?.comesAgain === true];
    const removed = await this.removeIfItIsTheOne(targetId, options);
    if (removed) return removed;

    const trashId = await this.trashMailboxId();
    const left = (await this.lettersLike(options)).filter(({ id }) => !options?.otherCopies?.includes(id));
    const outsideTheBin = left.filter(({ mailboxIds }) => Object.keys(mailboxIds ?? {}).some((id) => id !== trashId));
    if (outsideTheBin.length > 0) {
      const nowAs = options?.comesAgain ? await this.oursUnderAnotherId(outsideTheBin, options) : undefined;
      if (nowAs === 'unsure') return { unsure: true };
      const went = nowAs !== undefined && (await this.removeById(nowAs, onlyLook, comesAgain));
      if (went) return { ...went, nowAs };
      log.warn(
        `[jmap-target] the server no longer knows message ${targetId}, and holds one with the same Message-ID ` +
          'that may be it, so nothing was removed. Its owner can delete it there by hand.',
      );
      return {};
    }
    if (left.length > 0) return { kind: 'binned', ...gone };
    if (options?.goneCounts === true) return { kind: 'deleted', ...gone };
    // Asked and not pressed: then there is no refusal to pass on. There is nothing to remove.
    if (options?.onlyLook) return gone;
    throw new Error(`JMAP Email/set could not remove ${targetId}: notFound`);
  }

  /** What came of removing the message with this id, where that is the letter that the caller means. Undefined where the server knows none. */
  private async removeIfItIsTheOne(targetId: string, options: HowToRemove = {}, tries = 5): Promise<RemovalResult | undefined> {
    const { naturalKey, sentAt, ofADraft, onlyLook = false, comesAgain = false } = options;
    if (naturalKey === undefined && ofADraft === undefined) return this.removeById(targetId, onlyLook, comesAgain);
    const properties = ['id', 'headers', ...(ofADraft !== undefined ? ['mailboxIds', 'keywords'] : [])];
    const { state, list } = await this.apiRequest<EmailGetResponse>('Email/get', { accountId: this.accountId, ids: [targetId], properties });
    const now = list?.find(({ id }) => id === targetId);
    if (now && naturalKey !== undefined && (keyOf(messageIdOf(now.headers)) !== keyOf(naturalKey) || sentAtAnotherMoment(sentAtOf(now.headers), sentAt))) {
      log.warn(`[jmap-target] message ${targetId} is another one than the books have under that id, so nothing was removed.`);
      return {};
    }
    if (now === undefined || ofADraft === undefined) return this.removeById(targetId, onlyLook, comesAgain);
    if (!(await this.isStillADraft(now, options))) return { noDraftAnyMore: true };
    try {
      return await this.removeById(targetId, onlyLook, comesAgain, state);
    } catch (err) {
      // Something in this account changed since, and that can be this very draft, which its owner is sending. So it is read once more.
      if (!(err instanceof JmapMethodError) || err.type !== 'stateMismatch' || tries <= 1) throw err;
      return this.removeIfItIsTheOne(targetId, options, tries - 1);
    }
  }

  /** Whether what was copied as a draft still is one: with the mark on it that our copy got, and in a folder of drafts, or in the one that we put it in. */
  private async isStillADraft({ id, mailboxIds, keywords }: EmailGetResponse['list'][number], options: HowToRemove): Promise<boolean> {
    const mailboxes = await this.allMailboxes(true);
    const roleOf = (mailboxId: string): string | undefined => mailboxes.find((one) => one.id === mailboxId)?.role?.toLowerCase();
    const lies = Object.entries(mailboxIds ?? {}).flatMap(([mailboxId, isIn]) => (isIn ? [mailboxId] : []));
    const marks = keywords as Readonly<Record<string, boolean>> | null | undefined;
    // A message is always in a mailbox (RFC 8621 §4.1.1), so a server that names none has not said where.
    if (lies.length === 0 || !marks) throw new Error(`the target did not say whether message ${id} still is a draft, so nothing was removed`);
    // In the bin it is thrown away, as a draft or as a letter, and no removal changes that.
    if (lies.every((mailboxId) => roleOf(mailboxId) === 'trash')) return true;
    if (options.ofADraft === 'marked' && marks['$draft'] !== true) return false;
    const its = await this.whereWePutIt(options);
    return lies.some((mailboxId) => roleOf(mailboxId) === 'drafts' || its.has(mailboxId));
  }

  /** The mailboxes that this letter's folder leads to now. The books of this writer do not say in which one a letter was put: its id is good in all of them. */
  private async whereWePutIt({ folder, collection }: HowToRemove): Promise<ReadonlySet<string>> {
    const its = folder ?? (collection !== undefined && collection !== '' ? { path: collection } : undefined);
    return new Set(its === undefined ? [] : (await this.whereItsMailWent(its)).whole.map(({ id }) => id));
  }

  /**
   * THE ID THAT OUR LETTER HAS BY NOW, among those outside the bin with its Message-ID that are as long as what we wrote. `unsure` where one of them can be it
   * and nothing says so for sure. Undefined where none of them is where we put ours.
   *
   * By its id a letter is known for sure, with its Message-ID and its date to confirm it. Without the id it has to lie in the mailbox that we put ours in, as the
   * only one there that it can be. And it has to say when it was sent, which is when ours was. Of a draft the books say no date, and one that its
   * owner went on with can be as long as it was. Who else has this letter in the books, the caller asks (`RemovalResult.nowAs`).
   */
  private async oursUnderAnotherId(likeIt: ReadonlyArray<FoundLetter>, options: HowToRemove): Promise<string | 'unsure' | undefined> {
    const its = await this.whereWePutIt(options);
    if (its.size === 0) return 'unsure';
    const [one, another] = likeIt.filter(({ mailboxIds }) => Object.keys(mailboxIds ?? {}).some((id) => mailboxIds[id] && its.has(id)));
    if (one === undefined) return undefined;
    const isSure = another === undefined && options.ofADraft === undefined && options.sentAt !== undefined && one.sentAt === options.sentAt;
    return isSure ? one.id : 'unsure';
  }

  /**
   * The mailboxes that each of these messages is in, by the server's own word of now, and undefined for one that it does not have. An answer
   * that leaves either unsaid throws: whether a message lies in the bin alone is what decides about it.
   */
  private async liesIn(ids: ReadonlyArray<string>): Promise<ReadonlyArray<ReadonlyArray<string> | undefined>> {
    const lies = new Map<string, ReadonlyArray<string> | undefined>();
    const AT_ONCE = 100;
    const unique = [...new Set(ids)];
    for (let from = 0; from < unique.length; from += AT_ONCE) {
      const asked = unique.slice(from, from + AT_ONCE);
      const { list, notFound } = await this.apiRequest<EmailGetResponse>('Email/get', { accountId: this.accountId, ids: asked, properties: ['id', 'mailboxIds'] });
      for (const id of asked) {
        const email = list?.find((one) => one.id === id);
        const itsOwn = Object.entries(email?.mailboxIds ?? {}).flatMap(([mailboxId, isIn]) => (isIn ? [mailboxId] : []));
        if (email === undefined ? !notFound?.includes(id) : itsOwn.length === 0) {
          throw new Error(`the target did not say which mailboxes message ${id} is in, so nobody knows whether it lies in the bin`);
        }
        lies.set(id, email === undefined ? undefined : itsOwn);
      }
    }
    return ids.map((id) => lies.get(id));
  }

  /**
   * What came of removing the message with this id, or undefined where the server knows none. `ifInState`: only while no message of the account has changed
   * since it was in this state (RFC 8620 §5.3). Else it is refused as a `stateMismatch`, and thrown.
   */
  private async removeById(targetId: string, onlyLook = false, comesAgain = false, ifInState?: string): Promise<RemovalResult | undefined> {
    const held = ifInState === undefined ? {} : { ifInState };
    const trashId = await this.trashMailboxId();
    if (onlyLook) {
      // In the place of what is sent below, and with its answers: where it lies now, as the server says it.
      const [lies] = await this.liesIn([targetId]);
      if (lies === undefined) return undefined;
      if (trashId === undefined) return { kind: 'deleted' };
      return { kind: 'binned', ...(lies.length === 1 && lies[0] === trashId ? { gone: true as const } : {}) };
    }
    if (trashId) {
      // `mailboxIds` PATCHED per-key (`mailboxIds/<id>`: true|null) rather than
      // assigned as one whole-map value.
      //
      // A NOTE ON WHY, because the history here is misleading. Earlier versions
      // of this comment blamed the server: several e2e runs showed `Email/set`
      // answering `updated` while the message stayed in its original mailbox,
      // and that was read as "this server does not honour whole-value
      // replacement". It was not. Every one of those runs was sending the
      // literal id `"0"` — see the created-id bug fixed in `upsertEmail` above —
      // so the server was simply being asked about a message that does not
      // exist. Whole-value assignment (RFC 8620 §5.3) would very likely work
      // fine now.
      //
      // The patch form is kept anyway, on its own merits rather than as a
      // workaround: it states each mailbox membership explicitly, so a message
      // filed under several mailboxes has every one of them cleared by name
      // instead of relying on one replacement to sweep them away. That is
      // easier to verify against the read-back below, and it is the form
      // (RFC 8621 §4.3) mail clients use to move messages between mailboxes.
      const current = await this.apiRequest<EmailGetResponse>('Email/get', {
        accountId: this.accountId,
        ids: [targetId],
        properties: ['mailboxIds'],
      });
      const existing = current.list?.[0]?.mailboxIds ?? {};

      const patch: Record<string, boolean | null> = { [`mailboxIds/${trashId}`]: true };
      for (const mailboxId of Object.keys(existing)) {
        if (mailboxId !== trashId) patch[`mailboxIds/${mailboxId}`] = null;
      }

      interface EmailSetUpdateResponse {
        notUpdated?: Record<string, { type: string; description?: string }>;
      }
      const send = (its: Record<string, boolean | null>) => this.apiRequest<EmailSetUpdateResponse>('Email/set', { accountId: this.accountId, ...held, update: { [targetId]: its } });
      // With the mark in the same change, so that no letter of ours lies there without it. A server that takes no such keyword changes
      // nothing at all then, and gets the letter without one: this migration knows by itself that it started over.
      let response = await send(comesAgain ? { ...patch, [`keywords/${STARTED_OVER}`]: true } : patch);
      if (comesAgain && !['notFound', undefined].includes(response.notUpdated?.[targetId]?.type)) response = await send(patch);
      // The response is HTTP 200 either way (RFC 8620 §3.6.2) — a per-item
      // failure comes back in `notUpdated`, not as a transport error, and the
      // previous code never looked. That let a message the server refused to
      // move stay sitting in its original mailbox while `apply` reported
      // success and the ledger recorded it as tombstoned (hard rule 9: never
      // mask errors).
      const failure = response.notUpdated?.[targetId];
      if (failure) {
        if (failure.type === 'notFound') return undefined;
        throw new Error(
          `JMAP Email/set could not move ${targetId} to the trash mailbox: ${failure.type}` +
            (failure.description ? ` - ${failure.description}` : ''),
        );
      }

      // READ BACK rather than trust the response at face value: fetch the
      // mailboxIds the server now actually reports, and refuse unless they are
      // EXACTLY the trash mailbox alone.
      //
      // Worth keeping even though the `"0"` id bug that motivated it is fixed.
      // `apply` is the one operation in this product that destroys something,
      // and the ledger tombstones the row on its say-so — so "the server said
      // it worked" is not a good enough basis for that write. This check is
      // also what finally produced a usable diagnosis: it turns a silent false
      // success into an error naming the mailboxes still attached (hard rule 9).
      const after = await this.apiRequest<EmailGetResponse>('Email/get', {
        accountId: this.accountId,
        ids: [targetId],
        properties: ['mailboxIds'],
      });
      const resultingMailboxIds = after.list?.[0]?.mailboxIds ?? {};
      const resultingIds = Object.keys(resultingMailboxIds).filter((id) => resultingMailboxIds[id]);
      if (resultingIds.length !== 1 || resultingIds[0] !== trashId) {
        throw new Error(
          `JMAP Email/set reported success moving ${targetId} to the trash mailbox (${trashId}), ` +
            `but Email/get now reports mailboxIds ${JSON.stringify(resultingMailboxIds)} — the move ` +
            'did not actually take effect the way the server claimed.',
        );
      }
      return { kind: 'binned' };
    }

    interface EmailSetDestroyResponse {
      notDestroyed?: Record<string, { type: string; description?: string }>;
    }
    const response = await this.apiRequest<EmailSetDestroyResponse>('Email/set', {
      accountId: this.accountId,
      ...held,
      destroy: [targetId],
    });
    const failure = response.notDestroyed?.[targetId];
    if (failure) {
      if (failure.type === 'notFound') return undefined;
      throw new Error(
        `JMAP Email/set could not destroy ${targetId}: ${failure.type}` +
          (failure.description ? ` - ${failure.description}` : ''),
      );
    }
    return { kind: 'deleted' };
  }

  /**
   * The account's trash mailbox, by RFC 8621 role rather than by name.
   *
   * Read FRESH every time (`refresh`), unlike `ensureMailbox`'s use of the same
   * helper. This is the destructive path: a cached list naming a trash mailbox
   * the owner has since deleted would send a removal somewhere that no longer
   * exists, and a cached list MISSING one the owner has since created would
   * destroy a message outright that should only have been binned.
   */
  private async trashMailboxId(): Promise<string | undefined> {
    const mailboxes = await this.allMailboxes(true);
    return mailboxes.find((m) => m.role?.toLowerCase() === 'trash')?.id;
  }

  /**
   * The account's free space, read once with `Quota/get` (RFC 9425; workplan
   * 0171 T9), without writing. The pool is the account: mail, contacts and
   * files written over JMAP to the same account share it.
   *
   * A server whose session does not list the capability is `not_offered`
   * without a request. A request that fails throws, and the route says it
   * was not answered: a failure is never read as room.
   */
  async capacity(): Promise<DestinationCapacity> {
    await this.ensureConnected();
    return readJmapCapacity({
      apiUrl: this.apiUrl!,
      authHeader: this.authHeader!,
      accountId: this.accountId!,
      announced: this.quotaAnnounced,
      pool: jmapPool(this.config.baseUrl, this.accountId!),
    });
  }

  /**
   * Close the connection.
   */
  async disconnect(): Promise<void> {
    this.client = null;
    this.accountId = null;
  }
}

/**
 * The target tree position a source folder maps to, top level first.
 *
 * **`path` before `name`, which is the whole of the merge-or-subfolder fix.**
 * `reconcile.ts` composes the mapping's `targetFolderPrefix` into `path` only
 * (`applyTargetFolderPrefix`), leaving `name` as the source's own leaf. This
 * function read `name || path`, so the prefix was dropped on the floor: with
 * `targetFolderPrefix: "Gmail"`, a source "Sent" arrived as
 * `{path: "Gmail/Sent", name: "Sent"}` and landed in the account's ROOT Sent,
 * while "Projects" was created at the root with no `Gmail` above it. The wizard
 * offered a choice (owner decision 2026-08-16) that this connector silently
 * ignored, while the IMAP and WebDAV targets — which read `path` first —
 * honoured it. That asymmetry is the bug; the order is the fix.
 *
 * **Split on `/`, and only on `/`.** JMAP has no path property at all (RFC 8621
 * expresses hierarchy as `parentId`), so the mapping from our path strings to a
 * tree is ours to define, and `/` is the only separator we actually control:
 * `parseTargetFolderPrefix` enforces it for the prefix and rejects a backslash.
 * A SOURCE path uses the source server's own delimiter, and the ledger knows the
 * folder by it, so it is passed through verbatim. A Gmail or Dovecot-with-`/`
 * source nests by its path. One with another delimiter says where the folder
 * stands beside it (`MailFolder.place`), and `ensureMailbox` goes by that.
 *
 * That flattening was its own bug, incidentally: `name || path` made a source
 * `Archive/2024` into a ROOT mailbox called `2024`, so two folders of the same
 * leaf name under different parents collided into one.
 */
function targetSegments(folder: MailFolder): ReadonlyArray<string> {
  const raw = folder.path || folder.name || '';
  const segments = raw
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  if (segments.length === 0) {
    // Never silently invent one (hard rule 9): a folder with no name is a
    // source bug, and guessing here would write mail somewhere arbitrary.
    throw new Error(
      `Cannot place a mailbox for a folder with no path or name: ${JSON.stringify(folder)}`,
    );
  }
  return segments;
}

/**
 * A letter's Message-ID as `Email/get` answers its headers, or `''`. An array of
 * `{name, value}` by the standard; a record of names is taken too.
 *
 * THE LAST, OF A LETTER WITH TWO (0092 T8, 2026-12-31). A mail server goes by the last
 * (its ENVELOPE, and RFC 8621 §4.1.3 of any header), so the ledger knows the letter by
 * that one. Read by its first here, the check found it missing, and one too many. Of
 * those that name something: an empty one stays in a letter that was given an id
 * (`ensureMessageId`), and is none.
 */
function messageIdOf(headers: unknown): string {
  if (Array.isArray(headers)) {
    const ids = (headers as Array<{ name: string; value: string }>).filter((h) => h.name.trim().toLowerCase() === 'message-id' && isUsableMessageId(h.value));
    return unfolded(ids[ids.length - 1]?.value ?? '').trim();
  }
  const record = (headers ?? {}) as Record<string, string>;
  return record['Message-ID'] || record['message-id'] || '';
}

/** When a letter was sent, by the `Date:` line among its headers as `Email/get` answers them (0092 T17). */
function sentAtOf(headers: unknown): number | undefined {
  return Array.isArray(headers) ? inSeconds(dateLineOf(headers as Array<{ name: string; value: string }>)) : undefined;
}

/**
 * The mailbox called `name` directly under `parentId`, or undefined.
 *
 * Name matching is EXACT (case-insensitively) and scoped to one parent, rather
 * than the account-wide search this replaced. Both halves matter: JMAP's own
 * `Mailbox/query` name filter is a CONTAINS match, which answers "Sent Items"
 * for a query of "Sent"; and an account-wide match would adopt the root "Sent"
 * for a `Gmail/Sent` that is supposed to be a different mailbox.
 *
 * `parentId` is compared with `?? null` on both sides because servers differ on
 * whether a root mailbox reports `parentId: null` or omits the property, and
 * those are the same fact.
 *
 * A name match on a mailbox holding a DIFFERENT role is refused: a source
 * "Archive" must not land in a mailbox that is the account's Sent and merely
 * happens to be called Archive. A ROLELESS source folder named like a role
 * mailbox is a different case and IS adopted — `ImapFlowSource` reports
 * `specialUse` from the server's LIST attributes only, so a server advertising
 * no SPECIAL-USE gives us 'normal' for its own "Sent", and refusing that would
 * create a second one beside it.
 */
function matchChild(
  mailboxes: readonly Mailbox[],
  name: string,
  parentId: string | null,
  role?: string,
): Mailbox | undefined {
  const wanted = name.toLowerCase();
  return mailboxes.find(
    (m) =>
      (m.parentId ?? null) === parentId &&
      m.name?.toLowerCase() === wanted &&
      !(m.role && role && m.role.toLowerCase() !== role.toLowerCase()),
  );
}

/**
 * Convert our MailKeyword format to JMAP keyword format.
 */
function kindToJmapKeyword(keyword: MailKeyword): string {
  // JMAP uses $seen, $flagged, etc. directly
  return keyword;
}
