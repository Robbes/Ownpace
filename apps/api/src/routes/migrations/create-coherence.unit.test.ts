// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Choices that cannot work are refused, not stored (workplan 0037 T4).
 *
 * Before these refusals, `carddav` + `email` (and friends) sailed through
 * this schema into scope_selection rows the target protocol can never
 * receive — failing later as sync errors the admin cannot connect to a
 * wizard choice — and a garbage cron was stored verbatim, sending the tick
 * worker to its loud-log + default-cadence fallback while the admin's
 * stated cadence was silently ignored.
 *
 * This is the managed edition's half of the contract test. The appliance
 * needs no twin: its config directory is the create path there, and both
 * failure modes are already loud — an unsupported target/domain pairing
 * throws in the per-domain factories at build time, and an invalid cron
 * throws in croner at scheduler registration.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { CreateMappingSchema, UpdateMappingSchema, sourceConfigOverride, targetConnectionConfig } from './index.ts';

function body(over: Record<string, unknown> = {}) {
  return {
    name: 'a migration',
    sourceType: 'imap',
    targetType: 'jmap',
    sourceConfig: { host: 'src.example.nl', port: 993, username: 'a@example.nl' },
    targetConfig: { host: 'dst.example.nl', port: 443, username: 'a@example.nl', password: 'x' },
    syncConfig: { domains: ['email'] },
    ...over,
  };
}

function refusalText(payload: Record<string, unknown>): string {
  const result = CreateMappingSchema.safeParse(payload);
  if (result.success) throw new Error('expected a refusal');
  return result.error.issues.map((i) => i.message).join(' ');
}

/**
 * The guide handles a refusal carries beside its words (0148 T7). The words
 * name no `docs/….md` any more: the web app draws the link from the handle,
 * in its reader's language, to a guide a customer can open.
 */
function refusalGuides(payload: Record<string, unknown>): string[] {
  const result = CreateMappingSchema.safeParse(payload);
  if (result.success) throw new Error('expected a refusal');
  expect(refusalText(payload)).not.toMatch(/docs\/[\w./-]+\.md/);
  return result.error.issues.flatMap((i) => {
    const guide = (i as { params?: { guide?: unknown } }).params?.guide;
    return typeof guide === 'string' ? [guide] : [];
  });
}

