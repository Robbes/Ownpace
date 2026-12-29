// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The failure a customer can act on (workplan 0110 T3).
 *
 * The owner's reframing made the CUSTOMER the primary reader — *"most of it
 * must be self-service. I'm to be contacted in rare / edge cases."* So the
 * property under test is not "a category is stored" but **"a person reading
 * this screen is told what to do"**, and the two are not the same: a label
 * rendered where a sentence belongs is exactly the failure this task exists
 * to avoid.
 *
 * The provider's own words stay on the screen beside it. That is the older
 * rule (the prose boundary) and it still holds — precision for whoever needs
 * it, the way out for whoever does not.
 */

import type { ReactElement } from 'react';
import { render as renderBare, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, it, expect } from 'vitest';
import LiveProgress from './LiveProgress.tsx';
import type { LiveProgressRow } from './LiveProgress.tsx';
import { STRINGS, LOCALES } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import { FAILURE_CATEGORIES, faultOnOurSide } from '@openmig/shared';
import { FAILURE_KEY } from '../i18n/failure-key.ts';

/** The strip links to the Accounts page, so it is drawn inside a router, as every page is. */
const render = (ui: ReactElement) => renderBare(<MemoryRouter>{ui}</MemoryRouter>);

const row = (over: Partial<LiveProgressRow> = {}): LiveProgressRow => ({
  domain: 'email',
  state: 'failed',
  itemsSynced: 12,
  itemsFailed: 1,
  itemsRetrying: 0,
  ...over,
});

/**
 * LEFT ALONE IS NOT COPIED (workplan 0124 T2).
 *
 * Every other number on this strip is something that HAPPENED to an item. The
 * items hard rule 2 protects had nothing happen to them and no counter at all,
 * so a migration that adopted four hundred contacts showed four hundred fewer
 * of everything with no word for the gap.
 */
describe('what the strip says about items nothing happened to', () => {
  it('counts them, beside what was copied', () => {
    render(<LiveProgress domains={[row({ itemsAdopted: 402 })]} />);
    expect(screen.getByText(/402 left as they are/i)).toBeTruthy();
  });

  /**
   * AND SAYS WHAT IT MEANS, ON SCREEN (0154 T2). The meaning lived only in a
   * tooltip, which a phone never shows.
   */
  it('says what it means where it is read, not only in a tooltip', () => {
    render(<LiveProgress domains={[row({ itemsAdopted: 402 })]} />);
    expect(
      screen.getByText(/402 left as they are: already in the new account, or changed there since/),
    ).toBeTruthy();
  });

  /**
   * SILENCE, NOT "NONE". An appliance older than this field serves no count,
   * and a strip that answered "0 left as they are" would be reporting a
   * measurement nobody took (hard rule 9).
   */
  it('says nothing at all when nobody counted', () => {
    render(<LiveProgress domains={[row()]} />);
    expect(screen.queryByText(/left as they are/i)).toBeNull();
  });

  /**
   * And nothing for a counted zero either — the count was taken and there is
   * nothing to report, so a line saying "0" would be noise on a strip whose
   * whole rule is one thing per line. The DISTINCTION still has to survive the
   * wire (the report and the view row both keep a counted zero); it is this
   * screen that decides a zero is not worth a line.
   */
  it('renders no line for a counted zero', () => {
    render(<LiveProgress domains={[row({ itemsAdopted: 0 })]} />);
    expect(screen.queryByText(/left as they are/i)).toBeNull();
  });

  /**
   * ONE SENTENCE FOR BOTH KINDS. The ledger records "already there" and "you
   * edited our copy" under one status and cannot tell them apart afterwards, so
   * the fold must claim neither — it says what is true of both.
   */
  it('explains it without inventing a split the ledger cannot support', () => {
    render(<LiveProgress domains={[row({ itemsAdopted: 3 })]} />);
    const why = STRINGS.en['confirm.progress.leftAsIs.why'];
    expect(why).toMatch(/already in the new account/i);
    expect(why).toMatch(/changed there since/i);
    // And it never promises which of the two any particular item was. Said
    // in a fold a finger opens, under the line (0145 T7 (b)), not in a title.
    const said = screen.getByText(why);
    expect(said.closest('details')).not.toBeNull();
    expect(said).not.toBeVisible();
    expect(screen.queryByTitle(why)).toBeNull();
  });
});

