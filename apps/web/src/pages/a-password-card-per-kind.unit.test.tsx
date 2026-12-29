// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PASSWORD CARD PER KIND (workplan 0174 T4: §4.5, §5.2, §5.7, §5.8).
 *
 * A person's grant link asks for every account they own whose credential is a
 * password, sources and destinations. Each such account is a card on their
 * page, and the card is drawn from the one field table, so this page and the
 * owner's form cannot word one field two ways. The owner fixed the server and
 * the account (D2), and the card shows them as text, never as boxes; the
 * person gets a box only for what the API marks as theirs.
 *
 * The fields here are built from `credentialFieldsFor` by the rule the API's
 * `personFieldsFor` applies (`apps/api/src/routes/grant-providers.ts`): a
 * secret is the person's, a non-secret field with a value is the owner's,
 * Infomaniak's sync username is the person's only when the owner left it
 * empty, and a mailbox's own login is asked only where the owner gave a mail
 * server. Every password kind is drawn, in both roles it has.
 *
 * Pinned besides: the server line before any box, with its registrable domain
 * in bold; D3's warning on a mismatch, and none on a published server; the
 * line for a link from an organisation with no phone; the two groups in their
 * order; and what each answer of the route makes the card say (§5.7).
 *
 * And the box after an answer (workplan 0189 T15, finding F27). A review on a
 * phone found the focus nowhere after a refusal, the sentence under the button
 * where a keyboard hides it, and the box emptied even when the server could
 * not be reached and the password was never judged. Pinned: the sentence
 * stands at the box and the box is described by it; the focus is back in the
 * box; the box keeps what was typed after *not reachable* (the owner,
 * 2026-12-27) and after an answer that never came (the owner, 2026-12-29),
 * in the page's memory only and masked again; and it is emptied after every
 * other answer, as §5.7 says.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router';
import { credentialFieldsFor } from '@openmig/shared';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';
import { passwordAnswerOf, type PasswordAnswer, type PersonField } from '../services/grant-service.ts';

const { readMock, putMock } = vi.hoisted(() => ({ readMock: vi.fn(), putMock: vi.fn() }));

vi.mock('../services/grant-service.ts', async (importOriginal) => ({
  // The real reading of the route's bodies (`passwordAnswerOf`), the calls mocked.
  ...(await importOriginal<typeof import('../services/grant-service.ts')>()),
  grantApi: { read: readMock, authorize: vi.fn(), putPassword: putMock },
}));
vi.mock('../services/link-report-service.ts', () => ({
  linkReportApi: { available: vi.fn().mockResolvedValue(false), send: vi.fn() },
}));

import Grant from './Grant.tsx';

type Locale = 'en' | 'nl';
const words = (locale: Locale, key: string): string => {
  const s = (STRINGS[locale] as Record<string, string>)[key];
  expect(s, `${locale} has no '${key}'`).toBeTruthy();
  return s as string;
};
const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (w, n: string) => (n in vars ? String(vars[n]) : w));

/** The password kinds, by role, as the API's `PASSWORD_SOURCE_KINDS` and `PASSWORD_TARGET_KINDS` list them (0174 §5.1). */
const SOURCE_KINDS = ['imap', 'apple', 'caldav', 'carddav', 'webdav'] as const;
const TARGET_KINDS = ['jmap', 'imap', 'caldav', 'carddav', 'webdav', 'soverin', 'nextcloud', 'cirrux', 'infomaniak'] as const;

/** A value the owner saved for a field, plainly fake. */
const ownerValue = (key: string): string =>
  ({
    host: 'imap.example.com',
    port: '993',
    url: 'https://dav.example.com/remote.php/dav',
    username: 'anna@example.com',
    mailHost: 'mail.example.com',
    mailPort: '993',
    mailUsername: 'anna@example.com',
  })[key] ?? `${key}.example`;

/** The card's fields, by the API's rule (`personFieldsFor`), from the field table. */
function fieldsFor(role: 'source' | 'target', kind: string, opts: { leaveEmpty?: string[] } = {}): PersonField[] {
  const declared = credentialFieldsFor(role, kind);
  const hasMail = declared.some((f) => f.key === 'mailHost') && !(opts.leaveEmpty ?? []).includes('mailHost');
  const out: PersonField[] = [];
  for (const f of declared) {
    if (f.loginPairedWith !== undefined && !hasMail) continue;
    const common = {
      key: f.key,
      labelKey: f.labelKey,
      ...(f.hintKey === undefined ? {} : { hintKey: f.hintKey }),
      ...(f.placeholder === undefined ? {} : { placeholder: f.placeholder }),
      ...(f.autoComplete === undefined ? {} : { autoComplete: f.autoComplete }),
      ...(f.revealable === undefined ? {} : { revealable: f.revealable }),
    };
    if (f.secret === true) {
      out.push({ ...common, who: 'person', secret: true });
    } else if ((opts.leaveEmpty ?? []).includes(f.key)) {
      if (kind === 'infomaniak' && f.key === 'username') out.push({ ...common, who: 'person', secret: false });
    } else if (!f.perMapping) {
      out.push({ ...common, who: 'owner', secret: false, value: ownerValue(f.key) });
    }
  }
  return out;
}

