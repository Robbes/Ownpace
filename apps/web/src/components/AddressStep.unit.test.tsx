// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT *YOUR NEW ADDRESS* ASKS ABOUT, AND WHY (workplan 0168 §6.1, §6.2;
 * ADR-0055).
 *
 * `addressProposals` reads the accounts chosen and answers which old
 * addresses the step asks about, for one of three reasons:
 *
 * - **the list**: a provider keeps the address (`cannotTakeAlong`), a
 *   Microsoft 365 tenant's `.onmicrosoft.com` domain among them (the owner,
 *   2026-11-23: *"Yes, any .onmicrosoft.com"*);
 * - **the tick**: the person said *I am also changing my email address*, as before;
 * - **by itself**, the new account's login on another domain (the owner,
 *   2026-11-23, decision (b): *"Ask by itself when the new account's login is
 *   on another domain than the old address; never for a .onmicrosoft.com
 *   login; no default answer; hint: 'Choose No if ‹new› is only temporary,
 *   until your own domain moves.'"*).
 *
 * A question asked for the domain says so, with the owner's hint, in English
 * and Dutch, and is described by it; nothing is answered for the person.
 */
import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';
import type { AddressChange } from '../services/address-change-service.ts';
import { AddressStep, addressProposals, movesOnTo, type AddressProposals } from './AddressStep.tsx';

const propose = (sources: string[], newLogin: string, declared = false, table: AddressChange[] = []) =>
  addressProposals({ sources, newLogin, declared, table, personId: null });

const ROW: AddressChange = {
  oldAddress: 'name@example.org',
  oldKey: 'name@example.org',
  newAddress: 'first@example.net',
  state: 'confirmed',
  setBy: 'admin@example.org',
  setByYou: false,
  confirmedBy: 'admin@example.org',
  confirmedByYou: false,
  confirmedByThePerson: false,
  createdAt: '2026-11-22T10:00:00.000Z',
  confirmedAt: '2026-11-22T10:00:00.000Z',
  person: null,
};

describe('what the step asks about (addressProposals)', () => {
  it('asks by itself about an own-domain address when the new login is on another domain', () => {
    expect(propose(['name@example.org'], 'first@example.net').asked).toEqual([
      { old: 'name@example.org', provider: null, why: 'otherDomain' },
    ]);
  });

  // The domain comes along, so its addresses do too.
  it.each(['first@example.org', 'First@EXAMPLE.org'])(
    'asks nothing new when the new login, %s, is on the same domain',
    (login) => {
      expect(propose(['name@example.org'], login).asked).toEqual([]);
    },
  );

  it.each(['first@contoso.onmicrosoft.com', 'first@contoso.mail.onmicrosoft.com', 'first@onmicrosoft.com'])(
    'never asks for the domain when the new login, %s, is at or under onmicrosoft.com',
    (login) => {
      expect(propose(['name@example.org'], login).asked).toEqual([]);
    },
  );

  // Matched on whole labels: a lookalike is another domain like any other.
  it.each(['first@notonmicrosoft.com', 'first@onmicrosoft.com.example.com'])(
    'asks for a login, %s, that only looks like one under onmicrosoft.com',
    (login) => {
      expect(propose(['name@example.org'], login).asked).toEqual([
        { old: 'name@example.org', provider: null, why: 'otherDomain' },
      ]);
    },
  );

  it('asks nothing for the domain where the new login is not an address', () => {
    expect(propose(['name@example.org'], 'first').asked).toEqual([]);
  });

  it('asks about an address under onmicrosoft.com by itself, as one Microsoft keeps, whatever the login', () => {
    for (const login of ['first@example.org', 'first']) {
      expect(propose(['name@contoso.onmicrosoft.com'], login).asked, login).toEqual([
        { old: 'name@contoso.onmicrosoft.com', provider: 'Microsoft', why: 'list' },
      ]);
    }
  });

  it('gives the list’s reason, not the domain’s, for an address a provider keeps', () => {
    expect(propose(['name@gmail.com'], 'first@example.org').asked).toEqual([
      { old: 'name@gmail.com', provider: 'Google', why: 'list' },
    ]);
  });

  // The tick keeps working as before: every address, asked as declared.
  it('asks as before once the person ticks the box, on the same domain or another', () => {
    for (const login of ['first@example.org', 'first@example.net', 'first@contoso.onmicrosoft.com']) {
      expect(propose(['name@example.org'], login, true).asked, login).toEqual([
        { old: 'name@example.org', provider: null, why: 'declared' },
      ]);
    }
  });

  it('asks nothing again about an address the table already holds', () => {
    const proposals = propose(['name@example.org'], 'first@example.net', false, [ROW]);
    expect(proposals.asked).toEqual([]);
    expect(proposals.existing).toEqual([ROW]);
  });
});