describe('target/domain coherence — the server refuses, naming both sides', () => {
  it('refuses carddav + email (the workplan example)', () => {
    const msg = refusalText(
      body({ targetType: 'carddav', syncConfig: { domains: ['email', 'contact'] } }),
    );
    expect(msg).toContain('CardDAV');
    expect(msg).toContain("'email'");
    expect(msg).toContain("carries 'contact' only");
  });

  it('refuses carddav + task — a task list is a CALENDAR collection (0113 T5)', () => {
    const msg = refusalText(
      body({ targetType: 'carddav', syncConfig: { domains: ['contact', 'task'] } }),
    );
    expect(msg).toContain('CardDAV');
    expect(msg).toContain("'task'");
  });

  it('refuses jmap + calendar, naming the parked owner decision (0031 T1)', () => {
    const msg = refusalText(body({ syncConfig: { domains: ['email', 'calendar'] } }));
    expect(msg).toContain('no JMAP calendar target');
    expect(msg).toContain('CalDAV');
  });

  it('accepts every coherent pairing the engines implement', () => {
    const ok = [
      { targetType: 'jmap', domains: ['email', 'contact', 'file'] },
      { targetType: 'imap', domains: ['email'] },
      { targetType: 'caldav', domains: ['calendar'] },
      // The create door must ACCEPT the fifth tick, or the wizard offers a
      // choice the server refuses (0113 T5). It reaches the schema through
      // the same `DISCOVERY_DOMAINS` the ledger's CHECKs were widened for.
      { targetType: 'caldav', domains: ['calendar', 'task'] },
      { targetType: 'caldav', domains: ['task'] },
      { targetType: 'carddav', domains: ['contact'] },
      { targetType: 'webdav', domains: ['file'] },
      // The account-shaped kind (0106 T4a): both DAV domains through one row.
      { targetType: 'soverin', domains: ['calendar', 'contact'] },
      // Cirrux's account (workplan 0160): the same faces, tasks among them.
      { targetType: 'cirrux', domains: ['calendar', 'contact', 'task'] },
    ] as const;
    for (const { targetType, domains } of ok) {
      const result = CreateMappingSchema.safeParse(
        body({ targetType, syncConfig: { domains: [...domains] } }),
      );
      expect(result.success, `${targetType} + ${domains.join(',')}`).toBe(true);
    }
  });

  it('soverin + email demands the mail server BY NAME, and accepts once it is stored (0106 T4b)', () => {
    const withEmail = (targetConfig: Record<string, unknown>) =>
      body({
        targetType: 'soverin',
        targetConfig,
        syncConfig: { domains: ['email', 'calendar'] },
      });
    const bare = { host: 'dav.example.nl', port: 443, username: 'a@example.nl', password: 'x' };
    // Without a stored mail server: refused, naming the field and the way out.
    const msg = refusalText(withEmail(bare));
    expect(msg).toContain('targetConfig.mailHost is missing');
    expect(msg).toContain('drop the email data type');
    // With one: accepted — the account carries mail through what was TYPED.
    expect(
      CreateMappingSchema.safeParse(withEmail({ ...bare, mailHost: 'imap.example.nl' })).success,
    ).toBe(true);
    // Calendars and contacts alone never demand it (the T4a shape stays).
    expect(
      CreateMappingSchema.safeParse(
        body({
          targetType: 'soverin',
          targetConfig: bare,
          syncConfig: { domains: ['calendar', 'contact'] },
        }),
      ).success,
    ).toBe(true);
  });

  it('cirrux + email demands the mail server by name, names cirrux, and stores it once typed (0160)', () => {
    const withEmail = (targetConfig: Record<string, unknown>) =>
      body({ targetType: 'cirrux', targetConfig, syncConfig: { domains: ['email', 'task'] } });
    const bare = { host: 'api.cirrux.co', port: 443, username: 'a@example.nl', password: 'x' };
    const msg = refusalText(withEmail(bare));
    expect(msg).toContain('A cirrux target carries email only when');
    expect(msg).toContain('targetConfig.mailHost is missing');
    const parsed = CreateMappingSchema.safeParse(withEmail({ ...bare, mailHost: 'imap.cirrux.co', mailPort: 993 }));
    expect(parsed.success).toBe(true);
    // And the connection the door stores carries the mail face beside the DAV host.
    expect(targetConnectionConfig({ targetType: 'cirrux', targetConfig: parsed.data!.targetConfig })).toMatchObject({
      host: 'api.cirrux.co',
      port: 443,
      mailHost: 'imap.cirrux.co',
      mailPort: 993,
    });
  });

  describe('infomaniak: the mail face needs the mailbox’s own login (workplan 0161 T1)', () => {
    // Obvious dummies: no real login is ever written into a test.
    const sync = { host: 'sync.infomaniak.com', port: 443, username: 'AB12345', password: 'dummy-sync-app-password' };
    const mailServer = { mailHost: 'mail.infomaniak.com', mailPort: 993 };
    const mailLogin = { mailUsername: 'someone@example.com', mailPassword: 'dummy-mailbox-device-password' };
    const withDomains = (targetConfig: Record<string, unknown>, domains: string[]) =>
      body({ targetType: 'infomaniak', targetConfig, syncConfig: { domains } });

    it('accepts a calendar, contacts and tasks account with the sync login alone', () => {
      const parsed = CreateMappingSchema.safeParse(withDomains(sync, ['calendar', 'contact', 'task']));
      expect(parsed.success, parsed.success ? '' : parsed.error.issues.map((i) => i.message).join(' ')).toBe(true);
    });

    it('with email ticked, demands the mailbox’s login by name, after the mail server', () => {
      const noLogin = refusalText(withDomains({ ...sync, ...mailServer }, ['email', 'calendar']));
      expect(noLogin).toContain("An infomaniak target carries email only when the mailbox's own login is stored");
      expect(noLogin).toContain('targetConfig.mailUsername and targetConfig.mailPassword are missing');
      // With neither the server nor the login, both are named.
      const neither = refusalText(withDomains(sync, ['email']));
      expect(neither).toContain('targetConfig.mailHost is missing');
      expect(neither).toContain('targetConfig.mailUsername and targetConfig.mailPassword are missing');
      const parsed = CreateMappingSchema.safeParse(withDomains({ ...sync, ...mailServer, ...mailLogin }, ['email', 'task']));
      expect(parsed.success, parsed.success ? '' : parsed.error.issues.map((i) => i.message).join(' ')).toBe(true);
    });

    it('refuses half a mail login whatever is ticked, naming the half that is missing', () => {
      for (const domains of [['email'], ['calendar']]) {
        const result = CreateMappingSchema.safeParse(
          withDomains({ ...sync, ...mailServer, mailUsername: 'someone@example.com' }, domains),
        );
        expect(result.success).toBe(false);
        const issue = result.success ? undefined : result.error.issues.find((i) => i.path.join('.') === 'targetConfig.mailPassword');
        expect(issue?.message).toContain('mailUsername was sent without mailPassword');
      }
      const other = refusalText(withDomains({ ...sync, mailPassword: 'dummy-mailbox-device-password' }, ['calendar']));
      expect(other).toContain('mailPassword was sent without mailUsername');
      // And never echoes the password it was sent.
      expect(other).not.toContain('dummy-mailbox-device-password');
    });

    it('a reused account is exempt: its stored record may hold the login, and the mail seam refuses by name if not', () => {
      const reused = CreateMappingSchema.safeParse(
        body({
          targetType: 'infomaniak',
          targetConnectionId: '0161cd00-e29b-41d4-a716-446655440011',
          targetConfig: { username: 'AB12345', password: '' },
          syncConfig: { domains: ['email'] },
        }),
      );
      expect(reused.success, reused.success ? '' : reused.error.issues.map((i) => i.message).join(' ')).toBe(true);
    });

    it('stores the mail server in the connection’s config, and the mail login never', () => {
      const parsed = CreateMappingSchema.safeParse(withDomains({ ...sync, ...mailServer, ...mailLogin }, ['email']));
      const config = targetConnectionConfig({ targetType: 'infomaniak', targetConfig: parsed.data!.targetConfig });
      expect(config).toMatchObject({ host: 'sync.infomaniak.com', port: 443, mailHost: 'mail.infomaniak.com', mailPort: 993 });
      expect(config).not.toHaveProperty('mailUsername');
      expect(config).not.toHaveProperty('mailPassword');
      expect(JSON.stringify(config)).not.toContain('dummy-');
    });

    it('a kind with one login is never asked for a mailbox login, and Soverin and Cirrux read as before', () => {
      for (const targetType of ['soverin', 'cirrux']) {
        const parsed = CreateMappingSchema.safeParse(
          body({
            targetType,
            targetConfig: { host: 'dav.example.nl', port: 443, username: 'a@example.nl', password: 'x', mailHost: 'imap.example.nl', mailUsername: 'stray@example.nl' },
            syncConfig: { domains: ['email'] },
          }),
        );
        expect(parsed.success, targetType).toBe(true);
      }
    });
  });

  it('cirrux + file: a NEW account is refused naming the button; a stored one is the row’s to answer (0160 T5)', () => {
    const cirrux = { host: 'api.cirrux.co', port: 443, username: 'a@example.nl', password: 'x' };
    const msg = refusalText(body({ targetType: 'cirrux', targetConfig: cirrux, syncConfig: { domains: ['file'] } }));
    expect(msg).toContain('Connect Cirrux Drive');
    expect(msg).toContain('only once Cirrux Drive is connected');
    // A stored account may carry the grant, and the schema cannot read it: the
    // reuse in the create transaction does (connect-cirrux-drive.unit.test.ts).
    const reused = CreateMappingSchema.safeParse(
      body({
        targetType: 'cirrux',
        targetConnectionId: '0160cd00-e29b-41d4-a716-446655440011',
        targetConfig: { username: 'a@example.nl', password: '' },
        syncConfig: { domains: ['file'] },
      }),
    );
    expect(reused.success, reused.success ? '' : reused.error.issues.map((i) => i.message).join(' ')).toBe(true);
    // And no other kind gains a face by being reused.
    expect(
      refusalText(
        body({
          targetType: 'carddav',
          targetConnectionId: '0160cd00-e29b-41d4-a716-446655440011',
          targetConfig: { username: 'a@example.nl', password: '' },
          syncConfig: { domains: ['file'] },
        }),
      ),
    ).toContain("'file'");
  });

  it('a protocol target never stores a mail face, however it is sent one', () => {
    // The other direction of the table: only the account kinds keep `mailHost`.
    const parsed = CreateMappingSchema.safeParse(
      body({
        targetType: 'caldav',
        targetConfig: { host: 'dav.example.nl', port: 443, username: 'a', password: 'x', mailHost: 'imap.example.nl' },
        syncConfig: { domains: ['calendar'] },
      }),
    );
    expect(parsed.success).toBe(true);
    expect(targetConnectionConfig({ targetType: 'caldav', targetConfig: parsed.data!.targetConfig })).not.toHaveProperty(
      'mailHost',
    );
  });
});

