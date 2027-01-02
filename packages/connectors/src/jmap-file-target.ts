// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Files as a JMAP target — workplan 0031 T3.
 *
 * WHY THIS EXISTS AT ALL. Stalwart already serves files over WebDAV and
 * `webdav-target-writer.ts` works. What this buys is the thing the owner
 * decided 0031 for: ONE PROTOCOL PER TARGET — one credential, one failure
 * mode, one set of semantics per migration. WebDAV is not being replaced;
 * Nextcloud and openDesk do not speak JMAP for this domain and their targets
 * stay exactly as they are.
 *
 * ============================================================================
 * THE TWO FINDINGS FROM THE SPIKE THAT THIS FILE IS BUILT AROUND
 * ============================================================================
 *
 * **1. A `FileNode` has no path.** Its identity is `name` + `parentId` — a
 * chain — while `fileNaturalKeyHash()` hashes a normalised PATH. So every
 * natural key here comes out of `reconstructFileNodePath()`
 * (`@openmig/shared`), which walks the chain into the exact shape
 * `webdav-source.ts`'s `toRelativePath` produces and REFUSES rather than
 * guesses. Nothing in this file re-implements path handling, deliberately: if
 * the two producers differed by one byte every file would re-copy on every
 * pass, and every write would succeed while it happened (hard rule 1). Path
 * normalisation has already caused four silent-mismatch bugs in this repo.
 *
 * **2. The blobId you upload is NOT the blobId the node carries.** Stalwart
 * re-issues the handle once the blob is attached to a node — the spike
 * uploaded `eda…udrxi0gbq` and read back `cc2…gaqmai` on 2026-08-06. Any code
 * that keeps the upload's blobId in order to fetch the content later is
 * holding a handle the store does not use. So `contentHashFor` reads the
 * blobId OFF THE NODE, every time. Getting this wrong does not fail at write
 * time; it surfaces as §20 checksum samples quietly returning
 * `checksumUnavailable`, which is a check that looks like it ran.
 *
 * ============================================================================
 * WHAT THIS DOMAIN GETS THAT CONTACTS DOES NOT
 * ============================================================================
 *
 * A `ContactCard` carries no handle back to the source bytes, so
 * `JmapContactTarget` has no §20 content leg at all and says so. A `FileNode`
 * carries `blobId` AND `size`, both proven real by the spike (`size: 27`
 * matching the bytes uploaded, `type: "text/plain"` matching the upload). So
 * files over JMAP are verified exactly as files over WebDAV are: counts, bytes
 * AND content checksums. No narrowing needs stating for this transport.
 *
 * ============================================================================
 * TRANSPORT, SHARED WITH THE OTHER TWO JMAP WRITERS
 * ============================================================================
 *
 * The session's advertised `apiUrl` is `https://0.0.0.0/jmap/` — unroutable —
 * so every URL here is rebuilt from the `baseUrl` we were actually given.
 * Rate limits are waited out rather than turned into failed items. And a
 * METHOD-LEVEL JMAP error arrives as `["error", {...}]` inside an HTTP 200
 * (RFC 8620 §3.6.2): returning it as if it were the result turns a refused
 * query into `{ list: undefined }`, which reads as an EMPTY TARGET and gets
 * reported as total data loss. That bug was fixed in the mail writer and is
 * not being re-introduced here.
 *
 * @see docs/workplans/0031-jmap-full-target.md — T3 and the two spike rungs
 * @see packages/shared/src/jmap-file-path.ts — the path reconstruction
 */

import { loadJmapSession } from './jmap-session.ts';
import { doorOf } from './http-rate-limit.ts';
import { assertAPlace, listAll, mostInOneGet } from './jmap-list-all.ts';
import { jmapPool, jmapQuotaAnnounced, readJmapCapacity } from './jmap-quota.ts';
import type {
  DestinationCapacity,
  FileBody,
  FileTargetWriter,
  FileFolder,
  RawFileItem,
  UpsertResult,
  UpsertOptions,
  TargetReindexer,
  StandsAs,
  TargetPresenceCheck,
  TargetStandsAs,
  TargetEntry,
  RemovalResult,
  FileNodeRef,
  WhatStandsThere,
  LooksBeforeItRemoves,
  PlaceMade,
  PlaceRemoval,
  TargetPlaces,
} from '@openmig/shared';
import { parseRetryAfterMs, log, fileContentHash, hashOfFile, hashedOnTheWay, whoHasTheName, streamingFileContentHash, reconstructFileNodePath, fileNodeIndex, markNeedsDecision, STREAMED_REQUEST_INIT, withFailureCategory, withoutEither, loggableWords, aboutThese, aFileHasTheNameOf, aFolderHasTheNameOf, hasAnotherName, wouldNotMakeIt } from '@openmig/shared';
import { tenantFetch } from '@openmig/shared/reachable-host';
import { createHash } from 'node:crypto';

