// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A NOTICE WHEREVER A TESTER'S DATA IS COLLECTED (workplan 0139 T4).
 *
 * The readiness review of 2026-09-23 found that a tester could hand us data
 * on three screens and be shown no privacy policy on any of them. The grant
 * page linked both texts (#1137) and nothing else did:
 *
 *  - **the request form** (`RequestAccess.tsx`) keeps an address, a name, an
 *    organisation and a note in the person's own words, and said one line
 *    about why, with no link and no word on how long (privacy §4.4 and §9
 *    say both);
 *  - **the Connect buttons** (`ProviderConsentPanel`, which the account form
 *    draws on *Start a migration* and on the Accounts page; the wizard's own
 *    button shared its `ConsentLines` until it retired, 0153 D5) hand us the
 *    keys to a whole mailbox, and `docs/google-oauth-verification.md` §5 requires *"Links to
 *    the privacy policy and terms sit beside the button, not in a footer."*;
 *  - **the report form** (`ReportProblem.tsx`) sends a description, a
 *    screenshot and a list of facts to the support mailbox, and said what it
 *    sends without saying under what policy.
 *
 * So each of them links the policy, in the reader's language, at the address
 * `services/legal-links.ts` makes, beside what it collects: the request form
 * under the form, with the Alpha conditions too where the alpha runs; the
 * Connect panel beside its button, with the terms; the report form in the box
 * that lists what goes with the report. Each opens in a new tab, so what was
 * typed into the form is still there when the reader comes back.
 *
 * THE ADDRESS IS THE MODULE'S, AND THE MODULE IS PROVED TO BE READ. The
 * module is wrapped here so its default is the OTA test site rather than the
 * production one: a page that wrote the production address itself would show
 * a link this file does not find. `scripts/a-policy-link-that-answers` holds
 * the module to the files the site build writes.
 *
 * The appliance shows none of the Connect links: its owner runs it, and this
 * policy is not theirs (the share mail's rule, `privacy-policy-link.ts`). The
 * request and report forms are managed-only routes already.
 *
 * It failed on the code before 0139 T4's notices were built: none of the three
 * linked anything, and `access.privacy` named no period.
 */
import React from 'react';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { credentialFieldsFor } from '@openmig/shared';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS, type Locale } from '../i18n/strings.ts';
import { useAuthStore } from '../stores/auth-store.ts';
import type * as LegalLinks from '../services/legal-links.ts';

const { OTA, editionFlag, clients, getMock } = vi.hoisted(() => ({
  /** The OTA stack's test site: the module's default for every page under test. */
  OTA: { VITE_LEGAL_SITE_URL: 'https://www.ota.ownpace.eu' },
  editionFlag: { selfhost: false },
  clients: vi.fn(),
  getMock: vi.fn(),
}));

vi.mock('../services/legal-links.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof LegalLinks>();
  return {
    ...actual,
    legalUrl: (page: LegalLinks.LegalPage, locale: Locale, source: LegalLinks.LegalSiteEnv = OTA) =>
      actual.legalUrl(page, locale, source),
    legalLinks: (locale: Locale, source: LegalLinks.LegalSiteEnv = OTA) => actual.legalLinks(locale, source),
  };
});

vi.mock('../services/edition.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/edition.ts')>();
  return { ...actual, isSelfHost: () => editionFlag.selfhost };
});

vi.mock('../services/mapping-service', () => ({
  mappingApi: {
    create: vi.fn(),
    googleAuthorize: vi.fn(),
    dropboxAuthorize: vi.fn(),
    microsoftAuthorize: vi.fn(),
    listSharedDrives: vi.fn(),
    listSharedFolders: vi.fn(),
    listDropboxSharedFolders: vi.fn(),
  },
  connectionsApi: {
    list: vi.fn().mockResolvedValue([]),
    add: vi.fn().mockResolvedValue({ ok: false, reason: 'not in this test' }),
    rotate: vi.fn(),
    test: vi.fn(),
  },
  providerAccountsApi: { get: vi.fn().mockResolvedValue({}) },
  providerClientsApi: { get: clients },
  setupApi: { get: vi.fn(), setStep: vi.fn() },
}));

vi.mock('../services/api.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/api.ts')>();
  return {
    ...actual,
    default: { get: (...args: unknown[]) => getMock(...args), post: vi.fn() },
  };
});