describe('source-type / credential coherence — the app registration is demanded by name (0037 T6)', () => {
  it('refuses a graph source without its app registration, naming the missing fields and the fix', () => {
    const msg = refusalText(
      body({
        sourceType: 'graph',
        sourceConfig: { username: 'mailbox@example.nl' },
      }),
    );
    expect(msg).toContain('Entra app registration');
    expect(msg).toContain('tenantId, clientId, clientSecret');
    expect(
      refusalGuides(body({ sourceType: 'graph', sourceConfig: { username: 'mailbox@example.nl' } })),
    ).toEqual(['microsoft#application']);
  });

  it('refuses an oauth2 source missing only the client secret, naming exactly that', () => {
    const msg = refusalText(
      body({
        sourceType: 'oauth2',
        sourceConfig: {
          username: 'mailbox@example.nl',
          tenantId: 'contoso.example',
          clientId: 'app-id',
        },
      }),
    );
    expect(msg).toContain('missing clientSecret');
    expect(msg).not.toContain('tenantId,');
  });

  it('accepts a graph source carrying the full registration, with no host at all', () => {
    const result = CreateMappingSchema.safeParse(
      body({
        sourceType: 'graph',
        sourceConfig: {
          username: 'mailbox@example.nl',
          tenantId: 'contoso.example',
          clientId: 'app-id',
          clientSecret: 'shh',
        },
      }),
    );
    expect(result.success).toBe(true);
  });

  it('refuses an imap source without a server, naming host and port', () => {
    const msg = refusalText(body({ sourceConfig: { username: 'a@example.nl' } }));
    expect(msg).toContain("An 'imap' source connects to a server");
    expect(msg).toContain('host and port');
  });
});

describe('cron schedule — garbage is refused with the reason and the fallback named', () => {
  it('refuses free text, naming the five fields and the silent fallback it prevents', () => {
    const msg = refusalText(body({ syncConfig: { domains: ['email'], schedule: 'every day' } }));
    expect(msg).toContain('five fields');
    expect(msg).toContain('every 15 minutes');
    expect(msg).toContain('silently ignoring');
  });

  it('refuses an out-of-range field with the field named', () => {
    const msg = refusalText(
      body({ syncConfig: { domains: ['email'], schedule: '61 * * * *' } }),
    );
    expect(msg).toContain('minute');
    expect(msg).toContain('0-59');
  });

  it('a valid cron round-trips; an omitted one stays legal (the default applies)', () => {
    const withCron = CreateMappingSchema.safeParse(
      body({ syncConfig: { domains: ['email'], schedule: '0 2 * * *' } }),
    );
    expect(withCron.success).toBe(true);
    if (withCron.success) expect(withCron.data.syncConfig.schedule).toBe('0 2 * * *');

    expect(CreateMappingSchema.safeParse(body()).success).toBe(true);
  });
});

