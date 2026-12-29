// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PERSON YOU CAN DELETE (workplan 0189 T18, finding F31).
 *
 * The privacy policy says of the people you migrate for: *"We keep all three
 * until you delete that person"* (§4.6): their name, the address for their
 * links, and how their pages speak to them. The API could delete one. No
 * screen did.
 *
 * What is held here:
 *
 *  1. **It asks first,** and says before the yes what goes and what stays.
 *     Neither is obvious from the word: what was entered goes and the links
 *     stop working, and the migrations stay as they are, as nobody's. With
 *     the links goes the person's own page, where they could follow along
 *     and take back the access they gave, and the question says so.
 *  2. **Two answers of one size, the safe one first and in focus,** as
 *     *Delete* on the Accounts page asks (0189 T12). A no gives focus back.
 *  3. **The yes keeps focus while it works,** and a second press sends
 *     nothing (0189 T17).
 *  4. **The page it lands on says it once,** and never beside the card of the
 *     person it says is deleted. The person's page is no more.
 *  5. **A refusal is the server's sentence,** as an alert, and the question
 *     stays.
 */
import type React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { deletePerson } = vi.hoisted(() => ({ deletePerson: vi.fn() }));
vi.mock('../services/operating-service', () => ({ deletePerson }));

import { DeleteThisPerson, PersonGone } from '../components/DeleteThisPerson.tsx';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';

const ANNA = { id: 'p-anna', displayName: 'Anna Jansen' };

/** Where the test is, and what the address carries, for the page after the yes. */
const Here: React.FC = () => {
  const location = useLocation();
  // A span, not an <output>: an output is a status line to a screen reader, and the page's own is looked for.
  return <span data-testid="here">{`${location.pathname} ${JSON.stringify(location.state)}`}</span>;
};

function draw(migrations: number, locale: 'en' | 'nl' = 'en', held?: unknown, linksMayWork = true) {
  if (locale === 'nl') window.localStorage.setItem('ownpace.locale', 'nl');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // The list of people the pages hold, where a case looks at what becomes of it.
  if (held !== undefined) qc.setQueryData(['people'], held);
  render(
    <QueryClientProvider client={qc}>
      <LocaleProvider>
        <MemoryRouter initialEntries={['/people/p-anna']}>
          <Here />
          <Routes>
            <Route
              path="/people/:personId"
              element={<DeleteThisPerson person={ANNA} migrations={migrations} linksMayWork={linksMayWork} />}
            />
            <Route path="/mappings" element={<PersonGone />} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
  return { qc };
}

/** The question, opened with the keyboard on the press that asks. */
const asked = (): { opener: HTMLElement; question: HTMLElement } => {
  const opener = screen.getByRole('button', { name: 'Delete Anna Jansen…' });
  opener.focus();
  fireEvent.click(opener);
  return { opener, question: screen.getByRole('group', { name: 'Delete Anna Jansen?' }) };
};

/** An answer that waits until the test lets it go. */
const held = <T,>(): { promise: Promise<T>; answer: (value: T) => Promise<void> } => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((r) => (resolve = r));
  return {
    promise,
    answer: async (value) => {
      await act(async () => {
        resolve(value);
        await promise;
      });
    },
  };
};

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  window.localStorage.removeItem('ownpace.locale');
});

