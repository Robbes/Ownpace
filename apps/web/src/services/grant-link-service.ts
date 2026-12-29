// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The owner's calls for links (workplan 0108 T3, 0122 T2): a person's, which
 * are made here since a link is the person's (ADR-0035, amended 2026-09-29),
 * and a migration's, which are only listed and revoked since the owner's
 * answer of 2026-10-03 (*"yes, replace the per-migration links"*).
 *
 * Its own file rather than another section of `mapping-service.ts`, because
 * what it carries is different in kind: `personLinkApi.issue` returns the ONE
 * response in this application that ever contains a bearer secret. Keeping it
 * visible in a small file is the point — the next person to widen a cache, add
 * a log line, or persist a query result should be looking straight at the
 * reason not to.
 *
 * ## Nothing here is stored, retried or remembered
 *
 * `issue` is deliberately not a react-query mutation with a cached result. The
 * URL exists once, in the component's own state, until the owner navigates
 * away. It is never written to `localStorage`, never put in a query cache, and
 * never re-fetched — because it CANNOT be re-fetched: the server holds a hash.
 *
 * Shapes are parsed rather than trusted (`mapping-service.ts`'s convention):
 * the link state drives what the screen tells an owner about who still has
 * access, and a silently-changed field would make that answer wrong rather
 * than absent.
 */

import { z } from 'zod';
import { DISCOVERY_DOMAINS, type DiscoveryDomain, type PersonVoice } from '@openmig/shared';
import apiClient from './api.ts';

/**
 * The expiries the owner may choose. Duplicated from
 * `@openmig/ledger`'s `MAPPING_LINK_EXPIRY_DAYS` rather than imported: the web
 * bundle does not depend on the ledger (it is a server package carrying pg),
 * and the API refuses anything outside its own list, so a drift here fails
 * loudly at the button rather than quietly minting an unintended lifetime.
 */
export const GRANT_LINK_EXPIRY_DAYS = [1, 7, 30] as const;
export const DEFAULT_GRANT_LINK_EXPIRY_DAYS = 7;

/**
 * The progress link's own lifetimes, longer by design (ADR-0035, workplan
 * 0122): the credential step is short-lived and single-use, the page it leaves
 * behind is longer-lived and revocable. Duplicated from the ledger for the
 * reason above.
 */
export const VIEW_LINK_EXPIRY_DAYS = [30, 90, 180] as const;
export const DEFAULT_VIEW_LINK_EXPIRY_DAYS = 90;

export type MappingLinkPurpose = 'grant' | 'view';

/**
 * What a member may ask the door for, for a person: the two purposes a link
 * ever had, and the one link that does both jobs (ADR-0035, amended
 * 2026-11-26; workplan 0176 T4). `one` is the door's word: its row is a page
 * that also asks, until `asksUntil`.
 */
export type PersonLinkAsk = MappingLinkPurpose | 'one';

/** What each purpose offers, so a screen cannot pair the wrong two. */
export const LINK_LIFETIMES: Readonly<
  Record<MappingLinkPurpose, { readonly days: readonly number[]; readonly fallback: number }>
> = {
  grant: { days: GRANT_LINK_EXPIRY_DAYS, fallback: DEFAULT_GRANT_LINK_EXPIRY_DAYS },
  view: { days: VIEW_LINK_EXPIRY_DAYS, fallback: DEFAULT_VIEW_LINK_EXPIRY_DAYS },
};

export const GrantLinkSchema = z.object({
  id: z.string(),
  purpose: z.enum(['grant', 'view', 'one']),
  state: z.enum(['live', 'used', 'revoked', 'expired']),
  createdAt: z.string(),
  createdBy: z.string(),
  expiresAt: z.string(),
  // The one link only: until when it asks. `expiresAt` is when its page ends.
  asksUntil: z.string().optional(),
  usedAt: z.string().nullable(),
  revokedAt: z.string().nullable(),
});
export type GrantLink = z.infer<typeof GrantLinkSchema>;

const IssuedSchema = z.object({
  id: z.string(),
  purpose: z.enum(['grant', 'view', 'one']),
  url: z.string(),
  expiresAt: z.string(),
  // The one link only: until when it asks. `expiresAt` is when its page ends.
  asksUntil: z.string().optional(),
  expiryDays: z.number(),
  distribution: z.string(),
  // A person's grant link made while every account of theirs was connected
  // asks each of them again (managed migration 0036). A migration's never does.
  asksAgain: z.boolean().optional(),
  // The one link, made after the person stopped an account themselves: the
  // new link asks for it again (workplan 0176 T4, §8.4). Absent otherwise.
  asksAfterAStop: z.literal(true).optional().catch(undefined),
  // The one link, made while every account is connected: it asks nothing now
  // and is the person's page (workplan 0176 T4, §8.4). Absent otherwise.
  asksNothing: z.literal(true).optional().catch(undefined),
  // What a person's grant link asks for, for the message sent with it (0176
  // T8): data types this screen has words for, and destination kinds.
  copies: z
    .object({
      domains: z.array(z.string()).transform((ds) => ds.filter((d): d is DiscoveryDomain => (DISCOVERY_DOMAINS as readonly string[]).includes(d))),
      to: z.array(z.string()),
    })
    .optional(),
  // How the person's pages speak to them now (0176 T7), as the link was made.
  voice: z.enum(['nl-u', 'nl-je', 'en']).nullable().optional().catch(null),
});
export type IssuedGrantLink = z.infer<typeof IssuedSchema>;

/**
 * What a person's grant does to a migration of theirs that waits for it, once
 * it lands (start when granted, per person; the owner, 2026-10-03): it starts
 * by itself, the owner reviews and starts it, or it had run and gets its way
 * in back. The server's `OnceGranted`.
 */
export const ONCE_GRANTED = ['starts_by_itself', 'review_and_start', 'ran_before'] as const;
/** One account a migration waits for (workplan 0174 §4.6), with a password's tries on the live link. */
const WaitingAccountSchema = z.object({
  role: z.enum(['source', 'target']),
  way: z.enum(['sign-in', 'password']),
  account: z.string(),
  tries: z.object({ refused: z.number(), left: z.number(), locked: z.boolean() }).optional(),
});
export type WaitingAccount = z.infer<typeof WaitingAccountSchema>;

const AwaitingGrantSchema = z.object({
  mappingId: z.string(),
  then: z.enum(ONCE_GRANTED),
  /** Absent from a server older than 0174: nothing more is said. */
  waitsFor: z.array(WaitingAccountSchema).default([]),
});
export type AwaitingGrant = z.infer<typeof AwaitingGrantSchema>;

/** What a member's press on a person's one link answers: its dates now. */
const OneLinkChangedSchema = z.object({
  id: z.string(),
  asksUntil: z.string(),
  expiresAt: z.string(),
  // *Ask again* only: for how many accounts the link can be pressed now, and
  // whether that is each of them again because every one was connected.
  asks: z.number().int().optional(),
  asksEachAgain: z.literal(true).optional().catch(undefined),
});
export type OneLinkChanged = z.infer<typeof OneLinkChangedSchema>;

export const grantLinkApi = {
  list: async (mappingId: string): Promise<GrantLink[]> => {
    const res = await apiClient.get(`/migrations/${encodeURIComponent(mappingId)}/links`);
    return z.array(GrantLinkSchema).parse(res.data.links);
  },

  revoke: async (mappingId: string, linkId: string): Promise<void> => {
    await apiClient.delete(
      `/migrations/${encodeURIComponent(mappingId)}/links/${encodeURIComponent(linkId)}`,
    );
  },
};

/**
 * A PERSON'S link (ADR-0035, amended 2026-09-29; workplan 0153 T5 (b)): one
 * grant link and one progress link for all of their migrations, at
 * `/people/:personId/links`. The same shapes as a migration's.
 */
export const personLinkApi = {
  list: async (personId: string): Promise<GrantLink[]> => {
    const res = await apiClient.get(`/people/${encodeURIComponent(personId)}/links`);
    return z.array(GrantLinkSchema).parse(res.data.links);
  },

  /**
   * `voice` is how the person's pages speak to them (workplan 0176 T7); a
   * progress link sends none. Nothing asks who you are to them (D7, reversed
   * by the owner on 2026-11-26).
   */
  issue: async (
    personId: string,
    purpose: PersonLinkAsk,
    expiryDays: number,
    extra?: { readonly voice?: PersonVoice },
  ): Promise<IssuedGrantLink> => {
    const res = await apiClient.post(`/people/${encodeURIComponent(personId)}/links`, {
      purpose,
      expiryDays,
      ...(extra?.voice === undefined ? {} : { voice: extra.voice }),
    });
    return IssuedSchema.parse(res.data);
  },

  revoke: async (personId: string, linkId: string): Promise<void> => {
    await apiClient.delete(`/people/${encodeURIComponent(personId)}/links/${encodeURIComponent(linkId)}`);
  },

  /**
   * A member asks again on the person's own link (workplan 0176 §8.4): for
   * thirty days it asks for what is not connected, what they stopped
   * included. `asks` is for how many accounts it can be pressed now.
   */
  askAgain: async (personId: string, linkId: string): Promise<OneLinkChanged> => {
    const res = await apiClient.post(
      `/people/${encodeURIComponent(personId)}/links/${encodeURIComponent(linkId)}/ask-again`,
    );
    return OneLinkChangedSchema.parse(res.data);
  },

  /** A member extends the page of the person's own link to ninety days from now (§8.2). */
  extend: async (personId: string, linkId: string): Promise<OneLinkChanged> => {
    const res = await apiClient.post(`/people/${encodeURIComponent(personId)}/links/${encodeURIComponent(linkId)}/extend`);
    return OneLinkChangedSchema.parse(res.data);
  },

  /** Which of their migrations wait for their grant, and what it does to each. */
  awaiting: async (personId: string): Promise<AwaitingGrant[]> => {
    const res = await apiClient.get(`/people/${encodeURIComponent(personId)}/awaiting-grant`);
    return z.array(AwaitingGrantSchema).parse(res.data.migrations);
  },
};
