// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The provider setup checklist (workplan 0061).
 *
 * What a person must do IN THE PROVIDER before a migration can read anything.
 * The wizard already said all of this, but it said it in one amber paragraph
 * and kept its state in memory — so somebody who reached the credentials step,
 * found that a Box admin has to authorise the app, and came back the next day
 * started from an empty form. This is the same guidance as a list that
 * REMEMBERS, per tenant, so a colleague can pick it up.
 *
 * Two things are deliberately prominent:
 *
 *  - **What each step yields.** Nearly every step ends with a value to paste
 *    into the wizard later; naming it turns "do this in the console" into
 *    "come back with this".
 *  - **Which steps need somebody else.** An administrator authorising the app
 *    is the usual reason a setup stops halfway, so the header counts those
 *    separately rather than leaving "3 of 7" to explain itself.
 *
 * `skipped` is a first-class answer, not a hidden one: a step that genuinely
 * does not apply is recorded as decided rather than left open forever.
 *
 * ONE PAGE OF HELP (the UX sweep, 2026-10-17). The checklist and the chooser
 * keep Help's two tabs, sit in the guides' width, and title themselves with
 * an `<h2>` under the frame's `<h1>`, as the guides do. A destination's
 * checklist says *new provider*: the intro the owner kept says *old*, and is
 * a source's. On a phone, Skip sits in a step's title row rather than in a
 * third column that squeezed the step's words, and the administrator
 * question says which answer is chosen to a screen reader too.
 */

import React from 'react';
import { useParams, Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronRight, CircleDashed, SkipForward, UserCog } from 'lucide-react';
import { setupApi, type SetupChecklist, type SetupStepStatusDto } from '../services/mapping-service.ts';
import {
  providersWithSetup,
  providerDisplayName,
  setupStepsFor,
  type GrantProvider,
} from '@openmig/shared';
import { isSelfHost } from '../services/edition.ts';
import { useT, useFormatters, useLocale, type StringKey } from '../i18n/index.tsx';
import type { Locale } from '../i18n/strings.ts';
import { serverMessage } from '../services/api.ts';
import { GUIDE_SLUGS } from './Docs.tsx';
import { cardGuideHref, SOURCE_CARDS } from '../components/front-door-cards.ts';
import { HelpTabs } from '../components/HelpTabs.tsx';
// The name on the button a provider's consent draws, kept once beside the
// consent window's own sentence (workplan 0145 T5).
import { GRANT_PROVIDER_NAMES } from '../services/consent-window.ts';

