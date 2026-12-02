// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REFUSAL'S WORDS, AND ITS DUTCH WHERE THE SERVER SENT IT (workplan 0182 T3).
 *
 * The managed API says why in `message`, and in Dutch in `messageNl` (0182
 * T3), its rate limit too since T3's last group: it said its English as
 * `message` and as `reason`, and its Dutch only as `reasonNl` (0182 §2.4), a
 * pair still read until T7. The appliance says why in `reason` and
 * `reasonNl`, or in `hint`, until it moves too (0182 T4).
 *
 * The screens that read a refused press themselves read it here, with the
 * rule `serverMessage` (`api.ts`) keeps for every other refusal: `message`
 * first, its Dutch `messageNl`, or `reasonNl` beside a `reason` that is the
 * same sentence, and never a `reasonNl` of another sentence; else `reason` and
 * its `reasonNl`. One reader, so no screen shows a managed refusal as its bare
 * code, and none shows a Dutch reader the English of a refusal that sent its
 * Dutch. A module of its own, not `operating-service.ts`, so a screen's tests
 * that stand in for the service still read a refusal through it.
 */

import type { DecisionRefused } from '@openmig/shared';

/** A refusal's sentence, and its Dutch where the server sent one for it. */
export interface RefusalSentence {
  readonly en: string;
  readonly nl?: string;
}

/** A sentence: a string with something in it. */
function said(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/** `en`, with `nl` beside it only when there is one. */
function sentence(en: string, nl: string | undefined): RefusalSentence {
  return nl === undefined ? { en } : { en, nl };
}

/**
 * The sentence a refusal's body says, and its Dutch, or undefined when it says
 * none (no body, or one with only a code or a hint).
 */
export function refusalSentence(body: unknown): RefusalSentence | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const b = body as { message?: unknown; messageNl?: unknown; reason?: unknown; reasonNl?: unknown };
  const message = said(b.message);
  if (message !== undefined) {
    // Its Dutch is `messageNl`; or `reasonNl`, beside a `reason` that is the
    // same sentence, as the rate limit answered its 429 until 0182 T3's last
    // group (T7 drops it). A `reasonNl` of another sentence is not said for
    // this one.
    return sentence(message, said(b.messageNl) ?? (b.reason === message ? said(b.reasonNl) : undefined));
  }
  const reason = said(b.reason);
  return reason === undefined ? undefined : sentence(reason, said(b.reasonNl));
}

/**
 * What a screen that reads a refused press itself says (workplan 0182 T3): the
 * refusal's sentence where it was written for the person who pressed, in Dutch
 * to a Dutch reader where the server sent the Dutch (`refusalSentence`); or
 * undefined, for the screen's own line in the reader's language.
 *
 * Undefined for a validation's refusal: its sentence is the schema's own
 * English summed up for a program (`refuseInvalid` in the API, its issues as
 * `details`). It carried no sentence before it moved, so the screen said its
 * own line, and still does. Undefined too where the body says no `message`:
 * these screens read `message` alone, and on their doors the appliance's
 * `reason` is a parser's own words or a sentence for a program.
 */
export function sentenceForThePerson(body: unknown, locale?: string): string | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const b = body as { message?: unknown; details?: unknown };
  if (Array.isArray(b.details) || said(b.message) === undefined) return undefined;
  const words = refusalSentence(body);
  if (words === undefined) return undefined;
  return locale === 'nl' && words.nl !== undefined ? words.nl : words.en;
}

/**
 * What a refused press says: its sentence, in Dutch to a Dutch reader where
 * the server sent the Dutch (`refusalSentence`); else the appliance's `hint`;
 * else the code.
 */
export function refusalWords(refusal: DecisionRefused, locale?: string): string {
  const words = refusalSentence(refusal);
  if (words !== undefined) return locale === 'nl' && words.nl !== undefined ? words.nl : words.en;
  return said(refusal.hint) ?? refusal.error;
}
