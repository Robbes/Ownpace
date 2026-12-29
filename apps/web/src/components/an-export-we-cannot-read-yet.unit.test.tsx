// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN EXPORT WE CANNOT READ YET (workplan 0148 T3, owner decisions D7 and D10).
 *
 * The export archive's form offers two exports, Google Takeout and Apple Data
 * & Privacy, and only Takeout has a reader. Apple's is absent on purpose
 * (`READERS` in `archive-source-factory.ts`): it waits on a second real export.
 * So Test refuses an Apple export as a wiring gap, and so does a pass. Nothing
 * on screen said so. The card promised *"A Google Takeout or Apple export you
 * downloaded"*, and the guide walks a request Apple says takes up to seven
 * days, so a tester could ask Apple, wait a week, and meet the refusal at the
 * end.
 *
 * The owner, D7: *"Leave the Apple-export option in but be clear about it
 * ('to be tested'-label)."* The Accounts page offers the card on the
 * appliance; managed no longer does (the owner, 2026-10-04, on 0153's *not
 * carried over*: *"6. A"*), so this holds on the appliance build:
 *
 * - on the Accounts page, an option whose export has no reader carries the
 *   tag as text in its name (the wizard did too, until it retired: 0153 D5;
 *   *Start a migration* says Apple's export is *To be tested* under Apple's
 *   tile, `StartMigration.unit.test.tsx`). Google Takeout carries none, for as
 *   long as it is the only export with a reader;
 * - choosing that option shows D7's line under the field, as a status the
 *   select points at, and choosing Takeout shows none;
 * - the card's own hint carries the tag after Apple, in English and in Dutch.
 *
 * Which export is tagged is read from `ARCHIVE_PROVIDERS_WITH_READERS`, so
 * when a reader lands the tag and the line go and nothing else changes.
 * `packages/orchestration/src/the-form-and-the-readers-agree.unit.test.ts`
 * holds that list equal to `READERS`.
 *
 * The edition is mocked through `services/edition`, the sanctioned seam.
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ARCHIVE_PROVIDERS,
  ARCHIVE_PROVIDERS_WITH_READERS,
  ARCHIVE_PROVIDER_NAMES,
  credentialFieldsFor,
  type ArchiveProvider,
} from '@openmig/shared';

const { editionFlag } = vi.hoisted(() => ({ editionFlag: { selfhost: false } }));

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
import { STRINGS } from '../i18n/strings.ts';

/**
 * D7's words, as they must read on screen. The tag is the plan's; the line is
 * §2's, with one Dutch word changed so it fits the copy budget (0148 Status,
 * 2026-09-24).
 */
const SAID = {
  en: {
    tag: 'To be tested',
    line: 'We cannot read an Apple export yet. Request one only for your own records.',
  },
  nl: {
    tag: 'Te testen',
    line: 'Een Apple-export kunnen we nog niet lezen. Vraag die alleen aan voor uw eigen archief.',
  },
} as const;

type Locale = keyof typeof SAID;
const LOCALES = Object.keys(SAID) as Locale[];

/** Where the Accounts page draws the export card: the appliance (managed: `an-export-in-the-destinations-files`). */
const EDITIONS = [{ edition: 'appliance', selfhost: true }] as const;

const hasReader = (p: ArchiveProvider): boolean => ARCHIVE_PROVIDERS_WITH_READERS.includes(p);

const client = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

/** Each door as the app mounts it, in the reader's language. */
const DOORS = {
  connections: async (locale: Locale) => {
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
  },
} as const;

type Door = keyof typeof DOORS;
const DOOR_NAMES = Object.keys(DOORS) as Door[];

const archiveCard = (): HTMLElement => screen.getByRole('button', { name: /^(?:Export archive|Exportarchief)/ });

/** The archive form's "Which export" choice, after picking the card. */
const whichExport = (locale: Locale): HTMLSelectElement => {
  fireEvent.click(archiveCard());
  const label = STRINGS[locale]['account.archiveProvider'];
  return screen.getByLabelText(new RegExp(`^${label}`)) as HTMLSelectElement;
};

const optionText = (select: HTMLSelectElement, value: string): string =>
  [...select.options].find((o) => o.value === value)?.textContent ?? '';

beforeEach(() => {
  globalThis.sessionStorage.clear();
  window.localStorage.clear();
});

afterEach(() => {
  editionFlag.selfhost = false;
  window.localStorage.clear();
});

describe('since alpha.20, every export has a reader (workplan 0171 T1)', () => {
  it('so no export is the one the form tags', () => {
    // The premise of every case below. Apple's reader landed Experimental;
    // the tag and the line went with it, derived from the list as designed.
    expect([...ARCHIVE_PROVIDERS_WITH_READERS]).toEqual(['google-takeout', 'apple-privacy']);
    expect(ARCHIVE_PROVIDERS.filter((p) => !hasReader(p))).toEqual([]);
  });

  it('the descriptor tags no option, and no line says an export cannot be read', () => {
    // Apple's option carries a line again since 0171 T2, and it is a
    // different one: what Advanced Data Protection leaves out of the export
    // (`apples-export-on-the-screens.unit.test.tsx`), never that it cannot
    // be read.
    const provider = credentialFieldsFor('source', 'archive').find((f) => f.key === 'provider');
    for (const option of provider?.options ?? []) {
      expect(option.tagKey, `${option.value}: tag`).toBeUndefined();
      expect(option.hintKey ?? '', `${option.value}: line`).not.toMatch(/noReader/);
    }
  });
});

describe.each(EDITIONS)('on the $edition build', ({ selfhost }) => {
  beforeEach(() => {
    editionFlag.selfhost = selfhost;
  });

  describe.each(DOOR_NAMES)('the %s door', (door) => {
    it.each(LOCALES)('%s: every option is its bare name, tagged only where no reader exists', async (locale) => {
      await DOORS[door](locale);
      const select = whichExport(locale);

      expect(optionText(select, 'apple-privacy')).toBe(ARCHIVE_PROVIDER_NAMES['apple-privacy']);
      expect(optionText(select, 'google-takeout')).toBe(ARCHIVE_PROVIDER_NAMES['google-takeout']);
      // And by the list, so a third export is held to the same rule.
      for (const p of ARCHIVE_PROVIDERS) {
        expect(optionText(select, p).includes(SAID[locale].tag), p).toBe(!hasReader(p));
      }
    });

    it.each(LOCALES)('%s: choosing Apple shows no cannot-read line any more', async (locale) => {
      await DOORS[door](locale);
      const select = whichExport(locale);
      fireEvent.change(select, { target: { value: 'apple-privacy' } });
      expect(screen.queryByText(SAID[locale].line)).toBeNull();
      expect(select).not.toHaveAccessibleDescription(SAID[locale].line);
    });

    it.each(LOCALES)('%s: the card hint names Apple without the tag, now that Apple has a reader', async (locale) => {
      await DOORS[door](locale);
      const hint = STRINGS[locale]['account.proto.archive.hint'];
      // The tag reads in lower case inside a sentence.
      const tag = SAID[locale].tag.toLowerCase();
      expect(archiveCard().textContent).toContain(hint);
      // A static sentence, so the one place a landed reader is answered by hand.
      expect(hint.toLowerCase().includes(tag)).toBe(!hasReader('apple-privacy'));
      expect(hint.indexOf('Apple')).toBeGreaterThanOrEqual(0);
    });
  });
});