const StepRow: React.FC<{
  status: SetupStepStatusDto;
  busy: boolean;
  /** The first step still open — the one somebody is on, so its how-to starts open. */
  current: boolean;
  onSet: (state: 'open' | 'done' | 'skipped') => void;
}> = ({ status, busy, current, onSet }) => {
  const t = useT();
  const { relativeToNow, dateTime } = useFormatters();
  const { step, state } = status;
  const settled = state !== 'open';

  return (
    // A row of the steps' white card (`Setup`), the list item being the card's.
    <div className="flex gap-4 items-start py-4">
      <button
        type="button"
        disabled={busy}
        onClick={() => onSet(state === 'done' ? 'open' : 'done')}
        aria-label={state === 'done' ? t('setup.untick') : t('setup.tick')}
        className={`mt-0.5 shrink-0 w-6 h-6 rounded border flex items-center justify-center disabled:opacity-50 ${
          state === 'done'
            ? 'bg-green-600 border-green-600 text-white'
            : 'bg-white border-gray-300 text-transparent hover:border-gray-400'
        }`}
      >
        <Check className="w-4 h-4" />
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`font-medium ${state === 'skipped' ? 'text-gray-500 line-through' : 'text-gray-900'}`}
          >
            {t(step.titleKey as StringKey)}
          </span>
          {step.needsAnotherPerson && (
            <span
              className="inline-flex items-center gap-1 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5"
              title={t('setup.needsAnotherPerson.hint')}
            >
              <UserCog className="w-3 h-3" />
              {t('setup.needsAnotherPerson')}
            </span>
          )}
          {/* In the title's row, not a column of its own: on a phone that
              column squeezed the how-to and the state line into the middle.
              A finger high, and `-my-2.5` so the row stays the title's
              height and the tick box stays level with the title. */}
          <button
            type="button"
            disabled={busy}
            onClick={() => onSet(state === 'skipped' ? 'open' : 'skipped')}
            className="ml-auto shrink-0 min-h-[44px] -my-2.5 px-2 text-sm text-gray-500 hover:text-gray-700 disabled:opacity-50 inline-flex items-center gap-1"
          >
            <SkipForward className="w-4 h-4" />
            {state === 'skipped' ? t('setup.unskip') : t('setup.skip')}
          </button>
        </div>

        {/* The how-to folds under the title (0118 T1): the step somebody is
            on is open, the others wait. Eight paragraphs in a row were a
            wall; what each step yields stays in plain view. */}
        <details className="mt-1 text-sm" open={current}>
          <summary className="cursor-pointer text-gray-500 select-none">{t('fold.how')}</summary>
          <p className="mt-1 text-gray-600">{t(step.detailKey as StringKey)}</p>
        </details>

        {step.yieldsKey && (
          <p className="mt-1 text-sm text-blue-800">
            <span className="font-medium">{t('setup.yields')}</span>{' '}
            {t(step.yieldsKey as StringKey)}
          </p>
        )}

        {settled && (
          <p className="mt-2 text-xs text-gray-500">
            {state === 'done' ? t('setup.state.done') : t('setup.state.skipped')}
            {status.decidedAt ? (
              // The day and time beside the age, where they were its hover
              // text (0145 T7 (b)).
              <span>
                {' · '}
                {status.decidedBy ?? ''} {relativeToNow(status.decidedAt)}{' '}
                <time dateTime={status.decidedAt}>({dateTime(status.decidedAt)})</time>
              </span>
            ) : null}
          </p>
        )}
      </div>
    </div>
  );
};

/**
 * The card's own guide section, `/docs/<slug>#<section>`, read from the card
 * for the side this checklist is for (workplan 0148 T4), and only when this
 * build ships that guide. This was a `guideSlug` function mapping the Google
 * and Microsoft families by hand, and it knew no target.
 */
function guideHref(side: 'source' | 'target', provider: string): string | undefined {
  const href = cardGuideHref(side, provider);
  const slug = href?.slice('/docs/'.length).split('#')[0];
  return slug !== undefined && GUIDE_SLUGS.has(slug) ? href : undefined;
}

/**
 * Whose app the server left every step out for, or undefined (workplan 0148
 * T2 (b)).
 *
 * The managed route leaves out a step about one's own app where the deployment
 * carries that provider's (`setupStepsFor(side, provider, facts)`). An empty
 * answer is then not "nothing to prepare": the tester still presses a button,
 * and the page says which. The profile compiled into this bundle is the one
 * the server filtered, so an empty answer for a profile whose every step is an
 * own-app step can only be that. A profile with nothing in it, or with a step
 * no deployment app replaces, keeps "Nothing to set up".
 */
function emptiedByDeploymentApp(
  side: 'source' | 'target',
  provider: string,
  shown: number,
): GrantProvider | undefined {
  if (shown > 0) return undefined;
  const profile = setupStepsFor(side, provider);
  const owners = new Set(profile.map((step) => step.ownAppOnly));
  const [owner] = [...owners];
  return owners.size === 1 && owner !== undefined ? owner : undefined;
}

/** The source cards retired for new migrations (`connectionOnly`): no tile of their own here. */
const RETIRED_SOURCES: ReadonlySet<string> = new Set(
  SOURCE_CARDS.filter((card) => 'connectionOnly' in card && card.connectionOnly).map((card) => card.id),
);

