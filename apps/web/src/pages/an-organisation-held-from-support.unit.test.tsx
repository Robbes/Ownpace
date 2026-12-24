// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE ORGANISATION, HELD FROM ITS SUPPORT PAGE (workplan 0143 T2d).
 *
 * The API decides who may hold it, whether it is open and whether it is held
 * already (`a-hold-on-one-organisation.unit.test.ts` in apps/api). What an
 * operator using this screen could get wrong is what this asserts:
 *
 *  1. **What it is now**: not held; or held, since when, and exactly what its
 *     members read, ours included when nothing was typed.
 *  2. **One press holds it**, with what was typed, trimmed, or with no sentence
 *     at all; and one press lifts it. Neither is armed: a lift undoes a hold.
 *  3. **A refusal is the API's own sentence**, and the page then shows how it
 *     stands, without losing what was typed.
 *  4. **Only while it is open.** One held when it was closed keeps its lift.
 *  5. **It says what a hold does not stop**, because an operator who holds
 *     somebody's data has to know what may still touch it.
 *  6. **It is seen without being looked for**: a line at the top of its page,
 *     and a badge beside its name in the list.
 *  7. **What was typed for one organisation is never offered for the next.**
 *
 * English only, as every operator screen (ADR-0013, amended 2026-10-11).
 */

import type React from 'react';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, AxiosHeaders } from 'axios';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HOLD_MESSAGE_MAX } from '@openmig/shared';
import { SupportTenantDetail, SupportTenants } from './Support.tsx';
import {
  getSupportTenant,
  getSupportPlatform,
  holdSupportTenant,
  liftSupportTenantHold,
  listSupportTenants,
  type SupportTenant,
} from '../services/support.ts';
import { organisationHoldKey } from '../services/organisation-hold.ts';
import { OPERATOR_STRINGS } from '../i18n/operator-strings.ts';
import { STRINGS } from '../i18n/strings.ts';
import { formatDateTime } from '../i18n/datetime.ts';

vi.mock('../services/support.ts', () => ({
  listSupportTenants: vi.fn(),
  getSupportTenant: vi.fn(),
  getSupportMigration: vi.fn(),
  searchSupportPeople: vi.fn(),
  recordPersonOpened: vi.fn(),
  getSupportPlatform: vi.fn(),
  listRetainedInvoices: vi.fn(),
  readSupportLog: vi.fn(),
  closeSupportTenant: vi.fn(),
  reopenSupportTenant: vi.fn(),
  setSupportTestMarker: vi.fn(),
  clearSupportTestMarker: vi.fn(),
  holdSupportTenant: vi.fn(),
  liftSupportTenantHold: vi.fn(),
}));

const S = OPERATOR_STRINGS;
const fill = (text: string, vars: Record<string, string | number>) =>
  Object.entries(vars).reduce((out, [k, v]) => out.split(`{${k}}`).join(String(v)), text);

const SINCE = '2026-12-24T03:28:00.123Z';
const ORG: SupportTenant = {
  tenant_id: '0143d203-0000-0000-0000-000000000001',
  tenant_name: 'Proefjes BV',
  tenant_status: 'active',
  joined_at: '2026-11-01T09:00:00.000Z',
  migration_count: '1',
  failing_domain_count: '0',
  pending_decision_count: '0',
  connection_count: '2',
  member_count: '1',
  last_pass_at: null,
  closed_at: null,
  purge_after: null,
  held_since: null,
  hold_message: null,
};
const SENTENCE = 'Your calendar was read wrongly.\nWe are repairing it.';
const HELD: SupportTenant = { ...ORG, held_since: SINCE, hold_message: SENTENCE };

/** An axios-shaped refusal, the way the real apiClient delivers one. */
const refusal = (status: number, data: unknown): AxiosError => {
  const err = new AxiosError(`Request failed with status code ${status}`);
  err.response = { status, statusText: 'Conflict', headers: {}, config: { headers: new AxiosHeaders() }, data };
  return err;
};

/** What the API holds now: read at each request, so a press that changes it is read back. */
let now: SupportTenant;