describe('an account is saved as it is named, without what nobody can see in it', () => {
  // An address pasted from an address book or a web page carries marks no
  // screen shows. Saved with one, a link signed the right person in and the
  // first pass was refused under a name the provider does not know.
  const NAME = '\u202a anna@exam\u200bple.org\u202c';

  it('at create, on both sides, and in the login of a mailbox apart', () => {
    const made = CreateMappingSchema.parse(
      body({
        sourceType: 'google',
        sourceConfig: { username: NAME, clientId: 'c', clientSecret: 's', refreshToken: 'r' },
        targetType: 'infomaniak',
        syncConfig: { domains: ['contact'] },
        targetConfig: {
          host: 'sync.infomaniak.com',
          port: 443,
          username: '\ufeffkim@example.nl',
          password: ' as typed\u200b',
          mailUsername: 'kim\u00ad@example.nl',
          mailPassword: 'too ',
        },
      }),
    );
    expect(made.sourceConfig.username).toBe('anna@example.org');
    expect(made.targetConfig).toMatchObject({
      username: 'kim@example.nl',
      password: ' as typed\u200b',
      mailUsername: 'kim@example.nl',
      mailPassword: 'too ',
    });
    // The migration's own account on a connection several share, too.
    expect(sourceConfigOverride({ ...made, sourceConnectionId: 'x' } as never)).toMatchObject({ user: 'anna@example.org' });
  });

  it('and where a migration is changed; one that says no account says none', () => {
    const changed = UpdateMappingSchema.parse({ sourceConfig: { username: NAME }, targetConfig: { username: NAME } });
    expect(changed.sourceConfig?.username).toBe('anna@example.org');
    expect(changed.targetConfig?.username).toBe('anna@example.org');
    expect(UpdateMappingSchema.parse({ targetConfig: {} }).targetConfig).not.toHaveProperty('username');
  });

  it('keeps a character that makes it another account', () => {
    for (const username of ['anna+photos@example.org', 'anna_b@example.org', 'andré@example.org', 'AB12345']) {
      const made = CreateMappingSchema.parse(body({ sourceConfig: { host: 'src.example.nl', port: 993, username } }));
      expect(made.sourceConfig.username).toBe(username);
    }
  });
});

describe('a google-drive source (workplan 0042) — the same doors, its own refusals', () => {
  const drive = (over: Record<string, unknown> = {}) =>
    body({
      sourceType: 'google-drive',
      targetType: 'webdav',
      sourceConfig: {
        username: 'owner@example.nl',
        clientId: 'cid.apps.googleusercontent.com',
        clientSecret: 'cs',
        refreshToken: 'rt',
        ...((over.sourceConfig as Record<string, unknown>) ?? {}),
      },
      syncConfig: { domains: ['file'] },
      ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'sourceConfig')),
    });

  it('accepts the coherent shape: drive → webdav, file domain, three credentials', () => {
    expect(CreateMappingSchema.safeParse(drive()).success).toBe(true);
  });

  it('refuses a missing refresh token, pointing at the guide', () => {
    const msg = refusalText(
      drive({ sourceConfig: { refreshToken: undefined } }),
    );
    expect(msg).toContain('refreshToken');
    expect(refusalGuides(drive({ sourceConfig: { refreshToken: undefined } }))).toEqual(['google#own-app']);
  });

  it('refuses non-file domains — the credential reads the Drive API only', () => {
    const msg = refusalText(drive({ syncConfig: { domains: ['file', 'email'] } }));
    expect(msg).toContain("'email'");
    expect(msg).toContain('Drive API only');
    expect(msg).toContain('separate mapping');
  });

  it('refuses a nativeFilePolicy the shared parser refuses, in ITS words (hard rule 5)', () => {
    // The exact sentence the appliance prints for the same mistake in a
    // mapping file — one authority, both editions.
    const msg = refusalText(
      drive({ sourceConfig: { nativeFilePolicy: 'export-html' } }),
    );
    expect(msg).toContain('nativeFilePolicy');
    expect(msg).toMatch(/refuse|export-office|export-pdf/);
  });

  it('still refuses an incoherent TARGET for the file domain', () => {
    const msg = refusalText(drive({ targetType: 'caldav' }));
    expect(msg).toContain('CalDAV');
    expect(msg).toContain("'file'");
  });
});

