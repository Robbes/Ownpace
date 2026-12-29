// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CARD THAT SAYS IT IS UNPROVEN (workplan 0131 T2 (a); the owner's D6,
 * *"Label"*; 0141 T1).
 *
 * Both doors offered every source card the same way. A card whose connector
 * had run against the owner's own Google account for weeks looked exactly like
 * one that had never met a real account at all: Dropbox, Box, the Apple
 * account, every face of the Microsoft 365 account, Google Tasks and
 * whole-domain delegation. Whether a source had met a real account was written
 * down in `docs/feature-matrix.md` and in CI's coverage table, and the screen
 * read neither. A tester choosing a card had no way to know which kind they
 * were choosing.
 *
 * The owner chose to label them, not to hide them and not to prove them first.
 * So one table in shared (`SOURCE_PROOFS`, beside `FRONT_DOOR_FAMILIES`) holds a
 * verdict for each source kind and, for the account kinds, one for each face:
 * *proven*, naming where its run is recorded, or *experimental*. The Accounts
 * page's cards, the tiles of *Start a migration* and its *What moves?* read it.
 * The wizard read it too, until it retired (0153 D5); the flow's tiles and
 * data types are pinned in `StartMigration.unit.test.tsx`.
 *
 * What is pinned here:
 *
 * - every `SOURCE_CARDS` id has a verdict, on both editions, and every proven
 *   verdict names where its run is recorded (the other half, that the place
 *   exists, is `scripts/a-proof-that-was-written-down.unit.test.ts`);
 * - the Accounts page tags exactly the experimental cards, and no proven one,
 *   in English and in Dutch, and no target card (0131 open question 5 is open);
 * - the words are *Experimental* and *Experimenteel*, as 0131 T2 and the
 *   glossary fix them;
 * - the tag is text inside the card's `<button>` and part of the card's
 *   accessible name, which is what a screen reader reads (0145 T2): both are
 *   asserted, because a word hidden from the name still sits in the text; and
 *   the fold with its why sits beside the card, not inside it;
 * - the appliance shows it too: a fact about a connector is not a fact about
 *   an edition;
 * - nothing is hidden on managed: the export archive card is offered there
 *   and carries the tag (0148 D10), and so does *Via IMAP* (0148 D5), looked
 *   up by name on the screen so a card dropped from a list cannot pass unseen;
 * - the whole-domain option on the Google cards carries the tag in the box's
 *   name, and its why in a fold;
 * - the fold beside a card ends in a link to the site's page of known
 *   limitations (0131 T2 (b), 0144 T2), in the reader's language and in a new
 *   tab, because the form beside it is half filled in. That the page exists
 *   at that address is `scripts/a-policy-link-that-answers.unit.test.ts`.
 *
 * The expected sets are read from the table rather than typed out here, so a
 * face that is proven later changes one table and one matrix row (0141 T1),
 * not this file. The two non-empty checks keep that from passing on nothing.
 */

import type { ReactElement } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import {
  PROVIDER_ACCOUNT_KINDS,
  SOURCE_PROOFS,
  isProviderAccountKind,
  providerDisplayName,
  sourceCardIsExperimental,
  type SourceProof,
} from '@openmig/shared';

const edition = vi.hoisted(() => ({ selfhost: false }));
vi.mock('../services/edition.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/edition.ts')>()),
  isSelfHost: () => edition.selfhost,
}));

const { list } = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../services/mapping-service', () => ({
  mappingApi: {
    create: vi.fn(),
    testConnection: vi.fn(),
    googleAuthorize: vi.fn(),
    dropboxAuthorize: vi.fn(),
    microsoftAuthorize: vi.fn(),
  },
  connectionsApi: { list, test: vi.fn(), add: vi.fn(), rotate: vi.fn(), remove: vi.fn() },
  providerAccountsApi: { get: vi.fn().mockResolvedValue({}) },
  providerClientsApi: {
    get: vi.fn().mockResolvedValue({ google: 'connection', dropbox: 'connection', microsoft: 'connection' }),
  },
  setupApi: { get: vi.fn(), setStep: vi.fn() },
}));