/**
 * The chooser's tiles for a side, by name in the reader's alphabet (the UX
 * sweep, 2026-10-17). They were the profiles' keys in key order, so IMAP sat
 * between the two Microsoft registrations, and:
 *
 * - the cards retired for new migrations, Google Calendar and Google
 *   Contacts, had tiles. Their profiles stay, so the *Setup steps* links on
 *   Accounts still open their checklists;
 * - the Microsoft 365 account, the usual Microsoft card, had none. Its
 *   checklist exists and says there is nothing to prepare, which holds where
 *   the deployment carries Microsoft's app; it is offered off the appliance
 *   only, which carries no app of anybody's. Its own-app profile is 0148 T5
 *   (b)'s.
 */
function chooserTiles(side: 'source' | 'target', locale: Locale): string[] {
  const tiles = providersWithSetup(side).filter((p) => side !== 'source' || !RETIRED_SOURCES.has(p));
  if (side === 'source' && !isSelfHost() && !tiles.includes('microsoft')) tiles.push('microsoft');
  return tiles.sort((a, b) => providerDisplayName(a, locale).localeCompare(providerDisplayName(b, locale), locale));
}

/**
 * "Which provider?" — the screen the nav used to skip (workplan 0068).
 *
 * `Layout.tsx` linked straight to `/setup/source/box`, so everybody's checklist
 * was Box's regardless of what they were actually migrating. The owner hit it
 * within a minute of opening the page and asked whether it was demo data. It
 * was not; it was a hardcoded href.
 */
