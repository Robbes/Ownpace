// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FIXABLE HIGH NOBODY HANDLED: on 2026-12-02 code scanning held 19 open alerts from the image scan, every one with a fixed version, and nothing would have kept a release from shipping them (workplan 0119; the owner's "Scan 2: a").
 *
 * ## What happened
 *
 * The owner read the repository's code scanning page on 2026-12-02: 19 open
 * alerts, all Trivy's, all uploaded by Security Scan's image scan. Eleven were
 * BusyBox's CVE-2026-140044 in the images this repository builds (the two
 * databases, the pooler, GoAccess, the web image), seven were in the site's
 * nginx as upstream ships it (BusyBox's, and OpenSSL's two QUIC CVEs), and one
 * was `golang.org/x/net` inside Zitadel's own binary. Each had a fixed version.
 * CI had detected every one of them: the alerts were its own. But the image
 * scan was report only by design (a finding never failed a check or a
 * release), ran once a week, never scanned a pull request's image, and put no
 * time limit on waiting for upstream. So a release could ship a fixable high
 * that nobody had decided anything about.
 *
 * ## What changed (the owner's "Scan 2: a", all three)
 *
 *  1. THE IMAGE SCAN RUNS EVERY DAY, not on Mondays alone. Every run on main
 *     stays report only: a CVE published overnight never turns main red.
 *  2. A RELEASE IS REFUSED OVER A FIXABLE HIGH IN WHAT IT SHIPS. Release's
 *     preflight (`scripts/release-preflight.mjs`, `image-scan-clear`) reads
 *     the image scan of the commit it tags and refuses while an image of a
 *     production tier or the shipped tier has a critical or high finding with
 *     a fixed version, unless `scripts/image-scan-accepted.json` accepts it.
 *     Not a test-only image's, and not the newest release's own images
 *     (`ownpace-<image>-release`), which this release replaces. A finding
 *     with no fixed version blocks nothing and stays reported. The accept list holds one entry per finding (image, id,
 *     package), each with the owner's reason, the day it was decided, and a
 *     last day at most 30 days after it; the day after, the entry is a refusal
 *     of its own. Only a reviewed pull request adds or extends one.
 *  3. A PULL REQUEST THAT CHANGES AN IMAGE HAS THAT IMAGE SCANNED, and fails
 *     on a finding a release would refuse, by the same rule and the same list.
 *
 * And since 2026-12-23 code scanning is not sent what has been judged. That
 * day its list held 23 findings, 18 of them already judged: 14 on the accept
 * list, and four that no version fixes yet, which nothing recorded as read.
 * The file has a second list for those now (`unfixed`), which a release never
 * reads, and each leg leaves both lists' findings out of what it sends, to the
 * last day of each (`withJudged`; the step that does it is held in
 * `an-image-nobody-scanned`).
 *
 * ## What this holds
 *
 * The accept list as it is (each entry's fields, its owner, its 30 days, an
 * image whose findings can block), and every way an entry can be wrong,
 * refused by name; the same of its other list, and what of both each leg is
 * handed, to which day. The rule: which images it reads, which findings block,
 * what the list accepts and until when, and an entry past its day. What the
 * report job says and writes for the preflight (`image-gate.json`, kept as
 * the run's artifact `image-gate`), run from the command line as the job runs
 * it, and that it fails nothing for a finding, nor for an issue GitHub did
 * not let it keep (2026-12-18: the preflight reads the report job's result as
 * "every image left a report", so only a report that is missing may fail
 * it; `a-refusal-in-a-green-run` holds how an issue is kept). The command a
 * pull request's leg runs on one image. The workflow's steps that carry it.
 */

import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { readImages, repoReader, stepsUsing, type Repo } from './idp-pin-watch.mjs';
import {
  ACCEPT_BY,
  ACCEPT_DAYS,
  ACCEPT_FIELDS,
  ACCEPT_FILE,
  GATE_ARTIFACT,
  GATE_FILE,
  GATED_TIERS,
  IMAGE_TIERS,
  OWNPACE_IMAGES,
  TIERS,
  UNFIXED_FIELDS,
  changedImages,
  gateDocument,
  gitReader,
  gateLines,
  gatesRelease,
  judgeGate,
  main,
  readAccepted,
  readGateDocument,
  readReport,
  stackImages,
  staleUnfixed,
  summarize,
  unfixedLines,
  withJudged,
  type AcceptEntry,
  type GateDocument,
  type ScanImage,
  type UnfixedEntry,
} from './image-scan.mjs';
import { IMAGE_REPORT_JOB, imageScanClear } from './release-preflight.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(REPO_ROOT, 'scripts/image-scan.mjs');
const read = (rel: string) => readFileSync(join(REPO_ROOT, rel), 'utf8');

/** A day as `YYYY-MM-DD`, `n` days after `day`. */
const plus = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const TODAY = new Date().toISOString().slice(0, 10);
const AT = '2026-12-02';

/** A Trivy image report with these findings, each `[id, severity, package, installed, fixed?]`, in one result. */
function trivy(target: string, cls: string, vulns: Array<[string, string, string, string, string?]>, os = { Family: 'alpine', Name: '3.24.4' }) {
  return JSON.stringify({
    SchemaVersion: 2,
    ArtifactName: 'example',
    ArtifactType: 'container_image',
    Metadata: { OS: os, ImageID: 'sha256:0' },
    Results: [
      {
        Target: target,
        Class: cls,
        Vulnerabilities: vulns.map(([id, severity, pkg, installed, fixed]) => ({
          VulnerabilityID: id,
          Severity: severity,
          PkgName: pkg,
          InstalledVersion: installed,
          ...(fixed === undefined ? {} : { FixedVersion: fixed }),
        })),
      },
    ],
  });
}

/** The site's nginx as the scan of 2026-12-02 read it: BusyBox's CVE in three packages, OpenSSL's two in two. */
const NGINX = trivy('nginx (alpine 3.24.4)', 'os-pkgs', [
  ['CVE-2026-140044', 'HIGH', 'busybox', '1.37.0-r31', '1.37.0-r32'],
  ['CVE-2026-140044', 'HIGH', 'busybox-binsh', '1.37.0-r31', '1.37.0-r32'],
  ['CVE-2026-140044', 'HIGH', 'ssl_client', '1.37.0-r31', '1.37.0-r32'],
  ['CVE-2026-107494', 'HIGH', 'libcrypto3', '3.5.9-r1', '3.5.10-r0'],
  ['CVE-2026-124709', 'HIGH', 'libcrypto3', '3.5.9-r1', '3.5.10-r0'],
  ['CVE-2026-50001', 'MEDIUM', 'libcrypto3', '3.5.9-r1', '3.5.10-r0'],
  ['CVE-2026-60001', 'HIGH', 'zlib', '1.3.1-r2'],
]);
/** Zitadel's one finding: x/net in its own binary, with a fix only Zitadel's next release can take. */
const ZITADEL = trivy('app/zitadel', 'lang-pkgs', [['CVE-2026-78661', 'HIGH', 'golang.org/x/net', 'v0.61.0', '0.62.0']], { Family: '', Name: '' });

const IMAGES: ScanImage[] = [
  { name: 'nginx', tier: 'production-public', ref: 'nginx:1.31.10-alpine-slim', where: 'deploy/compose/www.yml', floating: false },
  { name: 'zitadel', tier: 'production-public', ref: 'ghcr.io/zitadel/zitadel:v4.20.6', where: 'deploy/compose/managed.yml', floating: false },
  { name: 'ownpace-web-release', tier: 'production-public', ref: 'ghcr.io/robbes/ownpace-web:0.2.0-alpha.27', where: 'v0.2.0-alpha.27', floating: false },
  { name: 'mailpit', tier: 'test-only', ref: 'axllent/mailpit:v1.34.0', where: 'deploy/compose/managed.yml', floating: false },
  { name: 'postgres-selfhost', tier: 'shipped', ref: 'localhost/postgres:18.7-alpine-0123456789ab', where: 'deploy/selfhost/compose.yml', floating: false, context: 'deploy/selfhost/postgres' },
];
const REPORTS: Record<string, string> = {
  'trivy-image-nginx.json': NGINX,
  'trivy-image-zitadel.json': ZITADEL,
  // The newest release's own web image, which this release replaces, carries the same BusyBox.
  'trivy-image-ownpace-web-release.json': trivy('web (alpine 3.24.4)', 'os-pkgs', [['CVE-2026-140044', 'HIGH', 'busybox', '1.37.0-r31', '1.37.0-r32']]),
  // A test-only image's fixable high blocks nothing: live never runs it.
  'trivy-image-mailpit.json': trivy('mailpit (alpine 3.24.4)', 'os-pkgs', [['CVE-2026-140044', 'HIGH', 'busybox', '1.37.0-r31', '1.37.0-r32']]),
};
const readFile = (files: Record<string, string>) => (name: string) => files[name] ?? null;

/** An entry as the list holds one, decided on `decided`, for `days` days. */
const entry = (over: Partial<AcceptEntry> = {}, decided = AT, days = ACCEPT_DAYS): AcceptEntry => ({
  image: 'zitadel',
  id: 'CVE-2026-78661',
  package: 'golang.org/x/net',
  reason: 'Only a Zitadel release clears it, and none has; the owner waits for it.',
  decided,
  by: ACCEPT_BY,
  expires: plus(decided, days),
  ...over,
});
const list = (...entries: unknown[]) => JSON.stringify({ about: 'a list for this test', accepted: entries });

/** A finding with no fix as the file's other list holds one, read on `on`, for `days` days. */
const unfixed = (over: Partial<UnfixedEntry> = {}, on = AT, days = ACCEPT_DAYS): UnfixedEntry => ({
  image: 'nginx',
  id: 'CVE-2026-60001',
  package: 'zlib',
  reason: 'Alpine has no fix for it, and nginx never reads a file of the kind it needs.',
  read: on,
  until: plus(on, days),
  ...over,
});
/** The file with nothing accepted, and these entries on its other list. */
const listUnfixed = (...entries: unknown[]) => JSON.stringify({ about: 'a list for this test', accepted: [], unfixed: entries });

// ------------------------------------------------------- the accept list --

describe('the accept list: one finding each, the owner’s reason, 30 days at most', () => {
  const real = readAccepted(read(ACCEPT_FILE), { today: TODAY });

  it('is the file the scan and the preflight read, and reads with no problem', () => {
    expect(ACCEPT_FILE).toBe('scripts/image-scan-accepted.json');
    expect([...real.problems, ...real.unfixedProblems]).toEqual([]);
    expect(ACCEPT_FIELDS).toEqual(['image', 'id', 'package', 'reason', 'decided', 'by', 'expires']);
    expect(ACCEPT_DAYS).toBe(30);
    expect(ACCEPT_BY).toBe('the owner');
  });

  it('holds every entry to an image whose findings can refuse a release, the owner, and a last day within 30 days of the decision', () => {
    for (const e of real.entries) {
      const at = `${e.image} ${e.id} ${e.package}`;
      expect(gatesRelease({ name: e.image, tier: IMAGE_TIERS[e.image]! }), at).toBe(true);
      expect(e.by, at).toBe('the owner');
      const days = (Date.parse(e.expires) - Date.parse(e.decided)) / 86_400_000;
      expect(days, at).toBeGreaterThan(0);
      expect(days, `${at}: another month is another decision`).toBeLessThanOrEqual(ACCEPT_DAYS);
      expect(e.reason.length, at).toBeGreaterThan(40);
    }
  });

  it("holds Zitadel's and Gatus's findings inside their own Go binaries, each to the owner's decision to wait for that project's release", () => {
    // The owner, 2026-11-27, told that v4.20.6 keeps x/net's CVE: "Keep it"; on 2026-12-02
    // ("Scan 2: a") its finding went on this list, and Gatus's five, asked and not guessed ("5.
    // a"); on 2026-12-13 "Yes" to CVE-2026-116591 in both images. On 2026-12-18 the owner's
    // "Go findings: yes" accepted the findings that Go's fixes of 2026-12-04 and 2026-12-08 left in both
    // binaries, which no release of either project carries yet, and kept the eight to 2027-01-17
    // (workplan 0119, that day). The four for CVE-2026-97047 went on 2026-12-21: two image scans of that
    // day read it in neither image (Security Scan runs #7705 and #7709).
    const zitadel = real.entries.filter((e) => e.image === 'zitadel');
    expect(zitadel.map((e) => [e.id, e.package])).toEqual([
      ['CVE-2026-78661', 'golang.org/x/net'],
      ['CVE-2026-116591', 'github.com/klauspost/compress'],
      ['CVE-2026-97044', 'golang.org/x/net'],
      ['CVE-2026-97044', 'stdlib'],
      ['CVE-2026-97048', 'stdlib'],
      ['CVE-2026-97049', 'stdlib'],
      ['CVE-2026-97053', 'stdlib'],
    ]);
    const gatus = real.entries.filter((e) => e.image === 'gatus');
    expect(gatus.map((e) => [e.id, e.package])).toEqual([
      ['CVE-2026-116587', 'github.com/go-jose/go-jose/v4'],
      ['CVE-2026-63209', 'github.com/klauspost/compress'],
      ['CVE-2026-46603', 'golang.org/x/image'],
      ['CVE-2026-78661', 'golang.org/x/net'],
      ['CVE-2026-78669', 'golang.org/x/net'],
      ['CVE-2026-116591', 'github.com/klauspost/compress'],
      ['CVE-2026-97044', 'golang.org/x/net'],
      ['CVE-2026-97044', 'stdlib'],
      ['CVE-2026-97048', 'stdlib'],
      ['CVE-2026-97049', 'stdlib'],
      ['CVE-2026-97050', 'stdlib'],
      ['CVE-2026-97053', 'stdlib'],
    ]);
    for (const e of [...zitadel, ...gatus]) {
      const at = `${e.image} ${e.id} ${e.package}`;
      expect([e.decided, e.by, e.expires], at).toEqual(['2026-12-18', 'the owner', '2027-01-17']);
      expect(e.reason, at).toContain(e.image === 'zitadel' ? "Zitadel's own binary" : "Gatus's own binary (v5.38.0");
      expect(e.reason, at).toContain('pin watch');
      expect(e.reason, at).toContain('"Go findings: yes" of 2026-12-18');
    }
    for (const e of gatus) expect(e.reason, e.id).toContain('no Gatus release carries the fix');
    // Each entry kept from before still names the decision that first put it here.
    expect(zitadel[0]!.reason).toContain('"Keep it"');
    expect(zitadel[0]!.reason).toContain('"Scan 2: a" of 2026-12-02');
    expect(zitadel[1]!.reason).toContain('not in the binary');
    expect(zitadel[1]!.reason).toContain('"Yes" of 2026-12-13');
    for (const e of gatus.slice(0, 5)) expect(e.reason, e.id).toContain('"5. a" of 2026-12-02');
    expect(gatus[5]!.reason).toContain('nothing in it feeds from outside');
    expect(gatus[5]!.reason).toContain('"Yes" of 2026-12-13');
    // The finding alpha.32 was held for, accepted in both images that carry it.
    expect(real.entries.filter((e) => e.id === 'CVE-2026-116591').map((e) => e.image)).toEqual(['zitadel', 'gatus']);
    expect([...zitadel, ...gatus]).toHaveLength(19);
  });

  it("holds none of Alpine's findings: each one the owner accepted went once a build of ours took its fix, or the image scan of its new base read none (2026-12-21)", () => {
    // On 2026-12-19 the owner accepted 34 of Alpine's findings in six images, to 2027-01-02: CVE-2026-38754 and
    // CVE-2026-124747 in BusyBox, and CVE-2026-137717 in krb5-libs. Alpine's x86_64 index served the fixed builds and
    // its aarch64 index did not yet, so no arm64 build could take them (workplan 0119, 2026-12-19). Since the evening
    // of 2026-12-20 both indexes serve BusyBox 1.37.0-r35, and since 2026-12-21 the five images this repository
    // builds on Alpine 3.24 (the site's nginx, the web image, the pooler and both databases) take BusyBox's three at
    // 1.37.0-r35 or later, so their thirty BusyBox entries went: the image scan of alpha.34's commit (Security Scan
    // run 50691309965) read none of them in four of the five already. The two krb5-libs entries of the databases went
    // after alpha.35's tag: the image scans of both databases on their new base read no krb5-libs finding (Security
    // Scan run 50777026192 on #2445 and run #7699 on alpha.35's commit, both on arm64). GoAccess's two went last:
    // BusyBox's wget flaw in the busybox and busybox-binsh 1.38.0-r9 of its Alpine 3.25.1, which its run stage takes
    // at 1.38.0-r12 or later, Alpine 3.25's fix, since 2026-12-21 (deploy/compose/goaccess/Dockerfile, change 7;
    // workplan 0119). One of Alpine's findings back on the list is a new decision of the owner's, and changes this case.
    expect(real.entries.filter((e) => e.image !== 'zitadel' && e.image !== 'gatus').map((e) => `${e.image} ${e.id} ${e.package}`)).toEqual([]);
    expect(real.entries).toHaveLength(19);
  });

  it("accepts no BusyBox finding in an image whose own build takes BusyBox at the build that fixes it (2026-12-21)", () => {
    // Each image this repository builds from a Dockerfile that takes BusyBox's packages at a floor: an entry for a
    // BusyBox fix at or below the floor its image takes that package at accepts a finding no build of the image can
    // carry, and hides it if one ever does. The fix is Alpine's for the line the image is built on. On 3.24,
    // CVE-2026-38754 is fixed in 1.37.0-r33 and CVE-2026-124747 in 1.37.0-r35, and the five images on it take
    // busybox, busybox-binsh and ssl_client at 1.37.0-r35 or later. On 3.25, GoAccess's line, CVE-2026-124747 is
    // fixed in 1.38.0-r12, and GoAccess takes busybox and busybox-binsh at 1.38.0-r12 or later, and no ssl_client,
    // which its run stage removes (its header, changes 6 and 7).
    const ON_324: Record<string, string> = { 'CVE-2026-38754': '1.37.0-r33', 'CVE-2026-124747': '1.37.0-r35' };
    const ON_325: Record<string, string> = { 'CVE-2026-124747': '1.38.0-r12' };
    const R35 = { busybox: '1.37.0-r35', 'busybox-binsh': '1.37.0-r35', ssl_client: '1.37.0-r35' };
    // Each image's Dockerfile, the floor it takes each of BusyBox's packages at, and Alpine's fixes for its line.
    const BUILT: Record<string, { dockerfile: string; floors: Record<string, string>; fixed: Record<string, string> }> = {
      nginx: { dockerfile: 'deploy/compose/nginx/Dockerfile', floors: R35, fixed: ON_324 },
      'ownpace-web-edge': { dockerfile: 'apps/web/Dockerfile', floors: R35, fixed: ON_324 },
      pgbouncer: { dockerfile: 'deploy/compose/pgbouncer/Dockerfile', floors: R35, fixed: ON_324 },
      'postgres-managed': { dockerfile: 'deploy/compose/postgres/Dockerfile', floors: R35, fixed: ON_324 },
      'postgres-selfhost': { dockerfile: 'deploy/selfhost/postgres/Dockerfile', floors: R35, fixed: ON_324 },
      goaccess: { dockerfile: 'deploy/compose/goaccess/Dockerfile', floors: { busybox: '1.38.0-r12', 'busybox-binsh': '1.38.0-r12' }, fixed: ON_325 },
    };
    // Each of BusyBox's packages a Dockerfile's apk add takes at a floor, with that floor; comments are not read.
    const floorsOf = (dockerfile: string) => {
      const code = read(dockerfile)
        .split('\n')
        .filter((line) => !/^\s*#/.test(line))
        .join('\n');
      return Object.fromEntries([...code.matchAll(/'(busybox|busybox-binsh|ssl_client)>=(\d[0-9a-z._]*-r\d+)'/g)].map((m) => [m[1]!, m[2]!]));
    };
    const atOrPast = (version: string, fix: string) => version.localeCompare(fix, 'en', { numeric: true }) >= 0;
    const stale = (entries: readonly AcceptEntry[]) =>
      entries.filter((e) => {
        const built = BUILT[e.image];
        const floor = built ? floorsOf(built.dockerfile)[e.package] : undefined;
        const fix = built?.fixed[e.id];
        return floor !== undefined && fix !== undefined && atOrPast(floor, fix);
      });
    for (const { dockerfile, floors } of Object.values(BUILT)) expect(floorsOf(dockerfile), `${dockerfile} takes BusyBox at no floor, or at another`).toEqual(floors);
    expect(stale(real.entries).map((e) => `${e.image} ${e.id} ${e.package}`)).toEqual([]);
    // Such an entry back, in an image on each line: refused by name.
    const reason = 'Alpine has not built the fix for arm64 yet; the owner waits for it.';
    const back = [
      entry({ image: 'pgbouncer', id: 'CVE-2026-124747', package: 'ssl_client', reason }),
      entry({ image: 'goaccess', id: 'CVE-2026-124747', package: 'busybox-binsh', reason }),
    ];
    expect(stale([...real.entries, ...back]).map((e) => `${e.image} ${e.id} ${e.package}`)).toEqual(['pgbouncer CVE-2026-124747 ssl_client', 'goaccess CVE-2026-124747 busybox-binsh']);
  });

  it.each([
    ['text that is not JSON', '{"accepted": [', /is not JSON/],
    ['no list', JSON.stringify({ about: 'x' }), /holds no "accepted" list/],
    ['a key it does not know', JSON.stringify({ about: 'x', accepted: [], also: 1 }), /a key it does not know: also/],
    ['a field an entry does not have', list({ ...entry(), until: AT }), /a field it does not know: until/],
    ['a field left out', list((({ reason: _r, ...rest }) => rest)(entry())), /no reason/],
    ['someone else deciding', list(entry({ by: 'a reviewer' })), /is decided by "a reviewer", and only the owner decides/],
    ['31 days', list(entry({}, AT, 31)), /31 days after the day it was decided, more than 30/],
    ['a last day before the decision', list(entry({ expires: plus(AT, -1) })), /ends before or on the day it was decided/],
    ['a last day the day it was decided', list(entry({ expires: AT })), /ends before or on the day it was decided/],
    ['a day that is no date', list(entry({ decided: '2026-02-30' })), /decided "2026-02-30" is not a day/],
    ['a decision in the future', list(entry({}, plus(TODAY, 2), 10)), /decided on .* after today/],
    ['an image nothing scans', list(entry({ image: 'newcomer' })), /newcomer is no image the scan lists/],
    ['a test-only image, whose findings never block', list(entry({ image: 'nextcloud' })), /nextcloud is test-only: its findings never block a release/],
    ['the newest release’s own image, which this release replaces', list(entry({ image: 'ownpace-web-release' })), /ownpace-web-release is the newest release's own image/],
    ['an id that is no advisory', list(entry({ id: 'the x/net one' })), /id "the x\/net one" is not a CVE or advisory id/],
    ['a reason of two lines', list(entry({ reason: 'one line\nand another, which a summary would break on' })), /reason is not one line/],
    ['a reason with a backtick', list(entry({ reason: 'wait for `x/net` in the next release, said the owner' })), /reason holds a backtick, an "@" or a control character/],
    ['a reason that says nothing', list(entry({ reason: 'ok' })), /reason says too little/],
    ['one finding twice', list(entry(), entry()), /zitadel CVE-2026-78661 golang\.org\/x\/net is listed twice/],
  ])('refuses %s, by name, and the entry accepts nothing', (_, text, why) => {
    const { entries, problems } = readAccepted(text, { today: TODAY });
    expect(problems.join('\n')).toMatch(why);
    if (!/twice/.test(String(why))) expect(entries).toEqual([]);
  });

  it('reads a good entry as it is, and a list with none as an empty one', () => {
    expect(readAccepted(list(entry()), { today: TODAY })).toEqual({ entries: [entry()], unfixed: [], problems: [], unfixedProblems: [] });
    expect(readAccepted(list(), { today: TODAY })).toEqual({ entries: [], unfixed: [], problems: [], unfixedProblems: [] });
  });

  it('takes an npm package named with its scope, whose "@" is no address, and still refuses a backtick in one', () => {
    const scoped = entry({ image: 'ownpace-api-edge', id: 'GHSA-xxxx-xxxx-xxxx', package: '@fastify/busboy' });
    expect(readAccepted(list({ ...scoped, id: 'CVE-2026-90001' }), { today: TODAY }).problems).toEqual([]);
    expect(readAccepted(list({ ...scoped, id: 'CVE-2026-90001', package: '`busboy`' }), { today: TODAY }).problems.join('\n')).toMatch(/package " busboy " is not one plain line/);
  });

  it('names the entry it refuses by its place, image and id, in one sentence', () => {
    expect(readAccepted(list(entry({ image: 'nextcloud' })), { today: TODAY }).problems).toEqual([
      'entry 1 (nextcloud CVE-2026-78661): nextcloud is test-only: its findings never block a release',
    ]);
    expect(readAccepted(list(entry({ by: 'a reviewer' })), { today: TODAY }).problems).toEqual([
      'entry 1 (zitadel CVE-2026-78661) is decided by "a reviewer", and only the owner decides',
    ]);
  });
});

// --------------------------------------------------------------- the rule --

describe('which images and which findings a release answers for', () => {
  it('reads the production tiers and the shipped one, never test-only, and never the newest release’s own images', () => {
    expect(GATED_TIERS).toEqual(['production-public', 'production-internal', 'shipped']);
    expect(TIERS.filter((t) => !GATED_TIERS.includes(t))).toEqual(['test-only']);
    for (const [name, tier] of Object.entries(IMAGE_TIERS)) {
      const expected = tier !== 'test-only' && !/^ownpace-[a-z]+-release$/.test(name);
      expect(gatesRelease({ name, tier }), name).toBe(expected);
    }
    // Ownpace's images at :edge are what main publishes, and what the release builds again from C.
    expect(gatesRelease({ name: 'ownpace-web-edge', tier: 'production-public' })).toBe(true);
    expect(gatesRelease({ name: 'ownpace-selfhost-edge', tier: 'shipped' })).toBe(true);
    expect(gatesRelease({ name: 'ownpace-web-release', tier: 'production-public' })).toBe(false);
  });

  it('a finding blocks when it is critical or high and names a fixed version: one per id, package and place', () => {
    const report = readReport(NGINX);
    expect(report.findings).toEqual([
      { id: 'CVE-2026-107494', pkg: 'libcrypto3', installed: '3.5.9-r1', fix: '3.5.10-r0', severity: 'HIGH', target: 'alpine 3.24.4' },
      { id: 'CVE-2026-124709', pkg: 'libcrypto3', installed: '3.5.9-r1', fix: '3.5.10-r0', severity: 'HIGH', target: 'alpine 3.24.4' },
      { id: 'CVE-2026-140044', pkg: 'busybox', installed: '1.37.0-r31', fix: '1.37.0-r32', severity: 'HIGH', target: 'alpine 3.24.4' },
      { id: 'CVE-2026-140044', pkg: 'busybox-binsh', installed: '1.37.0-r31', fix: '1.37.0-r32', severity: 'HIGH', target: 'alpine 3.24.4' },
      { id: 'CVE-2026-140044', pkg: 'ssl_client', installed: '1.37.0-r31', fix: '1.37.0-r32', severity: 'HIGH', target: 'alpine 3.24.4' },
    ]);
    // The medium and the high with no fix are in the inventory, and never here.
    expect(report.withoutFix.map((p) => p.pkg)).toEqual(['zlib']);
    // Go's fixes, one per line: the one on the installed line.
    const go = readReport(trivy('usr/bin/x', 'lang-pkgs', [['CVE-2025-68121', 'CRITICAL', 'stdlib', 'v1.24.6', '1.24.13, 1.25.7']]));
    expect(go.findings).toEqual([{ id: 'CVE-2025-68121', pkg: 'stdlib', installed: 'v1.24.6', fix: '1.24.13', severity: 'CRITICAL', target: 'usr/bin/x' }]);
  });
});

/** The gate document of IMAGES as the report job writes it, on main. */
const DOC = (() => {
  const summary = summarize(IMAGES, readFile(REPORTS));
  return gateDocument(IMAGES, summary, { commit: 'c'.repeat(40), ref: 'refs/heads/main', run: '46872284145', at: `${AT}T11:34:33Z` });
})();

describe('what a release from this commit would refuse', () => {
  it('writes every image, whether it gates, whether its report was read, and the findings of those that gate', () => {
    expect(DOC).toMatchObject({ schema: 1, commit: 'c'.repeat(40), ref: 'refs/heads/main', run: '46872284145', at: `${AT}T11:34:33Z` });
    expect(DOC.images.map((i) => [i.name, i.gates, i.report, i.findings.length])).toEqual([
      ['nginx', true, true, 5],
      ['zitadel', true, true, 1],
      ['ownpace-web-release', false, true, 0],
      ['postgres-selfhost', true, false, 0],
      ['mailpit', false, true, 0],
    ]);
    expect(DOC.images.find((i) => i.name === 'nginx')!.noFix).toBe(1);
    // Read back as the preflight reads it from the artifact.
    expect(readGateDocument(JSON.stringify(DOC))).toEqual(DOC);
  });

  it('refuses a document it cannot stand on, rather than reading it as one with nothing to block', () => {
    expect(() => readGateDocument('not json')).toThrow(/is not JSON/);
    expect(() => readGateDocument(JSON.stringify({ ...DOC, schema: 2 }))).toThrow(/schema 1/);
    expect(() => readGateDocument(JSON.stringify({ ...DOC, images: [] }))).toThrow(/lists no image/);
    expect(() => readGateDocument(JSON.stringify({ ...DOC, commit: 'main' }))).toThrow(/names no commit/);
    const odd = structuredClone(DOC) as GateDocument;
    (odd.images[0]!.findings[0] as { id: unknown }).id = 7;
    expect(() => readGateDocument(JSON.stringify(odd))).toThrow(/a finding of nginx is not one/);
  });

  it('blocks a fixable high of a gated image, accepts one the list names to a day not past, and reads no test-only or release-leg finding', () => {
    const judged = judgeGate(DOC, [entry()], AT);
    expect(judged.blocking.map((b) => `${b.image} ${b.finding.id} ${b.finding.pkg}`)).toEqual([
      'nginx CVE-2026-107494 libcrypto3',
      'nginx CVE-2026-124709 libcrypto3',
      'nginx CVE-2026-140044 busybox',
      'nginx CVE-2026-140044 busybox-binsh',
      'nginx CVE-2026-140044 ssl_client',
    ]);
    expect(judged.accepted.map((a) => `${a.image} ${a.finding.id} until ${a.entry.expires}`)).toEqual([`zitadel CVE-2026-78661 until ${plus(AT, 30)}`]);
    // The appliance's database left no report: a release that cannot read an image is refused too.
    expect(judged.missing).toEqual(['postgres-selfhost']);
    expect(judged.clear).toBe(false);
    // With nginx's fixed and the database read, nothing blocks.
    const fixed = { ...DOC, images: DOC.images.map((i) => (i.name === 'nginx' ? { ...i, findings: [] } : i.name === 'postgres-selfhost' ? { ...i, report: true } : i)) };
    expect(judgeGate(fixed, [entry()], AT)).toMatchObject({ clear: true, blocking: [], missing: [], expired: [], unused: [] });
  });

  it('holds an entry through its last day, and the day after it is a refusal of its own while its finding blocks again', () => {
    const last = plus(AT, 30);
    const fixed = { ...DOC, images: DOC.images.filter((i) => i.name === 'zitadel') };
    expect(judgeGate(fixed, [entry()], last)).toMatchObject({ clear: true, expired: [] });
    const after = judgeGate(fixed, [entry()], plus(last, 1));
    expect(after.clear).toBe(false);
    expect(after.expired).toEqual([entry()]);
    expect(after.blocking.map((b) => b.finding.id)).toEqual(['CVE-2026-78661']);
    // Expired whether or not the scan still reads its finding: the list is cleaned or extended, never left.
    const gone = { ...fixed, images: [{ ...fixed.images[0]!, findings: [] }] };
    expect(judgeGate(gone, [entry()], plus(last, 1))).toMatchObject({ clear: false, expired: [entry()], blocking: [] });
  });

  it('says which entry matches no finding any more: it can go, and it blocks nothing', () => {
    const stale = entry({ image: 'gatus', id: 'CVE-2026-116587', package: 'github.com/go-jose/go-jose/v4' });
    const judged = judgeGate({ ...DOC, images: DOC.images.filter((i) => i.name === 'zitadel') }, [entry(), stale], AT);
    expect(judged).toMatchObject({ clear: true, unused: [stale] });
  });

  it('says it in the summary: the verdict, a row per gated image, what blocks and what is accepted one by one, and what is not read', () => {
    const lines = gateLines(judgeGate(DOC, [entry()], AT), []);
    const text = lines.join('\n');
    expect(lines[0]).toBe('### What a release from this commit would refuse');
    expect(text).toContain('**A release from this commit would be refused**: 5 findings in 1 image block it, 1 image has no report, and 1 finding is accepted.');
    expect(text).toContain('| `nginx` | production-public | **5** | 0 | 1 |');
    expect(text).toContain(`| \`zitadel\` | production-public | 0 | 1, to ${plus(AT, 30)} | 0 |`);
    expect(text).toContain('| `postgres-selfhost` | shipped | **no report** | | |');
    expect(text).toContain('- `nginx`: CVE-2026-140044 in `busybox` 1.37.0-r31, high, fixed in 1.37.0-r32 (alpine 3.24.4)');
    expect(text).toContain(`- \`zitadel\`: CVE-2026-78661 in \`golang.org/x/net\` v0.61.0, high, fixed in 0.62.0 (app/zitadel): accepted by the owner on ${AT}, to ${plus(AT, 30)}. Only a Zitadel release clears it`);
    expect(text).toContain('Not read for a release: `ownpace-web-release` (the newest release, which this one replaces) and `mailpit` (test-only).');
    // A list with a problem says so, and the problem is a refusal at the preflight.
    expect(gateLines(judgeGate(DOC, [], AT), ['entry 1: no reason']).join('\n')).toContain('- The accept list: entry 1: no reason');
    // Nothing to block: one line says so.
    const clear = gateLines(judgeGate({ ...DOC, images: DOC.images.filter((i) => i.name === 'zitadel') }, [entry()], AT), []).join('\n');
    expect(clear).toContain('**Nothing blocks a release from this commit**: 1 finding is accepted.');
  });
});

// ------------------------------------------------ read, and no fix yet ----

describe('a finding nobody can fix yet: read, out of reach, and off code scanning’s list only while that holds (2026-12-23)', () => {
  it('holds the four read on 2026-12-23, each with why nothing reaches it, to 2027-01-17', () => {
    const real = readAccepted(read(ACCEPT_FILE), { today: TODAY });
    expect(UNFIXED_FIELDS).toEqual(['image', 'id', 'package', 'reason', 'read', 'until']);
    expect(real.unfixed.map((e) => [e.image, e.id, e.package, e.read, e.until])).toEqual([
      ['zitadel', 'CVE-2026-37236', 'github.com/grpc-ecosystem/grpc-gateway', '2026-12-23', '2027-01-17'],
      ['ownpace-api-edge', 'CVE-2026-146838', 'libc6', '2026-12-23', '2027-01-17'],
      ['ownpace-worker-edge', 'CVE-2026-146838', 'libc6', '2026-12-23', '2027-01-17'],
      ['ownpace-selfhost-edge', 'CVE-2026-146838', 'libc6', '2026-12-23', '2027-01-17'],
    ]);
    const [gateway, ...glibc] = real.unfixed;
    // What makes it unreachable, and what will clear it: each is what the next reader checks again.
    expect(gateway!.reason).toContain('each call checks its own permission');
    expect(gateway!.reason).toContain('Only a Zitadel release without v1 clears it');
    for (const e of glibc) {
      expect(e.reason, e.image).toContain('only in the yi_US locale');
      expect(e.reason, e.image).toContain('The base that brings the fix is taken as soon as there is one');
    }
  });

  it.each([
    ['an "unfixed" that is no list', JSON.stringify({ about: 'x', accepted: [], unfixed: {} }), /the accept list's "unfixed" is no list/],
    ['a field only a decision has', listUnfixed({ ...unfixed(), by: ACCEPT_BY }), /has a field it does not know: by/],
    ['a field left out', listUnfixed((({ until: _u, ...rest }) => rest)(unfixed())), /has no until/],
    ['31 days', listUnfixed(unfixed({}, AT, 31)), /ends 31 days after the day it was read, more than 30: another month is another reading/],
    ['a last day the day it was read', listUnfixed(unfixed({ until: AT })), /ends before or on the day it was read/],
    ['a day that is no date', listUnfixed(unfixed({ read: '2026-02-30' })), /read "2026-02-30" is not a day/],
    ['a reading in the future', listUnfixed(unfixed({}, plus(TODAY, 2), 10)), /was read on .*, after today/],
    ['an image nothing scans', listUnfixed(unfixed({ image: 'newcomer' })), /newcomer is no image the scan lists/],
    ['a test-only image, whose findings go nowhere but the summary', listUnfixed(unfixed({ image: 'mailpit' })), /mailpit is test-only/],
    ['the newest release’s own image, which takes its :edge image’s entries', listUnfixed(unfixed({ image: 'ownpace-web-release' })), /ownpace-web-release is the newest release's own image/],
    ['a reason that says nothing', listUnfixed(unfixed({ reason: 'no fix yet' })), /its reason says too little .*: say why it is out of reach/],
    ['one finding twice', listUnfixed(unfixed(), unfixed()), /nginx CVE-2026-60001 zlib is listed twice/],
    [
      'one finding on both lists',
      JSON.stringify({ about: 'x', accepted: [entry()], unfixed: [unfixed({ image: 'zitadel', id: 'CVE-2026-78661', package: 'golang.org/x/net' })] }),
      /unfixed entry 1 \(zitadel CVE-2026-78661\): zitadel CVE-2026-78661 golang\.org\/x\/net is listed twice/,
    ],
  ])('refuses %s, by name, and the entry keeps nothing off the list and stops no release', (_, text, why) => {
    const { unfixed: kept, problems, unfixedProblems } = readAccepted(text, { today: TODAY });
    expect(unfixedProblems.join('\n')).toMatch(why);
    if (!/twice/.test(String(why))) expect(kept).toEqual([]);
    // What a release refuses on is said apart, and nothing of this list is in it.
    expect(problems).toEqual([]);
  });

  it('is judged by no release: the preflight says the same of a list whose other half is in the wrong as of one with none', () => {
    const clean = { ...DOC, images: DOC.images.filter((i) => i.name === 'zitadel') };
    const ended = { status: 'completed', conclusion: 'success' };
    const verdict = (text: string) =>
      imageScanClear({
        commit: DOC.commit,
        run: { id: 1, run_number: 1, event: 'workflow_dispatch', ...ended, head_sha: DOC.commit, created_at: `${AT}T12:00:00Z`, run_started_at: `${AT}T12:00:00Z` },
        report: { name: IMAGE_REPORT_JOB, ...ended },
        images: { id: 2, run_number: 2, event: 'push', ...ended, head_sha: DOC.commit, updated_at: `${AT}T11:00:00Z` },
        doc: clean,
        docError: null,
        accepted: readAccepted(text, { today: AT }),
        today: AT,
      });
    const wrong = [unfixed({ image: 'zitadel' }, plus(AT, 5), 10), unfixed({ image: 'zitadel', id: 'a flaw' }), 'not an entry'];
    const alone = verdict(JSON.stringify({ about: 'x', accepted: [entry()] }));
    expect(alone.map((l) => l.kind)).toEqual(['pass', 'note']);
    expect(readAccepted(JSON.stringify({ about: 'x', accepted: [entry()], unfixed: wrong }), { today: AT }).unfixedProblems).toHaveLength(3);
    expect(verdict(JSON.stringify({ about: 'x', accepted: [entry()], unfixed: wrong }))).toEqual(alone);
  });

  it('accepts nothing for a release: a finding with a fix still blocks, though this list names it', () => {
    const text = listUnfixed(unfixed({ id: 'CVE-2026-140044', package: 'busybox' }));
    const { entries, unfixed: kept, problems, unfixedProblems } = readAccepted(text, { today: AT });
    expect([entries, kept.length, problems, unfixedProblems]).toEqual([[], 1, [], []]);
    const { blocking } = judgeGate(DOC, entries, AT);
    expect(blocking.map((b) => `${b.image} ${b.finding.id} ${b.finding.pkg}`)).toContain('nginx CVE-2026-140044 busybox');
  });

  it('hands each leg what is judged of its image, by id and package, through the last day of each and no longer', () => {
    const lists = { entries: [entry()], unfixed: [unfixed(), unfixed({ image: 'zitadel', id: 'CVE-2026-37236', package: 'example.org/gateway' }, AT, 10)] };
    const judged = (today: string) => Object.fromEntries(withJudged(IMAGES, lists, today).map((i) => [i.name, i.judged]));
    const net = { id: 'CVE-2026-78661', package: 'golang.org/x/net' };
    const gateway = { id: 'CVE-2026-37236', package: 'example.org/gateway', unfixed: true };
    const zlib = { id: 'CVE-2026-60001', package: 'zlib', unfixed: true };
    const none = { 'ownpace-web-release': undefined, mailpit: undefined, 'postgres-selfhost': undefined };
    expect(judged(AT)).toEqual({ nginx: [zlib], zitadel: [net, gateway], ...none });
    expect(judged(plus(AT, 10))).toEqual({ nginx: [zlib], zitadel: [net, gateway], ...none });
    expect(judged(plus(AT, 11))).toEqual({ nginx: [zlib], zitadel: [net], ...none });
    expect(judged(plus(AT, 30))).toEqual({ nginx: [zlib], zitadel: [net], ...none });
    expect(judged(plus(AT, 31))).toEqual({ nginx: undefined, zitadel: undefined, ...none });
    // An image with nothing judged is handed on as it came, with no empty list to read.
    expect(withJudged(IMAGES, lists, AT).filter((i) => 'judged' in i).map((i) => i.name)).toEqual(['nginx', 'zitadel']);
    // The list itself is not written on.
    expect(IMAGES.some((i) => 'judged' in i)).toBe(false);
  });

  it('hands the newest release’s image what its :edge image has: code scanning files both under one place', () => {
    const edge: ScanImage = { name: 'ownpace-web-edge', tier: 'production-public', ref: 'ghcr.io/robbes/ownpace-web:edge', where: ':edge', floating: true };
    const release = IMAGES.find((i) => i.name === 'ownpace-web-release')!;
    const lists = { entries: [entry({ image: 'ownpace-web-edge' })], unfixed: [unfixed({ image: 'ownpace-web-edge' })] };
    const [a, b] = withJudged([edge, release], lists, AT);
    expect(a!.judged).toEqual([
      { id: 'CVE-2026-78661', package: 'golang.org/x/net' },
      { id: 'CVE-2026-60001', package: 'zlib', unfixed: true },
    ]);
    expect(b!.judged).toEqual(a!.judged);
  });

  it('says in the summary why each is out of reach, and which entry says nothing any more', () => {
    const summary = summarize(IMAGES, readFile(REPORTS));
    const kept = unfixed();
    // Fixed upstream since, under another package, in an image not read, and past its day.
    const fixed = unfixed({ id: 'CVE-2026-140044', package: 'busybox' });
    const misnamed = unfixed({ package: 'zlib-dev' });
    const unread = unfixed({ image: 'postgres-selfhost' });
    expect(staleUnfixed([kept, fixed, misnamed, unread], summary, AT)).toEqual([
      { entry: fixed, why: 'this scan reads no such finding without a fix, so the entry can go.' },
      { entry: misnamed, why: 'this scan reads no such finding without a fix, so the entry can go.' },
    ]);
    expect(staleUnfixed([kept], summary, kept.until)).toEqual([]);
    expect(staleUnfixed([kept], summary, plus(kept.until, 1)).map((s) => s.why)).toEqual([
      `it was read on ${AT}, to ${kept.until}, and that day has passed: code scanning lists it again. Read it again, or take the entry out.`,
    ]);
    expect(unfixedLines([], summary, AT)).toEqual([]);
    const lines = unfixedLines([kept, fixed], summary, AT);
    expect(lines).toContain('### Read, and no fix to take yet');
    expect(lines.slice(-2)).toEqual([
      `- \`nginx\` CVE-2026-60001 \`zlib\`: read on ${AT}, to ${kept.until}. ${kept.reason}`,
      '- `nginx` CVE-2026-140044 `busybox`: this scan reads no such finding without a fix, so the entry can go.',
    ]);
  });
});

// ------------------------------------------------- the commands, as run --

describe('the report job and a pull request’s leg, from the command line', () => {
  /** The command in a directory of its own, with the env the job gives it. */
  function run(args: string[], env: Record<string, string>, files: Record<string, string>) {
    const dir = mkdtempSync(join(tmpdir(), 'image-gate-'));
    try {
      for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
      const summary = join(dir, 'summary.md');
      writeFileSync(summary, '');
      const r = spawnSync(process.execPath, [SCRIPT, ...args.map((a) => a.replace('$DIR', dir))], {
        cwd: dir,
        encoding: 'utf8',
        env: { PATH: process.env.PATH ?? '', GITHUB_STEP_SUMMARY: summary, ...env },
      });
      const gate = (() => {
        try {
          return readFileSync(join(dir, GATE_FILE), 'utf8');
        } catch {
          return null;
        }
      })();
      return { status: r.status, stdout: r.stdout, stderr: r.stderr, summary: readFileSync(summary, 'utf8'), gate };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const accepted = list(entry({}, TODAY));

  it('the report writes image-gate.json and the summary, and exits 0 though a release would be refused: report only', () => {
    const files = { ...REPORTS, 'trivy-image-postgres-selfhost.json': trivy('db (alpine 3.24.4)', 'os-pkgs', []), 'accepted.json': accepted };
    const env = { IMAGES: JSON.stringify(IMAGES), GITHUB_SHA: 'd'.repeat(40), GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ID: '1' };
    const r = run(['report', '$DIR', '--gate', join('$DIR', GATE_FILE), '--accepted', join('$DIR', 'accepted.json')], env, files);
    expect(r.status, r.stderr).toBe(0);
    for (const out of [r.stdout, r.summary]) {
      expect(out).toContain('### What a release from this commit would refuse');
      expect(out).toContain('**A release from this commit would be refused**: 5 findings in 1 image block it');
      // First, before the tiers' totals.
      expect(out.indexOf('### What a release from this commit would refuse')).toBeLessThan(out.indexOf('### By tier, production first'));
    }
    expect(r.stdout).toMatch(/^::warning::A release from this commit would be refused: 5 findings in 1 image block it/m);
    const doc = readGateDocument(r.gate!);
    expect(doc).toMatchObject({ commit: 'd'.repeat(40), ref: 'refs/heads/main', run: '1' });
    // And the log carries the document, folded, so it can be read from the run without its artifact.
    expect(r.stdout).toContain(`::group::${GATE_FILE}, what Release's preflight reads`);
  });

  it('the report exits 0 and writes image-gate.json with every report read, though GitHub let it keep no issue: only a missing report fails it (2026-12-18)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'image-gate-'));
    const out = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    try {
      const files = { ...REPORTS, 'trivy-image-postgres-selfhost.json': trivy('db (alpine 3.24.4)', 'os-pkgs', []), 'accepted.json': accepted };
      for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
      const env = { IMAGES: JSON.stringify(IMAGES), GITHUB_SHA: 'd'.repeat(40), GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ID: '1' };
      const args = ['report', dir, '--issue', '--gate', join(dir, GATE_FILE), '--accepted', join(dir, 'accepted.json')];
      // A GitHub that answers no call, as `gh` says it; the pause between two tries waits for nothing.
      const io = {
        gh: (): string => {
          throw Object.assign(new Error('Command failed: gh issue list'), { stderr: 'HTTP 503: Service Unavailable\n' });
        },
        pause: () => undefined,
      };
      expect(await main(args, env, io)).toBe(0);
      // What the preflight reads is whole, and its verdict is the document's, whatever became of the issue.
      const doc = readGateDocument(readFileSync(join(dir, GATE_FILE), 'utf8'));
      expect(doc.images.every((i) => i.report)).toBe(true);
      expect(judgeGate(doc, [entry({}, TODAY)], TODAY).blocking).toHaveLength(5);
      expect(out.mock.calls.map((call) => String(call[0]))).toContainEqual(expect.stringMatching(/^::warning::issue, every issue: not kept\. gh issue list failed in 3 tries \(the last: HTTP 503: Service Unavailable\)/));
      // And a report that is missing still fails it, as it did.
      rmSync(join(dir, 'trivy-image-zitadel.json'));
      expect(await main(args, env, io)).toBe(1);
    } finally {
      out.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('the report says what was read and has no fix, below what a release would refuse, and names an entry that is done on the run’s page', () => {
    const both = JSON.stringify({ about: 'x', accepted: [entry({}, TODAY)], unfixed: [unfixed({}, TODAY), unfixed({ package: 'zlib-dev' }, TODAY)] });
    const files = { ...REPORTS, 'trivy-image-postgres-selfhost.json': trivy('db (alpine 3.24.4)', 'os-pkgs', []), 'accepted.json': both };
    const env = { IMAGES: JSON.stringify(IMAGES), GITHUB_SHA: 'd'.repeat(40), GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ID: '1' };
    const r = run(['report', '$DIR', '--gate', join('$DIR', GATE_FILE), '--accepted', join('$DIR', 'accepted.json')], env, files);
    expect(r.status, r.stderr).toBe(0);
    const [refused, unfixedAt, tiers] = ['### What a release from this commit would refuse', '### Read, and no fix to take yet', '### By tier, production first'].map((h) => r.summary.indexOf(h));
    expect(refused).toBeGreaterThan(-1);
    expect(unfixedAt).toBeGreaterThan(refused!);
    expect(tiers).toBeGreaterThan(unfixedAt!);
    expect(r.summary).toContain('- `nginx` CVE-2026-60001 `zlib`: read on ');
    expect(r.stdout.split('\n').filter((l) => l.startsWith('::notice::'))).toEqual([
      `::notice::${ACCEPT_FILE}, unfixed, nginx CVE-2026-60001 zlib-dev: this scan reads no such finding without a fix, so the entry can go.`,
    ]);
  });

  it('the report warns of an entry of the other list that does not hold up, and refuses nothing for it', () => {
    const files = { ...REPORTS, 'trivy-image-nginx.json': trivy('nginx (alpine 3.24.4)', 'os-pkgs', []), 'trivy-image-postgres-selfhost.json': trivy('db (alpine 3.24.4)', 'os-pkgs', []) };
    const env = { IMAGES: JSON.stringify(IMAGES), GITHUB_SHA: 'd'.repeat(40), GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ID: '1' };
    const wrong = JSON.stringify({ about: 'x', accepted: [entry({}, TODAY)], unfixed: [unfixed({ reason: 'no fix yet' }, TODAY)] });
    const r = run(['report', '$DIR', '--accepted', join('$DIR', 'accepted.json')], env, { ...files, 'accepted.json': wrong });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.split('\n').filter((l) => l.startsWith('::warning::'))).toEqual([
      `::warning::The accept list (${ACCEPT_FILE}): unfixed entry 1 (nginx CVE-2026-60001): its reason says too little (10 characters): say why it is out of reach`,
    ]);
    expect(r.summary).toContain('**Nothing blocks a release from this commit**');
  });

  it("a pull request's leg fails on a finding a release would refuse, naming it, and passes on one the list accepts", () => {
    const nginx = run(['gate', 'trivy-image-nginx.json', '--accepted', 'accepted.json'], { IMAGE: JSON.stringify(IMAGES[0]) }, { 'trivy-image-nginx.json': NGINX, 'accepted.json': accepted });
    expect(nginx.status).toBe(1);
    expect(nginx.stdout).toMatch(/^::error::nginx: CVE-2026-140044 in busybox 1\.37\.0-r31, high, fixed in 1\.37\.0-r32 \(alpine 3\.24\.4\): a release would refuse it/m);
    expect(nginx.summary).toContain('### What a release would refuse in `nginx`');
    const zitadel = run(['gate', 'trivy-image-zitadel.json', '--accepted', 'accepted.json'], { IMAGE: JSON.stringify(IMAGES[1]) }, { 'trivy-image-zitadel.json': ZITADEL, 'accepted.json': accepted });
    expect(zitadel.status, zitadel.stdout + zitadel.stderr).toBe(0);
    expect(zitadel.stdout).toContain('accepted by the owner');
    // A test-only image is scanned and said, and fails nothing.
    const mailpit = run(['gate', 'trivy-image-mailpit.json', '--accepted', 'accepted.json'], { IMAGE: JSON.stringify(IMAGES[3]) }, { 'trivy-image-mailpit.json': REPORTS['trivy-image-mailpit.json']!, 'accepted.json': accepted });
    expect(mailpit.status, mailpit.stdout + mailpit.stderr).toBe(0);
    expect(mailpit.stdout).toContain('test-only: its findings never block a release');
    // No report is no pass.
    const none = run(['gate', 'trivy-image-nginx.json', '--accepted', 'accepted.json'], { IMAGE: JSON.stringify(IMAGES[0]) }, { 'accepted.json': accepted });
    expect(none.status).toBe(1);
    expect(none.stdout).toMatch(/::error::nginx: no report was written/);
    // An entry of this image past its day fails the leg too.
    const old = list(entry({}, plus(TODAY, -40)));
    const stale = run(['gate', 'trivy-image-zitadel.json', '--accepted', 'accepted.json'], { IMAGE: JSON.stringify(IMAGES[1]) }, { 'trivy-image-zitadel.json': ZITADEL, 'accepted.json': old });
    expect(stale.status).toBe(1);
    expect(stale.stdout).toMatch(/past its last day/);
  });
});

// ----------------------------------------------------------- the workflow --

type Step = { name?: string; id?: string; uses?: string; run?: string; if?: string; env?: Record<string, string>; with?: Record<string, unknown> };
type Job = { name?: string; if?: string; needs?: string | string[]; permissions?: Record<string, string>; steps: Step[] };
const workflow = parseYaml(read('.github/workflows/security-scan.yml')) as { jobs: Record<string, Job> };

describe('.github/workflows/security-scan.yml: the report job writes what the preflight reads', () => {
  const report = workflow.jobs['image-scan-report']!;

  it('runs the report with the gate file, and keeps it as the run’s artifact for 90 days, whatever the report said', () => {
    const step = report.steps.find((s) => s.run?.includes('image-scan.mjs report'))!;
    expect(step.run?.trim()).toBe(`node scripts/image-scan.mjs report image-reports --issue --gate ${GATE_FILE}`);
    const keep = report.steps.find((s) => s.uses?.startsWith('actions/upload-artifact@'))!;
    expect(report.steps.indexOf(keep)).toBeGreaterThan(report.steps.indexOf(step));
    expect(keep.if).toBe('always()');
    expect(keep.with).toEqual({ name: GATE_ARTIFACT, path: GATE_FILE, 'retention-days': 90, 'if-no-files-found': 'error' });
    expect(GATE_ARTIFACT).toBe('image-gate');
    // Report only: the report job's permissions are what they were, and it asks for none to keep the artifact.
    expect(report.permissions).toEqual({ contents: 'read', issues: 'write' });
  });
});

// ------------------------------------- a pull request that changes an image --

describe('a pull request that changes an image has that image scanned (the owner, 2026-12-02)', () => {
  const REAL = repoReader(REPO_ROOT);
  const withFiles = (over: Record<string, string | null>): Repo => ({
    read: (rel) => (Object.hasOwn(over, rel) ? over[rel]! : REAL.read(rel)),
    list: (rel) => REAL.list(rel),
  });
  /** `file` with its image line of `repo` pointed at `ref`, read with the reader the list uses. */
  const repin = (file: string, repo: string, ref: string) => {
    const text = REAL.read(file)!;
    const hit = readImages(text).find((i) => i.repo === repo)!;
    expect(hit, `${file} runs no ${repo}`).toBeDefined();
    const lines = text.split('\n');
    lines[hit.line - 1] = lines[hit.line - 1]!.replace(/image:.*$/, `image: ${ref}`);
    return lines.join('\n');
  };

  it('lists none when nothing an image is made of moved: such a pull request runs as before', () => {
    expect(changedImages(REAL, REAL, ['docs/release.md', 'scripts/image-scan.mjs', 'deploy/compose/managed.env.example'])).toEqual([]);
  });

  it('lists an image whose pin moved, under the name the scan gives it, with its tier and what moved', () => {
    const now = readImages(REAL.read('deploy/compose/managed.yml')!).find((i) => i.repo === 'ghcr.io/twin/gatus')!;
    const head = withFiles({ 'deploy/compose/managed.yml': repin('deploy/compose/managed.yml', 'ghcr.io/twin/gatus', 'ghcr.io/twin/gatus:v99.0.0') });
    const changed = changedImages(head, REAL, ['deploy/compose/managed.yml']);
    expect(changed.map((i) => [i.name, i.tier, i.ref, i.context])).toEqual([['gatus', 'production-public', 'ghcr.io/twin/gatus:v99.0.0', undefined]]);
    expect(changed[0]!.why).toBe(`its pin moved from ${now.ref}`);
  });

  it('lists an image built here whose build context changed, though its name did not, with the Dockerfile its leg builds', () => {
    for (const [file, name] of [
      ['deploy/compose/goaccess/Dockerfile', 'goaccess'],
      ['deploy/compose/pgbouncer/pgbouncer.ini', 'pgbouncer'],
      ['deploy/selfhost/postgres/Dockerfile', 'postgres-selfhost'],
    ] as const) {
      const changed = changedImages(REAL, REAL, [file]);
      expect(changed.map((i) => i.name), file).toEqual([name]);
      const context = file.split('/').slice(0, 3).join('/');
      expect(changed[0]).toMatchObject({ context, dockerfile: `${context}/Dockerfile`, why: `its build context ${context} changed` });
    }
  });

  it("lists Ownpace's image whose Dockerfile changed, built from the repository's root under the name main's :edge is scanned by", () => {
    expect(OWNPACE_IMAGES).toEqual(['api', 'web', 'selfhost', 'worker']);
    for (const image of OWNPACE_IMAGES) {
      const changed = changedImages(REAL, REAL, [`apps/${image}/Dockerfile`]);
      expect(changed).toEqual([
        {
          name: `ownpace-${image}-edge`,
          tier: IMAGE_TIERS[`ownpace-${image}-edge`],
          ref: `localhost/ownpace-${image}:pull-request`,
          where: `apps/${image}/Dockerfile`,
          floating: false,
          context: '.',
          dockerfile: `apps/${image}/Dockerfile`,
          why: `apps/${image}/Dockerfile changed`,
        },
      ]);
    }
    // A change to its sources alone moves no package the scan reads: the advisory gate reads the lockfile.
    expect(changedImages(REAL, REAL, ['apps/web/src/main.tsx', 'pnpm-lock.yaml'])).toEqual([]);
  });

  it('lists an image new to the stacks, and refuses one with no tier, naming it, as the daily list does', () => {
    const www = REAL.read('deploy/compose/www.yml')!;
    const without = www.replace(/^(\s*)image:/m, '$1# image:');
    expect(without).not.toBe(www);
    const added = changedImages(REAL, withFiles({ 'deploy/compose/www.yml': without }), ['deploy/compose/www.yml']);
    expect(added.map((i) => [i.name, i.why])).toEqual([['nginx', 'new to the stacks']]);
    const managed = REAL.read('deploy/compose/managed.yml')!;
    const newcomer = managed.replace(/^ {2}gatus:\n/m, '  newcomer:\n    image: example/newcomer:1.2.3\n  gatus:\n');
    expect(newcomer).not.toBe(managed);
    expect(() => changedImages(withFiles({ 'deploy/compose/managed.yml': newcomer }), REAL, ['deploy/compose/managed.yml'])).toThrow(/newcomer has no tier/);
  });

  it('reads a revision with git, as the list job reads the base the pull request merges into', () => {
    const head = gitReader(REPO_ROOT, 'HEAD');
    expect(head.read('LICENSE')).toBe(read('LICENSE'));
    expect(head.read('no/such/file')).toBeNull();
    const listed = head.list('deploy/compose');
    expect(listed).toContain('managed.yml');
    for (const name of listed) expect(readdirSync(join(REPO_ROOT, 'deploy/compose')), name).toContain(name);
    // The same stacks as the working tree's, at a commit that holds them.
    expect(stackImages(head).map((i) => i.name)).toEqual(stackImages(REAL).map((i) => i.name));
  });

  it('the command lists the images a pull request changes as the matrix and a count, and none between a commit and itself', () => {
    const r = spawnSync(process.execPath, [SCRIPT, 'changed', 'HEAD', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.split('\n').filter(Boolean)).toEqual(['images=[]', 'count=0']);
    expect(r.stderr).toContain('changes no image');
  });
});

describe('.github/workflows/security-scan.yml: a pull request that changes an image', () => {
  const jobs = workflow.jobs as Record<string, Job & { 'runs-on'?: string; outputs?: Record<string, string>; strategy?: { 'fail-fast'?: boolean; matrix?: unknown }; env?: Record<string, string> }>;
  const list = jobs['pr-image-list']!;
  const scan = jobs['pr-image-scan']!;
  const gate = jobs['image-gate']!;

  it('has its three jobs after the image scan’s, which keep their place and their names', () => {
    expect(Object.keys(jobs)).toEqual(['security-scan', 'image-list', 'image-scan', 'image-scan-report', 'pr-image-list', 'pr-image-scan', 'image-gate']);
    expect([list.name, gate.name]).toEqual(['Images this pull request changes', 'image-gate']);
    expect(scan.name).toBe('Image scan of a changed image (${{ matrix.name }})');
  });

  it('runs on a pull request only, scans only when an image changed, and the gate always says so', () => {
    expect(list.if).toBe("github.event_name == 'pull_request'");
    expect(scan.if).toBe("github.event_name == 'pull_request' && needs.pr-image-list.outputs.count != '0'");
    expect(scan.needs).toBe('pr-image-list');
    expect(gate.if).toBe("always() && github.event_name == 'pull_request'");
    expect(gate.needs).toEqual(['pr-image-list', 'pr-image-scan']);
  });

  it('may read the repository and nothing else: a pull request uploads nothing to code scanning', () => {
    expect(list.permissions).toEqual({ contents: 'read' });
    expect(scan.permissions).toEqual({ contents: 'read' });
    expect(gate.permissions).toEqual({});
    const text = JSON.stringify(scan);
    expect(text).not.toContain('upload-sarif');
    expect(text).not.toContain('trivy convert');
  });

  it('lists the images from the merge commit and the base it merges into', () => {
    const checkout = list.steps.find((s) => s.uses?.startsWith('actions/checkout@'))!;
    expect(checkout.with).toEqual({ 'persist-credentials': false, 'fetch-depth': 2 });
    const node = list.steps.find((s) => s.uses?.startsWith('actions/setup-node@'))!;
    expect(node.with).toMatchObject({ 'node-version': '26', 'check-latest': true, 'package-manager-cache': false });
    const run = list.steps.find((s) => s.id === 'changed')!;
    expect(run.run?.trim()).toBe('node scripts/image-scan.mjs changed HEAD^1 HEAD >> "$GITHUB_OUTPUT"');
    expect(list.outputs).toEqual({ images: '${{ steps.changed.outputs.images }}', count: '${{ steps.changed.outputs.count }}' });
  });

  it("scans each as the daily scan does: the platform the stacks run, a build from a checkout under src/, the same Trivy, as JSON", () => {
    expect(scan['runs-on']).toBe("${{ matrix.context && 'ubuntu-24.04-arm' || 'ubuntu-24.04' }}");
    expect(scan.strategy).toEqual({ 'fail-fast': false, matrix: { include: '${{ fromJSON(needs.pr-image-list.outputs.images) }}' } });
    expect(scan.env).toEqual({ TRIVY_PLATFORM: 'linux/arm64', TRIVY_IMAGE_SRC: "${{ matrix.context && 'docker' || 'remote' }}" });
    const checkout = scan.steps.find((s) => s.uses?.startsWith('actions/checkout@'))!;
    expect(checkout.with).toEqual({ 'persist-credentials': false, path: 'src' });
    const build = scan.steps.find((s) => s.id === 'pr_build')!;
    expect(build.if).toBe('matrix.context');
    expect(build.env).toEqual({ CONTEXT: '${{ matrix.context }}', DOCKERFILE: '${{ matrix.dockerfile }}', REF: '${{ matrix.ref }}' });
    expect(build.run).toContain('docker build --pull --platform "$TRIVY_PLATFORM" --file "src/$DOCKERFILE" --tag "$REF" "src/$CONTEXT"');
    expect(build.run, 'a build here pushes nothing').not.toMatch(/--push|docker push|docker login/);
    const [daily, , pr] = stepsUsing(read('.github/workflows/security-scan.yml'), 'aquasecurity/trivy-action');
    expect(pr, 'the pull request’s leg runs no trivy-action').toBeDefined();
    expect(pr!.sha).toBe(daily!.sha);
    expect(pr!.with).toMatchObject({
      version: daily!.with.version,
      'skip-setup-trivy': 'true',
      'scan-type': 'image',
      'image-ref': '${{ matrix.ref }}',
      format: 'json',
      output: 'trivy-image-${{ matrix.name }}.json',
      severity: 'HIGH,CRITICAL',
      scanners: 'vuln',
      'exit-code': '0',
      cache: 'false',
    });
  });

  // 0006 §AF, question 8 (an outside, read-only check of 2026-12-22): read with
  // the pull request's own accept list, an exception the pull request added
  // let its own image pass. A release reads main's list at C; so does the gate.
  it("judges by the base branch's accept list, never the one the pull request brings", () => {
    const base = scan.steps.find((s) => s.uses?.startsWith('actions/checkout@') && s.with?.path === 'base');
    expect(base, 'no checkout of the base branch’s accept list').toBeDefined();
    expect(base!.with).toMatchObject({
      'persist-credentials': false,
      ref: '${{ github.event.pull_request.base.sha }}',
      path: 'base',
      'sparse-checkout': 'scripts/image-scan-accepted.json',
      'sparse-checkout-cone-mode': false,
    });
    const src = scan.steps.find((s) => s.uses?.startsWith('actions/checkout@') && s.with?.path === 'src')!;
    expect(base!.uses).toBe(src.uses);
    const last = scan.steps.at(-1)!;
    expect(scan.steps.indexOf(base!)).toBeLessThan(scan.steps.indexOf(last));
    expect(last.run).toContain('--accepted base/scripts/image-scan-accepted.json');
  });

  it('fails the leg on a finding a release would refuse, by the gate command of the pull request’s own checkout, naming a build or a scan that failed first', () => {
    const last = scan.steps.at(-1)!;
    expect(last.if).toBe('always()');
    expect(last.env).toEqual({
      IMAGE: '${{ toJSON(matrix) }}',
      NAME: '${{ matrix.name }}',
      BUILD_OUTCOME: '${{ steps.pr_build.outcome }}',
      TRIVY_OUTCOME: '${{ steps.pr_trivy.outcome }}',
    });
    expect(last.run).toContain('node src/scripts/image-scan.mjs gate "trivy-image-${NAME}.json"');
    const node = scan.steps.find((s) => s.uses?.startsWith('actions/setup-node@'))!;
    expect(scan.steps.indexOf(node)).toBeLessThan(scan.steps.indexOf(last));
    const dir = mkdtempSync(join(tmpdir(), 'pr-image-gate-'));
    try {
      const bin = join(dir, 'bin');
      const runIt = (env: Record<string, string>) =>
        spawnSync('bash', ['--noprofile', '--norc', '-e', '-c', last.run!.replace('node src/scripts/image-scan.mjs gate', 'echo gate-ran')], {
          cwd: dir,
          encoding: 'utf8',
          env: { PATH: `${bin}:${process.env.PATH}`, IMAGE: '{}', NAME: 'x', BUILD_OUTCOME: 'skipped', TRIVY_OUTCOME: 'success', ...env },
        });
      const ok = runIt({});
      expect(ok.status, ok.stdout + ok.stderr).toBe(0);
      expect(ok.stdout).toContain('gate-ran');
      const built = runIt({ BUILD_OUTCOME: 'failure' });
      expect(built.status).toBe(1);
      expect(built.stdout).toContain("::error::x: the build of the changed image ended 'failure', so there was nothing to scan");
      expect(built.stdout).not.toContain('gate-ran');
      const scanned = runIt({ TRIVY_OUTCOME: 'failure' });
      expect(scanned.status).toBe(1);
      expect(scanned.stdout).toContain("::error::x: the Trivy step ended 'failure'");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('the gate is one check of one name, which the owner may require: green when nothing changed or every leg passed, red otherwise', () => {
    const step = gate.steps.at(-1)!;
    expect(step.env).toEqual({
      LIST: '${{ needs.pr-image-list.result }}',
      COUNT: '${{ needs.pr-image-list.outputs.count }}',
      SCAN: '${{ needs.pr-image-scan.result }}',
    });
    const runIt = (env: Record<string, string>) => spawnSync('bash', ['--noprofile', '--norc', '-e', '-c', step.run!], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', ...env } });
    expect(runIt({ LIST: 'success', COUNT: '0', SCAN: 'skipped' })).toMatchObject({ status: 0 });
    expect(runIt({ LIST: 'success', COUNT: '0', SCAN: 'skipped' }).stdout).toContain('This pull request changes no image');
    expect(runIt({ LIST: 'success', COUNT: '2', SCAN: 'success' })).toMatchObject({ status: 0 });
    for (const [env, why] of [
      [{ LIST: 'success', COUNT: '2', SCAN: 'failure' }, /a changed image has a finding a release would refuse, or its scan did not finish/],
      [{ LIST: 'success', COUNT: '2', SCAN: 'cancelled' }, /a changed image has a finding a release would refuse, or its scan did not finish/],
      [{ LIST: 'success', COUNT: '2', SCAN: 'skipped' }, /a changed image has a finding a release would refuse, or its scan did not finish/],
      [{ LIST: 'failure', COUNT: '', SCAN: 'skipped' }, /The images this pull request changes could not be listed/],
    ] as const) {
      const r = runIt(env);
      expect(r.status, JSON.stringify(env)).toBe(1);
      expect(r.stdout).toMatch(why);
    }
  });
});