const mountDetail = (tenant: SupportTenant) => {
  now = tenant;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/support/tenants/${tenant.tenant_id}`]}>
        <Routes>
          <Route path="/support/tenants/:tenantId" element={<SupportTenantDetail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
};

const section = async () => within(await screen.findByRole('region', { name: S['support.ownHold.title'] }));
const theButton = (here: Awaited<ReturnType<typeof section>>) => here.queryByRole('button', { name: S['support.ownHold.start'] });
const theLift = (here: Awaited<ReturnType<typeof section>>) => here.queryByRole('button', { name: S['support.ownHold.end'] });
const reads = () => vi.mocked(getSupportTenant).mock.calls.length;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSupportPlatform).mockResolvedValue({
    ready: { status: 'ok', database: 'up', signIn: 'up' },
    statusPage: { state: 'off' },
  });
  vi.mocked(getSupportTenant).mockImplementation(async () => ({
    tenant: now,
    connections: [],
    migrations: [],
    invoices: [],
    members: [],
  }));
  vi.mocked(holdSupportTenant).mockImplementation(async (_id, message) => {
    now = { ...now, held_since: SINCE, hold_message: message ?? null };
  });
  vi.mocked(liftSupportTenantHold).mockImplementation(async () => {
    now = { ...now, held_since: null, hold_message: null };
  });
});

describe('what it is now', () => {
  it('not held: says so, and offers the hold with room for a sentence', async () => {
    mountDetail(ORG);
    const here = await section();
    expect(here.getByText(S['support.ownHold.off'])).toBeInTheDocument();
    const field = here.getByRole('textbox', { name: S['support.ownHold.message'] });
    expect(field).toHaveValue('');
    expect(field).toHaveAttribute('maxlength', String(HOLD_MESSAGE_MAX));
    expect(field).toHaveAccessibleDescription(S['support.ownHold.message.hint']);
    expect(theButton(here)).toBeEnabled();
    expect(theLift(here)).toBeNull();
    expect(document.querySelector('[data-held-line]')).toBeNull();
  });

  it('held: since when, and exactly what its members read, with nothing left to type', async () => {
    mountDetail(HELD);
    const here = await section();
    expect(here.getByText(fill(S['support.ownHold.on'], { since: formatDateTime(SINCE, 'en') }))).toBeInTheDocument();
    // Word for word, the line break too.
    expect(document.querySelector('[data-hold-message]')?.textContent).toBe(SENTENCE);
    expect(theLift(here)).toBeEnabled();
    expect(theButton(here)).toBeNull();
    expect(here.queryByRole('textbox')).toBeNull();
  });

  it('held without a sentence: shows ours, and says that it is ours', async () => {
    mountDetail({ ...HELD, hold_message: null });
    await section();
    const shown = document.querySelector('[data-hold-message]')?.textContent;
    expect(shown).toBe(fill(S['support.ownHold.reads.ours'], { sentence: STRINGS.en['pause.organisation.default'] }));
    expect(shown).toContain(STRINGS.en['pause.organisation.default']);
  });
});

describe('one press', () => {
  it('holds it with what was typed, trimmed, and shows it held once it is read back', async () => {
    const client = mountDetail(ORG);
    // The members' own line on this operator's pages, if it is their organisation too.
    client.setQueryData(organisationHoldKey(ORG.tenant_id), { held: false });
    const here = await section();
    fireEvent.change(here.getByRole('textbox'), { target: { value: `  ${SENTENCE}  ` } });
    fireEvent.click(theButton(here)!);

    expect(await here.findByRole('status')).toHaveTextContent(S['support.ownHold.done']);
    expect(holdSupportTenant).toHaveBeenCalledExactlyOnceWith(ORG.tenant_id, SENTENCE);
    await waitFor(() => expect(theLift(here)).toBeEnabled());
    expect(document.querySelector('[data-hold-message]')?.textContent).toBe(SENTENCE);
    expect(document.querySelector('[data-held-line]')).not.toBeNull();
    expect(client.getQueryState(organisationHoldKey(ORG.tenant_id))?.isInvalidated).toBe(true);
  });

  it.each([
    ['nothing was typed', ''],
    ['only spaces were', '   '],
  ])('holds it with no sentence at all when %s', async (_what, typed) => {
    mountDetail(ORG);
    const here = await section();
    fireEvent.change(here.getByRole('textbox'), { target: { value: typed } });
    fireEvent.click(theButton(here)!);
    await here.findByRole('status');
    expect(holdSupportTenant).toHaveBeenCalledExactlyOnceWith(ORG.tenant_id, undefined);
  });

  it('lifts it, and offers the hold again with an empty field', async () => {
    mountDetail(HELD);
    const here = await section();
    fireEvent.click(theLift(here)!);
    expect(await here.findByRole('status')).toHaveTextContent(S['support.ownHold.lifted']);
    expect(liftSupportTenantHold).toHaveBeenCalledExactlyOnceWith(ORG.tenant_id);
    await waitFor(() => expect(theButton(here)).toBeEnabled());
    expect(here.getByRole('textbox')).toHaveValue('');
    expect(document.querySelector('[data-held-line]')).toBeNull();
  });

  it('the field does not keep what was said the last time', async () => {
    mountDetail(ORG);
    const here = await section();
    fireEvent.change(here.getByRole('textbox'), { target: { value: SENTENCE } });
    fireEvent.click(theButton(here)!);
    await waitFor(() => expect(theLift(here)).toBeEnabled());
    fireEvent.click(theLift(here)!);
    await waitFor(() => expect(theButton(here)).toBeEnabled());
    expect(here.getByRole('textbox')).toHaveValue('');
  });

  it('is one press: while it is asked, neither it nor the sentence can be changed', async () => {
    let answer: () => void = () => {};
    vi.mocked(holdSupportTenant).mockImplementation(() => new Promise<void>((done) => { answer = done; }));
    mountDetail(ORG);
    const here = await section();
    fireEvent.click(theButton(here)!);
    await waitFor(() => expect(theButton(here)).toBeDisabled());
    expect(here.getByRole('textbox')).toBeDisabled();
    fireEvent.click(theButton(here)!);
    expect(holdSupportTenant).toHaveBeenCalledTimes(1);
    answer();
    await here.findByRole('status');
  });

  it('what it said goes with the next press', async () => {
    mountDetail(ORG);
    const here = await section();
    fireEvent.click(theButton(here)!);
    await waitFor(() => expect(theLift(here)).toBeEnabled());
    expect(here.getByRole('status')).toHaveTextContent(S['support.ownHold.done']);
    vi.mocked(liftSupportTenantHold).mockRejectedValue(refusal(404, { error: 'hold_not_found', message: 'No hold is open on it.' }));
    fireEvent.click(theLift(here)!);
    await here.findByRole('alert');
    expect(here.queryByRole('status')).toBeNull();
  });
});

describe('a refusal', () => {
  it('held already, by somebody else: the API’s sentence, theirs shown, and what was typed kept', async () => {
    const already = 'It is held already, and what its members read stands. Lift that hold first to say something else.';
    vi.mocked(holdSupportTenant).mockImplementation(async () => {
      now = { ...now, held_since: SINCE, hold_message: 'Said by a colleague.' };
      throw refusal(409, { error: 'already_held', message: already, since: SINCE });
    });
    mountDetail(ORG);
    const here = await section();
    fireEvent.change(here.getByRole('textbox'), { target: { value: 'Mine.' } });
    fireEvent.click(theButton(here)!);

    expect(await here.findByRole('alert')).toHaveTextContent(fill(S['support.ownHold.failed'], { message: already }));
    expect(here.queryByRole('status')).toBeNull();
    expect(document.querySelector('[data-hold-message]')?.textContent).toBe('Said by a colleague.');

    // Lifted, the field still has it: nothing has to be typed again.
    fireEvent.click(theLift(here)!);
    await waitFor(() => expect(here.getByRole('textbox')).toHaveValue('Mine.'));
    expect(here.queryByRole('alert')).toBeNull();
  });

  it('no hold open any more: the API’s sentence, and the page no longer says it is held', async () => {
    vi.mocked(liftSupportTenantHold).mockImplementation(async () => {
      now = { ...now, held_since: null, hold_message: null };
      throw refusal(404, { error: 'hold_not_found', message: 'No hold is open on it.' });
    });
    mountDetail(HELD);
    const here = await section();
    fireEvent.click(theLift(here)!);
    expect(await here.findByRole('alert')).toHaveTextContent(
      fill(S['support.ownHold.unfailed'], { message: 'No hold is open on it.' }),
    );
    expect(theButton(here)).toBeEnabled();
    expect(document.querySelector('[data-held-line]')).toBeNull();
  });
});

describe('only while it is open', () => {
  it.each(['closed', 'deleting'])('%s and not held: says there is nothing to hold, and offers nothing', async (status) => {
    mountDetail({ ...ORG, tenant_status: status });
    const here = await section();
    expect(here.getByText(S['support.ownHold.notOpen'])).toBeInTheDocument();
    expect(here.queryByRole('textbox')).toBeNull();
    expect(theButton(here)).toBeNull();
    expect(theLift(here)).toBeNull();
  });

  it('closed while it was held: the lift is still offered, and why it matters is said', async () => {
    mountDetail({ ...HELD, tenant_status: 'closed' });
    const here = await section();
    expect(here.getByText(S['support.ownHold.notOpenHeld'])).toBeInTheDocument();
    expect(theLift(here)).toBeEnabled();
  });
});

describe('what a hold does not stop', () => {
  it('is said on the card: what runs on, for how long, and who is not told', async () => {
    mountDetail(ORG);
    const here = await section();
    expect(here.getByText(S['support.ownHold.intro'], { exact: false })).toBeInTheDocument();
    const fold = here.getByText(S['support.ownHold.what'], { exact: false });
    for (const said of [
      /finishes the item it is on, stops, and keeps what it copied/,
      /a removal that was asked for before it is still done/,
      /within the hour, as a rule/,
      /Links keep working/,
      /No mail is sent/,
      /a lift has nothing to put back/,
    ]) {
      expect(fold).toHaveTextContent(said);
    }
  });
});

describe('seen without being looked for', () => {
  it('first on its page, above everything that would otherwise read as broken', async () => {
    mountDetail(HELD);
    await section();
    const line = document.querySelector('[data-held-line]')!;
    expect(line).toHaveTextContent(fill(S['support.ownHold.line'], { since: formatDateTime(SINCE, 'en') }));
    const connections = screen.getByRole('heading', { name: new RegExp(S['support.connections']) });
    expect(line.compareDocumentPosition(connections) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('beside its name in the list, and beside nobody else’s', async () => {
    vi.mocked(listSupportTenants).mockResolvedValue({
      tenants: [HELD, { ...ORG, tenant_id: '0143d203-0000-0000-0000-000000000002', tenant_name: 'Ander BV' }],
      next: null,
    });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <SupportTenants />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const link = await screen.findByRole('link', { name: 'Proefjes BV' });
    expect(link.parentElement!.querySelector('[data-held-badge]')).toHaveTextContent(S['support.ownHold.badge']);
    expect(screen.getByRole('link', { name: 'Ander BV' }).parentElement!.querySelector('[data-held-badge]')).toBeNull();
  });
});

describe('from one organisation to the next', () => {
  it('what was typed for one is not in the other’s field', async () => {
    const OTHER: SupportTenant = { ...ORG, tenant_id: '0143d203-0000-0000-0000-000000000002', tenant_name: 'Ander BV' };
    vi.mocked(getSupportTenant).mockImplementation(async (id: string) => ({
      tenant: id === OTHER.tenant_id ? OTHER : ORG,
      connections: [],
      migrations: [],
      invoices: [],
      members: [],
    }));
    const Go: React.FC = () => {
      const navigate = useNavigate();
      return [OTHER, ORG].map((to) => (
        <button key={to.tenant_id} type="button" onClick={() => navigate(`/support/tenants/${to.tenant_id}`)}>
          to {to.tenant_name}
        </button>
      ));
    };
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={[`/support/tenants/${ORG.tenant_id}`]}>
          <Go />
          <Routes>
            <Route path="/support/tenants/:tenantId" element={<SupportTenantDetail />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByRole('heading', { name: /Proefjes BV/ });
    fireEvent.click(screen.getByRole('button', { name: 'to Ander BV' }));
    await screen.findByRole('heading', { name: /Ander BV/ });
    fireEvent.change((await section()).getByRole('textbox', { name: S['support.ownHold.message'] }), {
      target: { value: 'About Ander alone.' },
    });
    // Back to the first, which comes from the cache into the same page.
    fireEvent.click(screen.getByRole('button', { name: 'to Proefjes BV' }));
    await screen.findByRole('heading', { name: /Proefjes BV/ });
    expect((await section()).getByRole('textbox', { name: S['support.ownHold.message'] })).toHaveValue('');
    expect(reads()).toBeGreaterThanOrEqual(2);
  });
});
