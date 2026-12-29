// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE THE APP IS, FOR A LINK IN A MAIL (workplan 0189 T22, finding F34).
 *
 * `WEB_URL` is the address a browser uses for the app, which compose hands the
 * jobs as it hands the API (`access-notify.ts` reads the same one for the
 * grant mail). Three of the jobs' mails send their reader to a page: the one
 * about a migration that stopped, the first-copy mail and the summary. Each
 * names the page under the sentence that sends them there.
 *
 * Without a slash at its end, so a path follows it as written. Undefined where
 * the deployment sets none: a mail then says its sentence and links nothing,
 * which is better than an address nobody can open.
 */
import { withoutTrailing } from '@openmig/shared';

export function whereTheAppIs(env: { readonly WEB_URL?: string } = process.env): string | undefined {
  return env.WEB_URL ? withoutTrailing(env.WEB_URL, '/') : undefined;
}
