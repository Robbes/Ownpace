// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LINK MADE AFTER TELLING THEM, WITH A MESSAGE TO SEND (workplan 0176 §12,
 * T8; §7, T3; the owner, 2026-11-26).
 *
 * The person's first screen asks whether the sender told them about the link
 * themselves. Step A put one line where the link is made; step B makes it the
 * moment it can still be acted on:
 *
 *  - **a tick before the button**: *I have told Anna that a link is coming: by
 *    phone, or in person.* It cannot be checked; it is a prompt, and the link
 *    is not made until it is ticked;
 *  - **nothing asks who you are to them**: the owner, 2026-11-26, reversing
 *    D7 (*"Does the relationship matter and need to be registered? I would
 *    like not to..."*). No question, no list, and nothing goes with the link;
 *  - **your name, as they know you**, asked here once: only while you have
 *    given none, and saved for you before the link is made;
 *  - **your number, as they have it** (workplan 0189 T15, finding F26), asked
 *    the same way. The person's page offers it as a number to check, and the
 *    form that makes the link asked for the name alone: the number was asked
 *    on Team, where few go before their first link. Left empty, nothing is
 *    saved, and the link is made all the same;
 *  - during the Alpha, for a Google account: that the address must be on
 *    Google's list of test users first, with the tester guide's part, and
 *    that the Google step is best done together;
 *  - thirty days first, as in step A;
 *  - with the link, **a message to send**, which names what was said aloud
 *    (*This is the link I told you about*), what is copied and where to, and
 *    until when, with no greeting written for the member and no urgency
 *    (R2). The member may change it; *Copy message* copies what is in the
 *    box, the link with it;
 *  - **how the page speaks to them** (§11, T7, D8): *Dutch, with u*,
 *    *Dutch, with je*, or *English*, offered as it was chosen for this person
 *    before, else in the member's own language with *u*. It goes with the
 *    link, and the message is in it: the person's language, and *je* where
 *    the pages say *je*. With *je*, one line says the privacy text's rule for
 *    a child under 16; nobody's age is asked;
 *  - and **a sheet to print** for the person (D15 (a)): everything the link
 *    says, on its one page.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { LocaleProvider } from '../i18n/index.tsx';

const { issueMock, memberList, memberSetMine, auth } = vi.hoisted(() => ({
  issueMock: vi.fn(),
  memberList: vi.fn(),
  memberSetMine: vi.fn(),
  auth: { user: { id: 'pat', email: 'pat@example.org', name: 'Pat', role: 'owner' }, tenantId: 'acme' },
}));

vi.mock('../services/grant-link-service.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/grant-link-service.ts')>();
  return { ...actual, personLinkApi: { list: vi.fn(), issue: issueMock, revoke: vi.fn() } };
});
vi.mock('../services/mapping-service.ts', () => ({ memberApi: { list: memberList, setMine: memberSetMine } }));
vi.mock('../stores/auth-store.ts', () => ({ useAuthStore: () => auth }));
vi.mock('../services/edition.ts', () => ({ isSelfHost: () => false }));
vi.mock('../services/api.ts', () => ({ default: {}, serverMessage: () => 'a server sentence' }));
vi.mock('../services/operating-service.ts', () => ({ fetchPeople: vi.fn(), createPerson: vi.fn(), addMigrationToPerson: vi.fn() }));

import { PersonGrantLinkSection } from './MappingLinksPanel.tsx';

const IN_A_MONTH = '2026-12-26T10:00:00.000Z';
/** The one link's page lives ninety days; it asks for thirty (workplan 0176 T4, D5). */
const IN_THREE_MONTHS = '2027-02-24T10:00:00.000Z';

const member = (over: Record<string, unknown> = {}) => ({
  id: 'm-1',
  tenantId: 'acme',
  userId: 'pat',
  email: 'pat@example.org',
  role: 'owner',
  status: 'active',
  displayName: 'Pat',
  phone: null,
  ...over,
});

const ISSUED = {
  id: 'link-2',
  purpose: 'one',
  url: 'https://app.example/link/p.link-2.sekrit',
  expiresAt: IN_THREE_MONTHS,
  asksUntil: IN_A_MONTH,
  expiryDays: 30,
  distribution: '',
  copies: { domains: ['email', 'calendar'], to: ['soverin'] },
};

