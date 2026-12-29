// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Picking a tier on the Billing page (workplan 0157 T6; ADR-0014, *Amendment
 * 2026-10-04, evening*).
 *
 * What a person meets: every tier above the one this month bills, with its
 * monthly, its room and its pace; a pick sent only after the money is said
 * once more, by the order button terms §6 promises; a lower pick that counts
 * from the next month, said with its day, and the tier picked now offered
 * again to keep it; and during the alpha the tiers with no button.
 */

import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, type AxiosResponse } from 'axios';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import TierPick from './TierPick.tsx';
import { billingApi, type PickOffer, type PickTier } from '../services/billing-service.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';

vi.mock('../services/billing-service.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/billing-service.ts')>()),
  billingApi: { getPick: vi.fn(), pickTier: vi.fn(), getWithdrawal: vi.fn() },
}));

const getPick = vi.mocked(billingApi.getPick);
const pickTier = vi.mocked(billingApi.pickTier);
const getWithdrawal = vi.mocked(billingApi.getWithdrawal);
/** Whether a yes now asks to begin (0111 slice 7e): no, unless a test says so. */
const WINDOW = {
  open: false,
  reason: 'nothing_paid' as const,
  since: null,
  until: null,
  tier: null,
  name: null,
  confirmTo: null,
  yesAsksToBegin: false,
};

const FREE: PickTier = { id: 'free', name: 'Free', paths: 12, dataGb: 150, monthlyEur: 0, annualEur: 0 };
const SMALL: PickTier = { id: 'small', name: 'Small', paths: 24, dataGb: 500, monthlyEur: 5, annualEur: 30 };
const MEDIUM: PickTier = { id: 'medium', name: 'Medium', paths: 60, dataGb: 1536, monthlyEur: 12, annualEur: 72 };
const LARGE: PickTier = { id: 'large', name: 'Large', paths: 120, dataGb: 6144, monthlyEur: 40, annualEur: 240 };

const NEXT_FROM = '2026-11-01T00:00:00.000Z';

/** On Free, nothing picked: every paid tier offered. */
const ON_FREE: PickOffer = {
  holds: true,
  billed: FREE,
  picked: { now: null, next: null, nextFrom: NEXT_FROM },
  raise: [SMALL, MEDIUM, LARGE],
  lower: [],
};

/** Small picked: this month bills Small; Free to lower to. */
const PICKED_SMALL: PickOffer = {
  holds: true,
  billed: SMALL,
  picked: { now: SMALL, next: SMALL, nextFrom: NEXT_FROM },
  raise: [MEDIUM, LARGE],
  lower: [FREE],
};

/** Small picked, then dropped this month: Small offered again, to keep it. */
const DROPPED: PickOffer = {
  holds: true,
  billed: SMALL,
  picked: { now: SMALL, next: null, nextFrom: NEXT_FROM },
  raise: [SMALL, MEDIUM, LARGE],
  lower: [],
};

function renderCard(locale: 'en' | 'nl' = 'en') {
  localStorage.setItem('ownpace.locale', locale);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/billing']}>
        <LocaleProvider>
          <TierPick />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** A 409 as axios hands it over: the server's code, its sentence, and what is offered now. */
function refused(body: Record<string, unknown>): AxiosError {
  return new AxiosError('Request failed with status code 409', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 409,
    statusText: 'Conflict',
    headers: {},
    config: {},
    data: body,
  } as AxiosResponse);
}

beforeEach(() => {
  getPick.mockReset();
  pickTier.mockReset();
  getWithdrawal.mockReset();
  getWithdrawal.mockResolvedValue(WINDOW);
  localStorage.clear();
});

