// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Team & organisation (0026 T2 — the stub replaced by a real screen).
 *
 * What these tests pin: the role split (owner/admin operate, member/viewer
 * read), the server's refusals rendering VERBATIM (the guards live there —
 * "Cannot demote the last owner" is the server's finding, not ours), removal
 * being a two-step armed action, and the client-side pre-emptions the screen
 * IS allowed to make (no owner option for an admin, no remove button on your
 * own row, and no role select and no remove button for an admin on an owner's
 * row: 0137 T3 (c), held by
 * `a-role-that-promises-less-than-it-allows.unit.test.tsx`).
 *
 * Owner and admin are the only roles offered (workplan 0137 T7), so every role
 * change below picks one of them; what the select offers, and what a row that
 * already holds `member` shows, is held by
 * `a-role-that-promises-less-than-it-allows.unit.test.tsx`.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const {
  tenantGet,
  tenantUpdate,
  tenantSetNotifications,
  tenantSetContact,
  memberList,
  memberInvite,
  memberUpdateRole,
  memberRemove,
  memberResend,
  auth,
} =
  vi.hoisted(() => ({
    tenantGet: vi.fn(),
    tenantUpdate: vi.fn(),
    tenantSetNotifications: vi.fn(),
    tenantSetContact: vi.fn(),
    memberList: vi.fn(),
    memberInvite: vi.fn(),
    memberUpdateRole: vi.fn(),
    memberRemove: vi.fn(),
    memberResend: vi.fn(),
    auth: {
      user: { id: 'user-owner', email: 'owner@acme.nl', name: 'Owner', role: 'owner' },
      tenantId: 'acme',
    },
  }));

vi.mock('../services/mapping-service', () => ({
  tenantApi: {
    get: tenantGet,
    update: tenantUpdate,
    setNotifications: tenantSetNotifications,
    setContact: tenantSetContact,
  },
  memberApi: {
    list: memberList,
    invite: memberInvite,
    updateRole: memberUpdateRole,
    remove: memberRemove,
    resend: memberResend,
  },
}));

// The organisation's address changes (0168 §6.3) hold nothing here; their
// section has a test of its own (`components/AddressChanges.unit.test.tsx`).
vi.mock('../services/address-change-service', () => ({
  fetchAddressChanges: vi.fn(async () => ({ rows: [], door: 'api', file: null })),
}));
// Whose address a row is, chosen from the organisation's people (0168, S6):
// nobody yet, so the picker offers *Nobody* alone, and no request leaves.
vi.mock('../services/operating-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/operating-service.ts')>()),
  fetchPeople: vi.fn(async () => ({ people: [], unassigned: [] })),
}));
// Closing the organisation has a test of its own
// (`an-organisation-its-owner-can-close.unit.test.tsx`).
vi.mock('../components/CloseOrganisation.tsx', () => ({ default: () => null }));
vi.mock('../stores/auth-store', () => ({
  useAuthStore: () => auth,
}));

import Tenants, { couldBeTypedAsAName } from './Tenants.tsx';
import { ORGANISATION_NAME_DOT_SAID, ORGANISATION_NAME_REFUSED_SAID, organisationNameFrom } from '@openmig/shared';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';

const MEMBERS = [
  {
    id: 'm-1',
    tenantId: 'acme',
    userId: 'user-owner',
    email: 'owner@acme.nl',
    role: 'owner',
    status: 'active',
    invitedAt: null,
    joinedAt: '2026-07-01T10:00:00.000Z',
  },
  {
    id: 'm-2',
    tenantId: 'acme',
    userId: 'user-b',
    email: 'collega@acme.nl',
    role: 'admin',
    status: 'invited',
    invitedAt: '2026-08-01T09:00:00.000Z',
    joinedAt: null,
  },
];

function renderScreen() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <Tenants />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.user = { id: 'user-owner', email: 'owner@acme.nl', name: 'Owner', role: 'owner' };
  auth.tenantId = 'acme';
  tenantGet.mockResolvedValue({ id: 'acme', name: 'Acme BV', slug: 'acme-bv', createdAt: '2026-07-01T10:00:00.000Z' });
  memberList.mockResolvedValue(MEMBERS);
});