import { providerName } from './ProviderTile.tsx';
import { SOURCE_CARDS, frontDoorCards, type FrontDoorCard } from './front-door-cards.ts';
import Connections from '../pages/Connections.tsx';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS, type Locale } from '../i18n/strings.ts';
import { limitationsUrl } from '../services/limitations-link.ts';

function renderAt(path: string, element: ReactElement, locale: Locale = 'en') {
  globalThis.localStorage.setItem('ownpace.locale', locale);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <LocaleProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={path} element={element} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

/** The Connections page's add-form, opened, on the side asked for. */
async function renderAddForm(locale: Locale = 'en', side: 'source' | 'target' = 'source') {
  renderAt('/connections', <Connections />, locale);
  fireEvent.click(await screen.findByText(STRINGS[locale]['connections.add']));
  if (side === 'target') fireEvent.click(screen.getByRole('radio', { name: STRINGS[locale]['connections.targets'] }));
  // Every card: what a family needs is in sight, and the rest is under the fold (workplan 0189 T12).
  fireEvent.click(screen.getByRole('button', { name: STRINGS[locale]['account.moreWays'] }));
}

/** The name a card shows, in a language: Dutch writes a few its own way (2026-10-05). */
const shown = (card: FrontDoorCard, locale: Locale): string => {
  if (card.nameKey) return STRINGS[locale][card.nameKey as keyof (typeof STRINGS)['en']];
  // A server somebody leaves, as its tile in Start a migration names it (workplan 0189 T12).
  if (card.guide.startsWith('dav#') && card.guide.endsWith('-source')) return providerName(card.id, 'source', locale);
  return providerDisplayName(card.id, locale);
};

/** The card's button, found the way a person finds it: by the name it starts with. */
const cardButton = (card: FrontDoorCard, locale: Locale): HTMLElement => {
  const name = shown(card, locale).replace(/[()]/g, '\\$&');
  return screen.getByRole('button', { name: new RegExp(`^${name}`) });
};

/** The tag's word as a pattern for an accessible name, whole words only. */
const tagIn = (tag: string): RegExp => new RegExp(`\\b${tag}\\b`);

/** Every verdict in the table, with where it sits, for the checks that walk them all. */
function everyVerdict(): Array<{ where: string; proof: SourceProof }> {
  const out: Array<{ where: string; proof: SourceProof }> = [];
  for (const [kind, proof] of Object.entries(SOURCE_PROOFS.kinds)) out.push({ where: kind, proof });
  for (const [kind, faces] of Object.entries(SOURCE_PROOFS.faces)) {
    for (const [face, proof] of Object.entries(faces)) {
      if (proof) out.push({ where: `${kind} ${face}`, proof });
    }
  }
  out.push({ where: 'whole-domain delegation', proof: SOURCE_PROOFS.wholeDomain });
  // Not a card: the scope manifest's "Shared mailboxes" row follows it (0141 T10).
  out.push({ where: 'shared mailboxes', proof: SOURCE_PROOFS.sharedMailbox });
  return out;
}

beforeEach(() => {
  globalThis.sessionStorage.clear();
  globalThis.localStorage.clear();
  list.mockReset().mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  edition.selfhost = false;
  globalThis.localStorage.clear();
});

describe('one table says which sources have met a real account', () => {
  it('every source card has a verdict: its own, or one for each face of its account', () => {
    expect(SOURCE_PROOFS, 'there is no verdict table in shared').toBeDefined();
    for (const card of SOURCE_CARDS) {
      if (isProviderAccountKind(card.id)) {
        const faces = Object.keys(SOURCE_PROOFS.faces[card.id] ?? {});
        expect(faces.length, `the ${card.id} account has no face verdicts`).toBeGreaterThan(0);
      } else {
        expect(SOURCE_PROOFS.kinds[card.id], `${card.id} has no verdict`).toBeDefined();
      }
    }
    for (const kind of PROVIDER_ACCOUNT_KINDS) {
      expect(SOURCE_PROOFS.faces[kind], `the ${kind} account kind has no row of face verdicts`).toBeDefined();
    }
  });

  it('every proven verdict names where its run is recorded', () => {
    const all = everyVerdict();
    expect(all.some((v) => v.proof.verdict === 'proven'), 'nothing is proven: the check below would pass on nothing').toBe(true);
    expect(all.some((v) => v.proof.verdict === 'experimental'), 'nothing is experimental').toBe(true);
    for (const { where, proof } of all) {
      expect(['proven', 'experimental'], `${where}: an unknown verdict`).toContain(proof.verdict);
      if (proof.verdict === 'proven') {
        expect(proof.recorded.trim(), `${where} is proven and names no record`).toBeTruthy();
      }
    }
  });

  it('the tag says Experimental in English and Experimenteel in Dutch (0131 T2, the glossary)', () => {
    // Read from the plan, not from the dictionary: every other case reads the
    // word from STRINGS, so a Dutch door showing the English word would pass them.
    expect(STRINGS.en['frontDoor.experimental']).toBe('Experimental');
    expect(STRINGS.nl['frontDoor.experimental']).toBe('Experimenteel');
    expect(STRINGS.en['frontDoor.experimental.why']).toBe(
      'Built, but not yet used with a real account of this kind. Keep your old account and check what arrives.',
    );
    expect(STRINGS.nl['frontDoor.experimental.why']).toBe(
      'Gebouwd, maar nog niet gebruikt met een echt account van deze soort. Houd uw oude account aan en controleer wat er aankomt.',
    );
  });

  // The fold said *"needs more testing"*, in Dutch *"moet nog meer vlieguren
  // maken"*, which reads as tested somewhat. The conditions a tester accepted
  // say that it was never run against a real account (workplan 0189 T7, F3).
  it('the fold says what the Alpha conditions say the label means (§7), and no less', () => {
    const conditions = (file: string) =>
      readFileSync(join(__dirname, '..', '..', '..', '..', 'site', 'legal', file), 'utf8').replace(/\s+/g, ' ');
    // Dutch: the conditions' own clause, about *this* kind where they say *that* kind.
    expect(conditions('alpha.nl.md')).toContain('gebouwd, maar nog niet gebruikt met een echt account van die soort.');
    expect(STRINGS.nl['frontDoor.experimental.why']).toMatch(
      /^Gebouwd, maar nog niet gebruikt met een echt account van deze soort\. /,
    );
    // English: the same claim in the screen's plainer verb.
    expect(conditions('alpha.md')).toContain('built, but not yet run against a real account of that kind.');
    expect(STRINGS.en['frontDoor.experimental.why']).toMatch(/^Built, but not yet used with a real account of this kind\. /);
    for (const locale of ['en', 'nl'] as const) {
      expect(STRINGS[locale]['frontDoor.experimental.why']).not.toMatch(/more testing|vlieguren/);
    }
  });

  it('an account card is experimental when every face it has is, and not when one is proven', () => {
    for (const kind of PROVIDER_ACCOUNT_KINDS) {
      const faces = Object.values(SOURCE_PROOFS.faces[kind]);
      const allExperimental = faces.every((p) => p?.verdict === 'experimental');
      expect(sourceCardIsExperimental(kind), kind).toBe(allExperimental);
    }
  });
});

describe.each(['en', 'nl'] as const)('the Accounts page tags exactly the experimental cards (%s)', (locale) => {
  const tag = STRINGS[locale]['frontDoor.experimental'];

  for (const selfhost of [false, true]) {
    const build = selfhost ? 'appliance' : 'managed';

    it(`the Connections page, on a ${build} build`, async () => {
      edition.selfhost = selfhost;
      await renderAddForm(locale);
      // Managed offers no export archive card (the owner, 2026-10-04: "6. A").
      const cards = frontDoorCards('source').filter((card) => selfhost || card.id !== 'archive');
      for (const card of cards) {
        const button = cardButton(card, locale);
        expect(button.textContent?.includes(tag), `${card.id} on the Connections page`).toBe(
          sourceCardIsExperimental(card.id),
        );
        if (sourceCardIsExperimental(card.id)) {
          expect(button, `${card.id}: the tag is not part of the card's name`).toHaveAccessibleName(tagIn(tag));
        } else {
          expect(button, `${card.id}: a proven card's name says experimental`).not.toHaveAccessibleName(tagIn(tag));
        }
      }
    });
  }

  it('no target card carries the tag: whether targets get one is still open (0131 open question 5)', async () => {
    await renderAddForm(locale, 'target');
    for (const card of frontDoorCards('target')) {
      expect(cardButton(card, locale).textContent, card.id).not.toContain(tag);
    }
  });
});

/**
 * Nothing is hidden on managed (0148 D10). The owner: *"Hide the archive card
 * on manage: I don't want them hidden. I want labelled as 'expirimental'."*
 * Since then *Start a migration* reads a Takeout from the destination's own
 * files, and an archive saved on the managed Accounts page led nowhere; asked
 * again, the owner chose to take that one card off managed (2026-10-04, on
 * 0153's *not carried over*: *"6. A"*). The appliance keeps it.
 *
 * The walks above iterate the lists the doors read, so a card dropped from a
 * list on one edition would leave them green: they would simply never look
 * for it. These look for the cards by name on the screen, and ask that each
 * is there and says it is experimental: *Via IMAP* on both editions, where it
 * stays tagged until the owner's run is recorded (0148 D5), and the export
 * archive on the appliance.
 */
describe.each(['en', 'nl'] as const)('the cards the owner kept are offered and tagged (%s)', (locale) => {
  const tag = STRINGS[locale]['frontDoor.experimental'];
  const kept = SOURCE_CARDS.filter((c) => c.id === 'archive' || c.id === 'oauth2');

  it('the table calls the export archive and Via IMAP experimental', () => {
    expect(kept.map((c) => c.id).sort()).toEqual(['archive', 'oauth2']);
    expect(SOURCE_PROOFS.kinds.archive?.verdict, 'the export archive (0148 D10)').toBe('experimental');
    expect(SOURCE_PROOFS.kinds.oauth2?.verdict, 'Via IMAP (0148 D5)').toBe('experimental');
  });

  for (const selfhost of [false, true]) {
    const build = selfhost ? 'appliance' : 'managed';

    it(`on the Connections page, on a ${build} build`, async () => {
      edition.selfhost = selfhost;
      await renderAddForm(locale);
      if (!selfhost) {
        const archive = new RegExp(`^${providerDisplayName('archive', locale)}`);
        expect(screen.queryByRole('button', { name: archive }), 'the export archive on managed').toBeNull();
      }
      for (const card of kept.filter((c) => selfhost || c.id !== 'archive')) {
        const button = cardButton(card, locale);
        expect(button.textContent, `${card.id} is offered on the Connections page and not tagged`).toContain(tag);
        expect(button, `${card.id}: the tag is not part of the card's name`).toHaveAccessibleName(tagIn(tag));
      }
    });
  }
});

describe('the why folds beside the card, never inside it (0145 T2)', () => {
  it('each experimental card has its fold as a sibling, closed, saying why', async () => {
    // The appliance draws every source card, the export archive among them.
    edition.selfhost = true;
    await renderAddForm();
    const experimental = frontDoorCards('source').filter((c) => sourceCardIsExperimental(c.id));
    expect(experimental.length).toBeGreaterThan(0);
    for (const card of experimental) {
      const button = cardButton(card, 'en');
      // A fold inside a <button> could not be opened on its own.
      expect(button.querySelector('details'), `${card.id}: the fold is inside the button`).toBeNull();
      const beside = button.parentElement!;
      const fold = within(beside).getByText(STRINGS.en['frontDoor.experimental.why']);
      expect(fold.closest('details'), `${card.id}: the why is not behind a fold`).not.toBeNull();
      expect(fold).not.toBeVisible();
    }
  });

  it.each(['en', 'nl'] as const)('the fold ends in the site’s page of known limitations, in a new tab (%s)', async (locale) => {
    await renderAddForm(locale);
    const card = frontDoorCards('source').find((c) => sourceCardIsExperimental(c.id))!;
    const beside = cardButton(card, locale).parentElement!;
    const fold = within(beside).getByText(STRINGS[locale]['frontDoor.experimental.why']).closest('details')!;
    const link = fold.querySelector('a')!;
    expect(link, `${card.id}: no link in the fold`).not.toBeNull();
    expect(link).toHaveAttribute('href', limitationsUrl(locale));
    // The form beside it is half filled in: another tab, said to a screen reader.
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link.textContent).toBe(
      `${STRINGS[locale]['frontDoor.experimental.more']} ${STRINGS[locale]['common.newTab']}`,
    );
    // Closed until asked for, as the why is.
    expect(link).not.toBeVisible();
    fold.open = true;
    expect(link).toBeVisible();
  });

  it('a proven card has no fold beside it', async () => {
    await renderAddForm();
    const proven = frontDoorCards('source').filter((c) => !sourceCardIsExperimental(c.id));
    expect(proven.length).toBeGreaterThan(0);
    for (const card of proven) {
      const beside = cardButton(card, 'en').parentElement!;
      expect(within(beside).queryByText(STRINGS.en['frontDoor.experimental.why']), card.id).toBeNull();
    }
  });
});

