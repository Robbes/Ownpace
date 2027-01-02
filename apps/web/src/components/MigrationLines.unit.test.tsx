// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A MIGRATION'S LINES IN DUTCH (workplan 0154 T1 (b)): the sentence under each
 * stage is built from parts, so its digits and its word order have to come out
 * of the dictionary in the reader's language, not English's. The rules are
 * `stage-line.ts`'s; the pages' tests hold them in English.
 *
 * And an export's line (0153 open question 5, item 2): its files are its
 * photos, and before it starts it says it waits for the export, with how to
 * make one, in either language.
 *
 * And a migration that waits its turn for a pass (2026-12-23): under its
 * lines, once, whatever each data type says.
 *
 * And a sign-in that ended (workplan 0189 T2): its chip says *Needs you* in
 * amber where it said *Failed*, and the migration says once what happened and
 * where it is mended. A line still copying says when a pass last touched it.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '../i18n/index.tsx';
import { MigrationLines, MigrationTiles } from './MigrationLines.tsx';
import type { LinesProgress } from '../services/stage-line.ts';
import { ProgressReportSchema } from '../services/progress-service.ts';
import { connectionsApi, type ConnectionSummary } from '../services/mapping-service.ts';

// The accounts list, which only a migration whose sign-in ended reads.
vi.mock('../services/mapping-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/mapping-service.ts')>()),
  connectionsApi: { list: vi.fn() },
}));
const edition = vi.hoisted(() => ({ selfhost: false }));
vi.mock('../services/edition', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/edition.ts')>()),
  isSelfHost: () => edition.selfhost,
}));
const accountsMock = vi.mocked(connectionsApi.list);

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

const MAIL = {
  sourceType: 'gmail',
  targetType: 'soverin',
  status: 'active' as const,
  domains: ['email', 'calendar'] as ('email' | 'calendar')[],
  lastSyncAt: ago(120_000),
};

const progress = (check: LinesProgress['report']['check']): LinesProgress => ({
  report: {
    mappingId: 'm',
    domains: [
      { domain: 'email', state: 'completed', phase: 'active', itemsSynced: 18_234, itemsFound: 19_000, bytesTransferred: 0, lastSyncedAt: ago(120_000) },
      { domain: 'calendar', state: 'in_progress', phase: 'active', itemsSynced: 1_204, bytesTransferred: 0 },
    ],
    check,
  },
  failuresWaiting: 0,
});

const inDutch = (lines: LinesProgress) => {
  window.localStorage.setItem('ownpace.locale', 'nl');
  render(
    <LocaleProvider>
      <MigrationLines migration={MAIL} progress={lines} />
    </LocaleProvider>,
  );
};

beforeEach(() => {
  vi.resetAllMocks();
  edition.selfhost = false;
});
afterEach(() => window.localStorage.removeItem('ownpace.locale'));

describe('a migration’s lines, in Dutch', () => {
  it('says how far, with Dutch digits, and the last round', () => {
    inDutch(progress({ state: 'not_run' }));
    expect(screen.getByText('Wordt bijgehouden')).toBeInTheDocument();
    expect(screen.getByText('18.234 van ~19.000 · laatste ronde 2 minuten geleden')).toBeInTheDocument();
    expect(screen.getByText('1.204 gekopieerd · totaal niet bekend')).toBeInTheDocument();
  });

  it('says when the check passed, in Dutch word order', () => {
    inDutch(progress({ state: 'passed', at: ago(86_400_000) }));
    expect(screen.getByText('Klaar om over te stappen')).toBeInTheDocument();
    expect(screen.getByText('De verificatie is gisteren geslaagd')).toBeInTheDocument();
  });
});

/**
 * ALL OF THEM (workplan 0189 T18, small finding e; the owner, 2026-12-29). A
 * line said *412 van ~412*: about, beside two equal numbers.
 */
