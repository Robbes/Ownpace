// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * CLOSING THE ORGANISATION, BY ITS OWNER (workplan 0144 T8; the owner,
 * 2026-12-23: *"Close an organisation from the screen (0144 T8): yes. We need
 * it."*).
 *
 * The close was there since workplan 0085, behind a route nobody could press:
 * a tester asked for it, and the operator made it. This is its screen, the
 * last section of the Team page: for the owner only, as the route is, and on
 * the managed edition only, where there is an organisation to close.
 *
 * TWO PRESSES, AND NOTHING CHOSEN BEFOREHAND. When the data is erased is asked
 * with no answer filled in: 0 days cannot be undone, and every other answer is
 * a promise its owner should have read. The first press arms and the second
 * closes, as on Deletions, and for 0 days the organisation's name is typed too.
 *
 * WHAT IT PROMISES IS THE API'S TO SAY. The days, the backups, the access only
 * they can end and what an erasure never touches are the sentences the close
 * answered with, in the reader's language; after a reload they are the same
 * ones, read from what the close wrote (`services/organisation-closure.ts`).
 * Nothing here reckons a day. The sign-in accounts are not mentioned: the
 * operator removes them by hand after the erasure, as the Alpha conditions say
 * (§10), and no sentence of the API's does. What stays longer than the day
 * chosen is the privacy policy's to list (§9), so the form and the answer
 * both say that a few things do, and link it (`StaysLonger`, 0189 T6).
 *
 * Reopening is one press: it gives back what was there, and closes nothing.
 */

import React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CLOSE_WINDOWS_DAYS, type CloseWindowDays } from '@openmig/shared';
import { useFormatters, useLocale, useT } from '../i18n/index.tsx';
import { serverMessage } from '../services/api.ts';
import {
  closeOrganisation,
  closureKey,
  reopenOrganisation,
  useOrganisationClosure,
  type ClosePromise,
  type OrganisationClosureState,
} from '../services/organisation-closure.ts';
import { isAlpha } from './AlphaNote.tsx';
import LegalLinks from './LegalLinks.tsx';
import PaleBecause from './PaleBecause.tsx';
import { useBroughtIntoView } from './BroughtIntoView.tsx';

/** Where this section is on the Team page: the banner's link names it. */
export const CLOSE_ORGANISATION_ANCHOR = 'close-organisation';

const DANGER =
  'px-3 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50';
const QUIET =
  'px-3 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50';

/**
 * Whether the name typed is the organisation's. A phone writes its own
 * apostrophes and a capital at the start, and neither is a wrong answer.
 */
