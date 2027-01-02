// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The queues explain themselves in the screen's own words (the owner,
 * 2026-10-18).
 *
 * *What this means and what you can do* names each option by the button it
 * is about, and the chips on Deletions say how we know an item is gone. The
 * guidance lives in `@openmig/shared` and the buttons in this app's
 * dictionary, so nothing but this keeps them saying the same thing: a button
 * renamed in one place would leave the fold sending people to a button that
 * is not on the screen. Held here in both languages.
 */
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmGuard } from './confirm-guard.ts';
import { QUEUE_EFFECTS, QUEUE_GUIDANCE, decisionEffectFields, type GuidedQueue } from '@openmig/shared';
import { LocaleProvider, useLocale } from '../../i18n/index.tsx';
import { LOCALES, STRINGS } from '../../i18n/strings.ts';
import {
  ActionButton,
  CONFIRM_GUARD_MS,
  ConfirmButton,
  EvidenceBadge,
  GuidancePanel,
  ItemRow,
  QueueSection,
  Refused,
  Resolved,
  RowAnswer,
  ServedEffect,
} from './primitives.tsx';

type Key = keyof (typeof STRINGS)['en'];

/**
 * The words each option's label must start with, in order: the button (or
 * section) the screen draws for it. `null` is an option with no button of its
 * own (*Do nothing*).
 */
const LABELS: Record<GuidedQueue, ReadonlyArray<Key | null>> = {
  deletions: ['deletions.keep', 'deletions.apply', 'deletions.all', null],
  moves: ['moves.keep', 'moves.apply', 'moves.removeAll'],
  failures: ['failures.retry', 'failures.accept', 'failures.stillTrying'],
};

afterEach(() => {
  window.localStorage.removeItem('ownpace.locale');
});

describe('the guidance names the buttons the screen draws', () => {
  for (const locale of LOCALES) {
    const words = STRINGS[locale];

    it(`in ${locale}: every option is labelled with its button's name`, () => {
      for (const [queue, keys] of Object.entries(LABELS) as Array<[GuidedQueue, Array<Key | null>]>) {
        const options = QUEUE_GUIDANCE[queue][locale].options;
        expect(options.map((o) => o.label).length, queue).toBe(keys.length);
        options.forEach((option, i) => {
          const key = keys[i];
          // A press for many says how many it is for, which the guidance leaves out.
          if (key) expect(option.label, `${queue} option ${i}`).toMatch(new RegExp(`^${escape(words[key].replace(' ({count})', ''))}`));
        });
      }
    });

    it(`in ${locale}: the sentences that name a button or a chip name it as the screen does`, () => {
      // Moves: "…then press Leave it where it is."
      expect(QUEUE_GUIDANCE.moves[locale].closing).toContain(words['moves.keep']);
      // Deletions: "…never for an item marked Assumed." The chip's word, up to its colon.
      const assumed = words['evidence.inferred'].split(':')[0]!;
      expect(QUEUE_GUIDANCE.deletions[locale].options[1]!.text).toContain(assumed);
      // No switch is named: deleting by hand has none since alpha.21
      // (ADR-0024, 2026-11-25), so the fold must not send anyone looking for one.
      const switchName = locale === 'nl' ? 'handmatig verwijderen' : 'deleting by hand';
      expect(QUEUE_GUIDANCE.deletions[locale].options[1]!.text.toLowerCase()).not.toContain(switchName);
    });
  }
});

describe('the fold', () => {
  it('says the guidance in the reader’s language, each option on one line', () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    render(
      <LocaleProvider>
        <GuidancePanel queue="moves" />
      </LocaleProvider>,
    );

    const fold = screen.getByText('Wat dit betekent en wat u kunt doen').closest('details')!;
    expect(fold).not.toHaveAttribute('open');
    const lines = [...fold.querySelectorAll('dl > div')].map((d) => d.textContent);
    expect(lines).toEqual([
      'Laat staan: aan geen van beide kanten verandert iets.',
      'Verwijder de oude kopie (alleen bestanden): het bestand staat al in de nieuwe map in het nieuwe account; dit verwijdert de kopie in de oude map.',
      // Its words are shared's (`queue-guidance.ts`); here, that it is a line of its own.
      expect.stringMatching(/^Verwijder alle oude kopieën: .+\.$/),
    ]);
  });

  it('says English outside a LocaleProvider, as the rest of the app does', () => {
    render(<GuidancePanel queue="failures" />);
    expect(screen.getByText('Try again:')).toBeInTheDocument();
    // Failures has no meaning line: the page's title says what the rows are.
    expect(screen.getByText('Try again:').closest('details')!.querySelector('p')).toBeNull();
  });
});