describe('a data type whose copies are all of it, once a first round is in', () => {
  const allIn = (over: Partial<LinesProgress> = {}, synced = 412): LinesProgress => ({
    report: {
      mappingId: 'm',
      domains: [
        { domain: 'email', state: 'completed', phase: 'active', itemsSynced: synced, itemsFound: 412, bytesTransferred: 0, lastSyncedAt: ago(120_000) },
        { domain: 'calendar', state: 'completed', phase: 'active', itemsSynced: 1, itemsFound: 1, bytesTransferred: 0, lastSyncedAt: ago(120_000) },
      ],
      check: { state: 'not_run' },
    },
    failuresWaiting: 0,
    ...over,
  });

  it('says all of them, in Dutch, and one as one', () => {
    inDutch(allIn());
    expect(screen.getByText('Alle 412 gekopieerd · laatste ronde 2 minuten geleden')).toBeInTheDocument();
    expect(screen.getByText('1 gekopieerd · laatste ronde 2 minuten geleden')).toBeInTheDocument();
    expect(screen.queryByText(/~/)).toBeNull();
  });

  it('and in English', () => {
    render(<MigrationLines migration={MAIL} progress={allIn()} />);
    expect(screen.getByText('All 412 copied · last pass 2 minutes ago')).toBeInTheDocument();
    expect(screen.getByText('1 copied · last pass 2 minutes ago')).toBeInTheDocument();
  });

  it('keeps its two numbers while failures wait on somebody, or could not be counted', () => {
    inDutch(allIn({ failuresWaiting: 2 }));
    expect(screen.getByText('412 van ~412 · laatste ronde 2 minuten geleden')).toBeInTheDocument();
    cleanup();
    inDutch(allIn({ failuresWaiting: undefined }));
    expect(screen.getByText('412 van ~412 · laatste ronde 2 minuten geleden')).toBeInTheDocument();
  });

  it('and while one is still missing', () => {
    inDutch(allIn({}, 411));
    expect(screen.getByText('411 van ~412 · laatste ronde 2 minuten geleden')).toBeInTheDocument();
  });
});

describe('a migration that waits its turn (2026-12-23)', () => {
  const held: LinesProgress = {
    ...progress({ state: 'not_run' }),
    report: { ...progress({ state: 'not_run' }).report, waitsForItsTurn: true },
  };
  const inEnglish = (lines: LinesProgress) =>
    render(
      <LocaleProvider>
        <MigrationLines migration={MAIL} progress={lines} />
      </LocaleProvider>,
    );

  it('says so once, under its lines, and that it starts by itself', () => {
    inEnglish(held);
    expect(
      screen.getByText('Waiting its turn: the next pass starts by itself as soon as there is room.'),
    ).toBeInTheDocument();
    expect(document.querySelectorAll('[data-waits="turn"]')).toHaveLength(1);
  });

  it('says it in Dutch', () => {
    inDutch(held);
    expect(
      screen.getByText('Is nog niet aan de beurt: de volgende ronde begint vanzelf zodra er plaats is.'),
    ).toBeInTheDocument();
  });

  it('says nothing of it for one that does not wait', () => {
    inEnglish(progress({ state: 'not_run' }));
    expect(document.querySelector('[data-waits="turn"]')).toBeNull();
  });

  it('reaches the page through the parse, which keeps only what it names', () => {
    expect(ProgressReportSchema.parse({ mappings: [held.report] }).mappings[0]).toEqual(held.report);
  });

  /**
   * Another migration takes its copies out of the same new account (workplan 0190, 2027-01-02). Until that is done this one copies nothing, and its
   * lines said that it was copying. Room for a pass would not help it, so that is not said beside it.
   */
  it('or waits for another one that starts over: what for, and that it goes on by itself', () => {
    const waits: LinesProgress = { ...held, report: { ...held.report, waitsForAnother: true } };
    expect(ProgressReportSchema.parse({ mappings: [waits.report] }).mappings[0]).toEqual(waits.report);
    inEnglish(waits);
    expect(screen.getByText('Waiting for another migration into the same new account, which is starting over. After that this one goes on by itself.')).toBeInTheDocument();
    expect([...document.querySelectorAll('[data-waits]')].map((one) => one.getAttribute('data-waits'))).toEqual(['another']);
    cleanup();
    inDutch(waits);
    expect(screen.getByText('Wacht op een andere migratie naar hetzelfde nieuwe account, die opnieuw begint. Daarna gaat deze vanzelf verder.')).toBeInTheDocument();
  });
});