/** A size as a file manager writes it: one decimal, in KB, MB or GB. */
function sizeText(bytes: number): string {
  const KB = 1024;
  const MB = 1024 * KB;
  const GB = 1024 * MB;
  if (bytes >= GB) return `${(bytes / GB).toFixed(1)} GB`;
  if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`;
  return `${(bytes / KB).toFixed(1)} KB`;
}

/**
 * The refusal for a file larger than this JMAP server takes in one upload
 * (workplan 0143 T3b).
 *
 * The server says how large an upload it accepts, `maxSizeUpload` in its
 * session's core capability, and would refuse a larger one after the whole
 * file had been read from the source and sent. So the file is refused here,
 * before a byte is read: which file, how large, the server's own limit, that
 * nothing happened, and what would let it through. It is the target's answer
 * (`target_refused`), and trying again gives the same one, so it waits for a
 * person rather than being tried again every pass.
 *
 * Until T3b a file the source handed over as a stream was refused here at
 * 8 MB, whatever the server took (T3a): this target could not send a stream.
 */
export function tooLargeForThisJmapServer(path: string, sizeBytes: number, maxSizeUpload: number): Error {
  const error = new Error(
    `${path} is ${sizeText(sizeBytes)}. This JMAP server takes files up to ${sizeText(maxSizeUpload)} ` +
      'in one upload, so it would refuse this one. Nothing was copied and nothing was changed; every ' +
      "other file continues. Raise the server's upload limit, or copy this file to a WebDAV target, " +
      'such as Nextcloud.',
  );
  markNeedsDecision(error);
  return withFailureCategory('target_refused', error);
}

/** See `jmap-target.ts` — same server, same reasoning, same numbers. */
const RATE_LIMIT_ATTEMPTS = 5;
const RATE_LIMIT_BASE_BACKOFF_MS = 1000;

/**
 * The ONLY property list this file uses for reading nodes, as the FileNode
 * draft Stalwart v0.16 speaks names them.
 *
 * `blobId` is in it for the reason in the header: the stored handle is not the
 * uploaded one, so anything that wants the content has to ask the node. `size`
 * is in it because it is what lets verification report `totalBytesTarget` as a
 * measurement rather than an estimate. `parentId` and `name` are the identity
 * the path is reconstructed from — omit either and every key is wrong.
 */
const NODE_PROPERTIES = ['id', 'parentId', 'name', 'nodeType', 'blobId', 'size', 'type'] as const;

/**
 * THE TWO FILENODE DRAFTS THIS WRITER HAS MET ON THE WIRE.
 *
 * Stalwart v0.16 speaks the draft it shipped with: a node's kind is `nodeType`
 * (`"file"`, `"directory"`), its media type is `type`, and a create that sends
 * `@type` is refused with `invalidProperties: ["@type"]` (the spike). From
 * v1.0 it speaks a newer draft (draft-ietf-jmap-filenode-18 at 1.0.0, -20 by
 * 1.1.0): the kind is `@type` (`"File"`, `"Directory"`), REQUIRED on create
 * (`@type is required on creation.`), and the media type is `mediaType`.
 * `nodeType` and `type` are not properties there at all: asked for, they are
 * dropped from the answer, so every node would read as neither kind; sent,
 * they are refused. Read at v1.1.1, `crates/jmap-proto/src/object/file_node.rs`
 * and `crates/jmap/src/file/set.rs` (2026-11-20).
 *
 * The newer draft says which it is: the account's filenode capability carries
 * `supportedNodeTypes`, which the older one does not. That is what picks the
 * wire, once per session, never a guess from a node's shape.
 *
 * The v0.16 wire is exactly what this file sent before the newer one existed,
 * byte for byte, so the fingerprints recorded against a v0.16 server (the
 * ownership guard, `fingerprintOf`) still match what it is asked for.
 */
interface NodeWire {
  /** What `FileNode/get` asks for. */
  readonly properties: ReadonlyArray<string>;
  /** The property that says what kind of node it is. */
  readonly kindKey: 'nodeType' | '@type';
  /** Its value for a file, and for a directory. */
  readonly file: string;
  readonly directory: string;
  /** The property a file's media type is written to. */
  readonly mediaTypeKey: 'type' | 'mediaType';
  /** Does a create send the kind? The older draft refuses it, the newer requires it. */
  readonly sendsKind: boolean;
}

const V016_WIRE: NodeWire = {
  properties: NODE_PROPERTIES,
  kindKey: 'nodeType',
  file: 'file',
  directory: 'directory',
  mediaTypeKey: 'type',
  sendsKind: false,
};

const TYPED_WIRE: NodeWire = {
  properties: ['id', 'parentId', 'name', '@type', 'blobId', 'size', 'mediaType'],
  kindKey: '@type',
  file: 'File',
  directory: 'Directory',
  mediaTypeKey: 'mediaType',
  sendsKind: true,
};

/**
 * Which draft the session's account speaks: the newer one when its filenode
 * capability lists `supportedNodeTypes`, the v0.16 one otherwise.
 */
function wireOf(session: JmapSession, accountId: string): NodeWire {
  const capability = session.accounts?.[accountId]?.accountCapabilities?.['urn:ietf:params:jmap:filenode'];
  return Array.isArray(capability?.supportedNodeTypes) ? TYPED_WIRE : V016_WIRE;
}

/** The capabilities every request here declares. */
const USING = ['urn:ietf:params:jmap:core', 'urn:ietf:params:jmap:filenode'] as const;

/** Connection details. Same shape as the other two JMAP writers, deliberately. */
export interface JmapFileTargetConfig {
  readonly baseUrl: string;
  readonly username: string;
  readonly password: string;
  /** Optional well-known discovery path (default: /.well-known/jmap). */
  readonly wellKnownPath?: string;
}

/** A FileNode as it comes off the wire, in either draft (`NodeWire`). */
interface FileNode {
  readonly id: string;
  readonly parentId?: string | null;
  readonly name?: string;
  readonly nodeType?: string;
  readonly '@type'?: string;
  readonly blobId?: string | null;
  readonly size?: number | null;
  readonly type?: string | null;
  readonly mediaType?: string | null;
  /** What the account has this folder for, as its bin. Of the newer draft alone, and asked only where that matters (`removePlace`). */
  readonly role?: string | null;
}

interface NodeGetResponse {
  readonly list?: ReadonlyArray<FileNode>;
  readonly notFound?: ReadonlyArray<string>;
}

interface NodeSetResponse {
  readonly created?: Record<string, { id: string; blobId?: string }>;
  readonly updated?: Record<string, unknown>;
  readonly destroyed?: ReadonlyArray<string>;
  readonly notCreated?: Record<string, { type: string; description?: string }>;
  readonly notUpdated?: Record<string, { type: string; description?: string }>;
  readonly notDestroyed?: Record<string, { type: string; description?: string }>;
}

interface JmapSession {
  readonly accounts?: Record<
    string,
    {
      id?: string;
      name?: string;
      email?: string;
      /** RFC 8620 §2: per-account capability objects; the filenode one says which draft (`wireOf`). */
      accountCapabilities?: Record<string, { readonly supportedNodeTypes?: unknown } | undefined>;
    }
  >;
  readonly primaryAccounts?: Record<string, string>;
  readonly downloadUrl?: string;
  /** RFC 8620 §2: the core capability carries the largest upload, in octets. */
  readonly capabilities?: Record<string, { readonly maxSizeUpload?: unknown } | undefined>;
}

/**
 * One read of the account's whole file tree, indexed and keyed the way the
 * ledger keys it.
 *
 * `files` is natural key (root-relative path) -> node; `directories` is the
 * same for directory nodes. Both are needed and they are kept apart on
 * purpose: a directory sitting where a file must go is a conflict this writer
 * must refuse rather than paper over, exactly as the WebDAV writer does, and
 * one combined map would make the two indistinguishable.
 */
interface TreeSnapshot {
  readonly nodes: Map<string, FileNodeRef>;
  readonly files: Map<string, FileNode>;
  readonly directories: Map<string, FileNode>;
}

/**
 * For how long it is taken that a folder is where it was: a run over thousands of files asks it for each of them. Short, for over JMAP an old
 * copy goes for good: somebody who puts the new folder in the trash at that moment loses what goes before this is asked again.
 */
const A_FOLDER_STANDS_FOR_MS = 5_000;

export class JmapFileTarget implements FileTargetWriter, TargetReindexer, TargetPresenceCheck, TargetStandsAs, LooksBeforeItRemoves, TargetPlaces {
  readonly looksBeforeItRemoves = true as const;
  /** Who is told of each folder that this writer makes (`tellWhatYouMake`). */
  private told: ((made: PlaceMade) => Promise<void>) | undefined;
  private readonly config: JmapFileTargetConfig;
  /** Where a folder is, as `folderNow` found it. */
  private readonly foldersNow = new Map<string, { readonly at: number; readonly path: Promise<string | undefined> }>();
  private accountId: string | null = null;
  private apiUrl: string | null = null;
  private authHeader: string | null = null;
  private downloadUrlTemplate: string | null = null;
  /**
   * The largest file this server takes in one upload, as its session says
   * (`maxSizeUpload`). Unset when the session does not say: the server then
   * decides, and its refusal is the failure (0143 T3b).
   */
  private maxSizeUpload: number | undefined;
  /** The most nodes this server gives in one answer: `readTree`. */
  private mostInOneGet = Number.POSITIVE_INFINITY;
  /** Which FileNode draft the account speaks, read from its session at connect (`wireOf`). */
  private wire: NodeWire = V016_WIRE;
  private connectPromise: Promise<void> | null = null;
  /** Whether the session lists `urn:ietf:params:jmap:quota` (workplan 0171 T9). */
  private quotaAnnounced = false;
  /**
   * The account's file tree as of the first read this pass.
   *
   * Held as a PROMISE so concurrent items coalesce onto one enumeration rather
   * than racing to build it N times, and `undefined` INSIDE the promise means
   * "could not be built" — never "the account is empty". The difference is the
   * whole ballgame: an empty tree reads as "the target holds nothing", which
   * would make us write everything a second time.
   */
  private treeSnapshot: Promise<TreeSnapshot | undefined> | null = null;

  constructor(config: JmapFileTargetConfig) {
    this.config = config;
  }

  // ---------------------------------------------------------------------
  // Session
  // ---------------------------------------------------------------------

  /**
   * Self-connect on first use, single-flight.
   *
   * `FileTargetWriter` has no `connect()` and the sync path never calls the
   * concrete one, so a writer that waits to be connected throws on every
   * write. Same lesson, same fix as `JmapTargetWriter` and
   * `JmapContactTarget`. A failed connect is not cached, so the next call
   * retries.
   */
  private async ensureConnected(): Promise<void> {
    if (this.accountId && this.apiUrl && this.authHeader) return;
    if (!this.connectPromise) {
      this.connectPromise = this.connect().catch((err: unknown) => {
        this.connectPromise = null;
        throw err;
      });
    }
    await this.connectPromise;
  }

  async connect(): Promise<void> {
    this.authHeader = `Basic ${Buffer.from(`${this.config.username}:${this.config.password}`).toString('base64')}`;
    const sessionUrl = `${this.config.baseUrl}${this.config.wellKnownPath ?? '/.well-known/jmap'}`;
    // `loadJmapSession`, NOT `JamClient.loadSession`. That helper never checks
    // `response.ok`, so a 401 carrying a JSON body resolves as a session with no
    // accounts — and the guard below then blames account resolution for what was
    // only ever a rejected credential. No data was ever at risk (the guard does
    // its job); the DIAGNOSIS was wrong, which costs the reader time exactly
    // when a connection is broken. See `jmap-session.ts`.
    const session = (await loadJmapSession(sessionUrl, this.authHeader)) as JmapSession;

    // The session's own `apiUrl` is IGNORED, and that is not an oversight:
    // Stalwart advertises `https://0.0.0.0/jmap/`, which is unroutable. The
    // mail writer has said so since 0001 and the spike proved it again on
    // 2026-08-05. Rebuild from the base URL we were actually given.
    this.apiUrl = this.config.baseUrl.endsWith('/')
      ? `${this.config.baseUrl}jmap`
      : `${this.config.baseUrl}/jmap`;

    // The download template's PATH is the server's to define and cannot be
    // guessed — see `blobDownloadUrl`. Its HOST is not trusted, for the same
    // reason `apiUrl` is not.
    this.downloadUrlTemplate = typeof session.downloadUrl === 'string' ? session.downloadUrl : null;

    // Read from the session, never assumed: what one server takes is not what
    // another does, and the demo Stalwart's is whatever it is configured to.
    const maxSizeUpload = session.capabilities?.['urn:ietf:params:jmap:core']?.maxSizeUpload;
    this.maxSizeUpload =
      typeof maxSizeUpload === 'number' && Number.isFinite(maxSizeUpload) && maxSizeUpload > 0
        ? maxSizeUpload
        : undefined;

    // Resolve the account by MATCHING the configured address, never by taking
    // the first one. Writing a customer's files into somebody else's account
    // is the worst thing this file could do, and it is one loose
    // `Object.keys(...)[0]` away — which is exactly how it once happened on
    // the mail side.
    let resolved: string | undefined;
    for (const [id, info] of Object.entries(session.accounts ?? {})) {
      if (info.email === this.config.username || info.name === this.config.username) {
        resolved = id;
        break;
      }
    }
    resolved ??= session.primaryAccounts?.['urn:ietf:params:jmap:filenode'];

    if (!resolved) {
      throw new Error(
        `Could not resolve a JMAP filenode account for '${this.config.username}'. The session ` +
          `advertises ${Object.keys(session.accounts ?? {}).length} account(s) and no ` +
          `primaryAccounts entry for urn:ietf:params:jmap:filenode. Refusing to proceed rather ` +
          `than guess which account to write a customer's files into.`,
      );
    }
    this.mostInOneGet = mostInOneGet(session);
    this.accountId = resolved;
    this.wire = wireOf(session, resolved);
    this.quotaAnnounced = jmapQuotaAnnounced(session, resolved);
  }

  /**
   * The account's free space (workplan 0171 T9), read with `Quota/get` as the
   * mail writer reads it: the same account is the same pool, so mail and
   * files written to it are added together against one number.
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

  // ---------------------------------------------------------------------
  // Transport
  // ---------------------------------------------------------------------

  /**
   * `fetch`, but a target that answers "too many requests" is waited out
   * rather than turned into a failed item. See `jmap-target.ts` for the
   * measurements behind the numbers; a 429 is the server asking for a pause,
   * and the only correct response to that is to pause.
   *
   * A request whose body is a STREAM is handed over as a factory, called once
   * per attempt (0143 T3b): a stream is spent by the first send, and sending
   * it again would fail the retry rather than make it. `FileBody.open()` gives
   * each attempt a fresh read from the start.
   */
  private async fetchWithRateLimitRetry(
    url: string,
    init: RequestInit | (() => Promise<RequestInit>),
  ): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      const response = await tenantFetch(url, typeof init === 'function' ? await init() : init);
      const rateLimited = response.status === 429 || response.status === 503;
      if (!rateLimited || attempt >= RATE_LIMIT_ATTEMPTS - 1) return response;

      const header = response.headers.get('retry-after');
      const waitMs = header
        ? parseRetryAfterMs(header)
        : RATE_LIMIT_BASE_BACKOFF_MS * 2 ** attempt + Math.random() * 500;
      await response.text().catch(() => undefined);
      log.warn(
        `[jmap-files] ${response.status} from ${doorOf(url)}; waiting ` +
          `${Math.round(waitMs)}ms before retry ${attempt + 2}/${RATE_LIMIT_ATTEMPTS}`,
      );
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  private async apiRequest<T>(method: string, args: Record<string, unknown>): Promise<T> {
    if (!this.apiUrl || !this.authHeader) throw new Error('Not connected to JMAP server');

    const response = await this.fetchWithRateLimitRetry(this.apiUrl, {
      method: 'POST',
      headers: {
        Authorization: this.authHeader,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ using: USING, methodCalls: [[method, args, 'c1']] }),
    });

    if (!response.ok) {
      // Read as TEXT first. A proxy or rate limiter answers with HTML, and
      // `response.json()` then throws a parse error saying nothing about the
      // status the server actually returned — the real failure replaced by a
      // misleading one (hard rule 9).
      const body = await response.text().catch(() => '');
      let detail = body.slice(0, 500);
      try {
        const parsed = JSON.parse(body) as { type?: string; detail?: string; description?: string };
        detail = `${parsed.type ?? 'unknown'} - ${parsed.description ?? parsed.detail ?? 'no description'}`;
      } catch {
        // Not JSON; the truncated body is the best description available.
      }
      throw new Error(`JMAP ${method} failed: HTTP ${response.status} - ${detail}`);
    }

    const result = (await response.json()) as { methodResponses?: Array<unknown[]> };
    const first = result.methodResponses?.[0];
    if (!first || !Array.isArray(first) || first.length < 2) {
      throw new Error(`Invalid JMAP response format for ${method}`);
    }

    // A method-level error arrives as ["error", {...}] inside methodResponses
    // with HTTP 200 (RFC 8620 §3.6.2). Returning `first[1]` blindly hands that
    // error object back AS IF it were the result, so a refused query becomes
    // `{ list: undefined }`, enumeration yields nothing, and verification
    // reads the target as EMPTY — reported as total data loss.
    if (first[0] === 'error') {
      const err = first[1] as { type?: string; description?: string };
      throw new Error(
        `JMAP ${method} failed: ${err?.type ?? 'unknown'}` +
          (err?.description ? ` - ${err.description}` : ''),
      );
    }
    return first[1] as T;
  }

  // ---------------------------------------------------------------------
  // The tree
  // ---------------------------------------------------------------------

  /** Every node of the account, and what is asked of each beside what a version is made of. */
  private async everyNode(alsoAsk: ReadonlyArray<string> = [], orThrow?: 'or throw'): Promise<ReadonlyArray<FileNode>> {
    await this.ensureConnected();
    return listAll<FileNode>(
      (method, args) => this.apiRequest(method, args),
      'FileNode',
      { accountId: this.accountId!, mostInOneGet: this.mostInOneGet },
      [...this.wire.properties, ...alsoAsk],
      orThrow,
    );
  }

  /**
   * Read the account's whole file tree and key it the way the ledger does.
   *
   * The whole of it, also when it holds more nodes than the server gives in one
   * answer (`jmap-list-all.ts`): a tree with a folder missing has no path for
   * what is in that folder.
   */
  private async readTree(): Promise<TreeSnapshot> {
    const raw = await this.everyNode();

    const refs: FileNodeRef[] = [];
    for (const node of raw) {
      if (typeof node.id !== 'string' || typeof node.name !== 'string') {
        // Identity is `name` + `parentId`. A node missing either cannot be
        // keyed, and keying it by its JMAP id would report a file that IS
        // there as missing — the ADR-0020 failure mode.
        throw new Error(
          `FileNode ${String(node.id)} on the target has no name; it cannot be keyed for ` +
            `verification, and keying it by its JMAP id would report a file that IS there as ` +
            `missing.`,
        );
      }
      refs.push({ id: node.id, name: node.name, parentId: node.parentId ?? null });
    }
    const nodes = fileNodeIndex(refs);

    const files = new Map<string, FileNode>();
    const directories = new Map<string, FileNode>();
    for (const node of raw) {
      const kind = nodeKind(node, this.wire);
      const path = reconstructFileNodePath(node.id, nodes);
      if (!path.ok) {
        // Refuse loudly. A partial or guessed path is a well-formed string
        // that hashes to something no other transport will ever produce, so
        // the item would copy again on every single pass, forever, silently.
        throw new Error(
          `Cannot key FileNode ${node.id} on the target: ${path.reason} Nothing on this account ` +
            `can be compared against the ledger until that is resolved.`,
        );
      }
      (kind === 'directory' ? directories : files).set(path.path, node);
    }
    return { nodes, files, directories };
  }

  /**
   * The tree, read once per writer instance.
   *
   * Returns `undefined`, never an empty snapshot, when the account cannot be
   * enumerated — the caller then probes per item, which is slower and still
   * correct. A silent empty snapshot would be indistinguishable from an empty
   * account and would make this writer copy everything a second time.
   */
  private async tree(): Promise<TreeSnapshot | undefined> {
    this.treeSnapshot ??= this.readTree().catch((err: unknown) => {
      log.warn(
        `[jmap-files] could not enumerate the target account ` +
          `(${loggableWords(err)}); falling back to a per-file ` +
          `existence check`,
      );
      return undefined;
    });
    return this.treeSnapshot;
  }

  /** Forget the cached tree, so the next read sees what we just wrote. */
  private invalidateTree(): void {
    this.treeSnapshot = null;
  }

  /** A node's kind, in the property and spelling this account's draft uses (`NodeWire`). */
  private kindOf(kind: 'file' | 'directory'): Pick<FileNode, 'nodeType' | '@type'> {
    const value = kind === 'file' ? this.wire.file : this.wire.directory;
    return this.wire.kindKey === '@type' ? { '@type': value } : { nodeType: value };
  }

  /** The kind a create sends: nothing to the v0.16 draft, which refuses it; `@type` to the newer one, which requires it. */
  private kindOnCreate(kind: 'file' | 'directory'): Pick<FileNode, '@type'> {
    return this.wire.sendsKind ? { '@type': kind === 'file' ? this.wire.file : this.wire.directory } : {};
  }

  /**
   * The source's media type, under the name this account's draft gives it;
   * nothing when the source gave none. To the v0.16 draft as it always was;
   * to the newer one by its essence alone (`mediaTypeEssence`).
   */
  private mediaTypeOf(raw: RawFileItem): Pick<FileNode, 'type' | 'mediaType'> {
    if (!raw.item.mimeType) return {};
    if (this.wire.mediaTypeKey === 'type') return { type: raw.item.mimeType };
    const essence = mediaTypeEssence(raw.item.mimeType);
    return essence ? { mediaType: essence } : {};
  }

  /**
   * Record something we just created into the cached tree.
   *
   * Cheaper than invalidating, and not merely as an optimisation: creating a
   * three-deep folder would otherwise re-read the whole account once per
   * segment, and each of those reads is the one call this connector cannot
   * page. The snapshot is ours and we know exactly what changed.
   */
  private remember(path: string, node: FileNode, snapshot: TreeSnapshot | undefined): void {
    if (!snapshot) return;
    snapshot.nodes.set(node.id, {
      id: node.id,
      name: node.name ?? lastSegment(path),
      parentId: node.parentId ?? null,
    });
    (nodeKind(node, this.wire) === 'directory' ? snapshot.directories : snapshot.files).set(path, node);
  }

  // ---------------------------------------------------------------------
  // Directories
  // ---------------------------------------------------------------------

  /**
   * Ensure a directory exists; return its node id.
   *
   * The empty path is the account's file root, which has no node of its own —
   * a root-level node carries `parentId: null`. `''` is therefore returned to
   * mean exactly that, and `parentIdFor` turns it back into `null`.
   */
  async ensureDirectory(folder: FileFolder): Promise<string> {
    await this.ensureConnected();
    return this.ensureDirectoryPath(normalizeRelativePath(folder.path));
  }

  /**
   * Create every missing segment of `path`, root first, and return the leaf's
   * node id (`''` for the root itself).
   *
   * Intermediate directories are created rather than assumed: the sync loop
   * calls `ensureDirectory` per SOURCE folder, and a file whose parent folder
   * was never listed still has to land somewhere. WebDAV gets this for free —
   * a path is a path — and JMAP does not, because a node without a parent is
   * a node in a different place.
   */
  private async ensureDirectoryPath(path: string): Promise<string> {
    if (path === '') return '';

    const segments = path.split('/').filter((s) => s !== '');
    let parentId: string | null = null;
    let walked = '';

    for (const segment of segments) {
      walked = walked === '' ? segment : `${walked}/${segment}`;
      const snapshot = await this.tree();

      const asFile = snapshot?.files.get(walked);
      if (asFile) {
        // A file sitting where a directory has to go. The mirror of the
        // WebDAV writer's directory-over-file conflict, and refused for the
        // same reason: replacing it would destroy the customer's data and
        // adopting it would record a directory that is not one.
        throw aFileHasTheNameOf(walked);
      }

      const existing = snapshot?.directories.get(walked);
      if (existing) {
        parentId = existing.id;
        continue;
      }

      parentId = await this.createDirectory(segment, parentId, walked, snapshot);
    }

    return parentId ?? '';
  }

  /** One `FileNode/set` create for a directory, adopting an `alreadyExists`. */
  private async createDirectory(
    name: string,
    parentId: string | null,
    fullPath: string,
    snapshot: TreeSnapshot | undefined,
  ): Promise<string> {
    const response = await this.apiRequest<NodeSetResponse>('FileNode/set', {
      accountId: this.accountId,
      // `@type` only where the draft asks for it (`NodeWire`): Stalwart v0.16
      // refused it with `invalidProperties: ["@type"]` during the spike, and
      // v1 refuses a create without it.
      create: { '0': { ...this.kindOnCreate('directory'), name, parentId } },
    });

    const id = response.created?.['0']?.id;
    if (id) {
      this.remember(fullPath, { id, name, parentId, ...this.kindOf('directory') }, snapshot);
      await this.told?.({ targetId: id, name, depth: fullPath.split('/').length - 1 });
      return id;
    }

    const failure = response.notCreated?.['0'];
    if (failure?.type === 'alreadyExists') {
      // The server reaching the outcome we wanted. Re-read and find it by
      // PATH — never by picking a node, which is how a customer's files end
      // up filed under something they did not ask for.
      this.invalidateTree();
      const again = await this.tree();
      const found = again?.directories.get(fullPath);
      if (found) return found.id;
    }
    const refused = new Error(
      `FileNode/set could not create directory '${fullPath}': ${failure?.type ?? 'no id returned'}` +
        (failure?.description ? ` - ${failure.description}` : ''),
    );
    throw failure ? wouldNotMakeIt(refused, [fullPath]) : aboutThese(refused, [fullPath]);
  }

  // ---------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------

  /**
   * Idempotently write one file.
   *
   * The natural key is the root-relative path — exactly what
   * `fileNaturalKeyHash` hashes — and on this transport it is RECONSTRUCTED
   * from the node's parent chain rather than read off a field, because a
   * FileNode has no path. That is what makes a mapping switchable between this
   * target and the WebDAV one without re-copying anything (hard rule 1).
   *
   * `parentId` is ignored, exactly as the WebDAV writer ignores it: the
   * natural key handed to us is already root-relative AND self-contained — it
   * includes its own containing folders — so combining it with a parent would
   * double the prefix.
   */
  async upsertFile(
    _parentId: string,
    raw: RawFileItem,
    options?: UpsertOptions,
  ): Promise<UpsertResult> {
    await this.ensureConnected();
    const naturalKey = normalizeRelativePath(raw.item.path);
    if (naturalKey === '') {
      throw new Error('Refusing to write a file with an empty path: it has no natural key.');
    }

    // UPDATE PATH. Reached only for an item WE copied whose source has since
    // changed — `runDomainSync` decides that, never this writer.
    if (options?.overwrite) {
      return this.rewriteFile(raw, naturalKey, options.expectedTargetVersion, options.copyAt);
    }

    const snapshot = await this.tree();

    if (snapshot?.directories.has(naturalKey)) {
      // A DIRECTORY where this file has to go. Writing over it would destroy
      // it; adopting it would record an item whose content was never written.
      // There is no third answer this writer can give on its own, so it fails
      // the item and the operator decides — exactly the shape per-item failure
      // isolation exists for.
      throw aFolderHasTheNameOf(naturalKey);
    }

    const existing = (snapshot ?? (await this.readTree())).files.get(naturalKey);
    // Already on the target under our natural key: not written, ADOPTED.
    // A distinct fact from a ledger fast-path skip, and it has to be visible
    // before a cutover — see `UpsertResult.adopted`.
    if (existing) return this.adopt(existing, naturalKey, raw);

    // Before any folder is made for it: a file the server would refuse leaves
    // nothing behind on the target.
    this.refuseAboveServerLimit(naturalKey, raw);
    const parentNodeId = await this.ensureDirectoryPath(parentPathOf(naturalKey));
    if (!raw.content && !raw.body) {
      // A file with no bytes is not the same thing as an empty file, and the
      // sync loop already refuses to hand one over (`runFileSync`'s fetchRaw).
      // Writing a zero-byte node in its place would be a silent empty copy of
      // somebody's file — the worst failure this code can produce.
      throw new Error(
        `No content for ${naturalKey}; refusing to create an empty node in its place.`,
      );
    }

    const { blobId, contentHash } = await this.upload(raw);
    const response = await this.apiRequest<NodeSetResponse>('FileNode/set', {
      accountId: this.accountId,
      create: {
        '0': {
          ...this.kindOnCreate('file'),
          name: lastSegment(naturalKey),
          parentId: parentIdFor(parentNodeId),
          blobId,
          ...this.mediaTypeOf(raw),
        },
      },
    });

    const createdId = response.created?.['0']?.id;
    if (!createdId) {
      const failure = response.notCreated?.['0'];
      // `alreadyExists` is the SERVER reaching the outcome we wanted. The
      // snapshot is taken once per pass, so the window between "not in the
      // snapshot" and this write is a whole pass wide — the server, not our
      // snapshot, is what actually guarantees no second copy here.
      if (failure?.type === 'alreadyExists') {
        this.invalidateTree();
        const found = (await this.readTree()).files.get(naturalKey);
        if (found) return this.adopt(found, naturalKey, raw);
      }
      throw new Error(
        `FileNode/set refused ${naturalKey}: ${failure?.type ?? 'no id returned'}` +
          (failure?.description ? ` - ${failure.description}` : ''),
      );
    }

    this.remember(
      naturalKey,
      {
        id: createdId,
        name: lastSegment(naturalKey),
        parentId: parentIdFor(parentNodeId),
        ...this.kindOf('file'),
      },
      snapshot,
    );
    // NOT `response.created['0'].blobId`, even if the server volunteers one.
    // See `storedNodeVersion`, and the header: the handle the store uses is
    // the one on the NODE.
    const targetVersion = await this.storedNodeVersion(createdId);
    return {
      targetId: createdId,
      created: true,
      ...(targetVersion !== undefined ? { targetVersion } : {}),
      ...(contentHash !== undefined ? { contentHash } : {}),
    };
  }

  /** What stands there under the name of this file: the same file, or another one that has its name (0058 T23). */
  private async adopt(there: FileNode, naturalKey: string, raw: RawFileItem): Promise<UpsertResult> {
    const contentHash = await hashOfFile(raw);
    const nameTaken = await whoHasTheName(raw, naturalKey, async () => contentHash, async () => this.asItStandsThere(there, naturalKey));
    return { targetId: there.id, created: false, adopted: true, contentHash, ...nameTaken };
  }

  /** And which file has a name here (`FileTargetWriter.whatStandsAt`, 0058 T23). */
  async whatStandsAt(naturalKey: string): Promise<WhatStandsThere | undefined> {
    await this.ensureConnected();
    const there = ((await this.tree()) ?? (await this.readTree())).files.get(normalizeRelativePath(naturalKey));
    return there && this.asItStandsThere(there, naturalKey);
  }

  /** A node has no date of its file here. Where its server gives the blob another id, the two are held against each other once more. */
  private asItStandsThere(there: FileNode, naturalKey: string): WhatStandsThere {
    return {
      is: `${there.id}, ${there.blobId ?? '?'}, ${there.size ?? '?'} bytes`,
      sizeBytes: there.size ?? undefined,
      read: async () => {
        const bytes = await this.bytesOf({ naturalKey, targetId: there.id });
        if (typeof bytes === 'object') return bytes;
        if (typeof bytes === 'number' && (bytes >= 500 || bytes === 429 || bytes === 401)) throw new Error(`the file that stands there under this name could not be read: HTTP ${bytes}`);
        return undefined;
      },
    };
  }

  /**
   * Replace a file this writer already wrote.
   *
   * **The ownership guard is built rather than borrowed, and that is the point
   * of this method.** The WebDAV writer compares an ETag; a JMAP FileNode
   * exposes none. What it does expose is a `blobId`, which is the server's own
   * handle for the stored bytes and changes when they change — so the version
   * marker here is a fingerprint of the node AS STORED, re-read and
   * re-fingerprinted before any rewrite or removal. An owner who edited our
   * copy in the new system — which shadow migration positively invites — keeps
   * their edit (hard rule 2).
   */
  private async rewriteFile(
    raw: RawFileItem,
    naturalKey: string,
    expectedTargetVersion?: string,
    copyAt?: string,
  ): Promise<UpsertResult> {
    // By the node we wrote, whose name can be the one its file had (`UpsertOptions.copyAt`).
    const targetId = copyAt
      || ((await this.tree())?.files.get(naturalKey)?.id ?? (await this.findFileByNaturalKey('', naturalKey)));
    if (!targetId) {
      // Asked to rewrite something that is not there: somebody deleted the
      // copy on the target. Falling through to a create would be convenient
      // and wrong, and so was the throw this used to be (workplan 0168, found
      // on the way): it made the row `failed`, whose retry took the create
      // path and made the file again, one pass later, against arch §11.1
      // ("Target-side deletions are deliberately not repaired"). So it is
      // said, not thrown, as the JMAP contact writer says it: nothing written,
      // nothing created, and the loop counts the copy as gone from the target.
      return { targetId: '', created: false, goneFromTarget: true };
    }

    if (expectedTargetVersion !== undefined) {
      // A read that fails refuses the rewrite (0149 T3): see `nodeVersionBefore`.
      const current = await this.nodeVersionBefore('rewritten', targetId);
      // A node the snapshot named and the read did not find went in between:
      // gone from the target, as above.
      if (current === undefined) return { targetId, created: false, goneFromTarget: true };
      if (current !== expectedTargetVersion) {
        // Someone edited our copy. Not an error and deliberately not thrown:
        // a conflict is a fact about ownership, not a failure to migrate.
        return { targetId, created: false, conflicted: true };
      }
    }

    if (!raw.content && !raw.body) {
      throw new Error(`No content for ${naturalKey}; refusing to blank the node on the target.`);
    }
    this.refuseAboveServerLimit(naturalKey, raw);

    const { blobId, contentHash } = await this.upload(raw);
    const response = await this.apiRequest<NodeSetResponse>('FileNode/set', {
      accountId: this.accountId,
      update: {
        [targetId]: {
          blobId,
          ...this.mediaTypeOf(raw),
        },
      },
    });
    const failure = response.notUpdated?.[targetId];
    // Deleted between the look and the write: gone from the target, as above.
    if (failure?.type === 'notFound') {
      this.invalidateTree();
      return { targetId, created: false, goneFromTarget: true };
    }
    if (failure) {
      // HTTP 200 either way (RFC 8620 §3.6.2): a per-item refusal arrives in
      // `notUpdated`, not as a transport error. Not looking is how a rewrite
      // that did nothing gets counted as an update.
      throw new Error(
        `FileNode/set could not update ${targetId} (${naturalKey}): ${failure.type}` +
          (failure.description ? ` - ${failure.description}` : ''),
      );
    }

    // The node's identity did not change — same id, same path, same parent —
    // so the cached tree is still accurate. Only its blob moved, and the
    // fingerprint below is re-read rather than cached.
    const targetVersion = await this.storedNodeVersion(targetId);
    return {
      targetId,
      created: false,
      updated: true,
      ...(targetVersion !== undefined ? { targetVersion } : {}),
      ...(contentHash !== undefined ? { contentHash } : {}),
    };
  }

  /**
   * A file larger than this server takes in one upload is refused before a
   * byte is read (0143 T3b). See `tooLargeForThisJmapServer`.
   */
  private refuseAboveServerLimit(naturalKey: string, raw: RawFileItem): void {
    const sizeBytes = raw.content?.byteLength ?? raw.body?.sizeBytes;
    if (sizeBytes !== undefined && this.maxSizeUpload !== undefined && sizeBytes > this.maxSizeUpload) {
      throw tooLargeForThisJmapServer(naturalKey, sizeBytes, this.maxSizeUpload);
    }
  }

  /**
   * Upload the file's bytes so `FileNode/set` has a blob to attach: the bytes
   * the source read, or, for a file it handed over as a stream, the stream
   * (0143 T3b). With the fingerprint of a stream's bytes, taken on their way: nobody
   * holds them, so nobody else can take it, and its row said that the file is empty.
   */
  private async upload(raw: RawFileItem): Promise<{ readonly blobId: string; readonly contentHash?: string }> {
    if (!this.apiUrl || !this.authHeader) throw new Error('Not connected to JMAP server');
    // Built from the resolved apiUrl, not the session's `uploadUrl`, for the
    // same reason `connect()` ignores `apiUrl`: the advertised host is
    // unroutable on Stalwart.
    const url = `${this.apiUrl}/upload/${encodeURIComponent(this.accountId!)}`;
    const headers = {
      Authorization: this.authHeader,
      'Content-Type': raw.item.mimeType || 'application/octet-stream',
    };
    const content = raw.content;
    let hasher: ReturnType<typeof streamingFileContentHash> | undefined;
    const response = content
      ? await this.fetchWithRateLimitRetry(url, {
          method: 'POST',
          headers,
          // Sliced to this view's own bytes before being wrapped, exactly as
          // the mail writer does. A Uint8Array can be a WINDOW onto a larger
          // buffer (`subarray` and several decoders produce those), and
          // handing the underlying buffer over would upload bytes belonging
          // to another file.
          body: new Blob([
            content.buffer.slice(
              content.byteOffset,
              content.byteOffset + content.byteLength,
            ) as ArrayBuffer,
          ]),
        })
      : await this.uploadStreamed(url, headers, hashedOnTheWay(raw.body!, () => (hasher = streamingFileContentHash())));
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`File blob upload failed: HTTP ${response.status} - ${detail.slice(0, 300)}`);
    }
    const { blobId } = (await response.json()) as { blobId?: string };
    if (!blobId) throw new Error('File blob upload returned no blobId');
    // Returned for the CREATE call only. It must never be kept for a later
    // read — Stalwart re-issues the handle once the blob is attached to a
    // node (spike, 2026-08-06), so the uploaded id stops being the store's.
    return { blobId, ...(hasher ? { contentHash: hasher.digest() } : {}) };
  }

  /**
   * A FILE THE SOURCE HANDED OVER AS A STREAM, UPLOADED AS ONE (0143 T3b).
   *
   * A source reads a file larger than `STREAM_FILES_LARGER_THAN_BYTES` as a
   * `FileBody`, so that no pass holds a whole large file, and this target
   * refused every such file (T3a). Now the stream goes out as the request
   * body, shaped like `WebDAVTargetWriter.uploadStreamed`: opened afresh for
   * each attempt, with the length the source promised, in one request.
   *
   * `Content-Length` is that promise. Without it the upload goes out chunked,
   * which a server may refuse or store with a size it cannot know in advance.
   * `STREAMED_REQUEST_INIT` is what a stream body needs from `fetch`: without
   * `redirect: 'error'` fetch keeps a copy of every byte it sends, which is
   * the whole file again.
   */
  private async uploadStreamed(
    url: string,
    headers: Record<string, string>,
    body: FileBody,
  ): Promise<Response> {
    return this.fetchWithRateLimitRetry(url, async () => ({
      method: 'POST',
      headers: { ...headers, 'Content-Length': String(body.sizeBytes) },
      body: await body.open(),
      ...STREAMED_REQUEST_INIT,
    }));
  }

  // ---------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------

  /**
   * Is this file already on the target?
   *
   * A failed lookup is NOT "not found". `upsertFile` reads `undefined` as "not
   * on the target yet" and writes, so swallowing a transient failure here
   * silently creates a duplicate — which breaks the one property the whole
   * product rests on (hard rule 1), and hard rule 9 forbids turning a failure
   * into an empty result. Failing loudly is safe and resumable: the pass
   * aborts, the cursor stays put, and the next pass re-scans from the same
   * point.
   */
  async findFileByNaturalKey(_parentId: string, naturalKey: string): Promise<string | undefined> {
    await this.ensureConnected();
    // A FRESH read, not the cached snapshot: this is the fallback the snapshot
    // failed to provide, and it is also what confirms an `alreadyExists`.
    const tree = await this.readTree();
    return tree.files.get(normalizeRelativePath(naturalKey))?.id;
  }

  /**
   * What has this very path here (`FileTargetWriter.standsAt`), for a name is only itself to this kind of account. After the
   * switch a copy of ours can have the name of a new file (0058 T22), and that is told, and not taken for the person's own.
   */
  async standsAt(naturalKey: string): Promise<string | undefined> {
    await this.ensureConnected();
    const tree = await this.tree();
    return tree ? tree.files.get(normalizeRelativePath(naturalKey))?.id : this.findFileByNaturalKey('', naturalKey);
  }

  /**
   * Every file on this target, keyed the way the ledger keys them.
   *
   * `naturalKey` is the root-relative path reconstructed from the parent
   * chain — the same shape `WebdavFileSource.toRelativePath` produces, pinned
   * by `jmap-file-path.unit.test.ts` through `fileNaturalKeyHash` rather than
   * by string comparison.
   *
   * `sizeBytes` is carried through because the node reports it and the spike
   * proved it real (`size: 27` for 27 bytes uploaded). That is what lets §20
   * report `totalBytesTarget` as a measurement — unlike contacts, which have
   * no such field and get counts alone.
   *
   * @param mailboxId Restrict to one directory node's subtree. Omitted, the
   *   whole account is listed.
   */
  async *listEntries(mailboxId?: string): AsyncIterable<TargetEntry> {
    const tree = await this.readTree();

    for (const [path, node] of tree.files) {
      if (mailboxId && !isDescendantOf(node, mailboxId, tree.nodes)) continue;
      yield {
        naturalKey: path,
        targetId: node.id,
        mailboxId: node.parentId ?? '',
        // Left undefined rather than guessed: an estimated total is
        // indistinguishable from a measured one in the report, and the whole
        // point of the field is that it was measured.
        ...(typeof node.size === 'number' ? { sizeBytes: node.size } : {}),
      };
    }
  }

  /**
   * Hash a sampled file as it is stored on the target (§20 checksum leg).
   *
   * **THE ONE THING THIS METHOD EXISTS TO GET RIGHT: the blobId is read off
   * the NODE.** Stalwart re-issues the handle once a blob is attached, so the
   * id that came back from the upload is not the id the store uses. Keeping
   * the upload's would not fail at write time — it would surface here as an
   * intermittent 404, counted as `checksumUnavailable`, which looks exactly
   * like a check that ran and had nothing to say. That is the failure mode
   * this whole domain's §20 leg would quietly die of.
   *
   * Called for sampled items only, so the two round trips are bounded by the
   * sample size rather than the size of the account. Returns undefined when
   * the blob cannot be read: the sample is then counted as unavailable, never
   * as a mismatch — absence of evidence is not evidence of corruption.
   */
  async contentHashFor(entry: TargetEntry): Promise<string | undefined> {
    const bytes = await this.bytesOf(entry);
    return typeof bytes === 'object' ? fileContentHash(bytes) : undefined;
  }

  /** The bytes of a node's file, or why they are not to be had: the status of the download, or that it has no blob. */
  private async bytesOf(entry: Pick<TargetEntry, 'naturalKey' | 'targetId'>): Promise<Uint8Array | number | 'no blob'> {
    await this.ensureConnected();
    if (!this.apiUrl || !this.authHeader || !this.accountId) return 'no blob';

    const response = await this.apiRequest<NodeGetResponse>('FileNode/get', {
      accountId: this.accountId,
      ids: [entry.targetId],
      properties: [...this.wire.properties],
    });
    const blobId = response.list?.[0]?.blobId;
    if (!blobId) {
      // Say why. Silently returning undefined made every mail sample come back
      // `checksumUnavailable` with no indication of the cause, so §20's
      // content leg was reported as "not exercised" run after run and nothing
      // said the download was failing (hard rule 9).
      log.warn(`[jmap-files] no blobId on node ${entry.targetId}; cannot content-verify it`);
      return 'no blob';
    }

    const url = this.blobDownloadUrl(blobId, lastSegment(entry.naturalKey));
    const downloaded = await this.fetchWithRateLimitRetry(url, {
      headers: { Authorization: this.authHeader },
    });
    if (!downloaded.ok) {
      // Never the URL: it ends with the file's name.
      log.warn(`[jmap-files] blob download failed for node ${entry.targetId}: HTTP ${downloaded.status}`);
      return downloaded.status;
    }
    return new Uint8Array(await downloaded.arrayBuffer());
  }

  /**
   * Where to GET a blob.
   *
   * Prefers the session's RFC 8620 §2 `downloadUrl` template, because the path
   * shape is the server's to define and cannot be guessed: Stalwart's ends in
   * a `/{name}` segment, so a hand-built `/download/{accountId}/{blobId}` is a
   * 404 every time — which is how all ten mail samples in the first full
   * verification run came back `checksumUnavailable`.
   *
   * The template's HOST is not trusted, for the same reason `apiUrl` is not.
   * Take the template's path and query, and re-base them on the origin already
   * proven to work.
   */
  private blobDownloadUrl(blobId: string, name: string): string {
    const origin = new URL(this.apiUrl!).origin;

    if (this.downloadUrlTemplate) {
      const filled = this.downloadUrlTemplate
        .replace(/{accountId}/g, encodeURIComponent(this.accountId!))
        .replace(/{blobId}/g, encodeURIComponent(blobId))
        // `name` is a download filename hint and `type` the requested content
        // type; neither affects the bytes that come back.
        .replace(/{name}/g, encodeURIComponent(name || 'file'))
        .replace(/{type}/g, encodeURIComponent('application/octet-stream'));
      const resolved = new URL(filled, origin);
      resolved.protocol = new URL(origin).protocol;
      resolved.host = new URL(origin).host;
      return resolved.toString();
    }

    return `${this.apiUrl}/download/${encodeURIComponent(this.accountId!)}/${encodeURIComponent(blobId)}`;
  }

  /**
   * A stable fingerprint of one node AS THE SERVER STORES IT.
   *
   * The ownership marker this transport does not otherwise have — see
   * `rewriteFile`. Built over the fixed property list of the account's draft
   * (`NodeWire`; on v0.16, `NODE_PROPERTIES`, as before the newer draft) so it is
   * deterministic, canonicalised because JMAP makes no promise about key order
   * and Stalwart demonstrably varies it between reads: hashing the raw JSON
   * would report a conflict on every rewrite and quietly stop update
   * propagation working at all.
   *
   * Read back AFTER a write, `undefined` when the node cannot be read, which
   * costs that item its overwrite protection and nothing else. BEFORE a rewrite
   * or a removal the same read may not fail quietly: `nodeVersionBefore`.
   */
  private async storedNodeVersion(targetId: string): Promise<string | undefined> {
    try {
      return await this.fingerprintOf(targetId);
    } catch (err) {
      log.warn(
        `[jmap-files] could not read ${targetId} back to fingerprint it ` +
          `(${loggableWords(err)}); this file has no overwrite ` +
          `protection on the next pass`,
      );
      return undefined;
    }
  }

  /**
   * The same read BEFORE a rewrite or a removal, where a failure REFUSES
   * (workplan 0149 T3).
   *
   * It returned `undefined` here too, and the check that followed read that as
   * "cannot tell, go ahead": so a read that failed let the destroy go ahead,
   * and the rewrite. JMAP has no condition for one object on `/set`
   * (`ifInState` covers the whole type in the account, RFC 8620 §5.3), so the
   * read and the write stay two calls, and what changes is that a read that
   * failed is not an answer. A file that is simply not there still reads as
   * `undefined`, and the write that follows says so in its own words.
   */
  private async nodeVersionBefore(action: 'removed' | 'rewritten', targetId: string): Promise<string | undefined> {
    try {
      return await this.fingerprintOf(targetId);
    } catch (err) {
      throw new Error(
        `Could not read ${targetId} to compare it with the version we recorded, so it was not ` +
          `${action}: ${err instanceof Error ? err.message : String(err)}`,
        { cause: err },
      );
    }
  }

  /** The fingerprint itself, with nothing caught: see `storedNodeVersion` for what it is. */
  private async fingerprintOf(targetId: string): Promise<string | undefined> {
    const node = await this.nodeNow(targetId);
    return node ? fingerprintOfNode(node) : undefined;
  }

  /** One node as the server has it now. */
  private async nodeNow(id: string): Promise<FileNode | undefined> {
    const response = await this.apiRequest<NodeGetResponse>('FileNode/get', {
      accountId: this.accountId,
      ids: [id],
      properties: [...this.wire.properties],
    });
    return response.list?.[0];
  }

  /**
   * Is the node still there? (ADR-0030, amended.)
   *
   * `FileNode/get` for one id, and the ANSWER SHAPE is the whole point:
   * `notFound` is the server saying confidently that it does not have this,
   * which is what authorises a removal elsewhere. An empty `list` with the id
   * absent from `notFound` is neither, and is refused rather than read as
   * absence.
   *
   * Deliberately NOT sharing `storedNodeVersion`'s error handling: that one
   * swallows a failure and returns undefined, because losing overwrite
   * protection on one file is a smaller harm than failing a pass. Here a
   * swallowed failure would authorise destroying a copy, so it throws.
   */
  async hasItem(targetId: string): Promise<boolean> {
    await this.ensureConnected();
    const response = await this.apiRequest<NodeGetResponse>('FileNode/get', {
      accountId: this.accountId,
      ids: [targetId],
      properties: [...this.wire.properties],
    });
    if (response.list?.some((node) => node.id === targetId)) return true;
    if (response.notFound?.includes(targetId)) return false;
    throw new Error(
      `FileNode/get said neither that ${targetId} exists nor that it does not, so the target ` +
        'cannot confirm the copy is there. Nothing was removed.',
    );
  }

  /**
   * Is the node still what was written, and where? (`TargetStandsAs`, 0058 T31.) By the fingerprint that every write records. A read that
   * fails throws. One that finds no node asks `hasItem`, which tells a node that is gone from an answer that says nothing.
   *
   * A node knows the folder that it is in, and not where that one is. Whoever throws a whole folder away moves it under their trash, and each
   * file in it is as it was. So the folders above it have to be those of its path, and its name the one in it.
   */
  async standsAs(targetId: string, recordedVersion: string | undefined, path?: string): Promise<StandsAs> {
    await this.ensureConnected();
    const node = await this.nodeNow(targetId);
    if (node === undefined) return (await this.hasItem(targetId)) ? 'unknown' : 'gone';
    if (recordedVersion === undefined) return 'unknown';
    if (fingerprintOfNode(node) !== recordedVersion) return 'changed';
    if (path === undefined) return 'unknown';
    const its = normalizeRelativePath(path);
    return node.name === lastSegment(its) && (await this.folderNow(node.parentId ?? null)) === parentPathOf(its) ? 'written' : 'changed';
  }

  /** The path of a folder as it is now, by the folders above it, and nothing where one of them is gone. */
  private folderNow(id: string | null): Promise<string | undefined> {
    if (id === null) return Promise.resolve('');
    const known = this.foldersNow.get(id);
    if (known && Date.now() - known.at < A_FOLDER_STANDS_FOR_MS) return known.path;
    const path = (async () => {
      const chain = new Map<string, FileNodeRef>();
      for (let at: string | null = id; at !== null && !chain.has(at); ) {
        const node = await this.nodeNow(at);
        if (typeof node?.name !== 'string') return undefined;
        chain.set(at, { id: at, name: node.name, parentId: node.parentId ?? null });
        at = node.parentId ?? null;
      }
      const found = reconstructFileNodePath(id, chain);
      return found.ok ? found.path : undefined;
    })();
    path.catch(() => this.foldersNow.delete(id));
    this.foldersNow.set(id, { at: Date.now(), path });
    return path;
  }

  // ---------------------------------------------------------------------
  // Removal
  // ---------------------------------------------------------------------

  /**
   * Destroy a node this writer wrote (implements `TargetRemover`).
   *
   * The only destructive operation here, reached solely through an explicit
   * owner decision in core's `applyDeletion` — see that function for the gates
   * in front of it.
   *
   * Reports `deleted` rather than `binned`. A Nextcloud WebDAV DELETE lands in
   * that account's trashbin and can be reported as recoverable; nothing has
   * established that a JMAP `FileNode/set destroy` does anything of the kind
   * on Stalwart, and understating recoverability is the safe direction to be
   * wrong in.
   *
   * A file that is not found is the server's refusal, unless the caller says
   * that a copy which is gone counts (`goneCounts`, as the mail writer's).
   */
  async removeItem(
    targetId: string,
    options?: { readonly expectedTargetVersion?: string; readonly goneCounts?: boolean; readonly onlyLook?: boolean },
  ): Promise<RemovalResult> {
    // NO VERSION, NO REMOVAL (workplan 0149 T3, the owner's D1). Every write
    // records this file's fingerprint, so a row without one cannot say
    // whether somebody changed the copy since, and a removal cannot be undone.
    if (options?.expectedTargetVersion === undefined) return { unversioned: true };

    await this.ensureConnected();

    // Same guard as the rewrite path, and it matters more here: this is the
    // one operation that cannot be undone. A read that fails refuses.
    const current = await this.nodeVersionBefore('removed', targetId);
    if (current !== undefined && current !== options.expectedTargetVersion) {
      return { conflicted: true };
    }
    if (options.onlyLook) {
      if (current !== undefined) return { kind: 'deleted' };
      // Found no more is not gone yet: the server has to say that it has none of it.
      if (!(await this.hasItem(targetId))) return { ...(options.goneCounts ? { kind: 'deleted' as const } : {}), gone: true };
      throw new Error(`The target did not show how ${targetId} stands there. Nothing was removed.`);
    }

    const response = await this.apiRequest<NodeSetResponse>('FileNode/set', {
      accountId: this.accountId,
      destroy: [targetId],
    });
    const failure = response.notDestroyed?.[targetId];
    if (failure) {
      if (failure.type === 'notFound' && options.goneCounts === true) return { kind: 'deleted' };
      throw new Error(
        `FileNode/set could not destroy ${targetId}: ${failure.type}` +
          (failure.description ? ` - ${failure.description}` : ''),
      );
    }
    if (!response.destroyed?.includes(targetId)) {
      // Neither destroyed nor refused. Reporting success on that would let the
      // ledger tombstone a row for a file still sitting on the target.
      throw new Error(
        `FileNode/set reported neither destroyed nor notDestroyed for ${targetId}; refusing to ` +
          `record a removal the server did not confirm.`,
      );
    }
    this.invalidateTree();
    return { kind: 'deleted' };
  }

  // ---------------------------------------------------------------------
  // The folders this writer makes (`TargetPlaces`, workplan 0190)
  // ---------------------------------------------------------------------

  tellWhatYouMake(tell: (made: PlaceMade) => Promise<void>): void {
    this.told = tell;
  }

  /**
   * Remove a folder while it is empty. The account is listed right before, and the server is told to take nothing along that is in it by then
   * (`onDestroyRemoveChildren: false`, by the FileNode draft), though that is what it would do without the word. One that has another name than was
   * written down stays: in an account that was set up anew its id can be that of somebody's own.
   */
  async removePlace(targetId: string, options?: Parameters<TargetPlaces['removePlace']>[1]): Promise<PlaceRemoval> {
    assertAPlace(targetId, 'this folder');
    await this.ensureConnected();
    const nodes = await this.everyNode(this.wire === TYPED_WIRE ? ['role'] : [], 'or throw');
    const its = nodes.find(({ id }) => id === targetId);
    if (its === undefined) return { stays: 'gone' };
    if (nodeKind(its, this.wire) !== 'directory') throw new Error(`FileNode ${targetId} is a file and not a folder, so it was not removed as one.`);
    if (its.role) return { stays: 'the_accounts_own' };
    if (hasAnotherName(its.name, options?.was?.name)) return { stays: 'another_one' };
    const inIt = nodes.filter(({ parentId }) => parentId === targetId);
    if (inIt.length > 0) {
      const onlyPlaces = inIt.every((node) => nodeKind(node, this.wire) === 'directory');
      return { stays: 'not_empty', ...(onlyPlaces ? { onlyPlaces: inIt.map(({ id }) => id) } : {}) };
    }
    if (options?.onlyLook) return { removed: 'deleted' };

    let response: NodeSetResponse;
    try {
      response = await this.apiRequest<NodeSetResponse>('FileNode/set', { accountId: this.accountId, destroy: [targetId], onDestroyRemoveChildren: false });
    } catch (err) {
      // It does not know the word that it is to be held to.
      if (err instanceof Error && /failed: invalidArguments\b/.test(err.message)) return { stays: 'refused' };
      throw err;
    }
    const why = response.notDestroyed?.[targetId]?.type;
    if (why === undefined && !response.destroyed?.includes(targetId)) throw new Error(`FileNode/set did not confirm that folder ${targetId} is gone.`);
    this.invalidateTree();
    this.foldersNow.clear();
    if (why === undefined) return { removed: 'deleted' };
    return { stays: why === 'notFound' ? 'gone' : why === 'nodeHasChildren' ? 'not_empty' : 'refused' };
  }

  /** The folder of this path, and each that it lies in, as far as they are there now. */
  async placesOf(folder: { readonly path: string }): Promise<ReadonlyArray<PlaceMade>> {
    const { directories } = await this.readTree();
    const names = normalizeRelativePath(folder.path).split('/').filter((name) => name !== '');
    return names.flatMap((name, depth) => {
      const there = directories.get(names.slice(0, depth + 1).join('/'));
      return there === undefined ? [] : [{ targetId: there.id, name, depth }];
    });
  }
}