describe('the tiers offered', () => {
  it('lists every tier above the one this month bills, with its monthly and its room, and the pace once', async () => {
    getPick.mockResolvedValue(ON_FREE);
    renderCard();
    expect(await screen.findByRole('heading', { name: 'Pick a plan' })).toBeVisible();
    expect(screen.getByText(/Your plan follows what you use/)).toBeVisible();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    const small = within(items[0]!);
    expect(small.getByText('Small')).toBeVisible();
    expect(small.getByText(/€5\.00 a month/)).toBeVisible();
    expect(small.getByText('24 migrations at the same time, up to 500 GB.')).toBeVisible();
    expect(within(items[2]!).getByText('120 migrations at the same time, up to 6 TB.')).toBeVisible();
    // Every paid tier runs at the same pace: said once, above the list.
    expect(screen.getAllByText(/Every plan here copies pass after pass until the first migration is done/)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Pick Small' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Lower to|Drop the pick/ })).toBeNull();
  });

  it('says the highest tier when there is none above it: Large, since the owner’s decision of 2026-11-24', async () => {
    getPick.mockResolvedValue({ ...ON_FREE, billed: LARGE, raise: [] });
    renderCard();
    expect(await screen.findByText('Large is the highest plan. For more, talk to us.')).toBeVisible();
    expect(screen.queryByRole('listitem')).toBeNull();
  });

  it('offers no button during the alpha, and says why', async () => {
    getPick.mockResolvedValue({ ...ON_FREE, holds: false });
    renderCard();
    expect(await screen.findByText(/During the Alpha every plan is free/)).toBeVisible();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByRole('button')).toBeNull();
  });

  // It said *whatever its pace, concurrency or data* while an organisation may
  // have so many migrations and no more (`GET /api/limits`), on every tier.
  // Then it said the limits are the same on every tier, above a list that
  // gives each tier its own (2026-12-23).
  it.each([
    [
      'en',
      'The limits below count from when it ends. Until then the Alpha has its own: you see them before you start a migration.',
    ],
    ['nl', 'De limieten hieronder gelden pas daarna. Nu gelden die van de Alpha: u ziet ze voordat u een migratie start.'],
  ] as const)('%s: promises no concurrency during the alpha, and says there are limits', async (locale, line) => {
    getPick.mockResolvedValue({ ...ON_FREE, holds: false });
    renderCard(locale);
    const said = await screen.findByText(new RegExp(line));
    expect(said.textContent).not.toMatch(/concurrency|gelijktijdig/i);
    // The limits it speaks of are there, one tier's unlike the next.
    expect(screen.getAllByRole('listitem').map((li) => li.textContent).join(' ')).toMatch(/24 migrati.*120 migrati/);
  });
});