describe('the card on a person’s page', () => {
  it('says what it does and what stays, before anything is pressed', () => {
    draw(2);
    const card = screen.getByRole('region', { name: 'Delete this person' });
    expect(within(card).getByText('This deletes what you entered for Anna Jansen, not the migrations.')).toBeVisible();
    expect(within(card).getByRole('button', { name: 'Delete Anna Jansen…' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('asks first: the press sends nothing, and the question says what goes and what stays', () => {
    draw(2);
    const { opener, question } = asked();
    expect(deletePerson).not.toHaveBeenCalled();
    expect(opener).toHaveAttribute('aria-expanded', 'true');
    const lines = within(question)
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(lines).toEqual([
      'The name, the email address for a grant link and how the page speaks to Anna Jansen are deleted.',
      'Every link you made for Anna Jansen stops working. Anna Jansen can then no longer follow the migrations, or take back access.',
      'The migrations stay as they are. You find them under Not with a person yet.',
      'You cannot undo this.',
    ]);
  });

  it('says nothing of migrations for a person who has none', () => {
    draw(0);
    const { question } = asked();
    expect(within(question).getAllByRole('listitem')).toHaveLength(3);
    expect(within(question).queryByText(/The migrations? stays?/)).toBeNull();
    expect(within(question).getByText(/^Every link you made for Anna Jansen stops working\./)).toBeVisible();
  });

  it('says nothing of links for a person no link of whom works', () => {
    // A line about links nobody made, or that ran out, says nothing true.
    draw(2, 'en', undefined, false);
    const { question } = asked();
    const lines = within(question)
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(lines).toHaveLength(3);
    expect(lines.join(' ')).not.toMatch(/stops working|take back access/);
  });

  it('says *the migration* of one, not *the migrations*', async () => {
    deletePerson.mockResolvedValue({ deleted: true, unassigned: ['m1'] });
    draw(1);
    const { question } = asked();
    expect(within(question).getByText('The migration stays as it is. You find it under Not with a person yet.')).toBeVisible();
    fireEvent.click(within(question).getByRole('button', { name: 'Yes, delete Anna Jansen' }));
    expect((await screen.findByRole('status')).textContent).toBe('Anna Jansen is deleted. The migration is under Not with a person yet.');
  });

  it('offers two answers of one size, the safe one first and holding focus', () => {
    draw(1);
    const { question } = asked();
    const no = within(question).getByRole('button', { name: 'No, do not delete' });
    const yes = within(question).getByRole('button', { name: 'Yes, delete Anna Jansen' });
    expect(no.className).toBe(yes.className);
    expect(no.compareDocumentPosition(yes) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(no).toHaveFocus();
    // The question is read out with the answer that has focus.
    expect(no).toHaveAccessibleDescription('Delete Anna Jansen?');
  });

  it('a no deletes nothing, takes the question away and gives focus back to the press that asked', () => {
    draw(1);
    const { opener, question } = asked();
    fireEvent.click(within(question).getByRole('button', { name: 'No, do not delete' }));
    expect(deletePerson).not.toHaveBeenCalled();
    expect(screen.queryByRole('group')).toBeNull();
    expect(opener).toHaveFocus();
    expect(screen.getByTestId('here').textContent).toContain('/people/p-anna');
  });
});

describe('the yes', () => {
  it('deletes that person once, keeps focus while it works, and ignores a second press', async () => {
    const answer = held<{ deleted: true; unassigned: string[] }>();
    deletePerson.mockReturnValue(answer.promise);
    draw(2);
    const { question } = asked();
    const yes = within(question).getByRole('button', { name: 'Yes, delete Anna Jansen' });
    yes.focus();
    fireEvent.click(yes);

    await waitFor(() => expect(yes).toHaveAttribute('aria-disabled', 'true'));
    expect(yes, 'a disabled button loses focus in every browser').not.toBeDisabled();
    expect(yes).toHaveFocus();
    expect(yes).toHaveTextContent('Deleting Anna Jansen…');
    fireEvent.click(yes);
    // The no does nothing either while the yes is on its way: it would say the person stays.
    fireEvent.click(within(question).getByRole('button', { name: 'No, do not delete' }));
    expect(screen.getByRole('group', { name: 'Delete Anna Jansen?' })).toBeInTheDocument();
    expect(deletePerson).toHaveBeenCalledTimes(1);
    expect(deletePerson).toHaveBeenCalledWith('p-anna');

    await answer.answer({ deleted: true, unassigned: ['m1', 'm2'] });
  });

  it('lands on Migrations, which says once that the person is deleted and where the migrations are', async () => {
    deletePerson.mockResolvedValue({ deleted: true, unassigned: ['m1', 'm2'] });
    draw(2);
    const { question } = asked();
    fireEvent.click(within(question).getByRole('button', { name: 'Yes, delete Anna Jansen' }));

    const said = await screen.findByRole('status');
    expect(said).toHaveTextContent('Anna Jansen is deleted. The migrations are under Not with a person yet.');
    await waitFor(() => expect(screen.getByTestId('here').textContent).toBe('/mappings null'));
    // Taken out of the address once read: a reload a day later says nothing. The words stay for now.
    expect(said).toBeInTheDocument();
  });

  it('takes the person out of the list the pages hold at once, with their migrations as nobody’s', async () => {
    // Migrations must not show Anna's card under the line that says she is deleted,
    // not even for the moment the list takes to be read again.
    deletePerson.mockResolvedValue({ deleted: true, unassigned: ['m1', 'm2'] });
    const { qc } = draw(2, 'en', {
      people: [
        { id: 'p-anna', displayName: 'Anna Jansen', migrations: [{ id: 'm1', status: 'active' }, { id: 'm2', status: 'done' }] },
        { id: 'p-bea', displayName: 'Bea', migrations: [{ id: 'm3', status: 'active' }] },
      ],
      unassigned: [{ id: 'm0', status: 'paused' }],
    });
    const { question } = asked();
    fireEvent.click(within(question).getByRole('button', { name: 'Yes, delete Anna Jansen' }));
    await screen.findByRole('status');

    const now = qc.getQueryData(['people']) as { people: { id: string }[]; unassigned: { id: string }[] };
    expect(now.people.map((p) => p.id)).toEqual(['p-bea']);
    expect(now.unassigned.map((m) => m.id)).toEqual(['m0', 'm1', 'm2']);
    // And it is read again: what the server says comes after what the page worked out.
    expect(qc.getQueryState(['people'])?.isInvalidated).toBe(true);
  });

  it('a refusal leaves the list the pages hold as it was', async () => {
    deletePerson.mockRejectedValueOnce(new Error('No.'));
    const held = { people: [{ id: 'p-anna', displayName: 'Anna Jansen', migrations: [{ id: 'm1', status: 'active' }] }], unassigned: [] };
    const { qc } = draw(1, 'en', held);
    const { question } = asked();
    fireEvent.click(within(question).getByRole('button', { name: 'Yes, delete Anna Jansen' }));
    await screen.findByRole('alert');
    expect(qc.getQueryData(['people'])).toEqual(held);
    expect(qc.getQueryState(['people'])?.isInvalidated).toBe(false);
  });

  it('says only that the person is deleted, where no migration was theirs', async () => {
    deletePerson.mockResolvedValue({ deleted: true, unassigned: [] });
    draw(0);
    const { question } = asked();
    fireEvent.click(within(question).getByRole('button', { name: 'Yes, delete Anna Jansen' }));
    const said = await screen.findByRole('status');
    expect(said.textContent).toBe('Anna Jansen is deleted.');
  });

  it('a refusal is the server’s sentence, as an alert, and the question stays to be answered again', async () => {
    deletePerson.mockRejectedValueOnce(new Error('This organisation is closed. Nothing can be changed.'));
    draw(1);
    const { question } = asked();
    const yes = within(question).getByRole('button', { name: 'Yes, delete Anna Jansen' });
    yes.focus();
    fireEvent.click(yes);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The person was not deleted.');
    expect(alert).toHaveTextContent('This organisation is closed. Nothing can be changed.');
    expect(screen.getByTestId('here').textContent).toContain('/people/p-anna');
    expect(yes.isConnected).toBe(true);
    expect(yes).toHaveFocus();
    await waitFor(() => expect(yes).not.toHaveAttribute('aria-disabled'));
    deletePerson.mockResolvedValue({ deleted: true, unassigned: [] });
    fireEvent.click(yes);
    await waitFor(() => expect(deletePerson).toHaveBeenCalledTimes(2));
  });
});

describe('a Migrations page nobody was sent to by a delete', () => {
  it('says nothing', () => {
    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/mappings']}>
          <PersonGone />
        </MemoryRouter>
      </LocaleProvider>,
    );
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('in Dutch', () => {
  it('asks and answers in Dutch', async () => {
    deletePerson.mockResolvedValue({ deleted: true, unassigned: ['m1'] });
    draw(1, 'nl');
    expect(screen.getByRole('region', { name: 'Deze persoon verwijderen' })).toBeInTheDocument();
    expect(screen.getByText('Dit verwijdert wat u voor Anna Jansen hebt ingevuld, niet de migraties.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Anna Jansen verwijderen…' }));
    const question = screen.getByRole('group', { name: 'Anna Jansen verwijderen?' });
    expect(within(question).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'De naam, het e-mailadres voor een toegangslink en hoe de pagina Anna Jansen aanspreekt, worden verwijderd.',
      'Elke link die u voor Anna Jansen maakte, werkt niet meer. Anna Jansen kan de migraties dan niet meer volgen, en toegang niet meer intrekken.',
      'De migratie blijft zoals die is. U vindt die onder Nog niet bij een persoon.',
      'Dit kunt u niet terugdraaien.',
    ]);
    expect(within(question).getByRole('button', { name: 'Nee, niet verwijderen' })).toHaveFocus();
    fireEvent.click(within(question).getByRole('button', { name: 'Ja, Anna Jansen verwijderen' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Anna Jansen is verwijderd. De migratie staat onder Nog niet bij een persoon.',
    );
  });
});

describe('the heading it sends people to', () => {
  it.each(['en', 'nl'] as const)('is the Migrations page’s own, letter for letter (%s)', (locale) => {
    const heading = STRINGS[locale]['people.unassigned.title'];
    for (const key of [
      'person.delete.migrationsStay.one',
      'person.delete.migrationsStay.many',
      'person.delete.done.migrations.one',
      'person.delete.done.migrations.many',
    ] as const) {
      expect(STRINGS[locale][key], key).toContain(heading);
    }
  });
});
