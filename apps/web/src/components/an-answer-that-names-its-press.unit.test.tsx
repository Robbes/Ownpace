// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ANSWER THAT NAMES ITS PRESS (2026-12-24; workplan 0108 T8 (e), 0006 §AH).
 *
 * A page can offer *Connect with Google* more than once: each Google row on
 * Accounts, the form for a new account, and on *Start a migration* one door
 * for each account to connect. All of them listen for what a provider's window
 * posts back. The answer went to the door that had asked last, and since
 * 2026-12-23 only where it named the saved account that door was for. Two new
 * accounts name none, so with two windows open one could take the other's: a
 * Drive sign-in in the mail account's box, sent off to be stored. And of two
 * saved ones the first heard nothing, though its window had said it was done.
 *
 * Every press is given an address with a state of its own, and the server says
 * that state with the answer. So a door waits for its own press's, and:
 *
 *  - two doors at one provider each take their own, whichever comes first;
 *  - an answer is taken once, and one that names no press, or another's, is
 *    nobody's;
 *  - a press that is over takes nothing. Closed before the server had answered:
 *    its blank window is closed, no link is offered and no refusal is said.
 *    Pressed again: the window is the second press's, and stays so when the
 *    first one's address comes later.
 *
 * What this cannot prove: which window a browser opens. The page asks for one
 * window per provider (`consent-window.ts`), and a browser may open a second.
 */

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { credentialFieldsFor } from '@openmig/shared';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';

const { googleAuthorize } = vi.hoisted(() => ({ googleAuthorize: vi.fn() }));
vi.mock('../services/mapping-service', () => ({
  mappingApi: { googleAuthorize, dropboxAuthorize: vi.fn(), microsoftAuthorize: vi.fn() },
  providerClientsApi: { get: vi.fn().mockResolvedValue({ google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' }) },
  providerAccountsApi: { get: vi.fn().mockResolvedValue({}) },
}));

import { ProviderConsentPanel, useProviderConsent } from './ProviderConsent.tsx';

const landed = vi.fn();

/** One door: a new account of this kind, with the panel both real doors draw. */
const Door: React.FC<{ readonly type: 'gmail' | 'google-drive' }> = ({ type }) => {
  const consent = useProviderConsent({
    role: 'source',
    type,
    fields: credentialFieldsFor('source', type),
    values: { username: 'anna@example.org' },
    onToken: ({ refreshToken }) => landed(type, refreshToken),
    onForget: () => {},
    refusalText: () => 'the server refused',
  });
  return (
    <section aria-label={type}>
      <ProviderConsentPanel consent={consent} />
      <button type="button" onClick={consent.reset}>
        Close
      </button>
    </section>
  );
};

/** The server's answer to each press in turn, given when the test says so. */
interface Begun {
  readonly address: (state: string) => Promise<void>;
  readonly refuse: () => Promise<void>;
}
let begun: Begun[];

const page = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <LocaleProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Door type="gmail" />
          <Door type="google-drive" />
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
  await waitFor(() => {
    for (const type of ['gmail', 'google-drive'] as const) expect(connectAt(type)).toBeEnabled();
  });
};
const at = (type: string) => within(screen.getByRole('region', { name: type }));
const connectAt = (type: string) => at(type).getByRole('button', { name: STRINGS.en['account.google.connect'] });
const press = (type: string): Begun => {
  fireEvent.click(connectAt(type));
  return begun[begun.length - 1]!;
};
const close = (type: string) => fireEvent.click(at(type).getByRole('button', { name: 'Close' }));

const answers = (state: string | undefined, refreshToken: string) =>
  act(async () => {
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'ownpace-google-consent', state, refreshToken, same: true, named: 'anna@example.org' },
      }),
    );
  });

const popup = { location: { href: 'about:blank' }, closed: false, close: vi.fn() };
let opened: MockInstance<typeof window.open>;

beforeEach(() => {
  landed.mockReset();
  begun = [];
  googleAuthorize.mockReset();
  googleAuthorize.mockImplementation(
    () =>
      new Promise((resolve, reject) => {
        begun.push({
          address: (state) => act(async () => resolve({ url: `https://accounts.google.com/o/oauth2/v2/auth?client_id=x&state=${state}` })),
          refuse: () => act(async () => reject(new Error('refused'))),
        });
      }),
  );
  popup.location.href = 'about:blank';
  popup.close.mockReset();
  opened = vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
});
afterEach(() => {
  opened.mockRestore();
  cleanup();
});

describe('two new accounts at one provider, on one page', () => {
  it.each([
    ['the first one’s first', ['mail', 'drive']],
    ['the second one’s first', ['drive', 'mail']],
  ] as const)('each door takes its own window’s answer: %s', async (_, order) => {
    await page();
    await press('gmail').address('mail');
    await press('google-drive').address('drive');
    for (const state of order) await answers(state, `the ${state} sign-in`);
    expect(landed.mock.calls).toHaveLength(2);
    expect(landed).toHaveBeenCalledWith('gmail', 'the mail sign-in');
    expect(landed).toHaveBeenCalledWith('google-drive', 'the drive sign-in');
  });

  it('an answer is taken once, and one for no press here is nobody’s', async () => {
    await page();
    await answers(undefined, 'before any press');
    await press('gmail').address('mail');
    await answers(undefined, 'names no press');
    await answers('of-another-page', 'names another');
    expect(landed).not.toHaveBeenCalled();
    await answers('mail', 'the mail sign-in');
    await answers('mail', 'the same window again');
    await answers(undefined, 'names no press, and none is waited for');
    expect(landed.mock.calls).toEqual([['gmail', 'the mail sign-in']]);
  });
});

describe('a press that is over', () => {
  it('closed before the server answered: its window goes, no link is offered, and nothing is taken for it', async () => {
    await page();
    const first = press('gmail');
    close('gmail');
    await first.address('mail');
    expect(popup.close).toHaveBeenCalledTimes(1);
    expect(popup.location.href).toBe('about:blank');
    expect(screen.queryByRole('link', { name: /accounts\.google\.com/ })).toBeNull();
    await answers('mail', 'the mail sign-in');
    expect(landed).not.toHaveBeenCalled();
  });

  it('nor is a refusal said that comes after it was closed', async () => {
    await page();
    const first = press('gmail');
    close('gmail');
    await first.refuse();
    expect(popup.close).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('the server refused')).toBeNull();
  });

  it('pressed again: the window stays the second press’s when the first one’s address comes later', async () => {
    await page();
    const first = press('gmail');
    const second = press('gmail');
    await second.address('second');
    await first.address('first');
    expect(new URL(popup.location.href).searchParams.get('state')).toBe('second');
    expect(popup.close).not.toHaveBeenCalled();
    await answers('first', 'for the press that is over');
    expect(landed).not.toHaveBeenCalled();
    await answers('second', 'the mail sign-in');
    expect(landed.mock.calls).toEqual([['gmail', 'the mail sign-in']]);
  });
});