describe('a gmail source (workplan 0044) — the Drive credential shape, the mail domain', () => {
  const gmail = (over: Record<string, unknown> = {}) =>
    body({
      sourceType: 'gmail',
      targetType: 'jmap',
      sourceConfig: {
        username: 'owner@gmail.com',
        clientId: 'cid.apps.googleusercontent.com',
        clientSecret: 'cs',
        refreshToken: 'rt',
        ...((over.sourceConfig as Record<string, unknown>) ?? {}),
      },
      syncConfig: { domains: ['email'] },
      ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'sourceConfig')),
    });

  it('accepts the coherent shape: gmail → jmap, email domain, three credentials', () => {
    expect(CreateMappingSchema.safeParse(gmail()).success).toBe(true);
  });

  it('refuses a missing refresh token, naming the MAIL scope the consent must carry', () => {
    // The operator most likely here already set up Drive with the same OAuth
    // client — and a Drive-consented token answers invalid_scope at mint time.
    const msg = refusalText(gmail({ sourceConfig: { refreshToken: undefined } }));
    expect(msg).toContain('refreshToken');
    expect(msg).toContain('https://mail.google.com/');
    expect(refusalGuides(gmail({ sourceConfig: { refreshToken: undefined } }))).toEqual(['google#own-app']);
  });

  it('accepts an app password INSTEAD of the trio, for a personal account (0089 T7)', () => {
    const appPasswordOnly = gmail({
      sourceConfig: {
        clientId: undefined,
        clientSecret: undefined,
        refreshToken: undefined,
        appPassword: 'abcd efgh ijkl mnop',
      },
    });
    expect(CreateMappingSchema.safeParse(appPasswordOnly).success).toBe(true);
  });

  it('does not accept a BLANK app password as a credential', () => {
    // An empty field is not a choice. Accepting it would create a mapping that
    // authenticates as the empty string and fails at Gmail — which reads as
    // "Gmail rejected us" rather than "you left it blank".
    const msg = refusalText(
      gmail({
        sourceConfig: {
          clientId: undefined,
          clientSecret: undefined,
          refreshToken: undefined,
          appPassword: '   ',
        },
      }),
    );
    expect(msg).toContain('clientId');
  });

  it('names the app password as an ALTERNATIVE, with what it costs (0089 T7)', () => {
    const msg = refusalText(gmail({ sourceConfig: { refreshToken: undefined } }));
    // Naming the shorter road without naming its price would be a
    // recommendation dressed as a fact.
    expect(msg).toContain('appPassword');
    expect(msg).toContain('recommends against');
    expect(msg).toContain('2-step verification');
    expect(msg).toContain('does not exist on a Workspace account');
  });

  it('refuses non-email domains — the credential reads mail only', () => {
    const msg = refusalText(gmail({ syncConfig: { domains: ['email', 'file'] } }));
    expect(msg).toContain("'file'");
    expect(msg).toContain('mail only');
    expect(msg).toContain('separate mapping');
  });

  it('still refuses an incoherent TARGET for the email domain', () => {
    const msg = refusalText(gmail({ targetType: 'webdav' }));
    expect(msg).toContain('WebDAV');
    expect(msg).toContain("'email'");
  });
});

describe('the google-calendar and google-contacts sources (workplan 0045)', () => {
  const googleDav = (
    sourceType: 'google-calendar' | 'google-contacts',
    over: Record<string, unknown> = {},
  ) =>
    body({
      sourceType,
      targetType: sourceType === 'google-calendar' ? 'caldav' : 'carddav',
      sourceConfig: {
        username: 'owner@example.com',
        clientId: 'cid.apps.googleusercontent.com',
        clientSecret: 'cs',
        refreshToken: 'rt',
        ...((over.sourceConfig as Record<string, unknown>) ?? {}),
      },
      syncConfig: { domains: [sourceType === 'google-calendar' ? 'calendar' : 'contact'] },
      ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'sourceConfig')),
    });

  it('accepts the coherent shapes: calendar → caldav, contacts → carddav', () => {
    expect(CreateMappingSchema.safeParse(googleDav('google-calendar')).success).toBe(true);
    expect(CreateMappingSchema.safeParse(googleDav('google-contacts')).success).toBe(true);
  });

  it('refuses a missing refresh token naming the product\'s OWN scope', () => {
    const cal = refusalText(googleDav('google-calendar', { sourceConfig: { refreshToken: undefined } }));
    expect(cal).toContain('auth/calendar');
    const card = refusalText(googleDav('google-contacts', { sourceConfig: { refreshToken: undefined } }));
    expect(card).toContain('auth/carddav');
  });

  it('refuses domains beyond the pinned one — the consent reads one product', () => {
    const msg = refusalText(googleDav('google-calendar', { syncConfig: { domains: ['calendar', 'email'] } }));
    expect(msg).toContain('Google Calendar');
    expect(msg).toContain("'email'");
    expect(msg).toContain('separate mapping');
  });
});

describe('targetFolderPrefix — refused in the shared parser\'s words (hard rule 5)', () => {
  it('accepts a clean prefix and the empty default', () => {
    expect(CreateMappingSchema.safeParse(body({ targetFolderPrefix: 'Gmail' })).success).toBe(true);
    expect(CreateMappingSchema.safeParse(body()).success).toBe(true);
  });

  it("refuses '..' with the sentence the appliance's config loader uses", () => {
    const msg = refusalText(body({ targetFolderPrefix: 'a/../b' }));
    expect(msg).toContain('targetFolderPrefix');
    expect(msg).toContain('escape');
  });

  it('refuses a backslash, naming the separator rule', () => {
    const msg = refusalText(body({ targetFolderPrefix: 'Gmail\\INBOX' }));
    expect(msg).toContain('separator');
  });
});