describe('a pick', () => {
  it('asks once more with the money said, under the tier pressed, and sends it only by the order button', async () => {
    getPick.mockResolvedValue(ON_FREE);
    pickTier.mockResolvedValue({ ...PICKED_SMALL, from: 'now' });
    renderCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Pick Small' }));
    const dialog = screen.getByRole('alertdialog');
    // Where the press was, with the focus on the question, never on the order button.
    expect(screen.getAllByRole('listitem')[0]).toContainElement(dialog);
    expect(dialog).toHaveFocus();
    expect(
      within(dialog).getByText(
        'From today, each month in which a migration runs bills at least Small, €5.00 a month, until you lower it. Lowering counts from the next month.',
      ),
    ).toBeVisible();
    expect(pickTier).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Order with obligation to pay' }));
    await waitFor(() => expect(pickTier).toHaveBeenCalledWith({ tierId: 'small', priceEur: 5 }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      "Done. You now have Small's pace and data room. Each month in which a migration runs bills at least Small.",
    );
    expect(screen.getByText('You picked Small. A month in which a migration runs bills at least Small, until you lower it.')).toBeVisible();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  // THE PRICE INCLUDES VAT, SAID AT THE ORDER BUTTON (workplan 0189, small
  // finding q; terms section 6: "Prices include VAT. What you see is what you pay.").
  it('says at the order button that the price includes VAT, in both languages (0189, small finding q)', async () => {
    getPick.mockResolvedValue(ON_FREE);
    const en = renderCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Pick Small' }));
    expect(within(screen.getByRole('alertdialog')).getByText('The price includes VAT.')).toBeVisible();
    en.unmount();
    renderCard('nl');
    fireEvent.click(await screen.findByRole('button', { name: 'Kies Klein' }));
    expect(within(screen.getByRole('alertdialog')).getByText('De prijs is inclusief btw.')).toBeVisible();
  });

  it('sends nothing on Not now', async () => {
    getPick.mockResolvedValue(ON_FREE);
    renderCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Pick Medium' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(pickTier).not.toHaveBeenCalled();
  });

  it('shows what is offered now when the offer changed in between', async () => {
    getPick.mockResolvedValue(ON_FREE);
    pickTier.mockRejectedValue(refused({ error: 'offer_changed', message: 'changed', pick: PICKED_SMALL }));
    renderCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Pick Small' }));
    fireEvent.click(screen.getByRole('button', { name: 'Order with obligation to pay' }));
    expect(await screen.findByText(/What may be picked has changed since this page was shown/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Pick Small' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Pick Medium' })).toBeVisible();
  });

  it.each(['en', 'nl'] as const)(
    'refused for want of invoice details, says so in the page’s language and links to them (0111 decision 14): %s',
    async (locale) => {
      const words = STRINGS[locale];
      getPick.mockResolvedValue(ON_FREE);
      pickTier.mockRejectedValue(
        refused({ error: 'invoice_details_first', message: 'Your invoice details come first: …' }),
      );
      renderCard(locale);
      // The plan by its name in the page's language: Klein in Dutch (the owner, 2026-11-24).
      fireEvent.click(
        await screen.findByRole('button', {
          name: words['billing.pick.button'].replace('{tier}', locale === 'nl' ? 'Klein' : 'Small'),
        }),
      );
      fireEvent.click(screen.getByRole('button', { name: words['billing.order.button'] }));
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(words['billing.detailsFirst']);
      expect(within(alert).getByRole('link', { name: words['billing.detailsFirst.link'] })).toHaveAttribute(
        'href',
        '/billing#invoice-details',
      );
    },
  );
});

describe('lowering the pick', () => {
  it('counts from the next month, said with its day, and orders nothing', async () => {
    getPick.mockResolvedValue(PICKED_SMALL);
    pickTier.mockResolvedValue({ ...DROPPED, from: 'next_month' });
    renderCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Drop the pick' }));
    const dialog = screen.getByRole('alertdialog');
    expect(
      within(dialog).getByText(
        'From November 1, 2026, what you use decides your plan again. Until then your pick is Small.',
      ),
    ).toBeVisible();
    expect(within(dialog).queryByRole('button', { name: 'Order with obligation to pay' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lower the pick' }));
    await waitFor(() => expect(pickTier).toHaveBeenCalledWith({ tierId: 'free', priceEur: 0 }));
    expect(await screen.findByRole('status')).toHaveTextContent('Done: your pick changes on November 1, 2026.');
    expect(screen.getByText('This month your pick is still Small.')).toBeVisible();
    expect(screen.getByText('From November 1, 2026, what you use decides your plan again.')).toBeVisible();
    expect(screen.queryByText(/until you lower it/)).toBeNull();
  });

  it('says beside the order button that ordering asks us to begin, and sends that it was said', async () => {
    getWithdrawal.mockResolvedValue({ ...WINDOW, yesAsksToBegin: true });
    getPick.mockResolvedValue(ON_FREE);
    pickTier.mockResolvedValue({ ...PICKED_SMALL, from: 'now' });
    renderCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Pick Small' }));
    const dialog = screen.getByRole('alertdialog');
    expect(await within(dialog).findByText(/By ordering, you ask us to begin at once/)).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Order with obligation to pay' }));
    await waitFor(() => expect(pickTier).toHaveBeenCalledWith({ tierId: 'small', priceEur: 5, beginNow: true }));
  });

  it('asks nothing to begin when a pick is kept: it orders nothing new', async () => {
    getWithdrawal.mockResolvedValue({ ...WINDOW, open: true, yesAsksToBegin: true });
    getPick.mockResolvedValue(DROPPED);
    pickTier.mockResolvedValue({ ...PICKED_SMALL, from: 'now' });
    renderCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Keep Small' }));
    await waitFor(() => expect(getWithdrawal).toHaveBeenCalled());
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).queryByText(/By ordering, you ask us to begin/)).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Order with obligation to pay' }));
    await waitFor(() => expect(pickTier).toHaveBeenCalledWith({ tierId: 'small', priceEur: 5 }));
  });

  it('offers the tier picked now again while a lower pick waits, to keep it, by the order button', async () => {
    getPick.mockResolvedValue(DROPPED);
    renderCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Keep Small' }));
    const dialog = screen.getByRole('alertdialog');
    expect(
      within(dialog).getByText('Small stays your pick. Each month in which a migration runs bills at least that, €5.00 a month, until you lower it.'),
    ).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Order with obligation to pay' })).toBeVisible();
  });

  it('names a lower paid tier by name', async () => {
    getPick.mockResolvedValue({
      ...PICKED_SMALL,
      billed: LARGE,
      picked: { now: LARGE, next: LARGE, nextFrom: NEXT_FROM },
      raise: [],
      lower: [FREE, SMALL, MEDIUM],
    });
    renderCard();
    const buttons = (await screen.findAllByRole('button', { name: /Lower to|Drop the pick/ })).map((b) => b.textContent);
    expect(buttons).toEqual(['Lower to Medium', 'Lower to Small', 'Drop the pick']);
  });
});

/**
 * A CHOSEN PLAN IN A MONTH IN WHICH NOTHING RUNS (the owner, 2026-12-29). It
 * rests, so the month bills Free while the plan chosen is Medium. The card
 * offers from the plan chosen, and a year keeps it billing.
 */
describe('a pick that rests, and one a year keeps', () => {
  const RESTS: PickOffer = {
    holds: true,
    billed: FREE,
    picked: { now: LARGE, next: LARGE, nextFrom: NEXT_FROM },
    raise: [],
    lower: [FREE, SMALL, MEDIUM],
  };

  it('names the plan chosen as the highest, not the one this month bills', async () => {
    getPick.mockResolvedValue(RESTS);
    renderCard();
    expect(await screen.findByText('Large is the highest plan. For more, talk to us.')).toBeVisible();
    expect(screen.queryByText(/Free is the highest plan/)).toBeNull();
  });

  it('says through which month a year keeps the pick billing, in both languages', async () => {
    const kept: PickOffer = {
      ...PICKED_SMALL,
      picked: { ...PICKED_SMALL.picked, forAYear: { id: 'small', name: 'Small', to: '2027-09' } },
    };
    getPick.mockResolvedValue(kept);
    const en = renderCard();
    expect(
      await screen.findByText(
        'Your year runs through September 2027. Until then you pay at least Small, also in a month in which no migration runs.',
      ),
    ).toBeVisible();
    en.unmount();
    renderCard('nl');
    expect(
      await screen.findByText(
        'Uw jaar loopt tot en met september 2027. Tot die tijd betaalt u als basis Klein, ook in een maand waarin geen migratie loopt.',
      ),
    ).toBeVisible();
  });

  it('says nothing of a year where there is none', async () => {
    getPick.mockResolvedValue(PICKED_SMALL);
    renderCard();
    await screen.findByText(/^You picked Small\./);
    expect(screen.queryByText(/Your year runs/)).toBeNull();
  });

  it('asks in Dutch with the money, and the months it is for', async () => {
    getPick.mockResolvedValue(ON_FREE);
    renderCard('nl');
    fireEvent.click(await screen.findByRole('button', { name: 'Kies Middel' }));
    expect(within(screen.getByRole('alertdialog')).getByText(/^Vanaf vandaag/).textContent).toMatch(
      /^Vanaf vandaag betaalt u als basis Middel, €\s?12,00 per maand, in elke maand waarin een migratie loopt\. Dat blijft zo tot u het verlaagt\. Verlagen telt vanaf de volgende maand\.$/,
    );
  });
});

describe('in Dutch', () => {
  it('names each plan by its Dutch name, Klein, Middel and Groot (the owner, 2026-11-24)', async () => {
    getPick.mockResolvedValue(ON_FREE);
    renderCard('nl');
    const items = await screen.findAllByRole('listitem');
    expect(items.map((item) => item.querySelector('.font-semibold')?.textContent)).toEqual(['Klein', 'Middel', 'Groot']);
    for (const name of ['Klein', 'Middel', 'Groot']) expect(screen.getByRole('button', { name: `Kies ${name}` })).toBeVisible();
    expect(screen.queryByText(/\b(Small|Medium|Large)\b/)).toBeNull();
  });

  it('says the card, the price, the order button and the day in Dutch', async () => {
    getPick.mockResolvedValue(PICKED_SMALL);
    renderCard('nl');
    expect(await screen.findByRole('heading', { name: STRINGS.nl['billing.pick.title'] })).toBeVisible();
    expect(screen.getByText('U hebt Klein gekozen. Als basis betaalt u Klein in elke maand waarin een migratie loopt, tot u het verlaagt. Gebruikt u meer, dan betaalt u het pakket dat daarbij hoort.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Kies Middel' }));
    expect(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Bestelling met betalingsverplichting' }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Nu niet' }));
    fireEvent.click(screen.getByRole('button', { name: 'Keuze laten vervallen' }));
    expect(within(screen.getByRole('alertdialog')).getByText(/^Vanaf 1 november 2026 bepaalt uw gebruik weer uw pakket/)).toBeVisible();
  });
});