/**
 * The owner's Q2 of workplan 0189 (2026-12-27): *Wacht op u*, in amber. It said
 * *Failed* in red since 2026-12-23, and never the green *Kept in step* before.
 */
describe('a data type whose sign-in ended (workplan 0189 T2)', () => {
  const ended = (cause = 'auth_expired'): LinesProgress => {
    const p = progress({ state: 'not_run' });
    const [email, calendar] = p.report.domains;
    return {
      ...p,
      report: {
        ...p.report,
        domains: [
          { ...email!, state: 'failed', lastErrorCategory: cause as 'auth_expired' },
          { ...calendar!, state: 'failed', lastErrorCategory: cause as 'auth_expired' },
        ],
      },
    };
  };
  const GOOGLE: ConnectionSummary = {
    id: 'c-google',
    role: 'source',
    kind: 'gmail',
    displayName: 'anna@example.test',
    status: 'connected',
    createdAt: '2026-12-01T08:00:00.000Z',
    usedByMigrations: 1,
    standingFailures: [
      { mappingId: 'm', mappingName: 'Anna’s mail', category: 'auth_expired', domains: ['email', 'calendar'], asOf: ago(3_600_000), side: 'source' },
    ],
  };
  const draw = (lines: LinesProgress, locale: 'en' | 'nl' = 'en') => {
    if (locale === 'nl') window.localStorage.setItem('ownpace.locale', 'nl');
    return render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <LocaleProvider>
          <MemoryRouter>
            <MigrationLines migration={MAIL} progress={lines} />
          </MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>,
    );
  };
  const said = () => document.querySelector<HTMLElement>('[data-sign-in-ended]');

  it('says Needs you in amber on its line, and never Failed or Kept in step', async () => {
    accountsMock.mockResolvedValue([GOOGLE]);
    draw(ended());
    const line = document.querySelector<HTMLElement>('[data-domain="email"]')!;
    const chip = within(line).getByText('Needs you');
    expect(chip.className).toContain('bg-yellow-100');
    expect(within(line).getByText('18,234 of ~19,000 · last pass 2 minutes ago')).toBeInTheDocument();
    expect(screen.queryByText('Failed')).not.toBeInTheDocument();
    expect(screen.queryByText('Kept in step')).not.toBeInTheDocument();
    // The stage is the server's, for whatever else reads the line.
    expect(line.getAttribute('data-stage')).toBe('failed');
  });

  it('says once, under the migration, that Google ended it, that nothing is lost, and where it is mended', async () => {
    accountsMock.mockResolvedValue([GOOGLE]);
    draw(ended());
    await vi.waitFor(() => expect(said()).not.toBeNull());
    expect(said()!.textContent).toBe(
      'Google ended the sign-in, so copying has stopped for now. Nothing is lost. Reconnect and it carries on where it was. Reconnect',
    );
    // Once, though two of its data types wait.
    expect(document.querySelectorAll('[data-sign-in-ended]')).toHaveLength(1);
    expect(within(said()!).getByRole('link', { name: 'Reconnect' })).toHaveAttribute('href', '/connections');
    expect(said()!.getAttribute('data-tone')).toBe('amber');
  });

  it('nl: Wacht op u, en de zin', async () => {
    accountsMock.mockResolvedValue([GOOGLE]);
    draw(ended(), 'nl');
    expect(screen.getAllByText('Wacht op u')).toHaveLength(2);
    expect(screen.queryByText('Mislukt')).not.toBeInTheDocument();
    await vi.waitFor(() => expect(said()).not.toBeNull());
    expect(said()!.textContent).toBe(
      'Google heeft de aanmelding beëindigd, dus het kopiëren staat nu stil. Er is niets verloren. Verbind opnieuw, dan gaat het verder waar het was. Opnieuw verbinden',
    );
  });

  it('an account its person signed in to: a new link, on their page, since Accounts has no button for it', async () => {
    accountsMock.mockResolvedValue([{ ...GOOGLE, signInOnMigrations: true, connectedBy: { personId: 'p-anna', name: 'Anna' } }]);
    draw(ended());
    await vi.waitFor(() => expect(said()).not.toBeNull());
    expect(said()!.textContent).toBe(
      'Google ended the sign-in, so copying has stopped for now. Nothing is lost. Anna signed in to this account themselves, through their link. Tell Anna to open that link and sign in again there. If that does not work, make Anna a new link. After they sign in, it carries on where it was. The link for Anna',
    );
    expect(within(said()!).getByRole('link', { name: 'The link for Anna' })).toHaveAttribute(
      'href',
      '/people/p-anna#for-them',
    );
    expect(within(said()!).queryByRole('link', { name: 'Reconnect' })).toBeNull();
  });

  it('another provider, or a side the pass could not tell: no company is named, and Accounts says how', async () => {
    accountsMock.mockResolvedValue([{ ...GOOGLE, standingFailures: [{ ...GOOGLE.standingFailures![0]!, side: null }] }]);
    draw(ended());
    await vi.waitFor(() => expect(said()).not.toBeNull());
    expect(said()!.textContent).toBe(
      'The sign-in to an account of this migration no longer works, so copying has stopped for now. Nothing is lost. Accounts shows which account it is and how to connect it again. Open Accounts',
    );
    expect(within(said()!).getByRole('link', { name: 'Open Accounts' })).toHaveAttribute('href', '/connections');
  });

  it('says the same where the accounts could not be read', async () => {
    accountsMock.mockRejectedValue(new Error('the accounts list did not answer'));
    draw(ended());
    await vi.waitFor(() => expect(said()).not.toBeNull());
    expect(said()!.textContent).toContain('The sign-in to an account of this migration no longer works');
    expect(within(said()!).getByRole('link', { name: 'Open Accounts' })).toBeInTheDocument();
  });

  it('says nothing yet while the accounts are being read, so the sentence never changes under the reader', () => {
    accountsMock.mockReturnValue(new Promise(() => {}));
    draw(ended());
    expect(screen.getAllByText('Needs you')).toHaveLength(2);
    expect(said()).toBeNull();
  });

  it('self-hosted: what happened, and no link to a page it does not have', () => {
    edition.selfhost = true;
    draw(ended());
    expect(said()!.textContent).toBe(
      'The sign-in to an account of this migration no longer works, so copying has stopped for now. Nothing is lost.',
    );
    expect(within(said()!).queryByRole('link')).toBeNull();
    expect(accountsMock).not.toHaveBeenCalled();
  });

  it('what did fail still says Failed, in red, and reads no accounts', () => {
    draw(ended('target_full'));
    const line = document.querySelector<HTMLElement>('[data-domain="email"]')!;
    expect(within(line).getByText('Failed').className).toContain('bg-red-100');
    expect(screen.queryByText('Needs you')).not.toBeInTheDocument();
    expect(said()).toBeNull();
    expect(accountsMock).not.toHaveBeenCalled();
  });

  it('nl: wat wel mislukte, zegt Mislukt', () => {
    draw(ended('target_full'), 'nl');
    expect(screen.getAllByText('Mislukt')).toHaveLength(2);
    expect(screen.queryByText('Wordt bijgehouden')).not.toBeInTheDocument();
  });
});

