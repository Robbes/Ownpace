// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Team & organisation (the managed edition's tenants entry).
 *
 * Membership IS authorization here — `authenticate` takes the caller's role
 * from their `tenant_member` row (workplan 0020 T1) — so this screen is where
 * access is granted, changed and revoked. It replaced a 14-line stub the nav
 * had linked to since the beginning (0026 T2, owner decision 2026-08-02: the
 * broken admin surface was deleted, this one was kept and built).
 *
 * The guards live on the SERVER (last-owner demotion/removal, owner grants
 * being owner-only, changing or removing an owner being owner-only (0137 T3),
 * self-removal) and their refusals render VERBATIM — the client only
 * pre-empts what it can know for certain: an admin's role select
 * offers no owner option, an admin gets no role select and no remove button on
 * an owner's row (0137 T3 (c)), and your own row offers no remove button.
 * Everything else is the server's call.
 *
 * Owner and admin are the only roles there are (workplan 0137 T7; managed
 * migration 0078). `member` and `viewer` promised less than they allowed, and
 * are gone: a member became an admin, and somebody who should only watch is
 * given a progress link.
 *
 * Inviting creates the membership row and mails the invited person where to
 * sign in, and with which address (workplan 0156 T3; until 2026-10-03 the form
 * said "No email yet; tell them yourself", which was true). The answer says
 * what became of the mail — sent, not sent because this installation sends
 * none, failed, or over the day's allowance — and the form says it, because
 * every outcome but the first leaves telling them to the inviter. An open
 * invitation this page made can be mailed again from its row.
 *
 * The email-summary card is 0030 T4: how often this organisation is emailed a
 * summary of what is waiting, read every morning by the `managed-digest` task.
 * Owner/admin only, like every other change here.
 *
 * The last section closes the organisation, or reopens it while it still can
 * be (0144 T8), and only an owner has it (`CloseOrganisation`).
 *
 * THE MEMBERS TABLE IS ONE LIST ON A PHONE. Below 640 pixels each member is a
 * block of its own: the address, then role and status side by side, the two
 * dates each with its own label, and the buttons on a line of their own. It
 * used to scroll sideways, with no sign that it did, and Send again, Remove
 * and both dates sat out of sight. It is one DOM at every width (the pattern
 * `MigrationReport` uses), so every button is in it once.
 */

import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Pencil, UserPlus } from 'lucide-react';
import {
  tenantApi,
  memberApi,
  type InvitationMailOutcome,
  type Member,
  type TenantNotificationPrefs,
} from '../services/mapping-service.ts';
// The SAME readers the API, the digest task and the grant page use, so what
// this screen shows and what they act on cannot be two different answers.
import {
  ORGANISATION_NAME_MAX_LENGTH,
  ORGANISATION_NAME_REFUSED_SAID,
  organisationNameFrom,
  readTenantNotificationPrefs,
  readTenantContactPhone,
} from '@openmig/shared';
import { useAuthStore } from '../stores/auth-store.ts';
import { useLocale, useFormatters } from '../i18n/index.tsx';
import { Hint } from '../components/Hint.tsx';
import type { StringKey } from '../i18n/index.tsx';
import { ownerOrAdminOnly } from '../services/api.ts';
import { sentenceForThePerson } from '../services/refusal-words.ts';
import { AddressChanges } from '../components/AddressChanges.tsx';
import CloseOrganisation from '../components/CloseOrganisation.tsx';
import PaleBecause from '../components/PaleBecause.tsx';
import { isAlpha } from '../components/AlphaNote.tsx';

/** The two roles there are (0137 T7), in the order a row's choice lists them. */
const ROLES: ReadonlyArray<Member['role']> = ['owner', 'admin'];

/** For the self-demotion gate only: is the chosen role LOWER than the held
 *  one? (Access breadth, matching the server's own guard ordering.) */
const ROLE_RANK: Record<Member['role'], number> = { owner: 1, admin: 0 };

const STATUS_STYLE: Record<Member['status'], string> = {
  active: 'bg-green-50 text-green-700',
  invited: 'bg-blue-50 text-blue-700',
  declined: 'bg-gray-100 text-gray-500',
  suspended: 'bg-amber-50 text-amber-700',
  removed: 'bg-gray-100 text-gray-500',
};