describe("throttleConfig — the operator's, refused on managed (0143 T2c)", () => {
  // Until 0143 T2c this door accepted a clean config and refused a garbage
  // one in the appliance parser's words. On managed the setting is not the
  // organisation's: one tester's value spends a budget every organisation
  // shares. The appliance still reads it from its owner's mapping file.
  it('refuses a clean config, saying whose setting it is', () => {
    const msg = refusalText(body({ throttleConfig: { maxConcurrent: 2, requestsPerSecond: 5 } }));
    expect(msg).toContain('set by the operator of this service');
  });

  it('refuses a garbage one the same way, and still accepts a body without one', () => {
    expect(refusalText(body({ throttleConfig: { maxConcurrent: 'fast' } }))).toContain(
      'set by the operator of this service',
    );
    expect(CreateMappingSchema.safeParse(body()).success).toBe(true);
  });

  it('is refused on the update door too, rather than taken and ignored', () => {
    const result = UpdateMappingSchema.safeParse({ throttleConfig: { requestsPerSecond: 50 } });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message).join(' ')).toContain('set by the operator of this service');
    expect(UpdateMappingSchema.safeParse({ status: 'paused' }).success).toBe(true);
  });
});

describe('domain-wide delegation (ADR-0033) — a key selects the second flow', () => {
  const KEY = '{"type":"service_account","client_email":"m@p.iam.gserviceaccount.com","private_key":"---"}';

  it('accepts a google source with ONLY a service-account key and a username — no OAuth trio', () => {
    const result = CreateMappingSchema.safeParse(
      body({
        sourceType: 'gmail',
        targetType: 'jmap',
        sourceConfig: { username: 'anna@example.nl', serviceAccountKey: KEY },
        syncConfig: { domains: ['email'] },
      }),
    );
    expect(result.success).toBe(true);
  });

  it('a drive DWD source without a username is refused — one subject per mapping', () => {
    const msg = refusalText(
      body({
        sourceType: 'google-drive',
        targetType: 'webdav',
        sourceConfig: { username: '', serviceAccountKey: KEY },
        syncConfig: { domains: ['file'] },
      }),
    );
    expect(msg).toContain('NAMED user');
    expect(msg).toContain('one subject per mapping');
  });

  it('without a key, the refresh-token refusals still fire unchanged', () => {
    const msg = refusalText(
      body({
        sourceType: 'gmail',
        targetType: 'jmap',
        sourceConfig: { username: 'anna@example.nl' },
        syncConfig: { domains: ['email'] },
      }),
    );
    expect(msg).toContain('refreshToken');
  });
});

describe("a dropbox source (workplan 0055) — the trio shape, Dropbox's words in the refusal", () => {
  const dropbox = (over: Record<string, unknown> = {}) =>
    body({
      sourceType: 'dropbox',
      targetType: 'webdav',
      sourceConfig: {
        username: 'owner@example.nl',
        clientId: 'app-key',
        clientSecret: 'app-secret',
        refreshToken: 'rt',
        ...((over.sourceConfig as Record<string, unknown>) ?? {}),
      },
      syncConfig: { domains: ['file'] },
      ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'sourceConfig')),
    });

  it('accepts the coherent shape: dropbox → webdav, file domain, three credentials', () => {
    expect(CreateMappingSchema.safeParse(dropbox()).success).toBe(true);
  });

  it("refuses a missing refresh token, naming Dropbox's own vocabulary and the guide", () => {
    const msg = refusalText(dropbox({ sourceConfig: { refreshToken: undefined } }));
    expect(msg).toContain('refreshToken');
    expect(msg).toContain('App key');
    expect(refusalGuides(dropbox({ sourceConfig: { refreshToken: undefined } }))).toEqual(['dropbox#own-app']);
  });

  it('refuses non-file domains — the credential reads the Dropbox API only', () => {
    const msg = refusalText(dropbox({ syncConfig: { domains: ['file', 'email'] } }));
    expect(msg).toContain("'email'");
    expect(msg).toContain('Dropbox API only');
  });

  it('still refuses an incoherent TARGET for the file domain', () => {
    const msg = refusalText(dropbox({ targetType: 'caldav' }));
    expect(msg).toContain('CalDAV');
    expect(msg).toContain("'file'");
  });
});

describe('a box source (workplan 0056) — the CCG shape: NO refresh token, a numeric subject', () => {
  const box = (over: Record<string, unknown> = {}) =>
    body({
      sourceType: 'box',
      targetType: 'webdav',
      sourceConfig: {
        username: 'owner@example.nl',
        clientId: 'box-client-id',
        clientSecret: 'box-client-secret',
        userId: '1234567890',
        ...((over.sourceConfig as Record<string, unknown>) ?? {}),
      },
      syncConfig: { domains: ['file'] },
      ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'sourceConfig')),
    });

  it('accepts the coherent shape: box → webdav, file domain, id + secret + subject', () => {
    expect(CreateMappingSchema.safeParse(box()).success).toBe(true);
  });

  it('does NOT demand a refresh token — Box rotates them, so none is stored', () => {
    // The same body with no refreshToken anywhere must parse; a schema that
    // quietly demanded the trio here would re-create the break-on-second-pass
    // failure the CCG choice exists to avoid.
    const parsed = CreateMappingSchema.safeParse(box());
    expect(parsed.success).toBe(true);
  });

  it('refuses a missing subject user id, naming the guide', () => {
    const msg = refusalText(box({ sourceConfig: { userId: undefined } }));
    expect(msg).toContain('userId');
    expect(msg).toContain('NUMERIC Box user id');
    expect(refusalGuides(box({ sourceConfig: { userId: undefined } }))).toEqual(['box#connect']);
  });

  it('refuses non-file domains — the credential reads the Box API only', () => {
    const msg = refusalText(box({ syncConfig: { domains: ['file', 'calendar'] } }));
    expect(msg).toContain("'calendar'");
    expect(msg).toContain('Box API only');
  });
});