const renderStep = (proposals: AddressProposals, newLogin: string) =>
  render(
    <LocaleProvider>
      <AddressStep
        proposals={proposals}
        newLogin={newLogin}
        answers={{}}
        onAnswer={() => undefined}
        others={[]}
        onOthers={() => undefined}
        failures={[]}
      />
    </LocaleProvider>,
  );

afterEach(() => {
  globalThis.localStorage.clear();
});

describe.each([
  {
    locale: 'en',
    line: 'first@example.net is on another domain than name@example.org. Choose No if first@example.net is only temporary, until your own domain moves.',
    question: 'Use first@example.net in place of name@example.org?',
  },
  {
    locale: 'nl',
    line: 'first@example.net staat op een ander domein dan name@example.org. Kies Nee als first@example.net maar tijdelijk is, tot uw eigen domein meekomt.',
    question: 'first@example.net gebruiken in plaats van name@example.org?',
  },
] as const)('a question asked for the domain ($locale)', ({ locale, line, question }) => {
  it('says the new address is on another domain, with the hint, describes the question by it, and answers nothing', () => {
    globalThis.localStorage.setItem('ownpace.locale', locale);
    renderStep(propose(['name@example.org'], 'first@example.net'), 'first@example.net');
    expect(screen.getByText(line)).toBeInTheDocument();
    const group = screen.getByRole('group', { name: question });
    expect(group).toHaveAccessibleDescription(line);
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(3);
    for (const radio of radios) expect(radio).not.toBeChecked();
  });
});

it('says no such line where the list or the tick asks', () => {
  renderStep(propose(['name@gmail.com', 'other@example.org'], 'first@example.net', true), 'first@example.net');
  expect(screen.getAllByRole('group')).toHaveLength(2);
  expect(screen.queryByText(/on another domain/)).not.toBeInTheDocument();
  expect(screen.queryByText(/only temporary/)).not.toBeInTheDocument();
  for (const group of screen.getAllByRole('group')) expect(group).not.toHaveAttribute('aria-describedby');
});

/**
 * A SECOND MOVE (2026-12-26). A row of the table ends at the address being
 * left: somebody who went from an older address to this one before. The table
 * takes no chain, so a new address for this one moves that row on as well,
 * and the question says so before it is answered.
 */
