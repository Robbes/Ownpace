// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * APPLE'S EXPORT ON THE SCREENS (workplan 0171 T2, §2.5).
 *
 * T1 gave Apple's export a reader (Experimental). What the person sees:
 *
 * - the six sentences of §2.5's table, English and Dutch, word for word;
 * - on the archive form, once Apple's export is chosen: the Advanced Data
 *   Protection line with its why, and *How many parts did Apple give you?*,
 *   a number, with its hint and why; neither while Takeout is chosen;
 * - the reader's refusal of fewer parts, in the reader's language, with the
 *   two numbers;
 * - and no *To be tested* tag or cannot-read line left in the strings.
 *
 * The Accounts page draws the archive card on the appliance
 * (`an-export-we-cannot-read-yet.unit.test.tsx` says why), so that is the
 * build mounted here.
 */
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ProbeOutcome } from '@openmig/shared';

const { editionFlag } = vi.hoisted(() => ({ editionFlag: { selfhost: true } }));

vi.mock('../services/edition.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/edition.ts')>();
  return {
    ...actual,
    isSelfHost: () => editionFlag.selfhost,
    edition: () => (editionFlag.selfhost ? 'selfhost' : 'managed'),
  };
});

vi.mock('../services/mapping-service', () => ({
  mappingApi: {
    create: vi.fn(),
    testConnection: vi.fn(),
    googleAuthorize: vi.fn(),
    dropboxAuthorize: vi.fn(),
    microsoftAuthorize: vi.fn(),
  },
  connectionsApi: {
    list: vi.fn().mockResolvedValue([]),
    test: vi.fn(),
    add: vi.fn(),
    rotate: vi.fn(),
    remove: vi.fn(),
  },
  providerAccountsApi: { get: vi.fn().mockResolvedValue({}) },
  providerClientsApi: {
    get: vi.fn().mockResolvedValue({ google: 'connection', dropbox: 'connection', microsoft: 'connection' }),
  },
}));

import Connections from '../pages/Connections.tsx';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS, type StringKey } from '../i18n/strings.ts';
import { probeText } from '../i18n/probe-text.ts';

/** §2.5's table, as the owner reads it. */
const TABLE = {
  'account.archiveProvider.apple.parts': {
    en: 'How many parts did Apple give you?',
    nl: 'Hoeveel delen gaf Apple u?',
  },
  'account.archiveProvider.apple.parts.hint': {
    en: "Apple's download page shows the number of parts.",
    nl: 'Apples downloadpagina toont het aantal delen.',
  },
  'account.archiveProvider.apple.parts.why': {
    en: 'We cannot tell from the files whether one is missing, so we count them against your answer. Put every part in the same folder, unopened.',
    nl: 'Aan de bestanden zelf zien we niet of er een ontbreekt, dus tellen we ze tegen uw antwoord. Zet alle delen ongeopend in dezelfde map.',
  },
  'account.archiveProvider.apple.adp': {
    en: 'Advanced Data Protection on? Apple leaves photos and Drive out.',
    nl: "Geavanceerde gegevensbescherming aan? Dan laat Apple foto's en Drive weg.",
  },
  'account.archiveProvider.apple.adp.why': {
    en: 'Apple cannot export what it cannot read. Turn Advanced Data Protection off before you request the export, and on again when it is downloaded.',
    nl: 'Apple kan niet exporteren wat het zelf niet kan lezen. Zet geavanceerde gegevensbescherming uit vóór u de export aanvraagt, en weer aan zodra die is gedownload.',
  },
  'account.archiveProvider.apple.fewerParts': {
    en: 'Found {found} of {expected} parts; add the rest to the folder.',
    nl: '{found} van {expected} delen gevonden; zet de rest in de map.',
  },
} as const;

type Locale = 'en' | 'nl';
const LOCALES: Locale[] = ['en', 'nl'];

const client = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

