// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT IS SENT TO SETTLE ONE ROW OF *SHARING* (workplans 0052 T7, 0178 T7).
 *
 * The action, and beside it what a person may have typed: why a row is
 * skipped, or the address to share with. Both are text. The page sends nothing
 * else, and the door took that for granted: an address that was no text ended
 * as a fault on our side, a 500, where it is the caller's to send another.
 *
 * REFUSED, AND NOT LEFT OUT. Without the address that was sent, the press
 * would share with the one that the row names, and the target writes to that
 * person by itself. Nobody can take such a mail back.
 *
 * Both editions read the body with this, so what one of them takes, the other
 * takes too (ADR-0026).
 */

/** What one row can be answered with. */
export type ShareDecisionAction = 'apply' | 'done' | 'skip';

/** What was asked of one row, or the refusal it gets, in the one shape of refusals. */
export type ShareDecisionAsked =
  | {
      readonly ok: true;
      readonly action: ShareDecisionAction;
      /** Why, as it was typed. */
      readonly reason?: string;
      /** The address to share with, in place of the row's own, without the spaces around it. */
      readonly grantee?: string;
    }
  | {
      readonly ok: false;
      readonly refusal: { readonly error: 'unknown_action' | 'invalid_body'; readonly message: string };
    };

const ACTIONS: readonly unknown[] = ['apply', 'done', 'skip'] satisfies readonly ShareDecisionAction[];

/** Read a request to settle one row. A field that is `null` is a field that was not sent. */
export function shareDecisionAsked(body: unknown): ShareDecisionAsked {
  const sent = (typeof body === 'object' && body !== null ? body : {}) as {
    readonly action?: unknown;
    readonly reason?: unknown;
    readonly grantee?: unknown;
  };
  if (!ACTIONS.includes(sent.action)) {
    return {
      ok: false,
      refusal: {
        error: 'unknown_action',
        message:
          "Unknown action. A sharing row can be applied ('apply'), ticked off as done by hand ('done'), or skipped ('skip').",
      },
    };
  }
  const { reason, grantee } = sent;
  for (const [name, value] of [
    ['reason', reason],
    ['grantee', grantee],
  ] as const) {
    if (value !== undefined && value !== null && typeof value !== 'string') {
      return {
        ok: false,
        refusal: { error: 'invalid_body', message: `Send \`${name}\` as text, or leave it out. Nothing was changed.` },
      };
    }
  }
  const address = typeof grantee === 'string' ? grantee.trim() : '';
  return {
    ok: true,
    action: sent.action as ShareDecisionAction,
    ...(typeof reason === 'string' ? { reason } : {}),
    ...(address === '' ? {} : { grantee: address }),
  };
}