describe('reusing a stored connection (workplan 0064)', () => {
  const reused = (over: Record<string, unknown> = {}) =>
    body({
      sourceType: 'box',
      targetType: 'webdav',
      sourceConnectionId: '11111111-1111-4111-8111-111111111111',
      sourceConfig: {
        // Only WHICH mailbox and WHOSE files — the credentials live on the
        // connection, but the Box subject never can (workplan 0067).
        username: 'owner@example.nl',
        userId: '12345678',
        ...((over.sourceConfig as Record<string, unknown>) ?? {}),
      },
      syncConfig: { domains: ['file'] },
      ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'sourceConfig')),
    });

  it('accepts a source with NO credentials, because the connection carries them', () => {
    // The whole point: "pick the Box connection you added last week" must not
    // require re-pasting its client secret.
    expect(CreateMappingSchema.safeParse(reused()).success).toBe(true);
  });

  it('still refuses an incoherent domain — that is about the mapping, not the credential', () => {
    const msg = refusalText(reused({ syncConfig: { domains: ['file', 'email'] } }));
    expect(msg).toContain("'email'");
  });

  it('still demands the credentials when NOT reusing', () => {
    const guides = refusalGuides(
      body({
        sourceType: 'box',
        targetType: 'webdav',
        sourceConfig: { username: 'owner@example.nl' },
        syncConfig: { domains: ['file'] },
      }),
    );
    expect(guides).toEqual(['box#connect']);
  });

  it('refuses a connection id that is not a uuid rather than looking it up', () => {
    expect(
      CreateMappingSchema.safeParse(reused({ sourceConnectionId: 'not-a-uuid' })).success,
    ).toBe(false);
  });

  it('still demands the Box subject, which no connection can supply (0067)', () => {
    // Reuse drops the CREDENTIAL demands. It must not drop this one: with no
    // userId the override is empty, the merge falls back to the connection's
    // stored subject, and the migration reads whoever that connection was
    // first created for — silently, and with a green light.
    const msg = refusalText(reused({ sourceConfig: { userId: undefined } }));
    expect(msg).toContain('userId');
    expect(msg).toContain('not whose files to read');
    // Where the number is: the guide's own step, beside the words (0148 T7).
    expect(refusalGuides(reused({ sourceConfig: { userId: undefined } }))).toEqual(['box#user-id']);
  });
});

describe('what a reused connection lets a mapping override (workplan 0067)', () => {
  it('keeps only the per-mapping keys, never the server or the tenant', () => {
    // The bug this prevents: the override used to be the FULL connection
    // config, so once the wizard stopped asking for host/port on the reuse
    // path, `host: undefined` would be written over the connection's real
    // host by the key-by-key merge in loadDomainConnections.
    expect(
      sourceConfigOverride({
        sourceType: 'imap',
        sourceConfig: { username: 'anna@acme.example' } as never,
      }),
    ).toEqual({ user: 'anna@acme.example' });

    expect(
      sourceConfigOverride({
        sourceType: 'graph',
        sourceConfig: { username: 'anna@acme.example', tenantId: 'acme.onmicrosoft.com' } as never,
      }),
    ).toEqual({ mailbox: 'anna@acme.example' });

    expect(
      sourceConfigOverride({
        sourceType: 'box',
        sourceConfig: { userId: '12345678', clientId: 'id', clientSecret: 'shh' } as never,
      }),
    ).toEqual({ userId: '12345678' });
  });

  it('drops empty values, so a blank field means inherit and never blank-it', () => {
    expect(
      sourceConfigOverride({
        sourceType: 'google-drive',
        sourceConfig: { rootFolderId: '' } as never,
      }),
    ).toEqual({});
    expect(
      sourceConfigOverride({
        sourceType: 'dropbox',
        sourceConfig: { rootPath: '/Team' } as never,
      }),
    ).toEqual({ rootPath: '/Team' });
  });

  it('never carries a credential into the mapping row', () => {
    // Overrides are plaintext JSONB on mailbox_mapping. A secret reaching one
    // would be a secret stored unencrypted, so this asserts the shape rather
    // than trusting the switch above to keep omitting them.
    const secrets = ['clientSecret', 'refreshToken', 'serviceAccountKey', 'password'];
    for (const sourceType of [
      'imap',
      'oauth2',
      'graph',
      'google-drive',
      'gmail',
      'google-calendar',
      'google-contacts',
      'dropbox',
      'box',
    ] as const) {
      const out = sourceConfigOverride({
        sourceType,
        sourceConfig: {
          username: 'anna@acme.example',
          userId: '1',
          clientId: 'id',
          clientSecret: 'shh',
          refreshToken: '1//tok',
          serviceAccountKey: '{"private_key":"x"}',
          password: 'hunter2',
        } as never,
      });
      for (const s of secrets) expect(Object.keys(out)).not.toContain(s);
    }
  });
});

/**
 * WHERE THE TARGET IS, PER TARGET TYPE (2026-09-07).
 *
 * `targetConfig` demanded a host and a port for every target there is, which
 * was true until `nextcloud` — whose DAV root is always behind
 * `/remote.php/dav`, so its door asks for the base URL and no host at all.
 * The two disagreed, and the disagreement was fatal in the quietest way: the
 * wizard's Nextcloud card could be filled in completely and the create was
 * refused for a missing `targetConfig.host` nobody had been asked for.
 *
 * The demand moved to where the type is visible. It did not weaken: every
 * other target is still refused without a server to reach.
 */