async function archiveForm(locale: Locale): Promise<HTMLSelectElement> {
  window.localStorage.setItem('ownpace.locale', locale);
  render(
    <QueryClientProvider client={client()}>
      <LocaleProvider>
        <MemoryRouter>
          <Connections />
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByText(STRINGS[locale]['connections.add']));
  fireEvent.click(screen.getByRole('button', { name: STRINGS[locale]['account.moreWays'] }));
  fireEvent.click(screen.getByRole('button', { name: /^(?:Export archive|Exportarchief)/ }));
  return screen.getByLabelText(new RegExp(`^${STRINGS[locale]['account.archiveProvider']}`)) as HTMLSelectElement;
}

const partsBox = (locale: Locale) =>
  screen.queryByLabelText(new RegExp(`^${TABLE['account.archiveProvider.apple.parts'][locale].replace('?', '\\?')}`));

beforeEach(() => {
  globalThis.sessionStorage.clear();
  window.localStorage.clear();
  editionFlag.selfhost = true;
});

afterEach(() => {
  window.localStorage.clear();
});

describe("§2.5's sentences", () => {
  it.each(LOCALES)('%s: word for word', (locale) => {
    for (const [key, words] of Object.entries(TABLE)) {
      expect(STRINGS[locale][key as StringKey], key).toBe(words[locale]);
    }
  });

  it('leave no To be tested tag or cannot-read line behind', () => {
    for (const locale of LOCALES) {
      const keys = Object.keys(STRINGS[locale]);
      expect(keys).not.toContain('account.archiveProvider.untested');
      expect(keys).not.toContain('account.archiveProvider.noReader.apple-privacy');
    }
  });
});

describe('the archive form', () => {
  it.each(LOCALES)("%s: Apple's export asks its part count, as a number, with its hint", async (locale) => {
    const select = await archiveForm(locale);
    expect(partsBox(locale)).toBeNull();
    fireEvent.change(select, { target: { value: 'apple-privacy' } });
    const box = partsBox(locale) as HTMLInputElement;
    expect(box).not.toBeNull();
    expect(box.type).toBe('number');
    expect(screen.getByText(TABLE['account.archiveProvider.apple.parts.hint'][locale])).toBeInTheDocument();
    expect(screen.getByText(TABLE['account.archiveProvider.apple.parts.why'][locale])).toBeInTheDocument();
  });

  it.each(LOCALES)("%s: Apple's export says what Advanced Data Protection leaves out, with its why", async (locale) => {
    const select = await archiveForm(locale);
    fireEvent.change(select, { target: { value: 'apple-privacy' } });
    const line = screen.getByRole('status');
    expect(within(line).getByText(TABLE['account.archiveProvider.apple.adp'][locale])).toBeInTheDocument();
    expect(within(line).getByText(TABLE['account.archiveProvider.apple.adp.why'][locale])).toBeInTheDocument();
    expect(select).toHaveAccessibleDescription(expect.stringContaining(TABLE['account.archiveProvider.apple.adp'][locale]));
  });

  it.each(LOCALES)('%s: Takeout asks neither', async (locale) => {
    const select = await archiveForm(locale);
    fireEvent.change(select, { target: { value: 'google-takeout' } });
    expect(partsBox(locale)).toBeNull();
    expect(screen.queryByText(TABLE['account.archiveProvider.apple.adp'][locale])).toBeNull();
  });
});

describe("the reader's refusal of fewer parts", () => {
  const translator =
    (locale: Locale) =>
    (key: StringKey, vars?: Readonly<Record<string, string | number>>): string =>
      STRINGS[locale][key].replace(/\{(\w+)\}/g, (whole, name: string) =>
        vars && name in vars ? String(vars[name]) : whole,
      );
  const outcome: ProbeOutcome = { code: 'fewerParts', found: 2, expected: 3 };

  it('is said in the reader’s language, with both numbers', () => {
    expect(probeText(translator('en'), outcome, 'English fallback', 'en')).toBe(
      'Found 2 of 3 parts; add the rest to the folder.',
    );
    expect(probeText(translator('nl'), outcome, 'English fallback', 'nl')).toBe(
      '2 van 3 delen gevonden; zet de rest in de map.',
    );
  });
});