describe('the evidence chip', () => {
  it('says the client’s word in Dutch and keeps the token at the end of its title', () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    render(
      <LocaleProvider>
        <EvidenceBadge evidence="reported" />
        <EvidenceBadge evidence="trashed" />
        <EvidenceBadge evidence="inferred" />
      </LocaleProvider>,
    );

    expect(screen.getByText('Gemeld door de oude aanbieder')).toHaveAttribute(
      'title',
      'De oude aanbieder meldde het object als verwijderd. (reported)',
    );
    expect(screen.getByText('In de prullenbak van het oude account').getAttribute('title')).toMatch(/\(trashed\)$/);
    const assumed = screen.getByText('Vermoeden: ontbreekt in volledige scans');
    expect(assumed.getAttribute('title')).toMatch(/\(inferred\)$/);
    // Still told apart by its colour: an assumed deletion may not be acted on.
    expect(assumed.className).toContain('bg-amber-50');
    expect(screen.getByText('Gemeld door de oude aanbieder').className).toContain('bg-emerald-50');
  });
});

/**
 * WHAT A PRESS DID, IN THE READER'S LANGUAGE (workplan 0159 §6 item 18). The
 * line where the buttons were was the server's English under a Dutch page.
 * Both editions now say it in Dutch as well (`effectNl` beside `effect`, from
 * `QUEUE_EFFECTS`), and the row shows the half in its reader's language, as
 * the Decisions page does, with the same helper (`decisionEffectText`).
 */
describe('what a press did', () => {
  const KEPT = decisionEffectFields(QUEUE_EFFECTS.deletionKept);

  /** A switch the test can press, as the language menu does. */
  function SwitchToEnglish() {
    const { setLocale } = useLocale();
    return (
      <button type="button" onClick={() => setLocale('en')}>
        switch to English
      </button>
    );
  }

  function renderIn(locale: 'en' | 'nl', served: Parameters<typeof ServedEffect>[0]['served']) {
    window.localStorage.setItem('ownpace.locale', locale);
    return render(
      <LocaleProvider>
        <SwitchToEnglish />
        <ServedEffect served={served} />
      </LocaleProvider>,
    );
  }

  it('says the Dutch on a Dutch page, unmarked, and not the English', () => {
    renderIn('nl', KEPT);
    expect(screen.getByText(KEPT.effectNl)).not.toHaveAttribute('lang');
    expect(screen.queryByText(KEPT.effect)).not.toBeInTheDocument();
  });

  it('says the English on an English page', () => {
    renderIn('en', KEPT);
    expect(screen.getByText(KEPT.effect)).not.toHaveAttribute('lang');
    expect(screen.queryByText(KEPT.effectNl)).not.toBeInTheDocument();
  });

  it('keeps both halves, so the line follows a language switch', () => {
    renderIn('nl', KEPT);
    fireEvent.click(screen.getByRole('button', { name: 'switch to English' }));
    expect(screen.getByText(KEPT.effect)).not.toHaveAttribute('lang');
    expect(screen.queryByText(KEPT.effectNl)).not.toBeInTheDocument();
  });

  it('says the English as served, marked English, when the server sent no Dutch', () => {
    // An appliance from before the Dutch answers with `effect` alone.
    renderIn('nl', { effect: KEPT.effect });
    expect(screen.getByText(KEPT.effect)).toHaveAttribute('lang', 'en');
  });

  it('says nothing when nothing was served', () => {
    const { container } = render(<ServedEffect served={{}} />);
    expect(container).toBeEmptyDOMElement();
  });
});

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * THE SINGLE PRESS IGNORES A DOUBLE CLICK (workplan 0173 T0). Since alpha.21
 * the two presses are the only consent a delete by hand asks for (ADR-0024,
 * 2026-11-25), and a double click on *Delete it here too* was both: the first
 * click armed it, the second confirmed it. Now the second click of a double
 * click, and any click within `CONFIRM_GUARD_MS` of arming, is ignored, as
 * *Delete N* in `DeleteAllPanel` does since 2026-11-21.
 */