/** A count that has not moved since yesterday read as stuck (workplan 0189, F16). */
describe('a line still copying says when a pass last touched it (workplan 0189 T2)', () => {
  const copying = (lastActiveAt?: string): LinesProgress => {
    const p = progress({ state: 'not_run' });
    const [email, calendar] = p.report.domains;
    return { ...p, report: { ...p.report, domains: [email!, { ...calendar!, itemsFound: 2_000, ...(lastActiveAt ? { lastActiveAt } : {}) }] } };
  };

  it('en: the count, and last active', () => {
    render(
      <LocaleProvider>
        <MigrationLines migration={MAIL} progress={copying(ago(240_000))} />
      </LocaleProvider>,
    );
    expect(screen.getByText('1,204 of ~2,000 · last active 4 minutes ago')).toBeInTheDocument();
  });

  it('nl: laatst actief', () => {
    inDutch(copying(ago(5 * 3_600_000)));
    expect(screen.getByText('1.204 van ~2.000 · laatst actief 5 uur geleden')).toBeInTheDocument();
  });

  it('says the count alone where no pass has touched it yet', () => {
    inDutch(copying());
    expect(screen.getByText('1.204 van ~2.000')).toBeInTheDocument();
  });

  it('reaches the page through the parse, which keeps only what it names', () => {
    const report = copying(ago(240_000)).report;
    expect(ProgressReportSchema.parse({ mappings: [report] }).mappings[0]).toEqual(report);
  });
});

