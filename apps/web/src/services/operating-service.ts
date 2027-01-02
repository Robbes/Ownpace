// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Client for the operating surface (ADR-0026): the three decision queues and
 * the decisions an owner can make about them.
 *
 * Every shape here comes from `@openmig/shared` — this file adds no type of its
 * own on purpose. The contract is the server's, and a client that redeclared it
 * would be free to drift from the thing it is talking to.
 */

import axios, { type AxiosInstance } from 'axios';
import type {
  MigrationWindowView,
  RunsResponse,
  FinishAddresses,
  MxReading,
  ApplyDeletionsFlag,
  ApplyQueuedResponse,
  ApplyReceipt,
  ConfirmedListResponse,
  ConfirmStartResponse,
  VerificationRunReport,
  VerifyStartResponse,
  DecisionAccepted,
  DecisionRefused,
  FailureGroupMatch,
  GroupDecisionAccepted,
  KeepManyDecision,
  ManyKeptAccepted,
  DeletionsResponse,
  FailuresResponse,
  MovesResponse,
  OldCopiesAsked,
  OldCopiesResponse,
  StartOverPlace,
  StartOverResponse,
  DiscoveryRecord,
  ScopeManifest,
  StatusReport,
  DomainStatusReport,
  DecisionRow,
  DecisionEffectFields,
  MappingLifecycle,
  ShareGrantRow,
  MappingAttention,
  TenantAttention,
  LogFilters,
  OperatorLogPage,
  CreatePersonRequest,
  PeopleResponse,
  Person,
  PersonDeleted,
  DestinationCapacity,
  DiscoveryDomain,
  NotRead,
  SharesBeforeCutover,
  SharingReading,
} from '@openmig/shared';
import { KEPT_AT_ONCE, MAPPING_LIFECYCLES } from '@openmig/shared';
import { z } from 'zod';
import { isSelfHost, mappingPath, operatingBaseUrl, queuePath, verifyPath } from './edition.ts';
import { onInvitationUnanswered, onUnauthorized } from './api.ts';
import { rememberFault } from './recent-errors.ts';
import { refusalWords } from './refusal-words.ts';
import { saysWhosePage } from './whose-page.ts';
import type { Locale } from '../i18n/strings.ts';
import { EndingChoiceSchema, WindowSchema, type EndingChoiceView } from './mapping-service.ts';

