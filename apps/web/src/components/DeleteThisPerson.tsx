// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * DELETE A PERSON, ASKED FIRST (workplan 0189 T18, finding F31).
 *
 * The privacy policy says of the people you migrate for: *"We keep all three
 * until you delete that person"*, their name, the address for their links and
 * how their pages speak to them (§4.6). The API could delete one
 * (`DELETE /people/{id}`). No screen did, so the sentence promised something
 * nobody could do.
 *
 * WHAT GOES AND WHAT STAYS IS SAID BEFORE THE YES, because neither is obvious
 * from the word *delete*:
 *
 * - what was entered for the person goes, and the links made for them stop
 *   working (`person_link` goes with the person). With their progress link
 *   goes the one page where they could follow along and take back the access
 *   they gave, so the question says that too. Only where a link of theirs
 *   may still work: a line about links nobody made says nothing true;
 * - their migrations stay, and go on copying. They are nobody's again, and
 *   the Migrations page lists them under *Not with a person yet*
 *   (`deletePerson` in `packages/managed/src/people.ts`).
 *
 * THE QUESTION IS BUILT AS *Delete* ON THE ACCOUNTS PAGE IS (0189 T12): two
 * answers of one size, the safe one first and holding focus, so the question
 * is read out with it. A no gives focus back to the press that asked. The yes
 * keeps focus while it works, and a second press sends nothing (T17).
 *
 * AFTERWARDS the person's page is no more, so the press lands on Migrations,
 * which says once that the person is deleted (`PersonGone`), handed over with
 * the address as a start is (`JustStarted`).
 */
import React from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { PeopleResponse } from '@openmig/shared';
import { useT } from '../i18n/index.tsx';
import { serverMessage } from '../services/api.ts';
import { deletePerson } from '../services/operating-service.ts';

/** What a delete hands to the page it lands on: who went, and how many migrations of theirs stay. */
export const gone = (name: string, migrations: number) => ({ personGone: { name, migrations } }) as const;

const goneIn = (state: unknown): { name: string; migrations: number } | null => {
  const said = (state as { personGone?: unknown } | null)?.personGone as
    | { name?: unknown; migrations?: unknown }
    | undefined;
  if (typeof said?.name !== 'string') return null;
  return { name: said.name, migrations: typeof said.migrations === 'number' ? said.migrations : 0 };
};

const ANSWER =
  'min-h-[44px] px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-900 hover:bg-gray-50 aria-disabled:opacity-50 aria-disabled:cursor-not-allowed';

export const DeleteThisPerson: React.FC<{
  readonly person: { readonly id: string; readonly displayName?: string | null | undefined };
  /** How many migrations are theirs: they stay, and the question says so. */
  readonly migrations: number;
  /** Whether a link made for them may still work. True where that is not known. */
  readonly linksMayWork: boolean;
}> = ({ person, migrations, linksMayWork }) => {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const name = person.displayName ?? '';
  const [asking, setAsking] = React.useState(false);
  const [working, setWorking] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);
  const headingId = React.useId();
  const questionId = React.useId();
  const opener = React.useRef<HTMLButtonElement>(null);
  const no = React.useRef<HTMLButtonElement>(null);
  React.useLayoutEffect(() => {
    if (asking) no.current?.focus();
  }, [asking]);

  const yes = async () => {
    if (working) return;
    setWorking(true);
    setFailed(null);
    try {
      await deletePerson(person.id);
      // The page it lands on must not show the person it says is deleted, not
      // even until the list is read again. So the list it holds is brought up
      // to date here as the server did it: the person goes, and their
      // migrations are nobody's. Then it is read again.
      queryClient.setQueryData<PeopleResponse>(['people'], (was) => {
        if (!was) return was;
        const theirs = was.people.find((p) => p.id === person.id)?.migrations ?? [];
        return {
          ...was,
          people: was.people.filter((p) => p.id !== person.id),
          unassigned: [...was.unassigned, ...theirs],
        };
      });
      void queryClient.invalidateQueries({ queryKey: ['people'] });
      void navigate('/mappings', { state: gone(name, migrations) });
    } catch (error) {
      setFailed(serverMessage(error));
      setWorking(false);
    }
  };

  return (
    <section aria-labelledby={headingId} className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6">
      <h2 id={headingId} className="text-lg font-semibold text-gray-900">
        {t('person.delete.title')}
      </h2>
      <p className="mt-1 text-sm text-gray-600">{t('person.delete.hint', { name })}</p>
      <button
        ref={opener}
        type="button"
        aria-expanded={asking}
        onClick={() => setAsking(true)}
        className="mt-3 min-h-[44px] px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-900 hover:bg-gray-50"
      >
        {t('person.delete.open', { name })}
      </button>

      {asking && (
        <div role="group" aria-labelledby={questionId} className="mt-4 border-t border-gray-200 pt-4">
          <p id={questionId} className="font-medium text-gray-900 break-words">
            {t('person.delete.question', { name })}
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
            <li>{t('person.delete.goes', { name })}</li>
            {linksMayWork && <li>{t('person.delete.links', { name })}</li>}
            {migrations > 0 && (
              <li>{t(migrations === 1 ? 'person.delete.migrationsStay.one' : 'person.delete.migrationsStay.many')}</li>
            )}
            <li>{t('person.delete.final')}</li>
          </ul>
          {/* Two answers of one size, and neither louder. The safe one first. */}
          <div className="mt-3 grid auto-rows-fr grid-cols-1 gap-2 sm:max-w-md sm:grid-cols-2">
            <button
              ref={no}
              type="button"
              aria-describedby={questionId}
              className={ANSWER}
              onClick={() => {
                if (working) return;
                setAsking(false);
                setFailed(null);
                opener.current?.focus();
              }}
            >
              {t('person.delete.no')}
            </button>
            <button type="button" aria-disabled={working || undefined} className={ANSWER} onClick={() => void yes()}>
              {t(working ? 'person.delete.working' : 'person.delete.yes', { name })}
            </button>
          </div>
          {failed !== null && (
            <p role="alert" className="mt-2 text-sm text-red-800">
              <span className="font-medium">{t('person.delete.failed')}</span> {failed}
            </p>
          )}
        </div>
      )}
    </section>
  );
};

/**
 * THE PERSON IS DELETED, SAID ONCE on the page the press lands on. Taken out
 * of the address once read, as `JustStarted` does: a page reloaded a day
 * later must not say it again.
 */
export const PersonGone: React.FC<{ className?: string }> = ({ className }) => {
  const t = useT();
  const location = useLocation();
  const navigate = useNavigate();
  const [said] = React.useState(() => goneIn(location.state));
  const here = `${location.pathname}${location.search}${location.hash}`;
  React.useEffect(() => {
    if (goneIn(location.state)) void navigate(here, { replace: true, state: null });
  }, [here, location.state, navigate]);
  if (!said) return null;
  return (
    <p
      role="status"
      data-person-gone
      className={['rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900', className].filter(Boolean).join(' ')}
    >
      {t('person.delete.done', { name: said.name })}
      {said.migrations > 0
        ? ` ${t(said.migrations === 1 ? 'person.delete.done.migrations.one' : 'person.delete.done.migrations.many')}`
        : ''}
    </p>
  );
};

export default DeleteThisPerson;