/**
 * File or directory, refusing to guess.
 *
 * `nodeType` is what the spike observed on v0.16 (`"file"` / `"directory"`),
 * and `@type` (`"File"` / `"Directory"`) what the newer draft names it
 * (`NodeWire`); the account's draft says which to read. Inferring it from the
 * presence of a `blobId` would be a guess, and the two answers
 * lead to opposite destructive outcomes: a file mistaken for a directory is
 * never migrated, a directory mistaken for a file is written over.
 */
function nodeKind(node: FileNode, wire: NodeWire): 'file' | 'directory' {
  const kind = node[wire.kindKey];
  if (kind === wire.file) return 'file';
  if (kind === wire.directory) return 'directory';
  throw new Error(
    `FileNode ${node.id} reports ${wire.kindKey} ${JSON.stringify(kind)}, which is neither ` +
      `'${wire.file}' nor '${wire.directory}'. Guessing would either skip a file forever or write over a ` +
      `directory, so this refuses.`,
  );
}

/**
 * A media type without its parameters, `text/plain; charset=utf-8` read as
 * `text/plain`, as the newer FileNode draft takes it.
 *
 * Stalwart v1.1.1 refuses a whole create or update whose `mediaType` is not a
 * bare `type/subtype` of restricted names, each at most 127 characters
 * (`is_valid_media_type` in `crates/types/src/media_type/mod.rs`, read at
 * v1.1.1), where v0.16 took any string as `type`. So a parameter a source adds
 * would cost the file its copy. Undefined when even the essence is not a media
 * type: the server's own default then stands, and the bytes still arrive.
 */
