// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The consent flow's load-bearing constraints (workplan 0089 T1), each one
 * pinned because each one is the kind that rots silently: the state is
 * single-use and expiring, offline access cannot be forgotten off the URL,
 * a narrower grant refuses with the difference NAMED, and the result page
 * hands a token to exactly one origin — never `*`.
 */

import { createHash } from 'node:crypto';
import { describe, it, expect, vi } from 'vitest';
import { GOOGLE_SCOPES_ASKED_BY_DOMAIN } from '@openmig/orchestration/account-qualification';
import {
  CONSENT_STATE_TTL_MS,
  ConsentFlowStore,
  GOOGLE_SOURCE_DOMAIN,
  GOOGLE_SOURCE_SCOPES,
  callbackPageHeaders,
  consentResultPage,
  consentUrl,
  exchangeCode,
  grantResultPage,
  rawIpCallbackRefusal,
  recordedPermission,
  unreachableCallbackRefusal,
} from './google-consent.ts';
import { SIGNED_IN_ACCOUNT_SCOPES } from './signed-in-account.ts';

const PENDING = {
  clientId: 'cid',
  clientSecret: 'shh',
  scope: GOOGLE_SOURCE_SCOPES['google-contacts'],
  redirectUri: 'https://api.example.nl/api/migrations/google/callback',
};

describe('the state: signed, single-use, expiring', () => {
  it('round-trips once and EXACTLY once — the second take finds nothing', () => {
    const store = new ConsentFlowStore();
    const state = store.begin(PENDING);
    expect(store.take(state)?.clientSecret).toBe('shh');
    expect(store.take(state)).toBeUndefined();
  });

  it('refuses a forged or reshaped state without revealing which check failed', () => {
    const store = new ConsentFlowStore();
    const state = store.begin(PENDING);
    const [id] = state.split('.');
    expect(store.take(`${id}.AAAA`)).toBeUndefined();
    expect(store.take(id!)).toBeUndefined();
    expect(store.take('')).toBeUndefined();
    expect(store.take('not-a-state')).toBeUndefined();
    // The tampering attempts must not have consumed the real one… but the
    // bare-id take shares the id, so single-use bookkeeping already removed
    // it — which is the SAFE failure: tampering burns the flow, never
    // completes it.
  });

  it('expires after its ten minutes, even when never used', () => {
    let now = 1_000_000;
    const store = new ConsentFlowStore(() => now);
    const state = store.begin(PENDING);
    now += CONSENT_STATE_TTL_MS + 1;
    expect(store.take(state)).toBeUndefined();
  });
});

describe('the consent URL: what must never be forgotten', () => {
  it('carries access_type=offline, prompt=consent, the one scope, and the state', () => {
    const url = new URL(
      consentUrl({ clientId: 'cid', scope: PENDING.scope, redirectUri: PENDING.redirectUri, state: 's.x' }),
    );
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toBe('consent');
    expect(url.searchParams.get('scope')).toBe(PENDING.scope);
    expect(url.searchParams.get('state')).toBe('s.x');
    expect(url.searchParams.get('response_type')).toBe('code');
  });

  it('never carries a client secret — the URL is the one place it must not be', () => {
    const url = consentUrl({
      clientId: 'cid',
      scope: PENDING.scope,
      redirectUri: PENDING.redirectUri,
      state: 's.x',
    });
    expect(url).not.toContain('secret');
  });

  it('asks ADDITIVELY, which a narrow ask cannot do without (0106 T1b)', () => {
    // Google replaces a grant with exactly what the newest consent asked for.
    // Without this parameter, somebody who has consented to mail and then
    // consents to calendar ends up holding calendar ONLY — a working mail
    // connection silently losing its scope at the moment a second domain was
    // added. Asking narrowly is only safe alongside asking additively, so
    // this belongs with `domainsToScopes`, not after it.
    const url = new URL(
      consentUrl({
        clientId: 'cid',
        scope: PENDING.scope,
        redirectUri: PENDING.redirectUri,
        state: 's.x',
      }),
    );
    expect(url.searchParams.get('include_granted_scopes')).toBe('true');
  });

  it('offers the named account first when given one, and names nobody otherwise (0108 T8 (b))', () => {
    const base = { clientId: 'cid', scope: PENDING.scope, redirectUri: PENDING.redirectUri, state: 's.x' };
    const hinted = new URL(consentUrl({ ...base, loginHint: 'someone@example.org' }));
    expect(hinted.searchParams.get('login_hint')).toBe('someone@example.org');
    // The owner's own consent names nobody: they pick their own account.
    expect(new URL(consentUrl(base)).searchParams.has('login_hint')).toBe(false);
  });
});

