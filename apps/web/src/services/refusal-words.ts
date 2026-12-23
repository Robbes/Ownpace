// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REFUSAL'S WORDS, AND ITS DUTCH WHERE THE SERVER SENT IT (workplan 0182 T3,
 * T4, T7).
 *
 * Both editions say why in `message`, and in Dutch in `messageNl`: the managed
 * API since 0182 T3, the appliance since T4. The API's rate limit too since
 * T3's last group: it said its English as `message` and as `reason`, and its
 * Dutch only as `reasonNl` (0182 §2.4). No server says `reason`, `reasonNl` or
 * a `hint` any more, and since T7 none of them is read.
 *
 * The screens that read a refused press themselves read it here, with the
 * rule `serverMessage` (`api.ts`) keeps for every other refusal: `message`,
 * and its Dutch `messageNl`, and nothing else. One reader, so no screen shows
 * a refusal's sentence as its bare code, and none shows a Dutch reader the
 * English of a refusal that sent its Dutch. A module of its own, not
 * `operating-service.ts`, so a screen's tests that stand in for the service
 * still read a refusal through it.
 */

import { referenceInFaultOnOurSide, type DecisionRefused } from '@openmig/shared';
import { activeLocale, tActive } from '../i18n/active-locale.ts';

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
 * The sentence a refusal's body says, `message`, and its Dutch, `messageNl`;
 * or undefined when it says none (no body, or one with only a code).
 */
export function refusalSentence(body: unknown): RefusalSentence | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const b = body as { message?: unknown; messageNl?: unknown };
  const message = said(b.message);
  return message === undefined ? undefined : sentence(message, said(b.messageNl));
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
 * these screens read `message` alone.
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
 * the server sent the Dutch (`refusalSentence`); else the code. A fault on our
 * side is said as `serverMessage` says one: its sentence is English only, so
 * the dictionary's, with its reference.
 *
 * In the language the screen is in, unless the caller names one (2026-12-23):
 * five callers named none, and showed a Dutch reader the English of a refusal
 * whose Dutch had come with it.
 */
export function refusalWords(refusal: DecisionRefused, locale: string = activeLocale()): string {
  const words = refusalSentence(refusal);
  if (words === undefined) return refusal.error;
  const reference = referenceInFaultOnOurSide(words.en);
  if (reference !== undefined) return tActive('answer.fault', { reference });
  return locale === 'nl' && words.nl !== undefined ? words.nl : words.en;
}