import RequestAccess from '../pages/RequestAccess.tsx';
import ReportProblem from '../pages/ReportProblem.tsx';
import { AccountForm } from './AccountForm.tsx';
import { ProviderConsentPanel, useProviderConsent } from './ProviderConsent.tsx';

const LOCALES: ReadonlyArray<Locale> = ['en', 'nl'];

/** The address the module makes for a text, in a language, on the site the pages were given. */
async function address(page: LegalLinks.LegalPage, locale: Locale): Promise<string> {
  const actual = await vi.importActual<typeof LegalLinks>('../services/legal-links.ts');
  return actual.legalUrl(page, locale, OTA);
}

/**
 * Every link to that address, on the page or inside one part of it; one is
 * expected where a notice belongs.
 */
const linksTo = (href: string, within: ParentNode = document): HTMLAnchorElement[] =>
  Array.from(within.querySelectorAll<HTMLAnchorElement>('a[href]')).filter((a) => a.href === href);

/**
 * The one link to a text, opened in a new tab, so a half-typed form is still
 * there afterwards. Looked for inside `within` where the page links the same
 * text twice: during the alpha the request page's note links the Alpha
 * conditions too (0131 T1 (b)), above the form, and the form's own notice is
 * the one this file is about.
 */
async function theLink(
  page: LegalLinks.LegalPage,
  locale: Locale,
  within: ParentNode = document,
): Promise<HTMLAnchorElement> {
  const href = await address(page, locale);
  const found = linksTo(href, within);
  expect(found, `no link to the ${page} text at ${href}, the address legal-links.ts makes, in ${locale}`).toHaveLength(1);
  const link = found[0]!;
  expect(link.target, `the ${page} link replaces the page it was opened from`).toBe('_blank');
  expect(link.rel).toMatch(/\bnoopener\b/);
  return link;
}