/** What became of an invitation's mail, in words (0156 T3). */
const MAIL_OUTCOME: Record<InvitationMailOutcome, StringKey> = {
  sent: 'tenants.invite.mail.sent',
  off: 'tenants.invite.mail.off',
  failed: 'tenants.invite.mail.failed',
  limited: 'tenants.invite.mail.limited',
};

/** Green when they have it; amber when telling them is still the inviter's to do. */
const MAIL_OUTCOME_TONE: Record<InvitationMailOutcome, string> = {
  sent: 'text-green-700',
  off: 'text-amber-700',
  failed: 'text-amber-700',
  limited: 'text-amber-700',
};

/**
 * A refusal of your name or number (workplan 0176 T3), by its code, in the
 * reader's language: the server sends the code with the English beside it,
 * as `owner_or_admin_only`. Null for any other failure.
 */
const SENDER_REFUSALS: Readonly<Record<string, StringKey>> = {
  sender_name_refused: 'tenants.sender.name.refused',
  sender_phone_refused: 'tenants.sender.phone.refused',
};

/**
 * The server's own words for a failed request, verbatim (the prose boundary:
 * "Cannot demote the last owner" is a finding, not a frame), in Dutch where it
 * sent the Dutch. The dictionary fallback, in the reader's language, covers
 * transport failures that never reached the server, and a validation's
 * refusal, whose words are the schema's English for a program
 * (`sentenceForThePerson`, workplan 0182 T3).
 */
function errorText(err: unknown, fallback: string, locale: string): string {
  return sentenceForThePerson((err as { response?: { data?: unknown } })?.response?.data, locale) ?? fallback;
}

/**
 * WHETHER WHAT AN ORGANISATION IS CALLED COULD BE TYPED AS ITS NAME TODAY.
 *
 * An organisation nobody named is called after what its first person wrote,
 * in the end their address (the operator's grant and the code door both fall
 * back to it), and one named before 2026-12-25 may hold what the rule of that
 * day refuses. Nothing stored is rewritten, so this page meets such a name.
 *
 * It must not put it in the box. On 2026-12-26 the operator's card did, sent
 * it back as if it were typed, and could let nobody in: a box that starts
 * with what its own door refuses fails for whoever changes one letter of it,
 * or none. So *Rename* starts empty here, and the page says once why a name
 * is worth giving: the invitations leave this one out
 * (`organisationNameForMail`).
 */
export const couldBeTypedAsAName = (stored: string): boolean => organisationNameFrom(stored).ok;