describe('one scope table, not two (0106 T1b)', () => {
  it('every source type asks for ITS OWN domain, not a neighbour\'s', () => {
    // The collapse this replaced had four scope strings written out here and
    // four more written out in `account-qualification.ts`, which reads the
    // same scopes back out of a token response. Two copies disagree in
    // exactly one way — the product asks for one scope and then judges the
    // resulting grant against another — and the symptom is a connection that
    // consents successfully and then qualifies as `no`.
    //
    // So this asserts the mapping domain by domain, against the same
    // authority the qualification reads. A wrong wire here (gmail → the
    // calendar scope) is red, where a second literal table would just be
    // quietly different.
    for (const [source, domain] of Object.entries(GOOGLE_SOURCE_DOMAIN)) {
      expect(GOOGLE_SOURCE_SCOPES[source as keyof typeof GOOGLE_SOURCE_SCOPES]).toBe(
        GOOGLE_SCOPES_ASKED_BY_DOMAIN[domain],
      );
    }
  });

  it('asks Drive READ-ONLY, the whole reason the two fields are separate', () => {
    expect(GOOGLE_SOURCE_SCOPES['google-drive']).toBe(
      'https://www.googleapis.com/auth/drive.readonly',
    );
  });

  it('covers every source type — a fifth one cannot arrive unmapped', () => {
    expect(Object.keys(GOOGLE_SOURCE_DOMAIN).sort()).toEqual(
      Object.keys(GOOGLE_SOURCE_SCOPES).sort(),
    );
  });
});