describe('a row of the table that ends at the address being left', () => {
  const EARLIER: AddressChange = {
    ...ROW,
    oldAddress: 'older@provider.example',
    oldKey: 'older@provider.example',
    newAddress: 'Name@Example.org',
  };
  const said = {
    en: 'older@provider.example now becomes name@example.org. If name@example.org gets a new address, older@provider.example gets it too: each old address goes straight to its new one.',
    nl: 'older@provider.example wordt nu name@example.org. Krijgt name@example.org een nieuw adres, dan krijgt older@provider.example dat ook: elk oud adres gaat meteen naar het nieuwe.',
  };

  const otherDomain = {
    en: 'first@example.net is on another domain than name@example.org. Choose No if first@example.net is only temporary, until your own domain moves.',
    nl: 'first@example.net staat op een ander domein dan name@example.org. Kies Nee als first@example.net maar tijdelijk is, tot uw eigen domein meekomt.',
  };

  it('is named with the question for that address, read by key and not by spelling', () => {
    const proposals = propose(['name@example.org'], 'first@example.net', false, [EARLIER]);
    expect(proposals.asked).toEqual([{ old: 'name@example.org', provider: null, why: 'otherDomain', follows: [EARLIER] }]);
  });

  it('is named with no question that it does not end at, and where there is none nothing is named', () => {
    const proposals = propose(['name@example.org', 'other@example.org'], 'first@example.net', true, [EARLIER]);
    expect(proposals.asked.map((a) => [a.old, a.follows])).toEqual([
      ['name@example.org', [EARLIER]],
      ['other@example.org', undefined],
    ]);
  });

  it.each(['en', 'nl'] as const)('is said before the answer, and the question is described by it too (%s)', (locale) => {
    globalThis.localStorage.setItem('ownpace.locale', locale);
    renderStep(propose(['name@example.org'], 'first@example.net', false, [EARLIER]), 'first@example.net');
    expect(screen.getByText(said[locale])).toBeInTheDocument();
    const group = screen.getByRole('group');
    // After the line about the other domain, which the question had already.
    expect(group).toHaveAccessibleDescription(`${otherDomain[locale]} ${said[locale]}`);
    for (const radio of within(group).getAllByRole('radio')) expect(radio).not.toBeChecked();
  });

  it('is not said where the new address is that row’s own old one: it would not move', () => {
    renderStep(propose(['name@example.org'], 'older@provider.example', true, [EARLIER]), 'older@provider.example');
    expect(screen.getByRole('group')).toBeInTheDocument();
    expect(screen.queryByText(/gets it too/)).not.toBeInTheDocument();
  });

  // GOING BACK (2026-12-27). The new address is that row's own old one:
  // somebody who left older@provider.example for name@example.org and goes
  // back. The row does not move on, the table takes no row the other way
  // round, and until this day the step said nothing: the refusal came when
  // Start wrote the change, with a sentence that was no way out.
  describe('where the new address is that row’s own old one: somebody going back', () => {
    const turned = {
      en: 'older@provider.example now becomes name@example.org. To go back to older@provider.example, first remove that change under Address changes.',
      nl: 'older@provider.example wordt nu name@example.org. Wilt u terug naar older@provider.example, verwijder die wijziging dan eerst onder Adreswijzigingen.',
    };

    it.each(['en', 'nl'] as const)('says what stands and the way out before the answer, and the question is described by it (%s)', (locale) => {
      globalThis.localStorage.setItem('ownpace.locale', locale);
      renderStep(propose(['name@example.org'], 'older@provider.example', true, [EARLIER]), 'older@provider.example');
      expect(screen.getByText(turned[locale])).toBeInTheDocument();
      const group = screen.getByRole('group');
      expect(group).toHaveAccessibleDescription(turned[locale]);
      for (const radio of within(group).getAllByRole('radio')) expect(radio).not.toBeChecked();
    });

    it('reads the new address by its key: other letters are the same address', () => {
      renderStep(propose(['name@example.org'], 'Older@Provider.Example', true, [EARLIER]), 'Older@Provider.Example');
      expect(screen.getByText(turned.en)).toBeInTheDocument();
    });

    it('names the table by the heading it has on screen, in each language', () => {
      // The words the sentences above end with are the dictionary's own heading.
      expect(turned.en.endsWith(`under ${STRINGS.en['addresses.table.heading']}.`)).toBe(true);
      expect(turned.nl.endsWith(`onder ${STRINGS.nl['addresses.table.heading']}.`)).toBe(true);
    });

    it('says nothing of the kind for any other new address, where the row moves on', () => {
      renderStep(propose(['name@example.org'], 'first@example.net', false, [EARLIER]), 'first@example.net');
      expect(screen.queryByText(/To go back to/)).not.toBeInTheDocument();
      expect(screen.getByText(said.en)).toBeInTheDocument();
    });

    it('says it for the address that is typed, once it is that one, and no longer when it is another', () => {
      const typedAs = (typed: string) =>
        render(
          <LocaleProvider>
            <AddressStep
              proposals={propose(['name@example.org'], 'first@example.net', false, [EARLIER])}
              newLogin="first@example.net"
              answers={{ 'name@example.org': { choice: 'another', typed } }}
              onAnswer={() => undefined}
              others={[]}
              onOthers={() => undefined}
              failures={[]}
            />
          </LocaleProvider>,
        );
      const back = typedAs(' older@provider.example ');
      expect(screen.getByText(turned.en)).toBeInTheDocument();
      expect(screen.queryByText(said.en)).not.toBeInTheDocument();
      back.unmount();
      typedAs('elsewhere@example.net');
      expect(screen.queryByText(turned.en)).not.toBeInTheDocument();
      expect(screen.getByText(said.en)).toBeInTheDocument();
    });
  });

  it('moves on to an address, and never to its own old one or to what is no address', () => {
    expect(movesOnTo(EARLIER, 'first@example.net')).toBe(true);
    expect(movesOnTo(EARLIER, ' Older@Provider.Example ')).toBe(false);
    expect(movesOnTo(EARLIER, 'not an address')).toBe(false);
    expect(movesOnTo(EARLIER, '')).toBe(false);
    expect(movesOnTo(EARLIER, undefined)).toBe(false);
  });
});