describe('the two presses are two decisions', () => {
  // The web test setup turns the guard off for every other test; on here.
  beforeEach(() => {
    confirmGuard.ms = CONFIRM_GUARD_MS;
  });
  afterEach(() => {
    confirmGuard.ms = 0;
    vi.useRealTimers();
  });

  function renderButton() {
    const onClick = vi.fn();
    render(<ConfirmButton onClick={onClick} label="Delete it here too" armedLabel="Confirm delete" />);
    return { onClick, button: () => screen.getByRole('button') };
  }

  it('a double click arms and does not confirm', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const { onClick, button } = renderButton();
    fireEvent.click(button(), { detail: 1 });
    fireEvent.click(button(), { detail: 2 });
    expect(onClick).not.toHaveBeenCalled();
    expect(button()).toHaveTextContent('Confirm delete');
  });

  it('a second click within the guard after arming is ignored; one after it confirms', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const { onClick, button } = renderButton();
    fireEvent.click(button(), { detail: 1 });
    vi.advanceTimersByTime(CONFIRM_GUARD_MS - 100);
    fireEvent.click(button(), { detail: 1 });
    expect(onClick).not.toHaveBeenCalled();
    expect(button()).toHaveTextContent('Confirm delete');

    vi.advanceTimersByTime(200);
    fireEvent.click(button(), { detail: 1 });
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  /**
   * THE QUESTION WAITS FOR THE PERSON (workplan 0189 T17, finding F35). It
   * took itself back after five seconds. That is less than some people need
   * to read the new label and press again, and nothing made it longer (WCAG
   * 2.2.1). It is taken back by the person now: by leaving the button, by
   * Escape, by a press anywhere else, or by putting the tab out of sight.
   */
  it('waits for the second press for as long as the person stays with it', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const { onClick, button } = renderButton();
    fireEvent.click(button(), { detail: 1 });
    act(() => {
      vi.advanceTimersByTime(10 * 60_000);
    });
    expect(button()).toHaveTextContent('Confirm delete');
    fireEvent.click(button(), { detail: 1 });
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['leaving the button', (button: HTMLElement) => fireEvent.blur(button)],
    ['Escape', (button: HTMLElement) => fireEvent.keyDown(button, { key: 'Escape' })],
    ['a press anywhere else', () => fireEvent.pointerDown(document.body)],
    [
      'the tab going out of sight',
      () => {
        const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
        fireEvent(document, new Event('visibilitychange'));
        state.mockRestore();
      },
    ],
  ] as const)('takes the question back on %s, and the next press asks again', (_what, leave) => {
    const { onClick, button } = renderButton();
    fireEvent.click(button(), { detail: 1 });
    expect(button()).toHaveTextContent('Confirm delete');
    act(() => {
      leave(button());
    });
    expect(button()).toHaveTextContent('Delete it here too');
    fireEvent.click(button(), { detail: 1 });
    expect(onClick).not.toHaveBeenCalled();
    expect(button()).toHaveTextContent('Confirm delete');
  });

  it('keeps the question through a press on the button itself, and through another key', () => {
    const { button } = renderButton();
    fireEvent.click(button(), { detail: 1 });
    fireEvent.pointerDown(button());
    fireEvent.keyDown(button(), { key: 'Tab', shiftKey: true });
    expect(button()).toHaveTextContent('Confirm delete');
  });

  it('keeps the question while the tab comes back into sight', () => {
    const { button } = renderButton();
    fireEvent.click(button(), { detail: 1 });
    fireEvent(document, new Event('visibilitychange'));
    expect(button()).toHaveTextContent('Confirm delete');
  });

  // The label changes on a button that keeps focus, and a screen reader says
  // nothing of that by itself. So the question is said in a line beside it.
  it('says the question to a screen reader once it is asked, and nothing before or after', () => {
    const { button } = renderButton();
    const said = () => document.querySelector('[aria-live="polite"]');
    expect(said()).toBeInTheDocument();
    expect(said()).toHaveTextContent('');
    fireEvent.click(button(), { detail: 1 });
    expect(said()).toHaveTextContent('Confirm delete');
    fireEvent.keyDown(button(), { key: 'Escape' });
    expect(said()).toHaveTextContent('');
  });

  // A press that is refused can leave its button where it was, with focus: on
  // the sharing checklist the row stays open. It stood there with its
  // question still asked, and the next press would have acted at once.
  it('asks again once its press was answered: the press after that sends nothing', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const onClick = vi.fn();
    const drawn = (pending: boolean) => (
      <ConfirmButton onClick={onClick} pending={pending} label="Share in the new account" armedLabel="Press again" />
    );
    const { rerender } = render(drawn(false));
    const button = screen.getByRole('button');
    fireEvent.click(button, { detail: 1 });
    vi.advanceTimersByTime(CONFIRM_GUARD_MS + 100);
    fireEvent.click(button, { detail: 1 });
    expect(onClick).toHaveBeenCalledTimes(1);

    // On its way: the same button, with the question it was asked.
    rerender(drawn(true));
    expect(button).toHaveTextContent('Press again');
    // Answered, and the button is still there.
    rerender(drawn(false));
    expect(screen.getByRole('button')).toBe(button);
    expect(button).toHaveTextContent('Share in the new account');
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('');
    vi.advanceTimersByTime(CONFIRM_GUARD_MS + 100);
    fireEvent.click(button, { detail: 1 });
    expect(onClick, 'one press after an answer acted at once').toHaveBeenCalledTimes(1);
    expect(button).toHaveTextContent('Press again');
  });
});