function card(role: 'source' | 'target', kind: string, over: Record<string, unknown> = {}) {
  return {
    ref: `ref-${role}-${kind}`,
    role,
    way: 'password',
    provider: kind,
    account: `anna-${kind}@example.com`,
    server:
      kind === 'apple'
        ? { hosts: ['imap.mail.me.com', 'caldav.icloud.com'], published: true }
        : { hosts: ['imap.example.com'], published: false, domains: ['example.com'] },
    fields: fieldsFor(role, kind),
    tries: { left: 5, locked: false },
    granted: false,
    again: false,
    domains: ['email'],
    scope: null,
    readOnlyAtProvider: false,
    notReady: null,
    migrations: [
      role === 'source'
        ? { domains: ['email'], to: { provider: 'soverin', host: null, account: 'anna@soverin.example' }, granted: false }
        : {
            domains: ['email'],
            to: { provider: kind, host: null, account: `anna-${kind}@example.com` },
            from: { provider: 'gmail', account: 'anna@gmail.example' },
            granted: false,
          },
    ],
    ...over,
  };
}

function subject(accounts: unknown[], over: Record<string, unknown> = {}) {
  return {
    kind: 'person',
    organisation: 'Acme Families',
    checkedCompany: null,
    askedBy: 'owner@example.org',
    organisationPhone: '+31 20 000 0000',
    accounts,
    expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    addressChanges: [],
    ...over,
  };
}

function renderPage(locale: Locale = 'en') {
  globalThis.localStorage.setItem('ownpace.locale', locale);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <LocaleProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/grant/p.abc.def']}>
          <Routes>
            <Route path="/grant/:link" element={<Grant />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  globalThis.localStorage.removeItem('ownpace.locale');
});

/**
 * Since 2026-11-26 a person's link asks one thing at a time (workplan 0176
 * T1): the first screen's question, the accounts where the link holds more
 * than one (each with its state, as a region named by its address), then a
 * password account's own step, which holds its card, named the same way. The
 * cards all stood on one page.
 */
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** An account as the accounts screen shows it: its state, and its button or why there is none. */
const accountCard = async (account: string): Promise<HTMLElement> => {
  const heading = await screen.findByRole('heading', { level: 3, name: account });
  return heading.closest('section') as HTMLElement;
};

/** A password account's card, on its own step: through the first screen and the accounts. */
const cardOf = async (account: string): Promise<HTMLElement> => {
  await screen.findByRole('heading', { level: 1 });
  const yes = screen.queryByRole('button', { name: /^(Yes, that is right|Ja, dat klopt)$/ });
  if (yes) await userEvent.click(yes);
  if (!screen.queryByRole('heading', { level: 2, name: account })) {
    // On another account's step: back to the accounts first.
    if (!screen.queryByRole('heading', { level: 1, name: /^(Your accounts|Uw accounts)$/ })) {
      const back = screen.queryByRole('button', { name: /^(Back|Terug)$/ });
      if (back) await userEvent.click(back);
    }
    const connect = new RegExp(`^(Connect ${escaped(account)}|${escaped(account)} verbinden)$`);
    await userEvent.click(await screen.findByRole('button', { name: connect }));
  }
  const heading = await screen.findByRole('heading', { level: 2, name: account });
  return heading.closest('section') as HTMLElement;
};