/**
 * Pause is one press, and the card said the word and no more (workplan 0189
 * T3, F18). Pause is also what the app recommends in place of deleting.
 */
describe('a paused migration says what paused means (workplan 0189 T3)', () => {
  const PAUSED = { ...MAIL, status: 'paused' as const };
  const paused = (): LinesProgress => {
    const p = progress({ state: 'not_run' });
    return { ...p, report: { ...p.report, domains: p.report.domains.map((d) => ({ ...d, phase: 'paused', lastSyncedAt: ago(120_000) })) } };
  };
  const said = () => document.querySelector<HTMLElement>('[data-paused]');

  it('says once under its lines that nothing is copied until it is started again, and that what was copied stays', () => {
    render(
      <LocaleProvider>
        <MigrationLines migration={PAUSED} progress={paused()} />
      </LocaleProvider>,
    );
    expect(screen.getAllByText('Paused')).toHaveLength(2);
    expect(said()!.textContent).toBe('Nothing is copied until you start again. What was copied stays.');
    expect(document.querySelectorAll('[data-paused]')).toHaveLength(1);
  });

  it('nl', () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    render(
      <LocaleProvider>
        <MigrationLines migration={PAUSED} progress={paused()} />
      </LocaleProvider>,
    );
    expect(said()!.textContent).toBe('Er wordt niets gekopieerd tot u weer start. Wat al gekopieerd is, blijft staan.');
  });

  it('says it from what the list carries too, while the progress is not read', () => {
    render(
      <LocaleProvider>
        <MigrationLines migration={PAUSED} />
      </LocaleProvider>,
    );
    expect(said()).not.toBeNull();
  });

  it('says nothing of it for a migration that never started: nothing was copied, and its chip says Not started', () => {
    render(
      <LocaleProvider>
        <MigrationLines migration={{ ...PAUSED, lastSyncAt: null }} />
      </LocaleProvider>,
    );
    expect(screen.getAllByText('Not started').length).toBeGreaterThan(0);
    expect(said()).toBeNull();
  });

  it('says nothing of it for a migration that runs, though one data type was stopped', () => {
    const p = progress({ state: 'not_run' });
    const [email, calendar] = p.report.domains;
    render(
      <LocaleProvider>
        <MigrationLines migration={MAIL} progress={{ ...p, report: { ...p.report, domains: [email!, { ...calendar!, stopped: true as const, lastSyncedAt: ago(120_000) }] } }} />
      </LocaleProvider>,
    );
    expect(screen.getByText('Paused')).toBeInTheDocument();
    expect(said()).toBeNull();
  });
});

