// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A grant link that could not work is never minted (workplan 0108 T3).
 *
 * The refusal is the whole point of this task, so it is tested as a decision
 * rather than through a server: every condition below would otherwise surface
 * as a Google error page in front of a person with no account, no session, and
 * no way to fix anything — which is exactly the support call the link exists to
 * remove.
 *
 * The route-shape assertions at the end are `operating-routes.unit.test.ts`'s
 * trick: importing the router is the cheapest thing that reproduces API
 * startup, and it also pins WHICH routes are guarded by a role, which is not
 * something the type system can check.
 */

import { describe, it, expect } from 'vitest';
import { GOOGLE_READ_ONLY_AT_GOOGLE } from '@openmig/shared';
import {
  GOOGLE_CONSENT_KIND_TO_SOURCE,
  awaitingGrantRefusal,
  grantLinkAsk,
  grantLinkRefusal,
  type GrantLinkDecision,
  type GrantLinkReadiness,
} from './grant-link-readiness.ts';
import { GOOGLE_SOURCE_SCOPES } from './google-consent.ts';
import {
  GOOGLE_ACCOUNT_CONSENT_DOMAINS,
  googleAccountConsent,
  isRefusal,
} from './google-account-consent.ts';
import { SIGNED_IN_ACCOUNT_SCOPES } from './signed-in-account.ts';
import router from './link-routes.ts';

/** What every link asks beside the data: who signed in (0108 T8 (b)). */
const WHO = SIGNED_IN_ACCOUNT_SCOPES.join(' ');

/** A mapping that could be granted. Each test spoils exactly one thing. */
const READY: GrantLinkReadiness = {
  sourceKind: 'gmail',
  includedDomains: [],
  hasNamedAccount: true,
  hasTarget: true,
  hasClientId: true,
  hasClientSecret: true,
  hasDeploymentClient: false,
  scopeClass: undefined,
  hasWebUrl: true,
};

/** A source that stores no client of its own, on a deployment that has one. */
const ON_THE_DEPLOYMENTS_CLIENT: GrantLinkReadiness = {
  ...READY,
  hasClientId: false,
  hasClientSecret: false,
  hasDeploymentClient: true,
};

/** The ask, or the test fails saying which refusal it got instead. */
function askOf(decided: GrantLinkDecision) {
  if (!decided.ok) throw new Error(`refused: ${decided.refusal.code} — ${decided.refusal.reason}`);
  return decided.ask;
}

