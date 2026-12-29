// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Answering an invitation (workplan 0099).
 *
 * **This screen exists because the answer used to be assumed.** Until 0099 an
 * invitation bound itself to your subject the first time you signed in — no
 * screen, no prompt, no way to refuse. That was tolerable while the only
 * invitations were ones an operator had just granted and emailed you about, and
 * it stopped being tolerable the moment anybody could be invited to a second
 * organisation: reading your own account joined you to things. Joining a second
 * one is refused since 2026-12-23, because an account can belong to only one for
 * now; the server says so, and what to do. Unless their own holds nothing: then
 * joining takes them out of it, and the invitation says so above its buttons
 * (`joining: 'leavesOwn'`, 2026-12-24).
 *
 * Three answers, and the third one is the reason the other two are honest:
 *
 *  - **Join** binds your subject and makes the membership active.
 *  - **Decline** records the refusal WITHOUT binding you to it. The database
 *    enforces that (migration 0008), not this screen.
 *  - **Not now** answers nothing. The invitation stays open and is
 *    offered again next time you sign in. A person who is not ready to decide
 *    must not be cornered into deciding, and "ask me later" is the answer most
 *    people actually want when a stranger's organisation appears in front of
 *    them.
 *
 * **Never back to `/login` while signed in** (the UX sweep, 2026-10-17). *Not
 * now* used to go there, with the session still in the store: the sign-in page
 * offered a sign-in, the provider was still signed in, and `AuthCallback` sent
 * anybody with an open invitation back here. A loop, and a member of another
 * organisation had no way to their migrations. Now somebody who belongs
 * somewhere, or an operator, goes to the landing page (`/`), which knows where
 * each of them goes; somebody who belongs nowhere is signed out, of the
 * sign-in service too (`useSignOut`), which is what "later" means for them. A
 * decline that leaves nothing does the same. The page says which address
 * signed in, as `AuthCallback`'s no-organisation state does, and offers *Sign
 * out*, since the sidebar's is not here.
 *
 * **An invitation that is not there any more** (2026-12-23): answered in
 * another window, or withdrawn. The server answers 404, and the buttons stayed
 * where they were, each press refused as the one before it. So who this person
 * is gets asked again: somebody who joined in the other window goes on as after
 * *Join*, a decline of one that is gone is a decline, and anybody else reads the
 * server's sentence over the list as it is now. So does somebody who joined it
 * there and declines it here: they are in it. Somebody in an organisation has a
 * way back to it when that list is empty.
 *
 * **Where they belong is what this page read,** and not what their sign-in left
 * in the store (`belongsNow`): *Not now* and the way back go by it. Somebody let
 * in since was signed out by *Not now*, and somebody removed since went round
 * between here and a page that refused them. *Not now* reads it once more at the
 * press: they may have joined, or been removed, after this page was opened.
 * Where it cannot be read the page says why and stays; *Sign out* is below.
 *
 * **Somebody else's press is not theirs** (2026-12-24). Families share a
 * computer: another person may have signed in in another tab of this browser,
 * and the cookie is that person's from then on. Both invited to the same
 * organisation, *Decline* on the first one's page declined the second one's
 * invitation and signed them out, *Join* joined them, and *Not now* took the
 * first one into the app as the second. The API refuses each of those requests
 * now, as it does on every page, and `SomebodyElse.tsx` stands in this page's
 * place. So a refused read or answer changes nothing here either: nobody is
 * signed out, and nobody goes on.
 *
 * Nothing here authorises anything. Policies on `tenant_member` do: the row has
 * to be an open invitation addressed to the address the issuer VERIFIED, and
 * what it may become is pinned from the other side too. A caller answering an
 * invitation that is not theirs gets the same 404 as one that does not exist.
 *
 * **Who invited** (workplan 0189 T18, small finding i). The card named the
 * organisation and the role. The mail said who invited, and the page did not,
 * so somebody who signed in without the mail in front of them was asked to
 * join a name they might not know. It says it now, under the organisation's
 * name: the address, and the name before it where that member gave one. The
 * server keeps both with the open invitation and no longer (managed 0081).
 */

import React, { useEffect, useState } from 'react';
import { useTabTitle } from '../components/tab-title.tsx';
import { Link, useNavigate } from 'react-router';
import { Mail, Check, X } from 'lucide-react';
import { answerInvitation, fetchMeSignedIn, type Invitation } from '../services/session.ts';
import { rememberSignIn } from '../services/acceptance.ts';
import { serverMessage } from '../services/api.ts';
import { pageToReturnTo } from '../services/sign-in-ended.ts';
import { useAuthStore } from '../stores/auth-store.ts';
import { useLocale, useFormatters, type StringKey } from '../i18n/index.tsx';
import { Hint } from '../components/Hint.tsx';
import { useSignOut } from '../components/SignOut.tsx';
import BuildStamp from '../components/BuildStamp.tsx';
import AlphaNote from '../components/AlphaNote.tsx';
import SupportLine from '../components/SupportLine.tsx';

