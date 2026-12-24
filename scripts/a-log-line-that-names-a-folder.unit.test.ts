// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LOG LINE THAT NAMES A FOLDER: nothing the service runs writes a folder, a
 * file or a calendar by its name into the operator's log, nor an error's own
 * words, which repeat one, or the address a mail server refused (2026-12-24;
 * workplans 0055 T3 (e), 0129 and 0168).
 *
 * WHY. The operator's log is read by other people than the owner's screen is,
 * and a pass names an item in it by a hash. Two lines left a folder's name out
 * on purpose and said so, and then repeated the server's refusal, whose last
 * words were the command we had sent: `EXAMINE "<folder>"`. A few more wrote a
 * name out, and some seventy an error's words, each for its own good reason,
 * and nothing would have noticed the next.
 *
 * THE RULE. Every tracked `.ts` file of the packages, the worker and the API
 * that is not a test is parsed (`scripts/sast-guard-source.ts`,
 * `nameLogSpots`). A spot is a call to the
 * logger that writes out a value named as a name, path, folder, mailbox,
 * calendar, collection, label, subject, title, URL, href or natural key, or an
 * error's `message`. What a line says instead (`packages/shared/src/names-in-the-log.ts`):
 * `inTheLog(folder.path)` for the folder, `loggableWords(err)` for the
 * error's words, or the error handed over whole, which the logger reads first
 * (`loggable-error.ts`). A call is not followed, so each of those is no spot.
 * Each file with spots is in PLACES, with their number and what they print.
 *
 * WHAT IT DOES NOT SEE. A name under a word that does not say so (`it`,
 * `where`); an error nobody tagged with what it is about (`aboutThese`,
 * `askingAbout`), whose words then keep the name; the appliance's own process
 * (`apps/selfhost`), whose log is the owner's.
 */

import { describe, it, expect } from 'vitest';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isCalledName, isTestSource, nameLogSpots, readSource, trackedSources } from './sast-guard-source.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WHERE = [
  'packages/core/src',
  'packages/connectors/src',
  'packages/orchestration/src',
  'packages/ledger/src',
  'packages/managed/src',
  'packages/scheduler/src',
  'packages/shared/src',
  'apps/worker/src',
  'apps/api/src',
];

/** The files with such a line, how many times, and what it prints there. */
const PLACES: Record<string, { spots: number; prints: string }> = {
  'apps/api/src/routes/migrations/link-ending.ts': { spots: 3, prints: 'The provider: Google, Microsoft, Dropbox or Cirrux.' },
  'apps/api/src/routes/ready.ts': { spots: 2, prints: 'The address of our sign-in service’s keys.' },
  'apps/api/src/scripts/operator.ts': {
    spots: 7,
    prints: 'A command’s answer in the terminal of the operator who typed it, not a log: the organisation or list asked about.',
  },
  'apps/api/src/scripts/seed-managed.ts': { spots: 2, prints: 'The demo organisations it makes, in the terminal.' },
  'apps/api/src/undecodable-path.ts': { spots: 1, prints: 'The path of a request to this API, a link in it as `:link` (`loggableUrl`).' },
  'apps/api/src/unreadable-body.ts': { spots: 1, prints: 'The path of a request to this API, a link in it as `:link` (`loggableUrl`).' },
  'apps/worker/src/cli/cutover-commands.ts': { spots: 1, prints: 'A heading of the command’s own output.' },
  'apps/worker/src/index.ts': { spots: 1, prints: 'Where the worker’s own configuration file stands.' },
  'apps/worker/src/jobs/apply-one-item.ts': { spots: 7, prints: 'The name of the job itself: apply-deletion or apply-relocation.' },
  'apps/worker/src/jobs/managed-invoice-push.ts': { spots: 4, prints: 'A credit note’s number.' },
  'apps/worker/src/jobs/managed-sync-tick.ts': { spots: 1, prints: 'The name of the queue’s client.' },
  'apps/worker/src/runner/serve-job.ts': { spots: 1, prints: 'A file of the kernel’s about this process.' },
  'packages/connectors/src/dropbox-file-source.ts': {
    spots: 1,
    prints: 'The door of Dropbox’s API. What was asked of it is in the request’s header, never in its path.',
  },
  'packages/connectors/src/http-rate-limit.ts': { spots: 3, prints: 'Our own word for the kind of server.' },
  'packages/orchestration/src/destination-space.ts': { spots: 4, prints: 'The migration’s id, a data type and the kind of destination.' },
  'packages/orchestration/src/target-fan-out.ts': { spots: 1, prints: 'What is being done, and the migration’s id.' },
};