describe('a line says which way it goes, to a screen reader too', () => {
  // The arrow is drawn (aria-hidden) and each tile's letter is hidden, so the
  // line was heard as *Gmail Soverin*: nothing said which was the source.
  const line = () => {
    const arrows = document.querySelectorAll('[data-domain="email"] span[aria-hidden="true"]');
    return [...arrows].find((a) => a.textContent === '→')!.parentElement!;
  };

  it('en: Gmail to Soverin', () => {
    render(
      <LocaleProvider>
        <MigrationLines migration={MAIL} />
      </LocaleProvider>,
    );
    expect(line().textContent).toBe('GGmail→toSSoverin');
  });

  it('nl: Gmail naar Soverin', () => {
    inDutch(progress({ state: 'not_run' }));
    expect(line().textContent).toBe('GGmail→naarSSoverin');
  });
});

describe('an export’s line (0153 open question 5, item 2)', () => {
  const EXPORT = {
    sourceType: 'archive',
    targetType: 'nextcloud',
    status: 'paused' as const,
    domains: ['file'] as 'file'[],
    lastSyncAt: null,
  };
  const draw = (migration: typeof EXPORT | (Omit<typeof EXPORT, 'status' | 'lastSyncAt'> & { status: 'active'; lastSyncAt: string })) =>
    render(
      <LocaleProvider>
        <MemoryRouter>
          <MigrationLines migration={migration} />
        </MemoryRouter>
      </LocaleProvider>,
    );

  it('names its files as photos, and says before it starts that it waits for the export, with how', () => {
    draw(EXPORT);
    expect(screen.getByText('Photos')).toBeInTheDocument();
    expect(screen.getByText('Not started')).toBeInTheDocument();
    // The row does not say whose export it is, and Apple's is no Takeout
    // (workplan 0189, small finding s). So the line names none.
    expect(screen.getByText(/Waiting for the export/)).toBeInTheDocument();
    expect(screen.queryByText(/Takeout/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'how to make one →' })).toHaveAttribute('href', '/docs/archive#from-the-flow');
    expect(screen.queryByText('No pass yet')).not.toBeInTheDocument();
  });

  it('waits no longer once it has run', () => {
    draw({ ...EXPORT, status: 'active', lastSyncAt: ago(120_000) });
    expect(screen.queryByText(/Waiting for the export/)).not.toBeInTheDocument();
    expect(screen.getByText('Photos')).toBeInTheDocument();
  });

  it('says it in Dutch', () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    draw(EXPORT);
    expect(screen.getByText("Foto's")).toBeInTheDocument();
    expect(screen.getByText(/Wacht op de export/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'zo maakt u er een →' })).toBeInTheDocument();
  });
});

/**
 * A MAIL SERVER'S LINE, IN WORDS A PERSON HAS (the owner, 2026-10-18). Pieter's
 * KPN line read *IMAP → JMAP*, where *Start a migration* had called the same
 * account *Another mail provider*. The line names both sides in plain words,
 * the protocol in brackets, as the Microsoft pair keeps its own.
 */
describe('a mail server’s line names both sides in plain words (2026-10-18)', () => {
  const KPN = {
    sourceType: 'imap',
    targetType: 'jmap',
    status: 'active' as const,
    domains: ['email'] as 'email'[],
    lastSyncAt: ago(120_000),
  };
  const draw = (locale: 'en' | 'nl') => {
    window.localStorage.setItem('ownpace.locale', locale);
    render(
      <LocaleProvider>
        <MigrationLines migration={KPN} />
      </LocaleProvider>,
    );
  };

  it('en: Other mail provider (IMAP) to Mail server (JMAP)', () => {
    draw('en');
    expect(screen.getByText('Other mail provider (IMAP)')).toBeInTheDocument();
    expect(screen.getByText('Mail server (JMAP)')).toBeInTheDocument();
    expect(screen.queryByText('IMAP')).toBeNull();
    expect(screen.queryByText('JMAP')).toBeNull();
  });

  it('nl: Andere mailaanbieder (IMAP) naar Mailserver (JMAP)', () => {
    draw('nl');
    expect(screen.getByText('Andere mailaanbieder (IMAP)')).toBeInTheDocument();
    expect(screen.getByText('Mailserver (JMAP)')).toBeInTheDocument();
  });
});

