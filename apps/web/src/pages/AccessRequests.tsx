// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The access queue — where somebody answers the door (workplan 0093 T7).
 *
 * **Nothing here authorises anything.** Every call is decided by policies on
 * `access_request`: a non-operator asking for the list gets `[]` and asking to
 * grant gets a 404, because to the database the rows are invisible and "not
 * found" is the honest answer about a row you cannot see. `Me.operator` decides
 * whether the nav offers this screen; a typed URL reaches it and shows an empty
 * queue, which is exactly right.
 *
 * Two things the screen says out loud rather than implying:
 *
 *  - **Granting creates the organisation**, and the person becomes its owner
 *    the first time they sign in — not at the moment you click. Until then
 *    there is an invitation with nobody attached, which is what makes it safe
 *    to grant before they have ever visited.
 *  - **What became of the email**, every time (workplan 0095). This screen used
 *    to say no email goes out at all, and that stopped being true when granting
 *    started sending one. The API answers with `notified` on both decisions and
 *    the line above the list reports it, because `off` and `failed` mean the
 *    manual step is back and the operator is the only person who can take it. A
 *    screen that dropped that answer would leave somebody believing they had
 *    been told when nobody had told them.
 *
 * Declining can be QUIET, and granting cannot. The public form is rate-limited
 * but still public, so junk reaches this queue and mailing a refusal to a
 * forged address means mailing a stranger; the operator can tell which is which
 * and the server cannot. A grant has nothing to opt out of — an unannounced
 * grant is one the person can never use.
 *
 * Declined requests are not deleted and cannot be: nobody, operator included,
 * has DELETE on that table. The queue is a record of what was asked and what
 * was decided, and a screen that offered to erase one would be lying about it.
 *
 * **How many people the owner has let in** (workplan 0177 T16, §20.4): *People
 * you let in: n of max*, above the requests, read from the operator's gifts
 * answer (§19), which counts them the way the *Gifts* screen does. At the
 * number and past it the line stands out, in words too. Nothing here refuses
 * a grant past it: that is the owner's D17, still open.
 *
 * **A request a recommendation let in** (0177 D6): a code lets its person in
 * at the door, with nobody named as having decided it. The server marks such
 * a request (`letInByRecommendation`), and it says so instead of *Decided
 * by*.
 *
 * **What the name box starts with** (2026-12-26). It held what the request
 * says, their address when they gave nothing else, and sent that back as the
 * name. Since 2026-12-25 a typed name is held to a shape an address has not
 * (`organisationNameFrom`), so the owner could let nobody in who had asked
 * with an address alone, and met it the morning after it went live. The box
 * now starts with what they told us only where that can be a name, and is
 * empty otherwise. An empty box sends no name: the server then calls the
 * organisation after the request's own words, which is what stands in the
 * box in grey, and the help says so.
 */

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DoorOpen, Check, X } from 'lucide-react';
import {
  declineAccessRequest,
  grantAccessRequest,
  listAccessRequests,
  type AccessRequest,
  type NotifiedOutcome,
  type RequestState,
} from '../services/access-requests.ts';
import { useOperatorT, useFormatters } from '../i18n/index.tsx';
import { Hint } from '../components/Hint.tsx';
import { CeilingLine } from '../components/CeilingLine.tsx';
import { listAllGifts } from '../services/gifts.ts';
import { serverMessage } from '../services/api.ts';
import { organisationNameFrom } from '@openmig/shared';
import type { OperatorKey } from '../i18n/operator-strings.ts';

const TABS: ReadonlyArray<RequestState> = ['open', 'granted', 'declined'];

/** What just happened, for the line above the list. */
interface Decision {
  readonly kind: 'granted' | 'declined';
  readonly email: string;
  readonly notified: NotifiedOutcome;
}

/**
 * One sentence per outcome, rather than a tick and a cross.
 *
 * `off` and `failed` are BOTH "nobody was told" and are deliberately not
 * merged: one is a deployment that sends no mail, the other is a mail server
 * that refused, and the operator does something different about each.
 */
const MAIL_LINE = {
  sent: 'accessQueue.mailSent',
  off: 'accessQueue.mailOff',
  failed: 'accessQueue.mailFailed',
  skipped: 'accessQueue.mailSkipped',
} as const satisfies Record<NotifiedOutcome, OperatorKey>;

/**
 * What the name box starts with: the organisation they named, or else their own name, where
 * that can be an organisation's name. Never their address, and nothing that a typed name may
 * not be: the box would send it back as typed, and it would be refused.
 */
