// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * HOLDING ONE ORGANISATION, FROM ITS SUPPORT PAGE (workplan 0143 T2d).
 *
 * For a tester's report, or a mistake of ours that touches one organisation's
 * data alone: its migrations stop and everybody else's go on. The platform's
 * hold (`PlatformHold`, on Support's first screen) stops everybody.
 *
 * ONE PRESS, and not armed first as the test mark and the close beside it are.
 * It is for a moment when a minute counts, it changes nothing but its own row,
 * and *Lift the hold* undoes it. The API decides who may, as for every section
 * on this page: to anybody but an appointed operator the organisation is not
 * found.
 *
 * WHAT ITS MEMBERS READ IS SHOWN BACK, word for word, for as long as it is
 * held. Somebody who answers their mail must be able to say the same. It is
 * optional, because a hold must not wait for the right sentence, and then each
 * member reads ours in their own language. Lifting it and holding again is how
 * a sentence is changed: the API refuses a second hold rather than drop its
 * words.
 *
 * AFTER EVERY PRESS THE PAGE READS THE ORGANISATION AGAIN, a refused one too:
 * *it is held already* and *no hold is open on it* both mean that this page was
 * behind, and it must not go on offering what was just refused.
 *
 * An organisation that is not open copies nothing, so no hold is offered. One
 * that was held when it was closed is held still if it is reopened, so its lift
 * stays offered.
 */

import React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { HOLD_MESSAGE_MAX } from '@openmig/shared';
import { useFormatters, useOperatorT } from '../i18n/index.tsx';
import { serverMessage } from '../services/api.ts';
import { organisationHoldKey } from '../services/organisation-hold.ts';
import { holdSupportTenant, liftSupportTenantHold, type SupportTenant } from '../services/support.ts';
import { Hint } from './Hint.tsx';

/** The filled button of what acts on these screens, as the platform's hold has it. */
const ACTS = 'rounded bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50';

export const OrganisationHoldCard: React.FC<{
  tenant: SupportTenant;
  /** Reads the organisation, and the list it is in, again. */
  readBack: () => Promise<void>;
}> = ({ tenant, readBack }) => {
  const t = useOperatorT();
  const { dateTime } = useFormatters();
  const client = useQueryClient();
  const messageId = React.useId();
  const hintId = React.useId();
  const [message, setMessage] = React.useState('');
  const [said, setSaid] = React.useState<string | null>(null);

  // The members' own read as well: an operator who is one of them then sees
  // what they see, and not a page from before the press.
  const readAgain = async () => {
    await Promise.all([
      readBack(),
      client.invalidateQueries({ queryKey: organisationHoldKey(tenant.tenant_id) }),
    ]);
  };
  const hold = useMutation({
    mutationFn: () => holdSupportTenant(tenant.tenant_id, message.trim() || undefined),
    onSuccess: () => {
      setMessage('');
      setSaid(t('support.ownHold.done'));
    },
    onSettled: readAgain,
  });
  const lift = useMutation({
    mutationFn: () => liftSupportTenantHold(tenant.tenant_id),
    onSuccess: () => setSaid(t('support.ownHold.lifted')),
    onSettled: readAgain,
  });
  const press = (which: typeof hold | typeof lift) => {
    // One press at a time on screen: what the last one said goes with it.
    setSaid(null);
    hold.reset();
    lift.reset();
    which.mutate();
  };

  const pending = hold.isPending || lift.isPending;
  const open = tenant.tenant_status === 'active';
  const refused = hold.isError
    ? t('support.ownHold.failed', { message: serverMessage(hold.error) })
    : lift.isError
      ? t('support.ownHold.unfailed', { message: serverMessage(lift.error) })
      : null;

  return (
    <section className="mb-6 rounded-md border border-amber-200 bg-white p-4" aria-labelledby="support-own-hold-title">
      <h2 id="support-own-hold-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
        {t('support.ownHold.title')}
      </h2>
      {said && (
        <p role="status" className="mb-3 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-gray-900">
          {said}
        </p>
      )}
      <div className="text-sm">
        <Hint
          text={t('support.ownHold.intro')}
          why={t('support.ownHold.what')}
          label="more"
          tone="body"
          className="mb-3"
        />
        {tenant.held_since ? (
          <>
            <p className="mb-2 font-medium text-amber-800">
              {t('support.ownHold.on', { since: dateTime(tenant.held_since) })}
            </p>
            <p className="text-gray-600">{t('support.ownHold.reads')}</p>
            <p className="mb-3 whitespace-pre-wrap text-gray-900" data-hold-message>
              {tenant.hold_message || t('support.ownHold.reads.ours', { sentence: t('pause.organisation.default') })}
            </p>
            {!open && <p className="mb-3 text-gray-600">{t('support.ownHold.notOpenHeld')}</p>}
            <button type="button" onClick={() => press(lift)} disabled={pending} className={ACTS}>
              {t('support.ownHold.end')}
            </button>
          </>
        ) : open ? (
          <>
            <p className="mb-3 text-gray-900">{t('support.ownHold.off')}</p>
            <label htmlFor={messageId} className="block font-medium text-gray-900">
              {t('support.ownHold.message')}
            </label>
            <p id={hintId} className="text-gray-600">
              {t('support.ownHold.message.hint')}
            </p>
            <textarea
              id={messageId}
              aria-describedby={hintId}
              rows={3}
              maxLength={HOLD_MESSAGE_MAX}
              value={message}
              disabled={pending}
              onChange={(e) => setMessage(e.target.value)}
              className="mb-3 mt-1 block w-full max-w-xl rounded-md border border-gray-300 px-2 py-1"
            />
            <button type="button" onClick={() => press(hold)} disabled={pending} className={ACTS}>
              {t('support.ownHold.start')}
            </button>
          </>
        ) : (
          <p className="text-gray-600">{t('support.ownHold.notOpen')}</p>
        )}
        {refused && (
          <p role="alert" className="mt-2 text-red-700">
            {refused}
          </p>
        )}
      </div>
    </section>
  );
};