/**
 * ON A PHONE, A MIGRATION DRAWS ITS TWO TILES ONCE, UNDER ITS NAME (the owner,
 * 2026-10-19, workplan 0159 round 2). Below `sm` every line repeated *Gmail →
 * Soverin* under a migration whose name already said it, three rows a line.
 * There the page draws the pair once (`MigrationTiles`), and each line keeps
 * its data type, stage and sentence; from `sm` up each line draws the pair, as
 * it always did. Only CSS chooses, which jsdom does not apply, so these read
 * the classes: the copy not shown is `display: none`, so a screen reader hears
 * the pair once per migration on a phone, and once per line on a computer.
 */
describe('on a phone, a migration draws its two tiles once, under its name (2026-10-19)', () => {
  /** Every pair of tiles in `root`: the arrow's parent. */
  const pairsIn = (root: ParentNode) =>
    [...root.querySelectorAll('span[aria-hidden="true"]')].filter((a) => a.textContent === '→').map((a) => a.parentElement!);

  it('draws a line’s tiles from sm up only, and the rest of the line at every width', () => {
    render(
      <LocaleProvider>
        <MigrationLines migration={MAIL} progress={progress({ state: 'not_run' })} />
      </LocaleProvider>,
    );
    const lines = [...document.querySelectorAll('li[data-domain]')];
    expect(lines).toHaveLength(2);
    for (const li of lines) {
      const pairs = pairsIn(li);
      expect(pairs).toHaveLength(1);
      expect(pairs[0]!.classList, 'a line’s tiles still show on a phone').toContain('hidden');
      expect(pairs[0]!.classList, 'a line’s tiles are gone on a computer').toContain('sm:flex');
      expect(pairs[0]!.classList).not.toContain('flex');
      // Nothing else of the line is hidden at any width: its data type, stage
      // and sentence are what a phone reads of it.
      expect([...li.querySelectorAll('.hidden, .sm\\:hidden')]).toEqual(pairs);
    }
    expect(screen.getByText('Email')).toBeInTheDocument();
    expect(screen.getByText('Calendar')).toBeInTheDocument();
    expect(screen.getByText('18,234 of ~19,000 · last pass 2 minutes ago')).toBeInTheDocument();
  });

  it('draws the migration’s pair below sm only, naming where from and where to, heard as such', () => {
    render(
      <LocaleProvider>
        <MigrationTiles migration={MAIL} />
      </LocaleProvider>,
    );
    const pairs = pairsIn(document.body);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.classList, 'the migration’s pair is not drawn on a phone').toContain('flex');
    expect(pairs[0]!.classList, 'the migration’s pair shows on a computer too').toContain('sm:hidden');
    expect(pairs[0]!.classList).not.toContain('hidden');
    expect(pairs[0]!.textContent).toBe('GGmail→toSSoverin');
    expect(within(pairs[0]!).getByText('to')).toHaveClass('sr-only');
  });

  it('nl: Gmail naar Soverin, in the words a line says it with', () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    render(
      <LocaleProvider>
        <MigrationTiles migration={MAIL} />
        <MigrationLines migration={MAIL} />
      </LocaleProvider>,
    );
    const [once, ...lines] = pairsIn(document.body);
    expect(once!.textContent).toBe('GGmail→naarSSoverin');
    expect(within(once!).getByText('naar')).toHaveClass('sr-only');
    // The same words at both widths: only which copy is drawn changes.
    expect(lines.map((l) => l.textContent)).toEqual(['GGmail→naarSSoverin', 'GGmail→naarSSoverin']);
  });
});
