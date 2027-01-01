// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE REPORT OF WHAT ARRIVED, AS A PAGE (workplan 0154 T5): what was found,
 * what arrived, what could not come and why, what waits on a decision, what was
 * removed, what the check compared, and the access only the reader can
 * withdraw. In the reader's language around the server's findings, which stay
 * verbatim; a count nobody took, or a check nobody could read, said as that
 * (hard rule 9). The download beside it, and the confirmed list one link away.
 */
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '../i18n/index.tsx';
import { WHY_NOT_COPIED } from '@openmig/shared';
import type { ReadReport } from '../services/report-service.ts';

const { fetchReportMock, fetchVerifyReportMock, edition } = vi.hoisted(() => ({
  fetchReportMock: vi.fn(),
  fetchVerifyReportMock: vi.fn(),
  edition: { selfhost: false },
}));
// VITE_EDITION is baked in at build time, so the edition is swapped here (edition.unit.test.ts explains why).
vi.mock('../services/edition.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/edition.ts')>();
  return { ...actual, isSelfHost: () => edition.selfhost };
});
vi.mock('../services/report-service', () => ({ fetchReport: fetchReportMock }));
vi.mock('../services/operating-service', () => ({
  fetchVerifyReport: fetchVerifyReportMock,
  fetchCompletionReport: vi.fn(),
}));

import Report from './Report.tsx';

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

const REPORT: ReadReport = {
  mappingId: 'm1',
  name: 'Anna — Gmail to Soverin',
  sourceType: 'gmail',
  targetType: 'soverin',
  lifecycle: 'active',
  generatedAt: '2026-10-03T21:00:00.000Z',
  domains: [
    { domain: 'email', state: 'completed', itemsSynced: 18_234, itemsFailed: 3, bytesTransferred: 0, itemsFound: 18_300, lastError: 'IMAP FETCH failed: message too large' },
    { domain: 'contact', state: 'completed', itemsSynced: 210, itemsFailed: 0, bytesTransferred: 0, itemsAdopted: 402 },
    { domain: 'task', state: 'skipped', itemsSynced: 0, itemsFailed: 0, bytesTransferred: 0 },
  ],
  queues: { movesOpen: 0, movesAcknowledged: 0, relocationsOpen: 0, deletionsOpen: 2, deletionsAcknowledged: 1, failuresNeedingDecision: 3 },
  applied: { deletionsApplied: 4, relocationsApplied: 1, refused: 0 },
  sharing: { applied: 2, doneManual: 1, skipped: 0, open: 3, openManual: 1 },
  verdict: 'complete_with_decisions_pending',
};

/** The verdict on that report, in counts and never as *everything* (2026-12-23). */
const PENDING =
  'The copy is done, but some items still wait on your decision. Arrived: 18,444. Could not be copied: 3.';

const check = (canProceedToCutover: boolean) => ({
  state: 'done',
  startedAt: daysAgo(2),
  finishedAt: daysAgo(2),
  report: {
    m1: {
      canProceedToCutover,
      mail: { status: 'PASS', sourceCount: 18_300, targetCount: 18_297, checksumMatches: 50, checksumSampleSize: 50 },
      calendar: { status: 'SKIPPED', sourceCount: 0, targetCount: 0, checksumMatches: 0, checksumSampleSize: 0 },
      contacts: { status: 'PASS', sourceCount: 612, targetCount: 612, checksumMatches: 20, checksumSampleSize: 20 },
      files: { status: 'SKIPPED', sourceCount: 0, targetCount: 0, checksumMatches: 0, checksumSampleSize: 0 },
      tasks: { status: 'SKIPPED', sourceCount: 0, targetCount: 0, checksumMatches: 0, checksumSampleSize: 0 },
    },
  },
});

const renderAt = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LocaleProvider>
        <MemoryRouter initialEntries={['/mappings/m1/report']}>
          <Routes>
            <Route path="/mappings/:mappingId/report" element={<Report />} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );

const line = (domain: string) => document.querySelector(`[data-domain="${domain}"]`) as HTMLElement;

beforeEach(() => {
  vi.resetAllMocks();
  fetchReportMock.mockResolvedValue({ report: REPORT, markdown: '# report' });
  fetchVerifyReportMock.mockResolvedValue(check(true));
});
afterEach(() => {
  window.localStorage.removeItem('ownpace.locale');
  edition.selfhost = false;
});