describe('a password card per kind, drawn from the field table (0174 §5.2, D2)', () => {
  const cases = [
    ...SOURCE_KINDS.map((k) => ['source', k] as const),
    ...TARGET_KINDS.map((k) => ['target', k] as const),
  ];
  it.each(cases)('%s %s: the owner’s values shown and not editable, a box only for what the person fills', async (role, kind) => {
    const c = card(role, kind);
    readMock.mockResolvedValue(subject([c]));
    renderPage();
    const el = await cardOf(c.account);
    expect(el.dataset.cardWay).toBe('password');
    expect(el.dataset.cardRole).toBe(role);
    // In its group.
    const group = el.closest('[data-group]') as HTMLElement;
    expect(group.dataset.group).toBe(role);

    const persons = c.fields.filter((f) => f.who === 'person');
    const owners = c.fields.filter((f) => f.who === 'owner');
    expect(persons.length, `${kind} gives the person nothing to type`).toBeGreaterThan(0);
    expect(persons.every((f) => f.secret || (kind === 'infomaniak' && f.key === 'username'))).toBe(true);

    const inputs = [...el.querySelectorAll('input')];
    // One box per person field, none for the owner's.
    expect(inputs).toHaveLength(persons.length);
    for (const f of persons) {
      const box = within(el).getByLabelText(words('en', f.labelKey)) as HTMLInputElement;
      expect(box.type, `${kind}'s ${f.key}`).toBe(f.secret ? 'password' : 'text');
      // No name: nothing a browser could serialise into a URL.
      expect(box.getAttribute('name')).toBeNull();
      expect(box.required).toBe(true);
      expect(box.getAttribute('autocomplete')).toBe(f.autoComplete ?? 'off');
      if (f.hintKey) expect(within(el).getByText(words('en', f.hintKey))).toBeInTheDocument();
    }
    for (const f of owners) {
      const shown = el.querySelector(`[data-owner-field="${f.key}"]`);
      expect(shown?.textContent, `${kind}'s ${f.key} is not shown`).toBe(f.value);
      expect(inputs.some((i) => i.value === f.value)).toBe(false);
    }
    // The server line comes before the first box.
    const line = el.querySelector('[data-server-line]') as HTMLElement;
    expect(line).not.toBeNull();
    expect(line.compareDocumentPosition(inputs[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(el).getByRole('button', { name: 'Check and connect' })).toBeInTheDocument();
  });

  it('asks Infomaniak’s sync username of the person only when the owner left it empty', async () => {
    const c = card('target', 'infomaniak', { fields: fieldsFor('target', 'infomaniak', { leaveEmpty: ['username'] }) });
    readMock.mockResolvedValue(subject([c]));
    renderPage();
    const el = await cardOf(c.account);
    expect((within(el).getByLabelText(words('en', 'account.targetUsername')) as HTMLInputElement).type).toBe('text');
  });

  it('says each kind’s own help: Apple’s and Nextcloud’s steps folded, Cirrux’s under the box, the app-password line otherwise', async () => {
    readMock.mockResolvedValue(
      subject([card('source', 'apple'), card('target', 'nextcloud'), card('target', 'cirrux'), card('source', 'imap')]),
    );
    renderPage();
    const apple = await cardOf('anna-apple@example.com');
    expect(within(apple).getByText('How do I make an app-specific password?')).toBeInTheDocument();
    expect(within(apple).getByText(words('en', 'account.appleAppPassword.hint'))).toBeInTheDocument();
    const nextcloud = await cardOf('anna-nextcloud@example.com');
    expect(within(nextcloud).getByText('How do I make an app password?')).toBeInTheDocument();
    const cirrux = await cardOf('anna-cirrux@example.com');
    expect(within(cirrux).getByText(words('en', 'account.cirruxAppPassword.hint'))).toBeInTheDocument();
    expect(within(cirrux).queryByText(words('en', 'grant.password.appPassword'))).not.toBeInTheDocument();
    const imap = await cardOf('anna-imap@example.com');
    expect(within(imap).getByText(words('en', 'grant.password.appPassword'))).toBeInTheDocument();
  });
});

describe('where the password goes, before any box (0174 §5.8, D3)', () => {
  // Until 2026-12-23 the card said that nobody could see the password again,
  // Ownpace's staff included. No screen shows it, but whoever runs the server
  // holds the key it is stored under, as the privacy statement says (§4.5).
  it.each([
    [
      'en',
      'It is stored encrypted, and no screen shows it again: not to owner@example.org, not to Acme Families, not to Ownpace’s staff. Whoever runs Ownpace’s server has the key, and could technically read it.',
    ],
    [
      'nl',
      'Het wordt versleuteld bewaard. Daarna is het op geen enkel scherm meer te zien. owner@example.org, Acme Families en de medewerkers van Ownpace zien het dus niet. Wie de server van Ownpace beheert, heeft de sleutel en kan het technisch gezien lezen.',
    ],
  ] as const)('%s: says no screen shows it, and who could still read it', async (locale, sentence) => {
    readMock.mockResolvedValue(subject([card('source', 'imap')]));
    renderPage(locale);
    expect(within(await cardOf('anna-imap@example.com')).getByText(sentence)).toBeInTheDocument();
  });

  it('names the server with its registrable domain in bold, and what is done with the password', async () => {
    readMock.mockResolvedValue(subject([card('source', 'imap')]));
    renderPage();
    const el = await cardOf('anna-imap@example.com');
    const line = el.querySelector('[data-server-line]') as HTMLElement;
    expect(line.textContent).toBe(
      'Your password is checked with imap.example.com. Type it only if this is your own provider’s server.',
    );
    expect(line.querySelector('strong')?.textContent).toBe('example.com');
    expect(within(el).getByText(fill(words('en', 'grant.password.nobody'), { askedBy: 'owner@example.org', organisation: 'Acme Families' }))).toBeInTheDocument();
    expect(within(el).getByText(words('en', 'grant.password.never'))).toBeInTheDocument();
    expect(el.querySelector('[data-not-the-address-mail]')).toBeNull();
  });

  it('bolds the whole host when the route named no registrable domain', async () => {
    readMock.mockResolvedValue(subject([card('source', 'imap', { server: { hosts: ['mail.example.net'], published: false } })]));
    renderPage();
    const el = await cardOf('anna-imap@example.com');
    expect(el.querySelector('[data-server-line] strong')?.textContent).toBe('mail.example.net');
  });

  it.each(['en', 'nl'] as const)('%s: warns, and does not refuse, when the server is not the address’s mail', async (locale) => {
    readMock.mockResolvedValue(
      subject([card('source', 'imap', { server: { hosts: ['imap.example.net'], published: false, domains: ['example.net'], notTheAddressMail: ['imap.example.net'] } })]),
    );
    renderPage(locale);
    const el = await cardOf('anna-imap@example.com');
    const warning = el.querySelector('[data-not-the-address-mail="imap.example.net"]');
    expect(warning?.textContent).toBe(words(locale, 'grant.password.notAddressMail'));
    // A warning only: the person can still type and send.
    expect(within(el).getByRole('button', { name: words(locale, 'grant.password.submit') })).toBeEnabled();
  });

  it('warns when one of two hosts is not the address’s mail, as the server answers it (T3’s shape)', async () => {
    readMock.mockResolvedValue(
      subject([
        card('target', 'soverin', {
          server: { hosts: ['imap.example.com', 'dav.example.net'], published: false, domains: ['example.com', 'example.net'], notTheAddressMail: ['dav.example.net'] },
        }),
      ]),
    );
    renderPage();
    const el = await cardOf('anna-soverin@example.com');
    expect(el.querySelector('[data-not-the-address-mail]')?.getAttribute('data-not-the-address-mail')).toBe('dav.example.net');
    expect([...el.querySelectorAll('[data-server-line] strong')].map((b) => b.textContent)).toEqual(['example.com', 'example.net']);
  });

  it('says nothing when the server matches the address’s mail', async () => {
    readMock.mockResolvedValue(
      subject([card('source', 'imap', { server: { hosts: ['imap.example.com'], published: false, domains: ['example.com'], notTheAddressMail: [] } })]),
    );
    renderPage();
    const el = await cardOf('anna-imap@example.com');
    expect(el.querySelector('[data-not-the-address-mail]')).toBeNull();
  });

  it('names Apple’s own server for Apple, with no warning', async () => {
    readMock.mockResolvedValue(subject([card('source', 'apple', { server: { hosts: ['imap.mail.me.com'], published: true, notTheAddressMail: ['imap.mail.me.com'] } })]));
    renderPage();
    const el = await cardOf('anna-apple@example.com');
    expect(el.querySelector('[data-server-line]')?.textContent).toBe(
      'Your password is checked with Apple’s own server, imap.mail.me.com.',
    );
    expect(el.querySelector('[data-not-the-address-mail]')).toBeNull();
  });

  // D3 (a), 2026-11-25: Cirrux and Infomaniak pin their published servers as
  // Apple does, and the route serves them `published: true`.
  it.each([
    ['cirrux', 'Cirrux', ['imap.cirrux.co', 'api.cirrux.co']],
    ['infomaniak', 'Infomaniak', ['mail.infomaniak.com', 'sync.infomaniak.com']],
  ] as const)('%s: names %s’s own server for a destination, with no warning', async (kind, provider, hosts) => {
    readMock.mockResolvedValue(subject([card('target', kind, { server: { hosts: [...hosts], published: true } })]));
    renderPage();
    const el = await cardOf(`anna-${kind}@example.com`);
    expect(el.querySelector('[data-server-line]')?.textContent).toBe(
      `Your password is checked with ${provider}’s own server, ${hosts.join(' and ')}.`,
    );
    expect(el.querySelector('[data-not-the-address-mail]')).toBeNull();
  });

  it.each(['en', 'nl'] as const)('%s: says to ask some other way when the organisation gave no phone', async (locale) => {
    readMock.mockResolvedValue(subject([card('source', 'imap')], { organisationPhone: null }));
    renderPage(locale);
    await cardOf('anna-imap@example.com');
    expect(document.querySelector('[data-no-phone]')?.textContent).toBe(
      fill(words(locale, 'grant.password.noPhone'), { organisation: 'Acme Families', askedBy: 'owner@example.org' }),
    );
  });

  it('adds no such line for a link that asks no password', async () => {
    readMock.mockResolvedValue(
      subject(
        [
          {
            account: 'anna@gmail.example',
            provider: 'google',
            granted: true,
            again: false,
            domains: ['email'],
            scope: null,
            readOnlyAtProvider: false,
            notReady: null,
            migrations: [{ domains: ['email'], to: { provider: 'soverin', host: null, account: null }, granted: true }],
          },
        ],
        { organisationPhone: null },
      ),
    );
    renderPage();
    await accountCard('anna@gmail.example');
    expect(document.querySelector('[data-no-phone]')).toBeNull();
  });
});

describe('the two groups (0174 §4.5)', () => {
  it('puts the sources first, then the destinations, each card with its state, and names where a destination’s data comes from', async () => {
    readMock.mockResolvedValue(
      subject([
        card('target', 'soverin'),
        card('source', 'apple', { granted: true }),
        card('source', 'imap', { tries: { left: 0, locked: true } }),
      ]),
    );
    renderPage();
    // On the accounts screen, which a link with an account connected opens on (0176 §5.3).
    await accountCard('anna-soverin@example.com');
    const groups = [...document.querySelectorAll<HTMLElement>('[data-group]')];
    expect(groups.map((g) => g.dataset.group)).toEqual(['source', 'target']);
    expect(within(groups[0]!).getByRole('heading', { level: 2 }).textContent).toBe('The accounts your data is copied from');
    expect(within(groups[1]!).getByRole('heading', { level: 2 }).textContent).toBe('The accounts your data is copied to');

    const apple = await accountCard('anna-apple@example.com');
    expect(apple.dataset.cardState).toBe('connected');
    expect(within(apple).getByText('Connected')).toBeInTheDocument();
    expect(apple.querySelector('input')).toBeNull();

    const imap = await accountCard('anna-imap@example.com');
    expect(imap.dataset.cardState).toBe('locked');
    expect(within(imap).getByText('Locked on this link')).toBeInTheDocument();
    expect(within(imap).getByText('Too many tries on this link. Ask owner@example.org for a new link.')).toBeInTheDocument();
    expect(imap.querySelector('form')).toBeNull();

    const soverin = await accountCard('anna-soverin@example.com');
    expect(soverin.dataset.cardState).toBe('waiting');
    expect(within(soverin).getByText('Waiting')).toBeInTheDocument();
    expect(within(soverin).getByText('From anna@gmail.example, Gmail: your email: messages, folders and labels.')).toBeInTheDocument();
  });
});

/** What the tests type: a placeholder, plainly not anybody's password. */
const TYPED = 'placeholder-not-a-password';

/** A card with its password typed and sent, and the route's answer `got`. */
const answer = async (got: PasswordAnswer, kind = 'imap', locale: Locale = 'en') => {
  putMock.mockResolvedValue(got);
  readMock.mockResolvedValue(subject([card('source', kind), card('target', 'soverin', { granted: true })]));
  renderPage(locale);
  const el = await cardOf(`anna-${kind}@example.com`);
  const box = el.querySelector('input[type="password"]') as HTMLInputElement;
  fireEvent.change(box, { target: { value: TYPED } });
  fireEvent.click(within(el).getByRole('button', { name: words(locale, 'grant.password.submit') }));
  await waitFor(() => expect(putMock).toHaveBeenCalledTimes(1));
  return el;
};

describe('what the card says after the route answers (0174 §5.7)', () => {
  it('sends the card’s ref and the person’s values, in the page’s language, and empties the box', async () => {
    const el = await answer({ kind: 'refused_login', left: 3 });
    expect(putMock).toHaveBeenCalledWith('p.abc.def', 'ref-source-imap', { password: 'placeholder-not-a-password' }, 'en');
    await waitFor(() => expect((el.querySelector('input[type="password"]') as HTMLInputElement).value).toBe(''));
  });

  it('refused: the server did not accept it, with the tries left; the form stays', async () => {
    const el = await answer({ kind: 'refused_login', left: 3 });
    expect(await within(el).findByRole('alert')).toHaveTextContent(
      'imap.example.com did not accept this password. Check it and try again. Tries left: 3.',
    );
    expect(el.querySelector('form')).not.toBeNull();
  });

  it('refused, for Apple: says to use an app password', async () => {
    const el = await answer({ kind: 'refused_login', left: 4 }, 'apple');
    expect(await within(el).findByRole('alert')).toHaveTextContent(
      /Tries left: 4\. Make sure it is an app password, not the password you sign in with\.$/,
    );
  });

  it('unreachable: not the password, and whom to tell', async () => {
    const el = await answer({ kind: 'unreachable' });
    expect(await within(el).findByRole('alert')).toHaveTextContent(
      'imap.example.com could not be reached. This is not your password. Try again in a few minutes; if it keeps happening, tell owner@example.org.',
    );
  });

  it('face missing: the password works, and which face was refused', async () => {
    const el = await answer({ kind: 'face_missing', faces: ['calendar'] }, 'imap', 'nl');
    expect(await within(el).findByRole('alert')).toHaveTextContent('Uw wachtwoord werkt, maar imap.example.com geeft geen toegang tot: agenda.');
  });

  it('locked: no form, and ask for a new link', async () => {
    const el = await answer({ kind: 'locked' });
    expect(await within(el).findByRole('alert')).toHaveTextContent('Too many tries on this link. Ask owner@example.org for a new link.');
    expect(el.querySelector('form')).toBeNull();
    expect(el.dataset.cardState).toBe('locked');
  });

  it('connected: the card says so, and the page says every account is connected', async () => {
    const el = await answer({ kind: 'connected', faces: ['email'] });
    expect(await within(el).findByText('Connected. Your password works and is stored encrypted.')).toBeInTheDocument();
    expect(el.dataset.cardState).toBe('connected');
    expect(el.querySelector('form')).toBeNull();
    expect(screen.getByText('Every account is connected. You can close this page.')).toBeInTheDocument();
  });

  // The route's other answers, read from its own bodies (0174 §5.3, T3), so
  // the card says something right for each and never a blank.
  it.each(['en', 'nl'] as const)('%s: a server named by a number: T3’s sentence, in the page’s language', async (locale) => {
    const en =
      'This link names its server by a number instead of a name, so your password is not sent to it. Tell the person who sent you the link.';
    const nl =
      'Deze link noemt de server met een nummer in plaats van een naam, dus uw wachtwoord wordt er niet naartoe gestuurd. Laat het weten aan de persoon die u de link stuurde.';
    const el = await answer(passwordAnswerOf(409, { error: 'server_not_a_name', message: en, messageNl: nl }), 'imap', locale);
    expect(await within(el).findByRole('alert')).toHaveTextContent(locale === 'nl' ? nl : en);
  });

  it.each(['en', 'nl'] as const)('%s: a server inside a private network (409 `server_not_public`): the route’s sentence', async (locale) => {
    const en = 'This link names a server inside a private network, so your password is not sent to it. Tell the person who sent you the link.';
    const nl =
      'Deze link noemt een server in een afgeschermd netwerk, dus uw wachtwoord wordt er niet naartoe gestuurd. Laat het weten aan de persoon die u de link stuurde.';
    const el = await answer(passwordAnswerOf(409, { error: 'server_not_public', message: en, messageNl: nl }), 'imap', locale);
    expect(await within(el).findByRole('alert')).toHaveTextContent(locale === 'nl' ? nl : en);
  });

  it('revoked while the test ran (401 `link_spent`): the server’s sentence that nothing was stored', async () => {
    const en = 'This link no longer works. It may have been used already, it may have expired, or the person who sent it may have turned it off. Nothing was stored.';
    const el = await answer(passwordAnswerOf(401, { error: 'link_spent', message: en, messageNl: 'Er is niets opgeslagen.' }));
    expect(await within(el).findByRole('alert')).toHaveTextContent(en);
  });

  // Before a test, `not_this_account` says the sentence the same door says
  // after one (workplan 0182 T3), with its Dutch in the person's register.
  it.each([
    ['u', 'Wat deze pagina voor dit account liet zien, is gewijzigd sinds hij werd geopend, dus er is niets opgeslagen. Open uw link opnieuw om te zien waar hij nu om vraagt.'],
    ['je', 'Wat deze pagina voor dit account liet zien, is gewijzigd sinds hij werd geopend, dus er is niets opgeslagen. Open je link opnieuw om te zien waar hij nu om vraagt.'],
  ] as const)('nl, with %s: a card the page no longer has (409 `not_this_account`): the route’s sentence, in Dutch', async (_, nl) => {
    const en =
      'What this page showed for this account has changed since it was opened, so nothing was stored. Open your link again to see what it asks for now.';
    const el = await answer(passwordAnswerOf(409, { error: 'not_this_account', message: en, messageNl: nl }), 'imap', 'nl');
    const alert = await within(el).findByRole('alert');
    expect(alert).toHaveTextContent(nl);
    expect(alert.textContent).not.toContain(en);
  });

  it('refused at the door (401 `link_unusable`): the link’s own sentence', async () => {
    const el = await answer(passwordAnswerOf(401, { error: 'link_unusable', message: 'This link does not work.', messageNl: 'Deze link werkt niet.' }), 'imap', 'nl');
    expect(await within(el).findByRole('alert')).toHaveTextContent('Deze link werkt niet.');
  });

  it.each([
    [400, 'values_not_the_fields'],
    [413, 'body_too_large'],
    [415, 'json_only'],
  ] as const)('a body the route could not take (%s): the page’s own sentence, never a blank', async (status, error) => {
    const el = await answer(passwordAnswerOf(status, { error, message: 'An English sentence for a program.' }));
    expect(await within(el).findByRole('alert')).toHaveTextContent(words('en', 'link.unreadable'));
    expect(el.querySelector('form')).not.toBeNull();
  });

  // Since workplan 0182 T3 each of these codes carries an English sentence of
  // the server's; a Dutch link holder still reads the page's own Dutch.
  it.each([
    [429, 'too_many_tests', 'Too many passwords were tested from one place in the last hour. Try again later.'],
    [400, 'values_not_the_fields', 'Send exactly the fields the card asks for, each filled in with at most 1024 characters.'],
  ] as const)('nl: %s `%s` in the page’s own Dutch, never the English beside it', async (status, error, english) => {
    const el = await answer(passwordAnswerOf(status, { error, message: english }), 'imap', 'nl');
    const alert = await within(el).findByRole('alert');
    expect(alert).toHaveTextContent(words('nl', 'link.unreadable'));
    expect(alert.textContent).not.toContain(english);
  });

  it('connected, with a progress page: hands it over to keep, as a sign-in’s ending does (§5.3 step 8)', async () => {
    await answer({ kind: 'connected', faces: ['email'], progressUrl: 'https://app.example.test/progress/p.abc.def' }, 'imap', 'nl');
    const block = (await screen.findByText(words('nl', 'grant.person.yourPage'))).closest('[data-progress-link]') as HTMLElement;
    expect(within(block).getByRole('link', { name: 'https://app.example.test/progress/p.abc.def' })).toHaveAttribute(
      'href',
      'https://app.example.test/progress/p.abc.def',
    );
    // The sender is named since step B (0176 T3, §6): here by the address, as the fixture gives no name.
    expect(within(block).getByText(fill(words('nl', 'grant.person.keepIt'), { who: 'owner@example.org' }))).toBeInTheDocument();
  });

  it('no answer: the page’s own sentence', async () => {
    const el = await answer({ kind: 'no_answer' });
    expect(await within(el).findByRole('alert')).toHaveTextContent(words('en', 'link.unreachable'));
  });
});

describe('the box after an answer (workplan 0189 T15, finding F27)', () => {
  const boxOf = (el: HTMLElement) => el.querySelector('input[type="password"], input[type="text"]') as HTMLInputElement;
  const submitOf = (el: HTMLElement) => within(el).getByRole('button', { name: words('en', 'grant.password.submit') });

  /** The answers that leave the form on screen, each with whether the password was judged. */
  const LEAVES_THE_FORM = [
    ['refused', { kind: 'refused_login', left: 3 }],
    ['not reachable', { kind: 'unreachable' }],
    ['a face refused', { kind: 'face_missing', faces: ['calendar'] }],
    ['a refusal of the route', passwordAnswerOf(409, { error: 'server_not_a_name', message: 'An English sentence.', messageNl: 'Een zin.' })],
    ['a body the route could not take', passwordAnswerOf(400, { error: 'values_not_the_fields', message: 'An English sentence.' })],
    ['no answer at all', { kind: 'no_answer' }],
  ] as ReadonlyArray<readonly [string, PasswordAnswer]>;

  it.each(LEAVES_THE_FORM)('%s: the sentence stands at the box, before the button, and the box is described by it', async (_, got) => {
    const el = await answer(got);
    const said = await within(el).findByRole('alert');
    const box = boxOf(el);
    // Read where the eye and the keyboard are: after the box, before the press.
    expect(box.compareDocumentPosition(said) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(said.compareDocumentPosition(submitOf(el)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Tied to the box, so a screen reader says it with the box's name.
    expect(said.id).not.toBe('');
    expect((box.getAttribute('aria-describedby') ?? '').split(' ')).toContain(said.id);
  });

  it.each(LEAVES_THE_FORM)('%s: the focus is back in the box', async (_, got) => {
    const el = await answer(got);
    await within(el).findByRole('alert');
    await waitFor(() => expect(document.activeElement).toBe(boxOf(el)));
  });

  it('before any answer the box is described by nothing that is not there', async () => {
    readMock.mockResolvedValue(subject([card('source', 'imap')]));
    renderPage();
    const el = await cardOf('anna-imap@example.com');
    expect(within(el).queryByRole('alert')).toBeNull();
    const described = (boxOf(el).getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
    for (const id of described) expect(document.getElementById(id), `the box is described by #${id}`).not.toBeNull();
  });

  it('keeps the line under the box in the description, before the sentence', async () => {
    // Apple's box has a line of its own under it.
    const el = await answer({ kind: 'refused_login', left: 4 }, 'apple');
    const said = await within(el).findByRole('alert');
    const hint = within(el).getByText(words('en', 'account.appleAppPassword.hint'));
    expect(hint.id).not.toBe('');
    expect(boxOf(el).getAttribute('aria-describedby')).toBe(`${hint.id} ${said.id}`);
  });

  /**
   * The two answers after which the password is still there. *Not reachable*:
   * the server was at fault and the password was never judged. No answer at
   * all: the connection dropped, and the sentence says to check it and try
   * again, which nobody does gladly with sixteen characters to type anew.
   */
  const KEEPS_WHAT_WAS_TYPED = [
    ['not reachable', { kind: 'unreachable' }],
    ['no answer at all', { kind: 'no_answer' }],
  ] as ReadonlyArray<readonly [string, PasswordAnswer]>;

  it.each(KEEPS_WHAT_WAS_TYPED)('%s: keeps what was typed, masked, in the page\u2019s memory only, and the next press sends it again', async (_, got) => {
    readMock.mockResolvedValue(subject([card('source', 'imap'), card('target', 'soverin', { granted: true })]));
    putMock.mockResolvedValue(got);
    renderPage();
    const el = await cardOf('anna-imap@example.com');
    fireEvent.change(boxOf(el), { target: { value: TYPED } });
    // Shown, to check it by eye before the press.
    fireEvent.click(within(el).getByRole('button', { name: words('en', 'grant.password.show') }));
    expect(boxOf(el).type).toBe('text');
    fireEvent.click(submitOf(el));
    await within(el).findByRole('alert');

    // Nothing said the password was wrong: it is still there.
    expect(boxOf(el).value).toBe(TYPED);
    // Masked again: the sentence says to try again in a few minutes, and a phone lies on a table meanwhile.
    expect(boxOf(el).type).toBe('password');
    expect(within(el).getByRole('button', { name: words('en', 'grant.password.show') })).toBeInTheDocument();
    // In the page's memory only.
    const kept = JSON.stringify([{ ...globalThis.localStorage }, { ...globalThis.sessionStorage }, globalThis.location.href, document.cookie]);
    expect(kept).not.toContain(TYPED);

    // The next press sends it again, with nothing typed.
    putMock.mockResolvedValue({ kind: 'connected', faces: ['email'] });
    fireEvent.click(submitOf(el));
    await waitFor(() => expect(putMock).toHaveBeenCalledTimes(2));
    expect(putMock).toHaveBeenLastCalledWith('p.abc.def', 'ref-source-imap', { password: TYPED }, 'en');
  });

  it.each(LEAVES_THE_FORM.filter(([, got]) => !KEEPS_WHAT_WAS_TYPED.some(([, kept]) => kept.kind === got.kind)))(
    '%s: the box is emptied, as after every answer but those two',
    async (_, got) => {
      const el = await answer(got);
      await within(el).findByRole('alert');
      expect(boxOf(el).value).toBe('');
    },
  );
});