const ProviderChooser: React.FC = () => {
  const t = useT();
  const { locale } = useLocale();
  // As Accounts is (2026-10-05): the question on the paper, each side a white
  // card, and each tile saying it opens. The question is an `<h2>`: the
  // frame's `<h1>` names the screen, *Help*, as on the guides' tab.
  return (
    <div className="space-y-6 max-w-3xl">
      <HelpTabs />
      <div>
        <h2 className="text-2xl font-bold text-gray-900">{t('setup.choose.title')}</h2>
        <p className="mt-1 text-gray-600">{t('setup.choose.intro')}</p>
      </div>
      {(['source', 'target'] as const).map((side) => (
        <section
          key={side}
          aria-labelledby={`setup-${side}`}
          className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6"
        >
          <h3 id={`setup-${side}`} className="text-lg font-semibold text-gray-900">
            {t(side === 'source' ? 'setup.choose.sources' : 'setup.choose.targets')}
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {chooserTiles(side, locale).map((p) => (
              <Link
                key={`${side}:${p}`}
                to={`/setup/${side}/${p}`}
                className="group flex items-center justify-between gap-2 border border-gray-200 rounded-lg px-4 py-3 text-gray-900 hover:border-blue-300 hover:bg-blue-50"
              >
                {/* The provider's own name, not the wizard's key: nobody can
                    guess `oauth2` means Entra ID (workplan 0074). */}
                <span>{providerDisplayName(p, locale)}</span>
                <ChevronRight className="w-4 h-4 shrink-0 text-gray-400 group-hover:text-blue-700" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};

/**
 * Whether this PERSON administers the provider — which narrows what they can
 * usefully be shown (owner decision, workplan 0068).
 *
 * Deliberately **not** stored in the ledger beside the step states. A step's
 * state is a fact about the tenant's setup that a colleague should inherit;
 * "am I an administrator?" is a fact about whoever is looking, and two people
 * on the same tenant have different answers. Storing it per tenant would mean
 * the first person to answer decides what the second one sees.
 */
type AdminAnswer = 'yes' | 'no' | 'unknown';

function useAdminAnswer(side: string, provider: string) {
  const key = `setup.admin.${side}.${provider}`;
  const [answer, setAnswer] = React.useState<AdminAnswer>(() => {
    const stored = globalThis.localStorage?.getItem(key);
    return stored === 'yes' || stored === 'no' ? stored : 'unknown';
  });
  const set = (a: AdminAnswer) => {
    setAnswer(a);
    if (a === 'unknown') globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, a);
  };
  return [answer, set] as const;
}

const Setup: React.FC = () => {
  const t = useT();
  const { locale } = useLocale();
  const { side, provider } = useParams<{ side: string; provider: string }>();
  // Back to Accounts, wherever it was opened from: *Start a migration* opens
  // it in a tab of its own, so its screens are still where they were, and
  // the wizard it used to lead back to retired (0153 D5).
  const backTo: { to: string; labelKey: StringKey } = { to: '/connections', labelKey: 'setup.backToConnections' };
  const queryClient = useQueryClient();
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const questionId = React.useId();

  const resolvedSide: 'source' | 'target' = side === 'target' ? 'target' : 'source';
  const [adminAnswer, setAdminAnswer] = useAdminAnswer(resolvedSide, provider ?? '');
  const key = ['setup', resolvedSide, provider ?? ''];

  const { data, isLoading, error } = useQuery<SetupChecklist>({
    queryKey: key,
    queryFn: () => setupApi.get(resolvedSide, provider ?? ''),
    enabled: Boolean(provider),
  });

  const set = async (stepKey: string, state: 'open' | 'done' | 'skipped') => {
    setBusyKey(stepKey);
    try {
      const refreshed = await setupApi.setStep(resolvedSide, provider ?? '', stepKey, state);
      queryClient.setQueryData(key, refreshed);
    } finally {
      setBusyKey(null);
    }
  };

  // No provider in the URL: ask which one, rather than picking for them.
  if (!provider) return <ProviderChooser />;

  if (isLoading) return <div className="text-gray-500">{t('common.loading')}</div>;
  if (error) return <div className="text-red-700">{serverMessage(error)}</div>;
  if (!data) return null;

  const { progress } = data;
  // Whether the narrowing question means anything here. The answer is
  // remembered per side and provider on this device, so where it is not
  // asked a stored "no" must not arrange the list either: it would put a
  // "What you can do yourself" heading over every step, under no question.
  const asksAdmin = data.steps.some((s) => s.step.needsAnotherPerson);
  const answer: AdminAnswer = asksAdmin ? adminAnswer : 'unknown';

  // The page the others are (2026-10-05): the title and where it is on the
  // paper, the question and the steps in white cards. Narrower than a list,
  // since the steps are sentences to read.
  return (
    <div className="space-y-6 max-w-3xl">
      {/* Help's tabs, as on the chooser and the guides: a checklist is a page
          of Help, and its way back to Accounts stays below (0153 D5). */}
      <HelpTabs />
      <div className="flex flex-wrap gap-4">
        {/* Back to where you actually came FROM (workplan 0074). This was a
            hardcoded link to the wizard, so reaching the checklist from
            Connections — which links here by design since 0065 — sent you
            somewhere you had never been. The linking screen says where it is;
            the wizard stays the default for a direct URL, because that is
            where most people arrive from. */}
        <Link to={backTo.to} className="text-sm text-blue-700 hover:underline">
          {t(backTo.labelKey)}
        </Link>
        {/* The long-form guide, in the app rather than as a filename nobody
            in a browser can open (workplan 0063), opened at the card's own
            section (0148 T4) — and only when this build ships it: a link to
            a guide that is not there opened "There is no guide by that name". */}
        {(() => {
          const href = guideHref(data.side, data.provider);
          return href ? (
            <Link to={href} className="text-sm text-blue-700 hover:underline">
              {t('setup.fullGuide')}
            </Link>
          ) : null;
        })()}
      </div>

      <div>
        <h2 className="text-2xl font-bold text-gray-900">
          {t('setup.title')} — {providerDisplayName(data.provider, locale)}
        </h2>
        {data.steps.length > 0 && (
          <p className="mt-1 text-gray-600">{t(data.side === 'target' ? 'setup.target.intro' : 'setup.intro')}</p>
        )}
      </div>

      {data.steps.length === 0 ? (
        // An empty list is a real answer, not a missing page — and where the
        // service's own app emptied it, the answer is the button to press.
        (() => {
          const app = emptiedByDeploymentApp(data.side, data.provider, data.steps.length);
          return (
            <p className="bg-white rounded-lg border border-gray-200 p-6 text-gray-600">
              {app
                ? t('setup.deploymentApp', { provider: GRANT_PROVIDER_NAMES[app] })
                : t('setup.nothingToDo')}
            </p>
          );
        })()
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className={progress.complete ? 'text-green-700 font-medium' : 'text-gray-700'}>
              {progress.done + progress.skipped} / {progress.total} {t('setup.settled')}
            </span>
            {progress.blockedOnOthers > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-800">
                <UserCog className="w-4 h-4" />
                {progress.blockedOnOthers} {t('setup.waitingOnOthers')}
              </span>
            )}
            {progress.complete && <span className="text-green-700">{t('setup.allDone')}</span>}
            {!progress.complete && progress.open > 0 && (
              <span className="inline-flex items-center gap-1 text-gray-500">
                <CircleDashed className="w-4 h-4" />
                {progress.open} {t('setup.stillOpen')}
              </span>
            )}
          </div>

          {/* The narrowing question (owner decision, workplan 0068). Asked
              BEFORE the list, because the answer changes what most of the list
              means: an admin sees seven things to do, while somebody without
              those rights sees four they can do and three to hand over. Showing
              everyone all seven made the page look like more work than it is.
              Asked only where a step needs somebody else (0148 T5 (a)): on
              Apple's or Soverin's list every step is the holder's own, every
              answer showed the same list, and a person with a personal Apple
              account was asked whether they administer it for an organisation. */}
          {asksAdmin && (
            <div className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6">
              <p id={questionId} className="text-sm font-medium text-gray-900">
                {t('setup.admin.question')} — {providerDisplayName(data.provider, locale)}
              </p>
              {/* The chosen answer is said, not only coloured. */}
              <div role="group" aria-labelledby={questionId} className="mt-2 flex flex-wrap gap-2">
                {(['yes', 'no', 'unknown'] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={adminAnswer === a}
                    onClick={() => setAdminAnswer(a)}
                    className={`text-sm rounded px-3 py-1.5 border ${
                      adminAnswer === a
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white border-gray-300 text-gray-700 hover:border-gray-400'
                    }`}
                  >
                    {t(
                      a === 'yes'
                        ? 'setup.admin.yes'
                        : a === 'no'
                          ? 'setup.admin.no'
                          : 'setup.admin.unsure',
                    )}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-gray-500">{t('setup.admin.hint')}</p>
            </div>
          )}

          {(() => {
            // With "no", the admin-gated steps are not hidden — hiding work
            // does not make it go away, and somebody has to chase it. They are
            // SEPARATED, under a heading that says whose they are.
            const mine =
              answer === 'no' ? data.steps.filter((s) => !s.step.needsAnotherPerson) : data.steps;
            const theirs = answer === 'no' ? data.steps.filter((s) => s.step.needsAnotherPerson) : [];
            const list = (rows: typeof data.steps, heading?: React.ReactNode) => {
              const current = rows.find((s) => s.state === 'open')?.step.key;
              return (
                <section className="bg-white rounded-lg border border-gray-200 px-4 pt-2 sm:px-6">
                  {heading}
                  <ul className="divide-y divide-gray-200">
                    {rows.map((s) => (
                      <li key={s.step.key}>
                        <StepRow
                          status={s}
                          busy={busyKey === s.step.key}
                          current={s.step.key === current}
                          onSet={(state) => set(s.step.key, state)}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              );
            };
            return (
              <>
                {mine.length > 0 &&
                  list(
                    mine,
                    answer === 'no' ? (
                      <h3 className="pt-2 text-sm font-medium text-gray-700">{t('setup.yours')}</h3>
                    ) : undefined,
                  )}
                {theirs.length > 0 &&
                  list(
                    theirs,
                    <div className="pt-2">
                      <h3 className="text-sm font-medium text-amber-800">{t('setup.forYourAdmin')}</h3>
                      <p className="mt-1 text-sm text-gray-600">{t('setup.forYourAdmin.hint')}</p>
                    </div>,
                  )}
              </>
            );
          })()}
        </>
      )}
    </div>
  );
};

export default Setup;
