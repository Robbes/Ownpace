// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The discovery counts table (ADR-0026).
 *
 * This component replaced two implementations of the same table — one in
 * hand-rolled HTML in the appliance, one in JSX for managed — so these tests
 * inherit the job both of them had: making sure the customer is told the two
 * things that change what they end up with, BEFORE they press start.
 *
 * They are not cosmetic warnings. One says we will write a Message-ID onto
 * their copy; the other says the destination already has items we will adopt
 * rather than overwrite. The confirm screen is the last moment either can be
 * objected to.
 */

import { afterEach, describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { DiscoveryRecord } from '@openmig/shared';
import DiscoveryCounts, { formatBytes } from './DiscoveryCounts.tsx';
import { LocaleProvider } from '../../i18n/index.tsx';

function record(over: Partial<DiscoveryRecord> = {}): DiscoveryRecord {
  return {
    domain: 'email',
    collections: 3,
    items: 120,
    discoveredAt: '2026-07-30T00:00:00Z',
    ...over,
  };
}

describe('the counts', () => {
  it('shows a scanning message rather than an empty table before the first pass', () => {
    render(<DiscoveryCounts domains={[]} expected={['email', 'calendar']} />);
    expect(screen.getByRole('status')).toHaveTextContent(/Counting what is in the old account\. Nothing changes there\./);
  });

  it('renders each domain', () => {
    render(<DiscoveryCounts domains={[record(), record({ domain: 'file', items: 7 })]} />);
    expect(screen.getByText('Email')).toBeInTheDocument();
    expect(screen.getByText('Files')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
  });

  it('shows an em dash, never 0, when the destination could not be enumerated', () => {
    // "0" would tell the customer their destination is empty when we simply did
    // not look. Absent is not zero (hard rule 9).
    //
    // Beside a row whose destination could be: without one there is no such
    // column. `bytes` is set so the Size column is not ALSO an em dash — the
    // point is that the destination column specifically declines to invent a
    // number.
    render(
      <DiscoveryCounts
        domains={[record({ bytes: 2048, targetExisting: undefined }), record({ domain: 'file', bytes: 4096, targetExisting: 7 })]}
      />,
    );
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByText('0 B')).not.toBeInTheDocument();
  });

  it('shows the adoption count when the destination already holds matching items', () => {
    render(<DiscoveryCounts domains={[record({ targetExisting: 40, targetColliding: 12 })]} />);
    expect(screen.getByText('40 (12 kept as-is)')).toBeInTheDocument();
  });

  it('surfaces a domain error verbatim rather than summarising it', () => {
    render(<DiscoveryCounts domains={[record({ lastError: 'connector auth failed: 401' })]} />);
    expect(screen.getByText('connector auth failed: 401')).toBeInTheDocument();
  });
});

describe("Gmail's own count (the owner, 2026-11-24)", () => {
  it("says what Gmail itself holds beside what will be copied, and that the check compares against it", () => {
    render(<DiscoveryCounts domains={[record({ items: 120, sourceTotal: 1234 })]} />);
    const note = screen.getByRole('note');
    expect(note).toHaveTextContent(/Gmail itself counts 1,234 messages, not counting Spam and Trash/);
    expect(note).toHaveTextContent(/The check compares against this number/);
  });

  it('says nothing about it for a source that has no such count', () => {
    render(<DiscoveryCounts domains={[record()]} />);
    expect(screen.queryByText(/Gmail itself counts/)).not.toBeInTheDocument();
  });
});

describe('the two things the customer has to be told', () => {
  it('warns that generated Message-IDs are written to THEIR COPY, not the original', () => {
    render(<DiscoveryCounts domains={[record({ generatedIdItems: 4 })]} />);
    const note = screen.getByRole('note');
    expect(note).toHaveTextContent(/4 messages arrived without a Message-ID/);
    // The distinction that stops this reading as "we modify your old account".
    expect(note).toHaveTextContent(/the copy in your new account/);
    expect(note).toHaveTextContent(/original in your old account is not changed/);
    // And that they are still migrated — otherwise it reads as items being lost.
    expect(note).toHaveTextContent(/Such a message is copied with the rest/);
  });

  it('warns that matching items on the destination are KEPT, not overwritten', () => {
    render(<DiscoveryCounts domains={[record({ targetExisting: 9, targetColliding: 9 })]} />);
    const note = screen.getByRole('note');
    expect(note).toHaveTextContent(/keep the copy in the new account/);
    expect(note).toHaveTextContent(/not overwrite it/);
  });

  it('says when messages will be LEFT BEHIND, and never as given an id', () => {
    // Microsoft 365 through Graph cannot give a message without an
    // internetMessageId an id, so it does not migrate it. Until 2026-10-03 that
    // count arrived as `generatedIdItems`, and this screen promised a copy with a
    // generated Message-ID that no pass would make (ADR-0020's amendment).
    render(<DiscoveryCounts domains={[record({ unlistedItems: 2 })]} />);
    const note = screen.getByRole('note');
    expect(note).toHaveTextContent(/2 messages have no Message-ID/);
    expect(note).toHaveTextContent(/will not be copied/);
    expect(note).not.toHaveTextContent(/copied with the rest/);
  });

  // One Google file of a kind is said by the kind's name for one, and the
  // sentence around it says one (workplan 0189 T18; the owner, 2026-12-29).
  describe('Google files this format leaves behind', () => {
    const files = (refusedNative: Record<string, number>) => record({ domain: 'file', items: 40, refusedNative });
    const inDutch = (refusedNative: Record<string, number>) => {
      window.localStorage.setItem('ownpace.locale', 'nl');
      render(
        <LocaleProvider>
          <DiscoveryCounts domains={[files(refusedNative)]} />
        </LocaleProvider>,
      );
      return screen.getByRole('note');
    };
    afterEach(() => window.localStorage.removeItem('ownpace.locale'));

    it('many, as before', () => {
      expect(inDutch({ document: 412, presentation: 3 })).toHaveTextContent(
        '412 Google Documenten, 3 Google Presentaties worden niet gekopieerd met dit exportformaat. Kies er een die wel zou passen, of laat ze achter.',
      );
    });

    it('exactly one: its own name, and a sentence for one', () => {
      expect(inDutch({ document: 1 })).toHaveTextContent(
        '1 Google-document wordt niet gekopieerd met dit exportformaat. Kies er een die wel zou passen, of laat het achter.',
      );
    });

    it('one of a kind among many: its own name, in the sentence for many', () => {
      expect(inDutch({ document: 12, spreadsheet: 1 })).toHaveTextContent(
        '12 Google Documenten, 1 Google-spreadsheet worden niet gekopieerd met dit exportformaat.',
      );
    });

    it('in English', () => {
      render(<DiscoveryCounts domains={[files({ presentation: 1 })]} />);
      expect(screen.getByRole('note')).toHaveTextContent(
        "1 Google Slides presentation will not be copied with this migration's export format. Choose one that covers it, or accept leaving it behind.",
      );
    });
  });

  // 2026-12-23: the count promised the mail in Trash and Spam, no pass copied
  // it, and nothing said so before the switch.
  describe('what stays behind in Trash and Spam', () => {
    const counted = (over: Partial<DiscoveryRecord> = {}) =>
      record({
        excludedItems: 1252,
        perCollection: [
          { name: 'INBOX', items: 120 },
          { name: 'Deleted Items', items: 1240, excluded: 'trash' },
          { name: 'Junk', items: 12, excluded: 'junk' },
          { name: 'Old bin', items: 0, excluded: 'trash' },
        ],
        ...over,
      });

    it('says how much, in which folders, and how to bring it along', () => {
      render(<DiscoveryCounts domains={[counted()]} />);
      expect(screen.getByRole('note')).toHaveTextContent(
        '1,252 messages stay behind: Deleted Items (1,240) and Junk (12). These folders are not copied. ' +
          'To bring a message along, move it to another folder in your old account.',
      );
    });

    it('says it in Dutch, and one message in the singular', () => {
      window.localStorage.setItem('ownpace.locale', 'nl');
      render(
        <LocaleProvider>
          <DiscoveryCounts
            domains={[counted({ excludedItems: 1, perCollection: [{ name: 'Prullenbak', items: 1, excluded: 'trash' }] })]}
          />
        </LocaleProvider>,
      );
      expect(screen.getByRole('note')).toHaveTextContent(
        '1 bericht blijft achter: Prullenbak (1). Deze mappen worden niet gekopieerd. Wilt u een bericht toch ' +
          'meenemen, verplaats het dan in uw oude account naar een andere map.',
      );
      window.localStorage.removeItem('ownpace.locale');
    });

    // An account the person connected themselves: its folders' names are kept
    // from this page (ADR-0035 decision 5), so the reason stands in for them.
    describe('of an account whose folders are not named here', () => {
      const unnamed = () =>
        counted({
          perCollection: [
            { name: '', items: 1240, excluded: 'trash' },
            { name: '', items: 12, excluded: 'junk' },
          ],
        });

      it('says Trash and Spam in the reader’s own words', () => {
        render(<DiscoveryCounts domains={[unnamed()]} />);
        expect(screen.getByRole('note')).toHaveTextContent(
          '1,252 messages stay behind: Trash (1,240) and Spam (12). These folders are not copied.',
        );
      });

      it('never says Trash of a folder that stays behind for another reason', () => {
        render(<DiscoveryCounts domains={[counted({ perCollection: [{ name: '', items: 3, excluded: 'drafts' }] })]} />);
        expect(screen.getByRole('note')).toHaveTextContent('3 messages stay behind: drafts (3).');
      });

      it('and in Dutch', () => {
        window.localStorage.setItem('ownpace.locale', 'nl');
        render(
          <LocaleProvider>
            <DiscoveryCounts domains={[unnamed()]} />
          </LocaleProvider>,
        );
        expect(screen.getByRole('note')).toHaveTextContent(
          '1.252 berichten blijven achter: Prullenbak (1.240) en Spam (12). Deze mappen worden niet gekopieerd.',
        );
        window.localStorage.removeItem('ownpace.locale');
      });
    });

    it('says nothing where they are empty', () => {
      render(
        <DiscoveryCounts
          domains={[counted({ excludedItems: undefined, perCollection: [{ name: 'Junk', items: 0, excluded: 'junk' }] })]}
        />,
      );
      expect(screen.queryByRole('note')).not.toBeInTheDocument();
    });
  });

  it('says one message in the singular', () => {
    render(<DiscoveryCounts domains={[record({ unlistedItems: 1 })]} />);
    expect(screen.getByRole('note')).toHaveTextContent(/1 message has no Message-ID/);
  });

  it('says neither when neither applies', () => {
    render(<DiscoveryCounts domains={[record()]} />);
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('counts across every domain, not just the first', () => {
    render(
      <DiscoveryCounts
        domains={[record({ generatedIdItems: 2 }), record({ domain: 'file', generatedIdItems: 3 })]}
      />,
    );
    expect(screen.getByRole('note')).toHaveTextContent(/5 messages/);
  });
});

describe('the screen says it is working (owner, 2026-09-17)', () => {
  /**
   * *"In that 'Review & confirm your migration' ... i dont see like an
   * hourglass or indicator the website is working/in progress. Please add some
   * indicator."*
   *
   * The sentences were already here and static. A first count over a real
   * account takes minutes, and a still page with a sentence on it reads exactly
   * like one that has stopped — which is the same failure the pending line was
   * built to fix, one layer up.
   */
  const spinner = (el: HTMLElement) => el.querySelector('.animate-spin');

  it('spins beside the scanning line, before anything has landed', () => {
    render(<DiscoveryCounts domains={[]} expected={['email', 'calendar']} />);
    expect(spinner(screen.getByRole('status'))).not.toBeNull();
  });

  it('spins beside the line naming what is still counting', () => {
    render(
      <DiscoveryCounts domains={[record({ domain: 'email' })]} expected={['email', 'file']} />,
    );
    const still = screen.getByRole('status');
    expect(still).toHaveTextContent(/Files/);
    expect(spinner(still)).not.toBeNull();
  });

  it('stops spinning once every expected domain has answered', () => {
    // A spinner that never stops is the same lie as a static page, the other
    // way round.
    render(<DiscoveryCounts domains={[record({ domain: 'email' })]} expected={['email']} />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(document.querySelector('.animate-spin')).toBeNull();
  });
});

describe('the column that meant nothing to anybody (owner, 2026-09-17)', () => {
  /**
   * *"'What we found in the old account' has a table 'Needs an ID': what is that
   * and why would a users have any interest in that? If it is not relevant for
   * user, dont show it."*
   *
   * It counted messages arriving without a Message-ID. That IS worth
   * disclosing — we add one to the copy — and the amber note below the table
   * says so in a sentence, only when there are any. As a column it printed a
   * grey nought on every row of every migration, mail or not.
   */
  it('is not a column any more', () => {
    render(<DiscoveryCounts domains={[record({ generatedIdItems: 4 })]} />);
    expect(screen.queryByText('Needs an ID')).toBeNull();
  });

  it('still says it in words, where the number is not nought', () => {
    // The disclosure is the point; the column was not.
    render(<DiscoveryCounts domains={[record({ generatedIdItems: 4 })]} />);
    expect(screen.getByRole('note')).toHaveTextContent(
      /4 messages arrived without a Message-ID/,
    );
  });

  it('says nothing at all when every message brought its own ID', () => {
    render(<DiscoveryCounts domains={[record({ generatedIdItems: 0 })]} />);
    expect(screen.queryByRole('note')).toBeNull();
  });
});

describe('formatBytes', () => {
  it('says em dash for unknown rather than 0 B', () => {
    expect(formatBytes(undefined)).toBe('—');
  });

  it('scales', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
  });

  it('writes the figure as its reader writes numbers', () => {
    const gb = 3.4 * 1024 ** 3;
    expect(formatBytes(gb, 'en')).toBe('3.4 GB');
    expect(formatBytes(gb, 'nl')).toBe('3,4 GB');
    expect(formatBytes(512, 'nl')).toBe('512 B');
  });
});

/**
 * A DUTCH TABLE IN ENGLISH NUMBERS, AND A PHONE THAT CUT IT OFF (the UX sweep,
 * 2026-10-17). The counts were printed raw (*18734*) and the sizes with
 * `toFixed` (*3.4 GB*) on a Dutch screen whose migration page, a click away,
 * says *18.234* and *3,1 GB*. On a phone the last column sat out of sight in
 * a scroller a keyboard could not reach, *E-mail* broke as *E-* / *mail*, and
 * the error column's header was empty on every row, error or not.
 */
describe('the table as its reader reads it', () => {
  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  const inDutch = (domains: DiscoveryRecord[]) => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    return render(
      <LocaleProvider>
        <DiscoveryCounts domains={domains} />
      </LocaleProvider>,
    );
  };

  it('writes counts and sizes in Dutch on a Dutch screen', () => {
    inDutch([record({ items: 18_734, collections: 1_204, bytes: 3.4 * 1024 ** 3, targetExisting: 2_500 })]);
    expect(screen.getByText('18.734')).toBeInTheDocument();
    expect(screen.getByText('1.204')).toBeInTheDocument();
    expect(screen.getByText('3,4 GB')).toBeInTheDocument();
    expect(screen.getByText('2.500')).toBeInTheDocument();
  });

  it('writes them in English on an English screen', () => {
    render(<DiscoveryCounts domains={[record({ items: 18_734, bytes: 3.4 * 1024 ** 3 })]} />);
    expect(screen.getByText('18,734')).toBeInTheDocument();
    expect(screen.getByText('3.4 GB')).toBeInTheDocument();
  });

  it('lets a keyboard reach the scroller, and names it', () => {
    render(<DiscoveryCounts domains={[record()]} />);
    const region = screen.getByRole('group', { name: 'What we found in the old account' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(within(region).getByRole('table')).toBeInTheDocument();
  });

  it('keeps a data type and each number on one line', () => {
    render(<DiscoveryCounts domains={[record({ bytes: 2048, targetExisting: 4 })]} />);
    const cells = within(screen.getByRole('table')).getAllByRole('cell');
    // Type, collections, items, size and what is on the destination.
    expect(cells).toHaveLength(5);
    for (const cell of cells) expect(cell.className).toContain('whitespace-nowrap');
  });

  it('draws the problem column only where a row has a problem, and names its header', () => {
    const filled = record({ bytes: 2048, targetExisting: 4 });
    const { unmount } = render(<DiscoveryCounts domains={[filled]} />);
    expect(screen.getAllByRole('columnheader')).toHaveLength(5);
    expect(screen.queryByRole('columnheader', { name: 'Problem' })).not.toBeInTheDocument();
    unmount();

    render(<DiscoveryCounts domains={[filled, record({ domain: 'file', lastError: 'connector auth failed: 401' })]} />);
    expect(screen.getAllByRole('columnheader')).toHaveLength(6);
    expect(screen.getByRole('columnheader', { name: 'Problem' })).toBeInTheDocument();
    expect(screen.getByText('connector auth failed: 401')).toBeInTheDocument();
  });

  it('names the problem column in Dutch', () => {
    inDutch([record({ lastError: 'connector auth failed: 401' })]);
    expect(screen.getByRole('columnheader', { name: 'Probleem' })).toBeInTheDocument();
  });
});

/**
 * TWO COLUMNS OF DASHES (2027-01-02). The last screen before a start, for a
 * Microsoft account, on a phone: every size was a dash, and so was every cell
 * of *Already in the new account*. The owner: *"seems a bit empty, why not show
 * size?"*. Microsoft's listing of mail gives no size (its folders are asked for
 * theirs since that day, workplan 0171 T14), calendars, contacts and tasks have
 * none, and managed's count does not read the new account. So a column is there
 * where a row fills it, and there a row without one keeps its dash.
 */
describe('a column that no row fills', () => {
  const headers = () => screen.getAllByRole('columnheader').map((th) => th.textContent);
  const rows = () =>
    screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent));
  const calendar = record({ domain: 'calendar', collections: 2, items: 30 });

  it('is not drawn, and the table has no dash in it', () => {
    render(<DiscoveryCounts domains={[record(), calendar]} />);
    expect(headers()).toEqual(['Type', 'Collections', 'Items']);
    expect(rows()).toEqual([
      ['Email', '3', '120'],
      ['Calendar', '2', '30'],
    ]);
  });

  it('is drawn for the size where one row has it, and the other keeps its dash', () => {
    render(<DiscoveryCounts domains={[record({ bytes: 2048 }), calendar]} />);
    expect(headers()).toEqual(['Type', 'Collections', 'Items', 'Size']);
    expect(rows()).toEqual([
      ['Email', '3', '120', '2.0 KB'],
      ['Calendar', '2', '30', '—'],
    ]);
  });

  it('is drawn for what the new account holds where one row was read there, also where that is nothing', () => {
    render(<DiscoveryCounts domains={[record({ targetExisting: 0 }), calendar]} />);
    expect(headers()).toEqual(['Type', 'Collections', 'Items', 'Already in the new account']);
    expect(rows()).toEqual([
      ['Email', '3', '120', '0'],
      ['Calendar', '2', '30', '—'],
    ]);
  });
});

/**
 * A TABLE THAT IS STILL FILLING IN MUST NOT READ AS FINISHED (2026-09-07).
 *
 * Discovery lands one domain at a time. The old `scanning` boolean went false
 * at the FIRST one, so from then on this table presented whatever had arrived
 * as the whole answer: the owner's four-domain migration settled on three
 * rows, with nothing on the page saying a fourth was coming, and he found it
 * by reloading the browser himself.
 *
 * Three rows and a sentence is an honest partial answer. Three rows alone is a
 * wrong complete one.
 */
describe('the rows that have not landed yet', () => {
  it('names the domains still being counted, beside the ones that have', () => {
    render(
      <DiscoveryCounts
        domains={[record({ domain: 'calendar' }), record({ domain: 'contact' })]}
        expected={['calendar', 'contact', 'file', 'task']}
      />,
    );

    // The counts that arrived are shown — waiting is not a reason to hide them.
    expect(screen.getByText('Calendar')).toBeInTheDocument();
    // And the two that have not are named, not merely counted: "2 to go" does
    // not tell somebody whether the number they came for is in yet.
    expect(screen.getByRole('status')).toHaveTextContent(/Still counting: Files, Tasks/);
  });

  it('says nothing once every expected domain has answered', () => {
    render(
      <DiscoveryCounts
        domains={[record({ domain: 'calendar' }), record({ domain: 'file' })]}
        expected={['calendar', 'file']}
      />,
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('treats a domain that answered with an error as landed', () => {
    // `lastError` is a final answer and its row already carries it verbatim.
    // Waiting on it for ever would be the same silence in a new place.
    render(
      <DiscoveryCounts
        domains={[record({ domain: 'calendar' }), record({ domain: 'file', lastError: '401' })]}
        expected={['calendar', 'file']}
      />,
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('401')).toBeInTheDocument();
  });

  it('waits only for what this migration carries, never for all five', () => {
    // The screen-side twin of the preflight's own defect: a mapping carrying
    // no mail must not sit under a permanent "still counting: Email".
    render(
      <DiscoveryCounts
        domains={[record({ domain: 'calendar' }), record({ domain: 'file' })]}
        expected={['calendar', 'file']}
      />,
    );
    expect(screen.queryByText(/Email/)).not.toBeInTheDocument();
  });

  it('says nothing about waiting when the caller cannot say what to expect', () => {
    // The historical-snapshot case: a domain absent from an old record is
    // missing from the record, not in flight.
    render(<DiscoveryCounts domains={[record({ domain: 'calendar' })]} />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('says the longer sentence once the caller has stopped waiting', () => {
    render(
      <DiscoveryCounts
        domains={[record({ domain: 'calendar' })]}
        expected={['calendar', 'file']}
        slow
      />,
    );
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(/Still counting: Files/);
    expect(status).toHaveTextContent(/Taking longer than usual/);
    // Never an error: nothing is known to have gone wrong (hard rule 9).
    expect(status).not.toHaveTextContent(/failed|error|wrong/i);
  });
});


/**
 * A COUNT AND AN ERROR IN ONE ROW (2026-09-08).
 *
 * `recordDiscoveryError` keeps whatever counts a prior successful pass
 * recorded — the right call, since throwing a good number away because the
 * next attempt could not be made loses more than it saves. But the row that
 * comes back then carries both, and the table alone gives the reader no way to
 * tell which of the two is current. The owner's Microsoft preflight showed him
 * `3430 / 95,734 / 21.6 GB` beside a red rate-budget error on 2026-09-08, with
 * nothing to say the count was a week old and the failure was minutes old.
 */
describe('the numbers that came from an earlier check', () => {
  it('names the domain whose count predates the error beside it', () => {
    render(
      <DiscoveryCounts
        domains={[
          record({ domain: 'calendar', collections: 2, items: 30 }),
          record({
            domain: 'file',
            collections: 3430,
            items: 95_734,
            bytes: 23_193_571_328,
            lastError: 'relation "rate_budget" does not exist',
          }),
        ]}
      />,
    );

    const note = screen.getByRole('note');
    expect(note).toHaveTextContent(/Numbers for Files are from an earlier check/);
    expect(note).toHaveTextContent(/the latest one failed/);
    // Named, not blanket: the calendar row's count IS this attempt's, and
    // casting doubt on it would be the same dishonesty pointing the other way.
    expect(note).not.toHaveTextContent(/Calendar/);
    // The count itself stays on screen — it is real, just older.
    expect(screen.getByText('95,734')).toBeInTheDocument();
    // …and so does the error, verbatim.
    expect(screen.getByText('relation "rate_budget" does not exist')).toBeInTheDocument();
  });

  it('says nothing when a failed domain had no earlier count to keep', () => {
    // `recordDiscoveryError` writes zeroes when no pass ever succeeded. That
    // row's error is its whole answer, and "from an earlier check" would
    // invent an earlier check.
    render(
      <DiscoveryCounts
        domains={[record({ domain: 'task', collections: 0, items: 0, lastError: 'Tasks.Read not granted' })]}
      />,
    );
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(screen.getByText('Tasks.Read not granted')).toBeInTheDocument();
  });

  it('says a count stopped, without the provider\'s words, when they are the person\'s to keep (ADR-0035 decision 5)', () => {
    render(
      <DiscoveryCounts
        domains={[record({ domain: 'file', collections: 0, items: 0, lastErrorWithheld: true }), record()]}
      />,
    );
    expect(screen.getByText('Stopped on an error')).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(
      "The provider's message for a count that stopped is not shown",
    );
  });

  it('says a withheld count is an earlier one when it kept its numbers', () => {
    render(<DiscoveryCounts domains={[record({ domain: 'file', items: 9, lastErrorWithheld: true })]} />);
    const notes = screen.getAllByRole('note').map((n) => n.textContent ?? '');
    expect(notes.some((n) => /earlier/i.test(n))).toBe(true);
  });

  it('says nothing when every domain answered this time', () => {
    render(<DiscoveryCounts domains={[record({ domain: 'file' })]} />);
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });
});
