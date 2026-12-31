// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// The §20 verification gate, against real servers, for the first time.
//
// Everything proving the gate so far has run against Testcontainers Postgres
// with in-memory or canned targets. The pieces it depends on have never met a
// real server:
//   - the CalDAV/CardDAV/WebDAV reindexers (#142) — unit-tested against canned
//     207 bodies only, never a real Nextcloud;
//   - `contentHashFor` for mail (#143) — whether a JMAP blob comes back
//     byte-identical to what was submitted is a property of the SERVER, not of
//     our code, and cannot be established by a test double;
//   - `sizeBytes` → `totalBytesTarget`, likewise.
//
// The restart-resume gate that e2e.yml already runs exercises the sync path —
// the target WRITERS. It never calls `listEntries` and never calls
// `runVerification`, so a green e2e has so far said nothing about any of this.
//
// This runs the real gate over the data the restart-resume gate just synced,
// via the appliance's start + poll pair (`POST /verify/start`, then
// `GET /verify/report` until terminal — workplan 0017 T2), and reports the
// diagnostics that only a real server can settle. It is deliberately loud
// about them: a systematic 100% checksum mismatch means the JMAP server does
// not store blobs verbatim and mail needs the same treatment CalDAV/CardDAV
// got, which is exactly the kind of thing that must not be discovered during
// someone's cutover.
//
// The pair, not the old synchronous `GET /verify`, deliberately: it is the
// path the Verify screen actually exercises, and moving this gate onto it is
// the precondition 0017 set for retiring the synchronous route next release —
// after this, nothing in the repo calls it.
//
// PREREQUISITES: same running stack as selfhost-restart-resume.e2e.test.ts, and
// it must have run TO COMPLETION first so there is synced data to verify.
//
// That ordering is not advisory. e2e.yml used to filter both suites with
// `pnpm test:e2e -- --grep "..."`, which filtered nothing at all (pnpm forwards
// a literal `--`, and vitest discards everything after it), so both files ran
// in one process in parallel: this suite called `GET /verify` ~0.4s in, before
// a single item had synced and while runAllDomains was still mid-flight against
// the same targets. The workflow now selects each suite by file path, one step
// each, in order.

import { describe, it, expect, beforeAll } from 'vitest';
import { nextcloudFetch } from './apply-deletion-lib.ts';

const SELFHOST_PORT = process.env.SELFHOST_PORT || '8081';
const SELFHOST_BIND = process.env.SELFHOST_BIND || '127.0.0.1';
const APPLIANCE = `http://${SELFHOST_BIND}:${SELFHOST_PORT}`;

// Direct DAV access, for the byte-fidelity check below. Same values the seed
// step and the appliance config use.
const NEXTCLOUD_URL = `http://127.0.0.1:${process.env.DEV_NEXTCLOUD_PORT || '8082'}`;
const DAV_SOURCE_USER = process.env.NEXTCLOUD_SOURCE_USER || 'e2e-source';
const DAV_SOURCE_PASSWORD = process.env.SOURCE_DAV_PASSWORD;
const DAV_TARGET_USER = process.env.NEXTCLOUD_TARGET_USER || 'e2e-target';
const DAV_TARGET_PASSWORD = process.env.TARGET_DAV_PASSWORD;

// FIVE, matching what e2e.yml actually enables on the appliance (0113 T8 added
// tasks). This default was four while the workflow configured five, and since
// nothing sets E2E_DOMAINS anywhere, the task lane ran on every nightly and no
// assertion in this file ever asked about it.
//
// The override is for a PARTIAL dispatch (e.g. while only Stalwart is up), not
// for the steady state — so the default must be everything the gate stands up,
// or the gate silently covers less than it looks like it does.
const DOMAINS: string[] = (process.env.E2E_DOMAINS || 'email,calendar,contact,file,task')
  .split(',')
  .map((d) => d.trim())
  .filter((d) => d.length > 0);

/**
 * Verification domain names, as the report keys them.
 *
 * This file cannot import `VERIFICATION_DOMAINS` from `@openmig/shared` — the
 * `test/` tree has no workspace dependency and `no-workspace-imports.unit.test.ts`
 * enforces that. So the list is restated here, and
 * `scripts/a-report-domain-the-gate-never-reads.unit.test.ts` pairs this
 * restatement against the source of truth as TEXT. Adding a domain there and
 * not here is a failing unit test, not a quietly narrower gate.
 */
const DOMAIN_KEY: Record<string, ReportDomain> = {
  email: 'mail',
  calendar: 'calendar',
  contact: 'contacts',
  file: 'files',
  task: 'tasks',
};

