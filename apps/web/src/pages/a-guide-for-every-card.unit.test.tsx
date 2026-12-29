// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A GUIDE FOR EVERY CARD (workplan 0148 T4).
 *
 * Eight of the twenty cards the two doors offer had no guide: the IMAP source
 * and the seven targets. The checklist's *Read the full setup guide* link was
 * hidden for them (it had opened *"There is no guide by that name"*), the
 * wizard had no link at all, and nothing said which guide a card belonged to
 * except two copies of a `guideSlug` function, one in `Setup.tsx` and one in
 * the lint, each mapping the Google and Microsoft families by hand.
 *
 * So each card now carries its own `guide`, `<slug>#<section>`, in
 * `front-door-cards.ts`: the one table both doors already read. The checklist,
 * the wizard and the lint read it, and these cases hold what it promises:
 *
 *  - every source and target card names a guide this build serves, and a
 *    section of its own, a heading under `connect`, in every language the
 *    guide is written in, English always (the owner's D8). The Dutch half is
 *    held by `TRANSLATION_PENDING` in `Docs.unit.test.tsx`: a served guide
 *    missing in Dutch fails there unless it is listed, and none of the guides
 *    this case added is;
 *  - both languages of a guide carry the same section ids, in the same order,
 *    so a link to `dav#webdav` lands in either;
 *  - the `/docs` index lists every guide a card names, in both languages;
 *  - the checklist links the card's own section, and so does the account form
 *    the Accounts page and *Start a migration* share, for every card on both
 *    sides. Its link opens a new tab (2026-09-26, the wizard's rule, which
 *    linked it until it retired: 0153 D5): a guide is read with the form open
 *    beside it, and nothing typed is lost to a navigation.
 *
 * Before this, the IMAP source was listed as pending in `Docs.unit.test.tsx`'s
 * card table (`CARD_GUIDE_PENDING`), and that table covered source cards only.
 * The table is gone: it was a third copy of the map, and its subsection case
 * lives here now, for both sides, read from the cards themselves.
 */

import type { ReactElement } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS, LOCALES, type Locale } from '../i18n/strings.ts';
import {
  SOURCE_CARDS,
  TARGET_CARDS,
  type FrontDoorCard,
} from '../components/front-door-cards.ts';

const { setupGet } = vi.hoisted(() => ({ setupGet: vi.fn() }));

// The edition, through the sanctioned seam: managed unless a case says not.
const { editionFlag } = vi.hoisted(() => ({ editionFlag: { selfhost: false } }));
vi.mock('../services/edition.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/edition.ts')>();
  return { ...actual, isSelfHost: () => editionFlag.selfhost };
});

vi.mock('../services/mapping-service.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/mapping-service.ts')>()),
  setupApi: { get: setupGet, setStep: vi.fn() },
  mappingApi: { create: vi.fn(), testConnection: vi.fn(), googleAuthorize: vi.fn() },
  connectionsApi: { list: vi.fn().mockResolvedValue([]), test: vi.fn(), add: vi.fn(), rotate: vi.fn() },
  providerAccountsApi: { get: vi.fn().mockResolvedValue({}) },
  providerClientsApi: {
    get: vi.fn().mockResolvedValue({ google: 'connection', dropbox: 'connection', microsoft: 'connection' }),
  },
}));

import Docs, { GUIDE_SLUGS } from './Docs.tsx';
import Setup from './Setup.tsx';
import Connections from './Connections.tsx';

/** Every served guide, `<locale>/<slug>`, through the page's own build-time import. */
const SOURCES: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob('../../../../docs/guides/*/*.md', {
      query: '?raw',
      import: 'default',
      eager: true,
    }) as Record<string, string>,
  ).map(([path, body]) => [path.split('/').slice(-2).join('/').replace(/\.md$/, ''), body]),
);

type Role = 'source' | 'target';

/** Every card at both doors, with its side: the IMAP card is on both. */
const CARDS: ReadonlyArray<{ role: Role; id: string; card: FrontDoorCard }> = [
  ...SOURCE_CARDS.map((card) => ({ role: 'source' as const, id: card.id, card })),
  ...TARGET_CARDS.map((card) => ({ role: 'target' as const, id: card.id, card })),
];