describe('a failed domain says what to do about it', () => {
  it('renders the remedy sentence, not the category name', () => {
    render(
      <LiveProgress
        domains={[row({ lastErrorCategory: 'auth_expired', lastError: 'invalid_grant' })]}
      />,
    );
    // The word a customer cannot act on must not be what they are shown.
    expect(screen.queryByText('auth_expired')).toBeNull();
    expect(screen.getByText(/press Reconnect or Replace credentials, whichever its row shows/i)).toBeTruthy();
  });

  it('keeps the provider prose VERBATIM beside it — both, not one', () => {
    const raw = '{"error":"invalid_grant","error_description":"Token has been expired."}';
    render(<LiveProgress domains={[row({ lastErrorCategory: 'auth_expired', lastError: raw })]} />);
    expect(screen.getByText(raw)).toBeTruthy();
    expect(screen.getByText(/press Reconnect or Replace credentials, whichever its row shows/i)).toBeTruthy();
  });

  it('renders the prose alone when nothing was classified', () => {
    // Rows written before this shipped have no category. They must not lose
    // the error they always showed.
    render(<LiveProgress domains={[row({ lastError: 'something went wrong' })]} />);
    expect(screen.getByText('something went wrong')).toBeTruthy();
  });

  /**
   * The remedy names the Accounts page; on a phone that page sits behind the
   * menu button. The way there, after the sentence (UX sweep, 2026-10-17).
   */
  it('links an expired connection’s remedy to the Accounts page it names', () => {
    render(<LiveProgress domains={[row({ lastErrorCategory: 'auth_expired', failedSide: 'source' })]} />);
    expect(screen.getByRole('link', { name: 'Open Accounts' })).toHaveAttribute('href', '/connections');
  });

  it('offers that link only where the remedy is on the Accounts page', () => {
    render(<LiveProgress domains={[row({ lastErrorCategory: 'rate_limited' })]} />);
    expect(screen.queryByRole('link', { name: 'Open Accounts' })).toBeNull();
  });

  /**
   * THE OWNER'S CASE, 2026-11-24. A Dropbox → Nextcloud migration's files were
   * refused by our own rule for an address inside this service's network, and
   * the strip read `unknown`'s *"We could not classify this one. The
   * provider's own message is below"* above our own sentence, with *"Send it
   * to us"*. The pass now states `internal_address`, and the strip says the
   * way out and links to the page it names.
   */
  it('says an address inside our network as ours, with the way to the Accounts page', () => {
    const ours = 'We did not connect to this address.';
    render(
      <LiveProgress
        domains={[row({ lastErrorCategory: 'internal_address', failedSide: 'target', lastError: ours })]}
      />,
    );
    expect(screen.getByText(/press Replace credentials and enter an internet address of the server/)).toBeTruthy();
    expect(screen.queryByText(/own network/)).toBeNull();
    expect(screen.getByText(/It happened at your new account/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Accounts' })).toHaveAttribute('href', '/connections');
    // `unknown`'s sentence, as it reads since workplan 0189 T10.
    expect(screen.queryByText(/We do not know what went wrong here/)).toBeNull();
    expect(screen.queryByText(/provider\u2019s own message/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Send it to us' })).toBeNull();
  });

  /** One outline per page: under the review screen's h3, or a migration page's h2. */
  it('heads the strip at the level its page asks, an h4 unless told', () => {
    const { unmount } = render(<LiveProgress domains={[row()]} />);
    expect(screen.getByRole('heading', { name: 'Live progress', level: 4 })).toBeTruthy();
    unmount();
    render(<LiveProgress domains={[row()]} headingLevel={3} />);
    expect(screen.getByRole('heading', { name: 'Live progress', level: 3 })).toBeTruthy();
  });

  it("unknown carries the way OUT of self-service, not a shrug", () => {
    // The one category whose whole job is to end the self-service attempt
    // honestly rather than leave somebody staring at a blank.
    render(<LiveProgress domains={[row({ lastErrorCategory: 'unknown', lastError: 'x' })]} />);
    expect(screen.getByText(/send it to us/i)).toBeTruthy();
  });
});

/**
 * A FAULT OF OURS (workplan 0182 T10; the owner's words of 2026-12-02). Our own
 * database refused our own role, and the strip said `auth_expired`'s remedy
 * with the way to the Accounts page: the reader was sent to reconnect an
 * account that was fine. Its own remedy says the fault is ours and nothing is
 * theirs to change, and the reference is what they send if it stays. Under it,
 * where our database's own words stood, the row keeps our sentence with the
 * same reference (the owner's "3 and 4: yes").
 */
describe('a fault of ours is said as ours', () => {
  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  it('in its own remedy, with its reference, sending nobody to the Accounts page', () => {
    const kept = faultOnOurSide('copying the mail', '0a1b2c3d');
    render(
      <LiveProgress
        domains={[row({ lastErrorCategory: 'fault_on_our_side', lastError: kept, lastErrorReference: '0a1b2c3d' })]}
      />,
    );
    expect(
      screen.getByText(
        /^Something went wrong on our side, not at any of your accounts, so there is nothing for you to change\./,
      ),
    ).toBeTruthy();
    expect(screen.getByText(kept)).toBeTruthy();
    expect(screen.getByText(STRINGS.en['failure.reference'].replace('{reference}', '0a1b2c3d'))).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open Accounts' })).toBeNull();
    expect(screen.queryByText(/Reconnect/)).toBeNull();
  });

  it('in Dutch, with u', () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    render(
      <LocaleProvider>
        <LiveProgress domains={[row({ lastErrorCategory: 'fault_on_our_side' })]} />
      </LocaleProvider>,
    );
    expect(screen.getByText(/^Er ging bij ons iets mis, niet bij een van uw accounts, dus u hoeft niets te veranderen\./)).toBeTruthy();
  });
});

describe("an account a person granted keeps the provider's words (ADR-0035 decision 5)", () => {
  it('says why the text is missing, beside the remedy and the reference', () => {
    render(
      <LiveProgress
        domains={[
          row({
            lastErrorCategory: 'auth_expired',
            lastErrorWithheld: true,
            lastErrorReference: '0a1b2c3d',
          }),
        ]}
      />,
    );
    expect(screen.getByText(/press Reconnect or Replace credentials, whichever its row shows/i)).toBeTruthy();
    expect(screen.getByText(/the person connected this account themselves/i)).toBeTruthy();
    expect(screen.getByText(/0a1b2c3d/)).toBeTruthy();
  });

  it('says nothing about withholding where the text is shown', () => {
    render(<LiveProgress domains={[row({ lastErrorCategory: 'auth_expired', lastError: 'invalid_grant' })]} />);
    expect(screen.queryByText(/the person connected this account themselves/i)).toBeNull();
  });
});

describe('every category can be said, in both languages', () => {
  it('has a non-empty sentence for every category in en and nl', () => {
    // A category with no sentence reaches a screen with nothing to say. The
    // Record<FailureCategory, StringKey> in the component makes a MISSING key
    // a typecheck failure; this makes an EMPTY one a test failure.
    //
    // THE MAP IS IMPORTED, not retyped here (2026-09-17). It used to be a
    // hand-copied literal of the six, which meant this test asserted that the
    // six it knew about had sentences — not that the categories the PRODUCT
    // has do. Adding `source_refused` and `format_refused` proved the point:
    // `FAILURE_CATEGORIES` grew, the copy did not, and the loop was checking
    // two of them against `undefined`. The file this map lives in opens by
    // explaining why a second copy of it is a defect; this was the second
    // copy.
    const keys = FAILURE_KEY;
    for (const category of FAILURE_CATEGORIES) {
      for (const locale of LOCALES) {
        const sentence = STRINGS[locale][keys[category]];
        expect(sentence, `${category} in ${locale}`).toBeTruthy();
        // A sentence, not a label: the remedy is the product.
        expect(sentence.length, `${category} in ${locale} is too short to be a remedy`)
          .toBeGreaterThan(30);
      }
    }
  });

  it('never shows a raw category token in either language', () => {
    for (const locale of LOCALES) {
      for (const category of FAILURE_CATEGORIES) {
        for (const [, sentence] of Object.entries(STRINGS[locale])) {
          expect(sentence).not.toBe(category);
        }
      }
    }
  });
});

describe('which side it happened on (workplan 0094 T5, second slice)', () => {
  it('says the side after the remedy when the pass could tell', () => {
    render(
      <LiveProgress
        domains={[row({ lastErrorCategory: 'auth_expired', lastError: 'invalid_grant', failedSide: 'source' })]}
      />,
    );
    expect(screen.getByText(/press Reconnect or Replace credentials, whichever its row shows/i)).toBeTruthy();
    expect(screen.getByText(/It happened at your old account\./)).toBeTruthy();
  });

  it('says nothing about the side when the pass could not tell — never a guess', () => {
    render(<LiveProgress domains={[row({ lastErrorCategory: 'auth_expired' })]} />);
    for (const side of ['failure.side.source', 'failure.side.target'] as const) {
      expect(screen.queryByText(new RegExp(STRINGS.en[side].replace(/\./g, '\\.')))).toBeNull();
    }
  });

  // *Trad op aan de bronkant* was awkward Dutch, and *doelkant* the word the
  // glossary retired; the English said *the source side* (the owner,
  // 2026-10-18): the reader's old account, and the destination. Since workplan
  // 0189 T8 the destination is the reader's new account, as its twin already was
  // their old one (the owner on question 10: *"Account everywhere"*).
  it.each([
    ['source', 'It happened at your old account.', 'Dit gebeurde bij uw oude account.'],
    ['target', 'It happened at your new account.', 'Dit gebeurde bij uw nieuwe account.'],
  ] as const)('names the %s side as the reader knows it, in both languages', (side, en, nl) => {
    expect(STRINGS.en[`failure.side.${side}`]).toBe(en);
    expect(STRINGS.nl[`failure.side.${side}`]).toBe(nl);
    for (const locale of LOCALES) {
      expect(STRINGS[locale][`failure.side.${side}`]).not.toMatch(/side|kant\b|bronkant|doelkant/);
    }
  });

  it('has a sentence for every side, in every locale', () => {
    for (const locale of LOCALES) {
      for (const key of ['failure.side.source', 'failure.side.target'] as const) {
        expect(STRINGS[locale][key]).toBeTruthy();
      }
    }
  });
});

/**
 * A DATA TYPE SWITCHED OFF AFTER COPYING (workplan 0125 T7).
 *
 * The strip hid every switched-off data type, because they were all `skipped`
 * and `skipped` means one the migration never had. A calendar with four
 * hundred copies that no longer follow the old account vanished from the page with
 * them. `stopped` keeps its line, its count and a sentence; `skipped` still
 * has none.
 */
describe('a stopped data type keeps its line', () => {
  const calendar = (state: LiveProgressRow['state']) =>
    row({ domain: 'calendar', state, itemsSynced: 412, itemsFailed: 0 });

  it('shows it, with how many copies stay and that they no longer follow the old account', () => {
    render(<LiveProgress domains={[calendar('stopped')]} />);
    expect(screen.getByText('Calendar')).toBeTruthy();
    expect(screen.getByText(STRINGS.en['confirm.state.stopped'])).toBeTruthy();
    expect(screen.getByText('412 copied · total not known')).toBeTruthy();
    expect(screen.getByText(STRINGS.en['confirm.progress.stopped'])).toBeTruthy();
  });

  it('says the three things the owner named, in both languages', () => {
    // The copies stay, they no longer follow the old account, and switching it back
    // on continues where it stopped (0125 T7). The Dutch says the third as what
    // switching on does: new items migrated again, edits picked up.
    expect(STRINGS.en['confirm.progress.stopped']).toMatch(/copies stay, but no longer follow the old account/);
    expect(STRINGS.en['confirm.progress.stopped.why']).toMatch(/continues where it stopped/);
    expect(STRINGS.nl['confirm.progress.stopped']).toMatch(/kopieën blijven, maar blijven niet langer in sync met het oude account/);
    expect(STRINGS.nl['confirm.progress.stopped.why']).toMatch(
      /Bij inschakelen worden nieuwe items weer gekopieerd, wijzigingen opgepakt/,
    );
  });

  it('a skipped one still has no line: the migration never had it', () => {
    render(<LiveProgress domains={[calendar('skipped')]} />);
    expect(screen.queryByText('Calendar')).toBeNull();
  });

  it('says it only of a stopped one', () => {
    render(<LiveProgress domains={[calendar('completed')]} />);
    expect(screen.queryByText(STRINGS.en['confirm.progress.stopped'])).toBeNull();
  });
});

/**
 * OF ABOUT HOW MANY (workplan 0154 T2).
 *
 * The row said *"18,234 synced"*: how many had arrived, and not of how many.
 * Both editions now serve what discovery found on each row, and the row sets
 * the copies against it, as a line, a bar and bytes. The rules are
 * `progress-totals.ts`'s, tested there; these hold what the reader sees.
 */
describe('of about how many', () => {
  const GB = 1024 ** 3;
  const mail = (over: Partial<LiveProgressRow> = {}): LiveProgressRow =>
    row({ state: 'in_progress', itemsSynced: 18_234, itemsFailed: 0, itemsFound: 19_000, ...over });

  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  it('reads "18,234 of ~19,000", with a bar that says the same in words', () => {
    render(<LiveProgress domains={[mail()]} />);
    expect(screen.getByText('18,234 of ~19,000')).toBeTruthy();
    const bar = screen.getByRole('progressbar', { name: 'Email' });
    expect(bar.getAttribute('aria-valuenow')).toBe('95');
    expect(bar.getAttribute('aria-valuetext')).toBe('18,234 of ~19,000');
  });

  it('adds the bytes as one quantity, when both sides were measured', () => {
    render(<LiveProgress domains={[mail({ bytesTransferred: 3.1 * GB, bytesFound: 3.4 * GB })]} />);
    expect(screen.getByText('18,234 of ~19,000 · 3.1 of ~3.4 GB')).toBeTruthy();
  });

  it('in Dutch, with Dutch digits', () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    render(
      <LocaleProvider>
        <LiveProgress domains={[mail({ bytesTransferred: 3.1 * GB, bytesFound: 3.4 * GB, itemsAdopted: 12 })]} />
      </LocaleProvider>,
    );
    expect(screen.getByText('18.234 van ~19.000 · 3,1 van ~3,4 GB')).toBeTruthy();
    expect(
      screen.getByText(/12 ongemoeid gelaten: deze stonden al in het nieuwe account, of waren sindsdien gewijzigd/),
    ).toBeTruthy();
  });

  /** Hard rule 9: no count from discovery, no total; never "of 0", and no empty bar. */
  it('says the total is not known when discovery has none, and draws no bar', () => {
    render(<LiveProgress domains={[mail({ itemsFound: undefined, bytesTransferred: 3.1 * GB })]} />);
    expect(screen.getByText('18,234 copied · total not known')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByText(/of ~/)).toBeNull();
  });

  it('says none were found when discovery counted none and none arrived', () => {
    render(<LiveProgress domains={[row({ domain: 'task', state: 'completed', itemsSynced: 0, itemsFailed: 0, itemsFound: 0 })]} />);
    expect(screen.getByText('none found to copy')).toBeTruthy();
    expect(screen.queryByText(/of ~0/)).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  /** About is literal: the total grows with what arrived, and the bar stops at 100%. */
  it('never shows more than all of it', () => {
    render(<LiveProgress domains={[mail({ itemsSynced: 19_250 })]} />);
    expect(screen.getByText('19,250 of ~19,250')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100');
  });

  /**
   * ALL OF THEM (workplan 0189 T18, small finding e; the owner, 2026-12-29):
   * *19,000 of ~19,000* said about beside two equal numbers.
   */
  describe('once a first pass is in and the copies are all of it', () => {
    const PASSED = '2026-12-29T10:00:00.000Z';
    const allIn = (over: Partial<LiveProgressRow> = {}): LiveProgressRow =>
      mail({ state: 'completed', itemsSynced: 19_000, lastSyncedAt: PASSED, ...over });

    it('says all of them, and the bar says the same in words', () => {
      render(<LiveProgress domains={[allIn()]} />);
      expect(screen.getByText('All 19,000 copied')).toBeTruthy();
      expect(screen.queryByText(/of ~/)).toBeNull();
      const bar = screen.getByRole('progressbar', { name: 'Email' });
      expect(bar.getAttribute('aria-valuenow')).toBe('100');
      expect(bar.getAttribute('aria-valuetext')).toBe('All 19,000 copied');
    });

    it('with no bytes of about beside it: a size is an estimate, and all is not', () => {
      render(<LiveProgress domains={[allIn({ bytesTransferred: 3.1 * GB, bytesFound: 3.4 * GB })]} />);
      expect(screen.getByText('All 19,000 copied')).toBeTruthy();
      expect(screen.queryByText(/GB/)).toBeNull();
    });

    it('in Dutch, and one as one', () => {
      window.localStorage.setItem('ownpace.locale', 'nl');
      render(
        <LocaleProvider>
          <LiveProgress domains={[allIn(), allIn({ domain: 'calendar', itemsSynced: 1, itemsFound: 1 })]} />
        </LocaleProvider>,
      );
      expect(screen.getByText('Alle 19.000 gekopieerd')).toBeTruthy();
      expect(screen.getByText('1 gekopieerd')).toBeTruthy();
    });

    it.each([
      ['one failed', { itemsFailed: 1 }],
      ['one is tried again', { itemsRetrying: 1 }],
      ['no pass has completed', { lastSyncedAt: undefined }],
      ['some were left as they were', { itemsSynced: 18_988, itemsAdopted: 12 }],
    ] as const)('keeps its two numbers while %s', (_what, over) => {
      render(<LiveProgress domains={[allIn(over)]} />);
      expect(screen.queryByText(/^All /)).toBeNull();
      expect(screen.getByText(/of ~19,000/)).toBeTruthy();
    });
  });

  it('draws what was left as it was after the copies, in the same bar', () => {
    render(<LiveProgress domains={[row({ domain: 'contact', state: 'completed', itemsSynced: 210, itemsFailed: 0, itemsAdopted: 402, itemsFound: 612 })]} />);
    const parts = screen.getByRole('progressbar').children;
    expect(parts).toHaveLength(2);
    // 210 and 402 of 612, each a percent to two decimals (`barWidth`): the
    // widths the strip drew, read back alike by jsdom 30 and jsdom 31.
    // Unrounded, jsdom 31 read the first back as 34.3137%.
    expect((parts[0] as HTMLElement).style.width).toBe('34.31%');
    expect((parts[1] as HTMLElement).style.width).toBe('65.69%');
  });

  it('says what happened to the rest on one line', () => {
    render(<LiveProgress domains={[mail({ itemsFailed: 12, itemsRetrying: 3, itemsAdopted: 402 })]} />);
    const failed = screen.getByText('12 failed');
    const line = failed.parentElement;
    expect(line?.textContent).toBe(
      '12 failed · 3 retrying · 402 left as they are: already in the new account, or changed there since',
    );
  });
});

/**
 * EACH DATA TYPE'S STAGE, ON A MIGRATION'S OWN PAGE (workplan 0154 T1). Where
 * the page gives one, it stands in for the pass's state word, so the page and
 * a person's card say one thing about a data type, and a failed pass keeps its
 * word beside it. Where none is given, as on the review screen, the strip says
 * the pass's state, as it always has.
 */
describe('a data type’s stage, where the page gives one (0154 T1)', () => {
  afterEach(() => window.localStorage.removeItem('ownpace.locale'));
  const line = (domain: string) => document.querySelector(`li[data-domain="${domain}"]`)?.textContent ?? '';

  it('says the stage in place of the pass’s state', () => {
    render(
      <LiveProgress
        domains={[row({ state: 'in_progress', itemsFailed: 0 }), row({ domain: 'calendar', state: 'completed', itemsFailed: 0 })]}
        stages={{ email: 'copying', calendar: 'kept_in_step' }}
      />,
    );
    expect(line('email')).toContain('Copying');
    expect(line('email')).not.toContain('Syncing');
    expect(line('calendar')).toContain('Kept in step');
    expect(line('calendar')).not.toContain('Completed');
  });

  it('keeps a failed pass’s word beside it, which the stage alone would not say', () => {
    render(<LiveProgress domains={[row()]} stages={{ email: 'kept_in_step' }} />);
    expect(line('email')).toContain('Kept in step');
    expect(line('email')).toContain('Failed');
  });

  it('says Failed once where the stage says it too (2026-12-23)', () => {
    render(<LiveProgress domains={[row()]} stages={{ email: 'failed' }} />);
    expect(screen.getAllByText('Failed')).toHaveLength(1);
  });

  /** The owner's Q2 of workplan 0189 (2026-12-27): nothing failed where a sign-in ended. */
  it('says Needs you, and Failed nowhere, where its sign-in ended (workplan 0189 T2)', () => {
    render(<LiveProgress domains={[row({ lastErrorCategory: 'auth_expired' })]} stages={{ email: 'failed' }} />);
    expect(line('email')).toContain('Needs you');
    expect(screen.queryByText('Failed')).toBeNull();
    // What did fail keeps its word.
    render(<LiveProgress domains={[row({ domain: 'calendar', lastErrorCategory: 'target_full' })]} stages={{ calendar: 'failed' }} />);
    expect(line('calendar')).toContain('Failed');
    expect(line('calendar')).not.toContain('Needs you');
  });

  it('says the pass’s state for a data type with no stage, and for all of them when none is given', () => {
    const domains = [row({ state: 'in_progress', itemsFailed: 0 }), row({ domain: 'contact', state: 'in_progress', itemsFailed: 0 })];
    const { unmount } = render(<LiveProgress domains={domains} stages={{ email: 'copying' }} />);
    expect(line('contact')).toContain('Syncing');
    expect(line('contact')).not.toContain('Copying');
    unmount();

    render(<LiveProgress domains={domains} />);
    expect(line('email')).toContain('Syncing');
    expect(line('email')).not.toContain('Copying');
  });

  it('in Dutch', () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    render(
      <LocaleProvider>
        <LiveProgress domains={[row()]} stages={{ email: 'kept_in_step' }} />
      </LocaleProvider>,
    );
    expect(line('email')).toContain('Wordt bijgehouden');
    expect(line('email')).toContain('Mislukt');
  });
});