/** Every domain the §20 report accounts for — `VERIFICATION_DOMAINS`, restated. */
const REPORT_DOMAINS = ['mail', 'calendar', 'contacts', 'files', 'tasks'] as const;
type ReportDomain = (typeof REPORT_DOMAINS)[number];

interface DataTypeVerification {
  dataType: string;
  status: string;
  sourceCount: number;
  targetCount: number;
  matchedCount: number;
  missingOnTarget: number;
  extraOnTarget: number;
  checksumSampleSize: number;
  checksumMatches: number;
  checksumMismatches: number;
  checksumUnavailable: number;
  totalBytesSource: number;
  totalBytesTarget: number | null;
  issues: Array<{ id: string; severity: string; message: string }>;
}

interface VerificationReport {
  overallStatus: string;
  score: number;
  canProceedToCutover: boolean;
  totalItemsSource: number;
  totalItemsTarget: number;
  totalDiscrepancies: number;
  recommendations: string[];
  mail: DataTypeVerification;
  calendar: DataTypeVerification;
  contacts: DataTypeVerification;
  files: DataTypeVerification;
  tasks: DataTypeVerification;
}

let report: VerificationReport;

describe('Verification gate against real servers', () => {
  beforeAll(async () => {
    // Start (or join) the scan. The body is read BEFORE asserting, always:
    // run #29 once failed with a bare "500" because asserting on `ok` alone
    // threw away the diagnosis the endpoint had put in the body.
    const start = await fetch(`${APPLIANCE}/verify/start`, { method: 'POST' });
    const startRaw = await start.text();
    expect(start.ok, `POST /verify/start failed: ${start.status}\n${startRaw}`).toBe(true);

    // Poll to a terminal state. Every branch below is explicit, because
    // silence is the one wrong answer: `failed` carries the reason (hard rule
    // 9) and `never-run` after a successful start means the appliance
    // restarted mid-scan — both are diagnoses, not timeouts.
    const deadline = Date.now() + 280_000;
    let byMapping: Record<string, VerificationReport> | undefined;
    for (;;) {
      const res = await fetch(`${APPLIANCE}/verify/report`);
      const raw = await res.text();
      expect(res.ok, `GET /verify/report failed: ${res.status}\n${raw}`).toBe(true);
      const run = JSON.parse(raw) as {
        state: 'never-run' | 'running' | 'done' | 'failed';
        error?: string;
        report?: Record<string, VerificationReport>;
      };
      if (run.state === 'done') {
        byMapping = run.report ?? {};
        break;
      }
      if (run.state === 'failed') {
        throw new Error(`the scan failed: ${run.error ?? 'no reason recorded'}`);
      }
      if (run.state === 'never-run') {
        throw new Error(
          'the report says never-run AFTER a successful start — the appliance restarted mid-scan',
        );
      }
      if (Date.now() > deadline) {
        throw new Error('the scan was still running at the deadline; see the appliance logs');
      }
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }

    const first = Object.values(byMapping)[0];
    expect(first, 'no mapping in the /verify/report response').toBeTruthy();
    report = first!;

    // Print the whole thing. When this fails on someone's stack the numbers are
    // the diagnosis, and a bare assertion message is not enough to act on.
    console.log('[e2e] verification report:', JSON.stringify(report, null, 2));
  }, 300000);

  it('PASSES over the data the sync just wrote', () => {
    // The headline. Everything else here explains a failure of this.
    expect(report.overallStatus, report.recommendations.join('; ')).not.toBe('FAIL');
    expect(report.canProceedToCutover).toBe(true);
  });

  for (const domain of DOMAINS) {
    const key = DOMAIN_KEY[domain]!;

    it(`${domain}: the target reindexer can read the target at all`, () => {
      const d = report[key];
      // NOT_VERIFIABLE means the domain was enabled and no reindexer could read
      // it. For the DAV domains this is the first time the reindexers built in
      // #142 have faced a real Nextcloud.
      expect(d.status, d.issues.map((i) => i.message).join('; ')).not.toBe('NOT_VERIFIABLE');
    });

    it(`${domain}: counts match between the ledger and the target`, () => {
      const d = report[key];
      if (d.status === 'SKIPPED') return; // nothing synced for this domain

      expect(d.sourceCount).toBeGreaterThan(0);
      expect(d.targetCount).toBe(d.sourceCount);
      expect(d.missingOnTarget).toBe(0);
    });
  }

  it('reports whether checksum sampling actually ran, and how it went', () => {
    // Not an assertion so much as the measurement this whole run exists to
    // take. A systematic mismatch (every sample) means the server does not
    // store what we sent byte-for-byte — a property of the server, which no
    // amount of unit testing can establish.
    for (const key of REPORT_DOMAINS) {
      const d = report[key];
      if (d.status === 'SKIPPED' || d.checksumSampleSize === 0) continue;
      console.log(
        `[e2e] ${key} checksums: ${d.checksumMatches} match, ${d.checksumMismatches} mismatch, ` +
          `${d.checksumUnavailable} unavailable of ${d.checksumSampleSize} sampled`,
      );

      // The line above printed `8 match, 0 mismatch, 0 unavailable of 10
      // sampled` on 2026-08-06 and this test passed, because nothing checked
      // that the parts reach the whole. `checksumSampleSize` was the number
      // REQUESTED — `minSampleSize` is a floor on the percentage, not a promise
      // that many items exist — so a domain holding 8 reported 10, and the §20
      // report an operator reads before authorising a cutover overstated how
      // much of the content gate had run.
      //
      // Every sampled item lands in exactly one of the three counters, so this
      // is an invariant and not a tolerance. Asserted at the e2e because that
      // is where it surfaced: the unit tests all agreed with each other.
      expect(
        d.checksumMatches + d.checksumMismatches + d.checksumUnavailable,
        `${key}: the checksum counters do not account for every sampled item, so the ` +
          `reported coverage is not the coverage`,
      ).toBe(d.checksumSampleSize);
    }

    const mail = report.mail;
    if (mail.status !== 'SKIPPED' && mail.checksumMatches + mail.checksumMismatches > 0) {
      // If the JMAP blob does NOT round-trip byte-identically, every single
      // sample mismatches. That is distinguishable from real corruption, and it
      // means mail's contentHashFor must be withdrawn the way CalDAV/CardDAV's
      // already is.
      expect(
        mail.checksumMismatches,
        'every mail checksum mismatched — the JMAP server is not storing blobs verbatim, ' +
          'so mail contentHashFor is comparing re-serialized bytes against source bytes',
      ).toBeLessThan(mail.checksumMatches + mail.checksumMismatches);
    }
  });

  it('reports whether target bytes could be measured', () => {
    for (const key of REPORT_DOMAINS) {
      const d = report[key];
      if (d.status === 'SKIPPED') continue;
      console.log(
        `[e2e] ${key} bytes: source=${d.totalBytesSource} target=${d.totalBytesTarget ?? 'not measured'}`,
      );
    }
    // Deliberately not asserted: null is an honest answer for a target that
    // does not report sizes for every item, and failing on it would push
    // someone toward fabricating a number.
    expect(report.totalItemsTarget).toBeGreaterThan(0);
  });

  it('reports anything on the target that the ledger does not know about', () => {
    // Extras are reported, not failed on, and this used to assert zero.
    //
    // That was wrong about the environment: a freshly-provisioned Nextcloud
    // user is NOT empty. It ships a default `personal` calendar and a default
    // `contacts` address book with sample content, and the reindexers walk
    // every collection under the account — so the first real run found 3 extra
    // calendar items and 3 extra contacts before the sync had done anything
    // wrong. `missingOnTarget` is what answers "did we copy everything", and
    // every domain asserts that above.
    //
    // The product already treats extras as WARNING rather than ERROR, which is
    // the correct severity: a target holding pre-existing data is normal, and
    // §20 must not refuse to migrate into an account someone is already using.
    for (const key of REPORT_DOMAINS) {
      const d = report[key];
      if (d.extraOnTarget > 0) {
        console.log(`[e2e] ${key}: ${d.extraOnTarget} item(s) on target not in the ledger`);
      }
      // What must hold: nothing the ledger recorded may be missing.
      expect(d.missingOnTarget, `${key} has items the ledger recorded but the target lacks`).toBe(0);
    }
  });
});

