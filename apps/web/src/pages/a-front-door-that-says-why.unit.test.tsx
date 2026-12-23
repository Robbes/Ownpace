// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FRONT DOOR THAT SAYS WHY (2026-12-23).
 *
 * The four pages somebody meets before they are in, asking for access, signing
 * in, coming back from the sign-in service and answering an invitation, showed
 * a failed request in the transport's English: *Request failed with status
 * code 429*, *Failed to fetch*. The server's sentence was in the answer, in
 * both languages, and a fault's reference with it, and neither was read.
 *
 * What this holds, on each page and in each language, over the real clients
 * with the wire stood in for:
 *
 *  - a refusal is the server's sentence, in the reader's language;
 *  - a fault on our side is said in the reader's language, with its reference;
 *  - no answer at all is said as that;
 *  - and what a form's check refused is the page's own line, never the
 *    schema's English;
 *  - and never the transport's words.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';

vi.mock('../services/oidc.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/oidc.ts')>();
  const config = { issuer: 'https://id.example.org', clientId: 'web' };
  return {
    ...actual,
    // A build that has an issuer, which this one has not (`configFrom`).
    oidcConfig: () => config,
    beginSignIn: () => actual.beginSignIn(config),
    completeSignIn: vi.fn(async () => 'the-token'),
  };
});
vi.mock('../services/auth-mode.ts', () => ({
  fetchAuthMode: vi.fn(async () => ({ mode: 'managed', acceptsSeedToken: false })),
}));
// The build stamp asks the server what it runs; not this file's subject.
vi.mock('../components/BuildStamp.tsx', () => ({ default: () => null }));

import apiClient, { signInClient } from '../services/api.ts';
import { __resetDiscoveryForTests } from '../services/oidc.ts';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import { useAuthStore } from '../stores/auth-store.ts';
import AuthCallback from './AuthCallback.tsx';
import Invitations from './Invitations.tsx';
import Login from './Login.tsx';
import RequestAccess from './RequestAccess.tsx';

type Locale = 'en' | 'nl';
const LANGUAGES: Locale[] = ['en', 'nl'];

/** What the wire answers: a status and a body, or nothing at all. */
type Answer = { readonly status: number; readonly data: unknown } | 'nothing';

/** Every request fails with `answer`, as axios makes a failure of it. */
function theWireAnswers(answer: Answer): void {
  const adapter = async (config: InternalAxiosRequestConfig): Promise<never> => {
    if (answer === 'nothing') throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);
    throw new AxiosError(`Request failed with status code ${answer.status}`, AxiosError.ERR_BAD_REQUEST, config, {}, {
      status: answer.status,
      statusText: '',
      headers: {},
      config,
      data: answer.data,
    });
  };
  for (const client of [apiClient, signInClient] as AxiosInstance[]) client.defaults.adapter = adapter;
}

const TOO_MANY = {
  status: 429,
  data: { error: 'rate_limited', message: 'That is more than we expected.', messageNl: 'Dat is meer dan wij verwachtten.' },
} as const;
const OUR_FAULT = {
  status: 500,
  data: {
    error: 'failed',
    message:
      'Something went wrong reading this — this is a fault on our side, not something your input caused. ' +
      'Reference 0a1b2c3d: mention it when you contact us.',
  },
} as const;

/** What each failure is said as, whichever page meets it. */
const SAID: ReadonlyArray<[string, Answer, Record<Locale, string>]> = [
  ['a refusal', TOO_MANY, { en: TOO_MANY.data.message, nl: TOO_MANY.data.messageNl }],
  [
    'a fault on our side',
    OUR_FAULT,
    {
      en: STRINGS.en['answer.fault'].replace('{reference}', '0a1b2c3d'),
      nl: STRINGS.nl['answer.fault'].replace('{reference}', '0a1b2c3d'),
    },
  ],
  ['no answer', 'nothing', { en: STRINGS.en['answer.unreachable'], nl: STRINGS.nl['answer.unreachable'] }],
];