const client: AxiosInstance = axios.create({
  baseURL: operatingBaseUrl(),
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// No header to add: the appliance has no login (see `edition.ts`), and the
// managed edition's sign-in is a cookie the browser sends to this origin by
// itself (workplan 0158 T2). Whose page asks is said, as `api.ts` does.
saysWhosePage(client);

// Session expiry, same behaviour as services/api.ts (release-readiness,
// 2026-08-10): without this, an expired token redirected Dashboard/Mappings
// to login while every operating screen sat on a raw 401 error — half the
// app logged out, half stranded. The appliance never answers 401, so this
// only ever fires on the managed edition.
client.interceptors.response.use(
  (response) => response,
  (error) => {
    // The same as `api.ts`: a fault's reference and code, and nothing else of it.
    rememberFault(error);
    if (!isSelfHost() && error.response?.status === 401) {
      onUnauthorized();
    }
    onInvitationUnanswered(error);
    return Promise.reject(error);
  },
);

// `mappingId` is required by the managed edition and ignored by the appliance —
// see `queuePath()` for why the two differ, and why the difference stops there.
/**
 * Everything waiting on a person, across every queue and every migration.
 *
 * Tenant-wide on BOTH editions — no mapping in the path — so it needs no
 * `queuePath`: the appliance serves `/attention` and managed `/api/attention`,
 * and `operatingBaseUrl()` already carries that difference.
 *
 * `all=true` asks for the quiet migrations too, so the screen can say how many
 * are running by themselves rather than implying they do not exist. The
 * server's default would hide them.
 */
/**
 * `all=true` so the quiet migrations come back too — a screen that lists two
 * of six looks like it has lost four.
 *
 * `tenant` is what is waiting on the ORGANISATION rather than on any one
 * migration, and the server sends it only when no migration reported. It is
 * never filtered by `all`: see the route's own note.
 */
export async function fetchAttention(): Promise<{
  mappings: MappingAttention[];
  tenant?: TenantAttention;
}> {
  return (
    await client.get<{ mappings: MappingAttention[]; tenant?: TenantAttention }>(
      '/attention?all=true',
    )
  ).data;
}

// ─── The people being moved (ADR-0050, amended 2026-09-28; 0153 T2, T3) ─────
//
// Both editions answer `GET /people` in `@openmig/shared`'s shapes: managed
// from its tables at `/api/people`, the appliance with one implicit person at
// `/people`. `operatingBaseUrl()` already carries that difference, so these go
// through this client and nothing here asks which edition it is.
//
// Parsed, because a shape that drifted would otherwise render as people with
// no migrations: a card that says less than the server did, with no error
// anywhere (0033 T1's lesson, the list schema's reason for being).

const LifecycleSchema = z.enum(['paused', 'active', 'cutover', 'done', 'continuous']);
// Every lifecycle shared knows is one this schema reads: a sixth added there
// and not here fails to compile, rather than failing to parse a live answer.
void (MAPPING_LIFECYCLES satisfies readonly z.infer<typeof LifecycleSchema>[]);

const PersonMigrationSchema = z.object({
  id: z.string(),
  status: LifecycleSchema,
});

const PersonSchema = z.object({
  id: z.string(),
  implicit: z.boolean(),
  displayName: z.string().nullable(),
  email: z.string().nullable(),
  createdAt: z.string().nullable(),
  // The signed-in member's own person (ADR-0050, amended 2026-11-19): what
  // *Who is it for?* chooses first. The server says it; no account id comes.
  you: z.boolean(),
  // How the person's own pages speak to them (0176 T7), for the link form to
  // offer again. Absent on the appliance and from a server before step B;
  // a value this screen does not know reads as none.
  voice: z.enum(['nl-u', 'nl-je', 'en']).nullable().optional().catch(null),
  migrations: z.array(PersonMigrationSchema),
  counts: z.object({
    paused: z.number(),
    active: z.number(),
    cutover: z.number(),
    done: z.number(),
    continuous: z.number(),
  }),
});

const PersonDeletedSchema = z.object({ deleted: z.literal(true), unassigned: z.array(z.string()) });

const PeopleResponseSchema = z.object({
  people: z.array(PersonSchema),
  unassigned: z.array(PersonMigrationSchema),
});

/** Everyone being moved, with their migrations, and the migrations that are nobody's yet. */
export async function fetchPeople(): Promise<PeopleResponse> {
  return PeopleResponseSchema.parse((await client.get('/people')).data) as PeopleResponse;
}

/** A new person: a name, and an address or none. Managed only; the appliance refuses it with its reason. */
export async function createPerson(input: CreatePersonRequest): Promise<Person> {
  return PersonSchema.parse((await client.post('/people', input)).data) as Person;
}

/** Add a migration to a person. Adding it again changes nothing; somebody else's answers 409. */
export async function addMigrationToPerson(personId: string, mappingId: string): Promise<Person> {
  return PersonSchema.parse(
    (await client.post(`/people/${encodeURIComponent(personId)}/migrations`, { mappingId })).data,
  ) as Person;
}

/**
 * *This is me*: the person becomes the signed-in member's own, and any other
 * of theirs stops being so. Managed only. Who the member is comes from the
 * sign-in, so nothing is sent but the person.
 */
export async function markMyself(personId: string): Promise<Person> {
  return PersonSchema.parse((await client.put(`/people/${encodeURIComponent(personId)}/myself`)).data) as Person;
}

/** *This is not me*: only the signed-in member's own link is undone. */
export async function unmarkMyself(personId: string): Promise<Person> {
  return PersonSchema.parse((await client.delete(`/people/${encodeURIComponent(personId)}/myself`)).data) as Person;
}

/**
 * Delete a person: what was entered for them, and the links made for them.
 * Their migrations are not deleted. They are nobody's again, and the answer
 * names them. Managed only.
 */
export async function deletePerson(personId: string): Promise<PersonDeleted> {
  return PersonDeletedSchema.parse((await client.delete(`/people/${encodeURIComponent(personId)}`)).data) as PersonDeleted;
}

/**
 * One page of the appliance's log (workplan 0129 T2, D5): the audit log and
 * the application's errors and warnings, newest first, the page the managed
 * operator gets under Support. The same filters, checked by the same rules on
 * the appliance (`parseLogFilters`).
 */
export async function readApplianceLog(filters: LogFilters): Promise<OperatorLogPage> {
  return (await client.get<OperatorLogPage>('/log', { params: filters })).data;
}

export async function fetchDeletions(mappingId?: string): Promise<DeletionsResponse> {
  return (await client.get<DeletionsResponse>(queuePath('deletions', mappingId))).data;
}

export async function fetchMoves(mappingId?: string): Promise<MovesResponse> {
  return (await client.get<MovesResponse>(queuePath('moves', mappingId))).data;
}

export async function fetchFailures(mappingId?: string): Promise<FailuresResponse> {
  return (await client.get<FailuresResponse>(queuePath('failures', mappingId))).data;
}

/**
 * Run history for one mapping (0026 T3 row 23) — newest first, events inline.
 * Per-mapping in BOTH editions, so `mappingPath` composes the whole URL and
 * no new path logic exists to drift.
 */
export async function fetchRuns(mappingId: string): Promise<RunsResponse> {
  return (await client.get<RunsResponse>(`${mappingPath(mappingId)}/runs`)).data;
}

// The §11.1 drift decision queue (workplan 0028 T1). TENANT-level, unlike the
// three item queues — a new mailbox belongs to no mapping yet — so both
// editions serve the same path under their base and no mappingId enters it.
export async function fetchDriftDecisions(): Promise<{ decisions: ReadonlyArray<DecisionRow> }> {
  return (await client.get<{ decisions: ReadonlyArray<DecisionRow> }>('/decisions')).data;
}

/** One shared address as discovery found it (workplan 0027 T1/T4). */
export interface SharedAddressRow {
  readonly id: string;
  readonly address: string;
  readonly displayName?: string;
  /** Absent means the source did not say — the S-or-D question is open. */
  readonly pattern?: 'shared_s' | 'distribution_d';
  readonly members: readonly string[];
  /** False when the member list could not be read; `members` is then empty. */
  readonly membersKnown: boolean;
  readonly status: 'pending' | 'created' | 'error';
}

/**
 * What shared-address discovery found (workplan 0027 T4).
 *
 * TENANT-level like the decision queue, and for the same reason: info@ is the
 * organisation's address, not any one mapping's. An empty list is NOT proof
 * the organisation has none — see the screen's empty state.
 */
export async function fetchSharedAddresses(): Promise<{
  addresses: ReadonlyArray<SharedAddressRow>;
}> {
  return (await client.get<{ addresses: ReadonlyArray<SharedAddressRow> }>('/shared-addresses'))
    .data;
}

/**
 * The Pattern D runbook, as Markdown (workplan 0027 T2).
 *
 * Fetched through the client rather than linked with an `<a href>`: the
 * managed edition needs the bearer token, and a link that 401s would look
 * like an empty runbook. Returned as text so the caller can hand it to the
 * browser as a file.
 */

/**
 * Re-throw a text-request failure with its JSON body PARSED (0038 T7).
 *
 * The two markdown fetches use `responseType: 'text'`, which makes axios
 * hand error bodies over as unparsed strings — so the carefully-written
 * server refusals ("This migration does not record which mailbox it
 * reads…") arrived as a string nobody probed, and the components' `.message`
 * / `.reason` reads got undefined. In production those sentences could NEVER
 * render; the unit tests passed only because they mocked an already-parsed
 * object. Parse here, fall through to the raw string when it is not JSON.
 */
function rethrowWithParsedBody(err: unknown): never {
  if (axios.isAxiosError(err) && typeof err.response?.data === 'string') {
    try {
      err.response.data = JSON.parse(err.response.data);
    } catch {
      // Not JSON — keep the string; downstream fallbacks handle it.
    }
  }
  throw err;
}

export async function fetchGroupRunbook(): Promise<string> {
  try {
    return (await client.get<string>('/shared-addresses/runbook', { responseType: 'text' })).data;
  } catch (err) {
    rethrowWithParsedBody(err);
  }
}

/**
 * HOW LONG A READING OF THE SHARING MAY TAKE (workplan 0055 T6). It asks the old
 * provider while the page waits, and a large Dropbox is walked whole to find
 * the files that are shared by themselves: minutes, where every other call here
 * is given half a minute. The same five minutes as the proxy in front of the
 * API waits for an answer (`proxy_read_timeout`, `nginx.conf.template`).
 */
const SHARING_IS_READ_MS = 300_000;

/**
 * The §14.2 permission inventory for a migration's mailbox (workplan 0029).
 *
 * By mappingId rather than by address: the screen knows which migration the
 * operator is looking at, not which mailbox is behind it, and asking somebody
 * to retype their own address is a way to get it wrong. The server resolves
 * it, and says which fact is missing when it cannot.
 *
 * In the reader's language (workplan 0144): the screen's locale goes along as
 * `lang`, so a Dutch tester's list is Dutch.
 */
export async function fetchPermissionReport(mappingId: string, lang: Locale): Promise<string> {
  try {
    return (
      await client.get<string>(
        `/permissions/report?mappingId=${encodeURIComponent(mappingId)}&lang=${lang}`,
        { responseType: 'text', timeout: SHARING_IS_READ_MS },
      )
    ).data;
  } catch (err) {
    rethrowWithParsedBody(err);
  }
}

/**
 * The tenant's standing answers, and what an absent category means (0028 T5).
 *
 * `defaultAction` is returned by the server rather than assumed here: a
 * client that inferred "absent = auto" would show a tenant as auto-answering
 * things it actually asks about, which is the wrong way round to be wrong.
 */
export async function fetchDecisionPresets(): Promise<{
  presets: ReadonlyArray<{ category: string; action: 'auto' | 'ask' }>;
  defaultAction: 'auto' | 'ask';
}> {
  return (
    await client.get<{
      presets: ReadonlyArray<{ category: string; action: 'auto' | 'ask' }>;
      defaultAction: 'auto' | 'ask';
    }>('/decisions/presets')
  ).data;
}

export async function setDecisionPreset(
  category: string,
  action: 'auto' | 'ask',
): Promise<{ category: string; action: 'auto' | 'ask' }> {
  return (
    await client.put<{ category: string; action: 'auto' | 'ask' }>(
      `/decisions/presets/${encodeURIComponent(category)}`,
      { action },
    )
  ).data;
}

/**
 * A decision just answered or set aside, with what that did: in English as
 * `effect` and in Dutch as `effectNl`. Partial, because an appliance from
 * before the Dutch sends the English alone.
 */
type ClosedDriftDecision = DecisionRow & Partial<DecisionEffectFields>;

export async function resolveDriftDecision(
  decisionId: string,
  resolution: Record<string, unknown>,
): Promise<ClosedDriftDecision> {
  return (
    await client.post<ClosedDriftDecision>(
      `/decisions/${encodeURIComponent(decisionId)}/resolve`,
      { resolution },
    )
  ).data;
}

export async function dismissDriftDecision(decisionId: string): Promise<ClosedDriftDecision> {
  return (
    await client.post<ClosedDriftDecision>(
      `/decisions/${encodeURIComponent(decisionId)}/dismiss`,
      {},
    )
  ).data;
}

/**
 * A refusal the server explained, as distinct from a transport failure.
 *
 * The server's 403s and 404s on these routes are not errors in the usual
 * sense — they are the gates doing their job, and each carries text written to
 * be read by the person who just clicked. Losing that to a generic "request
 * failed" would strip exactly the explanation that tells an operator why the
 * product declined to delete their data. Its message is the refusal's words,
 * in English (`refusalWords`).
 */
export class DecisionRefusedError extends Error {
  readonly refusal: DecisionRefused;
  readonly httpStatus: number;
  constructor(
    refusal: DecisionRefused,
    httpStatus: number,
  ) {
    super(refusalWords(refusal, 'en'));
    this.refusal = refusal;
    this.httpStatus = httpStatus;
    this.name = 'DecisionRefusedError';
  }
}

/**
 * A queue decision's answer as this page may receive it. Both editions say
 * what the press did in English as `effect` and in Dutch as `effectNl`
 * (workplan 0159 §6 item 18); an appliance from before the Dutch sends the
 * English alone, so the Dutch is not promised here.
 */
export type QueueAnswer<T extends DecisionEffectFields> = Omit<T, 'effectNl'> &
  Partial<DecisionEffectFields>;

async function decide<T = QueueAnswer<DecisionAccepted>>(path: string, ...body: [] | [object]): Promise<T> {
  try {
    return (await client.post<T>(path, ...body)).data;
  } catch (err) {
    const res = (err as { response?: { status: number; data?: DecisionRefused } }).response;
    // Only a body that actually carries the server's refusal shape is treated as
    // one. A 502 from a proxy has a status too, and reporting its HTML as the
    // reason we would not delete something would be worse than saying nothing
    // (hard rule 9: never dress a failure up as an answer).
    if (res?.data?.error) throw new DecisionRefusedError(res.data, res.status);
    throw err;
  }
}

/** Keep the target's copy of a vanished item, and stop reporting it. */
export function keepDeletion(mappingId: string, hash: string): Promise<QueueAnswer<DecisionAccepted>> {
  return decide(`${mappingPath(mappingId)}/deletions/${encodeURIComponent(hash)}/keep`);
}

/** Told each piece of a press for many rows, with what the server said of it, as it lands. */
export type PieceAnswered = (hashes: readonly string[], answer: Partial<DecisionEffectFields>) => void;

/**
 * One answer for many rows (workplan 0164 T6): their keys in pieces of
 * `KEPT_AT_ONCE`, the next only once the one before has answered. A request
 * for each row, all at the same moment, met the API's limit of 1,200 a minute
 * from one address: one folder that got another name is thousands of rows.
 *
 * A piece that is refused, or does not answer, ends it: this rejects with it,
 * and nothing after it is sent. The next piece would meet the same answer, and
 * the person can press again for what is left.
 */
async function inPieces(
  path: string,
  action: 'keep' | 'accept',
  hashes: readonly string[],
  answered: PieceAnswered,
): Promise<void> {
  for (let at = 0; at < hashes.length; at += KEPT_AT_ONCE) {
    const naturalKeyHashes = hashes.slice(at, at + KEPT_AT_ONCE);
    const body: KeepManyDecision | ({ action: 'accept' } & FailureGroupMatch) = { action, naturalKeyHashes };
    answered(naturalKeyHashes, await decide<QueueAnswer<ManyKeptAccepted | GroupDecisionAccepted>>(path, body));
  }
}

/** Keep the new account's copy of each of these deleted items, and stop reporting them. */
export function keepDeletions(mappingId: string, hashes: readonly string[], kept: PieceAnswered): Promise<void> {
  return inPieces(`${mappingPath(mappingId)}/deletions`, 'keep', hashes, kept);
}

/** Leave each of these moved items where it is in the new account, and stop reporting them. */
export function keepMoves(mappingId: string, hashes: readonly string[], kept: PieceAnswered): Promise<void> {
  return inPieces(`${mappingPath(mappingId)}/moves`, 'keep', hashes, kept);
}

/** Where one migration's press for all old copies stands, beside its list of moves. */
const oldCopiesPath = (mappingId: string): string => `${mappingPath(mappingId)}/moves/old-copies`;

/**
 * ALL OLD COPIES OF FILES THAT MOVED, WITH ONE PRESS (workplan 0058 T31): what the list on *Moved* counted, and up to when.
 * The server counts them by the same rule (`oldCopiesOf`) and refuses where its list is another one by then. What it keeps is
 * an order: the migration's own passes carry it out, so the answer says that it is going, not that anything is gone.
 */
export function orderOldCopies(mappingId: string, asked: OldCopiesAsked): Promise<OldCopiesResponse> {
  return decide<OldCopiesResponse>(oldCopiesPath(mappingId), asked);
}

/** Nothing more of it goes. What was removed by then is gone. */
export function stopOldCopies(mappingId: string): Promise<OldCopiesResponse> {
  return decide<OldCopiesResponse>(`${oldCopiesPath(mappingId)}/stop`);
}

/** How far it is. A read, safe to ask again and again, and light: the whole list can be thousands of rows. */
export async function fetchOldCopies(mappingId: string): Promise<OldCopiesResponse> {
  return (await client.get<OldCopiesResponse>(oldCopiesPath(mappingId))).data;
}

/** *Start over* of one migration (workplan 0190). */
const startOverPath = (mappingId: string): string => `${mappingPath(mappingId)}/start-over`;

/** Whether it can be pressed, and how far the last order is. A read, safe to ask again and again. */
export async function fetchStartOver(mappingId: string): Promise<StartOverResponse> {
  return (await client.get<StartOverResponse>(startOverPath(mappingId))).data;
}

/** Have what this migration copied of these kinds counted. It is paused with it, and nothing goes before the count is confirmed. */
export const orderStartOver = (mappingId: string, kinds: readonly DiscoveryDomain[]): Promise<StartOverResponse> =>
  decide<StartOverResponse>(startOverPath(mappingId), { kinds });

/** The number that the page showed may go. The server refuses it where that is another one by then. */
export const confirmStartOver = (mappingId: string, counted: { readonly countedAt: string; readonly goes: number }): Promise<StartOverResponse> =>
  decide<StartOverResponse>(`${startOverPath(mappingId)}/confirm`, counted);

/** Nothing more goes. What was removed by then is gone. */
export const stopStartOver = (mappingId: string): Promise<StartOverResponse> => decide<StartOverResponse>(`${startOverPath(mappingId)}/stop`);

/** Which of the places that the page asked about may go as well. An empty list leaves them all. */
export const answerStartOverPlaces = (mappingId: string, which: readonly StartOverPlace[]): Promise<StartOverResponse> =>
  decide<StartOverResponse>(`${startOverPath(mappingId)}/places`, { which: which.map(({ domain, id }) => ({ domain, id })) });

/** Migrate without each of these items that could not be copied, for good. */
export function acceptFailures(mappingId: string, hashes: readonly string[], accepted: PieceAnswered): Promise<void> {
  return inPieces(`${mappingPath(mappingId)}/failures`, 'accept', hashes, accepted);
}

/**
 * What one `apply` request came back as — the ONE success-shape difference
 * ADR-0026 permits the client to contain (workplan 0019 T1).
 *
 * The appliance answers synchronously: the removal has happened (or been
 * refused) by the time the response arrives. The managed edition answers
 * **202 `ApplyQueuedResponse`**: the ledger-side gates were all passed on this
 * request, and the outcome arrives later on the RECEIPT, because the target's
 * half (can it remove; has the owner edited our copy) belongs to the worker.
 * Before this type existed the client parsed the managed reply as the
 * appliance's shape — a mis-parse on the one route that destroys data.
 */
export type ApplyOutcome =
  | { readonly mode: 'immediate'; readonly result: QueueAnswer<DecisionAccepted> }
  | { readonly mode: 'queued'; readonly receipt: ApplyReceipt };

/**
 * Follow a source deletion through and remove the target's copy.
 *
 * THE ONLY DESTRUCTIVE CALL IN THIS CLIENT. Every gate is on the server
 * (ADR-0024) and this cannot weaken any of them — `mayOfferApply` decides what
 * the UI SHOWS, `applyDeletion` decides what actually happens.
 *
 * Refusals arrive the same way in both editions (403/404 with the shared code
 * and `message` → `DecisionRefusedError`); only the SUCCESS shape differs,
 * per `ApplyOutcome`.
 */
export async function applyDeletion(mappingId: string, hash: string): Promise<ApplyOutcome> {
  const path = `${mappingPath(mappingId)}/deletions/${encodeURIComponent(hash)}/apply`;
  if (isSelfHost()) {
    return { mode: 'immediate', result: await decide(path) };
  }
  try {
    const { data } = await client.post<ApplyQueuedResponse>(path);
    return { mode: 'queued', receipt: data.receipt };
  } catch (err) {
    const res = (err as { response?: { status: number; data?: DecisionRefused } }).response;
    if (res?.data?.error) throw new DecisionRefusedError(res.data, res.status);
    throw err;
  }
}

/**
 * The receipt an apply's job lands its outcome on (managed only).
 *
 * A status read — safe to poll, starts nothing. Terminal states are
 * `applied`, `refused` and `failed`; `queued` means keep polling.
 */
export async function fetchApplyReceipt(mappingId: string, hash: string): Promise<ApplyReceipt> {
  return (
    await client.get<ApplyReceipt>(
      `${mappingPath(mappingId)}/deletions/${encodeURIComponent(hash)}/receipt`,
    )
  ).data;
}

/** Gate 1 of the destructive path, as a readable fact — both editions (0019 T3). */
export async function fetchApplyDeletionsFlag(mappingId: string): Promise<ApplyDeletionsFlag> {
  return (await client.get<ApplyDeletionsFlag>(`${mappingPath(mappingId)}/apply-deletions`)).data;
}

/**
 * Turn the automatic removal of moved files' old copies on or off (managed
 * only; owner role — the server enforces both). Deleting by hand has no switch
 * since alpha.21 (ADR-0024, 2026-11-25), and the server refuses
 * `allowApplyDeletions` by name.
 *
 * The appliance answers 405 here on purpose: its flag is config-file-owned,
 * and the panel never offers this call there (`source: 'config'`).
 */
export async function setApplyDeletionsFlag(
  mappingId: string,
  flags: { autoApplyRelocations: boolean },
): Promise<ApplyDeletionsFlag> {
  try {
    return (
      await client.patch<ApplyDeletionsFlag>(`${mappingPath(mappingId)}/apply-deletions`, flags)
    ).data;
  } catch (err) {
    const res = (err as { response?: { status: number; data?: DecisionRefused } }).response;
    // requireRole's 403 and the appliance's 405 both carry words meant for the
    // person who clicked — keep them, same as every other refusal.
    if (res?.data?.error) throw new DecisionRefusedError(res.data, res.status);
    throw err;
  }
}

/**
 * The migration completion report (workplan 0047): the shared builder's
 * output plus its Markdown rendering — the document an owner downloads.
 */
export async function fetchCompletionReport(
  mappingId: string,
): Promise<{ report: unknown; markdown: string }> {
  return (
    await client.get<{ report: unknown; markdown: string }>(
      `${mappingPath(mappingId)}/completion-report`,
    )
  ).data;
}

/** Accept the target's layout for a moved item, and stop reporting it. */
export function keepMove(mappingId: string, hash: string): Promise<QueueAnswer<DecisionAccepted>> {
  return decide(`${mappingPath(mappingId)}/moves/${encodeURIComponent(hash)}/keep`);
}

// -------------------------------------------- the sharing checklist (ADR-0032)

export interface SharingSummary {
  readonly total: number;
  readonly open: number;
  readonly applied: number;
  readonly doneManual: number;
  readonly skipped: number;
  readonly openManual: number;
}

/** An older server does not say what waits (`beforeCutover`): then its door alone says no. */
export interface SharingResponse extends Partial<SharesBeforeCutover> {
  readonly migrationStatus: MappingLifecycle;
  /** What the last reading of the old account said; absent when somebody still has to ask for one, and from an older server. */
  readonly lastRead?: SharingReading;
  readonly summary: SharingSummary;
  readonly grants: ReadonlyArray<ShareGrantRow>;
  readonly reportingClosed?: string;
}

/** The checklist's rows and progress line — per mapping, both editions. */
export async function fetchSharing(mappingId: string): Promise<SharingResponse> {
  return (await client.get<SharingResponse>(`${mappingPath(mappingId)}/sharing`)).data;
}

/**
 * What a rescan answers: the rows still open, and what was not read.
 *
 * `notRead` is that in parts, for the page (2027-01-01): what each is about,
 * one short line in both languages, and what would help. Absent from an older
 * server, as is how many kinds of thing it did read. The two lists are the same
 * in whole paragraphs, in English and, since 2026-10-16, in Dutch beside it
 * (same order, the English where a sentence has no Dutch).
 */
export interface RescanAnswer {
  readonly open: number;
  readonly notRead?: ReadonlyArray<NotRead>;
  readonly kindsRead?: number;
  readonly fromOthers?: boolean;
  readonly apartInTheirs?: boolean;
  readonly blindSpots: ReadonlyArray<string>;
  readonly blindSpotsNl?: ReadonlyArray<string>;
}

/** Re-run the inventory scans; decisions survive (ADR-0032). */
export async function rescanSharing(
  mappingId: string,
): Promise<RescanAnswer> {
  return (
    await client.post<RescanAnswer>(`${mappingPath(mappingId)}/sharing/rescan`, undefined, {
      timeout: SHARING_IS_READ_MS,
    })
  ).data;
}

/**
 * Settle one checklist row. `apply` re-creates the grant on the target — the
 * target then sends its own share invite (the invite IS the notification);
 * `done` ticks the row off as handled by hand; `skip` records a deliberate
 * not-carried-over. Refusals arrive as `DecisionRefusedError`, verbatim.
 */
export async function decideSharing(
  mappingId: string,
  grantId: string,
  body: { action: 'apply' | 'done' | 'skip'; reason?: string; grantee?: string },
): Promise<{ status: 'ok'; grant: ShareGrantRow }> {
  try {
    return (
      await client.post<{ status: 'ok'; grant: ShareGrantRow }>(
        `${mappingPath(mappingId)}/sharing/${encodeURIComponent(grantId)}/decision`,
        body,
      )
    ).data;
  } catch (err) {
    const res = (err as { response?: { status: number; data?: DecisionRefused } }).response;
    if (res?.data?.error) throw new DecisionRefusedError(res.data, res.status);
    throw err;
  }
}

/**
 * Remove the target's OLD copy of a RELOCATED item (ADR-0030).
 *
 * The second destructive call in this client, and the same rules apply: every
 * gate is on the server, and `mayOfferRelocationApply` decides only what the UI
 * SHOWS. What makes this one admissible is checked server-side at the moment of
 * removal — the same bytes must be on the target under the key the source moved
 * the item to, and the managed worker asks the TARGET itself before acting.
 *
 * Same success-shape split as `applyDeletion`, same reason: the appliance
 * answers synchronously; the managed edition answers 202 with a receipt,
 * because the target's half belongs to the worker (`run-apply-relocation`).
 */
export async function applyMove(mappingId: string, hash: string): Promise<ApplyOutcome> {
  const path = `${mappingPath(mappingId)}/moves/${encodeURIComponent(hash)}/apply`;
  if (isSelfHost()) {
    return { mode: 'immediate', result: await decide(path) };
  }
  try {
    const { data } = await client.post<ApplyQueuedResponse>(path);
    return { mode: 'queued', receipt: data.receipt };
  } catch (err) {
    const res = (err as { response?: { status: number; data?: DecisionRefused } }).response;
    if (res?.data?.error) throw new DecisionRefusedError(res.data, res.status);
    throw err;
  }
}

/**
 * The receipt a relocation apply's job lands its outcome on (managed only).
 *
 * Deliberately a separate path from the deletion receipt: one item can be in
 * BOTH destructive queues at once, and each poller must be answered about the
 * question it asked (migration 0010's `action` discriminator).
 */
export async function fetchMoveApplyReceipt(
  mappingId: string,
  hash: string,
): Promise<ApplyReceipt> {
  return (
    await client.get<ApplyReceipt>(
      `${mappingPath(mappingId)}/moves/${encodeURIComponent(hash)}/receipt`,
    )
  ).data;
}

/** Try a failed item again on the next pass (also clears the mapping's cursors). */
export function retryFailure(mappingId: string, hash: string): Promise<QueueAnswer<DecisionAccepted>> {
  return decide(`${mappingPath(mappingId)}/failures/${encodeURIComponent(hash)}/retry`);
}

/** Migrate without a failed item, permanently. */
export function acceptFailure(mappingId: string, hash: string): Promise<QueueAnswer<DecisionAccepted>> {
  return decide(`${mappingPath(mappingId)}/failures/${encodeURIComponent(hash)}/accept`);
}

/**
 * The same decision over a GROUP of failures, in one request.
 *
 * Not a convenience for the loop above it: a connector bug parks items by the
 * dozen and its fix parks nothing, so after a fix every item the old code
 * exhausted is still parked for a defect that no longer exists (live
 * 2026-09-11: 82 files behind one non-recursive MKCOL). The server clears the
 * mapping's cursors ONCE for the whole group, which is the half of "retry"
 * that a loop of per-item presses pays for N times over.
 *
 * `mappingPath` is edition-aware, so this one call reaches the appliance's
 * `/mappings/:id/failures` and managed's `/migrations/:id/failures` — the
 * routes are the same shape by design (ADR-0026).
 *
 * The server REFUSES a match that narrows on nothing, with a 400 carrying the
 * reason. That refusal arrives here as `DecisionRefusedError`, same as every
 * other refusal on this surface, so the screen shows the server's sentence
 * rather than a client-side guess at it.
 */
export async function decideFailureGroup(
  mappingId: string,
  action: 'retry' | 'accept',
  match: FailureGroupMatch,
): Promise<QueueAnswer<GroupDecisionAccepted>> {
  const body = {
    action,
    ...(match.domain ? { domain: match.domain } : {}),
    ...(match.category ? { category: match.category } : {}),
    ...(match.errorContains ? { errorContains: match.errorContains } : {}),
  };
  try {
    return (
      await client.post<QueueAnswer<GroupDecisionAccepted>>(`${mappingPath(mappingId)}/failures`, body)
    ).data;
  } catch (err) {
    const res = (err as { response?: { status: number; data?: DecisionRefused } }).response;
    if (res?.data?.error) throw new DecisionRefusedError(res.data, res.status);
    throw err;
  }
}

/**
 * One row a folder press did not share (`applyShareGrantsInFolder`, core). The
 * row stays open. `reason` is the server's sentence, and `reasonNl` its Dutch:
 * ours on managed, and on the appliance the new system's own words beside a
 * Dutch sentence of ours. A refusal of our own gates has both (0055 T6).
 */
export interface ShareRowRefused {
  readonly id: string;
  /** The item, as the row names it (`onLabel`). */
  readonly on: string;
  readonly grantee?: string;
  readonly code: string;
  readonly reason: string;
  readonly reasonNl?: string;
}

/** One row a press left open and untried at the new system's limit (`ShareRowWaiting`, core). */
export interface ShareRowWaiting {
  readonly id: string;
  readonly on: string;
  readonly grantee?: string;
}

/**
 * The new system's limit on new shares, as the press stopped at it (workplan
 * 0104, Status of 2026-10-25): our sentence, saying when to apply again, in
 * English and in Dutch, and the seconds the new system asked for when it did.
 */
export interface ShareLimitReached {
  readonly retryAfterSeconds?: number;
  readonly reason: string;
  readonly reasonNl?: string;
}

/** What a folder press that went ahead did, row by row (the route's 200). */
export interface ShareFolderApplied {
  readonly status: string;
  readonly pressedBy: string;
  readonly parentKey: string;
  readonly applied: ReadonlyArray<ShareGrantRow>;
  readonly refused: ReadonlyArray<ShareRowRefused>;
  /** Links and manual rows, which the press leaves to the checklist. */
  readonly leftForChecklist: { readonly links: number; readonly manual: number };
  readonly waitingForCutover: number;
  /**
   * The rows the press stopped before at the new system's limit on new
   * shares: none refused, all still open. Absent from a server older than
   * this field, which reported them as refused.
   */
  readonly waitingForLimit?: ReadonlyArray<ShareRowWaiting>;
  /** The limit it stopped at, when `waitingForLimit` is not empty. */
  readonly limit?: ShareLimitReached;
}

/**
 * ONE PRESS OVER ONE FOLDER (2026-09-19), every address confirmed first.
 *
 * Not `apply-all` with a filter. The one-go press is the cutover moment —
 * everything, deliberately; this reaches one folder's worth of people, so it
 * carries ADR-0032 §6 at folder scale: `confirmed` must hold an address a
 * person checked for EVERY distinct grantee the press would invite, or the
 * server sends nothing and answers 409 with exactly who is missing.
 *
 * The folder is named by `parentKey` alone. Which rows are in it is the
 * server's answer, from the same grouping rule the screen folds with — a
 * caller cannot widen a press by listing rows, and the two surfaces cannot
 * drift about what a folder covers.
 *
 * A refusal arrives as `DecisionRefusedError`, like every other refusal on
 * this surface, so the screen renders the server's sentence rather than a
 * client-side guess at what it must have meant.
 *
 * A press that went ahead answers 200, and the rows the new system refused
 * are in `refused`, each with the server's sentence (`ShareRowRefused`). They
 * stay open, so the screen says them under the folder. So are the rows it
 * stopped before at the new system's limit on new shares, in
 * `waitingForLimit`, with the one sentence in `limit` saying when to apply
 * again.
 */
export async function applyShareFolder(
  mappingId: string,
  parentKey: string,
  confirmed: Readonly<Record<string, string>>,
  note?: string,
): Promise<ShareFolderApplied> {
  try {
    return (
      await client.post<ShareFolderApplied>(
        `${mappingPath(mappingId)}/sharing/apply-folder`,
        { parentKey, confirmed, ...(note ? { note } : {}) },
      )
    ).data;
  } catch (err) {
    const res = (err as { response?: { status: number; data?: DecisionRefused } }).response;
    if (res?.data?.error) throw new DecisionRefusedError(res.data, res.status);
    throw err;
  }
}

export async function fetchStatus(): Promise<StatusReport> {
  return (await client.get<StatusReport>('/status')).data;
}

/**
 * STOP OR RESUME ONE DATA TYPE (workplan 0128 T4, slice 3c): the one press
 * both editions take, at `…/domains/{domain}/stop` or `…/resume` under the
 * mapping's own path (`/mappings/{id}` on the appliance, `/migrations/{id}`
 * on managed).
 *
 * Offered exactly where the page's stop choices say so (`pathStopChoices`,
 * the door's own rule). A refusal the page did not foresee, such as another
 * tab stopping the last other data type first, is a 409 whose `message` is
 * the door's sentence, which the caller shows as it is.
 */
export async function stopOrResumeDataType(
  mappingId: string,
  domain: string,
  action: 'stop' | 'resume',
): Promise<{ id: string; domain: string; stopped: boolean; changed: boolean }> {
  return (
    await client.post<{ id: string; domain: string; stopped: boolean; changed: boolean }>(
      `${mappingPath(mappingId)}/domains/${encodeURIComponent(domain)}/${action}`,
    )
  ).data;
}

/** One migration's data types, as the Finish page reads them. */
export interface MappingDataTypes {
  /** Each data type's pass row (`buildDomainStatusReports`). */
  readonly domains: readonly DomainStatusReport[];
  /**
   * Each data type's ending as the page offers it (0128 T5, slice 7b), or
   * undefined when the server sent none: the page then offers no ending
   * rather than guessing one.
   */
  readonly endings?: readonly EndingChoiceView[];
  /**
   * The migration's window (workplan 0170 §5.2), or undefined when the server
   * sent none: an API from before 0170, or a window this page cannot read. A
   * migration of only the last 90 days is not switched over before *Copy
   * everything* (D8), so the Finish page reads it to offer no switch-over.
   */
  readonly window?: MigrationWindowView;
  /** The day it stopped because nobody confirmed it for a year, `YYYY-MM-DD` (0189 T21); managed only. */
  readonly stoppedUnconfirmed?: string;
}

/** Endings as the page offers them, or undefined when there are none it can read. */
function readEndings(raw: unknown): readonly EndingChoiceView[] | undefined {
  const parsed = EndingChoiceSchema.array().safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

/** The window as the page reads it, or undefined when there is none it can read. */
function readWindow(raw: unknown): MigrationWindowView | undefined {
  const parsed = WindowSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

/**
 * One migration's data types, from whichever payload this edition serves
 * them on (0125 T7): the appliance's `/status`, filtered to this mapping, or
 * managed's `GET /migrations/{id}`. Both carry `buildDomainStatusReports`
 * rows, which is what lets one screen read either without an edition fork,
 * and each data type's ending by one rule (0128 T5, slice 7b): the
 * appliance's `endings`, managed's `endingChoices`.
 */
export async function fetchMappingDataTypes(mappingId: string): Promise<MappingDataTypes> {
  if (isSelfHost()) {
    const status = await fetchStatus();
    const mapping = status.mappings.find((m) => m.mappingId === mappingId);
    const endings = readEndings(mapping?.endings);
    const window = readWindow(mapping?.window);
    return {
      domains: mapping?.domains ?? [],
      ...(endings === undefined ? {} : { endings }),
      ...(window === undefined ? {} : { window }),
    };
  }
  const detail = (
    await client.get<{
      domainStatus?: DomainStatusReport[];
      endingChoices?: unknown;
      window?: unknown;
      stoppedUnconfirmed?: unknown;
    }>(mappingPath(mappingId))
  ).data;
  const endings = readEndings(detail.endingChoices);
  const window = readWindow(detail.window);
  return {
    domains: detail.domainStatus ?? [],
    ...(endings === undefined ? {} : { endings }),
    ...(window === undefined ? {} : { window }),
    ...(typeof detail.stoppedUnconfirmed === 'string' ? { stoppedUnconfirmed: detail.stoppedUnconfirmed } : {}),
  };
}

/** Why the ending door refused, as it said it (0128 T5, slice 7a). */
export interface PathEndingRefusal {
  /** `end_refused` or `keep_refused`. */
  readonly error: string;
  /**
   * The code: `not_running`, `not_a_path`, `stopped`, `unresolved_failures`,
   * `recent_only` (not before *Copy everything*, workplan 0170 D8), or
   * `test_migration` (a test migration is never ended or kept, workplan 0162
   * T3).
   */
  readonly refused: string;
  /** The door's own sentence. */
  readonly message: string;
  /** Its Dutch half, where the door sent one: the page shows it to a Dutch reader. */
  readonly messageNl?: string;
  /** Only the open failures' refusal is one a forced End goes over. */
  readonly forceable?: true;
  /** How many of the data type's items wait on a decision, for that refusal. */
  readonly count?: number;
}

/** A refusal to end or keep a data type, kept distinct from a transport failure. */
export class PathEndingRefusedError extends Error {
  readonly refusal: PathEndingRefusal;
  constructor(refusal: PathEndingRefusal) {
    super(refusal.message);
    this.refusal = refusal;
    this.name = 'PathEndingRefusedError';
  }
}

/**
 * END OR KEEP ONE DATA TYPE (workplan 0128 T3, T5 slices 7a and 7b): the one
 * press both editions take, at `…/domains/{domain}/end` or `…/keep` under the
 * mapping's own path. End makes the data type `done`; Keep copying puts it in
 * the continuous lane. `force` ends it over its own items still awaiting a
 * decision, knowingly.
 *
 * Offered exactly where the page's ending choices say so; a refusal is a 409
 * whose `message` is the door's sentence, thrown as `PathEndingRefusedError`
 * so the page can offer the force where the door said it is forceable.
 */
export async function endOrKeepDataType(
  mappingId: string,
  domain: string,
  ending: 'end' | 'keep',
  force = false,
): Promise<{ changed: boolean; migration?: { from: string; to: string } }> {
  const path =
    `${mappingPath(mappingId)}/domains/${encodeURIComponent(domain)}/${ending}` +
    (force && ending === 'end' ? '?force=true' : '');
  try {
    return (await client.post<{ changed: boolean; migration?: { from: string; to: string } }>(path)).data;
  } catch (err) {
    const res = (err as { response?: { status: number; data?: Partial<PathEndingRefusal> } }).response;
    if (res?.status === 409 && typeof res.data?.refused === 'string') {
      throw new PathEndingRefusedError({
        error: res.data.error ?? `${ending}_refused`,
        refused: res.data.refused,
        message: res.data.message ?? res.data.refused,
        ...(typeof res.data.messageNl === 'string' ? { messageNl: res.data.messageNl } : {}),
        ...(res.data.forceable === true ? { forceable: true as const } : {}),
        ...(typeof res.data.count === 'number' ? { count: res.data.count } : {}),
      });
    }
    throw err;
  }
}

/**
 * The appliance's discovery counts, for every configured mapping.
 *
 * Appliance-only, like `/status`: the managed edition answers per mapping
 * (`/api/migrations/{id}/discovery`) through `mapping-service.ts`, because a
 * tenant's confirm step is about the ONE mapping they just created rather than
 * everything they have.
 */
export async function fetchAllDiscovery(): Promise<Readonly<Record<string, DiscoveryRecord[]>>> {
  return (await client.get<Record<string, DiscoveryRecord[]>>('/discovery')).data;
}

export async function fetchScopeManifest(): Promise<ScopeManifest> {
  return (await client.get<ScopeManifest>('/scope-manifest')).data;
}

/** One pool's line before Start (workplan 0171 T9): what lands there, what it needs, what it has. */
export interface DestinationSpacePool {
  readonly pool: string;
  readonly destination: string;
  readonly dataTypes: ReadonlyArray<DiscoveryDomain>;
  readonly needBytes: number;
  readonly capacity: DestinationCapacity;
}

/**
 * Free space at each destination of a migration, read live (workplan 0171
 * T9). Under the mapping's own path on either edition: managed answers
 * `/api/migrations/:id/destination-space`, the appliance
 * `/mappings/:id/destination-space`, in one shape.
 */
export async function fetchDestinationSpace(mappingId: string): Promise<DestinationSpacePool[]> {
  const data = (await client.get<{ pools?: unknown }>(`${mappingPath(mappingId)}/destination-space`)).data;
  if (!Array.isArray(data.pools)) throw new Error('The free-space answer carried no list of pools.');
  return data.pools as DestinationSpacePool[];
}

/**
 * The green light: activate a paused (draft) mapping so it starts syncing.
 *
 * Idempotent for one already active; refused once a migration has moved on to
 * cutover or done.
 */
export async function startMigration(mappingId: string): Promise<unknown> {
  return (await client.post(`${mappingPath(mappingId)}/start`)).data;
}

/**
 * Run one pass now and answer when it finishes.
 *
 * Single-flight per mapping on the server, so this can never start a second
 * concurrent pass — but with a sharp edge worth knowing: the pass you get back
 * may have STARTED BEFORE you asked. A caller that needs "a pass that saw my
 * change" has to re-check and ask again rather than trusting one call.
 */
export async function runPass(mappingId: string): Promise<unknown> {
  return (await client.post(`${mappingPath(mappingId)}/run`, undefined, {
    timeout: 15 * 60 * 1000,
  })).data;
}

/**
 * Run the §20 verification gate.
 *
 * **Starting is expensive and does real work**: the scan counts and samples
 * the TARGET for every enabled domain. That is why it is a POST behind a
 * button the operator presses — and why POLLING is safe: `fetchVerifyReport`
 * reads the run's state and never triggers anything (workplan 0017 T0).
 *
 * The pair replaced a synchronous GET that held one HTTP request open for the
 * whole scan, behind a 15-minute axios timeout. That worked exactly as long as
 * nothing between the browser and the appliance cut a quarter-hour request —
 * and could never work on managed, where target I/O belongs to the worker.
 *
 * `mappingId` is required by the managed edition and ignored by the appliance —
 * see `verifyPath()`, the same split the queues have.
 */
export async function startVerification(mappingId?: string): Promise<VerifyStartResponse> {
  return (await client.post<VerifyStartResponse>(verifyPath('start', mappingId))).data;
}

/** The current run's state. A status read — safe to poll, starts nothing. */
export async function fetchVerifyReport(mappingId?: string): Promise<VerificationRunReport> {
  return (await client.get<VerificationRunReport>(verifyPath('report', mappingId))).data;
}

/**
 * D10's confirmed list (workplan 0117 T2) — the headline, the rows that are
 * NOT verified, and the total.
 *
 * **This WALKS the mapping's items.** The headline is derived at read time, on
 * purpose: `countsAsVerified` is the one place that decides what the word
 * means, and counting it in SQL would be a second. So this is a page somebody
 * opens, never something to poll — a screen watching a pass polls
 * `fetchRuns`, which reads one row, and re-reads this when the run lands.
 */
export async function fetchConfirmedList(mappingId?: string): Promise<ConfirmedListResponse> {
  return (await client.get<ConfirmedListResponse>(queuePath('confirmed-list', mappingId))).data;
}

/**
 * Start a confirmation pass, or join the one already running.
 *
 * `started: false` is not an error — it means a pass was under way and this
 * request joined it, the same idempotent shape `startVerification` and
 * `POST .../start` take. A second pass over the same account would pay for
 * every byte twice to answer a question already being answered.
 */
export async function startConfirmation(mappingId?: string): Promise<ConfirmStartResponse> {
  return (await client.post<ConfirmStartResponse>(queuePath('confirm', mappingId))).data;
}

/**
 * The full export (D10), fetched as BYTES and handed to the browser.
 *
 * `responseType: 'blob'` rather than the default, and that is not a detail.
 * The server writes a **BOM** so Excel reads the file as UTF-8 instead of the
 * local codepage, and it quotes leading `=`/`+`/`-`/`@` out of being formulas;
 * both are byte-level decisions taken on the server, and letting axios parse
 * the body to a string and re-encode it here would be a second opinion about
 * bytes somebody opens in a spreadsheet.
 *
 * Fetched through this client rather than linked with an `<a href>`, because a
 * plain link carries no `Authorization` header and this route is behind
 * `authenticate` on managed — a link would download a 401 page named `.csv`.
 * The whole account lands in memory to become a Blob, which is what a browser
 * download is; the server still streams it a page at a time so the API does
 * not.
 */
export async function fetchConfirmedListExport(
  mappingId?: string,
): Promise<{ blob: Blob; filename: string }> {
  const response = await client.get<Blob>(`${queuePath('confirmed-list', mappingId)}/export`, {
    responseType: 'blob',
  });
  // The server names the file; both editions set it. Honour that name rather
  // than inventing one, so the appliance's whole-account export is not saved
  // under a mapping id it does not describe.
  const disposition = String(response.headers['content-disposition'] ?? '');
  const named = /filename="([^"]+)"/.exec(disposition)?.[1];
  return {
    blob: response.data,
    filename: named ?? `confirmed-${mappingId ?? 'all'}.csv`,
  };
}

/**
 * Ask for one more sync pass, in each edition's own temporal shape (0019 T5).
 *
 * The appliance runs the pass and answers when it FINISHES (single-flight —
 * see `runPass`, including its started-before-you-asked sharp edge). The
 * managed edition enqueues a delta-sync job and answers at once; the pass
 * itself lands in the run history, executed by the same task the sync tick
 * triggers. The Finish screen says which of the two happened rather than
 * letting "done" mean two different things.
 */
export async function requestFinalPass(mappingId: string): Promise<'finished' | 'queued'> {
  if (isSelfHost()) {
    await runPass(mappingId);
    return 'finished';
  }
  // `final`: the pass before the switch, which Free's pace never holds back
  // (`free-pace.ts` in the API, workplan 0157 T2).
  await client.post(`${mappingPath(mappingId)}/sync`, { type: 'delta', final: true });
  return 'queued';
}


/**
 * Finish's step 4 (workplan 0171 T10, §7.2): the addresses at the old
 * provider that deliver into this mailbox, read live. Both editions serve it
 * at the mapping's own path.
 */
export async function fetchFinishAddresses(mappingId: string): Promise<FinishAddresses> {
  return (await client.get<FinishAddresses>(`${mappingPath(mappingId)}/finish/addresses`)).data;
}

/** The answer of the MX check (§7.3): one line for the domain, or why none was asked. */
export type MxCheckAnswer =
  | { readonly domain: string; readonly reading: MxReading }
  | { readonly domain: null; readonly reason: 'not_own_domain' };

/** Check MX now (§7.3): read-only, paced by the server to one per ten seconds. */
export async function checkMxNow(mappingId: string): Promise<MxCheckAnswer> {
  return (await client.post<MxCheckAnswer>(`${mappingPath(mappingId)}/finish/mx-check`)).data;
}
