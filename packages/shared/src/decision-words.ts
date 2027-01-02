// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A DECISION SAYS, IN ENGLISH AND IN DUTCH (the UX sweep; the owner's
 * answer of 2026-10-18 on `queues-decisions-server-english`).
 *
 * *Wacht op u* printed each decision's stored sentence, which the detectors
 * wrote in English only, under a Dutch category chip; and a new mailbox's
 * button read *Create a mapping for this mailbox*, though pressing it only
 * records the answer (`apps/api/src/routes/decisions.ts` acts on a shared
 * address's answer and on nothing else). So the sentence is built here, from
 * the decision's category and its detail, in both languages, and the button
 * says what pressing it does.
 *
 * THE DUTCH LIVES BESIDE ITS ENGLISH, in this file, updated together or
 * neither (`docs/i18n-prose-boundary.md`, class 4). The detectors store the
 * English of these same functions as the decision's `summary`, which the
 * notification mail says; the page says the half in its reader's language.
 * No schema change: what the sentence needs is in the detail already (the
 * address, a group's name), and a shared address's reason is kept there, in
 * both languages, from 2026-10-18 on.
 *
 * A decision these functions cannot say (another category, or a detail
 * without what the sentence needs) shows its stored summary, as served, and
 * says it is English. A row stored before reasons were kept asks its question
 * without one, rather than paste an English reason into a Dutch sentence.
 */

import type { DecisionRow } from './decisions.ts';
import { DECISION_EFFECTS, QUEUE_EFFECTS } from './operating-contract.ts';
import type { RemovalKind } from './ports.ts';

/** The two languages a decision is said in. */
export type DecisionLanguage = 'en' | 'nl';

/** A sentence, and the language it is in: the page marks English under Dutch. */
export interface DecisionText {
  readonly text: string;
  readonly lang: DecisionLanguage;
}

/**
 * A new mailbox's one answer. It records the answer and nothing more: no
 * migration starts and none is changed, so the button says the person will
 * see to it themselves. The detector stores the English as `proposedDefault`.
 */
export const NEW_MAILBOX_ANSWER = {
  en: 'Noted, I will handle it',
  nl: 'Genoteerd, ik regel het zelf',
} as const;

/** A mailbox on the old system that no migration covers. */
export function newMailboxSummary(address: string, lang: DecisionLanguage): string {
  return lang === 'nl'
    ? `${address} staat in het oude account, en geen migratie omvat het. Er wordt niets van gekopieerd.`
    : `${address} is in the old account, and no migration covers it. Nothing is copied from it.`;
}

/** What the shared-address question needs: the address, its name, and why we could not tell. */
export interface SharedAddressWords {
  readonly address: string;
  readonly displayName?: string;
  /** The classifier's reason, in the sentence's language. Absent on a row stored before 2026-10-18. */
  readonly reason?: string;
}

/**
 * §14.1's question about a shared address the old system did not describe:
 * one shared mailbox, or a distribution list. Asked about how the people at
 * the address use it, not about our data model.
 */
export function sharedAddressSummary(input: SharedAddressWords, lang: DecisionLanguage): string {
  const name = input.displayName ? `${input.displayName} (${input.address})` : input.address;
  if (lang === 'nl') {
    return (
      `Lezen de mensen die mail krijgen op ${name} die samen in één gedeeld postvak, ` +
      'of moet ieder een eigen kopie krijgen (een distributielijst)? ' +
      (input.reason
        ? `Dat konden we niet zien in het oude account: ${input.reason}.`
        : 'Dat konden we niet zien in het oude account.')
    );
  }
  return (
    `Do the people who get mail at ${name} read it together in one shared mailbox, ` +
    'or should each of them get their own copy (a distribution list)? ' +
    (input.reason
      ? `We could not tell from the old account: ${input.reason}.`
      : 'We could not tell from the old account.')
  );
}

/** One of the detail's facts when it is text with something in it, else nothing. */
function text(detail: DecisionRow['detail'] | undefined, key: string): string | undefined {
  const v = detail?.[key];
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

/**
 * The decision's sentence in the reader's language, built from its category
 * and detail; the stored summary, as served and marked English, when it
 * cannot be built.
 */
export function decisionSummary(
  decision: Pick<DecisionRow, 'category' | 'summary' | 'detail'>,
  lang: DecisionLanguage,
): DecisionText {
  const address = text(decision.detail, 'address');
  if (address && decision.category === 'new_mailbox') {
    return { text: newMailboxSummary(address, lang), lang };
  }
  if (address && decision.category === 'shared_address_pattern') {
    const displayName = text(decision.detail, 'displayName');
    // The reason in THIS language only: an English reason inside a Dutch
    // question is the half-translated sentence this file exists to end.
    const reason = text(decision.detail, lang === 'nl' ? 'reasonNl' : 'reason');
    return {
      text: sharedAddressSummary(
        { address, ...(displayName ? { displayName } : {}), ...(reason ? { reason } : {}) },
        lang,
      ),
      lang,
    };
  }
  return { text: decision.summary, lang: 'en' };
}

/**
 * The words on a decision's accept button, or nothing when it offers none.
 *
 * A new mailbox's says what pressing it does, whatever its row stored: rows
 * raised before 2026-10-18 stored *Create a mapping for this mailbox*. Any
 * other category's is the detector's own proposal, as served.
 */
export function decisionAcceptLabel(
  decision: Pick<DecisionRow, 'category' | 'proposedDefault'>,
  lang: DecisionLanguage,
): DecisionText | undefined {
  if (!decision.proposedDefault) return undefined;
  if (decision.category === 'new_mailbox') return { text: NEW_MAILBOX_ANSWER[lang], lang };
  return { text: decision.proposedDefault, lang: 'en' };
}

/** What answering or setting aside a decision did, in English and in Dutch. */
export type DecisionEffect = Readonly<Record<DecisionLanguage, string>>;

/**
 * What answering a decision says it did: that the migration acts on it only
 * where the answer changed something, which today is a shared address's
 * pattern written back to its discovered group. The caller says whether it
 * wrote one: a category alone cannot, because the API accepts a shared
 * address's answer that names no pattern, and that changes nothing. Both
 * editions answer a resolve with this.
 */
export function decisionResolvedEffect(changedSomething: boolean): DecisionEffect {
  return changedSomething ? DECISION_EFFECTS.resolved : DECISION_EFFECTS.recorded;
}

// What a decision on Deletions, Moves or Failures did (workplan 0159 §6 item
// 18), chosen from `QUEUE_EFFECTS` the way each edition chose its English
// before. Both editions answer with these, so the two cannot drift (ADR-0026).

/** Removing a deleted item's copy: whether the new system's own bin still holds it. */
export function deletionRemovedEffect(kind: RemovalKind): DecisionEffect {
  return kind === 'binned' ? QUEUE_EFFECTS.deletionRemovedToBin : QUEUE_EFFECTS.deletionRemoved;
}

/** Removing a moved file's old copy, and whether the bin still holds that copy. */
export function oldCopyRemovedEffect(kind: RemovalKind): DecisionEffect {
  const removed = QUEUE_EFFECTS.oldCopyRemoved;
  if (kind !== 'binned') return removed;
  const bin = QUEUE_EFFECTS.oldCopyInBin;
  return { en: `${removed.en} ${bin.en}`, nl: `${removed.nl} ${bin.nl}` };
}

/** One failed item tried again on the next pass, or migrated without. */
export function failureEffect(action: 'retry' | 'accept'): DecisionEffect {
  return action === 'retry' ? QUEUE_EFFECTS.failureRetried : QUEUE_EFFECTS.failureAccepted;
}

/**
 * A decision over a group of failures, with how many items it changed. A
 * press that matched nothing says so; one item has its own line.
 */
export function failureGroupEffect(action: 'retry' | 'accept', matched: number): DecisionEffect {
  if (matched === 0) return QUEUE_EFFECTS.failuresMatchedNothing;
  if (matched === 1) {
    return action === 'retry' ? QUEUE_EFFECTS.failuresRetriedOne : QUEUE_EFFECTS.failuresAcceptedOne;
  }
  return withCount(action === 'retry' ? QUEUE_EFFECTS.failuresRetried : QUEUE_EFFECTS.failuresAccepted, matched);
}

/**
 * *Keep* for many deleted items at once (workplan 0164 T6), with how many were
 * still open. One says what its own press says, and none says that.
 */
export function deletionsKeptEffect(matched: number): DecisionEffect {
  if (matched === 0) return QUEUE_EFFECTS.keptNone;
  return matched === 1 ? QUEUE_EFFECTS.deletionKept : withCount(QUEUE_EFFECTS.deletionsKept, matched);
}

/** The same for many moved items, left where they are. */
export function movesKeptEffect(matched: number): DecisionEffect {
  if (matched === 0) return QUEUE_EFFECTS.keptNone;
  return matched === 1 ? QUEUE_EFFECTS.moveKept : withCount(QUEUE_EFFECTS.movesKept, matched);
}

/** A line with how many items it is about, in both languages. */
function withCount(said: DecisionEffect, matched: number): DecisionEffect {
  // `replace(/…/g)` rather than `replaceAll`: the web app compiles this
  // module, and its lib target predates it (as `confirmed-list.ts` says).
  const count = String(matched);
  return { en: said.en.replace(/\{count\}/g, count), nl: said.nl.replace(/\{count\}/g, count) };
}

/**
 * How an effect travels, beside the decision in its answer: a drift
 * decision's resolve or dismiss, and a decision on Deletions, Moves or
 * Failures. The English as `effect`, which a page from before the Dutch
 * reads, and the Dutch as `effectNl`, the pairing `reason`/`reasonNl` has.
 * Both editions build their answer with this, so the two cannot drift
 * (ADR-0026).
 */
export interface DecisionEffectFields {
  readonly effect: string;
  readonly effectNl: string;
}

export function decisionEffectFields(said: DecisionEffect): DecisionEffectFields {
  return { effect: said.en, effectNl: said.nl };
}

/**
 * The line under a decision just answered or set aside, in the reader's
 * language: on *Wacht op u*, and where the buttons were on Deletions, Moves
 * and Failures. A server from before the Dutch sends only `effect`, which
 * shows as served and says it is English. Nothing served, nothing said.
 */
export function decisionEffectText(
  served: Partial<DecisionEffectFields>,
  lang: DecisionLanguage,
): DecisionText | undefined {
  if (lang === 'nl' && served.effectNl) return { text: served.effectNl, lang: 'nl' };
  return served.effect ? { text: served.effect, lang: 'en' } : undefined;
}
