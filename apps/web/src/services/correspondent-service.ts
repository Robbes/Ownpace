// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Client for the list of who writes to a mailbox (ADR-0056;
 * workplan 0188 §8.5, T6).
 *
 * Both editions answer `/correspondents` in one shape (`@openmig/shared`,
 * `correspondent-list.ts`): managed at `/api/correspondents`, the appliance at
 * its root. `operatingBaseUrl()` carries that difference, as it does for the
 * address changes. A module of its own, beside `operating-service.ts`, so a
 * page that reads the list is not a change to every test that stands in for
 * that one.
 *
 * Parsed: a row whose shape drifted would otherwise render as a sender with
 * nothing to say. A way's link is the server's, read from the sender's own
 * mail at the press and never kept; the page shows it, and never builds one.
 */

import axios, { type AxiosInstance } from 'axios';
import { z } from 'zod';
import { isSelfHost, operatingBaseUrl } from './edition.ts';
import { onInvitationUnanswered, onUnauthorized } from './api.ts';
import { rememberFault } from './recent-errors.ts';
import { saysWhosePage } from './whose-page.ts';

const client: AxiosInstance = axios.create({
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// The base is read per request, not when the module loads.
// The sign-in is a cookie the browser sends by itself (workplan 0158 T2).
client.interceptors.request.use((config) => {
  config.baseURL = operatingBaseUrl();
  return config;
});
saysWhosePage(client);

// Session expiry, an invitation not answered yet and a fault's reference, as
// `operating-service.ts` does.
client.interceptors.response.use(
  (response) => response,
  (error) => {
    rememberFault(error);
    if (!isSelfHost() && error.response?.status === 401) onUnauthorized();
    onInvitationUnanswered(error);
    return Promise.reject(error);
  },
);

/** Why no reading of a mailbox can start now, or null where one can: the list's 90 days are over. */
const CannotStartSchema = z.enum(['term_over']).nullable();
export type WhoWritesCannotStart = z.infer<typeof CannotStartSchema>;

const OverviewSchema = z.object({
  enabled: z.boolean(),
  mailboxes: z.array(
    z.object({
      mappingId: z.string(),
      mailbox: z.string(),
      consented: z.boolean(),
      cannotStart: CannotStartSchema,
      // The account the mailbox's mail is read from: the Accounts page leads from that
      // account's row to this list (0188 §12.4). A server that names none sends null or nothing.
      accountId: z.string().nullable().default(null),
    }),
  ),
  /**
   * The accounts a list can be made from before they are in any migration
   * (workplan 0188 §12). Empty wherever that is not turned on, and on the
   * appliance; a server that names none sends the empty list.
   */
  accounts: z.array(z.object({ accountId: z.string(), mailbox: z.string(), consented: z.boolean() })).default([]),
});
export type WhoWritesOverview = z.infer<typeof OverviewSchema>;

const ScanSchema = z.object({
  state: z.enum(['never', 'queued', 'reading', 'finished', 'stopped']),
  startedAt: z.string().nullable(),
  endedAt: z.string().nullable(),
  foldersTotal: z.number().nullable(),
  foldersRead: z.number(),
  messagesRead: z.number(),
  stoppedBecause: z.string().nullable(),
  periodFrom: z.string().nullable(),
});
export type WhoWritesScan = z.infer<typeof ScanSchema>;

const AddressSchema = z.union([
  z.object({ changes: z.literal(true), newAddress: z.string() }),
  z.object({ changes: z.literal(false) }),
]);
export type WhoWritesAddress = z.infer<typeof AddressSchema>;

const MARKS = ['stopped', 'moved', 'kept'] as const;
export type SenderMark = (typeof MARKS)[number];
/** What a person can say they did; `cleared` takes the mark off. */
export type SenderAction = SenderMark | 'cleared';

const SenderSchema = z.object({
  id: z.string(),
  kind: z.enum(['list', 'automated', 'unsure']),
  name: z.string().nullable(),
  domain: z.string(),
  messages: z.number(),
  firstSeenAt: z.string().nullable(),
  lastSeenAt: z.string().nullable(),
  howOften: z.enum(['few', 'daily', 'weekly', 'monthly', 'less']).nullable(),
  offers: z.object({ link: z.boolean(), mail: z.boolean(), oneClick: z.boolean() }),
  confirmed: z.boolean(),
  mark: z.enum(MARKS).nullable(),
  markedAt: z.string().nullable(),
});
export type Sender = z.infer<typeof SenderSchema>;

const ListSchema = z.object({
  /** What the list hangs on: a migration, or an account that is in no migration of mail (0188 §12). */
  of: z.enum(['migration', 'account']),
  mappingId: z.string().nullable(),
  accountId: z.string().nullable(),
  mailbox: z.string(),
  notice: z.string(),
  consent: z.object({ at: z.string(), notice: z.string() }).nullable(),
  scan: ScanSchema.nullable(),
  cannotStart: CannotStartSchema,
  address: AddressSchema,
  senders: z.array(SenderSchema),
});
export type WhoWritesList = z.infer<typeof ListSchema>;

const WaySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('link'), url: z.string(), host: z.string() }),
  z.object({ kind: z.literal('mail'), href: z.string(), address: z.string(), subject: z.string().nullable() }),
  z.object({ kind: z.literal('provider_page'), url: z.string(), host: z.string(), provider: z.string() }),
]);
export type SenderWay = z.infer<typeof WaySchema>;