describe('the exchange: granted is read, never assumed', () => {
  const exchange = (json: unknown, ok = true, status = 200) =>
    exchangeCode(
      {
        code: 'the-code',
        clientId: 'cid',
        clientSecret: 'shh',
        redirectUri: PENDING.redirectUri,
        askedScope: PENDING.scope,
      },
      vi.fn(async () =>
        new Response(JSON.stringify(json), { status: ok ? status : 400 }),
      ) as unknown as typeof fetch,
    );

  it('hands back the refresh token when the grant covers the ask', async () => {
    const r = await exchange({ refresh_token: 'rt', scope: PENDING.scope });
    // No `openid` asked, no ID token answered: nobody is vouched for, which is
    // the owner's own consent, where nobody needs to be.
    expect(r).toEqual({ ok: true, refreshToken: 'rt', grantedScopes: [PENDING.scope], signedInAs: null });
  });

  it("says who signed in, from Google's ID token for THIS application (0108 T8 (b))", async () => {
    const idToken = (claims: Record<string, unknown>) =>
      ['{}', JSON.stringify(claims)].map((p) => Buffer.from(p).toString('base64url')).join('.') + '.sig';
    const claims = {
      iss: 'https://accounts.google.com',
      aud: 'cid',
      email: 'someone@example.org',
      email_verified: true,
    };
    const mine = await exchange({ refresh_token: 'rt', scope: PENDING.scope, id_token: idToken(claims) });
    expect(mine.ok && mine.signedInAs).toBe('someone@example.org');
    // Issued to another application: it vouches for nobody here.
    const theirs = await exchange({
      refresh_token: 'rt',
      scope: PENDING.scope,
      id_token: idToken({ ...claims, aud: 'another-client' }),
    });
    expect(theirs.ok).toBe(true);
    expect(theirs.ok && theirs.signedInAs).toBeNull();
  });

  it('does not judge the two who-signed-in scopes by how Google enumerates them; the ID token is their proof', async () => {
    const asked = `${PENDING.scope} openid https://www.googleapis.com/auth/userinfo.email`;
    const r = await exchangeCode(
      { code: 'c', clientId: 'cid', clientSecret: 'shh', redirectUri: PENDING.redirectUri, askedScope: asked },
      vi.fn(async () =>
        new Response(JSON.stringify({ refresh_token: 'rt', scope: PENDING.scope })),
      ) as unknown as typeof fetch,
    );
    expect(r.ok).toBe(true);
    // …while the data scope beside them is still judged.
    const short = await exchangeCode(
      { code: 'c', clientId: 'cid', clientSecret: 'shh', redirectUri: PENDING.redirectUri, askedScope: asked },
      vi.fn(async () =>
        new Response(JSON.stringify({ refresh_token: 'rt', scope: 'openid' })),
      ) as unknown as typeof fetch,
    );
    expect(short.ok).toBe(false);
    if (!short.ok) expect(short.reason).toContain(`missing ${PENDING.scope}.`);
  });

  it('a NARROWER grant refuses with the missing scope named — never stores a token that fails later', async () => {
    const r = await exchange({ refresh_token: 'rt', scope: 'https://www.googleapis.com/auth/userinfo.email' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toContain(PENDING.scope);
      expect(r.reason).toContain('granted less than was asked');
      expect(r.code).toBe('scope_missing');
    }
  });

  it('judges a MULTI-scope ask scope by scope — four asked and four granted is not "missing all four"', async () => {
    // 2026-09-02, the owner's first consent with every domain ticked: Google
    // granted all four, and the exchange refused with the whole space-joined
    // ask named as missing — it had looked for the joined string as one
    // scope. The ask is one scope per domain; each is judged on its own.
    const four =
      'https://mail.google.com/ https://www.googleapis.com/auth/calendar ' +
      'https://www.googleapis.com/auth/carddav https://www.googleapis.com/auth/drive.readonly';
    const grantedAll =
      'https://mail.google.com/ https://www.googleapis.com/auth/carddav ' +
      'https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/userinfo.email ' +
      'openid https://www.googleapis.com/auth/drive.readonly';
    const ask = (scope: string) =>
      exchangeCode(
        { code: 'c', clientId: 'cid', clientSecret: 'shh', redirectUri: PENDING.redirectUri, askedScope: four },
        vi.fn(async () => new Response(JSON.stringify({ refresh_token: 'rt', scope }))) as unknown as typeof fetch,
      );
    const all = await ask(grantedAll);
    expect(all.ok).toBe(true);
    if (all.ok) expect(all.grantedScopes).toContain('https://www.googleapis.com/auth/drive.readonly');

    // …and a grant short of ONE names exactly that one, not the ones granted.
    const short = await ask(grantedAll.replace('https://www.googleapis.com/auth/carddav ', ''));
    expect(short.ok).toBe(false);
    if (!short.ok) {
      expect(short.reason).toContain('missing https://www.googleapis.com/auth/carddav.');
      expect(short.reason).not.toContain('missing https://mail.google.com/');
    }
  });

  it('the broader Drive scope satisfies the read-only ask — over-receiving is reported, not refused', async () => {
    const r = await exchangeCode(
      {
        code: 'c',
        clientId: 'cid',
        clientSecret: 'shh',
        redirectUri: PENDING.redirectUri,
        askedScope: 'https://www.googleapis.com/auth/drive.readonly',
      },
      vi.fn(async () =>
        new Response(
          JSON.stringify({ refresh_token: 'rt', scope: 'https://www.googleapis.com/auth/drive' }),
        ),
      ) as unknown as typeof fetch,
    );
    expect(r.ok).toBe(true);
  });

  it('the broader Tasks scope satisfies the read-only Tasks ask, and no other face’s (0126 T2)', async () => {
    const ask = (askedScope: string, scope: string) =>
      exchangeCode(
        { code: 'c', clientId: 'cid', clientSecret: 'shh', redirectUri: PENDING.redirectUri, askedScope },
        vi.fn(async () => new Response(JSON.stringify({ refresh_token: 'rt', scope }))) as unknown as typeof fetch,
      );
    const tasks = 'https://www.googleapis.com/auth/tasks.readonly';
    expect((await ask(tasks, 'https://www.googleapis.com/auth/tasks')).ok).toBe(true);

    // Read off the scope table per face: Drive's broader scope is not a
    // Tasks grant, and a Tasks grant is not a calendar one.
    expect((await ask(tasks, 'https://www.googleapis.com/auth/drive')).ok).toBe(false);
    const short = await ask(
      `https://www.googleapis.com/auth/calendar ${tasks}`,
      'https://www.googleapis.com/auth/tasks',
    );
    expect(short.ok).toBe(false);
    if (!short.ok) {
      expect(short.reason).toContain('missing https://www.googleapis.com/auth/calendar.');
      expect(short.reason).not.toContain(`missing ${tasks}`);
    }
  });

  it('an answer without a refresh token is a refusal with the policy cause named', async () => {
    const r = await exchange({ scope: PENDING.scope });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toContain('without a refresh token');
      expect(r.code).toBe('no_refresh_token');
    }
  });

  it("a refused exchange carries Google's status and words, and never the secret", async () => {
    const r = await exchange({ error: 'invalid_client' }, false);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toContain('400');
      expect(r.reason).toContain('invalid_client');
      expect(r.reason).not.toContain('shh');
      expect(r.code).toBe('refused');
    }
  });

  it('a code Google no longer accepts is told apart from a client it will not deal with', async () => {
    const r = await exchange({ error: 'invalid_grant', error_description: 'Bad Request' }, false);
    expect(r).toMatchObject({ ok: false, code: 'code_rejected' });
    // The owner's sentence is the same either way: it names what to check.
    if (!r.ok) expect(r.reason).toContain('invalid_grant');
  });

  it('an endpoint that cannot be reached is its own refusal, not a refused exchange', async () => {
    const r = await exchangeCode(
      {
        code: 'the-code',
        clientId: 'cid',
        clientSecret: 'shh',
        redirectUri: PENDING.redirectUri,
        askedScope: PENDING.scope,
      },
      vi.fn(async () => {
        throw new Error('getaddrinfo ENOTFOUND oauth2.googleapis.com');
      }) as unknown as typeof fetch,
    );
    expect(r).toMatchObject({ ok: false, code: 'unreachable' });
    if (!r.ok) expect(r.reason).toContain('could not be reached');
  });
});