export function isTheName(typed: string, name: string): boolean {
  const plain = (text: string) =>
    text.normalize('NFKC').replace(/[‘’`]/g, "'").replace(/[“”„]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
  return plain(typed) !== '' && plain(typed) === plain(name);
}

const CloseOrganisation: React.FC<{ tenantId: string; tenantName: string }> = ({ tenantId, tenantName }) => {
  const t = useT();
  const client = useQueryClient();
  const card = React.useRef<HTMLElement>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  useBroughtIntoView(CLOSE_ORGANISATION_ANCHOR, card, heading);
  const { data: state, isError } = useOrganisationClosure(tenantId);
  const [reopened, setReopened] = React.useState(false);

  // After a press the button is gone, so focus goes to the heading, once it
  // says what the organisation now is.
  const pressed = React.useRef(false);
  const closed = state?.closed;
  React.useLayoutEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    heading.current?.focus();
  }, [closed]);

  /**
   * What the API answered, kept for this section and the line at the top of
   * every page at once, and then read again. The answer first: whoever pressed
   * sees what was promised, whatever becomes of the read.
   */
  const nowIt = (next: OrganisationClosureState) => {
    pressed.current = true;
    client.setQueryData(closureKey(tenantId), next);
    void client.invalidateQueries({ queryKey: closureKey(tenantId) });
  };

  if (!state && !isError) return null;
  return (
    <section
      ref={card}
      aria-labelledby="close-organisation-heading"
      className="bg-white rounded-lg border border-gray-200 p-6 scroll-mt-20"
    >
      <h2
        id="close-organisation-heading"
        ref={heading}
        tabIndex={-1}
        className="text-lg font-semibold text-gray-900 mb-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        {closed ? t('tenants.closed.heading') : t('tenants.close.heading')}
      </h2>
      {/* Drawn while it is empty, so a screen reader hears the sentence arrive. */}
      <p role="status" className="text-sm text-green-700">
        {reopened && !closed ? t('tenants.closed.reopened') : ''}
      </p>
      {!state ? (
        <p className="text-sm text-amber-700">{t('tenants.close.readError')}</p>
      ) : !state.closed ? (
        <CloseForm
          tenantId={tenantId}
          name={tenantName}
          onClosed={(answer) => {
            setReopened(false);
            nowIt({ closed: true, closedAt: null, ...answer });
          }}
        />
      ) : state.purgeAfter === null ? null : (
        <Closed
          tenantId={tenantId}
          promise={state}
          onReopened={() => {
            setReopened(true);
            nowIt({ closed: false });
          }}
        />
      )}
    </section>
  );
};

/**
 * THAT A FEW THINGS STAY LONGER, AND WHERE THEY ARE LISTED (workplan 0189 T6,
 * F28). The form said that what we keep is erased on the day chosen, and the
 * answer to the press says when the erasure completes. Section 9 of the
 * privacy policy keeps a few things longer, such as the sign-in service's
 * history and support mail. So both places say that, with the policy beside
 * it, opened in a new tab: the form is half filled in when somebody reads.
 */
const StaysLonger: React.FC = () => {
  const t = useT();
  return (
    <p data-stays-longer>
      {t('tenants.close.longer')} <LegalLinks pages={['privacy']} />
    </p>
  );
};

/** The question, and the two presses. */
const CloseForm: React.FC<{
  tenantId: string;
  name: string;
  onClosed: (answer: ClosePromise) => void;
}> = ({ tenantId, name, onClosed }) => {
  const t = useT();
  const client = useQueryClient();
  const [windowDays, setWindowDays] = React.useState<CloseWindowDays | null>(null);
  const [armed, setArmed] = React.useState(false);
  const [typed, setTyped] = React.useState('');
  const arm = React.useRef<HTMLButtonElement>(null);
  const confirm = React.useRef<HTMLFormElement>(null);
  const needsId = React.useId();
  const close = useMutation({
    mutationFn: (days: CloseWindowDays) => closeOrganisation(tenantId, days),
    onSuccess: onClosed,
    // Somebody else may have closed it, and an answer that never came may have
    // been a close all the same: read what it is now.
    onError: () => client.invalidateQueries({ queryKey: closureKey(tenantId) }),
  });

  // Into the question once it is asked, and back to the button on *Cancel*.
  const wasArmed = React.useRef(false);
  React.useLayoutEffect(() => {
    if (armed) confirm.current?.focus();
    else if (wasArmed.current) arm.current?.focus();
    wasArmed.current = armed;
  }, [armed]);

  return (
    <div className="space-y-3 text-sm text-gray-700">
      <p>{t('tenants.close.intro')}</p>
      <p>{t('tenants.close.effect')}</p>
      <StaysLonger />
      <p>{t('tenants.close.untouched')}</p>
      <p>{t('tenants.close.keep')}</p>
      {/* Terms §8. Nothing is paid ahead during the Alpha. */}
      {!isAlpha() && <p>{t('tenants.close.credit')}</p>}
      <fieldset disabled={armed}>
        <legend className="mb-1 font-medium text-gray-900">{t('tenants.close.window')}</legend>
        {CLOSE_WINDOWS_DAYS.map((days) => (
          <label key={days} className="flex items-start gap-2 py-1">
            <input
              type="radio"
              name="close-organisation-window"
              value={days}
              checked={windowDays === days}
              onChange={() => setWindowDays(days)}
              className="mt-0.5"
            />
            <span>{days === 0 ? t('tenants.close.window.0') : t('tenants.close.window.n', { days })}</span>
          </label>
        ))}
      </fieldset>
      {!armed ? (
        <>
          <button
            ref={arm}
            type="button"
            disabled={windowDays === null}
            aria-describedby={windowDays === null ? needsId : undefined}
            onClick={() => setArmed(true)}
            className="px-3 py-2 text-sm font-medium text-red-700 border border-red-300 rounded-lg hover:bg-red-50 disabled:opacity-50"
          >
            {t('tenants.close.arm')}
          </button>
          {/* Why the button is pale, while it is pale (0189 T7, g). */}
          <PaleBecause id={needsId} when={windowDays === null}>
            {t('tenants.close.needs')}
          </PaleBecause>
        </>
      ) : (
        <form
          ref={confirm}
          tabIndex={-1}
          aria-labelledby="close-organisation-question"
          className="rounded-lg bg-red-50 p-4 outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          onSubmit={(event) => {
            event.preventDefault();
            if (windowDays !== null) close.mutate(windowDays);
          }}
        >
          <p id="close-organisation-question" className="font-medium text-red-900">
            {windowDays === 0
              ? t('tenants.close.confirm.0', { name })
              : t('tenants.close.confirm', { name, days: windowDays ?? '' })}
          </p>
          {windowDays === 0 && (
            <label className="mt-3 block text-red-900">
              {t('tenants.close.typeName')}
              <input
                type="text"
                value={typed}
                autoComplete="off"
                onChange={(event) => setTyped(event.target.value)}
                className="mt-1 block w-72 max-w-full px-3 py-2 border border-red-300 rounded-lg bg-white text-gray-900"
              />
            </label>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={close.isPending || (windowDays === 0 && !isTheName(typed, name))}
              className={DANGER}
            >
              {close.isPending ? t('tenants.close.closing') : t('tenants.close.yes')}
            </button>
            <button
              type="button"
              disabled={close.isPending}
              onClick={() => {
                close.reset();
                setTyped('');
                setArmed(false);
              }}
              className={QUIET}
            >
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}
      {close.isError && (
        <p role="alert" className="text-red-700">
          {t('tenants.close.failed')} {serverMessage(close.error)}
        </p>
      )}
    </div>
  );
};

/** What the close promised, and the way back while there is one. */
const Closed: React.FC<{ tenantId: string; promise: ClosePromise; onReopened: () => void }> = ({
  tenantId,
  promise,
  onReopened,
}) => {
  const { t, locale } = useLocale();
  const { dateTime } = useFormatters();
  const client = useQueryClient();
  const reopen = useMutation({
    mutationFn: () => reopenOrganisation(tenantId),
    onSuccess: onReopened,
    onError: () => client.invalidateQueries({ queryKey: closureKey(tenantId) }),
  });
  // The clock here only decides whether to offer it: the API decides whether
  // it happens.
  const until = promise.canReopenUntil;
  const reopenable = until !== null && Date.parse(until) > Date.now();
  const theirsToEnd = promise.outlivingAccess[locale];
  return (
    <div className="space-y-3 text-sm text-gray-700">
      <p>{promise.erasureCompletesText[locale]}</p>
      <StaysLonger />
      {reopenable ? (
        <>
          <p>{t('tenants.closed.reopen.until', { when: dateTime(until) })}</p>
          <button type="button" disabled={reopen.isPending} onClick={() => reopen.mutate()} className={QUIET}>
            {reopen.isPending ? t('tenants.closed.reopening') : t('tenants.closed.reopen')}
          </button>
        </>
      ) : (
        <p>{t('tenants.closed.final')}</p>
      )}
      {reopen.isError && (
        <p role="alert" className="text-red-700">
          {t('tenants.closed.reopen.failed')} {serverMessage(reopen.error)}
        </p>
      )}
      {theirsToEnd.length > 0 && (
        <div>
          <h3 className="font-medium text-gray-900">{t('tenants.closed.theirs')}</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {theirsToEnd.map((access) => (
              <li key={access.id}>
                <span className="font-medium">{access.heading}</span>: {access.body} ({access.where})
              </li>
            ))}
          </ul>
        </div>
      )}
      {promise.neverTouched[locale].split('\n\n').map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
    </div>
  );
};

export default CloseOrganisation;