describe('the whole-domain option on the Google cards carries the tag', () => {
  /** The service-account key's box, found by the name a screen reader gives it. */
  const keyBox = (label: RegExp) => screen.getByRole('textbox', { name: label });

  it('is experimental in the table', () => {
    expect(SOURCE_PROOFS.wholeDomain.verdict).toBe('experimental');
  });

  it('on the Connections page, behind the company question, with the same why in a fold beside the box', async () => {
    await renderAddForm();
    fireEvent.click(screen.getByRole('button', { name: /^Gmail/ }));
    // An organisation's own key waits behind the company question here too: the
    // Accounts page showed it, marked experimental, to anybody adding a Google
    // account (the owner, 2026-12-22).
    expect(screen.queryByText(/^Service account key/)).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: STRINGS.en['start.company.yes'] }));
    const label = screen.getByText(/^Service account key/);
    expect(label.textContent).toContain(STRINGS.en['frontDoor.experimental']);
    const box = keyBox(/^Service account key/);
    expect(box).toHaveAccessibleName(tagIn(STRINGS.en['frontDoor.experimental']));
    // The key's own line stays on screen, and its why folds with the tag's,
    // as the wizard drew them until it retired (0153 D5).
    expect(screen.getByText(STRINGS.en['account.serviceAccountKey.width'])).toBeVisible();
    const why = screen.getByText((text) => text.includes(STRINGS.en['frontDoor.experimental.wholeDomain.why']));
    expect(why.textContent).toContain(STRINGS.en['account.serviceAccountKey.why']);
    expect(why.closest('details'), 'the why is not behind a fold').not.toBeNull();
    // Beside the box, not inside its label: a fold inside the label would be
    // read as part of the box's name. The label names its box by id and holds
    // neither the box nor the fold (workplan 0189 T11).
    const itsLabel = document.querySelector(`label[for="${box.id}"]`);
    expect(itsLabel, 'the box has no label of its own').not.toBeNull();
    expect(itsLabel!.contains(box), 'the box is inside its label').toBe(false);
    expect(itsLabel!.contains(why), 'the fold is inside the label').toBe(false);
    expect(box.parentElement?.parentElement?.contains(why), 'the fold is not beside the box').toBe(true);
  });
});