const DetailSchema = z.object({
  sender: SenderSchema,
  ways: z.array(WaySchema),
  withheld: z.enum(['not_confirmed', 'message_gone']).nullable(),
  address: AddressSchema,
});
export type SenderDetail = z.infer<typeof DetailSchema>;

/**
 * WHICH LIST: a migration's, by the migration's id, or one made from an
 * account that is in no migration, by the account's (workplan 0188 §12). The
 * same six doors either way, under two addresses.
 */
export type WhoWritesAt = string | { readonly accountId: string };

const at = (which: WhoWritesAt): string =>
  typeof which === 'string'
    ? `/correspondents/${encodeURIComponent(which)}`
    : `/correspondents/accounts/${encodeURIComponent(which.accountId)}`;

/** Is the list offered here, and for which of your mailboxes. */
export async function fetchWhoWritesOverview(): Promise<WhoWritesOverview> {
  return OverviewSchema.parse((await client.get('/correspondents')).data);
}

/** One mailbox's list: the yes, how far the reading came, and its senders. */
export async function fetchWhoWrites(which: WhoWritesAt): Promise<WhoWritesList> {
  return ListSchema.parse((await client.get(at(which))).data);
}

/** The yes, for the notice the page showed. */
export async function giveWhoWritesConsent(which: WhoWritesAt, notice: string): Promise<WhoWritesList> {
  return ListSchema.parse((await client.put(`${at(which)}/consent`, { notice })).data);
}

/** Start the reading, or the next one. It answers at once; the list says how far it came. */
export async function startWhoWritesScan(which: WhoWritesAt): Promise<WhoWritesScan> {
  return z.object({ started: z.literal(true), scan: ScanSchema }).parse((await client.post(`${at(which)}/scan`)).data).scan;
}

/** One sender, read again from its last message: what its own lines offer. */
export async function fetchSender(which: WhoWritesAt, senderId: string): Promise<SenderDetail> {
  return DetailSchema.parse((await client.get(`${at(which)}/senders/${encodeURIComponent(senderId)}`)).data);
}

/** Say what you did about a sender. */
export async function markSender(which: WhoWritesAt, senderId: string, action: SenderAction): Promise<Sender> {
  return SenderSchema.parse(
    (await client.post(`${at(which)}/senders/${encodeURIComponent(senderId)}/actions`, { action })).data,
  );
}

/** Delete the list, and take the yes back. */
export async function deleteWhoWrites(which: WhoWritesAt): Promise<WhoWritesList> {
  return ListSchema.parse((await client.delete(at(which))).data);
}