describe('a raw-IP callback refuses with the two ways out named (0089 T6)', () => {
  const cb = (host: string) => `https://${host}:3123/api/migrations/google/callback`;

  it('refuses the appliance-at-a-bare-address case, naming the port-forward AND the hostname shape', () => {
    const refusal = rawIpCallbackRefusal(cb('100.64.0.1'));
    expect(refusal).toContain('raw IP address');
    expect(refusal).toContain('http://localhost:<port>');
    expect(refusal).toContain('hostname under a domain you own');
    expect(refusal).toContain('paste-a-token path keeps working');
  });

  it('refuses an IPv6 literal the same way', () => {
    expect(rawIpCallbackRefusal(cb('[fd7a::1234]'))).toContain('raw IP address');
  });

  it('permits loopback — Google does, and the port-forward remedy depends on it', () => {
    expect(rawIpCallbackRefusal('http://localhost:3124/api/migrations/google/callback')).toBeNull();
    expect(rawIpCallbackRefusal('http://127.0.0.1:3124/api/migrations/google/callback')).toBeNull();
    expect(rawIpCallbackRefusal('http://[::1]:3124/api/migrations/google/callback')).toBeNull();
  });

  it('permits a hostname — the objection is to the IP literal, not the network', () => {
    expect(rawIpCallbackRefusal(cb('app.example.nl'))).toBeNull();
  });
});

/**
 * THE CASE THE RAW-IP REFUSAL CANNOT SEE, and the evening it cost.
 *
 * Loopback is a legitimate SHAPE — Google permits it, and the port-forward
 * remedy above depends on that. What the shape check cannot see is loopback
 * being right for the shape and wrong for the deployment.
 *
 * On 2026-09-01 the owner pressed Connect with Google on a stack served at
 * `https://app.ota.ownpace.eu` with `API_URL` still at the example's
 * `http://localhost:3001`. Google answered `Fout 400: redirect_uri_mismatch`,
 * and the address that would have worked was never on screen.
 *
 * Registering the loopback URI would not have fixed it either: the redirect is
 * followed by the PERSON'S BROWSER, so it would send them to port 3001 of
 * whatever machine they are sitting at.
 *
 * The comparison is decidable and not a guess: `WEB_URL` is the address the
 * deployment is browsed at, and every managed stack has one.
 */