describe('a log line that names a folder', () => {
  it('knows a name by its last word', () => {
    for (const name of ['name', 'calendarName', 'collectionPath', 'folder', 'mailbox', 'mailboxId', 'label', 'subject', 'url', 'naturalKey', 'pathname', 'displayName'])
      expect(isCalledName(name), name).toBe(true);
    for (const name of ['naturalKeyHash', 'key', 'folders', 'nameCount', 'mappingId', 'domain', 'targetId', 'named', 'message']) expect(isCalledName(name), name).toBe(false);
  });

  it('refuses each way a name or an error’s words reach a line', () => {
    const bad = [
      'log.warn(`could not list ${folder.path}`);',
      "log.info('left behind ' + folder.name);",
      'log.debug(label, count);',
      'log.warn(`${ok ? "" : mailbox} is gone`);',
      'log.warn({ collection });',
      'log.warn({ where: folder.path });',
      'log.warn(JSON.stringify({ name }));',
      'log.warn(`GET ${url} -> 404`);',
      'log.warn(`not aborted: ${err.message}`);',
      'log.error(`not aborted: ${(err as Error)?.message ?? "unknown"}`);',
      'log.warn(`not aborted: ${String(error)}`);',
      "log.error('the end failed:', stopErr.message);",
    ];
    for (const source of bad) expect(nameLogSpots('fixture.ts', source), source).toHaveLength(1);
  });

  it('and not what a line says instead, the error handed over whole, or a call it does not follow', () => {
    const fine = [
      'log.warn(`could not list folder ${inTheLog(folder.path)}`);',
      'log.warn(`not aborted: ${loggableWords(err)}`);',
      "log.error('not aborted:', err);",
      "log.error('not aborted:', aboutThese(err, [folder.path]));",
      'log.info(`${folders.length} folders of ${domain}`);',
      'log.info(`item ${naturalKeyHash.slice(0, 12)}`);',
      'log.info(`held: ${hold.message}`);',
      '// log.warn(folder.path)',
      'other.warn(folder.path);',
    ];
    for (const source of fine) expect(nameLogSpots('fixture.ts', source), source).toHaveLength(0);
  });

  it('finds one only where PLACES says, as often as it says', () => {
    const files = trackedSources(ROOT, WHERE, /\.ts$/).filter((file) => !isTestSource(file));
    // Each place is there, and read.
    for (const where of WHERE) expect(files.filter((file) => file.startsWith(`${where}/`)).length, where).toBeGreaterThan(5);
    const problems: string[] = [];
    const found = new Set<string>();
    for (const file of files) {
      const spots = nameLogSpots(file, readSource(ROOT, file));
      if (spots.length === 0) continue;
      found.add(file);
      const place = PLACES[file];
      if (!place) {
        problems.push(
          ...spots.map((s) => `${file}:${s.line}: ${s.text} (say inTheLog(…) for a folder and loggableWords(err) for an error’s words, or name the file here with what it prints)`),
        );
      } else if (spots.length !== place.spots) {
        problems.push(`${file}: ${spots.length} spots, PLACES says ${place.spots}: ${spots.map((s) => `${s.line} ${s.text}`).join(', ')}`);
      }
    }
    for (const file of Object.keys(PLACES)) if (!found.has(file)) problems.push(`${file}: in PLACES, and has no such line any more: take it out`);
    expect(problems).toEqual([]);
  });
});