function open(path: string, locale: Locale): void {
  window.localStorage.setItem('ownpace.locale', locale);
  render(
    <LocaleProvider>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/request-access" element={<RequestAccess />} />
            <Route path="/login" element={<Login />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/invitations" element={<Invitations />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

/** Each page, up to the request that fails. */
const PAGES: ReadonlyArray<[string, (locale: Locale) => Promise<void> | void]> = [
  [
    'asking for access',
    async (locale) => {
      open('/request-access?email=marieke%40example.org', locale);
      await userEvent.click(screen.getByRole('button', { name: STRINGS[locale]['access.submit'] }));
    },
  ],
  ['coming back from the sign-in service', (locale) => open('/auth/callback?code=c&state=s', locale)],
  [
    'an invitation',
    (locale) => {
      useAuthStore.getState().login({ id: 'sub-1', email: 'marieke@example.org', name: 'marieke', role: '' }, '', false, 0);
      open('/invitations', locale);
    },
  ],
];

const TRANSPORT = /status code|Network Error|Failed to fetch|\bAxiosError\b/;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  __resetDiscoveryForTests();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useAuthStore.getState().logout();
  window.localStorage.clear();
});

describe.each(PAGES)('%s, when the request fails', (_page, reach) => {
  describe.each(LANGUAGES)('in %s', (locale) => {
    it.each(SAID)('says %s in words the reader knows', async (_what, answer, said) => {
      theWireAnswers(answer);
      await reach(locale);
      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain(said[locale]);
      expect(document.body.textContent).not.toMatch(TRANSPORT);
    });
  });
});

describe('the sign-in page, when the sign-in service does not answer', () => {
  it.each(LANGUAGES)('says so in %s, and keeps the browser’s own words for the console', async (locale) => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    open('/login', locale);
    await userEvent.click(await screen.findByRole('button', { name: STRINGS[locale]['login.withProvider'] }));

    expect((await screen.findByRole('alert')).textContent).toBe(STRINGS[locale]['login.oidcFailed']);
    expect(document.body.textContent).not.toMatch(TRANSPORT);
    expect(console.warn).toHaveBeenCalledWith(expect.anything(), expect.stringContaining('Failed to fetch'));
  });
});

describe('the sign-in page, in a browser that keeps nothing for this site', () => {
  it.each(LANGUAGES)('says in %s what to allow, not the browser’s own sentence', async (locale) => {
    const refused = () => {
      throw new DOMException("Failed to read the 'sessionStorage' property from 'Window': Access is denied.", 'SecurityError');
    };
    vi.stubGlobal('sessionStorage', { getItem: refused, setItem: refused, removeItem: refused });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          issuer: 'https://id.example.org',
          authorization_endpoint: 'https://id.example.org/oauth/v2/authorize',
          token_endpoint: 'https://id.example.org/oauth/v2/token',
        }),
      })),
    );
    open('/login', locale);
    await userEvent.click(await screen.findByRole('button', { name: STRINGS[locale]['login.withProvider'] }));

    expect((await screen.findByRole('alert')).textContent).toBe(STRINGS[locale]['login.oidc.nothingKept']);
    expect(document.body.textContent).not.toMatch(/sessionStorage/);
  });
});

describe('asking for access, when what was filled in is refused', () => {
  it.each(LANGUAGES)('says the page’s own line in %s, not the schema’s English', async (locale) => {
    theWireAnswers({
      status: 400,
      data: { error: 'invalid_body', message: 'Invalid email address', details: [{ path: ['email'], message: 'Invalid email address' }] },
    });
    open('/request-access?email=marieke%40example', locale);
    await userEvent.click(screen.getByRole('button', { name: STRINGS[locale]['access.submit'] }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(`${STRINGS[locale]['access.failed']} ${STRINGS[locale]['access.checkFields']}`);
  });
});