function renderSection(
  opts: { locale?: 'en' | 'nl'; links?: unknown[]; asksGoogle?: boolean; voice?: 'nl-u' | 'nl-je' | 'en' | null } = {},
) {
  window.localStorage.setItem('ownpace.locale', opts.locale ?? 'en');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <LocaleProvider>
        <MemoryRouter>
          <PersonGrantLinkSection
            personId="p-anna"
            personName="Anna"
            links={(opts.links ?? []) as never}
            loadFailed={false}
            asksGoogle={opts.asksGoogle ?? false}
            personVoice={opts.voice ?? null}
          />
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

const tick = () => screen.getByRole('checkbox', { name: 'I have told Anna that a link is coming: by phone, or in person.' });
const make = () => screen.getByRole('button', { name: 'Create link' });

let written: string[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  written = [];
  memberList.mockResolvedValue([member()]);
  memberSetMine.mockImplementation(async (_t: string, body: { displayName?: string; phone?: string }) => ({
    displayName: body.displayName ?? null,
    phone: body.phone ?? null,
  }));
  issueMock.mockResolvedValue(ISSUED);
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text: string) => void written.push(text) },
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('a tick before the button (§12)', () => {
  it('the link is not made until you say you told them', async () => {
    renderSection();
    await screen.findByText('Tell Anna first, by phone or in person. The page asks whether you did.');
    expect(make()).toBeDisabled();
    await userEvent.click(tick());
    expect(make()).toBeEnabled();
    await userEvent.click(make());
    await waitFor(() => expect(issueMock).toHaveBeenCalledTimes(1));
  });

  it('says under the pale button that the tick comes first, and stops once it is set (0189 T7, g)', async () => {
    renderSection();
    await screen.findByRole('checkbox', { name: /I have told Anna/ });
    expect(make()).toBeDisabled();
    expect(make()).toHaveAccessibleDescription('Tick the box above first.');
    await userEvent.click(tick());
    expect(make()).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText('Tick the box above first.')).toBeNull();
  });

  it('and the tick stands before the button', async () => {
    renderSection();
    const box = await screen.findByRole('checkbox', { name: /I have told Anna/ });
    expect(box.compareDocumentPosition(make()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('nothing asks who you are to them (D7, reversed 2026-11-26)', () => {
  it('no question and no list, in either language', async () => {
    const english = renderSection();
    await screen.findByLabelText('How does the page speak to Anna?');
    expect(screen.queryByLabelText(/Who are you to Anna/)).not.toBeInTheDocument();
    expect(screen.queryByText(/I would rather not say/)).not.toBeInTheDocument();
    english.unmount();
    renderSection({ locale: 'nl' });
    await screen.findByLabelText('Hoe spreekt de pagina Anna aan?');
    expect(screen.queryByLabelText(/Wie bent u voor Anna/)).not.toBeInTheDocument();
  });

  it('and the link is made without it', async () => {
    renderSection();
    await screen.findByLabelText('How does the page speak to Anna?');
    await userEvent.click(tick());
    await userEvent.click(make());
    await waitFor(() => expect(issueMock).toHaveBeenCalledWith('p-anna', 'one', 30, { voice: 'en' }));
  });
});

describe('your name, as they know you (§7)', () => {
  it('is asked here while you have given none, and saved for you before the link is made', async () => {
    memberList.mockResolvedValue([member({ displayName: null })]);
    renderSection();
    const name = await screen.findByLabelText('Your name, as Anna knows you');
    expect(screen.getByText('Shown on Anna’s page, so Anna can check it is you.')).toBeInTheDocument();
    await userEvent.type(name, 'Pat de Vries');
    await userEvent.click(tick());
    await userEvent.click(make());
    await waitFor(() => expect(issueMock).toHaveBeenCalled());
    expect(memberSetMine).toHaveBeenCalledWith('acme', { displayName: 'Pat de Vries' });
    expect(memberSetMine.mock.invocationCallOrder[0]!).toBeLessThan(issueMock.mock.invocationCallOrder[0]!);
  });

  it('is not asked once you have given one: that is on Team', async () => {
    renderSection();
    await screen.findByLabelText('How does the page speak to Anna?');
    expect(screen.queryByLabelText('Your name, as Anna knows you')).not.toBeInTheDocument();
  });

  it('a name refused makes no link, and says why', async () => {
    memberList.mockResolvedValue([member({ displayName: null })]);
    memberSetMine.mockRejectedValue(
      Object.assign(new Error('400'), { response: { status: 400, data: { error: 'sender_name_refused', message: 'en' } } }),
    );
    renderSection();
    await userEvent.type(await screen.findByLabelText('Your name, as Anna knows you'), 'www.bank.example');
    await userEvent.click(tick());
    await userEvent.click(make());
    expect(await screen.findByText(/That is not a name a person’s page can show/)).toBeInTheDocument();
    expect(issueMock).not.toHaveBeenCalled();
  });
});

describe('your number, as they have it (workplan 0189 T15, F26)', () => {
  const refusedWith = (error: string) =>
    Object.assign(new Error('400'), { response: { status: 400, data: { error, message: 'en' } } });

  it('is asked here while you have given none, with what it is for, and saved for you before the link is made', async () => {
    renderSection();
    const number = await screen.findByLabelText('Your phone number, as Anna has it');
    // A phone's keyboard for a number, and its own number offered.
    expect(number).toHaveAttribute('type', 'tel');
    expect(number).toHaveAttribute('autocomplete', 'tel');
    const hint = screen.getByText('Shown on Anna’s page, so Anna can call you to check.');
    expect(number.getAttribute('aria-describedby')).toBe(hint.id);
    await userEvent.type(number, '020 000 0000');
    await userEvent.click(tick());
    await userEvent.click(make());
    await waitFor(() => expect(issueMock).toHaveBeenCalled());
    // The number alone: a name that was given before is left as it is.
    expect(memberSetMine).toHaveBeenCalledTimes(1);
    expect(memberSetMine).toHaveBeenCalledWith('acme', { phone: '020 000 0000' });
    expect(memberSetMine.mock.invocationCallOrder[0]!).toBeLessThan(issueMock.mock.invocationCallOrder[0]!);
  });

  it('in Dutch', async () => {
    renderSection({ locale: 'nl' });
    const number = await screen.findByLabelText('Uw telefoonnummer, zoals Anna het heeft');
    expect(number.getAttribute('aria-describedby')).toBe(
      screen.getByText('Staat op de pagina van Anna, zodat Anna u kan bellen.').id,
    );
  });

  it('saves a name and a number in one go, where both were still to give', async () => {
    memberList.mockResolvedValue([member({ displayName: null })]);
    renderSection();
    await userEvent.type(await screen.findByLabelText('Your name, as Anna knows you'), 'Pat de Vries');
    await userEvent.type(screen.getByLabelText('Your phone number, as Anna has it'), '020 000 0000');
    // The name first, then the number: who it is, and how to check.
    const boxes = screen.getAllByRole('textbox').map((box) => box.id);
    expect(boxes.indexOf(screen.getByLabelText('Your name, as Anna knows you').id)).toBeLessThan(
      boxes.indexOf(screen.getByLabelText('Your phone number, as Anna has it').id),
    );
    await userEvent.click(tick());
    await userEvent.click(make());
    await waitFor(() => expect(issueMock).toHaveBeenCalled());
    expect(memberSetMine).toHaveBeenCalledTimes(1);
    expect(memberSetMine).toHaveBeenCalledWith('acme', { displayName: 'Pat de Vries', phone: '020 000 0000' });
  });

  it('is not asked once you have given one: that is on Team', async () => {
    memberList.mockResolvedValue([member({ phone: '020 000 0000' })]);
    renderSection();
    await screen.findByLabelText('How does the page speak to Anna?');
    expect(screen.queryByLabelText('Your phone number, as Anna has it')).not.toBeInTheDocument();
  });

  it('left empty, nothing is saved, and the link is made all the same', async () => {
    renderSection();
    await screen.findByLabelText('Your phone number, as Anna has it');
    await userEvent.click(tick());
    await userEvent.click(make());
    await waitFor(() => expect(issueMock).toHaveBeenCalled());
    expect(memberSetMine).not.toHaveBeenCalled();
  });

  it('a number refused makes no link, and says why', async () => {
    memberSetMine.mockRejectedValue(refusedWith('sender_phone_refused'));
    renderSection();
    await userEvent.type(await screen.findByLabelText('Your phone number, as Anna has it'), 'call me');
    await userEvent.click(tick());
    await userEvent.click(make());
    expect(await screen.findByText(/That is not a phone number a person’s page can show/)).toBeInTheDocument();
    expect(issueMock).not.toHaveBeenCalled();
    // What was typed is still there to mend.
    expect(screen.getByLabelText('Your phone number, as Anna has it')).toHaveValue('call me');
  });
});

describe('during the Alpha, for a Google account (§12)', () => {
  it('says the address must be on Google’s list first, with the guide, and that the step is best done together', async () => {
    vi.stubEnv('VITE_OWNPACE_STAGE', 'alpha');
    renderSection({ asksGoogle: true });
    expect(
      await screen.findByText(
        /During the Alpha, Google only lets in addresses on its list of test users\. Mail us Anna's Google address first, and wait for our answer\./,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /tester guide/ })).toHaveAttribute('href', expect.stringMatching(/#family-link$/));
    expect(screen.getByText('Do the Google step together if you can. Google shows a warning during the Alpha.')).toBeInTheDocument();
  });

  it('says neither outside the Alpha, nor for a link that asks no Google account', async () => {
    const outside = renderSection({ asksGoogle: true });
    await screen.findByLabelText('How does the page speak to Anna?');
    expect(screen.queryByText(/list of test users/)).not.toBeInTheDocument();
    outside.unmount();
    vi.stubEnv('VITE_OWNPACE_STAGE', 'alpha');
    renderSection({ asksGoogle: false });
    await screen.findByLabelText('How does the page speak to Anna?');
    expect(screen.queryByText(/list of test users/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Do the Google step together/)).not.toBeInTheDocument();
  });
});

describe('with the link, a message to send (§12, §15)', () => {
  async function madeIn(locale: 'en' | 'nl') {
    renderSection({ locale });
    const ticked = locale === 'en' ? tick() : await screen.findByRole('checkbox', { name: /Ik heb Anna verteld/ });
    await userEvent.click(ticked);
    await userEvent.click(screen.getByRole('button', { name: locale === 'en' ? 'Create link' : 'Link maken' }));
    return (await screen.findByLabelText(locale === 'en' ? 'A message to send with it' : 'Een bericht om mee te sturen')) as HTMLTextAreaElement;
  }

  it('names what was said aloud, what is copied, where to and until when, and holds the link', async () => {
    const box = await madeIn('en');
    expect(box.value).toMatch(
      /^This is the link I told you about\. It opens a page from Ownpace, where you give permission to copy your email and calendar to Soverin\. There is no hurry\. The link works until .+\. Shall we do it together\? Call me when you want to start\.\n\nhttps:\/\/app\.example\/link\/p\.link-2\.sekrit$/,
    );
    // No greeting written for the member, and no urgency (R2).
    expect(box.value).not.toMatch(/^(Hi|Hello|Dear|Hallo|Beste)\b|urgent|today|now\b|vandaag|meteen/i);
  });

  it('in Dutch, with u, as §15 has it', async () => {
    const box = await madeIn('nl');
    expect(box.value).toMatch(
      /^Dit is de link waarover ik u vertelde\. U komt op een pagina van Ownpace\. Daar geeft u toestemming om uw e-mail en agenda te kopiëren naar Soverin\. Er is geen haast: de link werkt tot .+\. Zullen we het samen doen\? Bel mij als u wilt beginnen\.\n\nhttps:\/\/app\.example\/link\/p\.link-2\.sekrit$/,
    );
  });

  it('may be changed, and Copy message copies what is in the box', async () => {
    const box = await madeIn('en');
    await userEvent.clear(box);
    await userEvent.type(box, 'Mum, this is it.');
    await userEvent.click(screen.getByRole('button', { name: 'Copy message' }));
    expect(written).toEqual(['Mum, this is it.']);
  });
});

describe('how the page speaks to them (§11, T7, D8)', () => {
  const voiceSelect = () => screen.findByLabelText('How does the page speak to Anna?');

  it('offers the three, in §15’s words', async () => {
    renderSection();
    expect(within(await voiceSelect()).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Dutch, with u',
      'Dutch, with je',
      'English',
    ]);
  });

  it('as it was chosen for this person, else in your own language with u', async () => {
    const chosen = renderSection({ voice: 'nl-je' });
    expect(await voiceSelect()).toHaveValue('nl-je');
    chosen.unmount();
    const english = renderSection();
    expect(await voiceSelect()).toHaveValue('en');
    english.unmount();
    renderSection({ locale: 'nl' });
    expect(await screen.findByLabelText('Hoe spreekt de pagina Anna aan?')).toHaveValue('nl-u');
  });

  it('goes with the link', async () => {
    renderSection();
    await userEvent.selectOptions(await voiceSelect(), 'nl-je');
    await userEvent.click(tick());
    await userEvent.click(make());
    await waitFor(() => expect(issueMock).toHaveBeenCalledWith('p-anna', 'one', 30, { voice: 'nl-je' }));
  });

  it('and the message is in it: Dutch with je, as §15 has it, from a screen in English', async () => {
    renderSection({ voice: 'nl-je' });
    await voiceSelect();
    await userEvent.click(tick());
    await userEvent.click(make());
    const box = (await screen.findByLabelText('A message to send with it')) as HTMLTextAreaElement;
    expect(box.value).toMatch(
      /^Dit is de link waarover ik je vertelde\. Je komt op een pagina van Ownpace\. Daar geef je toestemming om je e-mail en agenda te kopiëren naar Soverin\. Er is geen haast: de link werkt tot .+\. Zullen we het samen doen\? Bel me als je wilt beginnen\.\n\nhttps:\/\/app\.example\/link\/p\.link-2\.sekrit$/,
    );
  });

  it('and English, from a screen in Dutch, for a person whose pages are in English', async () => {
    renderSection({ locale: 'nl', voice: 'en' });
    await userEvent.click(await screen.findByRole('checkbox', { name: /Ik heb Anna verteld/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Link maken' }));
    const box = (await screen.findByLabelText('Een bericht om mee te sturen')) as HTMLTextAreaElement;
    expect(box.value).toMatch(/^This is the link I told you about\. .+ to copy your email and calendar to Soverin\. /);
  });

  it('with je, one line says the rule for a child under 16; with u or English, none', async () => {
    renderSection();
    const select = await voiceSelect();
    const line = 'Is Anna under 16? Then a parent completes the link together with Anna.';
    expect(screen.queryByText(line)).not.toBeInTheDocument();
    await userEvent.selectOptions(select, 'nl-je');
    expect(screen.getByText(line)).toBeInTheDocument();
    await userEvent.selectOptions(select, 'nl-u');
    expect(screen.queryByText(line)).not.toBeInTheDocument();
  });
});

describe('a sheet to print for them (D15 (a))', () => {
  it('opens everything the link says, on its one page, beside the message', async () => {
    renderSection();
    await voiceSelectReady();
    await userEvent.click(tick());
    await userEvent.click(make());
    const sheet = await screen.findByRole('link', { name: /Print a sheet for Anna/ });
    expect(sheet).toHaveAttribute('href', 'https://app.example/link/p.link-2.sekrit/all');
    expect(sheet).toHaveAttribute('target', '_blank');
  });

  it('links no sheet when the address the API issued is not a page (workplan 0163 T4)', async () => {
    issueMock.mockResolvedValue({ ...ISSUED, url: 'javascript:alert(1)' });
    renderSection();
    await voiceSelectReady();
    await userEvent.click(tick());
    await userEvent.click(make());
    await screen.findByRole('button', { name: /Copy message/ });
    expect(screen.queryByRole('link', { name: /Print a sheet for Anna/ })).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="javascript:"]')).toBeNull();
  });
});

/** The form, once it has asked for your own row. */
const voiceSelectReady = () => screen.findByLabelText('How does the page speak to Anna?');