describe('a nextcloud target is reached at its base URL (2026-09-07)', () => {
  const nextcloud = (targetConfig: Record<string, unknown>) =>
    body({
      targetType: 'nextcloud',
      targetConfig,
      syncConfig: { domains: ['file'] },
      sourceType: 'dropbox',
      sourceConfig: {
        username: 'a@example.nl',
        clientId: 'k',
        clientSecret: 's',
        refreshToken: 'r',
      },
    });

  it('accepts a url with no host and no port', () => {
    const parsed = CreateMappingSchema.safeParse(
      nextcloud({
        url: 'https://cloud.example.com/remote.php/dav',
        username: 'anna',
        password: 'x',
      }),
    );
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
  });

  it('refuses it without one, and the sentence says what a base URL looks like', () => {
    const parsed = CreateMappingSchema.safeParse(
      nextcloud({ username: 'anna', password: 'x' }),
    );
    expect(parsed.success).toBe(false);
    const message = parsed.error?.issues.map((i) => i.message).join(' ') ?? '';
    expect(message).toContain('/remote.php/dav');
    // ...and it does not ask for the two fields the door never showed.
    expect(message).not.toContain('targetConfig.host');
  });

  it('still refuses every OTHER target type with no host or port', () => {
    for (const targetType of ['jmap', 'imap', 'caldav', 'carddav', 'webdav', 'soverin', 'cirrux']) {
      const parsed = CreateMappingSchema.safeParse(
        body({
          targetType,
          targetConfig: { username: 'anna', password: 'x' },
          syncConfig: { domains: targetType === 'imap' || targetType === 'jmap' ? ['email'] : ['file'] },
        }),
      );
      expect(parsed.success, `${targetType} was accepted with no server`).toBe(false);
      const message = parsed.error?.issues.map((i) => i.message).join(' ') ?? '';
      expect(message, targetType).toContain('targetConfig.host');
      expect(message, targetType).toContain('targetConfig.port');
    }
  });
});

/**
 * NO "YOUR OWN" WHERE THE DEPLOYMENT CARRIES THE APP (workplan 0148 T2 (d),
 * owner decision D2).
 *
 * With the deployment's Google client or Dropbox app configured, the door
 * asks only for the refresh token — and its refusal still opened "authenticates
 * with your own Google Cloud OAuth client", telling a tester on managed to go
 * and create what the service already has. The refusal branches on the same
 * fact now (`providerClientFacts()`), names the token and the button, and
 * stays English, as a refusal is (i18n boundary, refusal class). The cases
 * above are the other branch: no deployment app, today's sentences.
 */
describe("the refusals where this service carries the provider's app (0148 T2 (d))", () => {
  const DEPLOYMENT = {
    GOOGLE_OAUTH_CLIENT_ID: 'deployment.apps.googleusercontent.com',
    GOOGLE_OAUTH_CLIENT_SECRET: 'deployment-google-secret',
    DROPBOX_OAUTH_CLIENT_ID: 'deployment-app-key',
    DROPBOX_OAUTH_CLIENT_SECRET: 'deployment-app-secret',
  };
  const WATCHED = Object.keys(DEPLOYMENT) as Array<keyof typeof DEPLOYMENT>;
  const before = Object.fromEntries(WATCHED.map((k) => [k, process.env[k]]));
  beforeEach(() => {
    Object.assign(process.env, DEPLOYMENT);
  });
  afterEach(() => {
    for (const k of WATCHED) {
      if (before[k] === undefined) delete process.env[k];
      else process.env[k] = before[k];
    }
  });

  /** A create that is missing only the refresh token, the pair left to the deployment. */
  const onlyTokenMissing = (sourceType: string, targetType: string, domains: string[]) =>
    body({
      sourceType,
      targetType,
      sourceConfig: { username: 'owner@example.nl' },
      syncConfig: { domains },
    });

  const cases: ReadonlyArray<[string, string, string[], 'Google' | 'Dropbox']> = [
    ['google-drive', 'webdav', ['file'], 'Google'],
    ['gmail', 'jmap', ['email'], 'Google'],
    ['google-calendar', 'caldav', ['calendar'], 'Google'],
    ['google-contacts', 'carddav', ['contact'], 'Google'],
    ['google', 'caldav', ['calendar'], 'Google'],
    ['dropbox', 'webdav', ['file'], 'Dropbox'],
  ];

  for (const [sourceType, targetType, domains, provider] of cases) {
    it(`a '${sourceType}' create missing only the refresh token is refused without "your own"`, () => {
      const msg = refusalText(onlyTokenMissing(sourceType, targetType, domains));
      expect(msg).toContain('refreshToken');
      expect(msg).not.toMatch(/your own/i);
      expect(msg).toContain(`this service has its own ${provider} app`);
      expect(msg).toContain(`Connect with ${provider}`);
      // Never a value from the environment.
      expect(msg).not.toContain('deployment-');
    });
  }

  it('asks for nothing else: the token alone completes the create', () => {
    for (const [sourceType, targetType, domains] of cases) {
      const ok = body({
        sourceType,
        targetType,
        sourceConfig: { username: 'owner@example.nl', refreshToken: 'rt' },
        syncConfig: { domains },
      });
      expect(CreateMappingSchema.safeParse(ok).success, sourceType).toBe(true);
    }
  });
});