/**
 * A role as the app names it (`Tenants.tsx` does the same), in place of the
 * API's token: *als beheerder*, not *als admin*. A role this build has no
 * word for is shown as it came.
 */
const ROLE_KEY: Record<string, StringKey> = {
  owner: 'role.owner',
  admin: 'role.admin',
};

/** The three presses an invitation takes. *Not now* sends no answer. */
type Press = 'accept' | 'decline' | 'skip';

/** Whether an answer was refused because the invitation is not there any more. */
const isGone = (err: unknown): boolean =>
  (err as { response?: { data?: { error?: unknown } } })?.response?.data?.error === 'invitation_not_found';

const Invitations: React.FC = () => {
  const { t, locale } = useLocale();
  const { dateTime } = useFormatters();
  const navigate = useNavigate();
  const signOut = useSignOut();
  const signedIn = useAuthStore((s) => s.isAuthenticated);
  const tenantCount = useAuthStore((s) => s.tenantCount);
  const operator = useAuthStore((s) => s.operator);
  const email = useAuthStore((s) => s.user?.email);
  const loginToStore = useAuthStore((s) => s.login);
  const belongsNow = useAuthStore((s) => s.belongsNow);
  const roleWord = (role: string): string => {
    // Own keys only: the role is the API's string, and `constructor` is not one.
    const key = Object.prototype.hasOwnProperty.call(ROLE_KEY, role) ? ROLE_KEY[role] : undefined;
    return key ? t(key).toLocaleLowerCase(locale) : role;
  };
  const [waiting, setWaiting] = useState<ReadonlyArray<Invitation> | null>(null);
  /** The press that waits, or null. No other can be made meanwhile. */
  const [busy, setBusy] = useState<{ readonly tenantId: string; readonly press: Press } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Asked fresh rather than carried from sign-in. An invitation can be answered
  // in another tab, or withdrawn, and a stale list here would offer somebody a
  // button that 404s — which reads as a broken product rather than as a race.
  useEffect(() => {
    if (!signedIn) return;
    void (async () => {
      try {
        const me = await fetchMeSignedIn();
        belongsNow(me);
        setWaiting(me.invitations ?? []);
      } catch (err) {
        // And not an empty list beside it: a list that was not read says
        // nothing about what waits.
        setError(serverMessage(err));
      }
    })();
  }, [signedIn, belongsNow]);

  const notNow = async (tenantId: string) => {
    setBusy({ tenantId, press: 'skip' });
    setError(null);
    try {
      const me = await fetchMeSignedIn();
      belongsNow(me);
      if (me.tenants.length === 0 && me.operator !== true) return void signOut();
      void navigate(pageToReturnTo(me.userId) ?? '/', { replace: true });
    } catch (err) {
      // Not read, so nobody knows whose sign-in it would end, or whom the app
      // would open for.
      setError(serverMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const answer = async (tenantId: string, choice: Exclude<Press, 'skip'>) => {
    if (!signedIn) return;
    setBusy({ tenantId, press: choice });
    setError(null);
    try {
      let gone: unknown;
      try {
        await answerInvitation(tenantId, choice);
      } catch (err) {
        if (!isGone(err)) throw err;
        gone = err;
      }
      // Re-read rather than patch the list locally: accepting changes what this
      // subject may do, and the server is the only thing that knows what it
      // became. A client that guessed would be right until it was not.
      const me = await fetchMeSignedIn();
      if (gone !== undefined && me.tenants.some((m) => m.tenantId === tenantId) !== (choice === 'accept')) {
        // Withdrawn, or answered the other way in another window: why, and the
        // list as it is now.
        belongsNow(me);
        setWaiting(me.invitations ?? []);
        setError(serverMessage(gone));
        return;
      }
      // The name from the address, as the two sign-in doors derive it
      // (`Login.tsx`, `AuthCallback.tsx`): the sidebar showed the whole
      // address twice until the next sign-in.
      const address = me.email ?? me.userId;
      loginToStore(
        {
          id: me.userId,
          email: address,
          name: address.split('@')[0],
          // Whatever the server now says this subject is. Accepting an
          // invitation is precisely the moment that changes, so it is read from
          // the fresh `/api/me` rather than kept from before the answer.
          role: me.role ?? '',
        },
        me.tenantId ?? '',
        me.operator === true,
        me.tenants.length,
      );
      // Joining is when an invited member is first asked to accept the texts
      // (0139 T3): the page this lands on shows the screen from this answer.
      rememberSignIn(me);
      const left = me.invitations ?? [];
      setWaiting(left);
      if (choice === 'accept' || left.length === 0) {
        // Where `AuthCallback` lands the same answer, the page their sign-in
        // ended on first; never `/login`, which would offer a sign-in to
        // somebody who is signed in.
        const back = pageToReturnTo(me.userId);
        if (me.tenants.length > 0) void navigate(back ?? '/mappings', { replace: true });
        else if (me.operator === true) void navigate(back ?? '/access-requests', { replace: true });
        else signOut();
      }
    } catch (err) {
      // The server's own sentence, in the reader's language: a 409 says they
      // are in an organisation already and what to do, and the invitation
      // stays where it was.
      setError(serverMessage(err));
    } finally {
      setBusy(null);
    }
  };

  // The tab says what the page's heading says (0189 T17, F37).
  useTabTitle(t('invite.title'));

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <main className="max-w-lg w-full space-y-6">
        <div className="flex items-center gap-3">
          <Mail className="w-6 h-6 text-gray-500" />
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">{t('invite.title')}</h1>
            <p className="text-sm text-gray-600">{t('invite.subtitle')}</p>
            {email && <p className="text-sm text-gray-600">{t('login.noOrganisation.signedInAs', { email })}</p>}
          </div>
        </div>

        {/* The alpha note (workplan 0131 T1), under the title. Outside `Layout`,
            so the note there never reaches this page, and an invited member
            never passes `/request-access` or receives the grant mail. The note
            here is the same welcome they met at `/login`, and in their
            invitation mail when it was mailed. What the Alpha means is in that
            mail (0156 T3). */}
        <AlphaNote />

        {error !== null && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        {waiting === null ? null : waiting.length === 0 ? (
          <div className="space-y-2">
            <p className="text-sm text-gray-600">{t('invite.none')}</p>
            {/* The landing page knows where each of them goes. Somebody in no
                organisation has *Sign out*, below. */}
            {(tenantCount > 0 || operator) && (
              <Link to="/" className="text-sm text-blue-600 underline hover:text-blue-500">
                {t('notFound.back')}
              </Link>
            )}
          </div>
        ) : (
          <ul className="space-y-3">
            {waiting.map((invitation) => (
              <li
                key={invitation.tenantId}
                className="bg-white border border-gray-200 rounded-lg p-4 space-y-3"
              >
                <div>
                  <p className="font-medium text-gray-900">{invitation.name}</p>
                  {/* Who invited (workplan 0189 T18, small finding i), as the
                      mail says it: the address the sign-in service checked,
                      and the name before it where that member gave one. Never
                      a name alone. Free to break anywhere: an address has no
                      space, and the card stays as wide as a phone. */}
                  {invitation.invitedBy && (
                    <p className="text-sm text-gray-700 [overflow-wrap:anywhere]">
                      {invitation.invitedBy.name
                        ? t('invite.invitedBy.named', {
                            name: invitation.invitedBy.name,
                            email: invitation.invitedBy.email,
                          })
                        : t('invite.invitedBy', { email: invitation.invitedBy.email })}
                    </p>
                  )}
                  <p className="text-sm text-gray-600">
                    {t('invite.asRole', { role: roleWord(invitation.role) })}
                    {invitation.invitedAt ? ` · ${dateTime(invitation.invitedAt)}` : ''}
                  </p>
                </div>

                {/* Said before the press (the owner, 2026-12-24): their own
                    organisation holds nothing, and joining takes them out of
                    it. The server decides and says; see the header. */}
                {invitation.joining === 'leavesOwn' && (
                  <p role="note" className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-md p-3">
                    {t('invite.leavesOwn')}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void answer(invitation.tenantId, 'accept')}
                    className="inline-flex items-center gap-1 px-3 py-2 text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    {busy?.press === 'accept' && busy.tenantId === invitation.tenantId
                      ? t('invite.joining')
                      : t('invite.accept')}
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => {
                      // Declining cannot be undone from this screen — only the
                      // organisation can invite again — so it asks.
                      if (globalThis.confirm(t('invite.confirmDecline', { name: invitation.name })))
                        void answer(invitation.tenantId, 'decline');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 text-sm font-medium rounded-md text-gray-700 border border-gray-300 hover:bg-gray-50 disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                    {t('invite.decline')}
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    // NO ANSWER IS SENT. Skipping is the absence of one, so
                    // the invitation stays open and is offered again next
                    // sign-in. To the page their sign-in ended on, or the
                    // landing page, for somebody it has somewhere to send;
                    // signed out for somebody who belongs nowhere yet.
                    onClick={() => void notNow(invitation.tenantId)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-sm text-gray-600 hover:text-gray-900 disabled:opacity-50"
                  >
                    {t('invite.skip')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <Hint className="" text={t('invite.skipHelp')} why={t('invite.skipHelp.why')} />

        {/* Outside `Layout`, so the sidebar's stamp never reaches this page —
            and this is a page somebody sees BEFORE they are inside the app,
            which makes it where "what build is this?" gets asked most. See
            components/BuildStamp.tsx. */}
        {/* A person to write to (workplan 0144 T6 (a)), when the deployment
            names one. Outside `Layout`, the sidebar's *Help* is not here. */}
        <div className="text-center space-y-2">
          <button
            type="button"
            onClick={signOut}
            className="text-sm text-gray-600 underline hover:text-gray-900"
          >
            {t('nav.signOut')}
          </button>
          <SupportLine />
          <BuildStamp />
        </div>
      </main>
    </div>
  );
};

export default Invitations;