describe('a migration’s report, as a page', () => {
  it('says the verdict, and per data type what was found, arrived, left as it was and could not come', async () => {
    renderAt();
    expect(await screen.findByRole('heading', { level: 2, name: 'The report' })).toBeInTheDocument();
    expect(await screen.findByText(PENDING)).toBeInTheDocument();
    const mail = within(line('email'));
    // The state rides with the type's name, so a phone keeps it without a column of its own.
    expect(within(mail.getByText('Email').closest('td')!).getByText('Completed')).toBeInTheDocument();
    expect(mail.getByText('18,300')).toBeInTheDocument();
    expect(mail.getByText('18,234')).toBeInTheDocument();
    expect(mail.getByText('3')).toBeInTheDocument();
    // A count nobody took is said as that, never 0.
    expect(within(line('contact')).getByText('not counted')).toBeInTheDocument();
    expect(within(line('contact')).getByText('402')).toBeInTheDocument();
    expect(screen.getByText('Not part of this migration: tasks.')).toBeInTheDocument();
  });

  // 2026-12-23: it said *Complete: everything has arrived* over an item still
  // failing, over one a decision left behind, and over a migration of only
  // the last 90 days.
  it.each([
    [
      'complete_with_items_not_copied',
      'The copy is done, but not every item could be copied. Arrived: 18,444. Could not be copied: 10.',
      'De kopie is klaar, maar niet elk item kon mee. Aangekomen: 18.444. Niet meegekomen: 10.',
    ],
    [
      // Of what it carries (2026-12-23): it carries no files or calendars, and its contacts came whole.
      'last_90_days_only',
      'Only the last 90 days of email: what is older is still only in the old account. ' +
        'Arrived: 18,444. Could not be copied: 10. Some items still wait on your decision.',
      'Alleen de afgelopen 90 dagen van e-mail: wat ouder is, staat alleen nog in het oude account. ' +
        'Aangekomen: 18.444. Niet meegekomen: 10. Sommige items wachten nog op uw beslissing.',
    ],
    [
      'complete',
      'The copy is done. Arrived: 18,444. Nothing failed, and nothing waits on a decision.',
      'De kopie is klaar. Aangekomen: 18.444. Er is niets mislukt, en niets wacht op uw beslissing.',
    ],
  ] as const)('says %s in counts, in both languages', async (verdict, en, nl) => {
    const domains = REPORT.domains.map((d) => (d.domain === 'contact' ? { ...d, itemsLeftBehind: 7 } : d));
    fetchReportMock.mockResolvedValue({ report: { ...REPORT, domains, verdict }, markdown: '' });
    const { unmount } = renderAt();
    expect(await screen.findByText(en)).toBeInTheDocument();
    // What a decision left behind did not arrive: in the same column, and said.
    expect(within(line('contact')).getByText('7')).toBeInTheDocument();
    expect(screen.getByText('Of these, 7 left behind by a decision.')).toBeInTheDocument();
    unmount();
    window.localStorage.setItem('ownpace.locale', 'nl');
    renderAt();
    expect(await screen.findByText(nl)).toBeInTheDocument();
    expect(screen.getByText('Hiervan 7 bewust achtergelaten.')).toBeInTheDocument();
  });

  it('names every data type that has a window, and no decision where none waits', async () => {
    const more = ['file', 'calendar'].map((domain) => ({ ...REPORT.domains[1]!, domain: domain as 'file' | 'calendar' }));
    const queues = { ...REPORT.queues, deletionsOpen: 0, failuresNeedingDecision: 0 };
    fetchReportMock.mockResolvedValue({
      report: { ...REPORT, domains: [...REPORT.domains, ...more], queues, verdict: 'last_90_days_only' },
      markdown: '',
    });
    renderAt();
    const said = await screen.findByText(/^Only the last 90 days of email, files, and calendar:/);
    expect(said.textContent).not.toMatch(/decision|contacts/);
  });

  /**
   * The frame's header is the page's one h1 ("Report — Anna — Gmail to
   * Soverin"); the page under it said the migration's name again as a second
   * h1. It names itself as an h2, and the report's sections sit under it.
   */
  it('leaves the h1 to the frame: the page is an h2, its sections h3 beneath it', async () => {
    renderAt();
    await screen.findByText(PENDING);
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['The report']);
    expect(screen.getByRole('heading', { level: 3, name: 'What arrived' })).toBeInTheDocument();
  });

  it('says why something could not come in the provider’s own words, and where to see which', async () => {
    renderAt();
    expect(await screen.findByText('IMAP FETCH failed: message too large')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See which, and why' })).toHaveAttribute('href', '/mappings/m1/failures');
  });

  it('underlines a link that sits in a sentence, so it does not read as one more word', async () => {
    // Teal on dark grey is 1.08:1; colour alone does not tell a link apart.
    renderAt();
    await screen.findByText('IMAP FETCH failed: message too large');
    for (const name of ['See which, and why', 'Deletions', 'Failures']) {
      expect(screen.getByRole('link', { name }).className.split(' '), name).toContain('underline');
    }
  });

  // The mail of a finished migration says that the report names what was not
  // copied, and why. It counted an item somebody left behind, and named none
  // (2026-12-30).
  describe('what was not copied', () => {
    const NOT_COPIED: NonNullable<ReadReport['notCopied']> = [
      {
        domain: 'file',
        category: 'too_large',
        why: WHY_NOT_COPIED.too_large,
        count: 1_202,
        items: [{ name: 'trip.mp4', place: 'Videos/2019' }, { place: 'Videos/2020' }],
      },
      { domain: 'file', category: 'unknown', why: WHY_NOT_COPIED.unknown, count: 1, items: [{ name: 'odd.bin', words: 'PUT failed with status 418' }] },
    ];
    const withThem = (notCopied: ReadReport['notCopied']) =>
      fetchReportMock.mockResolvedValue({ report: { ...REPORT, notCopied }, markdown: '# report' });
    const under = (why: string) => within(document.querySelector(`[data-why="${why}"]`) as HTMLElement);

    it('names each item with its folder, under the reason, and says where the rest are', async () => {
      withThem(NOT_COPIED);
      renderAt();
      expect(await screen.findByRole('heading', { level: 3, name: 'What was not copied' })).toBeInTheDocument();
      const large = under('too_large');
      expect(large.getByText('Too large to copy in one go (1,202)')).toBeInTheDocument();
      expect(large.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['trip.mp4Videos/2019', 'Videos/2020']);
      expect(large.getByText(/And 1,200 more\./)).toBeInTheDocument();
      expect(large.getByRole('link', { name: 'What is confirmed, item by item' })).toHaveAttribute('href', '/mappings/m1/confirmed');
      // What was recorded, only where the reason is not known.
      expect(under('unknown').getByText('PUT failed with status 418')).toBeInTheDocument();
      expect(under('unknown').queryByRole('link')).toBeNull();
    });

    it('in Dutch, in the report’s own words', async () => {
      window.localStorage.setItem('ownpace.locale', 'nl');
      withThem(NOT_COPIED);
      renderAt();
      expect(await screen.findByRole('heading', { level: 3, name: 'Wat niet is meegekomen' })).toBeInTheDocument();
      expect(under('too_large').getByText('Te groot om in één keer te kopiëren (1.202)')).toBeInTheDocument();
      expect(under('too_large').getByText(/En nog 1\.200\./)).toBeInTheDocument();
      expect(under('unknown').getByText('Wij weten niet wat hier misging (1)')).toBeInTheDocument();
    });

    it.each([
      ['en', 'The new account has another file with this name, or another version of it (1)', 'Give the file in the new account another name, and this one is copied in the next pass.', 'Of these, 1 because the new account has another file with the same name.'],
      ['nl', 'Het nieuwe account heeft een ander bestand met deze naam, of een andere versie ervan (1)', 'Geef het bestand in het nieuwe account een andere naam, dan komt dit in de volgende ronde alsnog mee.', 'Hiervan 1 omdat het nieuwe account een ander bestand met dezelfde naam heeft.'],
    ])('names a file whose name another file has there, and what its owner can do while it runs, in %s (0058 T23)', async (locale, why, tip, counted) => {
      window.localStorage.setItem('ownpace.locale', locale);
      const taken = { domain: 'file' as const, category: 'name_taken' as const, why: WHY_NOT_COPIED.name_taken, count: 1, items: [{ name: 'cv.pdf', place: 'Documents' }] };
      const domains = [{ domain: 'file' as const, state: 'completed' as const, itemsSynced: 7, itemsFailed: 0, bytesTransferred: 1, itemsNameTaken: 1 }];
      const report = { ...REPORT, domains, notCopied: [taken] };
      for (const lifecycle of ['active', 'done']) {
        fetchReportMock.mockResolvedValue({ report: { ...report, lifecycle }, markdown: '# report' });
        const { unmount } = renderAt();
        expect(await screen.findByText(why)).toBeInTheDocument();
        expect(under('name_taken').getAllByRole('listitem').map((li) => li.textContent)).toEqual(['cv.pdfDocuments']);
        expect(screen.getByText(counted)).toBeInTheDocument();
        // Once the migration is finished no pass comes for it any more.
        expect(under('name_taken').queryAllByText(tip)).toHaveLength(lifecycle === 'done' ? 0 : 1);
        unmount();
      }
    });

    it('goes on paper with the rest of the report', async () => {
      withThem(NOT_COPIED);
      renderAt();
      const section = (await screen.findByRole('heading', { name: 'What was not copied' })).closest('section')!;
      expect(section.closest('[data-not-on-paper]')).toBeNull();
      expect(section.querySelector('[data-not-on-paper], details')).toBeNull();
    });

    it('says why, and that the names are not shown, of an account the person connected', async () => {
      withThem([{ domain: 'file', category: 'too_large', why: WHY_NOT_COPIED.too_large, count: 3, items: [], namesWithheld: true }]);
      renderAt();
      expect(await screen.findByText('Too large to copy in one go (3)')).toBeInTheDocument();
      expect(under('too_large').getByText(/Which ones is not shown here\. The person connected this account themselves, and the names can show what is in it\./)).toBeInTheDocument();
      expect(under('too_large').queryByText(/more/)).toBeNull();
      expect(under('too_large').queryByRole('listitem')).toBeNull();
    });

    it('has no such section where everything came, or from a server that names nothing', async () => {
      for (const none of [undefined, []]) {
        withThem(none);
        const { unmount } = renderAt();
        await screen.findByRole('heading', { name: 'What arrived' });
        expect(screen.queryByText('What was not copied')).toBeNull();
        unmount();
      }
    });
  });

  it('lists what waits on a decision, each opening its own queue', async () => {
    renderAt();
    expect(await screen.findByRole('link', { name: 'Deletions' })).toHaveAttribute('href', '/mappings/m1/deletions');
    expect(screen.getByText(/2 to look at/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Failures' })).toHaveAttribute('href', '/mappings/m1/failures');
    expect(screen.getByText(/3 could not be copied/)).toBeInTheDocument();
  });

  // It said *1 old copies of moved items removed* (seen on a phone, 0189 T20):
  // a noun after the number is wrong for one or for many. No noun follows a
  // number now, as in the two counts beside it.
  it('says what was removed and on whose decision, and the access carried over', async () => {
    renderAt();
    expect(
      await screen.findByText(
        '4 removed on a decision, 1 removed as the old copy of a moved item, 0 refused by a safeguard.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('2 re-created, 1 done by hand, 0 not carried over, 3 still open.')).toBeInTheDocument();
  });

  it('says the same in Dutch, for one and for many', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    const { unmount } = renderAt();
    expect(
      await screen.findByText(
        '4 verwijderd na een beslissing, 1 verwijderd als oude kopie van een verplaatst item, 0 geweigerd door een beveiligingsregel.',
      ),
    ).toBeInTheDocument();
    unmount();

    fetchReportMock.mockResolvedValue({
      report: { ...REPORT, applied: { deletionsApplied: 0, relocationsApplied: 12, refused: 1 } },
      markdown: '# report',
    });
    renderAt();
    expect(
      await screen.findByText(
        '0 verwijderd na een beslissing, 12 verwijderd als oude kopie van een verplaatst item, 1 geweigerd door een beveiligingsregel.',
      ),
    ).toBeInTheDocument();
  });

  it('says what the check compared, with when, per data type', async () => {
    renderAt();
    expect(await screen.findByText('Passed 2 days ago')).toBeInTheDocument();
    const mail = document.querySelector('[data-checked="email"]') as HTMLElement;
    expect(within(mail).getByText('18,297')).toBeInTheDocument();
    // The new account said in full, beside the old one, never cut off at "On the new".
    expect(screen.getByRole('columnheader', { name: 'In the new account' })).toBeInTheDocument();
    expect(within(mail).getByText('50 of 50 the same')).toBeInTheDocument();
  });

  /** Hard rule 9: a check nobody could ask about is not one that never ran. */
  it('says the check could not be read, or was not run, as that', async () => {
    fetchVerifyReportMock.mockRejectedValue(new Error('the database is unreachable'));
    const { unmount } = renderAt();
    await screen.findByText(PENDING);
    expect(await screen.findByText('Could not be read')).toBeInTheDocument();
    unmount();

    fetchVerifyReportMock.mockResolvedValue({ state: 'never-run' });
    renderAt();
    expect(await screen.findByText('Not run yet')).toBeInTheDocument();
  });

  it('names the access only the reader can withdraw, for the kinds this migration used', async () => {
    renderAt();
    expect(await screen.findByText('Access you granted, which only you can withdraw')).toBeInTheDocument();
    // Soverin's password by what to look for, standing as a heading; Google's consent by its own label.
    expect(screen.getByText('Your mail provider’s account or security settings')).toBeInTheDocument();
    expect(screen.getByText('Third-party apps with account access')).toBeInTheDocument();
  });

  it('says that access in Dutch where the words are ours, and keeps the provider’s label as it is', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    renderAt();
    expect(await screen.findByText('Toegang die u gaf en die alleen u kunt intrekken')).toBeInTheDocument();
    expect(screen.getByText('De account- of beveiligingsinstellingen van uw mailaanbieder')).toBeInTheDocument();
    expect(screen.getByText(/zoek naar “app-wachtwoord”/)).toBeInTheDocument();
    expect(screen.getByText('Third-party apps with account access')).toBeInTheDocument();
  });

  // 2026-12-24: it said *we have deleted our copy*, of a password both editions still had.
  it.each([
    [
      false,
      'Ownpace deletes the credentials it uses for this when you delete the account under Accounts, or when the organisation is closed and its data is erased.',
      'Ownpace verwijdert de inloggegevens die het hiervoor gebruikt als u het account onder Accounts verwijdert, of als de organisatie is gesloten en haar gegevens worden gewist.',
    ],
    [
      true,
      'The credentials this appliance uses for this are in its own file: .env, or secrets.cmd on Windows. They stay there until you delete them.',
      'De inloggegevens die deze appliance hiervoor gebruikt, staan in haar eigen bestand: .env, of secrets.cmd op Windows. Daar blijven ze staan tot u ze verwijdert.',
    ],
  ] as const)('says what is still kept here, and until when (an appliance: %s)', async (selfhost, en, nl) => {
    edition.selfhost = selfhost;
    const { unmount } = renderAt();
    const said = async (name: string) =>
      (await screen.findByRole('heading', { level: 3, name })).closest('section')!.textContent;
    const english = await said('Access you granted, which only you can withdraw');
    expect(english).toContain(en);
    expect(english).not.toMatch(/\b(?:we|us|our)\b/i);
    unmount();
    window.localStorage.setItem('ownpace.locale', 'nl');
    renderAt();
    const dutch = await said('Toegang die u gaf en die alleen u kunt intrekken');
    expect(dutch).toContain(nl);
    expect(dutch).not.toMatch(/\b(?:wij|we|ons|onze)\b/i);
  });

  it('offers the download as the report, and the confirmed list one link away', async () => {
    renderAt();
    expect(await screen.findByRole('button', { name: 'Download the report' })).toBeInTheDocument();
    expect(screen.queryByText(/Markdown/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'What is confirmed, item by item →' })).toHaveAttribute(
      'href',
      '/mappings/m1/confirmed',
    );
  });

  // PRINTED, OR SAVED AS A PDF (workplan 0189 T16, finding F23). The page is in
  // the reader's language and the file it offered is English Markdown. So the
  // page itself can go on paper, alone, and the file is the quieter second way.
  it('offers a press that prints the page, or saves it as a PDF', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    try {
      renderAt();
      const press = await screen.findByRole('button', { name: 'Print or save as PDF' });
      expect(print).not.toHaveBeenCalled();
      press.click();
      expect(print).toHaveBeenCalledTimes(1);
    } finally {
      print.mockRestore();
    }
  });

  it('prints the report alone while the page is open, and no longer once it is left', async () => {
    expect(document.body.classList.contains('printing-report')).toBe(false);
    const page = renderAt();
    await screen.findByRole('button', { name: 'Print or save as PDF' });
    expect(document.body.classList.contains('printing-report')).toBe(true);
    // The page is found by the rule that hides what stands beside it.
    expect(document.querySelector('[data-report-page]')).not.toBeNull();
    page.unmount();
    expect(document.body.classList.contains('printing-report')).toBe(false);
  });

  it('keeps its own presses off the paper: the print, the download, and the way to the confirmed list', async () => {
    renderAt();
    const offPaper = (el: HTMLElement) => el.closest('[data-not-on-paper]') !== null;
    expect(offPaper(await screen.findByRole('button', { name: 'Print or save as PDF' }))).toBe(true);
    expect(offPaper(screen.getByRole('button', { name: 'Download the report' }))).toBe(true);
    expect(offPaper(screen.getByRole('link', { name: 'What is confirmed, item by item →' }))).toBe(true);
    // The report itself is for the paper.
    await screen.findByText(PENDING);
    expect(offPaper(document.querySelector('[data-report="m1"]') as HTMLElement)).toBe(false);
  });

  it('says in Dutch that the file is in English, and nothing of it in English', async () => {
    const english = renderAt();
    await screen.findByRole('button', { name: 'Download the report' });
    expect(screen.queryByText('The file is in English.')).not.toBeInTheDocument();
    english.unmount();

    window.localStorage.setItem('ownpace.locale', 'nl');
    renderAt();
    expect(await screen.findByRole('button', { name: 'Printen of bewaren als pdf' })).toBeInTheDocument();
    // After the press it is about, where a reader of Dutch meets it.
    const download = screen.getByRole('button', { name: 'Download het rapport' });
    const note = screen.getByText('Het bestand is in het Engels.');
    expect(download.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says on an appliance that each removal is in the log, rather than zeros nobody counted', async () => {
    const { applied: _none, ...appliance } = REPORT;
    fetchReportMock.mockResolvedValue({ report: appliance, markdown: '' });
    renderAt();
    expect(await screen.findByText('Each removal is in the log, and was made only on a decision.')).toBeInTheDocument();
  });

  it('says the report could not be read, with the server’s words, and draws nothing that reads as empty', async () => {
    fetchReportMock.mockRejectedValue(new Error('assembling the completion report failed'));
    renderAt();
    expect(await screen.findByText('Could not read this report.')).toBeInTheDocument();
    expect(screen.queryByText('What arrived')).not.toBeInTheDocument();
  });

  it('says the addresses that changed, in the report’s own sentences, in the reader’s language (0168 S8)', async () => {
    const said = {
      heading: { en: 'Addresses changed', nl: 'Gewijzigde adressen' },
      lines: [
        { en: '1 address change was confirmed for this organisation.', nl: '1 adreswijziging is bevestigd voor deze organisatie.' },
        { en: 'Contacts: 4 copies carry a new address.', nl: 'Contacten: 4 kopieën hebben een nieuw adres.' },
      ],
    };
    fetchReportMock.mockResolvedValue({
      report: { ...REPORT, addressChanges: { rows: 1, digest: 'd1', byDomain: [{ domain: 'contact', changed: 4, older: 0 }], said } },
      markdown: '# report',
    });
    const { unmount } = renderAt();
    const section = (await screen.findByRole('heading', { level: 3, name: 'Addresses changed' })).closest('section')!;
    expect(within(section).getByText('1 address change was confirmed for this organisation.')).toBeInTheDocument();
    expect(within(section).getByText('Contacts: 4 copies carry a new address.')).toBeInTheDocument();
    unmount();

    window.localStorage.setItem('ownpace.locale', 'nl');
    renderAt();
    const nl = (await screen.findByRole('heading', { level: 3, name: 'Gewijzigde adressen' })).closest('section')!;
    expect(within(nl).getByText('Contacten: 4 kopieën hebben een nieuw adres.')).toBeInTheDocument();
  });

  it('says nothing of addresses where the report carries no change', async () => {
    renderAt();
    await screen.findByText(PENDING);
    expect(screen.queryByRole('heading', { name: 'Addresses changed' })).not.toBeInTheDocument();
  });

  it('in Dutch, with Dutch digits', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    renderAt();
    expect(
      await screen.findByText(
        'De kopie is klaar, maar sommige items wachten nog op uw beslissing. Aangekomen: 18.444. Niet meegekomen: 3.',
      ),
    ).toBeInTheDocument();
    expect(within(line('email')).getByText('18.300')).toBeInTheDocument();
    expect(within(line('contact')).getByText('niet geteld')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download het rapport' })).toBeInTheDocument();
  });
});