function wrap(locale: Locale, node: React.ReactNode, path: string, route: string) {
  globalThis.localStorage.setItem('ownpace.locale', locale);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <LocaleProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={route} element={node} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  globalThis.localStorage.clear();
  globalThis.sessionStorage.clear();
  editionFlag.selfhost = false;
  clients.mockResolvedValue({ google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' });
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  globalThis.localStorage.clear();
});

describe('the request form', () => {
  /**
   * The press the notice is about. The notice stood under it, in 12-pixel
   * grey, read after the press if at all. Since workplan 0189 T7 (small
   * finding b) it stands above it, in the form, in the page's own text size.
   */
  const submit = (locale: Locale) => screen.getByRole('button', { name: STRINGS[locale]['access.submit'] });

  for (const locale of LOCALES) {
    it(`${locale}: links the privacy policy in the form, above the button it is about`, async () => {
      wrap(locale, <RequestAccess />, '/request-access', '/request-access');
      const link = await theLink('privacy', locale);
      const button = submit(locale);
      expect(button.closest('form'), 'the link is not with the form it is about').toContainElement(link);
      expect(
        link.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
        'the link stands under the button',
      ).toBeTruthy();
    });

    it(`${locale}: during the alpha, the Alpha conditions beside it`, async () => {
      vi.stubEnv('VITE_OWNPACE_STAGE', 'alpha');
      wrap(locale, <RequestAccess />, '/request-access', '/request-access');
      // In the form: the alpha note above it links the conditions as well.
      const form = submit(locale).closest('form')!;
      const privacy = await theLink('privacy', locale, form);
      const alpha = await theLink('alpha', locale, form);
      expect(privacy.parentElement, 'the conditions are not beside the policy').toContainElement(alpha);
    });

    it(`${locale}: outside the alpha, the policy and no conditions`, async () => {
      wrap(locale, <RequestAccess />, '/request-access', '/request-access');
      await theLink('privacy', locale);
      expect(linksTo(await address('alpha', locale))).toHaveLength(0);
    });

    it(`${locale}: says how long a request is kept, as privacy §9 does`, () => {
      // Privacy §9's row: "While it is open. Declined: deleted 30 days after
      // our decision. Granted: kept with your account, and erased with it."
      const SAYS = {
        en: [/while your request is open/, /decline/, /30 days after our decision/, /grant/, /with your account/, /erased/],
        nl: [/zolang uw aanvraag openstaat/, /wijzen wij uw aanvraag af/i, /30 dagen na ons besluit/, /laten wij u toe/i, /bij uw account/, /gewist/],
      } as const;
      const line = STRINGS[locale]['access.privacy'];
      for (const says of SAYS[locale]) expect(line, `access.privacy in ${locale}`).toMatch(says);
      // One speaker, one word for it (the review of 2026-10-03). The first
      // sentence, from #1375, says "Wij", as the other `access.*` lines do; the
      // sentences added after it said "We" and "we", so the paragraph changed
      // voice halfway. Now it says "wij" throughout.
      if (locale === 'nl') expect(line, 'access.privacy says "we" where it says "wij"').not.toMatch(/\bwe\b/i);
      wrap(locale, <RequestAccess />, '/request-access', '/request-access');
      expect(screen.getByText(line)).toBeInTheDocument();
    });
  }
});

/** The Connections page's consent, without the page around it. */
const Panel: React.FC<{ type: string }> = ({ type }) => {
  const consent = useProviderConsent({
    role: 'source',
    type,
    fields: credentialFieldsFor('source', type),
    values: { username: 'owner@example.invalid' },
    onToken: () => {},
    onForget: () => {},
    refusalText: (e) => String(e),
  });
  return <ProviderConsentPanel consent={consent} />;
};

describe('the Connect buttons', () => {
  /** Both texts, beside the button: in the block the button sits in, not a footer. */
  async function bothBeside(button: HTMLElement, locale: Locale): Promise<void> {
    for (const page of ['privacy', 'terms'] as const) {
      const link = await theLink(page, locale);
      expect(button.parentElement, `the ${page} link is not beside the button`).toContainElement(link);
    }
  }

  for (const locale of LOCALES) {
    for (const type of ['google', 'microsoft', 'dropbox'] as const) {
      it(`${locale}: the consent panel links the privacy policy and the terms beside Connect with ${type}`, async () => {
        wrap(locale, <Panel type={type} />, '/connections', '/connections');
        const button = await screen.findByRole('button', {
          name: (STRINGS[locale] as Record<string, string>)[`account.${type}.connect`],
        });
        await bothBeside(button, locale);
      });
    }

    it(`${locale}: Start a migration's Google account says the same beside its button`, async () => {
      // The form the flow draws on *Connect your accounts*, where the wizard's
      // own button was until it retired (0153 D5).
      wrap(
        locale,
        <AccountForm
          role="source"
          type="google"
          variant="flow"
          values={{ username: 'owner@example.invalid' }}
          onValues={() => {}}
          displayName="Anna · Google"
          onDisplayName={() => {}}
          onAdded={() => {}}
          domains={['calendar', 'contact', 'task']}
        />,
        '/start',
        '/start',
      );
      const name = STRINGS[locale]['account.google.connect'];
      await waitFor(() => expect(screen.getByRole('button', { name })).toBeTruthy());
      await bothBeside(screen.getByRole('button', { name }), locale);
    });

    it(`${locale}: an appliance links neither, because this policy is not its owner's`, async () => {
      editionFlag.selfhost = true;
      wrap(locale, <Panel type="google" />, '/connections', '/connections');
      expect(await screen.findByRole('button', { name: STRINGS[locale]['account.google.connect'] })).toBeTruthy();
      expect(linksTo(await address('privacy', locale))).toHaveLength(0);
      expect(linksTo(await address('terms', locale))).toHaveLength(0);
    });
  }
});

/**
 * A PASSWORD THE MEMBER TYPES (workplan 0189 T4, F8). The notice stood beside
 * the Google, Microsoft and Dropbox buttons only. A card that takes a password
 * said nothing of what becomes of it and linked no policy, while a relative's
 * own password card says all of it. At each door where a member types one: the
 * account form on Accounts, and the same form in *Start a migration*.
 */
describe('a card that takes a password', () => {
  const KEPT = {
    en: 'We store it encrypted, and no screen shows it again. Whoever runs Ownpace’s server could technically read it. Delete the account under Accounts and our copy is gone.',
    nl: 'Wij bewaren het versleuteld, en geen scherm toont het nog. Wie de server van Ownpace beheert, kan het technisch gezien lezen. Verwijdert u het account onder Accounts, dan is onze kopie weg.',
  } as const;
  const form = (role: 'source' | 'target', type: string, variant?: 'flow') => (
    <AccountForm
      role={role}
      type={type}
      {...(variant ? { variant } : {})}
      values={{}}
      onValues={() => {}}
      displayName="Anna"
      onDisplayName={() => {}}
      onAdded={() => {}}
    />
  );
  const notice = () => document.querySelector<HTMLElement>('[data-password-notice]');

  for (const locale of LOCALES) {
    for (const [role, type] of [
      ['source', 'imap'],
      ['source', 'apple'],
      ['target', 'soverin'],
      ['target', 'nextcloud'],
    ] as const) {
      it(`${locale}: ${role} ${type} says what becomes of the password, and links the policy beside it`, async () => {
        wrap(locale, form(role, type), '/connections', '/connections');
        await waitFor(() => expect(notice()).not.toBeNull());
        expect(notice()!.textContent).toContain(KEPT[locale]);
        expect(notice()).toContainElement(await theLink('privacy', locale));
      });
    }

    it(`${locale}: and in Start a migration, on the same form`, async () => {
      wrap(locale, form('source', 'imap', 'flow'), '/start', '/start');
      await waitFor(() => expect(notice()).not.toBeNull());
      expect(notice()!.textContent).toContain(KEPT[locale]);
      expect(notice()).toContainElement(await theLink('privacy', locale));
    });

    it(`${locale}: stands under the password box, before the button that sends it`, async () => {
      wrap(locale, form('source', 'imap'), '/connections', '/connections');
      await waitFor(() => expect(notice()).not.toBeNull());
      const box = document.querySelector('input[type="password"]')!;
      const send = screen.getByRole('button', { name: STRINGS[locale]['connections.addAndTest'] });
      expect(box.compareDocumentPosition(notice()!) & Node.DOCUMENT_POSITION_FOLLOWING, 'the notice stands above the box').toBeTruthy();
      expect(notice()!.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING, 'the notice stands under the button').toBeTruthy();
    });

    it(`${locale}: a card that asks for no password says nothing of one`, async () => {
      wrap(locale, form('source', 'google'), '/connections', '/connections');
      await waitFor(() =>
        expect(screen.getByRole('button', { name: STRINGS[locale]['account.google.connect'] })).toBeTruthy(),
      );
      expect(notice()).toBeNull();
    });

    it(`${locale}: an appliance says nothing of Ownpace's server, which is not the one it runs on`, async () => {
      editionFlag.selfhost = true;
      wrap(locale, form('source', 'imap'), '/connections', '/connections');
      await waitFor(() => expect(document.querySelector('input[type="password"]')).not.toBeNull());
      expect(notice()).toBeNull();
    });
  }

  it('says what the privacy policy says: encrypted, the person who runs the machine, and gone when the account is deleted', async () => {
    // §4.1: "Encrypted at rest". §4.5: "The person who runs the machine can
    // technically reach the database, and the key that protects your
    // credentials." §9: "The access on a connection goes when you delete that
    // connection".
    expect(KEPT.en).toMatch(/encrypted/);
    expect(KEPT.en).toMatch(/Whoever runs Ownpace’s server could technically read it/);
    expect(KEPT.en).toMatch(/Delete the account .* our copy is gone/);
    expect(STRINGS.en['account.password.kept']).toBe(KEPT.en);
    expect(STRINGS.nl['account.password.kept']).toBe(KEPT.nl);
  });
});

describe('the report form', () => {
  beforeEach(() => {
    getMock.mockImplementation(async (url: string) => {
      if (url === '/problem-reports/available') return { data: { available: true } };
      if (url === '/problem-reports/preview') {
        return { data: { to: { kind: 'mail', addresses: ['support@ownpace.eu'] }, lines: ['Page: /mappings'] } };
      }
      throw new Error(`an unexpected GET ${url}`);
    });
    useAuthStore.setState({
      user: { id: 'u1', email: 'someone@example.invalid', name: 'Someone', role: 'owner' },
    });
  });

  for (const locale of LOCALES) {
    it(`${locale}: links the privacy policy beside what it says it sends`, async () => {
      wrap(locale, <ReportProblem />, '/report?from=%2Fmappings', '/report');
      const facts = await screen.findByText(STRINGS[locale]['report.facts']);
      const box = facts.closest('details')?.parentElement;
      expect(box, 'the box that says what is sent was not found').toBeTruthy();
      const link = await theLink('privacy', locale);
      expect(box, 'the policy is not beside what the form says it sends').toContainElement(link);
    });
  }
});