function mediaTypeEssence(value: string): string | undefined {
  const essence = value.split(';', 1)[0]!.trim();
  const name = '[A-Za-z0-9][A-Za-z0-9!#$&^_.+-]{0,126}';
  return new RegExp(`^${name}/${name}$`).test(essence) ? essence : undefined;
}

/** Is `node` inside the subtree rooted at `ancestorId`? */
function isDescendantOf(
  node: FileNode,
  ancestorId: string,
  nodes: ReadonlyMap<string, FileNodeRef>,
): boolean {
  const seen = new Set<string>();
  let current = node.parentId ?? null;
  while (current !== null) {
    if (current === ancestorId) return true;
    // The cycle guard is not paranoia: `reconstructFileNodePath` refuses on a
    // cycle, so a tree containing one never gets this far — but this function
    // walks the same chain and a hang is worse than a wrong answer.
    if (seen.has(current)) return false;
    seen.add(current);
    current = nodes.get(current)?.parentId ?? null;
  }
  return false;
}

/**
 * Normalise a root-relative path the way `webdav-target-writer.ts` does.
 *
 * The SAME transformation, not a similar one: both sides of a transport switch
 * have to agree on `Documents/report.pdf` with no leading slash and no
 * trailing slash. Note what it does NOT do — no percent-encoding, no case
 * folding, no Unicode normalisation — matching `toRelativePath` exactly, for
 * the reasons set out in `jmap-file-path.ts`.
 */
function normalizeRelativePath(path: string): string {
  return withoutEither(path.replace(/\\/g, '/'), '/');
}

/** The containing directory of a root-relative path (`''` at the root). */
function parentPathOf(path: string): string {
  const cut = path.lastIndexOf('/');
  return cut === -1 ? '' : path.slice(0, cut);
}

/** Last non-empty path segment — a node's own `name`. */
function lastSegment(path: string): string {
  return path.split('/').filter(Boolean).pop() ?? path;
}

/** `''` is the account root, which is `parentId: null` on the wire. */
function parentIdFor(nodeId: string): string | null {
  return nodeId === '' ? null : nodeId;
}

/**
 * What a write records of a node, to know later whether somebody changed it. `id` is left out: it is the server's handle, not part of what the
 * node says about its content, and with it the fingerprint would agree with itself for the wrong reason.
 */
function fingerprintOfNode({ id: _id, ...rest }: FileNode): string {
  return createHash('sha256').update(canonicalJson(rest)).digest('hex');
}

/** JSON with object keys sorted at every depth, so equal nodes hash equal. */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}
