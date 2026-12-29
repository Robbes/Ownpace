// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN INVITATION THE ALPHA ASKS YOU NOT TO SEND (workplan 0189 T18, finding
 * F31). Section 8 of the Alpha's conditions asks a tester to invite nobody
 * else into their organisation, and says what to send somebody who wants to
 * follow a migration: its progress link. The form on *Team* that invites
 * somebody was silent about both.
 *
 * So the form says the conditions' own words above its boxes, while the
 * Alpha lasts. THE LINE IS HELD TO THE CONDITIONS, read here from
 * `site/legal/alpha.md` and `alpha.nl.md`: a word changed there fails here
 * until the line follows. It says, and blocks nothing: the same section goes
 * on to say how, where somebody is invited all the same.
 *
 * ONE MARK IS THE SCREEN'S OWN. The conditions join their last two sentences
 * with a colon. A screen does not (`VOICE.md`: a colon only before a list or
 * an example), so the line ends the first with a full stop. Every word is
 * theirs.
 *
 * Not after the Alpha, and not on an appliance, which has no Alpha.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { tenantGet, memberList, auth } = vi.hoisted(() => ({
  tenantGet: vi.fn(),
  memberList: vi.fn(),
  auth: {
    user: { id: 'user-owner', email: 'owner@acme.nl', name: 'Owner', role: 'owner' },
    tenantId: 'acme',
  },
}));

vi.mock('../services/mapping-service', () => ({
  tenantApi: { get: tenantGet, update: vi.fn(), setNotifications: vi.fn(), setContact: vi.fn() },
  memberApi: { list: memberList, invite: vi.fn(), updateRole: vi.fn(), remove: vi.fn(), resend: vi.fn() },
}));
vi.mock('../services/address-change-service', () => ({
  fetchAddressChanges: vi.fn(async () => ({ rows: [], door: 'api', file: null })),
}));
vi.mock('../services/operating-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/operating-service.ts')>()),
  fetchPeople: vi.fn(async () => ({ people: [], unassigned: [] })),
}));
vi.mock('../components/CloseOrganisation.tsx', () => ({ default: () => null }));
vi.mock('../stores/auth-store', () => ({ useAuthStore: () => auth }));
const edition = vi.hoisted(() => ({ selfhost: false }));
vi.mock('../services/edition.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/edition.ts')>()),
  isSelfHost: () => edition.selfhost,
}));

import Tenants from './Tenants.tsx';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';

const REPO = join(__dirname, '..', '..', '..', '..');
/** A legal text as one line of plain words: no Markdown line breaks, no emphasis marks. */
const conditions = (file: string) =>
  readFileSync(join(REPO, 'site', 'legal', file), 'utf8').replace(/\*/g, '').replace(/\s+/g, ' ');
const CONDITIONS = { en: conditions('alpha.md'), nl: conditions('alpha.nl.md') } as const;

const draw = (locale: 'en' | 'nl') => {
  if (locale === 'nl') window.localStorage.setItem('ownpace.locale', 'nl');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <LocaleProvider>
        <Tenants />
      </LocaleProvider>
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  edition.selfhost = false;
  tenantGet.mockResolvedValue({ id: 'acme', name: 'Acme BV', slug: 'acme-bv', createdAt: '2026-07-01T10:00:00.000Z' });
  memberList.mockResolvedValue([
    { id: 'm-1', tenantId: 'acme', userId: 'user-owner', email: 'owner@acme.nl', role: 'owner', status: 'active', invitedAt: null, joinedAt: '2026-07-01T10:00:00.000Z' },
  ]);
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  window.localStorage.removeItem('ownpace.locale');
});

describe.each(['en', 'nl'] as const)('the form that invites somebody, during the Alpha, in %s', (locale) => {
  const HEADING = { en: 'Invite someone', nl: 'Iemand uitnodigen' } as const;
  const BOX = { en: 'Email address', nl: 'E-mailadres' } as const;

  it('says what the conditions ask, above its boxes', async () => {
    vi.stubEnv('VITE_OWNPACE_STAGE', 'alpha');
    draw(locale);
    const heading = await screen.findByRole('heading', { name: HEADING[locale] });
    const note = screen.getByRole('note');
    expect(note.textContent).toBe(STRINGS[locale]['tenants.invite.alpha']);
    // Under the heading and above the box that takes the address: read before anything is typed.
    const box = screen.getByLabelText(BOX[locale]);
    expect(heading.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(note.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    // It says, and blocks nothing.
    expect(box).toBeEnabled();
  });

  it('says it in the words of the conditions themselves, with a full stop where they have a colon', () => {
    const line = STRINGS[locale]['tenants.invite.alpha'];
    // The one mark that differs, put back as the conditions write it.
    const SCREEN = { en: 'the person it is for. Once every account', nl: 'voor wie de migratie is. Zodra elk account' } as const;
    const THEIRS = { en: 'the person it is for: once every account', nl: 'voor wie de migratie is: zodra elk account' } as const;
    expect(line.split(SCREEN[locale]), 'the line no longer has the one full stop of its own').toHaveLength(2);
    const asWritten = line.replace(SCREEN[locale], THEIRS[locale]);
    expect(CONDITIONS[locale], `section 8 of the Alpha's conditions no longer says: ${asWritten}`).toContain(asWritten);
    // And no colon joins two sentences on the screen.
    expect(line).not.toContain(':');
  });

  it('says nothing of it once the Alpha is over', async () => {
    vi.stubEnv('VITE_OWNPACE_STAGE', 'beta');
    draw(locale);
    await screen.findByRole('heading', { name: HEADING[locale] });
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.queryByText(STRINGS[locale]['tenants.invite.alpha'])).toBeNull();
  });

  it('says nothing of it on an appliance, which has no Alpha', async () => {
    vi.stubEnv('VITE_OWNPACE_STAGE', 'alpha');
    edition.selfhost = true;
    draw(locale);
    await screen.findByRole('heading', { name: HEADING[locale] });
    expect(screen.queryByText(STRINGS[locale]['tenants.invite.alpha'])).toBeNull();
  });
});
