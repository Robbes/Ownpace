// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * What the managed gate actually asks the running stack for.
 *
 * ## The question that produced this file
 *
 * "Does the gate cover all the relevant paths?" — and the answer, found by
 * grepping both gates, was that four route families the product ships, sells
 * and renders screens for had never once been requested from a live stack:
 *
 *   /api/shared-addresses   the Pattern D list runbook
 *   /api/permissions        who can see what, and what happens to it
 *   /api/billing            usage, and the invoices built from it
 *   /api/ready              the readiness probe added precisely to be asked
 *
 * plus offboarding — `close` and `reopen` on a tenant, the path that starts and
 * stops somebody's erasure clock, shipped with integration tests and nothing
 * that ever ran it against RLS and a real row.
 *
 * ## And the drift guard, because a list of what is covered goes stale
 *
 * The same shape as `MOUNTS` (0096), the `pull_request` filters (0097), the
 * pre-flight env list (0098) and the bring-up service list (0099): a
 * hand-maintained list nobody updates. So the set of route families is DERIVED
 * from `index.ts`, and every one of them must either be requested by the smoke
 * or carry a written reason for not being. Adding a route family without
 * deciding which fails here.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (path: string): string => readFileSync(REPO + path, 'utf8');

const smoke = read('deploy/compose/smoke-managed.sh');
const index = read('apps/api/src/index.ts');

/**
 * One block of the operator section, ending where the NEXT one begins.
 *
 * Slicing to the operator take-back instead looks equivalent and is not: these
 * blocks are siblings under one `if`, so the last slice quietly grows to
 * swallow whatever is added after it. Not hypothetical — the boundary block
 * landing behind the decline block turned an anchored-sweep assertion red on
 * somebody else's correctly anchored sweep, and a test that goes red for a
 * reason its message does not describe is worse than one that never ran.
 */
const operatorBlock = (marker: string): string => {
  // The BANNER, not the words. A bare `indexOf` on the title finds the
  // sentence in the block's own prose 895 characters earlier, which was
  // harmless while every slice ran to the take-back and stopped being harmless
  // the moment one of them ended at the next banner instead.
  const banner = `# ---------- ${marker}`;
  const at = smoke.indexOf(banner);
  if (at < 0) return '';
  const revoked = smoke.indexOf('DELETE FROM platform_operator WHERE user_id', at);
  const next = smoke.indexOf('# ---------- ', at + banner.length);
  return smoke.slice(at, next > -1 && next < revoked ? next : revoked);
};

/**
 * Route families the smoke deliberately does NOT ask for, and why. A reason is
 * required: "not covered" with no sentence beside it is how a gap becomes
 * permanent by nobody noticing it.
 */
const NOT_ASKED: Record<string, string> = {
  '/api/access-requests':
    'granting one sends a real email to a real address. Covered by ' +
    'access-requests.integration.test.ts, which does not.',
  '/api/gifts':
    'a gift becomes an access request, which the gate does not grant for the ' +
    'reason above. Covered by routes/gifts.unit.test.ts and ' +
    'a-gift-turned-into-a-request.unit.test.ts, against a real database.',
  '/api/scope-manifest':
    'a static description of the scopes each provider needs. Nothing about it ' +
    'can be true on a laptop and false on the machine.',
  '/api/setup':
    'the first-run path. A stack this gate can talk to is past it by ' +
    'definition, so asking would prove the opposite of what it looks like.',
  '/api/connections':
    'every connection this gate uses is written by the demo seed, encrypted ' +
    'with the stack\'s own key. Exercising the route means writing credentials ' +
    'from a script, and hard rule 3 says no.',
  '/api/decisions':
    'needs a drift decision to exist, which needs a source that produced one. ' +
    'Manufacturing it would test the fixture.',
  '/api/billing/webhooks':
    'a payment provider\'s signed callback. Forging one proves the signature ' +
    'check can be fooled, which is worse than no coverage.',
  '/api/grant':
    'the migrator\'s consent flow. Reaching it needs a link issued for a ' +
    'person whose migration reads a Google account, through a source ' +
    'connection carrying a real Google client id and secret, written from a ' +
    'script — hard rule 3 says no — and the flow it starts ends at Google\'s ' +
    'own consent screen, which no gate can press. Covered by ' +
    'routes/grant.unit.test.ts, which runs the whole flow against a real ' +
    'database with only Google\'s token endpoint replaced. The gate asks it ' +
    'once, for a refusal only: a person\'s progress token at the grant ' +
    'address is refused on its purpose, which starts no consent (the ' +
    'progress-link section; a-link-the-gate-asked-of-a-migration.unit.test.ts). ' +
    'Since alpha.21 (workplan 0174 T8) it also asks the password page end to ' +
    'end, which needs no consent screen: a person\'s own passwords typed on ' +
    'their link against the demo Stalwart and Nextcloud, the lock, and the ' +
    'passwords in no log (a-password-link-the-gate-types.unit.test.ts). The ' +
    'sign-in half stays as above.',
  '/api/problem-reports':
    'sending one opens a real ticket on the owner\'s helpdesk, or, without one, ' +
    'mails the support mailbox. A stack this gate talks to has no helpdesk, and ' +
    'its mail goes to Mailpit, so there the mail path is ON and a report sent ' +
    'would be caught. Not sent yet: one report read back from Mailpit would ' +
    'prove the Reply-To and the attachment over a real SMTP hop, which no unit ' +
    'guard reaches. Covered meanwhile by a-report-that-reaches-a-person.unit.' +
    'test.ts, which drives the route with the helpdesk faked at fetch, and by ' +
    'a-report-that-reaches-support-by-mail.unit.test.ts, with the relay faked ' +
    'at its transport and nodemailer rendering the message.',
  '/api/unreadable-answers':
    'a page\'s report of an answer it could not read (workplan 0145). Asking it ' +
    'writes a web.answer_unreadable error into the log the owner reads to find ' +
    'real ones, every night, for a failure that never happened, and an error ' +
    'that is always there teaches its reader to skip it. Covered by ' +
    'routes/an-answer-a-page-could-not-read.unit.test.ts (kept under the ' +
    'reference, fields of another shape dropped, sign-in, the hour\'s thirty) ' +
    'and by apps/selfhost\'s a-log-the-appliance-serves.unit.test.ts, which ' +
    'sends one to a real appliance and finds it on its /log.',
};