/**
 * THE CONFIRMED LIST, against real servers (workplan 0117 T2, 2026-12-31).
 *
 * The page somebody reads before they delete the originals. The check above
 * counts what is there, and reads the bytes of ten items of each data type.
 * *Read everything back* reads every one, and the list names each that is
 * missing or differs. Until this day the nightly run on the managed stack had
 * pressed it for a list of tasks, and no run for anything else. It called copies
 * missing that were there: it looked for each by a name that the new account
 * does not list it by.
 *
 * Right after the check, which finds nothing missing in the same account. So
 * the list may not miss anything either.
 */
describe('the confirmed list against real servers', () => {
  interface ConfirmedList {
    total: number;
    byState: Record<string, number>;
    rows: Array<{ domain: string; state: string }>;
    lastPass: { state: string; [more: string]: unknown };
  }

  it('reads everything back, and misses nothing that the check finds', async () => {
    const press = await fetch(`${APPLIANCE}/confirm`, { method: 'POST' });
    expect(press.status, `POST /confirm: ${await press.text()}`).toBe(202);

    const deadline = Date.now() + 280_000;
    let said: ConfirmedList;
    for (;;) {
      const res = await fetch(`${APPLIANCE}/confirmed-list`);
      const raw = await res.text();
      expect(res.ok, `GET /confirmed-list failed: ${res.status}\n${raw}`).toBe(true);
      const first = Object.values(JSON.parse(raw) as Record<string, ConfirmedList>)[0];
      if (!first) throw new Error('no mapping in the /confirmed-list response');
      said = first;
      const { state } = said.lastPass;
      if (state === 'done') break;
      // `never-run` for a moment after the press: the pass has yet to open its row.
      if (state !== 'running' && state !== 'never-run') {
        throw new Error(`the read-back ended as ${JSON.stringify(said.lastPass)}`);
      }
      if (Date.now() > deadline) throw new Error(`the read-back was still ${state} at the deadline; see the appliance logs`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }

    // By data type and state, and no name: the rows are of what is not verified.
    const perType = said.rows.map(({ domain, state }) => `${domain}: ${state}`).sort();
    const counted = Object.fromEntries([...new Set(perType)].map((line) => [line, perType.filter((one) => one === line).length]));
    console.log('[e2e] the confirmed list:', JSON.stringify(said.byState), JSON.stringify(counted));
    expect(said.total, 'every item the check counted is on the list').toBeGreaterThanOrEqual(report.totalItemsSource);
    const { missing = 0, differs = 0, unchecked = 0 } = said.byState;
    expect({ missing, differs, unchecked }, JSON.stringify(counted)).toEqual({ missing: 0, differs: 0, unchecked: 0 });
  }, 300000);
});

/**
 * Byte-for-byte fidelity of a file that is NOT valid UTF-8, read straight off
 * both servers.
 *
 * Independent of the §20 report on purpose. Checksum sampling covers 10 items
 * of ~130, chosen by natural-key hash, so it cannot be relied on to include a
 * binary — and "the sample happened to pass" is not the same claim as "binary
 * files migrate intact". This asks the question directly.
 *
 * It exists because the pipeline once destroyed every non-UTF-8 file on read
 * (`new TextEncoder().encode(await response.text())` in
 * WebdavFileSource.fetchFileContent) and a green multi-domain e2e never noticed:
 * the corpus was ASCII text, which survives a UTF-8 round trip, plus Nextcloud
 * skeleton files that already existed on the target and were adopted rather
 * than uploaded. `dav-seed-binary-*.bin` is seeded only on the source, so it
 * must actually be read, copied and written to get there.
 */
describe('binary file fidelity, source vs target', () => {
  const canRun = Boolean(DAV_SOURCE_PASSWORD && DAV_TARGET_PASSWORD);

  async function davGet(user: string, password: string, path: string): Promise<Uint8Array> {
    const url = `${NEXTCLOUD_URL}/remote.php/dav/files/${user}/${path}`;
    const response = await nextcloudFetch(url, {
      headers: { Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}` },
    });
    if (!response.ok) throw new Error(`GET ${url} -> ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  }

  it.runIf(canRun)('the seeded binary arrives byte-identical', async () => {
    const name = 'dav-seed-binary-1.bin';
    const source = await davGet(DAV_SOURCE_USER, DAV_SOURCE_PASSWORD!, name);
    const target = await davGet(DAV_TARGET_USER, DAV_TARGET_PASSWORD!, name);

    // Guard against a vacuous pass: if the fixture ever became valid UTF-8,
    // this test would prove nothing, because that is exactly the content the
    // broken code handled correctly.
    const roundTripped = new TextEncoder().encode(new TextDecoder().decode(source));
    expect(
      Buffer.compare(Buffer.from(roundTripped), Buffer.from(source)),
      'the binary fixture survives a UTF-8 round trip, so it cannot detect the bug it exists for',
    ).not.toBe(0);

    console.log(`[e2e] ${name}: source=${source.byteLength}B target=${target.byteLength}B`);
    // Size first: the failure mode inflates ~2x (each invalid sequence becomes a
    // 3-byte U+FFFD), so this is the assertion that names the cause.
    expect(
      target.byteLength,
      `binary file changed size in transit — a UTF-8 round trip inflates by roughly 2x`,
    ).toBe(source.byteLength);
    expect(Buffer.compare(Buffer.from(target), Buffer.from(source)), 'bytes differ').toBe(0);
  }, 60000);

  it.runIf(canRun)('non-ASCII text arrives byte-identical too', async () => {
    // The other direction: a "fix" that decoded as latin1, or re-encoded text
    // on the way out, would corrupt this while leaving ASCII intact.
    const name = 'dav-seed-utf8-1.txt';
    const source = await davGet(DAV_SOURCE_USER, DAV_SOURCE_PASSWORD!, name);
    const target = await davGet(DAV_TARGET_USER, DAV_TARGET_PASSWORD!, name);

    expect(Buffer.compare(Buffer.from(target), Buffer.from(source))).toBe(0);
    expect(new TextDecoder().decode(target)).toContain('🐙');
  }, 60000);
});

/**
 * A migrated event keeps its reminder — asked of a real CalDAV server.
 *
 * #755 traced this through the copy path and pinned it in unit tests:
 * `caldav-target-writer` PUTs the source bytes and `neutraliseScheduling`
 * rewrites only ATTENDEE/ORGANIZER lines, so a `BEGIN:VALARM … END:VALARM`
 * block passes through byte-faithfully. That settles OUR half.
 *
 * It could not settle the server's half, and said so: whether a real Nextcloud
 * stores an alarm and hands it back rather than dropping, normalising or
 * rewriting it is a property of SabreDAV, not of our code, and no test double
 * can establish it. Until now no fixture anywhere in this repository contained
 * a VALARM, so the nightly had never once put one in front of a real server.
 *
 * ## Why this can fail in a way nothing else would notice
 *
 * The natural key is the UID and `calendarContentHash` fingerprints
 * UID/SUMMARY/DESCRIPTION/LOCATION. An event that arrives with its alarm
 * stripped therefore hashes IDENTICALLY to the original, matches on count, and
 * passes §20 verification clean. The verification gate above cannot see this
 * failure at all — which is exactly why the assertion has to read the bytes.
 *
 * REPEAT and DURATION carry the sharpest version of it. `CalendarEvent.reminders`
 * is `{ action, triggerSeconds, description }` and can represent neither, so a
 * writer rebuilt from the parsed model would drop them while leaving everything
 * verification looks at untouched.
 */
describe('calendar reminder fidelity, source vs target', () => {
  const canRun = Boolean(DAV_SOURCE_PASSWORD && DAV_TARGET_PASSWORD);
  // Matches ALARM_EVENT_INDEX in seed-dav-source.mjs. Not -1 (moved by the
  // restart-resume gate) and not -2 (deleted by the apply-deletion gate).
  const ALARM_UID = 'dav-seed-event-3@dev.local';

  async function calendarGet(user: string, password: string): Promise<string> {
    const url = `${NEXTCLOUD_URL}/remote.php/dav/calendars/${user}/personal/${ALARM_UID}.ics`;
    const response = await nextcloudFetch(url, {
      headers: { Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}` },
    });
    if (!response.ok) throw new Error(`GET ${url} -> ${response.status}`);
    return await response.text();
  }

  it.runIf(canRun)('the reminder survives the migration onto a real server', async () => {
    const source = await calendarGet(DAV_SOURCE_USER, DAV_SOURCE_PASSWORD!);

    // Guard against a vacuous pass. If the seeder ever stops emitting the
    // alarm, every assertion below would still need something to compare — and
    // the failure should name the FIXTURE, not look like a migration defect.
    expect(
      source,
      'the seeded source event carries no VALARM — the fixture cannot answer the question it exists for',
    ).toContain('BEGIN:VALARM');

    const target = await calendarGet(DAV_TARGET_USER, DAV_TARGET_PASSWORD!);
    console.log(`[e2e] ${ALARM_UID}: source=${source.length}B target=${target.length}B`);

    expect(target, 'the migrated event arrived without its reminder').toContain('BEGIN:VALARM');
    expect(target).toContain('END:VALARM');
    expect(target).toContain('TRIGGER:-PT15M');

    // The two the model cannot hold. If these are gone while the block above is
    // present, the writer is reserialising from `CalendarEvent` — which the
    // content hash would never reveal.
    expect(
      target,
      'REPEAT is gone: the alarm was rebuilt from the model, not copied',
    ).toContain('REPEAT:2');
    expect(
      target,
      'DURATION is gone: the alarm was rebuilt from the model, not copied',
    ).toContain('DURATION:PT5M');

    // And the event itself is still the event — so a passing alarm assertion
    // cannot be hiding a broken copy of everything around it.
    expect(target).toContain(`UID:${ALARM_UID}`);
  }, 60000);
});