describe('the member list', () => {
  it('shows every member with role and status words from the dictionary', async () => {
    renderScreen();

    expect(await screen.findByText('collega@acme.nl')).toBeInTheDocument();
    expect(screen.getByText('Acme BV')).toBeInTheDocument();
    // The owner's row marks itself.
    expect(screen.getByText('(you)')).toBeInTheDocument();
    // Status is the dictionary's word, not the enum value. ("Invited" is the
    // column heading, the badge, and each member's date label, which stands
    // in for the hidden headings on a phone.)
    expect(screen.getByRole('columnheader', { name: 'Invited' })).toBeInTheDocument();
    expect(screen.getAllByText('Invited')).toHaveLength(2 + MEMBERS.length);
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('keeps the member list working when the tenant read fails', async () => {
    tenantGet.mockRejectedValue(new Error('boom'));
    renderScreen();

    expect(
      await screen.findByText(/Could not read the organisation's details/),
    ).toBeInTheDocument();
    expect(await screen.findByText('collega@acme.nl')).toBeInTheDocument();
  });

  it('names the buttons’ column for a screen reader, which axe found empty', async () => {
    renderScreen();
    await screen.findByText('collega@acme.nl');
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument();
  });

  it('is one list on a phone, not a table that scrolls sideways, and each button is in it once', async () => {
    renderScreen();
    await screen.findByText('collega@acme.nl');

    const table = screen.getByRole('table');
    // Nothing around it scrolls sideways: Send again, Remove and the dates sat
    // out of sight behind a scroll that gave no sign of itself.
    for (let el = table.parentElement; el; el = el.parentElement) {
      expect(el.className ?? '').not.toContain('overflow-x-auto');
    }
    // A table from 640 pixels; below that each member is a block of its own.
    expect(table.className).toContain('block');
    expect(table.className).toContain('sm:table');
    // One DOM at every width, so every control is found once.
    expect(screen.getAllByRole('button', { name: 'Send again' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(1);
    // Below 640 pixels the headings are hidden, so each date says its own.
    const row = screen.getByText('collega@acme.nl').closest('tr')!;
    expect(within(row).getByText('Joined')).toHaveClass('sm:hidden');
  });

  it('gives the page its own h1 when the session has no organisation', () => {
    auth.tenantId = null as unknown as string;
    renderScreen();
    expect(screen.getByRole('heading', { level: 1, name: 'Team & organisation' })).toBeInTheDocument();
    expect(screen.getByText('No organisation in this session.')).toBeInTheDocument();
  });
});

describe('inviting', () => {
  it('sends email + role and refreshes the list', async () => {
    memberInvite.mockResolvedValue({ ...MEMBERS[1], id: 'm-3', email: 'nieuw@acme.nl' });
    renderScreen();
    await screen.findByText('collega@acme.nl');

    await userEvent.type(screen.getByLabelText('Email address'), 'nieuw@acme.nl');
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'admin');
    await userEvent.click(screen.getByRole('button', { name: /Invite/ }));

    await waitFor(() =>
      expect(memberInvite).toHaveBeenCalledWith('acme', { email: 'nieuw@acme.nl', role: 'admin' }),
    );
    // Invalidation re-reads the list.
    await waitFor(() => expect(memberList).toHaveBeenCalledTimes(2));
  });

  // 0156 T3: the invitation is mailed, and the form says what became of the
  // mail, because every outcome but the first leaves telling them to you.
  it.each([
    ['sent', 'Invitation emailed to nieuw@acme.nl.'],
    ['off', 'Invitation saved for nieuw@acme.nl, but this deployment sends no email: tell them yourself.'],
    ['failed', 'Invitation saved for nieuw@acme.nl, but its email could not be sent. Send it again, or tell them yourself.'],
    ['limited', "Invitation saved for nieuw@acme.nl, but today's invitation emails are used up. Send it again tomorrow, or tell them yourself."],
  ])('says what became of the mail when it was %s', async (notified, said) => {
    memberInvite.mockResolvedValue({ ...MEMBERS[1], id: 'm-3', email: 'nieuw@acme.nl', notified });
    renderScreen();
    await screen.findByText('collega@acme.nl');

    await userEvent.type(screen.getByLabelText('Email address'), 'nieuw@acme.nl');
    await userEvent.click(screen.getByRole('button', { name: /Invite/ }));

    expect(await screen.findByText(said)).toBeInTheDocument();
  });

  it('no longer says that no email goes out', async () => {
    renderScreen();
    await screen.findByText('collega@acme.nl');
    expect(screen.queryByText(/No email yet/)).not.toBeInTheDocument();
    expect(screen.getByText(/We email them where to sign in/)).toBeInTheDocument();
  });

  it('points to where the invited appear: the member list is above the form, not below', async () => {
    renderScreen();
    await screen.findByText('collega@acme.nl');
    expect(screen.getByText('We email them where to sign in; they appear above as invited.')).toBeInTheDocument();
    expect(STRINGS.nl['tenants.invite.hint']).toBe('De genodigde krijgt een mail over aanmelden en staat hierboven als uitgenodigd.');
  });

  it('says under a pale Invite that an address comes first, and stops once one is typed (0189 T7, g)', async () => {
    renderScreen();
    await screen.findByText('collega@acme.nl');
    const invite = screen.getByRole('button', { name: /Invite/ });
    expect(invite).toBeDisabled();
    expect(invite).toHaveAccessibleDescription('Fill in an email address first.');
    await userEvent.type(screen.getByLabelText('Email address'), 'dubbel@acme.nl');
    expect(invite).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText('Fill in an email address first.')).toBeNull();
  });

  it("renders the server's refusal verbatim when the invite fails", async () => {
    memberInvite.mockRejectedValue({
      response: { data: { error: 'invalid_body', message: 'Failed to invite member' } },
    });
    renderScreen();
    await screen.findByText('collega@acme.nl');

    await userEvent.type(screen.getByLabelText('Email address'), 'dubbel@acme.nl');
    await userEvent.click(screen.getByRole('button', { name: /Invite/ }));

    expect(await screen.findByText('Failed to invite member')).toBeInTheDocument();
  });
});

describe('an open invitation, mailed again (0156 T3)', () => {
  it('offers Send again on an invitation this page made, and says what became of it', async () => {
    memberResend.mockResolvedValue('sent');
    renderScreen();
    await screen.findByText('collega@acme.nl');

    await userEvent.click(screen.getByRole('button', { name: 'Send again' }));

    await waitFor(() => expect(memberResend).toHaveBeenCalledWith('acme', 'm-2'));
    expect(await screen.findByText('Invitation emailed to collega@acme.nl.')).toBeInTheDocument();
  });

  it("renders the server's refusal verbatim, such as sending again too soon", async () => {
    memberResend.mockRejectedValue({
      response: {
        data: {
          error: 'too_soon',
          message: 'This invitation was emailed less than 10 minutes ago. Send it again in 7 minute(s).',
        },
      },
    });
    renderScreen();
    await screen.findByText('collega@acme.nl');

    await userEvent.click(screen.getByRole('button', { name: 'Send again' }));

    expect(await screen.findByText(/Send it again in 7 minute/)).toBeInTheDocument();
  });

  it('offers no Send again on a granted access request, an active member or a declined one', async () => {
    memberList.mockResolvedValue([
      MEMBERS[0],
      { ...MEMBERS[1], origin: 'requested' },
      { ...MEMBERS[1], id: 'm-4', email: 'nee@acme.nl', status: 'declined' },
    ]);
    renderScreen();
    await screen.findByText('nee@acme.nl');

    expect(screen.queryByRole('button', { name: 'Send again' })).not.toBeInTheDocument();
    // A declined invitation is a row like the others (it made the whole
    // list unreadable while the schema did not know the status).
    expect(screen.getByText('Declined')).toBeInTheDocument();
  });
});

describe('changing a role', () => {
  it("renders the server's guard verbatim — the last-owner rule is the server's finding", async () => {
    memberUpdateRole.mockRejectedValue({
      response: { data: { error: 'last_owner', message: 'Cannot demote the last owner' } },
    });
    renderScreen();
    await screen.findByText('collega@acme.nl');

    await userEvent.selectOptions(screen.getByLabelText('Role owner@acme.nl'), 'admin');
    // This is the owner's OWN row, so the change is armed first (0039 T5) —
    // the server's refusal arrives after the confirm.
    await userEvent.click(screen.getByRole('button', { name: 'Confirm role change' }));

    expect(await screen.findByText('Cannot demote the last owner')).toBeInTheDocument();
    expect(memberUpdateRole).toHaveBeenCalledWith('acme', 'm-1', 'admin');
  });

  it('offers an admin no owner option — the one grant the server would refuse anyway', async () => {
    auth.user = { id: 'user-b', email: 'collega@acme.nl', name: 'B', role: 'admin' };
    renderScreen();
    await screen.findByText('collega@acme.nl');

    const select = screen.getByLabelText('Role collega@acme.nl');
    const owner = Array.from(select.querySelectorAll('option')).find(
      (o) => o.value === 'owner',
    ) as HTMLOptionElement;
    expect(owner.disabled).toBe(true);
  });
});

describe('removing', () => {
  it('is a two-step armed action: first click arms, second click acts', async () => {
    memberRemove.mockResolvedValue(undefined);
    renderScreen();
    await screen.findByText('collega@acme.nl');

    const removeButton = screen.getByRole('button', { name: 'Remove' });
    // Nothing is said of their links before a removal is armed.
    const links = 'Removing them also ends the links they made that still work. A progress page that somebody got by giving access stays.';
    expect(screen.queryByText(links)).toBeNull();
    await userEvent.click(removeButton);
    expect(memberRemove).not.toHaveBeenCalled();
    // Armed: what the second press also does is said before it (the owner, 2026-12-24).
    expect(screen.getByText(links)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm remove' }));
    await waitFor(() => expect(memberRemove).toHaveBeenCalledWith('acme', 'm-2'));
  });

  it('offers no remove button on your own row', async () => {
    renderScreen();
    await screen.findByText('collega@acme.nl');

    // Two manageable rows, ONE remove button — the self row has none.
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(1);
  });
});

describe('the read-only roles', () => {
  // No row can hold a role below admin since managed migration 0078, and
  // `viewer` was one: it stands here for a role that is neither owner nor
  // admin, which this page still gives no control.
  it('gives a viewer the list without any controls', async () => {
    auth.user = { id: 'user-v', email: 'kijker@acme.nl', name: 'V', role: 'viewer' };
    renderScreen();
    await screen.findByText('collega@acme.nl');

    expect(screen.getByText(/Your role here is read-only/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Invite/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    // No role select on any member row — the read-only rule this test is
    // about. (The email-summary card renders its selects DISABLED rather than
    // hiding them: what the organization has chosen is worth seeing even when
    // changing it is not yours to do.)
    expect(screen.queryByRole('combobox', { name: /^Role / })).not.toBeInTheDocument();
    // The role still shows, as text.
    expect(screen.getByText('Admin')).toBeInTheDocument();
  });
});

/**
 * The email-summary card (workplan 0030 T4).
 *
 * The point of the card is that the value on screen is the value the morning
 * digest job will act on. So what is pinned is: the stored preference is what
 * shows, a save sends the CLOSED values the job understands, a failed save
 * does not leave a setting nobody has on screen, a viewer cannot change it,
 * and a tenant read that FAILED disables the controls rather than offering a
 * default that would overwrite something unseen.
 */
describe('the email summary preference', () => {
  it('shows what is stored, not the default', async () => {
    tenantGet.mockResolvedValue({
      id: 'acme',
      name: 'Acme BV',
      slug: 'acme-bv',
      settings: { notifications: { digest: 'daily', locale: 'nl' } },
      createdAt: '2026-07-01T10:00:00.000Z',
    });
    renderScreen();
    // Wait for the tenant read, not just for the control: the card renders
    // (disabled) while the query is in flight.
    await screen.findByText('Acme BV');

    expect((screen.getByLabelText('Summary') as HTMLSelectElement).value).toBe('daily');
    expect((screen.getByLabelText('Language') as HTMLSelectElement).value).toBe('nl');
  });

  it('falls back to the shared default when nothing is stored', async () => {
    renderScreen();
    await screen.findByText('Acme BV');
    const cadence = screen.getByLabelText('Summary') as HTMLSelectElement;
    // Weekly, and emphatically not "off": a tenant that never chose still
    // hears from us.
    expect(cadence.value).toBe('weekly');
  });

  it('saves the choice and shows what the server stored', async () => {
    tenantSetNotifications.mockResolvedValue({ digest: 'off', locale: 'en' });
    renderScreen();
    await screen.findByText('collega@acme.nl');

    await userEvent.selectOptions(screen.getByLabelText('Summary'), 'off');

    await waitFor(() =>
      expect(tenantSetNotifications).toHaveBeenCalledWith('acme', {
        digest: 'off',
        locale: 'en',
      }),
    );
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
  });

  it('puts the control back and shows the server’s words when a save fails', async () => {
    tenantSetNotifications.mockRejectedValue({
      response: { data: { message: 'Only an owner or admin may change this' } },
    });
    renderScreen();
    await screen.findByText('collega@acme.nl');

    await userEvent.selectOptions(screen.getByLabelText('Summary'), 'daily');

    // Verbatim (the prose boundary), and the select is back on the stored
    // value — leaving "daily" on screen would show a setting nobody has.
    expect(await screen.findByText('Only an owner or admin may change this')).toBeInTheDocument();
    await waitFor(() =>
      expect((screen.getByLabelText('Summary') as HTMLSelectElement).value).toBe('weekly'),
    );
  });

  it('is read-only for a member', async () => {
    auth.user = { id: 'user-b', email: 'collega@acme.nl', name: 'B', role: 'member' };
    renderScreen();
    await screen.findByText('Acme BV');

    expect(screen.getByLabelText('Summary')).toBeDisabled();
    expect(screen.getByLabelText('Language')).toBeDisabled();
  });

  it('offers no control at all when the tenant read failed', async () => {
    tenantGet.mockRejectedValue(new Error('boom'));
    renderScreen();

    // Not a default that a save would then write over something unseen.
    expect(await screen.findByText(/Could not read the setting/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Summary')).not.toBeInTheDocument();
  });
});

describe('self-demotion is armed; other rows stay single-click (0039 T5)', () => {
  it('lowering your OWN role takes a confirm; the first selection changes nothing', async () => {
    memberUpdateRole.mockResolvedValue({ id: 'm-1', tenantId: 'acme', role: 'admin', updatedAt: 'x' });
    renderScreen();

    await screen.findByText('collega@acme.nl');
    await userEvent.selectOptions(screen.getByLabelText('Role owner@acme.nl'), 'admin');

    // Armed, not executed.
    expect(memberUpdateRole).not.toHaveBeenCalled();
    expect(
      await screen.findByText(/lowers your own role/),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm role change' }));
    await waitFor(() =>
      expect(memberUpdateRole).toHaveBeenCalledWith('acme', 'm-1', 'admin'),
    );
  });

  it("demoting someone ELSE stays single-click", async () => {
    // A DEMOTION, of a second owner's row: with owner and admin the only roles
    // on offer (0137 T7), owner -> admin is the one demotion left, and only a
    // demotion tells "arm your own demotion" apart from "arm every demotion".
    // A promotion is never armed for anyone, so it would pass either way.
    memberList.mockResolvedValue([
      ...MEMBERS,
      {
        id: 'm-3',
        tenantId: 'acme',
        userId: 'user-c',
        email: 'mede-eigenaar@acme.nl',
        role: 'owner',
        status: 'active',
        invitedAt: null,
        joinedAt: '2026-07-02T10:00:00.000Z',
      },
    ]);
    memberUpdateRole.mockResolvedValue({ id: 'm-3', tenantId: 'acme', role: 'admin', updatedAt: 'x' });
    renderScreen();

    await screen.findByText('mede-eigenaar@acme.nl');
    await userEvent.selectOptions(screen.getByLabelText('Role mede-eigenaar@acme.nl'), 'admin');

    await waitFor(() =>
      expect(memberUpdateRole).toHaveBeenCalledWith('acme', 'm-3', 'admin'),
    );
    expect(memberUpdateRole).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/lowers your own role/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm role change' })).not.toBeInTheDocument();
  });
});


/**
 * The organisation's phone number (workplan 0108 T8a, the owner's decision of
 * 2026-09-23): optional, set here, shown on the grant page. The value on screen
 * is read through the grant page's own reader, and a save shows what the
 * server STORED.
 */
describe("the organisation's phone number", () => {
  const withPhone = (contactPhone: string) =>
    tenantGet.mockResolvedValue({
      id: 'acme',
      name: 'Acme BV',
      slug: 'acme-bv',
      settings: { contactPhone },
      createdAt: '2026-07-01T10:00:00.000Z',
    });

  it('shows the stored number, saves a new one, and shows what was stored', async () => {
    withPhone('+31 20 123 4567');
    tenantSetContact.mockResolvedValue('+31 6 1234 5678');
    renderScreen();
    const field = await screen.findByLabelText('Phone number');
    await waitFor(() => expect(field).toHaveValue('+31 20 123 4567'));
    expect(screen.getByText('Optional; shown to people you send a grant link to.')).toBeInTheDocument();

    await userEvent.clear(field);
    await userEvent.type(field, '+31 6  1234 5678');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(tenantSetContact).toHaveBeenCalledWith('acme', '+31 6  1234 5678'));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    // The server's spacing, not the typed one.
    expect(field).toHaveValue('+31 6 1234 5678');
  });

  it('clears it with an empty field, because it is optional', async () => {
    withPhone('+31 20 123 4567');
    tenantSetContact.mockResolvedValue(null);
    renderScreen();
    const field = await screen.findByLabelText('Phone number');
    await waitFor(() => expect(field).toHaveValue('+31 20 123 4567'));
    await userEvent.clear(field);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(tenantSetContact).toHaveBeenCalledWith('acme', null));
  });

  it("shows the server's sentence when it refuses, verbatim", async () => {
    tenantSetContact.mockRejectedValue({
      response: { data: { message: 'That is not a phone number this page can show.' } },
    });
    renderScreen();
    const field = await screen.findByLabelText('Phone number');
    await userEvent.type(field, 'Call IT');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('That is not a phone number this page can show.')).toBeInTheDocument();
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument();
  });

  it('lets a viewer read it and not change it', async () => {
    auth.user = { id: 'user-v', email: 'kijker@acme.nl', name: 'V', role: 'viewer' };
    withPhone('+31 20 123 4567');
    renderScreen();
    expect(await screen.findByText('+31 20 123 4567')).toBeInTheDocument();
    expect(screen.queryByLabelText('Phone number')).not.toBeInTheDocument();
  });

  it('says none is given, rather than a blank, and never shows a stored sentence', async () => {
    auth.user = { id: 'user-v', email: 'kijker@acme.nl', name: 'V', role: 'viewer' };
    // What the grant page would refuse to show is shown here as none, too.
    withPhone('Call IT, they know about this');
    renderScreen();
    expect(await screen.findByText('None given.')).toBeInTheDocument();
    expect(screen.queryByText('Call IT, they know about this')).not.toBeInTheDocument();
  });
});

/**
 * A REFUSED INVITATION, IN THE READER'S LANGUAGE (workplan 0182 T3). The
 * members' doors refuse a body their schema does not take through
 * `refuseInvalid`: its sentence is the schema's English summed up for a
 * program, beside the issues as `details`. The page said its own line for that
 * refusal before it carried a sentence, in the reader's language, and still
 * does; a refusal written for the person keeps its sentence.
 */
describe('a refused invitation, in the reader’s language', () => {
  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  async function invite(locale: 'en' | 'nl') {
    window.localStorage.setItem('ownpace.locale', locale);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <Tenants />
        </QueryClientProvider>
      </LocaleProvider>,
    );
    await screen.findByText('collega@acme.nl');
    await userEvent.type(screen.getByLabelText(STRINGS[locale]['tenants.invite.email']), 'dubbel@acme.nl');
    await userEvent.click(screen.getByRole('button', { name: new RegExp(STRINGS[locale]['tenants.invite.submit']) }));
  }

  it.each(['en', 'nl'] as const)('a validation’s refusal says the page’s own line, in %s', async (locale) => {
    memberInvite.mockRejectedValue({
      response: {
        status: 400,
        data: {
          error: 'invalid_body',
          message: 'Invalid email address',
          details: [{ code: 'invalid_format', path: ['email'], message: 'Invalid email address' }],
        },
      },
    });
    await invite(locale);

    expect(await screen.findByText(STRINGS[locale]['common.requestFailed'])).toBeInTheDocument();
    expect(screen.queryByText('Invalid email address')).not.toBeInTheDocument();
  });

  it.each(['en', 'nl'] as const)('a refusal written for the person keeps its sentence, in %s', async (locale) => {
    const said =
      'dubbel@acme.nl already has an open invitation (as admin). Use Send again on that row, or remove it first if you want a new one.';
    memberInvite.mockRejectedValue({ response: { status: 409, data: { error: 'already_invited', message: said } } });
    await invite(locale);

    expect(await screen.findByText(said)).toBeInTheDocument();
  });
});

/**
 * Renaming the organisation, and an organisation nobody named (2026-12-26).
 *
 * An organisation nobody named is called after what its first person wrote,
 * in the end their address, and the rename door refuses an address. The box
 * used to start with the stored name whatever it was, so for such an
 * organisation it started with what its own door refuses: the fault that kept
 * the operator's card from letting anybody in that morning, one screen on.
 * Nothing tested renaming at all.
 *
 * What is held: the box starts from a name that could be typed today and
 * empty from one that could not, the rule is said under the box before the
 * door can say it, and whoever can rename such an organisation is told once
 * why a name is worth giving.
 */
describe('renaming the organisation', () => {
  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  const calledAfterAnAddress = 'anna@voorbeeld.nl';
  const called = (name: string) =>
    tenantGet.mockResolvedValue({ id: 'acme', name, slug: 'acme-bv', createdAt: '2026-07-01T10:00:00.000Z' });
  const rename = () => userEvent.click(screen.getByRole('button', { name: 'Rename' }));
  const box = () => screen.getByRole('textbox', { name: 'Organisation' });
  const save = () => screen.getByRole('button', { name: 'Save name' });

  it('starts from the name it has, says the rule before the door can, and sends what is typed', async () => {
    tenantUpdate.mockResolvedValue({ id: 'acme', name: 'Acme' });
    renderScreen();
    await screen.findByText('Acme BV');
    await rename();

    expect(box()).toHaveValue('Acme BV');
    expect(box()).toHaveAccessibleDescription(STRINGS.en['tenants.org.renameHint']);
    expect(box()).toHaveAttribute('maxlength', '80');
    await userEvent.clear(box());
    await userEvent.type(box(), '  Acme  ');
    await userEvent.click(save());

    expect(tenantUpdate).toHaveBeenCalledWith('acme', { name: 'Acme' });
  });

  it.each([
    ['its first person’s address, as an organisation nobody named is', calledAfterAnAddress],
    ['a web address', 'jansen.nl'],
    ['longer than a name may be', 'F'.repeat(81)],
  ])('starts empty when it is called %s, which its own door refuses', async (_what, stored) => {
    called(stored);
    tenantUpdate.mockResolvedValue({ id: 'acme', name: 'Familie Jansen' });
    renderScreen();
    await screen.findByText(stored);
    await rename();

    // Not the stored name: sent back unchanged, or with one letter changed,
    // it is refused. And nothing can be saved until a name is typed.
    expect(box()).toHaveValue('');
    expect(save()).toBeDisabled();
    await userEvent.type(box(), 'Familie Jansen');
    await userEvent.click(save());

    expect(tenantUpdate).toHaveBeenCalledWith('acme', { name: 'Familie Jansen' });
  });

  it('tells whoever can rename it that invitations leave such a name out, with the rule behind the fold', async () => {
    called(calledAfterAnAddress);
    renderScreen();

    expect(await screen.findByText(STRINGS.en['tenants.org.notAName'])).toBeVisible();
    // The sentence every door answers, and not a second wording of the rule.
    expect(screen.getByText(ORGANISATION_NAME_REFUSED_SAID.en)).not.toBeVisible();
  });

  it('says both in Dutch to a Dutch reader', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    called(calledAfterAnAddress);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <Tenants />
        </QueryClientProvider>
      </LocaleProvider>,
    );

    expect(await screen.findByText(STRINGS.nl['tenants.org.notAName'])).toBeVisible();
    expect(screen.getByText(ORGANISATION_NAME_REFUSED_SAID.nl)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: STRINGS.nl['tenants.org.rename'] }));
    expect(screen.getByRole('textbox', { name: STRINGS.nl['tenants.org.heading'] })).toHaveAccessibleDescription(
      STRINGS.nl['tenants.org.renameHint'],
    );
  });

  it('says nothing of the kind about a name that is one', async () => {
    renderScreen();
    await screen.findByText('Acme BV');

    expect(screen.queryByText(STRINGS.en['tenants.org.notAName'])).not.toBeInTheDocument();
  });

  it('nor to somebody who cannot rename it', async () => {
    auth.user = { id: 'user-v', email: 'kijker@acme.nl', name: 'V', role: 'viewer' };
    called(calledAfterAnAddress);
    renderScreen();
    await screen.findByText(calledAfterAnAddress);

    expect(screen.queryByText(STRINGS.en['tenants.org.notAName'])).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename' })).not.toBeInTheDocument();
  });

  // The door answers with the rule's own verdict (`tenants/index.ts`), and so
  // does this stand-in: a sentence written here by hand is what its writer
  // believes the door says, and since 2026-12-27 the door has two.
  const refusedAsTheDoorDoes = (typed: string) => {
    const verdict = organisationNameFrom(typed);
    if (verdict.ok) throw new Error(`the rule takes ${typed}: nothing to refuse`);
    tenantUpdate.mockRejectedValue({
      response: {
        status: 400,
        data: { error: verdict.code, message: verdict.said.en, messageNl: verdict.said.nl },
      },
    });
    return verdict.said;
  };

  it.each([
    ['an address', calledAfterAnAddress, ORGANISATION_NAME_REFUSED_SAID],
    ['a dot between two words and nothing else: what to do about it', 'Fam.Jansen', ORGANISATION_NAME_DOT_SAID],
  ])('shows the door’s own sentence when it refuses %s, and keeps what was typed', async (_what, typed, sentence) => {
    expect(refusedAsTheDoorDoes(typed)).toEqual(sentence);
    renderScreen();
    await screen.findByText('Acme BV');
    await rename();
    await userEvent.clear(box());
    await userEvent.type(box(), typed);
    await userEvent.click(save());

    expect(await screen.findByText(sentence.en)).toBeVisible();
    expect(box()).toHaveValue(typed);
  });

  it('shows it in Dutch to somebody who reads Dutch', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    refusedAsTheDoorDoes('Fam.Jansen');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <Tenants />
        </QueryClientProvider>
      </LocaleProvider>,
    );
    await screen.findByText('Acme BV');
    await userEvent.click(screen.getByRole('button', { name: STRINGS.nl['tenants.org.rename'] }));
    const dutchBox = screen.getByRole('textbox', { name: STRINGS.nl['tenants.org.heading'] });
    await userEvent.clear(dutchBox);
    await userEvent.type(dutchBox, 'Fam.Jansen');
    await userEvent.click(screen.getByRole('button', { name: STRINGS.nl['tenants.org.renameSave'] }));

    expect(await screen.findByText(ORGANISATION_NAME_DOT_SAID.nl)).toBeVisible();
  });

  it('reads a stored name with the rule its door has, not with one of its own', () => {
    expect(couldBeTypedAsAName('Familie Jansen')).toBe(true);
    expect(couldBeTypedAsAName('Acme BV')).toBe(true);
    for (const stored of [calledAfterAnAddress, 'jansen.nl', 'www.jansen', 'F'.repeat(81), 'two\nlines', '   ']) {
      expect(couldBeTypedAsAName(stored), stored).toBe(false);
    }
  });
});