export function nameToStartWith(request: Pick<AccessRequest, 'organisation' | 'name'>): string {
  for (const said of [request.organisation, request.name]) {
    if (!said) continue;
    const named = organisationNameFrom(said);
    if (named.ok) return named.name;
  }
  return '';
}

/** What the server calls an organisation nobody named on this card: the request's own words, as they came. */
export const nameWhenLeftEmpty = (request: Pick<AccessRequest, 'organisation' | 'name' | 'email'>): string =>
  request.organisation ?? request.name ?? request.email;

/** A request a code let in at the door (0177 D6), as the server marks it: nobody decided it. */
const letInAtTheDoor = (request: AccessRequest): boolean => request.letInByRecommendation === true;

/** One request, with the decision controls when it is still open. */
const RequestCard: React.FC<{
  request: AccessRequest;
  onDecided: (decision: Decision) => void;
}> = ({ request, onDecided }) => {
  const t = useOperatorT();
  const { dateTime } = useFormatters();
  // Prefilled with what they told us, which is usually right and occasionally a
  // typo somebody wants to fix before it becomes a customer's name. Where they
  // told us nothing that can be a name, empty (the header's last part).
  const [name, setName] = useState(() => nameToStartWith(request));
  const [note, setNote] = useState('');
  // Ticked. Silence has to be chosen, not defaulted into — see the file header.
  const [tellThem, setTellThem] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const decide = useMutation({
    mutationFn: async (decision: 'grant' | 'decline'): Promise<Decision> => {
      if (decision === 'grant') {
        const result = await grantAccessRequest(request.id, {
          ...(name.trim() ? { organisationName: name.trim() } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        });
        // The server's own `email`, not the card's: it is the address the mail
        // was actually addressed to, and reporting anything else would be a
        // guess dressed as a receipt.
        return { kind: 'granted', email: result.email, notified: result.notified };
      }
      const result = await declineAccessRequest(request.id, {
        ...(note.trim() ? { note: note.trim() } : {}),
        notify: tellThem,
      });
      // Declining answers with no address — there is no organisation to name —
      // so this one is the card's, which is the row the operator just acted on.
      return { kind: 'declined', email: request.email, notified: result.notified };
    },
    onSuccess: (decision) => {
      setError(null);
      onDecided(decision);
    },
    // The server's own sentence: a 409 says the request was already decided, or
    // names the organisation this address is in, which is the thing worth reading.
    onError: (err: unknown) => setError(serverMessage(err)),
  });

  const open = request.state === 'open';

  return (
    <li className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-medium text-gray-900">{request.email}</p>
          <p className="text-sm text-gray-600">
            {[request.name, request.organisation].filter(Boolean).join(' · ')}
          </p>
          {/* The gift's mark (workplan 0172): whose gift brought them here. */}
          {request.gift && (
            <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900">
              {request.gift.from
                ? t('accessQueue.giftFrom', { giver: request.gift.from })
                : t('accessQueue.giftFromNobody')}
            </p>
          )}
        </div>
        <p className="text-xs text-gray-500">
          {t('accessQueue.asked')} {dateTime(request.createdAt)} · {request.locale}
          {request.tier ? ` · ${request.tier}` : ''}
        </p>
      </div>

      {request.note && (
        // Their own words, rendered as text. Read by a human, which is the
        // whole premise of an invite-only front door.
        <p className="text-sm text-gray-800 whitespace-pre-wrap border-l-2 border-gray-200 pl-3">
          {request.note}
        </p>
      )}

      {!open &&
        (letInAtTheDoor(request) ? (
          <p className="text-xs text-gray-700">
            {t('accessQueue.letInByRecommendation')}
            {request.decidedAt ? ` · ${dateTime(request.decidedAt)}` : ''}
          </p>
        ) : (
          <p className="text-xs text-gray-500">
            {t('accessQueue.decidedBy')} {request.decidedBy}
            {request.decidedAt ? ` · ${dateTime(request.decidedAt)}` : ''}
            {request.decisionNote ? ` · ${request.decisionNote}` : ''}
          </p>
        ))}

      {open && (
        <div className="space-y-3 pt-1">
          <div>
            <label
              htmlFor={`org-${request.id}`}
              className="block text-sm font-medium text-gray-700"
            >
              {t('accessQueue.orgLabel')}
            </label>
            <input
              id={`org-${request.id}`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={nameWhenLeftEmpty(request)}
              aria-describedby={`org-help-${request.id}`}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md sm:text-sm"
            />
            <p id={`org-help-${request.id}`} className="mt-1 text-xs text-gray-500">
              {name.trim() === ''
                ? t('accessQueue.orgHelpEmpty', { name: nameWhenLeftEmpty(request) })
                : t('accessQueue.orgHelp')}
            </p>
          </div>

          <div>
            <label
              htmlFor={`note-${request.id}`}
              className="block text-sm font-medium text-gray-700"
            >
              {t('accessQueue.noteLabel')}
            </label>
            <input
              id={`note-${request.id}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md sm:text-sm"
            />
          </div>

          <div>
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={tellThem}
                onChange={(e) => setTellThem(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-gray-300"
              />
              <span>{t('accessQueue.tellThem')}</span>
            </label>
            <Hint className="mt-1 ml-6" text={t('accessQueue.tellThemHelp')} why={t('accessQueue.tellThemHelp.why')} />
          </div>

          {error !== null && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              disabled={decide.isPending}
              onClick={() => decide.mutate('grant')}
              className="inline-flex items-center gap-1 px-3 py-2 text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              {decide.isPending ? t('accessQueue.granting') : t('accessQueue.grant')}
            </button>
            <button
              type="button"
              disabled={decide.isPending}
              onClick={() => {
                // A decline cannot be undone through this screen — the row
                // stays, but its state does not go back to open — so it asks.
                // And it asks the RIGHT question: an email that is about to go
                // to somebody is the half of this that reaches outside, so the
                // confirmation says which of the two is about to happen rather
                // than making the operator remember what they ticked.
                const ask = tellThem ? 'accessQueue.confirmDecline' : 'accessQueue.confirmDeclineQuiet';
                if (globalThis.confirm(t(ask))) decide.mutate('decline');
              }}
              className="inline-flex items-center gap-1 px-3 py-2 text-sm font-medium rounded-md text-gray-700 border border-gray-300 hover:bg-gray-50 disabled:opacity-50"
            >
              <X className="w-4 h-4" />
              {t('accessQueue.decline')}
            </button>
          </div>
        </div>
      )}
    </li>
  );
};

const AccessRequests: React.FC = () => {
  const t = useOperatorT();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<RequestState>('open');
  const [last, setLast] = useState<Decision | null>(null);

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['access-requests', tab],
    queryFn: () => listAccessRequests(tab),
  });
  // The owner's count and number, from the answer the Gifts screen reads (0177 §19).
  const alpha = useQuery({ queryKey: ['gifts', 'operator'], queryFn: listAllGifts }).data?.alpha;

  const refresh = (decision: Decision) => {
    // The card that knew the outcome is about to unmount — deciding a request
    // moves it out of the tab being looked at — so the answer is lifted here
    // first. Without this the whole `notified` chain ends in a component that
    // disappears before anybody reads it.
    setLast(decision);
    // Every tab, not just this one: a grant moves a row from waiting to
    // granted, so leaving the others cached would show it in both.
    void queryClient.invalidateQueries({ queryKey: ['access-requests'] });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <DoorOpen className="w-6 h-6 text-gray-500" />
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">{t('accessQueue.title')}</h1>
          <p className="text-sm text-gray-600">{t('accessQueue.subtitle')}</p>
        </div>
      </div>

      {alpha && (
        <CeilingLine
          className="text-sm"
          words={t('gifts.count.byOwner', { n: alpha.byOwner, max: alpha.ownerCeiling })}
          n={alpha.byOwner}
          max={alpha.ownerCeiling}
        />
      )}

      <div className="flex gap-2" role="tablist">
        {TABS.map((state) => (
          <button
            key={state}
            type="button"
            role="tab"
            aria-selected={tab === state}
            onClick={() => setTab(state)}
            className={`px-3 py-1.5 text-sm rounded-md ${
              tab === state ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-100'
            }`}
          >
            {t(`accessQueue.tab.${state}` as 'accessQueue.tab.open')}
          </button>
        ))}
      </div>

      {last && (
        // `status`, not `alert`: this is the result of something the operator
        // just did, not an interruption — but it is still announced, because
        // "nobody was emailed" is the part they must not miss.
        <p
          role="status"
          className={`text-sm ${
            last.notified === 'sent' || last.notified === 'skipped'
              ? 'text-gray-700'
              : 'text-amber-700'
          }`}
        >
          {t(last.kind === 'granted' ? 'accessQueue.granted' : 'accessQueue.declined')}{' '}
          {t(MAIL_LINE[last.notified], { email: last.email })}
        </p>
      )}

      {isLoading ? null : requests.length === 0 ? (
        <p className="text-sm text-gray-600">
          {tab === 'open' ? t('accessQueue.empty') : t('accessQueue.emptyDecided')}
        </p>
      ) : (
        <ul className="space-y-3">
          {requests.map((request) => (
            <RequestCard key={request.id} request={request} onDecided={refresh} />
          ))}
        </ul>
      )}
    </div>
  );
};

export default AccessRequests;
