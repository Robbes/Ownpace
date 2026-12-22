// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A NEW PERSON MADE ONCE WHEN THE LINK FAILS (0006 §AD: an outside, read-only
 * check of 2026-12-20, RSK-01).
 *
 * *Who is this for?* on a migration's page can name somebody new. Saving made
 * the person, then added the migration to them. When the second step failed,
 * the form still said *somebody new*, with the name still typed, and the list
 * of people was refreshed only after a success: so every press made another
 * person. A refusal that answers every time, 409 `granted_by_another_person`
 * (`routes/people.ts`), made one more empty person per press.
 *
 * Now the person, once made, is the one chosen, and the list is read again
 * whether the link worked or not, so the picker shows them. A second press
 * links the same person; nothing makes another.
 *
 * Over a stand-in for the people routes that keeps what it was given, so a
 * refresh shows the person made.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';

const { peopleMock, createPersonMock, addMigrationMock } = vi.hoisted(() => ({
  peopleMock: vi.fn(),
  createPersonMock: vi.fn(),
  addMigrationMock: vi.fn(),
}));

vi.mock('../services/grant-link-service.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/grant-link-service.ts')>();
  return {
    ...actual,
    grantLinkApi: { list: vi.fn(async () => []), revoke: vi.fn() },
    personLinkApi: { list: vi.fn(), issue: vi.fn(), revoke: vi.fn() },
  };
});
vi.mock('../services/edition.ts', () => ({ isSelfHost: () => false }));
vi.mock('../services/api.ts', () => ({
  default: {},
  serverMessage: () => 'a server sentence',
}));
vi.mock('../services/operating-service.ts', () => ({
  fetchPeople: peopleMock,
  createPerson: createPersonMock,
  addMigrationToPerson: addMigrationMock,
}));

import MappingLinksPanel from './MappingLinksPanel.tsx';

const LAST_WEEK = new Date(Date.now() - 7 * 86_400_000).toISOString();

interface Stored {
  id: string;
  displayName: string;
  migrations: string[];
}

/** What the people routes hold: the people made, and their migrations. */
let stored: Stored[];
/** How many links fail before one works; `Infinity` for a refusal that always answers. */
let failuresLeft: number;

const asPerson = (p: Stored) => ({
  id: p.id,
  implicit: false,
  displayName: p.displayName,
  email: null,
  createdAt: LAST_WEEK,
  you: false,
  migrations: p.migrations.map((m) => ({ id: m, status: 'paused' })),
  counts: { paused: p.migrations.length, active: 0, cutover: 0, done: 0, continuous: 0 },
});

/** What the API answers when another person has already granted the account. */
const GRANTED_BY_ANOTHER = Object.assign(new Error('Request failed with status code 409'), {
  response: { status: 409, data: { error: 'granted_by_another_person', message: 'Granted by another person.' } },
});

beforeEach(() => {
  vi.clearAllMocks();
  stored = [];
  failuresLeft = 0;
  peopleMock.mockImplementation(async () => ({ people: stored.map(asPerson), unassigned: [] }));
  createPersonMock.mockImplementation(async ({ displayName }: { displayName: string }) => {
    const made = { id: `p-new-${stored.length + 1}`, displayName, migrations: [] };
    stored.push(made);
    return asPerson(made);
  });
  addMigrationMock.mockImplementation(async (personId: string, mappingId: string) => {
    if (failuresLeft > 0) {
      failuresLeft -= 1;
      throw GRANTED_BY_ANOTHER;
    }
    const p = stored.find((s) => s.id === personId)!;
    p.migrations.push(mappingId);
    return asPerson(p);
  });
});

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <MappingLinksPanel mappingId="acme-mail" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** The panel's own section, and its form, named somebody new. */
async function formForSomebodyNew(name: string) {
  renderPanel();
  const heading = await screen.findByRole('heading', { name: 'Links' });
  const links = within(heading.closest('section')!);
  const who = (await links.findByLabelText('Who is this for?')) as HTMLSelectElement;
  expect(who.value).toBe('new');
  await userEvent.type(links.getByLabelText('Name'), name);
  return { links, who, save: links.getByRole('button', { name: 'Save' }) };
}

/** Press Save, and wait for the press to be answered: `n` links asked for in all, and the button back. */
async function press(save: HTMLElement, n: number) {
  await userEvent.click(save);
  await waitFor(() => expect(addMigrationMock).toHaveBeenCalledTimes(n));
  await waitFor(() => expect(save).not.toBeDisabled());
}

describe('a new person, and a link that fails', () => {
  it('a link that fails and then works makes one person, and links that one twice', async () => {
    failuresLeft = 1;
    const { links, save } = await formForSomebodyNew('Bram');

    await press(save, 1);
    expect(await links.findByText('a server sentence')).toBeInTheDocument();
    await userEvent.click(save);

    await waitFor(() => expect(addMigrationMock).toHaveBeenCalledTimes(2));
    expect(createPersonMock).toHaveBeenCalledTimes(1);
    expect(createPersonMock).toHaveBeenCalledWith({ displayName: 'Bram', email: null });
    expect(addMigrationMock.mock.calls).toEqual([
      ['p-new-1', 'acme-mail'],
      ['p-new-1', 'acme-mail'],
    ]);
    // And the panel then names whose migration it is, as after any save.
    expect(await links.findByText(/one for all of Bram’s migrations/)).toBeInTheDocument();
    expect(stored).toHaveLength(1);
  });

  it('after a failure the picker shows the person just made, chosen', async () => {
    failuresLeft = 1;
    const { links, who, save } = await formForSomebodyNew('Bram');

    await press(save, 1);

    await waitFor(() => expect(within(who).queryByRole('option', { name: 'Bram' })).toBeInTheDocument());
    expect(who.value).toBe('p-new-1');
    expect((within(who).getByRole('option', { name: 'Bram' }) as HTMLOptionElement).selected).toBe(true);
    // Not somebody new any more, so nothing asks for a name.
    expect(links.queryByLabelText('Name')).not.toBeInTheDocument();
    expect(links.getByText('a server sentence')).toBeInTheDocument();
  });

  it('three presses against a refusal that always answers make one person', async () => {
    failuresLeft = Infinity;
    const { links, save } = await formForSomebodyNew('Bram');

    await press(save, 1);
    await press(save, 2);
    await press(save, 3);

    expect(createPersonMock).toHaveBeenCalledTimes(1);
    expect(new Set(addMigrationMock.mock.calls.map(([personId]) => personId))).toEqual(new Set(['p-new-1']));
    expect(stored.map((p) => p.displayName)).toEqual(['Bram']);
    expect(links.getByText('a server sentence')).toBeInTheDocument();
  });
});