describe('every route family is either asked for or accounted for', () => {
  // `m[1]` is `string | undefined` to the compiler and never undefined in
  // fact — the group is not optional. Filtered rather than asserted, because a
  // pattern that stops matching should shrink this list and trip the vacuity
  // guard below, not throw somewhere unrelated.
  const mounted = [...index.matchAll(/app\.use\(\s*'(\/api[^']*)'/g)]
    .map((m) => m[1])
    .filter((p): p is string => p !== undefined);

  it('read the real files', () => {
    // Vacuity guard: an empty mount list makes every case below pass.
    expect(mounted.length).toBeGreaterThan(8);
    expect(smoke.length).toBeGreaterThan(2000);
  });

  it('leaves no route family undecided', () => {
    const undecided = mounted.filter(
      (prefix) => !smoke.includes(prefix) && !(prefix in NOT_ASKED),
    );
    expect(
      undecided,
      'mounted in index.ts, never asked for by the gate, and no reason written down',
    ).toEqual([]);
  });

  it('does not carry reasons for families that no longer exist', () => {
    // The other direction of the same drift: a route family gets removed and
    // its excuse outlives it, so the list slowly stops describing anything.
    const stale = Object.keys(NOT_ASKED).filter((prefix) => !mounted.includes(prefix));
    expect(stale, 'excused in this file but not mounted anywhere').toEqual([]);
  });

  it('asks for the five that had never been asked for', () => {
    for (const path of [
      '/api/ready',
      '/api/shared-addresses',
      '/api/shared-addresses/runbook',
      '/api/permissions/report',
      '/api/billing/usage',
      '/api/billing/invoices',
    ]) {
      expect(smoke, `${path} is not requested anywhere in the smoke`).toContain(path);
    }
  });
});

describe('the reports are asserted, not merely fetched', () => {
  const reports = smoke.slice(smoke.indexOf('note "reports nothing had ever opened"'));

  it('fails on a 200 that carries the wrong shape', () => {
    // The failure mode this replaces is a check that greps for HTTP 200 and
    // calls it coverage. `serverFault` answers 500, but a route that quietly
    // stopped returning a key answers 200 with the key missing.
    expect(reports).toMatch(/\[ -z "\$value" \] \|\| \[ "\$value" = "null" \]/);
    expect(reports).toContain('fail_at');
  });

  it('checks markdown for a HEADING, not for a length', () => {
    // An error page is also several hundred bytes, and `serverFault` renders
    // JSON that would sail past a size check.
    expect(reports).toContain('## Before you start');
    expect(reports).toContain('# Who can see what, and what happens to it');
    expect(reports, 'a length check would pass an error page').not.toMatch(
      /\$\{#body\} -(gt|ge)/,
    );
  });

  it('pins the one answer that may only be `up`', () => {
    // A count of 0 addresses is a true answer and must pass. A database that
    // is down is not, and the same helper cannot treat them alike.
    expect(reports).toMatch(/report_json "readiness \(database\)".*'\.database' up/);
  });

  it('does not pin the sign-in half, which has a known cause reported elsewhere', () => {
    // ZITADEL_EXTERNALDOMAIN is still `localhost` on the runner; the identity
    // section says so precisely. Reporting the same outage twice makes the
    // second report noise, and noise is what gets muted.
    expect(reports).not.toMatch(/'\.signIn' up/);
  });
});

describe('offboarding is exercised where it can be undone', () => {
  const closing = smoke.slice(
    smoke.indexOf('note "closing a tenant, and changing your mind"'),
    smoke.indexOf('# Clean up after itself'),
  );

  it('runs on the throwaway tenant, not on a demo one', () => {
    // T1 is the tenant the invitation section creates, accepts (so the subject
    // is an active owner, which requireRole('owner') wants) and deletes a few
    // lines later. Closing a demo tenant would quiesce the migrations the rest
    // of this gate depends on.
    expect(closing).toContain('/api/tenants/${T1}/close');
    expect(closing).toContain('/api/tenants/${T1}/reopen');
    expect(closing, 'never the tenants the gate itself measures').not.toContain(
      '$APPLY_TENANT/close',
    );
  });

  it('asserts the closure ROW, not the response', () => {
    // A 200 describing a closure nothing recorded is the exact shape of green
    // this script exists to catch — and the closure row is what the purge job
    // actually reads.
    expect(closing).toMatch(/SELECT count\(\*\) FROM tenant_closure/);
  });

  it('checks the erasure window is a window', () => {
    // purge_after before closed_at would erase immediately, which is the one
    // way this path becomes quietly destructive (ADR-0024, hard rule 2).
    expect(closing).toContain('purge_after > closed_at');
  });

  it('reads back what every member is shown, against what the close promised, and again after the reopen', () => {
    // Both the line at the top of every page and the owner's own screen live on
    // this one read (0144 T8): on a real stack it runs as `app_user`, under row
    // security, which no unit test of the page can show.
    expect(closing.match(/http GET "\$API\/api\/tenants\/\$\{T1\}\/closure"/g)).toHaveLength(2);
    expect(closing).toContain('"$read_back" = "$promised"');
  });

  it('looks for the two mails about the close: the operator’s, and its own owner’s', () => {
    // Two steps of the erasure are the operator's by hand, so a close nobody
    // told them of leaves an account and an address behind (0144 T8). And its
    // own people can undo it while it is not erased yet (0189 T22). That each
    // search finds this run's mail and no earlier one's is
    // `the-mail-the-issuer-could-not-send`'s, and what the sections then say
    // `a-mail-an-earlier-night-answered-for`'s.
    const mail = smoke.slice(smoke.indexOf('# AND OF THE CLOSE ABOVE'));
    expect(mail).toContain('mail_came "${T1}" "closed by its owner"');
    expect(mail).toContain('mail_came "\\"${T1_NAME}\\"" "is (closed|gesloten)$" "${INV_EMAIL}"');
  });

  it('checks that reopening STOPS the clock', () => {
    // A reopen that leaves the row behind is a tenant that gets erased on
    // schedule having been reopened — the failure nobody sees until the date.
    expect(closing).toMatch(/closure rows after reopen/);
    expect(closing).toMatch(/erasure clock is still running/);
  });
});

describe('the decision the operator role exists for', () => {
  /**
   * Before this, the gate proved an operator could hold a session and READ the
   * tenant list. Nothing pressed grant.
   *
   * That is not a small gap. Granting is the only path by which this product
   * acquires a customer — three writes in one transaction, a tenant, an owner
   * invitation and the request marked granted — and a stack that cannot do it
   * cannot be sold to anybody. It was covered against PGlite and against
   * Testcontainers, and never once against the real stack, through PgBouncer,
   * with a subject a real issuer minted. Every one of those seams is exactly
   * where this system's defects have actually lived.
   */
  const block = operatorBlock('THE QUEUE THEY CAME FOR');

  it('found the block, so the rest of this file is not vacuous', () => {
    expect(block.length).toBeGreaterThan(500);
  });

  it('reads the queue THROUGH the route, not out of the database', () => {
    // The row being there proves the knock. Only the route proves the decision
    // surface — `operator_may_read` answering a connection that has no tenant.
    expect(block).toMatch(/http GET "\$API\/api\/access-requests" "\$OP_TOKEN"/);
    expect(block, 'the queue is read but its answer is never used').toContain('req_id');
  });

  it('presses grant, and reads what it created out of the DATABASE', () => {
    // A route that answered 201 and wrote nothing would satisfy every check
    // that only reads the reply.
    expect(block).toMatch(/access-requests\/\$\{req_id\}\/grant/);
    expect(block).toContain('FROM tenant WHERE id');
    expect(block).toContain('FROM tenant_member WHERE tenant_id');
    expect(block).toContain("state = 'granted'");
  });

  it('expects an INVITATION, not a member', () => {
    // The person has no subject until they sign in, so the owner row is a
    // `pending:` placeholder that `claimInvitations` replaces on arrival.
    // Asserting `active` here would demand somebody who has not been asked yet
    // — and would have hidden the support deep-link defect of 2026-08-31,
    // which was precisely that these rows are not accounts.
    expect(block).toContain("status = 'invited'");
    expect(block).toContain("user_id LIKE 'pending:%'");
    expect(block, 'a granted owner is not active until they arrive').not.toContain("status = 'active'");
  });

  it('asserts the three writes TOGETHER, because they are one fact', () => {
    // A tenant nobody asked for, or a request pointing at an organisation that
    // does not exist, are both worse than a failure. One comparison, so a
    // partial transaction cannot pass two lines out of three.
    expect(block).toContain('1/1/1');
  });

  it('asks the duplicate knock both ways, which pull against each other', () => {
    // The answer must be identical — a public endpoint that distinguishes a
    // known address from a new one is an enumeration oracle — and the row
    // count must not be. A check on either alone passes the bug.
    expect(block).toMatch(/\[ "\$gk2" = "\$gk" \]/);
    expect(block).toContain("state = 'open'");
    expect(block).toMatch(/open_rows.*=.*"1"|"\$open_rows" = "1"/);
  });

  it('runs while the operator is appointed, and before the appointment is taken back', () => {
    // `platform_operator` is inserted over the owner connection and removed in
    // the same block. A grant attempted outside that window answers 404 —
    // invisible and absent being the same answer — which would look like a
    // broken route rather than a test in the wrong place.
    const appointed = smoke.indexOf('INSERT INTO platform_operator');
    const queue = smoke.indexOf('THE QUEUE THEY CAME FOR');
    const revoked = smoke.indexOf("DELETE FROM platform_operator WHERE user_id");
    expect(appointed).toBeLessThan(queue);
    expect(queue).toBeLessThan(revoked);
  });
});

describe('the second organisation it refuses', () => {
  /**
   * An account has one organisation (2026-12-23). A grant to an address that
   * has one makes an organisation its person cannot open, and closes the first
   * to them as well, so the route refuses it. Until that day it refused only an
   * owner, and named a field that went ahead anyway: the gate asserted that
   * the field worked.
   *
   * The integration tests prove the refusal against PostgreSQL. The gate asks
   * the deployed API, where the refusal reads through `support_tenant_members`,
   * a view whose entire protection is one EXISTS against `platform_operator`,
   * on a transaction scoped to a tenant that does not exist yet.
   */
  const block = smoke.slice(
    smoke.indexOf('AND THE SECOND ORGANISATION IT REFUSES'),
    smoke.indexOf('FINDING A PERSON, AND THE LOG THAT SAYS YOU DID'),
  );

  it('found the block', () => {
    expect(block.length).toBeGreaterThan(500);
  });

  it('asks AFTER a decision, which the index allows, not while one is open', () => {
    // Migration 0020 forbids two OPEN requests per address and says nothing
    // about a second ask after a decision — 0002 was right about that one.
    // Knocking again before the grant would be refused by the index and this
    // whole block would test the wrong rule.
    const grant = smoke.indexOf('granting created an organisation');
    const third = smoke.indexOf('gk3=');
    expect(grant).toBeGreaterThan(-1);
    expect(third, 'the second ask happens before the first is granted').toBeGreaterThan(grant);
  });

  it('requires the 409 to be THIS one and to NAME the organisation, not merely to refuse', () => {
    // A bare "already in one" sends an operator off to go and look, and a 409
    // is also what a request that was already decided answers.
    expect(block).toContain('"$refusal" = "already_in_an_organisation"');
    expect(block, 'the refusal is accepted without checking it names anything').toContain('[ -n "$named" ]');
  });

  it('asks again with the field that used to go ahead anyway', () => {
    // It locked people out of both organisations. A client that still sends it
    // must get the same answer as one that does not.
    expect(block).toMatch(/for also in '\{\}' '\{"alsoCreateSecondOrganisation":true\}'/);
    expect(block, 'the field is named, and never sent').toContain('--argjson also "$also"');
  });

  it('proves the refusal PROVISIONED NOTHING while refusing', () => {
    // The check runs before the insert precisely so nothing half-happens. A
    // refusal that had already created the tenant would be worse than none,
    // and a status-code assertion alone cannot tell those apart.
    expect(block).toContain('before');
    expect(block).toContain('during');
    expect(block).toContain('the refusal provisioned nothing');
  });

  it('does not take two counts it could not read for a count that stood still', () => {
    // `q` answers '?' when psql could not run, and '?' equals '?'.
    expect(block).toContain('[ "$during" = "$before" ] && [ "$before" != "?" ]');
  });

  it('makes the second one by its own hand, for the search after it, and only after the refusals', () => {
    // Somebody may have two from before that day, and the search below is how
    // an operator sees it. Named so that the take-back removes it.
    const byHand = block.indexOf("INSERT INTO tenant (id, name, status) VALUES ('${second_tenant}', '${GRANT_ORG} 2'");
    expect(byHand).toBeGreaterThan(-1);
    expect(byHand, 'a second organisation that is there before the refusals are counted').toBeGreaterThan(
      block.indexOf('the refusal provisioned nothing'),
    );
  });
});

describe('finding a person, and the log that says you did', () => {
  /**
   * `GET /api/support/people` crosses every organisation at once — the one
   * read on this surface not scoped to a tenant the operator already chose,
   * and so the widest question this product can be asked.
   *
   * Which makes the accountability half load-bearing rather than decorative.
   * A regression in `support_read` is invisible by construction: the screen
   * still works, the operator still sees the person, and the only thing
   * missing is the record that they looked. Nothing anywhere checked the row
   * appears.
   */
  const block = smoke.slice(
    smoke.indexOf('FINDING A PERSON, AND THE LOG THAT SAYS YOU DID'),
    smoke.indexOf('TAKE IT BACK. Requests first'),
  );

  it('found the block', () => {
    expect(block.length).toBeGreaterThan(500);
  });

  it('asks about the person this run created, not about the seed', () => {
    // Not the demo seed: the address is one this block chose, so the answer
    // comes from rows that did not exist a minute earlier — the part a fixture
    // cannot prove.
    expect(block).toContain('q=${GRANT_EMAIL}');
  });

  it('requires EVERY organisation this run created, not a count', () => {
    // MEASURED, not reasoned: this first asserted `matches = 1` and E2E
    // (managed) #104 answered `matches=2`. The block above deliberately makes
    // a SECOND organisation for the same address, so the person is invited to
    // two by then, and the test was wrong about the product rather than the
    // other way round.
    //
    // Asking for both is stronger than asking for a number: a search that
    // returned one of them would be failing at the only job this route has,
    // and this does not go red when the block above changes how many it makes.
    expect(block).toContain('in_first');
    expect(block).toContain('in_second');
    expect(block).toContain('"$in_first" = "1"');
    expect(block).toContain('"$in_second" = "1"');
    expect(block, 'a bare count would drift with the block above it').not.toContain('"$found" = "1"');
  });

  it('checks the floor, because a blank box is not a question', () => {
    expect(block).toContain('q=a');
    expect(block).toContain('a one-character search is refused');
  });

  it('reads the LOG, with the query and the count, not just view_name', () => {
    // `view_name` alone cannot tell an operator who searched one address from
    // one who listed everybody. Keeping the query is the whole point of 0019,
    // and a check that ignored it would pass a route that logged neither.
    expect(block).toContain("view_name = 'people'");
    expect(block).toContain('query = ');
    // Against what CAME BACK, not against a constant. The column records what
    // the operator actually saw, so comparing it to the answer is the
    // assertion — and it catches a route that logs a fixed number, which a
    // hardcoded expectation here could not.
    expect(block).toContain('result_count = ${found}');
    expect(block, 'a constant would pass a route that logs a constant').not.toMatch(
      /result_count = \d/,
    );
  });

  it('treats opening a person as its own read', () => {
    // A different view_name, scoped to the tenant: "searched for an address"
    // and "opened that account" are different things to anybody reading the
    // log afterwards.
    expect(block).toContain('/opened');
    expect(block).toContain("view_name = 'person'");
    expect(block).toContain('"$code" = "204"');
  });

  it('does NOT sweep support_read, and says why', () => {
    // A gate that erased its own audit trail would be demonstrating the
    // failure the table exists to catch. The rows outlive the tenant because
    // `tenant_id` carries no foreign key (migration 0009), so the take-back
    // cannot be blocked by them either.
    expect(block, 'the gate deletes its own audit rows').not.toMatch(/DELETE FROM support_read/);
    expect(block).toContain('NOTHING SWEEPS support_read, DELIBERATELY');
  });
});

describe('the other decision, and the mail that does or does not go', () => {
  /**
   * Granting is the decision this product is FOR; declining is the one an
   * operator makes far more often. The front door is public and rate-limited
   * but still public, so junk reaches the queue and most of what arrives is
   * answered no.
   *
   * It also carries the only outward-facing act on this surface. A grant's
   * mail is a courtesy to somebody who asked; a decline's goes to an address a
   * stranger typed, and mailing a forged one means mailing an uninvolved
   * person. Which is why `notify` exists, why the client sends it explicitly,
   * and why `skipped` and `off` are different words: one is a choice a human
   * made, the other is a deployment that cannot send and hands them a manual
   * step. Collapsing them would tell an operator to go and email somebody they
   * deliberately ignored.
   */
  const block = operatorBlock('THE OTHER DECISION, AND THE MAIL THAT DOES OR DOES NOT GO');

  it('found the block', () => {
    expect(block.length).toBeGreaterThan(500);
  });

  it('asks for BOTH halves, which are different decisions', () => {
    expect(block).toContain('decline_one "$DECLINE_LOUD" true');
    expect(block).toContain('decline_one "$DECLINE_QUIET" false');
  });

  it('distinguishes `sent` from `skipped`, and does not accept `off`', () => {
    // `off` and `failed` both mean nobody was told, and both mean the operator
    // is now the only person who can tell them — a different problem from a
    // refusal, and not something this gate may pass over.
    expect(block).toContain('"$d_notified" = "sent"');
    expect(block).toContain('"$qd_notified" = "skipped"');
    expect(block, 'a deployment that cannot send would pass').not.toMatch(/d_notified" = "off"/);
  });

  it('proves the quiet one by the CATCHER, not by the API\'s own word', () => {
    // The API saying `skipped` is exactly what a silently broken send would
    // also say. The only honest evidence is that no mail arrived.
    expect(block).toContain('qd_seen');
    expect(block).toContain('"${qd_seen:-1}" = "0"');
  });

  it('counts mail by RECIPIENT, never by mention', () => {
    // MEASURED, not reasoned. This block first counted `messages_count` for a
    // search on the applicant's address, and E2E (managed) #105 answered
    //
    //     declining quietly: ... notified=skipped, ..., mail in catcher=1
    //
    // with nothing having been sent to that person at all. Mailpit's search
    // matches anything that MENTIONS the address, and the knock mail to the
    // operator names the applicant — correctly, it is how they know who wrote.
    // So the count was reading the product working.
    //
    // A mention count cannot answer either half: the negative goes red on a
    // mail nobody sent, and the positive would go green on the operator's copy
    // of a refusal that never left.
    const code = block
      .split('\n')
      .filter((line) => !line.trimStart().startsWith('#'))
      .join('\n');
    expect(code).toContain('mail_to_count()');
    expect(code).toContain('.To[]?.Address');
    expect(code, 'a mention count is back — #105 is repeatable').not.toContain('messages_count');
  });

  it('asks the negative only once a mail has actually landed', () => {
    // "Nobody was mailed" passes on a stack whose SMTP pipe is dead, and that
    // is the failure this whole block would be least likely to notice. The
    // quiet decline therefore goes FIRST and its answer is read LAST, with the
    // loud one's delivery in between as the positive control: a wrongly sent
    // quiet mail had strictly longer to arrive than the one that did.
    const quiet = block.indexOf('decline_one "$DECLINE_QUIET" false');
    const loudLanded = block.indexOf('mail_to_count "$DECLINE_LOUD"');
    const negative = block.indexOf('qd_seen="$(mail_to_count');
    expect(quiet, 'the quiet decline is gone').toBeGreaterThan(-1);
    expect(loudLanded, 'nothing waits for the loud mail any more').toBeGreaterThan(quiet);
    expect(negative, 'the negative is read before its control').toBeGreaterThan(loudLanded);
  });

  it('checks the loud one reached the APPLICANT, not the operator channel', () => {
    // The knock mail goes to NOTIFY_TO and must never reach the person; this
    // one is the opposite. The two are easy to wire the wrong way round, and
    // each wrong way is a different disclosure.
    expect(block).toContain('the refusal was addressed to the applicant');
    expect(block).toContain('.To[]?.Address');
  });

  it('reads the state from the DATABASE, not from the reply', () => {
    // A route that answered 200 and left the row open would satisfy every
    // status assertion here.
    expect(block).toContain('SELECT state FROM access_request');
    expect(block).toContain('"$d_state" = "declined"');
  });

  it('takes its requests back, and declining creates no tenant to take back', () => {
    expect(block).toMatch(/DELETE FROM access_request WHERE email LIKE 'smoke-decline-/);
    expect(block).toContain('d_left');
    expect(block, 'a residue count that cannot fail the run').toMatch(/d_left[\s\S]{0,200}fail_at/);
    // Declining provisions nothing, so there is deliberately no tenant sweep
    // here — a DELETE FROM tenant in this block would be reaching for
    // something it never created.
    expect(block).not.toMatch(/DELETE FROM tenant/);
  });
});

describe('the same buttons, pressed by somebody who is not an operator', () => {
  /**
   * Every other block in this file is a positive: an operator presses, the
   * product answers, the gate reads the answer. The property all of them rest
   * on is the negative — and the support views make it a single point of
   * failure on purpose.
   *
   * They bypass row security, because an operator has no tenant and a view
   * honouring the tenant policy would be useless to them. So there is no
   * second net: one `EXISTS (SELECT 1 FROM platform_operator WHERE user_id =
   * app.current_user)` per view is the whole boundary. Drop it, re-create a
   * view without it, or own it wrongly, and every customer's metadata is
   * served to anybody who can sign in — with every positive above still green.
   *
   * `support-views.unit.test.ts` proves this against PGlite. What it cannot
   * prove is that THE DEPLOYMENT matches the fixture, which is the only thing
   * this block is for.
   */
  const block = operatorBlock('THE SAME BUTTONS, PRESSED BY SOMEBODY WHO IS NOT AN OPERATOR');

  it('found the block', () => {
    expect(block.length).toBeGreaterThan(500);
  });

  it('asks with a MEMBER of the organisation, not a stranger', () => {
    // The strongest available instrument, and the choice is the test. A
    // support route that quietly fell back to tenant scope answers 200 to a
    // member — and a gate that only ever asked about organisations the caller
    // has nothing to do with would call that a boundary holding.
    expect(block).toContain('$API/api/support/tenants/${APPLY_TENANT}" "$TOK_R"');
    expect(block).toContain('FROM tenant_member');
    expect(block).toContain('$b_member" = "1"');
    expect(block).toContain('$b_isop" = "0"');
  });

  it('refuses to draw any conclusion when the instrument is wrong', () => {
    // Every refusal below reads as a pass if the caller were an operator with
    // no membership: 404 everywhere, nothing written. So the precondition
    // gates the body rather than merely reporting beside it.
    const asked = [
      ...block.matchAll(/if \[ "\$b_isop" = "0" \] && \[ "\$b_member" = "1" \]; then/g),
    ];
    // Twice: once to say what it found, once to decide whether to go on. One
    // occurrence means the precondition is a print statement.
    expect(asked, 'the precondition is reported and then not acted on').toHaveLength(2);
    const body = block.indexOf('gen_random_uuid()');
    expect(body, 'the body runs whatever the precondition said').toBeGreaterThan(asked[1]!.index!);
  });

  it('puts a positive control in front of the refusals', () => {
    // A 404 proves nothing if the route answers 404 to everybody. A mis-typed
    // path, a dropped view, a stack that never wired this surface at all would
    // each read as a boundary holding.
    const control = block.indexOf('"$OP_TOKEN")');
    const refusal = block.indexOf('"$TOK_R")');
    expect(control, 'nothing establishes the route works at all').toBeGreaterThan(-1);
    expect(refusal, 'the refusal is measured before its control').toBeGreaterThan(control);
  });

  it('compares the two refusals, not just their status codes', () => {
    // The route's own comment promises a non-operator cannot tell whether an
    // id exists. That promise is kept by two answers being indistinguishable,
    // which is a comparison — a pair of 404s says nothing about the bodies.
    expect(block).toContain('gen_random_uuid()');
    expect(block, 'an invented id nobody proved was invented').toContain('FROM tenant WHERE id =');
    expect(block).toMatch(/\[ "\$b_real_body" = "\$b_fake_body" \]/);
  });

  it('proves the audit log was not written, not merely that the route said no', () => {
    // `/opened` exists to write a row, and it is asked here about a membership
    // that genuinely exists. A route that recorded first and checked afterwards
    // would leave a row claiming a non-operator read somebody's account — and
    // the 404 in the reply would look exactly the same.
    expect(block).toContain('b_reads_before');
    expect(block).toContain('b_reads_after');
    expect(block).toMatch(/\[ "\$b_reads_after" = "\$b_reads_before" \]/);
  });

  it('asks the queue while there is something in it', () => {
    // "No rows" and "no such row" are the same answer to somebody who cannot
    // see any. The knock therefore comes first, and the operator's own count
    // is read at the same moment as the refusal.
    const knock = block.indexOf('POST "${API}/api/access-requests"');
    const theirs = block.indexOf('b_sees="$(queue_len "$TOK_R")"');
    expect(knock, 'nothing is knocked, so an empty queue would pass').toBeGreaterThan(-1);
    expect(theirs).toBeGreaterThan(knock);
    expect(block, 'the operator is not asked, so an empty queue still passes').toMatch(
      /\[ "\$b_op_sees" -ge 1 \]/,
    );
  });

  it('reads the refused decision back out of the DATABASE', () => {
    // The one failure a reply cannot show. A decline that went through and
    // then answered 404 tells an applicant no, in the name of somebody who was
    // never given that button — and the status code would be the expected one.
    expect(block).toContain('/decline" "$TOK_R"');
    expect(block).toContain('SELECT state FROM access_request');
    expect(block).toMatch(/\[ "\$b_after" = "open" \]/);
  });
});

describe('the decision that was already made', () => {
  /**
   * Two operators on the same queue, or one who clicked twice on a slow
   * connection. Both routes check `state != 'open'` inside the transaction
   * that would otherwise write — the only place the check means anything —
   * and both answer 409.
   *
   * The status code is the least of it. Granting twice makes a second
   * organisation with one person owning both; declining twice mails somebody a
   * refusal they have already read; granting something declined turns a no
   * into an organisation. And a decision is a RECORD, not a state:
   * `decided_by`, `decided_at` and `decision_note` say who said it and why. A
   * second press that quietly re-stamped them would write the first operator
   * out of the queue's history while the state stayed exactly right.
   */
  const block = operatorBlock('THE DECISION THAT WAS ALREADY MADE');

  it('found the block', () => {
    expect(block.length).toBeGreaterThan(500);
  });

  it('presses both buttons on a decided row, in both directions', () => {
    // Four presses, not two. A route that guarded only its own repeat would
    // pass a test that only pressed the same button twice.
    expect(block).toMatch(/\$\{dn_id\}\/decline/);
    expect(block).toMatch(/\$\{dn_id\}\/grant/);
    expect(block).toMatch(/\$\{dy_id\}\/grant/);
    expect(block).toMatch(/\$\{dy_id\}\/decline/);
  });

  it('proves the RECORD did not move, not only the state', () => {
    // Read before and compared after, as one string. Asserting the state alone
    // passes a second press that re-stamps who decided it — the state was
    // already right, and stays right.
    expect(block).toContain('dn_was');
    expect(block).toContain('dn_now');
    expect(block).toContain('decided_by');
    expect(block).toContain('decision_note');
    expect(block).toContain('decided_at');
    expect(block).toMatch(/\[ "\$dn_now" = "\$dn_was" \]/);
  });

  it('counts the second mail rather than trusting the 409', () => {
    // The 409 says the route refused. It does not say the mailer was never
    // reached — and being told twice that you were refused is the part the
    // applicant experiences.
    expect(block).toContain('mail_to_count "$DECIDED_NO"');
    expect(block).toMatch(/\[ "\$dn_mail2" = "\$dn_mail" \]/);
    expect(block).toMatch(/\[ "\$dy_mail2" = "\$dy_mail" \]/);
  });

  it('waits for the FIRST mail, so the second one\'s absence means something', () => {
    // Same shape as the decline block: a "no further mail" assertion passes on
    // a dead pipe unless a mail demonstrably went through the same pipe first.
    const firstWait = block.indexOf('mail_to_count "$DECIDED_NO"');
    const secondRead = block.indexOf('dn_mail2="$(mail_to_count');
    expect(firstWait).toBeGreaterThan(-1);
    expect(secondRead, 'the second count is read before the first has landed').toBeGreaterThan(
      firstWait,
    );
    expect(block, 'nothing waits for the first mail at all').toMatch(
      /for _ in \$\(seq 1 20\); do[\s\S]{0,200}mail_to_count "\$DECIDED_NO"/,
    );
  });

  it('proves no organisation appeared behind the refused grant', () => {
    // The 409 the route gives here names exactly this: "either create a second
    // organisation or lose the first". Counting is what checks it.
    expect(block).toContain('dn_tenants_before');
    expect(block).toContain('dn_tenants_after');
    expect(block).toMatch(/\[ "\$dn_tenants_after" = "\$dn_tenants_before" \]/);
  });

  it('proves the granted organisation SURVIVED the refused decline', () => {
    // The opposite failure, and the worse one: a decline that landed on a
    // granted request leaves an organisation with nobody as its owner, or
    // tells somebody their access was refused after they were let in.
    expect(block).toContain('dy_still');
    expect(block).toMatch(/role = 'owner' AND status = 'invited'/);
    expect(block).toMatch(/\[ "\$dy_still" = "1\/1" \]/);
    expect(block).toMatch(/\[ "\$dy_state" = "granted" \]/);
  });

  it('names its dependency on the decline block instead of assuming it', () => {
    // `mail_to_count` is defined in a sibling block. A missing function in
    // bash is an empty answer, and an empty answer is exactly what this block
    // would read as "no second mail was sent" — the failure direction that
    // passes.
    expect(block).toContain('declare -F mail_to_count');
    expect(block, 'a missing helper that cannot fail the run').toMatch(
      /declare -F mail_to_count[\s\S]{0,200}fail_at/,
    );
  });
});

describe('how far an operator can walk, and what the log says at each step', () => {
  /**
   * Three levels, and deliberately no fourth: organisations, one organisation
   * with its sections, one migration with its domains — and it stops, because
   * a screen that lists ITEMS is a screen that shows subject lines. That is
   * the metadata boundary, and it is the kind of promise that erodes one
   * convenient field at a time.
   *
   * Each level writes a `support_read` row, and the row is the point. This
   * surface bypasses tenant row security, so the log is the only record of
   * what somebody with that power actually looked at — and two details in it
   * are invisible from the screen either way: the list records a NULL tenant
   * because there is no organisation to name, and a 404 records nothing at
   * all, because an id guessed wrong is not a read of anybody's data.
   */
  const block = operatorBlock('HOW FAR AN OPERATOR CAN WALK, AND WHAT THE LOG SAYS AT EACH STEP');

  it('found the block', () => {
    expect(block.length).toBeGreaterThan(500);
  });

  it('walks all three levels, and the screen that is not about a customer', () => {
    expect(block).toContain('$API/api/support/tenants" "$OP_TOKEN"');
    expect(block).toContain('$API/api/support/tenants/${APPLY_TENANT}" "$OP_TOKEN"');
    expect(block).toContain('$API/api/support/migrations/${APPLY_MAPPING}" "$OP_TOKEN"');
    expect(block).toContain('$API/api/support/retained-invoices" "$OP_TOKEN"');
  });

  it('counts the log as a DELTA, never as a total', () => {
    // The boundary block above already reads one organisation as its control,
    // so a total of 1 was never the right expectation — and pinning one breaks
    // the moment any other block looks at anything.
    expect(block).toContain('delta_ok()');
    expect(block).toMatch(/\[ "\$\(\( \$2 - \$1 \)\)" = "1" \]/);
    expect(block, 'a total, which another block reading anything would break').not.toMatch(
      /reads_of [a-z_]+ [^\n]*\)" = "1"/,
    );
  });

  it('pins the NULL tenant on the two screens that have none', () => {
    // A list read attributed to one organisation is a read in that customer's
    // history that never happened.
    expect(block).toContain("reads_of tenants 'tenant_id IS NULL'");
    expect(block).toContain("reads_of retained_invoices 'tenant_id IS NULL'");
  });

  it('proves a 404 writes nothing', () => {
    expect(block).toContain('gen_random_uuid()');
    expect(block).toMatch(/\[ "\$l2_miss_after" = "\$l2_miss_before" \]/);
    expect(block).toMatch(/\[ "\$\{l2_miss%% \*\}" = "404" \]/);
  });

  it('asks for every section by presence, not by length', () => {
    // An empty connections list is a true answer for an organisation with
    // none. A MISSING key is a screen with a hole in it, and a length check
    // cannot tell those apart.
    expect(block).toMatch(/map\(\. != null\) \| all/);
    expect(block).toContain('.tenant, .connections, .migrations, .invoices, .members, .usage');
  });

  it('proves there is no fourth level by SHAPE, which cannot go vacuous', () => {
    // MEASURED. This first looked for a plaintext `natural_key` and E2E
    // (managed) #109 answered `key=''` — the ledger writes `naturalKey: ''`
    // and keeps only the hash, so there is no plaintext item identifier stored
    // to leak. A better fact than the one the check was reaching for, and it
    // left the check with nothing to compare against.
    //
    // The shape is the version that cannot be satisfied by accident: a fourth
    // level has to introduce a key to hold it.
    expect(block).toContain("jq -r 'keys | join(\",\")'");
    expect(block).toMatch(/\[ "\$l4_top" = "domains,migration" \]/);
    expect(block).toContain('natural_key_hash');
    expect(block).toContain('source_ref');
    expect(block).toMatch(/\[ "\$l4_named" = "0" \]/);
  });

  it('also looks for a needle that actually exists in this schema', () => {
    // The hash IS what identifies an item here. And an empty needle would
    // match everything, so a short one fails the run rather than passing it —
    // which is exactly how #109 reported the emptiness instead of hiding it.
    expect(block).toContain('SELECT natural_key_hash FROM item');
    expect(block).toMatch(/case "\$l3_body" in\s*\n\s*\*"\$l4_key"\*\)/);
    expect(block, 'an empty key would match every answer').toMatch(
      /\[ \$\{#l4_key\} -lt 8 \][\s\S]{0,400}fail_at/,
    );
  });

  it('reads the log for the migration against the migration\'s OWN organisation', () => {
    // The route takes only a mapping id and reads the tenant back from the
    // view. There is no path for an operator to name who a read is attributed
    // to, and this is where that would show up if one appeared.
    expect(block).toContain('reads_of migration "tenant_id = \'${APPLY_TENANT}\'"');
  });
});

describe('an operator holds one organisation on the running stack (0143 T2d)', () => {
  /**
   * The rule is proved against a database of the tests' own; what the gate adds
   * is that the DEPLOYED roles and policies agree with it. Four people matter
   * at once: who presses, who reads it, who may not press it, and the other
   * organisation, for which nothing may change.
   */
  const block = operatorBlock('THE SAME HOLD, ON ONE ORGANISATION');
  const HOLD = '$API/api/support/tenants/${VERIFY_TENANT}/hold"';

  it('found the block', () => {
    expect(block.length).toBeGreaterThan(500);
  });

  it('a member presses it first and is refused, and the database says that nothing was written', () => {
    const members = block.indexOf(`http POST "${HOLD} "$VERIFY_TOKEN"`);
    const operators = block.indexOf(`http POST "${HOLD} "$OP_TOKEN"`);
    expect(members, 'nobody without the appointment tries it').toBeGreaterThan(-1);
    expect(operators, 'a hold already open would explain the refusal').toBeGreaterThan(members);
    const between = block.slice(members, operators);
    expect(between).toContain('oh_n="$(oh_open)"');
    expect(between).toMatch(/\[ "\$\{oh%% \*\}" = "404" \] && \[ "\$oh_n" = "0" \]/);
  });

  it("reads the operator's sentence as the member does, and reads the other organisation as not held", () => {
    expect(block).toContain('$API/api/tenants/${VERIFY_TENANT}/hold" "$VERIFY_TOKEN"');
    expect(block).toContain('$API/api/tenants/${APPLY_TENANT}/hold" "$APPLY_TOKEN"');
    expect(block.match(/\[ "\$oh_msg" = "\$OH_SAID" \]/g), 'the banner and the refused press both say it').toHaveLength(2);
    expect(block).toMatch(/\[ "\$oh_other_held" = "false" \]/);
  });

  it('presses *Sync now* while it is held, and only then', () => {
    const pressed = block.indexOf('$API/api/migrations/${VERIFY_MAPPING}/sync" "$VERIFY_TOKEN"');
    const held = block.indexOf(`http POST "${HOLD} "$OP_TOKEN"`);
    const lifted = block.indexOf(`http DELETE "${HOLD} "$OP_TOKEN"`);
    expect(pressed, 'nothing is started while it is held').toBeGreaterThan(held);
    expect(lifted, 'the hold is not lifted in the block that began it').toBeGreaterThan(pressed);
    expect(block.slice(pressed, lifted)).toContain('[ "$oh_code" = "organisation_held" ]');
  });

  it('reads the row that was kept and both audit rows, by this operator', () => {
    const lifted = block.slice(block.indexOf(`http DELETE "${HOLD} "$OP_TOKEN"`));
    expect(lifted).toContain("started_by = '${OP_SUBJECT}' AND ended_by = '${OP_SUBJECT}'");
    expect(lifted).toContain('oh_audit tenant.held');
    expect(lifted).toContain('oh_audit tenant.hold_lifted');
    expect(lifted).toMatch(/\[ "\$oh_kept" = "1" \] && \[ "\$oh_a1" = "1" \] && \[ "\$oh_a2" = "1" \]/);
  });

  it("a hold a dead run left is lifted before the first sync, and only the demo's own", () => {
    const backstop = smoke.indexOf("UPDATE organisation_hold SET ended_at = now(), ended_by = 'smoke backstop'");
    expect(backstop).toBeGreaterThan(-1);
    expect(smoke.indexOf('\nsync_and_wait "$VERIFY_TENANT"'), 'the first sync would meet it').toBeGreaterThan(backstop);
    const statement = smoke.slice(backstop, smoke.indexOf('>/dev/null', backstop));
    expect(statement, "a person's hold on another organisation is not this gate's to lift").toContain(
      "WHERE tenant_id = '${VERIFY_TENANT}' AND ended_at IS NULL",
    );
    expect(smoke.match(/UPDATE organisation_hold/g)).toHaveLength(1);
  });
});

describe('and when the appointment ends, so does the session', () => {
  /**
   * Being an operator is a row in a table, not a claim in a token — a
   * deliberate choice (0093 T6), and this is the moment it exists for. An
   * appointment can be ended, and the person who ended it needs that to be
   * true NOW: not when a token expires an hour later, not when a cache turns
   * over.
   *
   * Anything that read the flag once and kept it — a memoised
   * `isPlatformOperator`, a per-connection GUC set at sign-in, a view
   * materialised anywhere — would keep serving every customer's metadata to
   * somebody whose access was revoked, silently. A unit test with a fresh
   * fixture per case cannot even ask this: there is no "before" for the
   * caching to survive.
   */
  const banner = '# ---------- AND WHEN THE APPOINTMENT ENDS';
  const block = (() => {
    const at = smoke.indexOf(banner);
    if (at < 0) return '';
    const next = smoke.indexOf('# ---------- ', at + banner.length);
    return smoke.slice(at, next > -1 ? next : smoke.length);
  })();

  it('found the block', () => {
    expect(block.length).toBeGreaterThan(500);
  });

  it('runs AFTER the row is deleted, which is the entire question', () => {
    const revoked = smoke.indexOf('DELETE FROM platform_operator WHERE user_id');
    const at = smoke.indexOf(banner);
    expect(revoked, 'the take-back is gone').toBeGreaterThan(-1);
    expect(at, 'asked while the appointment still stood').toBeGreaterThan(revoked);
  });

  it('reuses the SAME token rather than signing in again', () => {
    // A fresh token would test the sign-in path. The point is the one that was
    // already minted and is still valid: nothing about it changed.
    expect(block).not.toContain('sign_in_as');
    expect(block).toContain('"$OP_TOKEN"');
  });

  it('proves the session is still alive before reading anything into the silence', () => {
    // Four refusals in a row prove nothing if the token simply stopped
    // working: an expired bearer produces the same shape of silence. `/api/me`
    // answers 200 for anybody signed in, so the 200 says the session lives and
    // `operator=false` says the one thing that changed is the row.
    const control = block.indexOf('$API/api/me');
    const refusal = block.indexOf('$API/api/support/tenants"');
    expect(control, 'nothing establishes the token still works').toBeGreaterThan(-1);
    expect(refusal, 'the refusals are read before their control').toBeGreaterThan(control);
    expect(block).toMatch(/\[ "\$rv_flag" = "false" \]/);
  });

  it('asks for the same things that answered a moment ago', () => {
    // Not a route nobody used: this exact organisation was read through this
    // exact token by the three-levels block above.
    expect(block).toContain('$API/api/support/tenants/${APPLY_TENANT}');
    expect(block).toMatch(/\[ "\$\{rv_one%% \*\}" = "404" \]/);
    expect(block).toMatch(/\[ "\$rv_seen" = "0" \]/);
    expect(block).toMatch(/\[ "\$rv_q_seen" = "0" \]/);
  });

  it('proves a revoked read is not logged as an operator read either', () => {
    expect(block).toContain('rv_reads_before');
    expect(block).toMatch(/\[ "\$rv_reads_after" = "\$rv_reads_before" \]/);
  });

  it('fails rather than skipping when the take-back did not happen', () => {
    // The block is meaningless if the row is still there, and "meaningless"
    // must not read as "passed".
    expect(block).toMatch(/if \[ "\$left" = "0" \]; then/);
    expect(block).toMatch(/was not taken back[\s\S]{0,200}fail_at/);
  });
});
