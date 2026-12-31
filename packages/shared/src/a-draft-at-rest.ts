// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DRAFT RESTS BEFORE IT IS COPIED (workplan 0092 T19; the owner, 2026-12-31: *"Yes, so this is
 * for drafts."*).
 *
 * A pass comes by itself, in the middle of a sentence as easily as after the last one. It copied
 * the mail as it stood, and that copy keeps those words until the mail is sent (T16): nothing on
 * the new account is written over. So a pass that nobody asked for leaves a draft alone until a day
 * has gone by since somebody wrote to it. A pass that a person asks for (*Sync now*, the last one
 * before the switch) takes every draft as it is.
 *
 * Mail in every other folder is finished when it gets there, and never waits.
 */

import type { MailItem } from './mail.ts';

/** How long a draft lies untouched before a pass that came by itself copies it. */
export const A_DRAFT_RESTS_MS = 24 * 60 * 60 * 1000;

/**
 * Whether somebody wrote to this draft less than a day before `now`.
 *
 * A date that does not parse says nothing, and one more than a day ahead is a clock that is wrong:
 * neither may keep a draft waiting for ever, so both are copied.
 */
export function wasJustWrittenTo(draft: Pick<MailItem, 'receivedAt' | 'changedAt'>, now: number): boolean {
  const at = Date.parse(draft.changedAt ?? draft.receivedAt);
  return Number.isFinite(at) && at > now - A_DRAFT_RESTS_MS && at < now + A_DRAFT_RESTS_MS;
}