/**
 * A ROW'S ANSWER IS SAID, AND FOCUS STAYS IN THE LIST (workplan 0189 T17,
 * finding F35). A press on a row took its own buttons away and drew what it
 * did in their place. Focus was on a button that went, so it fell to the top
 * of the page, and what the press did was plain text that no screen reader
 * said. Somebody who works through twenty rows with a keyboard started from
 * the top of the page twenty times.
 *
 * Where the buttons stand there is a line, empty until a press is answered, so
 * that what is put in it is said. An answer that takes the row off the list
 * moves focus on to the next row's buttons, which are a group named after
 * their item: a group and not a button, so a key held down answers nothing.
 * An answer that keeps the row, a refusal, takes focus itself. And a button
 * that is working is not `disabled`, which would take focus from it.
 */
describe('a row’s answer is said, and focus stays in the list (0189 T17, F35)', () => {
  type Answer = { readonly said: string; readonly leaves: boolean };
  /** The harness answers a row when the test says so, as a door does: later. */
  let answer: (row: string, how: Answer) => void = () => undefined;
  let reread: () => void = () => undefined;

  const List: React.FC<{ rows: readonly string[] }> = ({ rows }) => {
    const [answers, setAnswers] = React.useState<Record<string, Answer>>({});
    const [working, setWorking] = React.useState<readonly string[]>([]);
    const [gone, setGone] = React.useState<readonly string[]>([]);
    answer = (row, how) => {
      setWorking((w) => w.filter((r) => r !== row));
      setAnswers((a) => ({ ...a, [row]: how }));
    };
    // The list read again: a row whose answer takes it off the list is gone.
    reread = () => setGone(rows.filter((r) => answers[r]?.leaves));
    const left = rows.filter((r) => !gone.includes(r));
    return (
      <>
        <button type="button">Elsewhere</button>
        <QueueSection title="Confirmed deletions" count={left.length} empty="None left.">
          {left.map((row) => {
            const a = answers[row];
            return (
              <ItemRow key={row}>
                <span>{row}</span>
                <RowAnswer
                  about={row}
                  said={a ? a.leaves ? <Resolved effect={a.said} /> : <Refused text={a.said} /> : null}
                  leaves={a?.leaves ?? false}
                >
                  <ActionButton pending={working.includes(row)} onClick={() => setWorking((w) => [...w, row])}>
                    Keep our copy
                  </ActionButton>
                </RowAnswer>
              </ItemRow>
            );
          })}
        </QueueSection>
      </>
    );
  };

  const buttonsOf = (row: string) => screen.getByRole('group', { name: row });
  const press = (row: string) => {
    const button = within(buttonsOf(row)).getByRole('button', { name: 'Keep our copy' });
    button.focus();
    fireEvent.click(button);
    return button;
  };
  const KEPT: Answer = { said: 'Our copy stays in the new account.', leaves: true };
  const REFUSED: Answer = { said: 'The provider refused: the folder is read-only.', leaves: false };

  it('names a row’s buttons after its item, so that a screen reader says which row they are of', () => {
    render(<List rows={['Factuur maart', 'Factuur april']} />);
    expect(within(buttonsOf('Factuur maart')).getByRole('button', { name: 'Keep our copy' })).toBeInTheDocument();
    expect(within(buttonsOf('Factuur april')).getByRole('button', { name: 'Keep our copy' })).toBeInTheDocument();
  });

  it('says what a press did in a line that was there before, empty, and is a status line from the press on', () => {
    render(<List rows={['Factuur maart', 'Factuur april']} />);
    // Nothing is a status line before a press: a page of rows is not a page of announcements.
    expect(screen.queryAllByRole('status')).toHaveLength(0);
    press('Factuur maart');
    // Working: the row's line is one now, still empty, before the answer comes.
    const line = screen.getByRole('status');
    expect(line).toBeEmptyDOMElement();
    act(() => answer('Factuur maart', KEPT));
    // The same line, now with what the press did: a change in it is what is said.
    expect(screen.getByRole('status')).toBe(line);
    expect(line).toHaveTextContent(KEPT.said);
    // And the buttons are gone, as before.
    expect(screen.queryByRole('group', { name: 'Factuur maart' })).toBeNull();
  });

  it('says nothing by itself for a row that a press for all rows answered', () => {
    render(<List rows={['Factuur maart', 'Factuur april']} />);
    act(() => {
      answer('Factuur maart', KEPT);
      answer('Factuur april', KEPT);
    });
    // Drawn, and no status line: that run says its own, once, for all of them.
    expect(screen.getAllByText(KEPT.said)).toHaveLength(2);
    expect(screen.queryAllByRole('status')).toHaveLength(0);
  });

  it('keeps a working button in focus, and a second press does nothing', () => {
    const pressed = vi.fn();
    render(
      <ActionButton pending onClick={pressed}>
        Keep our copy
      </ActionButton>,
    );
    const button = screen.getByRole('button', { name: 'Keep our copy' });
    // Not `disabled`: a browser takes focus from a button that is.
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    button.focus();
    fireEvent.click(button);
    expect(pressed).not.toHaveBeenCalled();
    expect(button).toHaveFocus();
  });

  it('keeps a working button that asks twice in focus too', () => {
    const pressed = vi.fn();
    render(<ConfirmButton pending onClick={pressed} label="Delete it here too" armedLabel="Confirm delete" />);
    const button = screen.getByRole('button', { name: 'Delete it here too' });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(button, { detail: 1 });
    // Not even asked: nothing is armed while another press is on its way.
    expect(button).toHaveTextContent('Delete it here too');
    expect(pressed).not.toHaveBeenCalled();
  });

  it('after an answer that takes the row off the list, the next row’s buttons take focus', () => {
    render(<List rows={['Factuur maart', 'Factuur april', 'Nieuwsbrief']} />);
    const pressed = press('Factuur maart');
    // Working: still there, still in focus.
    expect(pressed).toHaveFocus();
    act(() => answer('Factuur maart', KEPT));
    expect(buttonsOf('Factuur april')).toHaveFocus();
    // The group, and not a button in it: a key held down answers nothing.
    expect(buttonsOf('Factuur april').tagName).not.toBe('BUTTON');
    // The list is read again and the row goes: focus is where it was.
    act(() => reread());
    expect(screen.queryByText('Factuur maart')).toBeNull();
    expect(buttonsOf('Factuur april')).toHaveFocus();
  });

  it('goes to the row before, where the last row was answered', () => {
    render(<List rows={['Factuur maart', 'Factuur april', 'Nieuwsbrief']} />);
    press('Nieuwsbrief');
    act(() => answer('Nieuwsbrief', KEPT));
    expect(buttonsOf('Factuur april')).toHaveFocus();
  });

  it('skips a row that has no buttons left', () => {
    render(<List rows={['Factuur maart', 'Factuur april', 'Nieuwsbrief']} />);
    press('Factuur april');
    act(() => answer('Factuur april', REFUSED));
    press('Factuur maart');
    act(() => answer('Factuur maart', KEPT));
    expect(buttonsOf('Nieuwsbrief')).toHaveFocus();
  });

  it('goes to the list’s heading, where no row has buttons left', () => {
    render(<List rows={['Factuur maart']} />);
    press('Factuur maart');
    act(() => answer('Factuur maart', KEPT));
    expect(screen.getByRole('heading', { name: /Confirmed deletions/ })).toHaveFocus();
    // And stays there when the row goes and the list says that it is empty.
    act(() => reread());
    expect(screen.getByText('None left.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Confirmed deletions/ })).toHaveFocus();
  });

  it('after an answer that keeps the row, a refusal, the line itself takes focus', () => {
    render(<List rows={['Factuur maart', 'Factuur april']} />);
    press('Factuur maart');
    act(() => answer('Factuur maart', REFUSED));
    const line = screen.getByRole('status');
    expect(line).toHaveTextContent(REFUSED.said);
    expect(line).toHaveFocus();
  });

  it('a removal that was queued takes focus as it says so, and moves focus on once it is done', () => {
    render(<List rows={['Factuur maart', 'Factuur april']} />);
    press('Factuur maart');
    act(() => answer('Factuur maart', { said: 'Queued. This page follows it.', leaves: false }));
    const line = screen.getByRole('status');
    expect(line).toHaveFocus();
    act(() => answer('Factuur maart', { said: 'Deleted in the new account.', leaves: true }));
    expect(line).toHaveTextContent('Deleted in the new account.');
    expect(buttonsOf('Factuur april')).toHaveFocus();
  });

  it('a queued removal that lands after its person went on moves nothing', () => {
    render(<List rows={['Factuur maart', 'Factuur april']} />);
    press('Factuur maart');
    act(() => answer('Factuur maart', { said: 'Queued. This page follows it.', leaves: false }));
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    elsewhere.focus();
    act(() => answer('Factuur maart', { said: 'Deleted in the new account.', leaves: true }));
    expect(elsewhere).toHaveFocus();
  });

  // The answer and the list read again can land in one go. The row is then
  // gone before it could say or do anything, with the press still its own.
  it('a row that goes before its answer was drawn still hands focus on', () => {
    const Gone: React.FC = () => {
      const [rows, setRows] = React.useState(['Factuur maart', 'Factuur april']);
      return (
        <QueueSection title="Confirmed deletions" count={rows.length} empty="None left.">
          {rows.map((row) => (
            <ItemRow key={row}>
              <span>{row}</span>
              <RowAnswer about={row} said={null} leaves={false}>
                <ActionButton onClick={() => setRows((all) => all.filter((r) => r !== row))}>Keep our copy</ActionButton>
              </RowAnswer>
            </ItemRow>
          ))}
        </QueueSection>
      );
    };
    render(<Gone />);
    press('Factuur maart');
    expect(screen.queryByText('Factuur maart')).toBeNull();
    expect(buttonsOf('Factuur april')).toHaveFocus();
  });

  it('a row that goes while its person is elsewhere moves nothing', () => {
    const Gone: React.FC = () => {
      const [rows, setRows] = React.useState(['Factuur maart', 'Factuur april']);
      return (
        <>
          <button type="button" onClick={() => setRows(['Factuur april'])}>
            Read again
          </button>
          <QueueSection title="Confirmed deletions" count={rows.length} empty="None left.">
            {rows.map((row) => (
              <ItemRow key={row}>
                <span>{row}</span>
                <RowAnswer about={row} said={null} leaves={false}>
                  <ActionButton onClick={() => undefined}>Keep our copy</ActionButton>
                </RowAnswer>
              </ItemRow>
            ))}
          </QueueSection>
        </>
      );
    };
    render(<Gone />);
    const again = screen.getByRole('button', { name: 'Read again' });
    again.focus();
    fireEvent.click(again);
    expect(screen.queryByText('Factuur maart')).toBeNull();
    expect(again).toHaveFocus();
  });

  it('takes no focus for a row that another press answered', () => {
    render(<List rows={['Factuur maart', 'Factuur april']} />);
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    elsewhere.focus();
    // As *Keep all copies* does: every row answered, none of them pressed.
    act(() => {
      answer('Factuur maart', KEPT);
      answer('Factuur april', KEPT);
    });
    expect(elsewhere).toHaveFocus();
  });

  it('takes no focus once the person has gone on to something else', () => {
    render(<List rows={['Factuur maart', 'Factuur april']} />);
    press('Factuur maart');
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    elsewhere.focus();
    act(() => answer('Factuur maart', KEPT));
    expect(elsewhere).toHaveFocus();
  });

  // A phone, and Safari on a desk, give a pressed button no focus at all.
  it('moves focus on for a press that gave its button no focus', () => {
    render(<List rows={['Factuur maart', 'Factuur april']} />);
    fireEvent.click(within(buttonsOf('Factuur maart')).getByRole('button', { name: 'Keep our copy' }));
    expect(document.body).toHaveFocus();
    act(() => answer('Factuur maart', KEPT));
    expect(buttonsOf('Factuur april')).toHaveFocus();
  });
});