/** A card's `guide`, split; undefined when it names none, or not in that shape. */
function guideOf(card: FrontDoorCard): { slug: string; section: string } | undefined {
  const guide = (card as { guide?: unknown }).guide;
  if (typeof guide !== 'string') return undefined;
  const match = /^([a-z0-9-]+)#([a-z0-9-]+)$/.exec(guide);
  return match ? { slug: match[1]!, section: match[2]! } : undefined;
}

/** The source's lines outside fences. */
function linesOutsideFences(body: string): string[] {
  const out: string[] = [];
  let inFence = false;
  for (const line of body.split('\n')) {
    if (line.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) out.push(line);
  }
  return out;
}

/** Every explicit `{#id}` a guide's headings carry, in order. */
function explicitIds(body: string): string[] {
  return linesOutsideFences(body)
    .map((line) => /^#{1,4} .*\{#([\w-]+)\}\s*$/.exec(line)?.[1])
    .filter((id): id is string => id !== undefined);
}

/** The `{#id}`s of the headings below `## … {#connect}`, to the next `##`. */
function idsUnderConnect(body: string): string[] {
  const lines = linesOutsideFences(body);
  const start = lines.findIndex((line) => /^## .*\{#connect\}\s*$/.test(line));
  if (start === -1) return [];
  const end = lines.findIndex((line, i) => i > start && /^## /.test(line));
  return lines
    .slice(start + 1, end === -1 ? undefined : end)
    .map((line) => /^#{3,4} .*\{#([\w-]+)\}\s*$/.exec(line)?.[1])
    .filter((id): id is string => id !== undefined);
}

/** The languages a guide is written in. */
const languagesOf = (slug: string): Locale[] => LOCALES.filter((locale) => SOURCES[`${locale}/${slug}`] !== undefined);

beforeEach(() => {
  setupGet.mockReset();
  editionFlag.selfhost = false;
  globalThis.sessionStorage.clear();
  window.localStorage.setItem('ownpace.locale', 'en');
});

describe('every card names its guide section (0148 T4)', () => {
  it('reads twenty cards, and the IMAP card on both sides', () => {
    // Guards the cases below: a card list that came back empty would pass them all.
    expect(CARDS.length).toBe(SOURCE_CARDS.length + TARGET_CARDS.length);
    expect(CARDS.filter((c) => c.id === 'imap').map((c) => c.role)).toEqual(['source', 'target']);
  });

  it.each(CARDS)('$role $id names a guide this build serves, as <slug>#<section>', ({ role, id, card }) => {
    const guide = guideOf(card);
    expect(guide, `the ${role} card '${id}' names no guide as <slug>#<section>`).toBeDefined();
    expect(
      GUIDE_SLUGS.has(guide!.slug),
      `the ${role} card '${id}' names '${guide!.slug}', which docs/guides/ does not serve`,
    ).toBe(true);
  });

  it.each(CARDS)(
    '$role $id: its section is a heading under connect, in every language its guide is written in',
    ({ role, id, card }) => {
      const guide = guideOf(card);
      expect(guide, `the ${role} card '${id}' names no guide`).toBeDefined();
      const languages = languagesOf(guide!.slug);
      // English always (D8); Dutch is held by TRANSLATION_PENDING (see the header).
      expect(languages, `${guide!.slug} is written in English`).toContain('en');
      for (const locale of languages) {
        expect(
          idsUnderConnect(SOURCES[`${locale}/${guide!.slug}`]!),
          `${locale}/${guide!.slug}.md has no {#${guide!.section}} under {#connect} for the ${role} card '${id}'`,
        ).toContain(guide!.section);
      }
    },
  );

  it('gives each card a section of its own, across both sides', () => {
    // Otherwise the three DAV cards could all point at `dav#connect`, and the
    // link would open the family rather than the card somebody picked.
    const guides = CARDS.map(({ card }) => (card as { guide?: string }).guide);
    expect(guides.filter((g) => g === undefined), 'a card names no guide').toEqual([]);
    expect(new Set(guides).size).toBe(guides.length);
  });
});

describe('both languages of a guide carry the same section ids (0148 T4)', () => {
  // One case over every guide written in both languages. Before this change
  // there was none, so it held vacuously; the five guides it came with are
  // written in both from the start.
  it('in the same order, so a link to a section lands in either language', () => {
    const [first, ...rest] = LOCALES;
    for (const slug of [...GUIDE_SLUGS].sort()) {
      if (languagesOf(slug).length !== LOCALES.length) continue;
      for (const locale of rest) {
        expect(explicitIds(SOURCES[`${locale}/${slug}`]!), `${locale}/${slug}.md against ${first}/${slug}.md`).toEqual(
          explicitIds(SOURCES[`${first}/${slug}`]!),
        );
      }
    }
  });
});

/** The page as the app mounts it. */
function renderAt(path: string, element: ReactElement, pattern: string, locale: Locale = 'en') {
  window.localStorage.setItem('ownpace.locale', locale);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LocaleProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={pattern} element={element} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

describe('the /docs index lists every guide a card names (0148 T4)', () => {
  it.each(['en', 'nl'] as const)('%s', (locale) => {
    const { container } = renderAt('/docs', <Docs />, '/docs', locale);
    const named = [...new Set(CARDS.map(({ card }) => guideOf(card)?.slug ?? `(${card.id} names none)`))].sort();
    const missing = named.filter((slug) => container.querySelector(`a[href="/docs/${slug}"]`) === null);
    expect(missing, 'the index does not list these guides').toEqual([]);
  });
});

describe('the checklist links the card’s own section (0148 T4)', () => {
  it.each(CARDS)('$role $id', async ({ role, id, card }) => {
    setupGet.mockResolvedValue({
      side: role,
      provider: id,
      steps: [],
      progress: { total: 0, done: 0, skipped: 0, open: 0, blockedOnOthers: 0, complete: false },
    });
    renderAt(`/setup/${role}/${id}`, <Setup />, '/setup/:side/:provider');

    const link = await screen.findByText(STRINGS.en['setup.fullGuide']);
    const guide = guideOf(card);
    expect(link.getAttribute('href')).toBe(`/docs/${guide?.slug}#${guide?.section}`);
  });
});

describe('the account form links the picked card’s section, at both doors (0148 T4)', () => {
  // The form the Accounts page and Start a migration share. The wizard linked
  // it too, until it retired (0153 D5); the link is on the form now, so it is
  // offered wherever an account is added.
  const guideLink = () => screen.getByText(STRINGS.en['setup.fullGuide']);
  // By its id: what a card is called on each side is the chooser's own test's (0189 T12).
  const pick = (card: FrontDoorCard) =>
    fireEvent.click(document.querySelector<HTMLElement>(`button[data-card="${card.id}"]`)!);
  const hrefFor = (card: FrontDoorCard) => {
    const guide = guideOf(card);
    return `/docs/${guide?.slug}#${guide?.section}`;
  };
  /** Beside the form, not instead of it: what was typed survives. */
  const expectNewTab = (link: HTMLElement, id: string) => {
    expect(link.getAttribute('target'), `${id}: the guide opens in a new tab`).toBe('_blank');
    expect(link.getAttribute('rel') ?? '', id).toMatch(/\bnoopener\b/);
  };
  /** The Accounts page's add form, opened on a side. */
  const openForm = async (role: Role) => {
    renderAt('/connections', <Connections />, '/connections');
    fireEvent.click(await screen.findByText(STRINGS.en['connections.add']));
    if (role === 'target') fireEvent.click(screen.getByRole('radio', { name: STRINGS.en['connections.targets'] }));
    fireEvent.click(screen.getByRole('button', { name: STRINGS.en['account.moreWays'] }));
  };

  it.each(SOURCE_CARDS.map((card) => ({ id: card.id, card })))('source $id', async ({ card }) => {
    // The export archive is on the appliance's Accounts page only (the owner,
    // 2026-10-04: "6. A"); every other card is on both.
    editionFlag.selfhost = card.id === 'archive';
    await openForm('source');
    pick(card);
    expect(guideLink().getAttribute('href')).toBe(hrefFor(card));
    expectNewTab(guideLink(), card.id);
  });

  it('target: every card', async () => {
    await openForm('target');
    for (const card of TARGET_CARDS) {
      pick(card);
      const link = within(document.body).getByText(STRINGS.en['setup.fullGuide']);
      expect(link.getAttribute('href'), card.id).toBe(hrefFor(card));
      expectNewTab(link, card.id);
      // A picked card stands alone: the list comes back for the next one.
      fireEvent.click(screen.getByRole('button', { name: STRINGS.en['account.chooseAnother'] }));
    }
  });
});

/**
 * A FIRST SCREEN FOR THE PERSON WHO CONNECTS ONE ACCOUNT (workplan 0189 T19,
 * finding F40).
 *
 * Somebody opens a guide at the moment they are stuck on connecting. On a
 * phone the Dutch Google guide was about 5,000 words and thirty screens, with
 * 47 fragments of code, and its first line was about the Microsoft guide. All
 * that a person with one account needs was in there, between the scopes and
 * the delegation that a Workspace administrator needs.
 *
 * So a guide opens with five sections, the same five everywhere: what you
 * need, what you press, what you will see at the provider, what to do when it
 * does not work, and how to stop. Together they are one screen to read: no
 * code, and under 400 words. Everything for an administrator comes after
 * them, from `connect` on, where each card keeps its own section.
 *
 * A card's link opens that card's own section, which is below the first
 * screen. So the account card's section points back to it, or the person the
 * screen was written for never sees it.
 *
 * Google, Microsoft and Apple first. Then the four new accounts a family
 * moves to: Soverin, Infomaniak, Nextcloud and Cirrux. Then Dropbox, and the
 * three for any provider: IMAP, JMAP and the DAV protocols. A guide joins
 * `FIRST_SCREEN` here, and `OPENS_WITH_A_FIRST_SCREEN` in `Docs.unit.test.tsx`,
 * when its own is written.
 *
 * The last two have the same five, each with a difference the screens make
 * (the owner, 2026-12-29: *"take your own proposal and list it"*). Box has no
 * button and no password of the person's own: an administrator makes an app
 * once, so *What you need* says who gives the three values. An export is no
 * account at all. Its presses are in *Start a migration*, the provider it
 * names is Google, where the export is asked for, and there is nothing to
 * take away afterwards.
 */
describe('a guide opens with a first screen for the person who connects one account (0189 T19, F40)', () => {
  /**
   * `provider` is how the third heading names where the person goes: a
   * provider's name, or, where the card is for any provider, what a person
   * calls theirs in each language. `cards` are the sections the account cards
   * link to (`front-door-cards.ts`): each points back to the first screen.
   */
  const FIRST_SCREEN: ReadonlyArray<{
    slug: string;
    provider: string | Readonly<Record<Locale, string>>;
    cards: readonly string[];
    press: keyof (typeof STRINGS)['en'];
    /**
     * What *What you press* names where nothing is added on Accounts: the
     * export archive, whose presses are in *Start a migration* and on the
     * migration's own page. Such a guide has no account to remove either.
     */
    pressed?: ReadonlyArray<keyof (typeof STRINGS)['en']>;
  }> = [
    // Every Google card opens the same window at Google, so each of their sections points back.
    {
      slug: 'google',
      provider: 'Google',
      cards: ['google', 'gmail', 'google-drive', 'google-calendar', 'google-contacts'],
      press: 'account.google.connect',
    },
    { slug: 'microsoft', provider: 'Microsoft', cards: ['microsoft'], press: 'account.microsoft.connect' },
    // Apple offers no button of its own: the press is the form's.
    { slug: 'apple', provider: 'Apple', cards: ['apple'], press: 'connections.addAndTest' },
    // The new accounts a family moves to. Each signs in with a password, so the press is the form's too.
    { slug: 'soverin', provider: 'Soverin', cards: ['soverin'], press: 'connections.addAndTest' },
    { slug: 'infomaniak', provider: 'Infomaniak', cards: ['infomaniak'], press: 'connections.addAndTest' },
    { slug: 'nextcloud', provider: 'Nextcloud', cards: ['nextcloud'], press: 'connections.addAndTest' },
    { slug: 'cirrux', provider: 'Cirrux', cards: ['cirrux'], press: 'connections.addAndTest' },
    { slug: 'dropbox', provider: 'Dropbox', cards: ['dropbox'], press: 'account.dropbox.connect' },
    // Any mail provider: the card names a protocol, and the person has a provider.
    {
      slug: 'imap',
      provider: { en: 'your mail provider', nl: 'uw mailaanbieder' },
      cards: ['imap-source', 'imap-target'],
      press: 'connections.addAndTest',
    },
    {
      slug: 'jmap',
      provider: { en: 'your mail provider', nl: 'uw mailaanbieder' },
      cards: ['jmap'],
      press: 'connections.addAndTest',
    },
    // Three protocols, each a card on both sides.
    {
      slug: 'dav',
      provider: { en: 'your provider', nl: 'uw aanbieder' },
      cards: ['caldav', 'carddav', 'webdav', 'caldav-source', 'carddav-source', 'webdav-source'],
      press: 'connections.addAndTest',
    },
    // No button and no password of the person's own: the press is the form's, with what an administrator gave.
    { slug: 'box', provider: 'Box', cards: ['box'], press: 'connections.addAndTest' },
    // No account: the tick box in *Start a migration*, then the press that counts the export and starts.
    {
      slug: 'archive',
      provider: 'Google',
      cards: ['archive'],
      press: 'mappings.action.reviewAndStart',
      pressed: ['mappings.new', 'start.what.heading', 'start.what.export.google-takeout', 'start.to.heading', 'mappings.action.reviewAndStart'],
    },
  ];
  const IDS = ['before', 'press', 'at-the-provider', 'if-it-fails', 'leaving'];
  const HEADINGS: Record<Locale, (provider: string) => string[]> = {
    en: (provider) => ['What you need', 'What you press', `What you will see at ${provider}`, 'If it does not work', 'Stopping'],
    nl: (provider) => ['Wat u nodig hebt', 'Wat u aanklikt', `Wat u bij ${provider} ziet`, 'Als het niet lukt', 'Stoppen'],
  };
  const cases = FIRST_SCREEN.flatMap((guide) =>
    LOCALES.map((locale) => ({
      ...guide,
      locale,
      provider: typeof guide.provider === 'string' ? guide.provider : guide.provider[locale],
    })),
  );

  /** A guide's parts: what stands before its first `##`, and each `##` section with its title, its id and its lines. */
  const partsOf = (body: string) => {
    const lines = body.split('\n');
    const starts = lines.flatMap((line, i) => (/^## /.test(line) ? [i] : []));
    const sections = starts.map((start, n) => {
      const heading = /^## (.*?)\s*\{#([\w-]+)\}\s*$/.exec(lines[start]!);
      return { title: heading?.[1], id: heading?.[2], lines: lines.slice(start + 1, starts[n + 1]) };
    });
    return { opening: lines.slice(1, starts[0]), sections };
  };
  /** The words a reader reads: no heading marks, list marks, ids, link targets or emphasis marks. */
  const wordsIn = (lines: readonly string[]): number =>
    lines
      .join('\n')
      .replace(/\{#[^}]*\}/g, ' ')
      .replace(/\]\([^)]*\)/g, ' ')
      .replace(/^\s*(#+|[-*]|\d+\.)\s/gm, ' ')
      .replace(/[*[\]`]/g, '')
      .split(/\s+/)
      // A full stop left alone where a link's target stood is no word.
      .filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

  it('counts words as a reader does', () => {
    expect(wordsIn(['## What you need {#before}', '', '1. Press **Add an account**, then [read this](#press).'])).toBe(10);
  });

  it.each(cases)('$locale/$slug begins with the five sections, by name and by id', ({ slug, locale, provider }) => {
    const { sections } = partsOf(SOURCES[`${locale}/${slug}`]!);
    expect(sections.slice(0, 5).map((s) => s.id)).toEqual(IDS);
    expect(sections.slice(0, 5).map((s) => s.title)).toEqual(HEADINGS[locale](provider));
    // And the cards' own sections come after them.
    expect(sections[5]?.id).toBe('connect');
  });

  it.each(cases)('$locale/$slug: one short paragraph stands before them, and it names no other guide', ({ slug, locale }) => {
    const opening = partsOf(SOURCES[`${locale}/${slug}`]!).opening.filter((line) => line.trim() !== '');
    expect(opening, 'what stands between the title and the first section').toHaveLength(1);
    expect(wordsIn(opening)).toBeLessThanOrEqual(30);
    expect(opening[0]).not.toMatch(/\.md|`/);
  });

  it.each(cases)('$locale/$slug: the first screen holds no code and stays under 400 words', ({ slug, locale }) => {
    const first = partsOf(SOURCES[`${locale}/${slug}`]!).sections.slice(0, 5);
    const lines = first.flatMap((s) => [s.title ?? '', ...s.lines]);
    expect(lines.filter((line) => line.includes('`')), 'code on the first screen').toEqual([]);
    expect(wordsIn(lines)).toBeLessThan(400);
    // Short enough to be a screen, and long enough to say something under each heading.
    for (const section of first) expect(wordsIn(section.lines), section.id).toBeGreaterThanOrEqual(15);
  });

  it.each(cases)('$locale/$slug: it names the page, the presses and the way to ask for help, as the screens do', ({ slug, locale, press, pressed }) => {
    const { sections } = partsOf(SOURCES[`${locale}/${slug}`]!);
    const said = (id: string) => sections.find((s) => s.id === id)!.lines.join('\n');
    const label = (key: keyof (typeof STRINGS)['en']) => `**${STRINGS[locale][key]}**`;
    for (const key of pressed ?? (['nav.connections', 'connections.add', press] as const)) {
      expect(said('press'), key).toContain(label(key));
    }
    expect(said('if-it-fails')).toContain(label('nav.reportProblem'));
    // Stopping is two things: at the provider, and the account here. An export signed in nowhere and added no account.
    if (pressed === undefined) expect(said('leaving')).toContain(label('nav.connections'));
  });

  it.each(cases)('$locale/$slug: each account card’s own section points back to the first screen', ({ slug, locale, cards }) => {
    const lines = SOURCES[`${locale}/${slug}`]!.split('\n');
    for (const card of cards) {
      const start = lines.findIndex((line) => new RegExp(`^#{3,4} .*\\{#${card}\\}\\s*$`).test(line));
      expect(start, `no section {#${card}}`).toBeGreaterThan(-1);
      // Its first words: the next line that is not empty.
      const first = lines.slice(start + 1).find((line) => line.trim() !== '')!;
      expect(first, `the first line of {#${card}}`).toMatch(/\]\(#(press|before)\)/);
    }
  });

  it('every card of a guide with a first screen is named above, or is an administrator’s', () => {
    // A card added to a guide later lands below the first screen without a way back, unless it is listed.
    const ADMINISTRATORS = new Set(['microsoft#oauth2', 'microsoft#graph']);
    const listed = new Set(FIRST_SCREEN.flatMap((guide) => guide.cards.map((card) => `${guide.slug}#${card}`)));
    const slugs = new Set(FIRST_SCREEN.map((guide) => guide.slug));
    const linked = [...SOURCE_CARDS, ...TARGET_CARDS].map((card) => card.guide).filter((guide) => slugs.has(guide.split('#')[0]!));
    expect(linked.length).toBeGreaterThan(10);
    expect(linked.filter((guide) => !listed.has(guide) && !ADMINISTRATORS.has(guide))).toEqual([]);
  });
});