describe('a callback this deployment cannot be reached at', () => {
  const PUBLIC_APP = 'https://app.ota.ownpace.eu';
  const LOOPBACK_CB = 'http://localhost:3001/api/migrations/google/callback';

  it('refuses a loopback callback on a publicly-served deployment', () => {
    const refusal = unreachableCallbackRefusal(LOOPBACK_CB, PUBLIC_APP);
    expect(refusal).not.toBeNull();
    expect(refusal).toContain('redirect_uri_mismatch');
    expect(refusal, 'and why registering the loopback address is not the fix').toContain(
      "person's own browser",
    );
  });

  it('names the variable AND the exact string to register', () => {
    // The whole point. `redirect_uri_mismatch` says a string did not match and
    // does not say what the string was; a refusal that repeated that would be
    // Google's unhelpfulness with our name on it.
    const refusal = unreachableCallbackRefusal(LOOPBACK_CB, PUBLIC_APP) ?? '';
    expect(refusal).toContain('API_URL');
    expect(refusal).toContain('https://app.ota.ownpace.eu/api/migrations/google/callback');
  });

  it('says nothing when BOTH are loopback — a laptop is not misconfigured', () => {
    expect(unreachableCallbackRefusal(LOOPBACK_CB, 'http://localhost:3123')).toBeNull();
    expect(unreachableCallbackRefusal(LOOPBACK_CB, 'http://127.0.0.1:3123')).toBeNull();
  });

  it('says nothing when both are public, which is the configured case', () => {
    expect(
      unreachableCallbackRefusal(`${PUBLIC_APP}/api/migrations/google/callback`, PUBLIC_APP),
    ).toBeNull();
  });

  it('says nothing with no WEB_URL to compare against', () => {
    // An appliance or a bare dev run has nothing to disagree with, and
    // inventing a complaint from one value is how a guard starts refusing
    // correct configurations.
    expect(unreachableCallbackRefusal(LOOPBACK_CB, undefined)).toBeNull();
    expect(unreachableCallbackRefusal(LOOPBACK_CB, 'not a url')).toBeNull();
  });

  it('trims a trailing slash off the address it tells somebody to register', () => {
    // `WEB_URL=https://app.example.test/` is an ordinary thing to write, and
    // `…test//api/migrations/…` is not a string Google would ever match.
    const refusal = unreachableCallbackRefusal(LOOPBACK_CB, 'https://app.example.test/') ?? '';
    expect(refusal).toContain('https://app.example.test/api/migrations/google/callback');
    expect(refusal).not.toContain('test//api');
  });

  it('leaves the raw-IP case to the refusal that already covers it', () => {
    // Two guards, two questions. A raw IP is refused by shape whatever WEB_URL
    // says, and this one must not answer for it as well — a person meeting two
    // sentences about one problem reads neither.
    expect(
      unreachableCallbackRefusal(
        'https://100.64.0.1:3123/api/migrations/google/callback',
        PUBLIC_APP,
      ),
    ).toBeNull();
  });
});