const Tenants: React.FC = () => {
  const { t, locale } = useLocale();
  const senderRefusal = (err: unknown): string | null => {
    const code = (err as { response?: { data?: { error?: unknown } } })?.response?.data?.error;
    const key = typeof code === 'string' ? SENDER_REFUSALS[code] : undefined;
    return key ? t(key) : null;
  };
  const { dateTime } = useFormatters();
  const queryClient = useQueryClient();
  const { user, tenantId } = useAuthStore();
  const canManage = user?.role === 'owner' || user?.role === 'admin';
  const isOwner = user?.role === 'owner';

  const [inviteEmail, setInviteEmail] = React.useState('');
  const inviteNeedsId = React.useId();
  const [inviteRole, setInviteRole] = React.useState<Member['role']>('admin');
  const [inviteBusy, setInviteBusy] = React.useState(false);
  const inviteNeedsAddress = !inviteBusy && !inviteEmail.trim();
  const [inviteError, setInviteError] = React.useState<string | null>(null);
  // What became of the last invitation's mail, said under the form (0156 T3).
  const [inviteMail, setInviteMail] = React.useState<{
    email: string;
    notified: InvitationMailOutcome;
  } | null>(null);
  // The same, per row, after Send again.
  const [rowMail, setRowMail] = React.useState<Record<string, InvitationMailOutcome>>({});
  const [rowErrors, setRowErrors] = React.useState<Record<string, string>>({});
  const [busyRow, setBusyRow] = React.useState<string | null>(null);
  const [armedRemove, setArmedRemove] = React.useState<string | null>(null);
  const [armedSelfDemotion, setArmedSelfDemotion] = React.useState<{
    memberId: string;
    role: Member['role'];
  } | null>(null);
  const [notifyBusy, setNotifyBusy] = React.useState(false);
  const [notifyError, setNotifyError] = React.useState<string | null>(null);
  const [notifySaved, setNotifySaved] = React.useState(false);
  const [notifyDraft, setNotifyDraft] = React.useState<TenantNotificationPrefs | null>(null);
  const [renaming, setRenaming] = React.useState(false);
  const [nameDraft, setNameDraft] = React.useState('');
  const [renameError, setRenameError] = React.useState<string | null>(null);
  // The organisation's phone number (workplan 0108 T8a). Null while the owner
  // has not typed, so the field shows what is stored.
  const [phoneDraft, setPhoneDraft] = React.useState<string | null>(null);
  const [phoneBusy, setPhoneBusy] = React.useState(false);
  const [phoneError, setPhoneError] = React.useState<string | null>(null);
  const [phoneSaved, setPhoneSaved] = React.useState(false);
  // What you say of yourself on a person's page (workplan 0176 T3): null
  // while you have not typed, so each field shows what is stored.
  const [senderName, setSenderName] = React.useState<string | null>(null);
  const [senderPhone, setSenderPhone] = React.useState<string | null>(null);
  const [senderBusy, setSenderBusy] = React.useState(false);
  const [senderError, setSenderError] = React.useState<string | null>(null);
  const [senderSaved, setSenderSaved] = React.useState(false);

  const tenantQuery = useQuery({
    queryKey: ['tenant', tenantId],
    queryFn: () => tenantApi.get(tenantId as string),
    enabled: Boolean(tenantId),
  });

  const membersQuery = useQuery({
    queryKey: ['members', tenantId],
    queryFn: () => memberApi.list(tenantId as string),
    enabled: Boolean(tenantId),
  });

  if (!tenantId) {
    // The page's own h1: the header names it as a line of text, not a heading.
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-gray-900">{t('tenants.title')}</h1>
        <p className="text-gray-500">{t('tenants.noTenant')}</p>
      </div>
    );
  }

  const refetchMembers = () =>
    queryClient.invalidateQueries({ queryKey: ['members', tenantId] });

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteBusy(true);
    setInviteError(null);
    setInviteMail(null);
    try {
      const invited = await memberApi.invite(tenantId, { email: inviteEmail.trim(), role: inviteRole });
      setInviteMail(invited.notified ? { email: invited.email, notified: invited.notified } : null);
      setInviteEmail('');
      setInviteRole('admin');
      await refetchMembers();
    } catch (err) {
      setInviteError(
        ownerOrAdminOnly(err) ? t('tenants.ownerOrAdminOnly') : errorText(err, t('common.requestFailed'), locale),
      );
    } finally {
      setInviteBusy(false);
    }
  };

  const changeRole = async (member: Member, role: Member['role'], isSelf = false) => {
    // Lowering your OWN role is armed like the other access-revoking actions
    // (the Deletions pattern this file already uses for remove): you may not
    // be able to change it back yourself afterwards, which makes it one
    // un-undoable click — while removing someone else takes two (0039 T5).
    // Other-row changes and self-PROMOTION attempts stay single-click (the
    // server refuses what it refuses, verbatim, as before).
    if (isSelf && ROLE_RANK[role] < ROLE_RANK[member.role] && armedSelfDemotion?.role !== role) {
      setArmedSelfDemotion({ memberId: member.id, role });
      return;
    }
    setArmedSelfDemotion(null);
    setBusyRow(member.id);
    setRowErrors((errors) => ({ ...errors, [member.id]: '' }));
    try {
      await memberApi.updateRole(tenantId, member.id, role);
      await refetchMembers();
    } catch (err) {
      setRowErrors((errors) => ({
        ...errors,
        [member.id]: ownerOrAdminOnly(err)
          ? t('tenants.ownerOrAdminOnly')
          : errorText(err, t('common.requestFailed'), locale),
      }));
    } finally {
      setBusyRow(null);
    }
  };

  // Removal revokes access, so it is armed like the other destructive buttons
  // (the Deletions pattern): first click changes the label, second click acts.
  const remove = async (member: Member) => {
    if (armedRemove !== member.id) {
      setArmedRemove(member.id);
      return;
    }
    setArmedRemove(null);
    setBusyRow(member.id);
    setRowErrors((errors) => ({ ...errors, [member.id]: '' }));
    try {
      await memberApi.remove(tenantId, member.id);
      await refetchMembers();
    } catch (err) {
      setRowErrors((errors) => ({
        ...errors,
        [member.id]: errorText(err, t('common.requestFailed'), locale),
      }));
    } finally {
      setBusyRow(null);
    }
  };

  // Mail an open invitation again (0156 T3). One press: it changes nothing
  // but the invited person's inbox, and the server limits how often.
  const resend = async (member: Member) => {
    setBusyRow(member.id);
    setRowErrors((errors) => ({ ...errors, [member.id]: '' }));
    try {
      const notified = await memberApi.resend(tenantId, member.id);
      setRowMail((mail) => ({ ...mail, [member.id]: notified }));
    } catch (err) {
      setRowErrors((errors) => ({
        ...errors,
        [member.id]: errorText(err, t('common.requestFailed'), locale),
      }));
    } finally {
      setBusyRow(null);
    }
  };

  const saveName = async () => {
    setRenameError(null);
    try {
      await tenantApi.update(tenantId, { name: nameDraft.trim() });
      setRenaming(false);
      await queryClient.invalidateQueries({ queryKey: ['tenant', tenantId] });
    } catch (err) {
      setRenameError(errorText(err, t('common.requestFailed'), locale));
    }
  };

  const members = membersQuery.data ?? [];
  // A const binding so the rename button's closure keeps the narrowing below.
  const tenant = tenantQuery.data;
  // Your own row: what a person's page shows of you (0176 T3).
  const mine = members.find((m) => m.userId === user?.id);

  const saveSender = async () => {
    setSenderBusy(true);
    setSenderError(null);
    setSenderSaved(false);
    try {
      const stored = await memberApi.setMine(tenantId, {
        displayName: (senderName ?? mine?.displayName ?? '').trim(),
        phone: (senderPhone ?? mine?.phone ?? '').trim(),
      });
      // What the server stored, which may differ in spacing from what was typed.
      setSenderName(stored.displayName ?? '');
      setSenderPhone(stored.phone ?? '');
      setSenderSaved(true);
      await refetchMembers();
    } catch (err) {
      setSenderError(senderRefusal(err) ?? errorText(err, t('common.requestFailed'), locale));
    } finally {
      setSenderBusy(false);
    }
  };

  /**
   * The organisation's phone number as the grant page would show it: through
   * the shared reader, so a stored value that is not a phone number shows here
   * as none, exactly as it would there.
   */
  const storedPhone = readTenantContactPhone(tenant?.settings);

  const savePhone = async () => {
    setPhoneBusy(true);
    setPhoneError(null);
    setPhoneSaved(false);
    try {
      const typed = (phoneDraft ?? storedPhone ?? '').trim();
      // What the server stored, which may differ in spacing from what was typed.
      const stored = await tenantApi.setContact(tenantId, typed === '' ? null : typed);
      setPhoneDraft(stored ?? '');
      setPhoneSaved(true);
      await queryClient.invalidateQueries({ queryKey: ['tenant', tenantId] });
    } catch (err) {
      setPhoneError(errorText(err, t('common.requestFailed'), locale));
    } finally {
      setPhoneBusy(false);
    }
  };

  /**
   * The stored preference, or the server's default while nothing is stored.
   *
   * The DRAFT wins once a save has answered, so the control shows what was
   * actually stored rather than snapping back to the cached tenant row while
   * the query refetches — a select that flickers to its old value looks like
   * a failed save.
   */
  const prefs: TenantNotificationPrefs =
    notifyDraft ?? readTenantNotificationPrefs(tenant?.settings);

  const saveNotifications = async (next: TenantNotificationPrefs) => {
    setNotifyBusy(true);
    setNotifyError(null);
    setNotifySaved(false);
    // Shown immediately, so the select does not sit on the old value while
    // the request is in flight; replaced by the server's answer below.
    setNotifyDraft(next);
    try {
      setNotifyDraft(await tenantApi.setNotifications(tenantId, next));
      setNotifySaved(true);
      await queryClient.invalidateQueries({ queryKey: ['tenant', tenantId] });
    } catch (err) {
      // Back to what is actually stored: leaving the new value on screen
      // after a failed save would show a setting nobody has.
      setNotifyDraft(null);
      setNotifyError(errorText(err, t('common.requestFailed'), locale));
    } finally {
      setNotifyBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{t('tenants.title')}</h1>
        <p className="text-gray-500 mt-1">{t('tenants.intro')}</p>
      </div>

      {/* Organisation */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-3">{t('tenants.org.heading')}</h2>
        {tenantQuery.isError ? (
          <p className="text-amber-700">{t('tenants.org.readError')}</p>
        ) : renaming ? (
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              aria-label={t('tenants.org.heading')}
              aria-describedby="org-name-hint"
              maxLength={ORGANISATION_NAME_MAX_LENGTH}
              className="px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
            />
            <button
              onClick={saveName}
              disabled={!nameDraft.trim()}
              className="px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {t('tenants.org.renameSave')}
            </button>
            <button
              onClick={() => setRenaming(false)}
              className="px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg"
            >
              {t('tenants.org.renameCancel')}
            </button>
            <Hint id="org-name-hint" className="w-full" text={t('tenants.org.renameHint')} />
            {renameError && <p className="w-full text-sm text-amber-700">{renameError}</p>}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <Building2 className="w-5 h-5 text-blue-600" />
              <span className="text-gray-900 font-medium">
                {tenant?.name ?? t('common.loading')}
              </span>
              {canManage && tenant && (
                <button
                  onClick={() => {
                    setNameDraft(couldBeTypedAsAName(tenant.name) ? tenant.name : '');
                    setRenaming(true);
                  }}
                  className="flex items-center gap-1 px-2 py-1 text-sm text-gray-600 hover:bg-gray-100 rounded"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {t('tenants.org.rename')}
                </button>
              )}
            </div>
            {/* To whoever can rename it, and with the rule itself behind the
                fold: the sentence every door answers, in the reader's language. */}
            {canManage && tenant && !couldBeTypedAsAName(tenant.name) && (
              <Hint
                className="mt-2"
                tone="note"
                text={t('tenants.org.notAName')}
                why={ORGANISATION_NAME_REFUSED_SAID[locale]}
              />
            )}
          </>
        )}

        {/* The organisation's phone number (workplan 0108 T8a): optional, and
            shown on the grant page to the people this organisation asks. */}
        {tenant && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <label htmlFor="org-phone" className="block text-sm font-medium text-gray-700">
              {t('tenants.org.phone')}
            </label>
            <p className="mt-0.5 text-xs text-gray-500">{t('tenants.org.phone.hint')}</p>
            {canManage ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  id="org-phone"
                  type="tel"
                  autoComplete="tel"
                  value={phoneDraft ?? storedPhone ?? ''}
                  onChange={(e) => {
                    setPhoneDraft(e.target.value);
                    setPhoneSaved(false);
                  }}
                  // As wide as its card on a phone: a box of the browser's own
                  // width is wider than the card at 320 pixels (0189 T20).
                  className="w-full sm:w-auto px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                />
                <button
                  onClick={savePhone}
                  disabled={phoneBusy}
                  className="px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {t('tenants.org.phone.save')}
                </button>
                {phoneSaved && (
                  <span className="text-sm text-green-700">{t('tenants.org.phone.saved')}</span>
                )}
                {phoneError && <p className="w-full text-sm text-amber-700">{phoneError}</p>}
              </div>
            ) : (
              <p className="mt-2 text-gray-900">{storedPhone ?? t('tenants.org.phone.none')}</p>
            )}
          </div>
        )}
      </div>

      {/* What you say of yourself on a person's page (workplan 0176 §7, T3;
          D11): your name as the people you send a link to know you, and
          your own number. Yours only, whatever your role. */}
      {mine && (
        <section aria-labelledby="sender-heading" className="bg-white rounded-lg border border-gray-200 p-6">
          <h2 id="sender-heading" className="text-lg font-semibold text-gray-900 mb-1">
            {t('tenants.sender.heading')}
          </h2>
          <p className="text-sm text-gray-600 mb-3">{t('tenants.sender.intro')}</p>
          {/* EACH BOX AS WIDE AS THE CARD ON A PHONE (workplan 0189 T20). A
              box of a fixed width, or of the browser's own, was wider than
              the card at 320 pixels, and the phone zoomed out to fit it. */}
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-full sm:w-auto">
              <label htmlFor="sender-name" className="block text-sm font-medium text-gray-700">
                {t('tenants.sender.name')}
              </label>
              <p className="mt-0.5 text-xs text-gray-500">{t('tenants.sender.name.hint')}</p>
              <input
                id="sender-name"
                autoComplete="name"
                maxLength={60}
                value={senderName ?? mine.displayName ?? ''}
                onChange={(e) => {
                  setSenderName(e.target.value);
                  setSenderSaved(false);
                }}
                className="mt-2 px-3 py-2 border border-gray-300 rounded-lg text-gray-900 w-full sm:w-72"
              />
            </div>
            <div className="w-full sm:w-auto">
              <label htmlFor="sender-phone" className="block text-sm font-medium text-gray-700">
                {t('tenants.sender.phone')}
              </label>
              <p className="mt-0.5 text-xs text-gray-500">{t('tenants.sender.phone.hint')}</p>
              <input
                id="sender-phone"
                type="tel"
                autoComplete="tel"
                value={senderPhone ?? mine.phone ?? ''}
                onChange={(e) => {
                  setSenderPhone(e.target.value);
                  setSenderSaved(false);
                }}
                className="mt-2 px-3 py-2 border border-gray-300 rounded-lg text-gray-900 w-full sm:w-auto"
              />
            </div>
            <button
              onClick={saveSender}
              disabled={senderBusy}
              className="px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {t('tenants.sender.save')}
            </button>
            {senderSaved && (
              <p role="status" className="w-full text-sm text-green-700">
                {t('tenants.sender.saved')}
              </p>
            )}
            {senderError && (
              <p role="alert" className="w-full text-sm text-amber-700">
                {senderError}
              </p>
            )}
          </div>
        </section>
      )}

      {/* Email summaries (workplan 0030 T4) */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-1">
          {t('tenants.notify.heading')}
        </h2>
        <Hint className="mb-3" label="more" text={t('tenants.notify.intro')} why={t('tenants.notify.intro.more')} />
        {tenantQuery.isError ? (
          /* Disabled rather than defaulted: saving a value read from a failed
             request would overwrite a setting nobody has seen (rule 9). */
          <p className="text-amber-700">{t('tenants.notify.readError')}</p>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm text-gray-700">
              {t('tenants.notify.cadence')}
              <select
                value={prefs.digest}
                disabled={!canManage || notifyBusy || !tenantQuery.isSuccess}
                onChange={(e) =>
                  saveNotifications({
                    ...prefs,
                    digest: e.target.value as TenantNotificationPrefs['digest'],
                  })
                }
                className="px-3 py-2 border border-gray-300 rounded-lg text-gray-900 disabled:bg-gray-50 disabled:text-gray-500"
              >
                <option value="daily">{t('tenants.notify.daily')}</option>
                <option value="weekly">{t('tenants.notify.weekly')}</option>
                <option value="off">{t('tenants.notify.off')}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-gray-700">
              {t('tenants.notify.locale')}
              <select
                value={prefs.locale}
                disabled={!canManage || notifyBusy || !tenantQuery.isSuccess}
                onChange={(e) =>
                  saveNotifications({
                    ...prefs,
                    locale: e.target.value as TenantNotificationPrefs['locale'],
                  })
                }
                className="px-3 py-2 border border-gray-300 rounded-lg text-gray-900 disabled:bg-gray-50 disabled:text-gray-500"
              >
                <option value="en">English</option>
                <option value="nl">Nederlands</option>
              </select>
            </label>
            <p className="w-full text-sm text-gray-500">{t('tenants.notify.recipients')}</p>
            {notifySaved && <p className="w-full text-sm text-green-700">{t('tenants.notify.saved')}</p>}
            {/* The server's own words, verbatim — the prose boundary. */}
            {notifyError && <p className="w-full text-sm text-amber-700">{notifyError}</p>}
          </div>
        )}
      </div>

      {/* Members */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-3">
          {t('tenants.members.heading')}
        </h2>
        {!canManage && <p className="text-sm text-gray-500 mb-3">{t('tenants.readOnly')}</p>}
        {membersQuery.isError ? (
          <p className="text-amber-700">{t('tenants.members.readError')}</p>
        ) : membersQuery.isLoading ? (
          <p className="text-gray-500">{t('common.loading')}</p>
        ) : members.length === 0 ? (
          <p className="text-gray-500">{t('tenants.members.empty')}</p>
        ) : (
          <table className="block w-full text-sm sm:table">
            <thead className="hidden sm:table-header-group">
              <tr className="text-left text-gray-500 border-b border-gray-200">
                <th className="py-2 pr-4 font-medium">{t('tenants.members.emailHeader')}</th>
                <th className="py-2 pr-4 font-medium">{t('tenants.members.roleHeader')}</th>
                <th className="py-2 pr-4 font-medium">{t('tenants.members.statusHeader')}</th>
                <th className="py-2 pr-4 font-medium">{t('tenants.members.invitedHeader')}</th>
                <th className="py-2 pr-4 font-medium">{t('tenants.members.joinedHeader')}</th>
                {canManage && (
                  <th className="py-2">
                    <span className="sr-only">{t('tenants.members.actionsHeader')}</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="block sm:table-row-group">
              {members.map((member) => {
                const isSelf = member.userId === user?.id;
                // Only an owner can change or remove an owner (0137 T3 (c)):
                // the server answers an admin's role change or removal on
                // any owner row, invited or declined too, with 403. So an
                // admin sees that row's role as text and gets no Remove,
                // rather than two controls that always fail.
                const canChangeRow = canManage && (isOwner || member.role !== 'owner');
                return (
                  <React.Fragment key={member.id}>
                    <tr className="grid grid-cols-2 gap-x-3 gap-y-1 border-b border-gray-100 py-3 sm:table-row sm:py-0">
                      <td className="col-span-2 break-words text-gray-900 sm:table-cell sm:py-3 sm:pr-4">
                        {member.email}
                        {isSelf && (
                          <span className="ml-2 text-xs text-gray-500">
                            ({t('tenants.members.you')})
                          </span>
                        )}
                      </td>
                      <td className="sm:table-cell sm:py-3 sm:pr-4">
                        {canChangeRow ? (
                          <select
                            value={member.role}
                            aria-label={`${t('tenants.members.roleHeader')} ${member.email}`}
                            disabled={busyRow === member.id}
                            onChange={(e) =>
                              changeRole(member, e.target.value as Member['role'], isSelf)
                            }
                            className="px-2 py-1 border border-gray-300 rounded text-gray-900 bg-white"
                          >
                            {ROLES.map((role) => (
                              <option
                                key={role}
                                value={role}
                                // Granting owner is owner-only (the server's
                                // guard) — an admin's select says so up front.
                                disabled={role === 'owner' && !isOwner}
                              >
                                {t(`role.${role}` as StringKey)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-gray-900">
                            {t(`role.${member.role}` as StringKey)}
                          </span>
                        )}
                      </td>
                      <td className="self-center sm:table-cell sm:py-3 sm:pr-4">
                        <span
                          className={`whitespace-nowrap px-2 py-0.5 rounded text-xs font-medium ${STATUS_STYLE[member.status]}`}
                        >
                          {t(`memberStatus.${member.status}` as StringKey)}
                        </span>
                      </td>
                      {/* Below 640 pixels the column headings are hidden, so
                          each date says its own. */}
                      <td className="col-span-2 text-gray-500 sm:table-cell sm:py-3 sm:pr-4">
                        <span className="text-xs text-gray-500 sm:hidden">{t('tenants.members.invitedHeader')} </span>
                        {member.invitedAt ? dateTime(member.invitedAt) : '—'}
                      </td>
                      <td className="col-span-2 text-gray-500 sm:table-cell sm:py-3 sm:pr-4">
                        <span className="text-xs text-gray-500 sm:hidden">{t('tenants.members.joinedHeader')} </span>
                        {member.joinedAt ? dateTime(member.joinedAt) : '—'}
                      </td>
                      {canManage && (
                        <td className="col-span-2 flex flex-wrap gap-2 max-sm:empty:hidden sm:table-cell sm:py-3 sm:text-right sm:whitespace-nowrap">
                          {/* An invitation this page made, still open
                              (0156 T3); a granted access request was mailed
                              by its grant, and the server says so. */}
                          {member.status === 'invited' && member.origin !== 'requested' && (
                            <button
                              onClick={() => resend(member)}
                              disabled={busyRow === member.id}
                              className="sm:mr-2 px-3 py-1.5 text-sm font-medium rounded-lg text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                            >
                              {t('tenants.members.resend')}
                            </button>
                          )}
                          {!isSelf && canChangeRow && (
                            <button
                              onClick={() => remove(member)}
                              disabled={busyRow === member.id}
                              className={`px-3 py-1.5 text-sm font-medium rounded-lg disabled:opacity-50 ${
                                armedRemove === member.id
                                  ? 'bg-red-600 text-white hover:bg-red-700'
                                  : 'text-red-700 hover:bg-red-50'
                              }`}
                            >
                              {armedRemove === member.id
                                ? t('tenants.members.removeArmed')
                                : t('tenants.members.remove')}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                    {/* What a removal also does, said while it is armed (the
                        owner, 2026-12-24): their links end with it. */}
                    {armedRemove === member.id && (
                      <tr className="block sm:table-row">
                        <td colSpan={canManage ? 6 : 5} className="block py-3 text-amber-700 sm:table-cell sm:pt-0">
                          {t('tenants.members.removeArmed.links')}
                        </td>
                      </tr>
                    )}
                    {armedSelfDemotion?.memberId === member.id && (
                      <tr className="block sm:table-row">
                        <td colSpan={canManage ? 6 : 5} className="block py-3 text-amber-700 sm:table-cell sm:pt-0">
                          {t('tenants.selfDemotionArmed')}{' '}
                          <button
                            onClick={() => changeRole(member, armedSelfDemotion.role, true)}
                            disabled={busyRow === member.id}
                            className="ml-2 px-3 py-1 text-sm font-medium rounded bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50"
                          >
                            {t('tenants.selfDemotionConfirm')}
                          </button>
                        </td>
                      </tr>
                    )}
                    {rowErrors[member.id] && (
                      <tr className="block sm:table-row">
                        <td colSpan={canManage ? 6 : 5} className="block py-3 text-amber-700 sm:table-cell sm:pt-0">
                          {rowErrors[member.id]}
                        </td>
                      </tr>
                    )}
                    {rowMail[member.id] && (
                      <tr className="block sm:table-row">
                        <td
                          colSpan={canManage ? 6 : 5}
                          className={`block py-3 sm:table-cell sm:pt-0 ${MAIL_OUTCOME_TONE[rowMail[member.id]!]}`}
                        >
                          {t(MAIL_OUTCOME[rowMail[member.id]!], { email: member.email })}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Address changes (0168 §6.3): the organisation's one table, under
          this screen's owner-or-admin rule. */}
      <AddressChanges scope={{ kind: 'organisation' }} canWrite={canManage} headingId="address-changes" />

      {/* Invite */}
      {canManage && (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">
            {t('tenants.invite.heading')}
          </h2>
          {/* WHAT THE ALPHA'S CONDITIONS ASK, WHERE IT IS DONE (workplan 0189
              T18, finding F31). Their section 8 asks a tester to invite
              nobody, and says what to send somebody who wants to follow a
              migration. The form that invites was silent. The conditions' own
              words, held to them by
              `an-invitation-the-alpha-asks-you-not-to-send.unit.test.tsx`. It
              says and does not block: the conditions go on to say how, where
              somebody is invited all the same. */}
          {isAlpha() && (
            <p role="note" className="mb-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              {t('tenants.invite.alpha')}
            </p>
          )}
          <p className="text-sm text-gray-500 mb-1">{t('tenants.invite.hint')}</p>
          <p className="text-sm text-gray-500 mb-4">{t('tenants.invite.adminCan')}</p>
          <form onSubmit={invite} className="flex flex-wrap items-end gap-3">
            <label className="flex w-full flex-col text-sm text-gray-700 sm:w-auto">
              {t('tenants.invite.email')}
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="mt-1 px-3 py-2 border border-gray-300 rounded-lg text-gray-900 w-full sm:w-72"
              />
            </label>
            <label className="flex flex-col text-sm text-gray-700">
              {t('tenants.invite.role')}
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as Member['role'])}
                className="mt-1 px-3 py-2 border border-gray-300 rounded-lg text-gray-900 bg-white"
              >
                {ROLES.map((role) => (
                  <option key={role} value={role} disabled={role === 'owner' && !isOwner}>
                    {t(`role.${role}` as StringKey)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              disabled={inviteBusy || !inviteEmail.trim()}
              aria-describedby={inviteNeedsAddress ? inviteNeedsId : undefined}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              {t('tenants.invite.submit')}
            </button>
            {/* Why the button is pale, while it is pale for that reason (0189 T7, g). */}
            <PaleBecause id={inviteNeedsId} when={inviteNeedsAddress} className="w-full text-sm text-gray-600">
              {t('tenants.invite.needs')}
            </PaleBecause>
            {inviteError && <p className="w-full text-amber-700">{inviteError}</p>}
            {inviteMail && (
              <p role="status" className={`w-full ${MAIL_OUTCOME_TONE[inviteMail.notified]}`}>
                {t(MAIL_OUTCOME[inviteMail.notified], { email: inviteMail.email })}
              </p>
            )}
          </form>
        </div>
      )}

      {/* Closing it (0144 T8): the owner's, as the route is, and last. */}
      {isOwner && tenant && <CloseOrganisation key={tenantId} tenantId={tenantId} tenantName={tenant.name} />}
    </div>
  );
};

export default Tenants;
