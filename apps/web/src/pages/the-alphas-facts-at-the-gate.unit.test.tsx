// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE ALPHA'S FACTS AT THE GATE (workplan 0189 T6, F5; the owner's Q4 of
 * 2026-12-27: *"Yes, right away"*).
 *
 * The screen that asks for the yes said *Read these three texts*, three links
 * and a filled button. Together the texts are about 13,400 Dutch words, and
 * people press the filled button. The one deadline in a product that says *no
 * deadline* sat inside a text nobody reads at a gate: the Alpha ends, the
 * notice comes by mail seven days ahead, and whoever does not accept the new
 * conditions is closed and erased seven days later.
 *
 * So the screen says the Alpha's own facts in five lines, above the links.
 * EACH LINE IS HELD TO THE CONDITIONS' OWN SENTENCES, read here from
 * `site/legal/alpha.md` and `alpha.nl.md`: a number changed there fails here
 * until the line follows. The texts stay the thing that is accepted. The lines
 * are a way in, and say nothing the conditions do not.
 *
 * Shown where the Alpha's conditions are among the texts the server asks for,
 * whatever this bundle was built with. And under the buttons, on every such
 * screen, what *Not now* does.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';

vi.mock('../components/SignOut.tsx', () => ({ useSignOut: () => () => undefined }));
vi.mock('../components/BuildStamp.tsx', () => ({ default: () => null }));
vi.mock('../components/SupportLine.tsx', () => ({ default: () => null }));
const edition = vi.hoisted(() => ({ selfhost: false }));
vi.mock('../services/edition.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/edition.ts')>()),
  isSelfHost: () => edition.selfhost,
}));

import Acceptance from './Acceptance.tsx';

const REPO = join(__dirname, '..', '..', '..', '..');
/** A legal text as one line of plain words: no Markdown line breaks, no emphasis marks. */
const conditions = (file: string) =>
  readFileSync(join(REPO, 'site', 'legal', file), 'utf8').replace(/\*\*/g, '').replace(/\s+/g, ' ');
const EN = conditions('alpha.md');
const NL = conditions('alpha.nl.md');

const THREE = {
  due: true,
  documents: [
    { document: 'alpha' as const, version: '1.0', accepted: false },
    { document: 'privacy' as const, version: '1.0', accepted: false },
    { document: 'terms' as const, version: '1.0', accepted: false },
  ],
};

const draw = (locale: 'en' | 'nl' = 'en', acceptance = THREE) => {
  if (locale === 'nl') window.localStorage.setItem('ownpace.locale', 'nl');
  return render(
    <LocaleProvider>
      <MemoryRouter>
        <Acceptance acceptance={acceptance as never} onAccepted={() => {}} onStale={() => {}} />
      </MemoryRouter>
    </LocaleProvider>,
  );
};

beforeEach(() => {
  edition.selfhost = false;
  vi.stubEnv('VITE_OWNPACE_STAGE', 'alpha');
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  window.localStorage.removeItem('ownpace.locale');
});