describe('the result page: one origin, no leaks', () => {
  const OK = { ok: true as const, refreshToken: 'rt-123', grantedScopes: [PENDING.scope] };

  it('posts the token to the configured web origin and NEVER to *', () => {
    const page = consentResultPage({ webOrigin: 'https://app.example.nl', outcome: OK });
    expect(page).toContain('postMessage');
    expect(page).toContain('app.example.nl');
    expect(page).not.toMatch(/postMessage\([^)]*['"]\*['"]/);
  });

  it('without a web origin it degrades to copy-paste — no postMessage at all', () => {
    const page = consentResultPage({ outcome: OK });
    expect(page).not.toContain('postMessage');
    expect(page).toContain('rt-123');
  });

  it('says so when there is no opener to hand the result to, and still shows no token', () => {
    // The owner's "it told me it worked": a popup with no opener sat on
    // "handing the result back" while nothing arrived. The page now names
    // the situation and the way out, and the token stays where it belongs.
    const page = consentResultPage({ webOrigin: 'https://app.example.nl', outcome: OK });
    expect(page).toContain('could not be handed back');
    expect(page).toContain('Connect with Google again');
    // The token rides the script that posts it; it is never rendered as text.
    expect(page).not.toMatch(/<code>[^<]*rt-123/);
  });

  it("carries the provider in the message type, so a wizard listening for Dropbox's never takes Google's", () => {
    const google = consentResultPage({ webOrigin: 'https://app.example.nl', outcome: OK });
    const dropbox = consentResultPage({ webOrigin: 'https://app.example.nl', outcome: OK, provider: 'dropbox' });
    expect(google).toContain('ownpace-google-consent');
    expect(dropbox).toContain('ownpace-dropbox-consent');
    expect(dropbox).not.toContain('ownpace-google-consent');
  });

  it('a token that tries to close the script block stays inert', () => {
    const sly = { ...OK, refreshToken: '</script><script>alert(1)</script>' };
    const page = consentResultPage({ webOrigin: 'https://app.example.nl', outcome: sly });
    expect(page).not.toContain('</script><script>alert(1)');
  });

  it('an error page carries the reason and no token machinery', () => {
    const page = consentResultPage({
      webOrigin: 'https://app.example.nl',
      outcome: { ok: false, reason: 'Google reported: access_denied.' },
    });
    expect(page).toContain('access_denied');
    expect(page).not.toContain('postMessage');
  });
});

/**
 * "Read-only" at the link holder's ending only where Google holds WHAT IT
 * RECORDED to reading (workplan 0144 T3 (c)).
 *
 * The ending said *"Access is read-only"* after every grant, Gmail's included,
 * whose `https://mail.google.com/` Google describes as sending and deleting
 * too. And the page before the button can judge only the ask: the consent asks
 * with `include_granted_scopes`, so Google's answer also carries whatever this
 * account already gave the same application. The ending is the first moment
 * the grant itself is known, so it judges that, and says which of three it is.
 */
describe("the link holder's ending says read-only only where Google holds the grant to reading", () => {
  const DRIVE = GOOGLE_SOURCE_SCOPES['google-drive'];
  const GMAIL = GOOGLE_SOURCE_SCOPES.gmail;
  const WHO = SIGNED_IN_ACCOUNT_SCOPES;
  const asked = (data: string) => [data, ...WHO].join(' ');

  it('judges what Google recorded, and leaves out who signed in', () => {
    expect(recordedPermission(asked(DRIVE), [DRIVE, ...WHO])).toBe('read-only');
    expect(recordedPermission(asked(GMAIL), [GMAIL, ...WHO])).toBe('allows-changes');
  });

  it('calls a grant broader than a read-only ask widened: an earlier consent to the same app came along', () => {
    expect(recordedPermission(asked(DRIVE), [DRIVE, GMAIL, ...WHO])).toBe('widened');
    // Drive's full scope satisfies the read-only ask (`unsatisfiedScopes`), and
    // it can write.
    expect(recordedPermission(asked(DRIVE), ['https://www.googleapis.com/auth/drive', ...WHO])).toBe('widened');
  });

  it('says read-only when it is', () => {
    const page = grantResultPage({ ok: true, provider: 'google', permission: 'read-only' });
    expect(page).toContain('Access is <strong>read-only</strong>');
  });

  it('says Ownpace only reads, and that the permission allows changes, when it does', () => {
    const page = grantResultPage({ ok: true, provider: 'google', permission: 'allows-changes' });
    expect(page).not.toMatch(/read-only/i);
    expect(page).toContain('Ownpace only reads');
    expect(page).toContain('nothing is ever deleted or changed at your end');
    expect(page).toContain('also allows changes');
    expect(page).not.toContain('already given');
  });

  it('says Google added an earlier permission when the grant came back broader than the link asked', () => {
    const page = grantResultPage({ ok: true, provider: 'google', permission: 'widened' });
    expect(page).not.toMatch(/read-only/i);
    expect(page).toContain('Ownpace only reads');
    expect(page).toContain('already given the same app');
  });
});

describe("the link holder's ending, when nothing was stored", () => {
  it('says to ask for a new link when this one no longer works', () => {
    const page = grantResultPage({ ok: false, reason: 'This link no longer works.' });
    expect(page).toContain('This link no longer works.');
    expect(page).toMatch(/ask the person who sent it for a new one/);
  });

  it('says the SAME link still works when it was never spent (0108 T8 (b))', () => {
    // The wrong account signed in: the link was not claimed, and asking for
    // another would cost the sender a round trip for nothing.
    const page = grantResultPage({
      ok: false,
      reason: 'You signed in to Google as personal@gmail.com, but this migration reads someone@example.org.',
      link: 'works',
    });
    expect(page).toContain('Your link still works.');
    expect(page).not.toMatch(/for a new one/);
    expect(page).toContain('Nothing was stored');
  });

  it('says the link was not used up when nothing reached it, and claims no more than that', () => {
    // Google's side did not finish, so the link was never claimed. Whether it
    // is still in date is not something this page read, so it does not say
    // "still works"; it says what is known, and what to do.
    const page = grantResultPage({ ok: false, reason: 'Permission was not given at Google.', link: 'unused' });
    expect(page).toContain('Permission was not given at Google.');
    expect(page).toContain('Your link was not used up, so you can open it again.');
    expect(page).not.toMatch(/still works|for a new one/);
  });

  /**
   * THE SAME SENTENCE, ONCE (workplan 0189 T10). A reason that already says
   * that nothing was stored was followed by a line that opened with the same
   * words: *"… Nothing was stored. Sign out of Google in this browser, then
   * use the link again."* and under it *"Nothing was stored, and your link
   * still works."* The closing line says the rest now.
   */
  it.each([
    ['en', undefined, 'Nothing was stored'],
    ['nl', undefined, 'Er is niets opgeslagen'],
    ['nl', 'informal', 'Er is niets opgeslagen'],
  ] as const)('%s %s: says that nothing was stored once, where the reason says it already', (locale, register, words) => {
    for (const link of ['works', 'unused', undefined] as const) {
      const page = grantResultPage(
        { ok: false, reason: `It went wrong. ${words}. Try again.`, ...(link ? { link } : {}) },
        locale,
        register,
      );
      expect(page.split(words).length - 1, `${locale} ${link ?? 'spent'}`).toBe(1);
    }
  });

  it('still says it, as a sentence of its own, where the reason does not', () => {
    expect(grantResultPage({ ok: false, reason: 'Permission was not given at Google.', link: 'unused' })).toContain(
      'Nothing was stored. Your link was not used up, so you can open it again.',
    );
    expect(grantResultPage({ ok: false, reason: 'Er is geen toestemming gegeven.', link: 'works' }, 'nl')).toContain(
      'Er is niets opgeslagen. Uw link werkt nog.',
    );
    expect(grantResultPage({ ok: false, reason: 'Er is geen toestemming gegeven.' }, 'nl', 'informal')).toContain(
      'Er is niets opgeslagen. Heb je een link gekregen, vraag de persoon die hem stuurde dan om een nieuwe.',
    );
  });

  it('escapes the reason it is handed', () => {
    const page = grantResultPage({ ok: false, reason: '<script>alert(1)</script>', link: 'unused' });
    expect(page).not.toContain('<script>alert(1)');
  });
});

describe('the escape is safe inside a quoted attribute too (hardening, alpha.21)', () => {
  // Every value that reaches an attribute here is built by the server today.
  // The escape still has to hold if one ever is not.
  it('turns a double quote in the way back into &quot;, inside its href', () => {
    const page = grantResultPage({
      ok: true,
      provider: 'google',
      permission: 'read-only',
      more: { left: 1, backUrl: 'https://app.example.nl/grant/x" onclick="alert(1)' },
    });
    expect(page).toContain('href="https://app.example.nl/grant/x&quot; onclick=&quot;alert(1)"');
    expect(page).not.toContain('" onclick="');
  });

  it("turns a single quote into &#39;", () => {
    const page = grantResultPage({ ok: false, reason: "it's gone", link: 'unused' });
    expect(page).toContain('it&#39;s gone');
  });
});

describe('every ending is a whole document a phone lays out at its own width', () => {
  // These were bare `<main>` fragments: no viewport, so a phone rendered them
  // ~980px wide and shrank them to fit, the progress link the person is told
  // to keep included. No doctype, no lang, no title either.
  const OK = { ok: true as const, refreshToken: 'rt-123', grantedScopes: [PENDING.scope] };
  const pages: ReadonlyArray<readonly [string, string]> = [
    ['the owner, handed back', consentResultPage({ webOrigin: 'https://app.example.nl', outcome: OK })],
    ['the owner, copy-paste', consentResultPage({ outcome: OK })],
    ['the owner, refused', consentResultPage({ outcome: { ok: false, reason: 'access_denied' } })],
    ['the link holder, done', grantResultPage({ ok: true, provider: 'google', permission: 'read-only' })],
    ['the link holder, refused', grantResultPage({ ok: false, reason: 'No.', link: 'unused' })],
  ];

  it.each(pages)('%s', (_name, page) => {
    expect(page.startsWith('<!doctype html><html lang="en">')).toBe(true);
    expect(page).toContain('<meta name="viewport" content="width=device-width, initial-scale=1" />');
    expect(page).toContain('<title>Ownpace</title>');
    expect(page.endsWith('</body></html>')).toBe(true);
  });
});

describe("the headers the page is served under: the API's defaults deny it its own script (2026-09-02)", () => {
  // The owner's walk: Google came back to a page saying "handing the result
  // back… you can close this window", and nothing arrived. helmet's default
  // policy had blocked the page's inline script, and its default opener
  // policy had taken the popup's opener away. Every test of this page read
  // its HTML; none had asked what it was served under.
  const OK = { ok: true as const, refreshToken: 'rt-123', grantedScopes: [PENDING.scope] };
  const ORIGIN = 'https://app.example.nl';
  const scriptOf = (page: string) => /<script>([\s\S]*?)<\/script>/.exec(page)?.[1];
  const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('base64');
  const directive = (csp: string, name: string) =>
    csp
      .split(';')
      .map((d) => d.trim())
      .find((d) => d.startsWith(`${name} `));

  it("permits exactly this response's inline script, by its hash — never 'self', never unsafe-inline", () => {
    const page = consentResultPage({ webOrigin: ORIGIN, outcome: OK });
    const script = scriptOf(page);
    expect(script).toBeTruthy();
    const csp = callbackPageHeaders(page)['Content-Security-Policy'];
    expect(directive(csp, 'script-src')).toBe(`script-src 'sha256-${sha(script!)}'`);
    expect(directive(csp, 'default-src')).toBe("default-src 'none'");
    expect(directive(csp, 'script-src')).not.toContain("'unsafe-inline'");
    expect(directive(csp, 'script-src')).not.toContain("'self'");
  });

  it('two tokens, two hashes — the permission is per response, not a constant', () => {
    const a = consentResultPage({ webOrigin: ORIGIN, outcome: OK });
    const b = consentResultPage({ webOrigin: ORIGIN, outcome: { ...OK, refreshToken: 'rt-456' } });
    expect(callbackPageHeaders(a)['Content-Security-Policy']).not.toBe(
      callbackPageHeaders(b)['Content-Security-Policy'],
    );
  });

  it('a page with no script permits none — the refusal, the copy-paste page, the link holder\'s', () => {
    const pages = [
      consentResultPage({ webOrigin: ORIGIN, outcome: { ok: false, reason: 'Google reported: access_denied.' } }),
      consentResultPage({ outcome: OK }),
      grantResultPage({ ok: true, provider: 'google', permission: 'read-only' }),
    ];
    for (const page of pages) {
      expect(scriptOf(page)).toBeUndefined();
      expect(directive(callbackPageHeaders(page)['Content-Security-Policy'], 'script-src')).toBe(
        "script-src 'none'",
      );
    }
  });

  it('keeps the opener: unsafe-none, the only value a popup that went to Google and back comes home under', () => {
    const page = consentResultPage({ webOrigin: ORIGIN, outcome: OK });
    expect(callbackPageHeaders(page)['Cross-Origin-Opener-Policy']).toBe('unsafe-none');
  });

  it('still lets the page style itself, and nothing else in — no frames, no forms, no base', () => {
    const csp = callbackPageHeaders(consentResultPage({ webOrigin: ORIGIN, outcome: OK }))[
      'Content-Security-Policy'
    ];
    expect(directive(csp, 'style-src')).toBe("style-src 'unsafe-inline'");
    expect(directive(csp, 'frame-ancestors')).toBe("frame-ancestors 'none'");
    expect(directive(csp, 'form-action')).toBe("form-action 'none'");
    expect(directive(csp, 'base-uri')).toBe("base-uri 'none'");
  });
});