describe('the ways a grant link is dead on arrival', () => {
  it('lets a fully configured Google source through', () => {
    expect(grantLinkRefusal(READY)).toBeNull();
  });

  it('refuses a mapping with no source connection', () => {
    const refusal = grantLinkRefusal({ ...READY, sourceKind: null });
    expect(refusal?.code).toBe('no_source_connection');
    expect(refusal?.reason).toMatch(/no account to copy from yet/);
  });

  it('refuses a source that no grant provider covers (renamed from source_not_google, 0171)', () => {
    const refusal = grantLinkRefusal({ ...READY, sourceKind: 'imap' });
    expect(refusal?.code).toBe('source_not_grantable');
    // Says what can be connected through a link, in the owner's words; the
    // stored kind, which is our word for the row, goes to the log (the
    // owner, 2026-10-14).
    // It names the providers a link can connect (workplan 0171 §3.2).
    // And Dropbox since alpha.21 (workplan 0174 §6).
    expect(refusal?.reason).toMatch(/sign in with Google, Microsoft or Dropbox, and this migration copies from none of them/);
    expect(refusal?.reason).toMatch(/a Microsoft 365 account and Dropbox can be connected through a link/);
    expect(refusal?.reason).toMatch(/connected by hand, on the Accounts page/);
    expect(refusal?.reason).not.toContain("'imap'");
    expect(refusal?.operatorDetail).toContain("'imap'");
  });

  it('refuses a migration that names no account, because the grant is bound to it (0108 T8 (b))', () => {
    const refusal = grantLinkRefusal({ ...READY, hasNamedAccount: false });
    expect(refusal?.code).toBe('no_named_account');
    // Why the link would be useless, and what to do: the account is set when
    // a migration is created, and cannot be revised afterwards.
    expect(refusal?.reason).toMatch(/only accepted from the Google account this migration reads/);
    expect(refusal?.reason).toMatch(/Create the migration again with that account's address/);
  });

  it('asks about the account after the Google kind and before the destination', () => {
    // A source that is not Google has no Google account to name: the kind is
    // the first thing wrong. The account is the source's own gap, so it comes
    // before the destination's.
    expect(grantLinkRefusal({ ...READY, sourceKind: 'imap', hasNamedAccount: false })?.code).toBe(
      'source_not_grantable',
    );
    expect(grantLinkRefusal({ ...READY, hasNamedAccount: false, hasTarget: false })?.code).toBe(
      'no_named_account',
    );
  });

  it('refuses a migration with no destination, because the page must name it', () => {
    const refusal = grantLinkRefusal({ ...READY, hasTarget: false });
    expect(refusal?.code).toBe('no_target');
    // The remedy, and why it is one: the person asked is shown where it goes.
    expect(refusal?.reason).toMatch(/set the destination first/);
    expect(refusal?.reason).toMatch(/shown where their data will go/);
  });

  it('names WHICH credential field is missing, and never a value', () => {
    const noId = grantLinkRefusal({ ...READY, hasClientId: false });
    const noSecret = grantLinkRefusal({ ...READY, hasClientSecret: false });
    const neither = grantLinkRefusal({ ...READY, hasClientId: false, hasClientSecret: false });

    expect(noId?.code).toBe('client_not_configured');
    // The fields as the Accounts form names them (the owner, 2026-10-14).
    expect(noId?.reason).toContain('has no Client ID saved');
    expect(noSecret?.reason).toContain('has no Client secret saved');
    expect(neither?.reason).toContain('no Client ID and Client secret of your own saved');
    // The remedy, not just the diagnosis — every one of the three says where.
    for (const r of [noId, noSecret, neither]) {
      expect(r?.reason).toMatch(/on the Accounts page/);
    }
  });

  it('refuses when the deployment cannot say where its own web app lives', () => {
    const refusal = grantLinkRefusal({ ...READY, hasWebUrl: false });
    expect(refusal?.code).toBe('web_url_unset');
    // The deployment's setting is ours: the owner is told so and asked to
    // contact us, and the setting by name is for the log (the owner,
    // 2026-10-14).
    expect(refusal?.reason).toBe(
      'Links cannot be made just now. This is on our side, not yours: please contact us.',
    );
    expect(refusal?.operatorDetail).toContain('Set WEB_URL and restart the API');
  });

  it('reports the mapping is problem before the deployment is', () => {
    // Both wrong at once. An owner can fix the source today; WEB_URL is
    // somebody else's restart, and leading with it would send them off to
    // their host over a migration that could not be granted anyway.
    const refusal = grantLinkRefusal({
      ...READY,
      sourceKind: 'imap',
      hasTarget: false,
      hasClientId: false,
      hasClientSecret: false,
      hasWebUrl: false,
    });
    expect(refusal?.code).toBe('source_not_grantable');
  });

  it('never puts a credential value in a refusal, because it never receives one', () => {
    // Structural, not a grep: the input type has no field that could hold one.
    // If someone widens it to take `clientSecret`, this stops compiling — which
    // is the point of the boolean signature.
    // `scopeClass` is the one string beside the kind, and it is a setting:
    // the value of GOOGLE_ACCOUNT_SCOPE_CLASS, never the environment it sits in.
    const keys = Object.keys(READY).sort();
    expect(keys).toEqual([
      'hasClientId',
      'hasClientSecret',
      'hasDeploymentClient',
      'hasNamedAccount',
      'hasTarget',
      'hasWebUrl',
      'includedDomains',
      'scopeClass',
      'sourceKind',
    ]);
  });
});

describe("the deployment's Google client, where the source stores none (0108 T6)", () => {
  it('asks through it for calendars and contacts', () => {
    for (const sourceKind of ['google_calendar', 'google_contacts']) {
      const ask = askOf(grantLinkAsk({ ...ON_THE_DEPLOYMENTS_CLIENT, sourceKind }));
      expect(ask.client, sourceKind).toBe('deployment');
    }
  });

  it("keeps the source's own whole pair ahead of the deployment's", () => {
    // ADR-0041: a customer's own application is a real choice, and a
    // deployment-wide default that quietly replaced it would take it away.
    const ask = askOf(grantLinkAsk({ ...READY, hasDeploymentClient: true }));
    expect(ask.client).toBe('connection');
  });

  it("refuses half a pair rather than finishing it with the deployment's other half", () => {
    const refusal = grantLinkRefusal({ ...READY, hasClientSecret: false, hasDeploymentClient: true });
    expect(refusal?.code).toBe('client_not_configured');
    expect(refusal?.reason).toContain('has no Client secret saved');
  });

  it('names both ways out when there is no client anywhere', () => {
    const refusal = grantLinkRefusal({ ...ON_THE_DEPLOYMENTS_CLIENT, hasDeploymentClient: false });
    expect(refusal?.code).toBe('client_not_configured');
    // The owner's way out, and ours said as ours; the settings by name are
    // for the log.
    expect(refusal?.reason).toMatch(/Add your own Google app to the account on the Accounts page, or contact us/);
    expect(refusal?.reason).not.toMatch(/GOOGLE_OAUTH_/);
    expect(refusal?.operatorDetail).toMatch(/GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET/);
  });

  it('asks for mail and files through it only where the restricted class is declared', () => {
    for (const sourceKind of ['gmail', 'google_drive']) {
      const refusal = grantLinkRefusal({ ...ON_THE_DEPLOYMENTS_CLIENT, sourceKind });
      expect(refusal?.code, sourceKind).toBe('restricted_scope');
      // Both ways out; the setting by name only in the log's detail.
      expect(refusal?.reason).toMatch(/Add your own Google app to the account on the Accounts page, or contact us/);
      expect(refusal?.reason).not.toMatch(/GOOGLE_ACCOUNT_SCOPE_CLASS|whoever runs/);
      expect(refusal?.operatorDetail).toMatch(/GOOGLE_ACCOUNT_SCOPE_CLASS/);

      const declared = askOf(
        grantLinkAsk({ ...ON_THE_DEPLOYMENTS_CLIENT, sourceKind, scopeClass: 'restricted' }),
      );
      expect(declared.client, sourceKind).toBe('deployment');
      // A mistyped class is the narrow answer, as everywhere else it is read.
      expect(
        grantLinkRefusal({ ...ON_THE_DEPLOYMENTS_CLIENT, sourceKind, scopeClass: 'restricetd' })?.code,
      ).toBe('restricted_scope');
    }
  });

  it("leaves mail and files on the source's own client alone", () => {
    // The owner's own application asks what it registered; the declaration is
    // about THIS deployment's application, not theirs.
    for (const sourceKind of ['gmail', 'google_drive']) {
      expect(askOf(grantLinkAsk({ ...READY, sourceKind })).client, sourceKind).toBe('connection');
    }
  });
});

describe('what every link asks beside the data (0108 T8 (b))', () => {
  it('asks who signed in, after the data scopes, whatever the kind and whoever the client', () => {
    for (const r of [
      READY,
      { ...ON_THE_DEPLOYMENTS_CLIENT, sourceKind: 'google_calendar' },
      { ...READY, sourceKind: 'google', includedDomains: ['task'] },
    ]) {
      const scopes = askOf(grantLinkAsk(r)).scope.split(' ');
      expect(scopes.slice(-2), r.sourceKind ?? '').toEqual([...SIGNED_IN_ACCOUNT_SCOPES]);
      // …and only once, never in place of a data scope.
      expect(scopes.length, r.sourceKind ?? '').toBe(3);
    }
  });
});

describe('what a single-purpose link asks for', () => {
  it('asks for its one scope and names its one data type', () => {
    const types = { gmail: 'email', google_calendar: 'calendar', google_contacts: 'contact', google_drive: 'file' };
    for (const [sourceKind, domain] of Object.entries(types)) {
      const ask = askOf(grantLinkAsk({ ...READY, sourceKind, includedDomains: ['task'] }));
      expect(ask.scope).toBe(`${GOOGLE_SOURCE_SCOPES[GOOGLE_CONSENT_KIND_TO_SOURCE[sourceKind]!]} ${WHO}`);
      // The migration's own rows do not widen a single-purpose ask.
      expect(ask.domains).toEqual([domain]);
    }
  });
});

describe('a link for a Google ACCOUNT (0108 T7)', () => {
  const ACCOUNT: GrantLinkReadiness = { ...READY, sourceKind: 'google', includedDomains: ['contact', 'calendar'] };

  it("asks for exactly the data types the migration copies, as the owner's own consent would", () => {
    const ask = askOf(grantLinkAsk(ACCOUNT));
    const owners = googleAccountConsent(['contact', 'calendar'], {});
    if (isRefusal(owners)) throw new Error(owners.reason);
    // The owner's data scopes, then who signed in: the one thing a link asks
    // that the owner's own consent does not need to.
    expect(ask.scope).toBe(`${owners.scope} ${WHO}`);
    expect(ask.domains).toEqual(['calendar', 'contact']);
  });

  it("asks through the deployment's client where the account stores none", () => {
    const ask = askOf(grantLinkAsk({ ...ACCOUNT, hasClientId: false, hasClientSecret: false, hasDeploymentClient: true }));
    expect(ask.client).toBe('deployment');
  });

  it("refuses mail on a deployment that has not declared the class, the account consent's words kept for the log", () => {
    const refusal = grantLinkRefusal({ ...ACCOUNT, includedDomains: ['email', 'calendar'] });
    expect(refusal?.code).toBe('restricted_scope');
    const owners = googleAccountConsent(['email', 'calendar'], {});
    expect(isRefusal(owners) && refusal?.operatorDetail).toBe(isRefusal(owners) && owners.reason);
    // The owner's sentence keeps the way out the consent's words name.
    expect(refusal?.reason).toMatch(/Connect Gmail or Google Drive as an account of its own/);
  });

  it('asks for mail and files too where the class is declared', () => {
    const ask = askOf(
      grantLinkAsk({ ...ACCOUNT, includedDomains: ['email', 'file'], scopeClass: 'restricted' }),
    );
    expect(ask.scope.split(' ')).toEqual(
      expect.arrayContaining([GOOGLE_SOURCE_SCOPES.gmail, GOOGLE_SOURCE_SCOPES['google-drive']]),
    );
  });

  it('refuses a migration that copies nothing, rather than asking for a default', () => {
    const refusal = grantLinkRefusal({ ...ACCOUNT, includedDomains: [] });
    expect(refusal?.code).toBe('nothing_to_ask');
    expect(refusal?.reason).toMatch(/Include at least one/);
  });
});

/**
 * "Read-only" only where Google enforces it (workplan 0144 T3 (c)).
 *
 * The grant page opened a green box with *"Read-only."* above whatever scope
 * the link asked, and for a Gmail link that is `https://mail.google.com/`,
 * which Google describes as reading, sending and deleting all mail. The page
 * now asks the decision which it is, and the decision reads the data scopes it
 * is about to ask for: read-only at Google only when every one of them is a
 * scope Google itself holds to reading. That is a claim about the ASK: what
 * Google finally records can be broader (`include_granted_scopes`), and the
 * ending judges that (`recordedPermission`, `google-consent.unit.test.ts`).
 */
describe('whether Google holds every data scope a link asks for to reading (0144 T3 (c))', () => {
  const readOnly = (r: GrantLinkReadiness) => askOf(grantLinkAsk(r)).readOnlyAtProvider;

  it('says no for a Gmail link: its one scope also sends and deletes', () => {
    expect(readOnly(READY)).toBe(false);
  });

  it('says no for calendars and contacts, on their own kinds and on an account', () => {
    expect(readOnly({ ...READY, sourceKind: 'google_calendar' })).toBe(false);
    expect(readOnly({ ...READY, sourceKind: 'google_contacts' })).toBe(false);
    expect(readOnly({ ...READY, sourceKind: 'google', includedDomains: ['calendar', 'contact'] })).toBe(false);
  });

  it('says yes for Drive, and for an account that copies tasks only', () => {
    expect(readOnly({ ...READY, sourceKind: 'google_drive' })).toBe(true);
    expect(readOnly({ ...READY, sourceKind: 'google', includedDomains: ['task'] })).toBe(true);
    expect(
      readOnly({ ...READY, sourceKind: 'google', includedDomains: ['file', 'task'], scopeClass: 'restricted' }),
    ).toBe(true);
  });

  it('says no once one data type is not: one scope that writes makes the whole grant one that can', () => {
    expect(readOnly({ ...READY, sourceKind: 'google', includedDomains: ['task', 'calendar'] })).toBe(false);
  });

  it('leaves the sign-in scopes out: who signed in is not data, and it is asked of every link', () => {
    const ask = askOf(grantLinkAsk({ ...READY, sourceKind: 'google', includedDomains: ['task'] }));
    expect(ask.scope.split(' ')).toEqual(expect.arrayContaining([...SIGNED_IN_ACCOUNT_SCOPES]));
    expect(ask.readOnlyAtProvider).toBe(true);
  });

  it("agrees, type by type, with what the wizard's line beside Connect with Google reads", () => {
    // The browser cannot import the scope tables, so it reads one answer per
    // data type from shared. This holds the two together through the real
    // ask: the day a type's scope changes (the calendar's question zero,
    // 0144 open question 6), one of them moves and this fails.
    for (const domain of GOOGLE_ACCOUNT_CONSENT_DOMAINS) {
      expect(
        readOnly({ ...READY, sourceKind: 'google', includedDomains: [domain], scopeClass: 'restricted' }),
        domain,
      ).toBe(GOOGLE_READ_ONLY_AT_GOOGLE[domain]);
    }
  });
});

describe('the Google kinds a link may be issued for', () => {
  it('maps every connection kind to a source type the consent flow knows', () => {
    // The two vocabularies drifting is the failure this table exists to stop:
    // a kind mapped to a source type with no scope would produce a consent URL
    // asking for `undefined`.
    for (const source of Object.values(GOOGLE_CONSENT_KIND_TO_SOURCE)) {
      expect(GOOGLE_SOURCE_SCOPES[source]).toBeTruthy();
    }
  });

  it('covers all four consent source types and nothing else', () => {
    expect(Object.values(GOOGLE_CONSENT_KIND_TO_SOURCE).sort()).toEqual(
      Object.keys(GOOGLE_SOURCE_SCOPES).sort(),
    );
  });

  it('accepts exactly the kinds in the table and the account, and refuses every other', () => {
    for (const kind of [...Object.keys(GOOGLE_CONSENT_KIND_TO_SOURCE), 'google']) {
      expect(grantLinkRefusal({ ...READY, sourceKind: kind, includedDomains: ['calendar'] })).toBeNull();
    }
    // The ones that transliterate but are not Google: proof the check is
    // membership rather than a string shape. `toString` is on every object.
    // `o365` is a company's own app with application permissions, which no
    // person grants by signing in. Dropbox has its own entry since alpha.21
    // (workplan 0174 §6), so it is no longer here; its own block is below.
    for (const kind of ['google_photos', 'imap', 'o365', 'jmap', 'toString']) {
      expect(grantLinkRefusal({ ...READY, sourceKind: kind })?.code).toBe('source_not_grantable');
    }
  });
});

describe('a migration waiting on somebody’s grant may not start', () => {
  const google = { sourceKind: 'gmail', hasRefreshToken: false, hasServiceAccountKey: false };

  it('refuses a Google source with no way in at all', () => {
    const refusal = awaitingGrantRefusal(google);
    // The refusal is where an owner learns the feature exists at the moment
    // they need it, so it names the remedy rather than the deficiency.
    expect(refusal?.en).toMatch(/Create a link and send it/);
    expect(refusal?.en).toMatch(/their password never reaches you or us/);
    // And the same in Dutch: the page shows the reader's own (2026-12-23).
    expect(refusal?.nl).toMatch(/het Google-account is nog niet verbonden/);
    expect(refusal?.nl).toMatch(/Maak een link en stuur die/);
    expect(refusal?.nl).toMatch(/het wachtwoord komt nooit bij u of bij ons/);
  });

  it('lets it start once the grant has landed', () => {
    expect(awaitingGrantRefusal({ ...google, hasRefreshToken: true })).toBeNull();
  });

  it('accepts a service-account key as the other legitimate way in', () => {
    // What is refused is having NO way in, never a particular way in. An
    // account the customer administers can be connected without a person.
    expect(awaitingGrantRefusal({ ...google, hasServiceAccountKey: true })).toBeNull();
  });

  it('says nothing about sources that do not consent through Google', () => {
    for (const kind of ['imap', 'o365', 'jmap', 'nextcloud', null]) {
      expect(awaitingGrantRefusal({ ...google, sourceKind: kind })).toBeNull();
    }
  });

  it('applies to every Google kind, not only Gmail — the account too', () => {
    for (const kind of [...Object.keys(GOOGLE_CONSENT_KIND_TO_SOURCE), 'google']) {
      expect(awaitingGrantRefusal({ ...google, sourceKind: kind }), kind).toBeTruthy();
    }
  });
});

interface Layer {
  route?: { path: string; methods: Record<string, boolean>; stack: Array<{ name: string }> };
}

function routes(): Array<{ method: string; path: string; handlers: string[] }> {
  const stack = (router as unknown as { stack: Layer[] }).stack;
  return stack
    .filter((l): l is Required<Layer> => Boolean(l.route))
    .flatMap((l) =>
      Object.keys(l.route.methods).map((m) => ({
        method: m.toUpperCase(),
        path: l.route.path,
        handlers: l.route.stack.map((h) => h.name),
      })),
    );
}

describe('the owner surface the router registers', () => {
  it('registers without throwing — i.e. the API can still start', () => {
    expect(routes().length).toBeGreaterThan(0);
  });

  it('serves exactly list, revoke, and the issue door that now refuses', () => {
    expect(routes().map((r) => `${r.method} ${r.path}`).sort()).toEqual([
      'DELETE /:mappingId/links/:linkId',
      'GET /:mappingId/links',
      'POST /:mappingId/links',
    ]);
  });

  it('guards the two WRITES with a role, and lets any member read the list', () => {
    // Handing out access is an owner's decision. SEEING that a door exists is
    // not being able to open it, so the read is not role-gated — a colleague
    // chasing a stalled migration needs that answer.
    const byKey = new Map(routes().map((r) => [`${r.method} ${r.path}`, r.handlers]));
    for (const write of ['POST /:mappingId/links', 'DELETE /:mappingId/links/:linkId']) {
      expect(byKey.get(write), write).toContain('authenticate');
      // `requireRole(...)` returns an anonymous arrow, so it is identified by
      // position rather than by name: authenticate, the role gate, the handler.
      expect(byKey.get(write)?.length, `${write} should be authenticate + role + handler`).toBe(3);
    }
    expect(byKey.get('GET /:mappingId/links')).toContain('authenticate');
    expect(byKey.get('GET /:mappingId/links')?.length).toBe(2);
  });
});

/**
 * A MICROSOFT ACCOUNT'S LINK (workplan 0171 §3.2–3.3): the same order of
 * refusals, each in Microsoft's words, and the ask it makes when ready.
 */
describe('the Microsoft account kind, through the same decision (0171 §3.3)', () => {
  const MICROSOFT: GrantLinkReadiness = {
    ...READY,
    sourceKind: 'microsoft',
    includedDomains: ['calendar', 'email', 'nonsense'],
    hasClientId: false,
    hasClientSecret: false,
    hasDeploymentMicrosoftClient: true,
  };

  it('asks for the ticked faces it has a Graph scope for, and who signed in, read-only', () => {
    const ask = askOf(grantLinkAsk(MICROSOFT));
    expect(ask.provider).toBe('microsoft');
    expect(ask.client).toBe('deployment');
    // In the consent's own order (`MICROSOFT_CONSENT_DOMAINS`), unknown ones dropped.
    expect(ask.domains).toEqual(['email', 'calendar']);
    expect(ask.scope.split(' ')).toEqual([
      'offline_access',
      'openid',
      'email',
      'profile',
      'User.Read',
      'Mail.Read',
      'Calendars.Read',
    ]);
    expect(ask.readOnlyAtProvider).toBe(true);
    expect(grantLinkRefusal(MICROSOFT)).toBeNull();
  });

  it('runs on the connection’s own whole pair where it has one', () => {
    expect(askOf(grantLinkAsk({ ...MICROSOFT, hasClientId: true, hasClientSecret: true })).client).toBe('connection');
  });

  it('refuses a migration that names no account, in Microsoft’s name', () => {
    const refusal = grantLinkRefusal({ ...MICROSOFT, hasNamedAccount: false });
    expect(refusal?.code).toBe('no_named_account');
    expect(refusal?.reason).toMatch(/only accepted from the Microsoft account this migration reads/);
  });

  it('refuses a migration with no destination', () => {
    expect(grantLinkRefusal({ ...MICROSOFT, hasTarget: false })?.code).toBe('no_target');
  });

  it('refuses one that copies nothing a Microsoft consent can ask for', () => {
    expect(grantLinkRefusal({ ...MICROSOFT, includedDomains: [] })?.code).toBe('nothing_to_ask');
    expect(grantLinkRefusal({ ...MICROSOFT, includedDomains: ['nonsense'] })?.code).toBe('nothing_to_ask');
  });

  it('refuses half a pair, naming the field, never completing it with the deployment’s', () => {
    const refusal = grantLinkRefusal({ ...MICROSOFT, hasClientId: true });
    expect(refusal?.code).toBe('client_not_configured');
    expect(refusal?.reason).toMatch(/your own Microsoft app, and it has no Client secret saved/);
  });

  it('refuses where there is no Microsoft application at all; Google’s does not count', () => {
    const refusal = grantLinkRefusal({ ...MICROSOFT, hasDeploymentMicrosoftClient: false, hasDeploymentClient: true });
    expect(refusal?.code).toBe('client_not_configured');
    expect(refusal?.reason).toMatch(/needs a Microsoft app to sign in through/);
    expect(refusal?.operatorDetail).toContain('MICROSOFT_OAUTH_CLIENT_ID');
  });

  it('refuses a company’s own app (o365): nobody grants application permissions by signing in', () => {
    expect(grantLinkRefusal({ ...MICROSOFT, sourceKind: 'o365' })?.code).toBe('source_not_grantable');
  });

  it('holds Start until somebody has connected the Microsoft account, in its own words', () => {
    const waiting = awaitingGrantRefusal({ sourceKind: 'microsoft', hasRefreshToken: false, hasServiceAccountKey: false });
    expect(waiting?.en).toMatch(/nobody has connected its Microsoft account/);
    expect(waiting?.nl).toMatch(/het Microsoft-account is nog niet verbonden/);
    expect(awaitingGrantRefusal({ sourceKind: 'microsoft', hasRefreshToken: true, hasServiceAccountKey: false })).toBeNull();
    // A company's own app is not waited on: it carries its own credential.
    expect(awaitingGrantRefusal({ sourceKind: 'o365', hasRefreshToken: false, hasServiceAccountKey: false })).toBeNull();
  });
});

/**
 * A DROPBOX LINK (workplan 0174 §6): the same order of refusals, each in
 * Dropbox's words, and the ask it makes when ready.
 */
describe('Dropbox, through the same decision (0174 §6)', () => {
  const DROPBOX: GrantLinkReadiness = {
    ...READY,
    sourceKind: 'dropbox',
    includedDomains: ['file'],
    hasClientId: false,
    hasClientSecret: false,
    hasDeploymentDropboxClient: true,
  };

  it('asks for the read scopes and the account read, through the deployment’s app, read-only', () => {
    const ask = askOf(grantLinkAsk(DROPBOX));
    expect(ask.provider).toBe('dropbox');
    expect(ask.client).toBe('deployment');
    expect(ask.domains).toEqual(['file']);
    expect(ask.scope.split(' ')).toEqual(['account_info.read', 'files.metadata.read', 'files.content.read']);
    expect(ask.readOnlyAtProvider).toBe(true);
    expect(grantLinkRefusal(DROPBOX)).toBeNull();
  });

  it('runs on the connection’s own whole pair where it has one', () => {
    expect(askOf(grantLinkAsk({ ...DROPBOX, hasClientId: true, hasClientSecret: true })).client).toBe('connection');
  });

  it('refuses a migration that names no account, in Dropbox’s name', () => {
    const refusal = grantLinkRefusal({ ...DROPBOX, hasNamedAccount: false });
    expect(refusal?.code).toBe('no_named_account');
    expect(refusal?.reason).toMatch(/only accepted from the Dropbox account this migration reads/);
  });

  it('refuses one that copies no files', () => {
    expect(grantLinkRefusal({ ...DROPBOX, includedDomains: [] })?.code).toBe('nothing_to_ask');
    expect(grantLinkRefusal({ ...DROPBOX, includedDomains: ['email'] })?.code).toBe('nothing_to_ask');
  });

  it('refuses half a pair in Dropbox’s own field names, never completing it with the deployment’s', () => {
    const refusal = grantLinkRefusal({ ...DROPBOX, hasClientId: true });
    expect(refusal?.code).toBe('client_not_configured');
    expect(refusal?.reason).toMatch(/your own Dropbox app, and it has no App secret saved/);
  });

  it('refuses where there is no Dropbox app at all; Google’s and Microsoft’s do not count', () => {
    const refusal = grantLinkRefusal({
      ...DROPBOX,
      hasDeploymentDropboxClient: false,
      hasDeploymentClient: true,
      hasDeploymentMicrosoftClient: true,
    });
    expect(refusal?.code).toBe('client_not_configured');
    expect(refusal?.reason).toMatch(/needs a Dropbox app to sign in through/);
    expect(refusal?.operatorDetail).toContain('DROPBOX_OAUTH_CLIENT_ID');
  });

  it('holds Start until somebody has connected the Dropbox, in its own words', () => {
    const waiting = awaitingGrantRefusal({ sourceKind: 'dropbox', hasRefreshToken: false, hasServiceAccountKey: false });
    expect(waiting?.en).toMatch(/nobody has connected its Dropbox/);
    expect(waiting?.nl).toMatch(/de Dropbox is nog niet verbonden/);
    expect(awaitingGrantRefusal({ sourceKind: 'dropbox', hasRefreshToken: true, hasServiceAccountKey: false })).toBeNull();
  });
});