describe('the five lines, each held to the conditions’ own sentence', () => {
  const line = (locale: 'en' | 'nl', key: string) => (STRINGS[locale] as Record<string, string>)[key]!;

  it('free: nothing is charged (§3)', () => {
    expect(line('en', 'acceptance.short.free')).toBe('It is free. Nothing is charged.');
    expect(line('nl', 'acceptance.short.free')).toBe('Het is gratis. Er wordt niets in rekening gebracht.');
    expect(EN).toContain('## 3. Free Nothing is charged during the Alpha.');
    expect(NL).toContain('## 3. Gratis Tijdens de Alpha wordt niets in rekening gebracht.');
  });

  it('no backups, so keep the old account (§6)', () => {
    expect(line('en', 'acceptance.short.backups')).toBe(
      'We make no backups of our own records. So keep your old account until you have checked what arrived.',
    );
    expect(line('nl', 'acceptance.short.backups')).toBe(
      'Wij maken geen back-ups van onze eigen gegevens. Houd uw oude account dus aan tot u hebt gecontroleerd wat er is aangekomen.',
    );
    expect(EN).toContain("During the Alpha we make no backups of the service's own records");
    expect(NL).toContain('Tijdens de Alpha maken wij geen back-ups van de eigen gegevens van de dienst');
  });

  it('a few weeks, and a mail at least 7 days before it ends or starts over (§1, §5)', () => {
    expect(line('en', 'acceptance.short.weeks')).toBe(
      'The Alpha lasts a few weeks. We mail you at least 7 days before it ends or starts over.',
    );
    expect(line('nl', 'acceptance.short.weeks')).toBe(
      'De Alpha duurt een paar weken. Wij mailen u minstens 7 dagen voordat de Alpha eindigt of opnieuw begint.',
    );
    expect(EN).toContain('The Alpha lasts a few weeks.');
    expect(EN).toContain('We tell you about a reset or the end by email, at least 7 days in advance.');
    expect(NL).toContain('Een reset of het einde melden wij u per e-mail, minstens 7 dagen van tevoren.');
  });

  it('new conditions afterwards, and closed and erased 7 days later for whoever does not accept them (§11)', () => {
    expect(line('en', 'acceptance.short.after')).toBe(
      'After the Alpha there are new conditions. If you do not accept them, we close your account and erase what we keep 7 days later.',
    );
    expect(line('nl', 'acceptance.short.after')).toBe(
      'Na de Alpha gelden nieuwe voorwaarden. Aanvaardt u die niet, dan sluiten wij uw account en wissen wij 7 dagen later wat wij bewaren.',
    );
    expect(EN).toContain('we close your account');
    expect(EN).toContain('Your data is erased 7 days later');
    expect(NL).toMatch(/7 dagen later gewist/);
  });

  it('what was copied stays at the new provider (§11)', () => {
    expect(line('en', 'acceptance.short.stays')).toBe('What was copied to your new provider stays there.');
    expect(line('nl', 'acceptance.short.stays')).toBe('Wat naar uw nieuwe aanbieder is gekopieerd, blijft daar staan.');
    expect(EN).toContain('What you have already copied to your new provider with your migrations stays there in any case.');
    expect(NL).toMatch(/naar uw nieuwe aanbieder hebt gekopieerd, blijft daar in elk/);
  });
});

describe('the screen that asks for the yes', () => {
  const LINES = ['free', 'backups', 'weeks', 'after', 'stays'] as const;

  it.each(['en', 'nl'] as const)('%s: says the five lines under In short, above the texts it asks for', (locale) => {
    draw(locale);
    const block = screen.getByRole('region', { name: STRINGS[locale]['acceptance.short.title'] });
    const said = within(block).getAllByRole('listitem').map((li) => li.textContent);
    expect(said).toEqual(LINES.map((l) => (STRINGS[locale] as Record<string, string>)[`acceptance.short.${l}`]));
    const texts = screen.getByRole('list', { name: STRINGS[locale]['acceptance.list'] });
    expect(block.compareDocumentPosition(texts) & Node.DOCUMENT_POSITION_FOLLOWING, 'the lines stand under the texts').toBeTruthy();
  });

  it.each([
    ['en', 'Not now signs you out. Nothing is recorded, and we ask again next time.'],
    ['nl', 'Met Nu niet wordt u afgemeld. Er wordt niets vastgelegd en wij vragen het de volgende keer opnieuw.'],
  ] as const)('%s: says under the buttons what Not now does', (locale, words) => {
    draw(locale);
    const said = screen.getByText(words);
    const notNow = screen.getByRole('button', { name: STRINGS[locale]['acceptance.notNow'] });
    expect(notNow.compareDocumentPosition(said) & Node.DOCUMENT_POSITION_FOLLOWING, 'it stands above the button').toBeTruthy();
  });

  it('says them whatever this bundle was built with: the server’s list of texts decides', () => {
    // The test stack's bundle is built without the Alpha's setting, and its
    // API asks for the Alpha's conditions all the same.
    vi.stubEnv('VITE_OWNPACE_STAGE', '');
    draw('en');
    expect(within(screen.getByRole('region', { name: 'In short' })).getAllByRole('listitem')).toHaveLength(5);
  });

  it('says none of it where the Alpha’s conditions are not among the texts asked for: the lines are theirs', () => {
    draw('en', { ...THREE, documents: THREE.documents.filter((d) => d.document !== 'alpha') });
    expect(screen.queryByRole('region', { name: 'In short' })).toBeNull();
    // What Not now does holds everywhere.
    expect(screen.getByText('Not now signs you out. Nothing is recorded, and we ask again next time.')).toBeInTheDocument();
  });
});
