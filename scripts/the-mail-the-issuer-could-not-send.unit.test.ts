// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE MAIL THE ISSUER COULD NOT SEND.
 *
 * Two things on this stack send mail and only one was ever wired.
 *
 * `managed.yml` hands the API `SMTP_HOST` and friends (#551), so an
 * access-request digest reaches Mailpit and a gate asserts it does. The
 * identity provider's mail is its own and never touches the API — the
 * verification link on a new account, an email-change confirmation, a password
 * reset, the invitation to set a first password — and this stack configured no
 * email provider for it AT ALL. Every one of those was composed and dropped.
 *
 * IT FAILS INVISIBLY FROM BOTH ENDS, which is why it needs rules rather than a
 * look. The account is created, the screen says to check your mail, and Mailpit
 * stays empty: indistinguishable from a product whose mail is broken. Nothing
 * in any log says the provider had nowhere to send.
 *
 * ONE RELAY SETTING, NOT TWO. `setup-zitadel.sh` reads the same `SMTP_HOST` /
 * `SMTP_PORT` / `NOTIFY_FROM` the API reads, for the reason `STATUS_URL` is
 * derived rather than configured beside `APP_URL`: two settings that name one
 * relay drift, and the day they disagree half the stack's mail vanishes and the
 * other half does not.
 *
 * AND THE CATCHER IS NOT A PUBLIC READER. Mailpit has no authentication — it is
 * a catcher, and asking it to hold credentials would defeat the point — and
 * what it catches is every verification link and password reset the stack
 * sends. Published on 0.0.0.0 that is an unauthenticated reader of the identity
 * provider's mail. Harmless on a laptop; not harmless once the box has a public
 * name, which is what changed on 2026-08-24.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COMPOSE = join(REPO_ROOT, 'deploy/compose');

/** Shell source with comment-only lines removed — a rule must not forbid its
 *  own explanation, the false positive this repo has now hit seven times. */
function directives(path: string): string {
  return readFileSync(join(COMPOSE, path), 'utf8')
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('\n');
}

/** A string between double quotes, as the shell reads it: a quote inside it has a backslash. */
const QUOTED = '"((?:[^"\\\\]|\\\\.)*)"';

/** The functions of the gate that search the catcher for their first argument. */
const SEARCHERS = ['mail_came', 'mail_to_count'];

/** What a script searches the catcher for: in the search's own address (`direct`), and through those functions. */
function searchTerms(script: string): { readonly direct: readonly string[]; readonly asked: readonly string[] } {
  const all = (pattern: string) => [...script.matchAll(new RegExp(pattern, 'g'))].map((m) => m[1]!);
  const direct = all(`--data-urlencode "query=((?:[^"\\\\]|\\\\.)*)"`);
  const throughAFunction = all(`\\b(?:${SEARCHERS.join('|')}) ${QUOTED}`);
  return { direct, asked: [...direct.filter((term) => term !== '$1'), ...throughAFunction] };
}

/** The clock to the second. */
const THE_CLOCK = /\$\(date -u \+[^)]*%S/;
/** Something this run made at the API, which answers its id. */
const MADE_NOW = /\$\(ek_started /;

/** Whether a term has something in it that no earlier run can have had. */
function isThisRunsOwn(script: string, term: string, seen: readonly string[] = []): boolean {
  if (THE_CLOCK.test(term) || MADE_NOW.test(term)) return true;
  const functions = [...term.matchAll(/\$\((\w+)/g)].flatMap((m) => {
    const body = new RegExp(`^\\s*${m[1]!}\\(\\) \\{(.*)\\}$`, 'm').exec(script);
    return body ? [body[1]!] : [];
  });
  if (functions.some((body) => isThisRunsOwn(script, body, seen))) return true;
  return [...term.matchAll(/\$\{?([A-Za-z_]\w*)/g)].some(([, name]) => {
    if (seen.includes(name!)) return false;
    // Each value it is ever given, but for the empty one it may start with. One that is a constant can be the one it has.
    const values = [
      ...[...script.matchAll(new RegExp(`^\\s*(?:local )?${name}=(.*)$`, 'gm'))].map((m) => m[1]!).filter((v) => v !== '""'),
      ...[...script.matchAll(new RegExp(`^\\s*for ${name} in (.*); do$`, 'gm'))].map((m) => m[1]!),
    ];
    return values.length > 0 && values.every((value) => isThisRunsOwn(script, value, [...seen, name!]));
  });
}

describe('the identity provider is given a way to send mail', () => {
  const setup = directives('setup-zitadel.sh');

  it('configures an email provider at all', () => {
    expect(
      setup,
      'setup-zitadel.sh configures no email provider. The instance composes a\n' +
        'verification link for every new account and drops it, while the screen\n' +
        'still says to check your mail.',
    ).toMatch(/\/admin\/v1\/email\/smtp/);
  });

  it('uses the modern endpoints for CONFIG, where they are implemented', () => {
    /**
     * This rule used to forbid `/admin/v1/smtp` outright, because v4.17.1's
     * proto marks the whole family `deprecated: true`. That was the proto's
     * advice taken as fact, and the reference box disproved it: the modern
     * TEST verb answers HTTP 501 UNIMPLEMENTED while the deprecated one works.
     *
     * So the rule says what is actually true. Configuring — add, search,
     * activate — belongs on `/email`, which IS implemented. The test verb is
     * the single exception, pinned by its own case below with the reason.
     */
    const calls = [...setup.matchAll(/\/admin\/v1\/(email\/smtp|email|smtp)\b[^"']*/g)]
      .map((m) => m[0]);
    expect(calls.length, 'no SMTP endpoint is called at all').toBeGreaterThan(0);
    const legacy = calls.filter((c) => /^\/admin\/v1\/smtp\b/.test(c));
    expect(
      legacy.filter((c) => !c.includes('_test')),
      'a CONFIG verb is on the deprecated /admin/v1/smtp family. Those have\n' +
        'modern equivalents that this version implements; only the test verb\n' +
        'does not.',
    ).toEqual([]);
  });

  it('reads the relay the API already reads, rather than a second setting', () => {
    // A ZITADEL_SMTP_HOST would be a second name for one relay, and the day the
    // two disagree exactly half the stack's mail disappears.
    expect(setup).toMatch(/read_env SMTP_HOST/);
    expect(
      setup,
      'a ZITADEL_-prefixed relay setting was introduced; there must be one relay setting',
    ).not.toMatch(/ZITADEL_SMTP/);
  });

  it('hands the provider the relay credentials the API is handed', () => {
    // The API authenticates with SMTP_USER/SMTP_PASSWORD (managed.yml,
    // notifications.ts). The provider was created with `user: ""` and
    // `password: ""` whatever .env said, so against any relay that wants a
    // login the API's mail went out and every verification link did not.
    expect(setup).toMatch(/read_env SMTP_USER\b/);
    expect(setup).toMatch(/read_env SMTP_PASSWORD\b/);
    expect(
      setup,
      'the email provider is created with an empty user or password, so a relay\n' +
        'that needs a login refuses every mail the identity provider sends.',
    ).not.toMatch(/\b(user|password):\s*""/);
  });

  it('treats an empty SMTP_HOST as off rather than as an error', () => {
    // A deployment that has not chosen a relay is not misconfigured, and a
    // bring-up that refused over it would be inventing a requirement.
    expect(setup).toMatch(/if \[ -z "\$SMTP_RELAY" \]/);
  });

  it('activates the provider, because an inactive one is the same silence', () => {
    expect(setup).toMatch(/_activate/);
    expect(
      setup,
      'nothing asserts the provider ended up ACTIVE. Adding one does not put it\n' +
        'in use, and an inactive provider drops mail exactly as silently as none.',
    ).toMatch(/EMAIL_PROVIDER_ACTIVE/);
  });
});

describe('and a gate proves it actually sends', () => {
  const smoke = directives('smoke-managed.sh');

  it('tests the STORED config, not settings handed to the test call', () => {
    // `/email/smtp/_test` takes a full config in the request body, so it would
    // pass against settings this instance does not use — green about the relay
    // being reachable, silent about whether the issuer will ever send through
    // it. `/email/smtp/{id}/_test` uses what is stored.
    expect(smoke).toMatch(/\/admin\/v1\/smtp\/\$\{smtp_id\}\/_test/);
  });

  it('reads the catcher rather than trusting the test call', () => {
    // Zitadel answers the test before delivery completes, so "HTTP 200" is not
    // "a mail arrived". The proof is the message in Mailpit.
    expect(smoke).toMatch(/messages_count/);
  });

  it('skips rather than fails when no relay is configured', () => {
    expect(smoke).toMatch(/no SMTP_HOST in \.env, so nothing to assert/);
  });

  /**
   * AND IT ASKS ABOUT THIS RUN'S MAIL, IN EVERY SEARCH IT MAKES.
   *
   * A search proves that a mail was sent only if no earlier run can have sent
   * what it finds. The managed gate deliberately runs against a long-lived
   * stack that is never torn down, and Mailpit keeps what it caught. So a term
   * that comes back lets an earlier run's message answer for this one, and the
   * gate goes GREEN exactly when the mail path has broken. For a silence it is
   * the other way round: an old mail turns a quiet night red.
   *
   * `$$` alone comes back, because a pid does. Until 2026-12-30 this read two
   * terms by their names, and the script had ten. One of the others was the id
   * of the organisation that the gate closes. A comment, and a case of
   * `gate-coverage`, said that the id was this run's own. It was the same in
   * every run, so from the second night on the check "the operator was told of
   * the close" could pass on an older mail.
   *
   * Now every search is read, by what it is made of: the clock to the second,
   * or the id that the API gave to something this run made.
   */
  it('searches only for what an earlier run cannot have sent', () => {
    const terms = searchTerms(smoke);
    // Every call of the catcher's search is one of these, or the `$1` of a function whose callers are.
    expect(smoke.match(/\/api\/v1\/search/g)).toHaveLength(terms.direct.length);
    expect(
      terms.direct.filter((term) => term === '$1'),
      'another function searches the catcher: name it in `searchTerms`, so that its callers are read too',
    ).toHaveLength(SEARCHERS.length);
    expect(terms.asked.length, 'the searches moved, and this rule has to find them again').toBeGreaterThanOrEqual(15);
    for (const term of terms.asked) {
      expect(
        isThisRunsOwn(smoke, term),
        `the gate searches Mailpit for "${term}", and nothing in it belongs to this run alone.\n` +
          "Mailpit keeps what earlier runs sent, so an older mail answers for this one's.\n" +
          'Build it from SMOKE_MAIL_RUN, BALANCE_TAG or ORG_RUN.',
      ).toBe(true);
    }
  });

  it('and would have said so of the id that was the same every night, and of a pid', () => {
    const before = [
      'T1="$(printf \'0099%04d-e29b-41d4-a716-44665544%04d\' 1 1)"',
      'knock="smoke-knock-$$@example.invalid"',
      'SMOKE_MAIL_RUN="$(date -u +%Y%m%d%H%M%S)-$$"',
      'DAY="$(date -u +%Y%m%d)"',
      'later="for ${SMOKE_MAIL_RUN}"',
      'sometimes="for ${SMOKE_MAIL_RUN}"',
      'sometimes="for everybody"',
    ].join('\n');
    const own = (term: string) => isThisRunsOwn(before, term);
    expect([own('${T1}'), own('${knock}'), own('a constant'), own('${DAY}'), own('${sometimes}'), own('${nowhere}')]).toEqual(
      Array(6).fill(false),
    );
    expect([own('${SMOKE_MAIL_RUN}'), own('${later}'), own('\\"Moved for ${later}\\"')]).toEqual(Array(3).fill(true));
  });

  /**
   * AND IT LOOKS WHERE THE CATCHER ACTUALLY IS.
   *
   * `MAILPIT_BIND` exists so an operator can reach the catcher over a private
   * mesh without a tunnel every time, and the rule further down keeps its
   * default at loopback. The gate hard-coded `localhost` anyway — so the first
   * time somebody took the documented option, both assertions above started
   * answering "mailpit is not answering" and E2E (managed) #84 went red on a
   * stack whose mail was fine.
   *
   * A DOCUMENTED SETTING THAT BREAKS THE GATE IS A BUG IN THE GATE, and this
   * one pointed the wrong way as well: "the mail path is unproven" reads as
   * the API failing to send, which is the one thing it was not doing.
   *
   * AND THE VALUE COMES OUT OF THE FILE. This script sources no `.env` — it
   * greps it, as the SMTP_HOST line does and says. So `${MAILPIT_PORT:-3127}`
   * was never reading the setting; it was the default wearing a variable's
   * clothes, and it would have missed a moved PORT exactly as it missed the
   * moved BIND. Both keys are covered here so the surviving one is not left as
   * the next instance of this.
   */
  it('derives the catcher address instead of assuming loopback', () => {
    const assignment = /^MAILPIT=.*$/m.exec(smoke);
    expect(assignment, 'the smoke no longer assigns MAILPIT').toBeTruthy();
    expect(
      assignment![0],
      `the gate asks ${assignment![0]} — a hard-coded loopback host.\n\n` +
        'MAILPIT_BIND is a documented setting (#574) and a mesh publish\n' +
        'REPLACES loopback rather than adding to it, so on any stack that uses\n' +
        'it every mail assertion fails and blames the sender. Derive the host\n' +
        'from the bind.',
    ).not.toMatch(/localhost/);
  });

  it('reads the catcher settings from .env, which it does not source', () => {
    for (const key of ['MAILPIT_BIND', 'MAILPIT_PORT']) {
      expect(
        smoke,
        `the smoke reads ${key} as a shell variable. It sources no .env — see\n` +
          'the SMTP_HOST line, which greps the file and says why — so that\n' +
          'expression never sees the operator\'s setting and silently uses its\n' +
          'own default instead.',
      ).not.toMatch(new RegExp(`\\$\\{?${key}[:}\\s]`));
    }
  });
});

describe('and it is proved where the proof is needed', () => {
  const setup = directives('setup-zitadel.sh');

  /**
   * `smoke-managed.sh` asserts the issuer can send, and on a REAL deployment it
   * never runs: `phase_smoke` returns early without `--with-demo`, because the
   * smoke drives the demo tenants. So the check was live on the nightly and
   * dead on every stack anybody actually uses — coverage where it cannot
   * execute, which is the gatus healthcheck's shape exactly. Reported from the
   * reference box on 2026-08-25, where `--only smoke` printed "skipped".
   */
  it('the bring-up itself proves delivery, not only the demo gate', () => {
    expect(
      setup,
      'Only smoke-managed.sh proves the issuer can send, and that script does not\n' +
        'run without --with-demo. A real deployment would configure mail and never\n' +
        'find out whether it works.',
    ).toMatch(/_test/);
    expect(setup).toMatch(/messages_count/);
  });

  it('only sends a test when the relay is the catcher, and the catcher answers', () => {
    // A test send is a REAL email. Against a production relay this would mail
    // somebody on every `--only app`, which a setup script may not do uninvited
    // — and the second condition is what stops a real relay that happens to be
    // named `mailpit` from being mistaken for one.
    expect(setup).toMatch(/\[ "\$SMTP_RELAY" = "mailpit" \] &&/);
    expect(setup).toMatch(/api\/v1\/messages/);
  });

  it('tests on the endpoint the server IMPLEMENTS, not the one it advertises', () => {
    /**
     * Three attempts, on the same three lines, and the third is the one the
     * server actually answers:
     *
     *   /email/{id}/_test        → HTTP 404, that is the activate shape
     *   /email/smtp/{id}/_test   → HTTP 501, code 12 UNIMPLEMENTED
     *   /smtp/{id}/_test         → implemented
     *
     * v4.17.1's proto declares `TestEmailProviderSMTPById` and says to prefer
     * it over the deprecated one. `internal/api/grpc/admin/smtp.go` at that tag
     * implements exactly two test verbs — `TestSMTPConfigById` and
     * `TestSMTPConfig` — and both are on the deprecated paths.
     *
     * DEPRECATED IS NOT ABSENT, AND DECLARED IS NOT IMPLEMENTED. The proto is
     * an interface; only the Go says what exists.
     */
    expect(
      setup,
      'the test send moved off /admin/v1/smtp/{id}/_test. The modern\n' +
        '/email/smtp/{id}/_test is declared in the proto and NOT implemented in\n' +
        'v4.17.1 — it answers 501. Re-check the Go before changing this back.',
    ).toMatch(/\/admin\/v1\/smtp\/\$\{SMTP_ID\}\/_test/);
    // The CONFIG verbs stay modern, because those ARE implemented.
    expect(setup).toMatch(/\/admin\/v1\/email\/smtp\b/);
    expect(setup).toMatch(/\/admin\/v1\/email\/\$\{SMTP_ID\}\/_activate/);
  });

  it('never lets a mail check take down the bring-up', () => {
    // `api` dies on any non-2xx, so an unguarded call here exits the script
    // MID-PHASE — before the app phase has built api and web, which is what
    // phase_app exists to do. A check on the mail channel took down the whole
    // deployment: a healthcheck killing the service it watches. Delivery is
    // REPORTED here and asserted in the smoke, where failing is the job.
    // Bounded by CODE at both ends. The first version ended the slice at the
    // `# ---- letting people in ----` section header, which `directives()`
    // strips — so indexOf returned -1, the slice ran to end of file, and the
    // rule read every `die` in the script. It failed for a reason that had
    // nothing to do with what it guards.
    const from = setup.indexOf('sending one test message');
    // The end anchor is the first line of the NEXT section, and it moved once
    // already: the login-version block (#566) landed between the mail block and
    // the registration policy, and its `die` — which is correct, choosing the
    // login page is this script's job — failed this rule. A window that ends at
    // the next-but-one section reads code it does not guard.
    const to = setup.indexOf('checking which login page');
    expect(from, 'the test-send block moved or was renamed').toBeGreaterThan(-1);
    expect(to, 'the anchor after it moved or was renamed').toBeGreaterThan(from);
    const upTo = setup.slice(from, to);
    expect(
      upTo,
      'the mail verification calls `die`, which aborts phase_app before api and\n' +
        'web are built. Report it here; assert it in smoke-managed.sh.',
    ).not.toMatch(/\bdie\b/);
    expect(upTo, 'the test send is not guarded against a refusal').toMatch(/if ! probe_out=/);
  });

  it('says "configured, not proved" rather than skipping in silence', () => {
    // Two different claims. Reporting the weaker one as the stronger is how a
    // stack ends up trusted for something nobody measured.
    expect(setup).toMatch(/configured, not proved/);
  });
});

describe('the catcher is not readable from the internet', () => {
  const compose = parse(readFileSync(join(COMPOSE, 'managed.yml'), 'utf8')) as {
    services: Record<string, { ports?: string[] }>;
  };

  /**
   * THE RULE IS ABOUT THE DEFAULT, NOT ABOUT LOOPBACK.
   *
   * It said `^127.0.0.1:` and meant "nobody gets this by accident". Those are
   * not the same sentence, and the difference showed up the first time somebody
   * wanted the catcher on their laptop without a tunnel every time (owner,
   * 2026-08-25).
   *
   * A private mesh address is not `0.0.0.0`. On WireGuard — NetBird, Tailscale
   * — the peer address is reachable only by devices holding a key for it, which
   * is an authentication boundary this container does not have to provide
   * itself. Forbidding that outright bought no safety and cost a tunnel.
   *
   * SO THE BIND IS A SETTING WHOSE DEFAULT IS LOOPBACK, and this checks exactly
   * that: an operator has to say a different address out loud, in their own
   * `.env`, and nobody who says nothing is exposed. Both ways of getting it
   * wrong are still refused — `0.0.0.0`, and a variable with no default, which
   * is the same mistake by omission.
   */
  const LOOPBACK_DEFAULT = /^(127\.0\.0\.1|\$\{[A-Z_][A-Z0-9_]*:-127\.0\.0\.1\}):/;

  it('publishes mailpit on loopback unless somebody says otherwise', () => {
    const ports = compose.services.mailpit?.ports ?? [];
    expect(ports.length, 'mailpit publishes no port at all').toBeGreaterThan(0);
    for (const p of ports) {
      expect(
        p,
        `mailpit publishes ${p}. It has no authentication and it holds every\n` +
          'verification link, email-change confirmation and password reset this\n' +
          'stack sends — on a box with a public name that is an account-takeover\n' +
          'primitive, so the DEFAULT has to be loopback and the exception has to\n' +
          'be typed out.\n\n' +
          'Write it as "${MAILPIT_BIND:-127.0.0.1}:…" — a variable WITH the\n' +
          'loopback default. A bare "${MAILPIT_BIND}" exposes every deployment\n' +
          'that never set it.',
      ).toMatch(LOOPBACK_DEFAULT);
      expect(
        p,
        `mailpit publishes ${p}, which is every interface — see above. A private\n` +
          'mesh address (NetBird, Tailscale) is a legitimate value for\n' +
          'MAILPIT_BIND; 0.0.0.0 is not, because "who can route to this box" is\n' +
          'not an authentication boundary.',
      ).not.toMatch(/0\.0\.0\.0|\[::\]/);
    }
  });
});

describe('and it still has what it caught tomorrow', () => {
  const compose = parse(readFileSync(join(COMPOSE, 'managed.yml'), 'utf8')) as {
    services: Record<
      string,
      { environment?: Record<string, string>; volumes?: string[] }
    >;
    volumes?: Record<string, unknown>;
  };
  const mailpit = compose.services.mailpit ?? {};
  const env = mailpit.environment ?? {};

  /**
   * A CATCHER THAT FORGETS IS A CATCHER THAT NEVER CAUGHT.
   *
   * Mailpit holds messages in memory unless it is told otherwise, so the whole
   * store dies with the container — and the container dies for ordinary
   * reasons. Changing `MAILPIT_BIND` recreates it. So does a version bump, and
   * so does `up -d` after almost any edit to `managed.yml`. Somebody halfway
   * through a sign-up when that happens has no route back to the code they
   * were sent, and what they see is a stack whose mail is broken: the same
   * symptom this whole file exists to make impossible, arrived by a different
   * road.
   *
   * IT IS NOT ENOUGH FOR THE SETTING TO BE PRESENT. `MP_DATABASE=/tmp/x.db`
   * reads as persistence and is not: it is a path in the container's own
   * filesystem, which is the thing being thrown away. So the rule follows the
   * path to a mount and refuses one that does not land on a declared volume —
   * because that, not the variable, is what survives.
   */
  it('writes the mail somewhere that outlives the container', () => {
    const db = env.MP_DATABASE;
    expect(
      db,
      'mailpit has no MP_DATABASE, so it keeps every verification link,\n' +
        'email-change confirmation and password reset in memory and loses all\n' +
        'of them the next time the container is recreated — which changing\n' +
        'MAILPIT_BIND does, and so does `up -d` after most edits here.',
    ).toBeTruthy();

    // The expectation above already threw if it was not set.
    const path = db as string;
    // `source:target[:opts]`. An entry with no target is an anonymous volume,
    // which is not a named one and so cannot satisfy this rule — dropping it
    // here means it fails the check below rather than passing it by accident.
    const mounts = (mailpit.volumes ?? []).flatMap((v) => {
      const [source, target] = v.split(':');
      return source && target ? [{ source, target }] : [];
    });
    const onAVolume = mounts.find(
      (m) =>
        (path === m.target ||
          path.startsWith(`${m.target.replace(/\/$/, '')}/`)) &&
        compose.volumes?.[m.source] !== undefined,
    );
    expect(
      onAVolume,
      `mailpit stores its mail at ${path}, which is not inside any volume it\n` +
        `mounts (${mounts.map((m) => m.target).join(', ') || 'it mounts none'}).\n` +
        'That path lives in the container filesystem, so setting MP_DATABASE\n' +
        'bought nothing: the store still dies with the container. Mount a\n' +
        'named volume and put the database inside it.',
    ).toBeTruthy();
  });

  /**
   * AND A STORE THAT PERSISTS IS A STORE THAT GROWS.
   *
   * The cap above was written when this was an in-memory catcher, where an
   * unbounded store costs RAM and a restart clears it. On a volume it costs
   * disk and nothing clears it — which is precisely the shape of the two leaks
   * workplan 0099 was written about. So the two settings are tied together
   * here rather than left to be noticed later: persistence may not arrive
   * without the bound that makes it affordable.
   */
  it('does not let the store grow forever now that it is on a disk', () => {
    if (!env.MP_DATABASE) return;
    expect(
      env.MP_MAX_MESSAGES,
      'mailpit persists to MP_DATABASE with no MP_MAX_MESSAGES, so the store\n' +
        'grows without limit on a disk that nothing prunes. That is the third\n' +
        'disk leak on this box (workplan 0099). Cap it.',
    ).toBeTruthy();
    expect(
      Number(env.MP_MAX_MESSAGES),
      `MP_MAX_MESSAGES is ${env.MP_MAX_MESSAGES}, which is not a positive\n` +
        'number of messages. Mailpit reads it with strconv.Atoi and treats a\n' +
        'failed parse as 0 — unlimited — so a typo here silently removes the\n' +
        'bound rather than failing.',
    ).toBeGreaterThan(0);
  });
});

describe('the relay is spoken to over TLS, and the provider follows .env (workplan 0133 T2)', () => {
  const setup = directives('setup-zitadel.sh');

  /**
   * The script's own settings prologue, from reading SMTP_HOST to the first
   * branch on it, run in bash with `read_env` answering from `env` the way the
   * real one answers from `.env`: a value when set, the default when empty.
   */
  function tlsFor(env: Record<string, string>): string {
    const from = setup.indexOf(`SMTP_RELAY="$(read_env SMTP_HOST '')"`);
    const to = setup.indexOf('if [ -z "$SMTP_RELAY" ]; then');
    expect(from, 'the mail settings are no longer read where they were').toBeGreaterThan(-1);
    expect(to, 'the first branch on SMTP_HOST moved').toBeGreaterThan(from);
    const readEnv = 'read_env() { local v="${!1-}"; [ -n "$v" ] && printf "%s" "$v" || printf "%s" "${2:-}"; }';
    const r = spawnSync('bash', ['-c', `${readEnv}\n${setup.slice(from, to)}\nprintf '%s' "$SMTP_TLS"`], {
      env: { PATH: process.env.PATH ?? '', ...env },
      encoding: 'utf8',
    });
    expect(r.status, `the prologue did not run: ${r.stderr}`).toBe(0);
    return r.stdout;
  }

  /** The single-quoted jq program of the first `jq` call after `anchor`. */
  function jqProgramAfter(anchor: string): string {
    const at = setup.indexOf(anchor);
    expect(at, `"${anchor}" is no longer in setup-zitadel.sh`).toBeGreaterThan(-1);
    const call = setup.indexOf('jq ', at);
    const open = setup.indexOf("'", call);
    const close = setup.indexOf("'", open + 1);
    expect(close, 'no quoted jq program').toBeGreaterThan(open);
    return setup.slice(open + 1, close);
  }

  function jq(program: string, input: string, args: string[]): string {
    const r = spawnSync('jq', [...args, program], { input, encoding: 'utf8' });
    expect(r.error, `jq did not run: ${String(r.error)}`).toBeUndefined();
    expect(r.status, `jq failed: ${r.stderr}`).toBe(0);
    return r.stdout.trim();
  }

  /** A provider search answer: this stack's two, a stranger's, and an HTTP one. */
  const SEARCH = JSON.stringify({
    result: [
      { id: 'old', state: 'EMAIL_PROVIDER_INACTIVE', description: 'ownpace-managed', smtp: { host: 'old-relay.test:587' } },
      { id: 'used', state: 'EMAIL_PROVIDER_ACTIVE', description: 'ownpace-managed', smtp: { host: 'relay.test:587' } },
      { id: 'theirs', state: 'EMAIL_PROVIDER_ACTIVE', description: 'someone-else', smtp: { host: 'relay.test:587' } },
      { id: 'hook', state: 'EMAIL_PROVIDER_INACTIVE', description: 'ownpace-managed', http: { endpoint: 'https://hook.test' } },
    ],
  });

  it('never speaks to a relay that is not the catcher without TLS', () => {
    // The example leaves SMTP_SECURE empty for 587, the usual relay port, and
    // Zitadel with TLS off never tries STARTTLS: the relay's login went out in
    // the clear, or the identity provider's mail failed while the API's arrived.
    for (const secure of ['', 'false', 'true']) {
      expect(tlsFor({ SMTP_HOST: 'smtp.relay.test', SMTP_PORT: '587', SMTP_SECURE: secure }), `SMTP_SECURE='${secure}'`).toBe(
        'true',
      );
    }
    expect(tlsFor({ SMTP_HOST: 'smtp.relay.test', SMTP_PORT: '465', SMTP_SECURE: 'true' })).toBe('true');
    // The catcher speaks plain SMTP on 1025, and is the only one that does.
    expect(tlsFor({ SMTP_HOST: 'mailpit', SMTP_PORT: '1025' })).toBe('false');
  });

  it('updates the provider it made instead of calling it configured', () => {
    expect(
      setup,
      'a provider this stack made is reported as "already configured" and left as it\n' +
        'was, so a changed relay login, sender or TLS never reaches it.',
    ).not.toMatch(/already configured/);
    expect(setup).toMatch(/api PUT "\/admin\/v1\/email\/smtp\/\$\{SMTP_ID\}"/);
  });

  it("finds that provider by the stack's name, not by the relay's address", () => {
    const mine = jq(jqProgramAfter('MINE="$(jq'), SEARCH, ['-c', '--arg', 'd', 'ownpace-managed']);
    expect(JSON.parse(mine).map((p: { id: string }) => p.id)).toEqual(['old', 'used']);
    // The active one of the two, whatever order the answer lists them in.
    const chosen = jqProgramAfter('SMTP_ID="$(jq');
    expect(jq(chosen, mine, ['-r'])).toBe('used');
    expect(jq(chosen, JSON.stringify([...JSON.parse(mine)].reverse()), ['-r'])).toBe('used');
    // None active: the first is updated, and the activation below turns it on.
    expect(jq(chosen, JSON.stringify([{ id: 'only', state: 'EMAIL_PROVIDER_INACTIVE' }]), ['-r'])).toBe('only');
    expect(jq(chosen, '[]', ['-r'])).toBe('');
    // And the other one is named for removal.
    const others = jqProgramAfter("another provider carries this stack's name");
    expect(jq(others, mine, ['-r', '--arg', 'id', 'used'])).toBe('old at old-relay.test:587');
  });

  it('sends the password only when one is set, and never fails the bring-up over it', () => {
    const update = jqProgramAfter('api PUT "/admin/v1/email/smtp/${SMTP_ID}"');
    const args = (pw: string) => [
      '-nc',
      '--arg', 'from', 'noreply@ownpace.test',
      '--arg', 'name', 'Ownpace',
      '--arg', 'host', 'relay.test:587',
      '--argjson', 'tls', 'true',
      '--arg', 'user', 'mailer',
      '--arg', 'pw', pw,
      '--arg', 'stack', 'ownpace-managed',
    ];
    const withPassword = JSON.parse(jq(update, '', args('not-a-real-password')));
    expect(withPassword).toMatchObject({ host: 'relay.test:587', tls: true, user: 'mailer', description: 'ownpace-managed' });
    expect(withPassword.password).toBe('not-a-real-password');
    // A password cannot be read back, and an update without one keeps it.
    expect(JSON.parse(jq(update, '', args('')))).not.toHaveProperty('password');
    // Refused, it is reported and the bring-up goes on, as the test send does.
    expect(setup).toMatch(/if ! update_out="\$\( \( api PUT/);
  });

  it("the guide's steps say the identity provider takes the same login, and what applies it", () => {
    // Item 4. The steps a person follows to move to a relay named the API and
    // the tasks only, and the guide said the script took TLS from SMTP_SECURE.
    const guide = readFileSync(join(REPO_ROOT, 'docs/managed-bring-up.md'), 'utf8');
    const steps = guide.split('**For real delivery**')[1]?.split(/\n\n(?!- )/)[0] ?? '';
    expect(steps, 'the "For real delivery" steps are gone from the guide').not.toBe('');
    expect(steps).toMatch(/identity provider takes the same/);
    expect(steps).toMatch(/SMTP_USER/);
    expect(steps).toMatch(/bootstrap-managed\.sh --only app/);
    const reads = guide.match(/`setup-zitadel\.sh` configures it\s+from the same ([^.]*)/)?.[1] ?? '';
    expect(reads).toMatch(/SMTP_HOST/);
    expect(reads, 'the guide says the script reads SMTP_SECURE, which it no longer does').not.toMatch(
      /SMTP_SECURE/,
    );
  });
});
