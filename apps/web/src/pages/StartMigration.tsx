// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * START A MIGRATION (workplan 0153 T4, with T7's defaults; drawn in
 * `docs/design/0152-0154/wf-start-a-migration.svg`).
 *
 * Six screens that ask a person what the four-step wizard asks a builder, in
 * the order a family thinks it: who it is for, which accounts they are
 * leaving, what moves, connecting those accounts, where each thing goes, and
 * one screen that checks and starts. What each answer means for the server is
 * `start-plan.ts`'s, which a test holds; this page asks, and draws what that
 * module returns.
 *
 * - **Who is it for?** Somebody already on Migrations, or a new name. A
 *   person's page opens this with `?person=`, and that person is chosen.
 *   Otherwise the signed-in member's own person (`you`, ADR-0050 as amended
 *   on 2026-11-19) is chosen until anything else is. Nobody is created here:
 *   the person is created with their migrations, on the last screen, so
 *   leaving half-way leaves no empty card behind.
 * - **Which account are you leaving?** Six tiles, none ticked, more than one
 *   allowed (D1). A tile that has not met a real account says so (0131 D6).
 *   A server by its protocol is IMAP, which is *Another mail provider*: the
 *   fold under the tiles says so, and ticks it (0153 open question 5). An
 *   export has no line of its own: it sits under its provider (item 2).
 * - **What moves?** Per provider, the data types it can give on this
 *   deployment, all ticked; the ones it cannot give in a line of their own,
 *   blamed on the provider (T7 (e)). Asked before any sign-in, so each sign-in
 *   asks for exactly what was ticked (T1 (c)). Google's Docs and Dropbox's
 *   Paper docs have no file to copy, so their format is chosen here, with the
 *   wizard's own choosers and the wizard's own defaults. Under Google, its
 *   photos *from a Takeout export*, unticked: the person asks Google for it,
 *   and the migration it makes waits for it, in a folder of the destination's
 *   own files, until it is started there (`exportMigration`).
 *
 * Each screen starts at the top with focus on its heading (0145 T3 (a)).
 */
import React from 'react';
import { usePageNamesTheTab } from '../components/tab-title.tsx';
import axios from 'axios';
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ARCHIVE_PROVIDER_NAMES,
  ARCHIVE_PROVIDER_ORIGINS,
  TARGET_TYPE_DOMAINS,
  credentialFieldsFor,
  formDefaultsFor,
  grantableTargetFaces,
  isPasswordKind,
  scopeFamilyOfSourceCard,
  scopeManifestFor,
  providerDisplayName,
  qualifiedAnswerFor,
  sourceCardIsExperimental,
  sourceFaceIsExperimental,
  wizardTypeForConnectionKind,
  addressKey,
  isAddress,
  isWindowedDomain,
  mailLoginOf,
  personFillableKeys,
  type ArchiveProvider,
  type DiscoveryDomain,
  type DropboxPaperPolicy,
  type Person,
  type ScopeManifest,
  type WizardTargetType,
} from '@openmig/shared';
import { addMigrationToPerson, createPerson, fetchPeople } from '../services/operating-service.ts';
import {
  createAddressChange,
  deleteAddressChange,
  fetchAddressChanges,
  updateAddressChange,
  type AddressChange,
} from '../services/address-change-service.ts';
import {
  AddressStep,
  addressProposals,
  movesOnTo,
  type AskedAddress,
  type AddressAnswer,
  type AddressFailure,
  type OtherChange,
} from '../components/AddressStep.tsx';
import {
  connectionsApi,
  mappingApi,
  providerAccountsApi,
  providerClientsApi,
  scopeManifestApi,
  type ConnectionSummary,
  type CreateMappingInput,
  type FolderListing,
  type TestConnectionResult,
} from '../services/mapping-service.ts';
import { serverGuides, serverMessage } from '../services/api.ts';
import { GuideLink, GuideLinks } from '../components/GuideLink.tsx';
import { forgetMappingLifecycle } from '../services/mapping-cache.ts';
import {
  START_PROVIDERS,
  TYPE_ORDER,
  cannotGive,
  carrierOf,
  connectionsFor,
  destinationByLink,
  destinationsFor,
  grantableByLink,
  grantProvidersServed,
  type GrantLinkProvider,
  migrationsFor,
  offers,
  EXPORT_CARD,
  exportDestinations,
  exportFolderOf,
  exportMigration,
  exportOf,
  folderKeyOf,
  folderValue,
  foldersListable,
  offersOneFolder,
  folderNamedAfter,
  sharesItsDestination,
  type ConnectionNeed,
  type MicrosoftMailThrough,
  type PlanChoices,
  type PlannedMigration,
  type Route,
  type ServedFacts,
  type StartProvider,
} from '../services/start-plan.ts';
import { MigrationCountSection, useMigrationCount } from '../components/ConfirmMigration.tsx';
import { DestinationSpaceLines } from '../components/DestinationSpace.tsx';
import { CeilingAtStartNote, measuredBytes } from '../components/CeilingAtStartNote.tsx';
import { PathsAtStartNote } from '../components/PathsAtStartNote.tsx';
import { needsAcknowledgement } from '../components/confirm/native-refusals.tsx';
import ScopeManifestPanel from '../components/confirm/ScopeManifestPanel.tsx';
import { LimitsBeforeStart } from '../components/confirm/LimitsBeforeStart.tsx';
import { WhatStartDoes } from '../components/confirm/WhatStartDoes.tsx';
import { STARTED } from '../components/JustStarted.tsx';
import AlphaGoogleLine from '../components/AlphaGoogleLine.tsx';
import { ConsentLines } from '../components/ProviderConsent.tsx';
import { PersonGrantLinkSection, isGoogleKind } from '../components/MappingLinksPanel.tsx';
import { personLinkApi } from '../services/grant-link-service.ts';
import { AccountForm } from '../components/AccountForm.tsx';
import ProviderTile, { providerName } from '../components/ProviderTile.tsx';
import { DataTypeIcon, DataTypeLabel } from '../components/icons/data-type-icons.tsx';
import { ExperimentalTag, ExperimentalWhy } from '../components/ExperimentalTag.tsx';
import { Hint } from '../components/Hint.tsx';
import {
  NativeFilePolicyChooser,
  SUGGESTED_FORMATS,
  type NativeFilePolicyByKind,
} from '../components/NativeFilePolicyChooser.tsx';
import { PaperFormatChooser, SUGGESTED_PAPER_FORMAT } from '../components/PaperFormatChooser.tsx';
import { DOMAIN_STRING_KEY } from '../i18n/domain-words.ts';
import { useLocale, useFormatters, type StringKey } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';
import { forgetKept, readKept, useKept, withoutSecrets } from './start-kept.ts';

/** The six screens, in the drawing's order. */
const STEPS = ['who', 'from', 'what', 'connect', 'to', 'check'] as const;
/**
 * And a seventh, `address`, between `to` and `check`, where an address
 * changes or the person says it does (workplan 0168 §6.2, D9).
 */
const WITH_ADDRESS = ['who', 'from', 'what', 'connect', 'to', 'address', 'check'] as const;
type Step = (typeof WITH_ADDRESS)[number];
const isStep = (name: string | null): name is Step => (WITH_ADDRESS as ReadonlyArray<string>).includes(name ?? '');

/**
 * What a history entry of the flow carries (workplan 0189 T13, F13): which
 * flow it belongs to, so that a reload finds its answers and no other flow's,
 * and how many of the flow's entries lie before it, so that *Set up* can take
 * them out of the history.
 */
interface FlowEntry {
  readonly startFlow: string;
  readonly depth: number;
}
const flowEntryOf = (state: unknown): FlowEntry | null => {
  const entry = state as Partial<FlowEntry> | null;
  return entry !== null && typeof entry === 'object' && typeof entry.startFlow === 'string' && typeof entry.depth === 'number'
    ? { startFlow: entry.startFlow, depth: entry.depth }
    : null;
};
/** A name for a flow: only ever compared with itself, within one tab. */
const newFlow = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const HEADING: Readonly<Record<Step, StringKey>> = {
  who: 'start.who.heading',
  from: 'start.from.heading',
  what: 'start.what.heading',
  connect: 'start.connect.heading',
  to: 'start.to.heading',
  address: 'start.address.heading',
  check: 'start.check.heading',
};

/** Whom the migrations are for: somebody on Migrations already, or a new name. */
export interface Who {
  /** An existing person's id; null for somebody new, named by `name`. */
  readonly personId: string | null;
  readonly name: string;
  /**
   * The accounts are somebody else's (T4, *Who is it for?*): where a grant
   * link can reach them, they connect them themselves, and the one starting
   * never holds that password (0108).
   */
  readonly someoneElse: boolean;
}

/**
 * A row the address step wrote at a Start that went no further (0168 §6.2,
 * B1): which kind of change it was, so another Start changes it rather than
 * adds it again, and only takes back what this flow itself wrote.
 */
interface WrittenHere {
  readonly old: string;
  /**
   * `asked` and `other` were added here; `existing` was the table's, confirmed
   * here; `follows` was the table's too, and moved on here with the asked
   * address it ended at (a second move, 2026-12-26).
   */
  readonly kind: 'asked' | 'other' | 'existing' | 'follows';
  /** For `follows`: the asked address it ended at, by key. */
  readonly for?: string;
  /** For `follows`: where it ended before, and whether this flow may put it back confirmed. */
  readonly was?: { readonly newAddress: string; readonly confirm: boolean };
}

/** One change Start writes for the address step. */
interface PlannedChange {
  readonly key: string;
  readonly old: string;
  readonly new: string;
  /** Written confirmed by whoever presses Start; otherwise waiting for a confirmation. */
  readonly confirm: boolean;
  readonly kind: 'asked' | 'other' | 'existing' | 'follows';
  /** The table's own row, for a change of kind `existing`, and of kind `follows` where the table still holds it so. */
  readonly row?: AddressChange;
  /** For `follows`: the asked address this row ended at, by key. */
  readonly for?: string;
}

/**
 * One line of *Check, then start* about an address (0168 §6.2): it becomes
 * the new one, confirmed by the one pressing for the person (D6), or it waits
 * for a confirmation, the person's where there is one, and changes nothing.
 */
export interface AddressCheckLine {
  readonly key: string;
  readonly old: string;
  readonly new: string;
  readonly said: 'becomes' | 'becomesFor' | 'waitsFor' | 'waits';
  readonly person?: string;
}

/**
 * An account one of the flow's sign-ins is done with: saved before, or added
 * on its screens. What a migration's create names besides the account.
 */
export interface Signed {
  readonly connectionId: string;
  /** The card it was added with (`gmail`, `soverin`): what a create names as its type. */
  readonly card: string;
  /**
   * Whether it can read now: its last check passed. An account saved by its
   * address alone, for somebody else to connect by a link, cannot yet.
   */
  readonly ready: boolean;
  /** Whose data it is: the address a create names (`sourceConfig.username`). */
  readonly username: string;
  /**
   * The login its mail signs in with (`mailLoginOf`): the username, or, at a
   * kind whose sync login is a short username (Infomaniak, 0161), the
   * mailbox's own address. What the address step reads as the new address.
   */
  readonly mailLogin?: string;
  /**
   * What a reused account must say again for each migration, as the account
   * holds it: Box's `userId`, a root folder or path (ADR-0033: one subject
   * per migration).
   */
  readonly perMapping: Readonly<Record<string, string>>;
  /**
   * A password account saved for the person, who types its password on their
   * grant link's page (workplan 0174 §8.2): it waits for them, as a source
   * saved by its address for a link does.
   */
  readonly forPerson?: boolean;
}

/** The values each migration states again when it reuses an account (the create door's per-mapping keys). */
const PER_MAPPING_KEYS = ['userId', 'rootFolderId', 'rootPath'] as const;

const pickPerMapping = (values: Readonly<Record<string, string>> | undefined): Record<string, string> =>
  Object.fromEntries(
    PER_MAPPING_KEYS.flatMap((key) => {
      const value = values?.[key]?.trim();
      return value ? [[key, value] as const] : [];
    }),
  );

/** A saved account, as a migration's create names it. */
const signedFrom = (c: ConnectionSummary): Signed => ({
  connectionId: c.id,
  card: wizardTypeForConnectionKind(c.kind),
  ready: c.status === 'connected',
  username: c.knownValues?.username ?? '',
  mailLogin: mailLoginOf(c.kind, c.knownValues ?? {}).username,
  perMapping: pickPerMapping(c.knownValues),
  ...(c.waitingFor ? { forPerson: true } : {}),
});

/**
 * THE ACCOUNT YOU ALREADY HAVE IS THE DEFAULT, where there is no doubt (the
 * owner, 2026-09-17, as the wizard has it): exactly one saved account of the
 * card, and one whose last check passed. None means a new one; several mean
 * the person chooses, since an account decides whose data is read.
 */
function defaultChoice(saved: ReadonlyArray<ConnectionSummary>): string | undefined {
  if (saved.length === 0) return 'new';
  if (saved.length === 1 && saved[0]!.status === 'connected') return saved[0]!.id;
  return undefined;
}

/** What screens 4 and 5 share: the saved accounts, what each form holds, and what was chosen. */
export interface Accounts {
  readonly saved: ReadonlyArray<ConnectionSummary>;
  readonly loading: boolean;
  /** The saved accounts could not be read: said on screen, and a new account still works (hard rule 9). */
  readonly failed: boolean;
  /** Whose accounts they are, for the name each new one is saved under. */
  readonly personName: string;
  /**
   * The saved account chosen for a side and card (`source:gmail`), `'new'`, or
   * nothing yet. For somebody else's accounts nothing saved is the default:
   * a saved one may well be the person's own who is starting (`noDefault`).
   */
  readonly choice: (
    key: string,
    saved: ReadonlyArray<ConnectionSummary>,
    noDefault?: boolean,
  ) => string | undefined;
  /**
   * An account saved by its address alone, for its owner to connect by a
   * link: kept as chosen. `forPerson`: a password account saved for them
   * (0174 §8.2).
   */
  readonly keep: (key: string, connectionId: string, username: string, forPerson?: boolean) => void;
  readonly choose: (key: string, choice: string) => void;
  readonly values: (key: string, initial: Readonly<Record<string, string>>) => Record<string, string>;
  readonly onValues: (
    key: string,
    initial: Readonly<Record<string, string>>,
  ) => React.Dispatch<React.SetStateAction<Record<string, string>>>;
  /** The account behind a chosen id, from the list or from this flow. */
  readonly signed: (connectionId: string | undefined) => Signed | undefined;
  /** A form's answer: kept where its check passed, offered again where it did not. */
  readonly onAdded: (key: string, added: TestConnectionResult & { id: string }, values: Record<string, string>) => void;
  /** The account a failed check left, for *Try again*. */
  readonly failedCheck: (key: string) => string | undefined;
  readonly tryAgain: (key: string) => void;
  readonly formKey: (key: string) => number;
}

/** A migration the set-up made, with the server's words where a part of it was refused. */
export interface MadeMigration {
  readonly id?: string;
  /** Why the create was refused: nothing was made for this pair. */
  readonly failed?: string;
  /** The guide sections that refusal carries beside its words (0148 T7). */
  readonly guides?: readonly string[];
  /** Made, but not added to the person: Migrations lists it as nobody's yet. */
  readonly notAdded?: string;
}

/** What the set-up made: the person, and each migration by its pair of accounts. */
export interface Made {
  readonly personId: string | undefined;
  readonly migrations: Readonly<Record<string, MadeMigration>>;
}

/** One pair of accounts: the key a planned migration is made and found under. */
const pairKey = (m: PlannedMigration): string => `${m.sourceConnectionId}→${m.targetConnectionId}`;

/**
 * The manifest's rows true of one of these migrations, each narrowed on its
 * own: by its card's family (0153 T1 (a)) and by the data types ticked for
 * it (the UX sweep, 2026-10-17). A row stays when one migration keeps it.
 *
 * Each on its own, not every family against every ticked type: a Google
 * calendar set up beside Dropbox files was told about Drive, its documents
 * and their versions, because the Dropbox files let Google's file rows through.
 *
 * By the CARD's family (2026-10-16): `scopeFamilyOf` knows the mapping
 * file's types, not `apple`, `imap`, `graph` or `oauth2`, so those
 * migrations had no family and were shown only the rows with none.
 */
function scopeManifestForEach(manifest: ScopeManifest, planned: ReadonlyArray<PlannedMigration>): ScopeManifest {
  const each = planned.map((m) => {
    const family = scopeFamilyOfSourceCard(m.sourceCard);
    return scopeManifestFor(manifest, family === undefined ? [] : [family], m.types);
  });
  // `scopeManifestFor` keeps the rows it is given, so a row is found by
  // itself, and the manifest's order stands.
  const kept = (column: 'migrates' | 'partial' | 'doesNotMigrate') =>
    manifest[column].filter((row) => each.some((one) => one[column].includes(row)));
  return {
    version: manifest.version,
    migrates: kept('migrates'),
    partial: kept('partial'),
    doesNotMigrate: kept('doesNotMigrate'),
  };
}

/**
 * The tile's name, where the flow says it otherwise than the card: *Another
 * mail provider* is the IMAP card, named for what a person has rather than
 * how it is reached.
 */
function useProviderLabel(): (provider: StartProvider, inSentence?: boolean) => string {
  const { t, locale } = useLocale();
  return (provider, inSentence = false) =>
    provider !== 'imap'
      ? providerName(provider, 'source', locale)
      : inSentence
        ? t('start.from.otherMail.inSentence')
        : t('start.from.otherMail');
}

/**
 * Whether the reader's browser says motion is fine: the step change scrolls
 * smoothly only then, as the wizard's does (0145 T3 (a)).
 */
const motionWelcome = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: no-preference)').matches;

const StartMigration: React.FC = () => {
  const { t, locale } = useLocale();
  const { list } = useFormatters();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  /**
   * THE FLOW REMEMBERS (workplan 0189 T13, F13; `start-kept.ts`). Each screen
   * is an entry in the browser's history, so its Back goes one screen back and
   * a reload stays where it was. The answers are kept for the tab, and never a
   * password.
   *
   * An entry that carries a flow whose answers the tab still keeps goes on
   * with them: a reload, or the browser's Back and Forward. Any other arrival
   * begins a flow at the first screen, with nothing: a press on *Start a
   * migration*, or an address that names a later screen with no flow behind
   * it.
   */
  const arrivedOn = flowEntryOf(location.state);
  const [began] = React.useState(() => {
    const restored = arrivedOn === null ? null : readKept(arrivedOn.startFlow);
    return restored === null || arrivedOn === null
      ? { flow: newFlow(), restored: null }
      : { flow: arrivedOn.startFlow, restored };
  });
  const { flow, restored } = began;
  const useKeptState = useKept(flow, restored);
  /** This entry, as the flow's own: the first one where the arrival carried no flow. */
  const entry: FlowEntry = arrivedOn?.startFlow === flow ? arrivedOn : { startFlow: flow, depth: 0 };
  /** The address of one of the flow's screens: the first has no `step`, and whatever else it holds stays. */
  const addressOf = (screen: Step): { search: string } => {
    const params = new URLSearchParams(searchParams);
    if (screen === 'who') params.delete('step');
    else params.set('step', screen);
    const search = params.toString();
    return { search: search === '' ? '' : `?${search}` };
  };
  // An entry that is not this flow's becomes its first screen, and a `step`
  // goes out of its address, since nothing of this flow is behind it: the
  // entry a new flow began on, and any other the browser brings the page to
  // while it is open (a press on *Start a migration* in the menu, or an older
  // flow's entry). What an earlier flow left in the tab goes when a new one
  // begins.
  const begun = React.useRef(false);
  React.useEffect(() => {
    if (!begun.current && restored === null) forgetKept();
    begun.current = true;
    if (arrivedOn?.startFlow === flow) return;
    void navigate(addressOf('who'), { replace: true, state: { startFlow: flow, depth: 0 } satisfies FlowEntry });
    // For each entry the browser brings the page to.
  }, [location.key]);
  /**
   * WHERE A SCREEN OPENS IS THE FLOW'S TO SAY, NOT THE BROWSER'S (workplan
   * 0189 T13). A browser puts an entry's scroll back when it returns to that
   * entry. Each screen is an entry now, and the press that leaves one is made
   * from its bottom, where the button is. So the browser's Back opened the
   * screen before at its bottom, with focus on a heading that was out of
   * view (the browser of the first run, 1,830 pixels down).
   *
   * The history takes the word for it: with `manual` an entry's scroll is not
   * put back, and an entry made from here on takes the same setting. Every
   * screen then opens at its top however it was reached, by the two effects
   * below. Leaving the flow hands the scroll back to the browser, for the
   * entry the page is on by then.
   */
  const arrivedBy = useNavigationType();
  React.useLayoutEffect(() => {
    if (!('scrollRestoration' in window.history)) return;
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = 'auto';
    };
  }, []);
  /**
   * AND WHEN THE BROWSER ARRIVES AT AN ENTRY, THE TOP IS ASKED FOR AT ONCE,
   * AND ONCE MORE WHEN IT HAS ARRIVED (2026-12-28, second run on CI). A newer
   * browser than the first run's ends a move that is under way when it goes
   * through the history. The smooth move to the top, begun as the screen
   * changed, stopped where it was: at the bottom after the browser's Back,
   * and 135 pixels down after *Set up*. So an arrival by the history goes to
   * the top without a move that can be ended, and asks again two frames
   * later, once the browser is done with its own part.
   *
   * Every arrival by the history is this effect's: Back and Forward between
   * the screens, the way back to the first entry after *Set up*, and an
   * arrival from another page, which the frame leaves to the browser
   * (`useNewPageAtTheTop`) while the browser no longer acts on this flow's
   * entries. The frames outlive the next change of entry, which follows at
   * once after *Set up*, and are dropped when the flow is left.
   *
   * Only where the page is not at its top already. So opening the flow moves
   * nothing, which is the frame's to do (0145 T3 (a)), and a screen is sent
   * to the top once, by the effect that follows `step`.
   */
  const frames = React.useRef<number[]>([]);
  React.useEffect(() => () => frames.current.forEach((frame) => cancelAnimationFrame(frame)), []);
  React.useLayoutEffect(() => {
    if (arrivedBy !== 'POP') return;
    const toTheTop = (): void => {
      if (window.scrollY !== 0) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    };
    toTheTop();
    frames.current.push(
      requestAnimationFrame(() => {
        frames.current.push(requestAnimationFrame(toTheTop));
      }),
    );
  }, [location.key]);
  const peopleQuery = useQuery({ queryKey: ['people'], queryFn: fetchPeople });
  // What this deployment serves per provider account, as the wizard reads it.
  // A failed or pending read falls back to the static tables, which ask for
  // the narrow set: the direction that cannot over-ask (ADR-0041).
  const { data: providerAccounts } = useQuery({
    queryKey: ['provider-accounts'],
    queryFn: providerAccountsApi.get,
    retry: false,
    staleTime: Infinity,
  });
  // Whose apps this deployment carries; Dropbox's grant link is served only
  // where it carries Dropbox's (workplan 0174 §6). A failed read offers none.
  const { data: providerClients } = useQuery({
    queryKey: ['provider-clients'],
    queryFn: providerClientsApi.get,
    retry: false,
    staleTime: Infinity,
  });
  const served: ServedFacts = React.useMemo(() => {
    const facts: {
      google?: DiscoveryDomain[];
      microsoft?: DiscoveryDomain[];
      googleClient?: 'deployment' | 'connection';
      grantProviders?: GrantLinkProvider[];
    } = {};
    if (providerAccounts?.google) facts.google = providerAccounts.google.domains;
    if (providerAccounts?.google?.client) facts.googleClient = providerAccounts.google.client;
    if (providerAccounts?.microsoft) facts.microsoft = providerAccounts.microsoft.domains;
    // Whose grant links this deployment serves (workplan 0171 §3.2).
    if (providerAccounts) facts.grantProviders = grantProvidersServed(providerAccounts, providerClients);
    return facts;
  }, [providerAccounts, providerClients]);

  // The screen the address names. Which one is drawn also depends on what is
  // set up already (`step`, below).
  const stepParam = searchParams.get('step');
  const addressed: Step = arrivedOn?.startFlow === flow && isStep(stepParam) ? stepParam : 'who';
  const personParam = searchParams.get('person');
  const [answeredWho, setWho] = useKeptState<Who>('who', {
    personId: personParam,
    name: '',
    someoneElse: false,
  });
  // Whether a person or a name has been chosen on screen 1. The member's own
  // person, below, is chosen only until then.
  const [whoChosen, setWhoChosen] = useKeptState('whoChosen', false);
  const [providers, setProviders] = useKeptState<ReadonlyArray<StartProvider>>('providers', []);
  const [ticked, setTicked] = useKeptState<Partial<Record<StartProvider, ReadonlyArray<DiscoveryDomain>>>>('ticked', {});
  const [nativeFormats, setNativeFormats] = useKeptState<NativeFilePolicyByKind>('nativeFormats', SUGGESTED_FORMATS);
  const [paperFormat, setPaperFormat] = useKeptState<DropboxPaperPolicy>('paperFormat', SUGGESTED_PAPER_FORMAT);
  const [destination, setDestination] = useKeptState<Partial<Record<DiscoveryDomain, string>>>('destination', {});
  // A company's mail through its own app (`PlanChoices`, 0153 open question 5).
  const [microsoftMail, setMicrosoftMail] = useKeptState<MicrosoftMailThrough | undefined>('microsoftMail', undefined);
  // The answer to *Is this a company account with an administrator?* under
  // Microsoft's mail, kept here so the account's form on *Connect your
  // accounts* does not ask it again (the UX sweep, 2026-10-17).
  const [microsoftCompany, setMicrosoftCompany] = useKeptState('microsoftCompany', false);
  const choices: PlanChoices = React.useMemo(() => (microsoftMail ? { microsoftMail } : {}), [microsoftMail]);
  // The providers whose export was ticked under their tile, and where it is
  // read from (0153 open question 5, item 2).
  const [exportsTicked, setExportsTicked] = useKeptState<ReadonlyArray<StartProvider>>('exportsTicked', []);
  const [exportTo, setExportTo] = useKeptState<string | undefined>('exportTo', undefined);
  // The folder each migration's copies land in, as typed (0153 open question
  // 5, item 4); a migration not touched follows `prefixOf`.
  const [prefixes, setPrefixes] = useKeptState<Readonly<Record<string, string>>>('prefixes', {});
  // Where the files start (0153 open question 5, item 4): the providers whose
  // files move from one folder only, chosen on *What moves?*, and that folder
  // for each card, as typed or picked once its account is connected.
  const [oneFolder, setOneFolder] = useKeptState<ReadonlyArray<StartProvider>>('oneFolder', []);
  const [folders, setFolders] = useKeptState<Readonly<Record<string, string>>>('folders', {});
  /**
   * HOW MUCH (workplan 0170 §7.1): everything, the default, whose last 90 days
   * come first; or only the last 90 days, to try a destination with them. One
   * choice for every migration this flow makes, sent with those that carry a
   * data type a window applies to (mail, files, calendars).
   */
  const [recentOnly, setRecentOnly] = useKeptState('recentOnly', false);

  const people: ReadonlyArray<Person> = (peopleQuery.data?.people ?? []).filter(
    (p) => !p.implicit && p.displayName !== null,
  );
  // THE MEMBER'S OWN PERSON IS CHOSEN FIRST (the owner, 2026-11-19: "Default
  // should be selected my own name"; ADR-0050, amended 2026-11-19): the person
  // the server says is `you`, where nothing chose anybody yet. A `?person=`
  // wins, and so does any choice made on the screen, whenever it was made.
  // Derived rather than written into the state, so a list read late or read
  // again can never overwrite an answer.
  const yours = people.find((p) => p.you)?.id;
  const who: Who =
    yours !== undefined &&
    !whoChosen &&
    personParam === null &&
    answeredWho.personId === null &&
    answeredWho.name === ''
      ? { ...answeredWho, personId: yours }
      : answeredWho;
  /** Screen 1's answers: one that picks a person or types a name is a choice the default gives way to. */
  const answerWho = (next: Who) => {
    if (next.personId !== who.personId || next.name !== who.name) setWhoChosen(true);
    setWho(next);
  };
  // A `?person=` that names nobody on Migrations (gone, or somebody else's)
  // chooses nobody: the screen asks for a name rather than going on with none.
  const peopleRead = peopleQuery.isSuccess;
  React.useEffect(() => {
    if (peopleRead && who.personId !== null && !people.some((p) => p.id === who.personId)) {
      setWho({ personId: null, name: '', someoneElse: who.someoneElse });
    }
  }, [peopleRead, people, who.personId, who.someoneElse]);

  /** What each ticked provider moves: what was ticked, or everything it offers until it is touched. */
  const movesFrom = (provider: StartProvider): ReadonlyArray<DiscoveryDomain> =>
    ticked[provider] ?? offers(provider, served);
  /** The providers whose export moves: ticked, still being left, and read by this build. */
  const exporting = providers.filter((p) => exportsTicked.includes(p) && exportOf(p)?.readable === true);

  /** The company question's answer, where *What moves?* asked it: Microsoft 365's mail ticked. */
  const companyAnswer =
    providers.includes('microsoft') && movesFrom('microsoft').includes('email') ? microsoftCompany : undefined;

  const personName =
    who.personId === null ? who.name.trim() : (people.find((p) => p.id === who.personId)?.displayName ?? '');
  const accounts = useAccounts(personName, useKeptState);
  const needs: ReadonlyArray<ConnectionNeed> = providers.flatMap((provider) =>
    connectionsFor(provider, movesFrom(provider), served, choices),
  );
  /** The source accounts chosen, per card; undefined until each is. */
  const sourceOf = (need: ConnectionNeed): Signed | undefined =>
    accounts.signed(
      accounts.choice(`source:${need.card}`, savedSources(accounts.saved, need.card, need.types), who.someoneElse),
    );
  /**
   * The folder a need's files start from, as typed or picked; undefined where
   * all of them move, or it moves no files (0153 open question 5, item 4).
   */
  const folderFor = (need: ConnectionNeed): string | undefined =>
    need.types.includes('file') && oneFolder.includes(need.provider) && folderKeyOf(need.card) !== undefined
      ? (folders[need.card] ?? '')
      : undefined;
  /** Whether the person connects this card themselves, by a grant link (0108). */
  const byLink = (card: string): boolean => who.someoneElse && grantableByLink(card, served);
  /**
   * Whether a migration waits for its person's link: its source is theirs to
   * connect and is not yet, or its destination is a password account saved
   * for them (0174 §8.1).
   */
  const awaitsGrant = (m: PlannedMigration): boolean =>
    (byLink(m.sourceCard) && accounts.signed(m.sourceConnectionId)?.ready !== true) ||
    (who.someoneElse && accounts.signed(m.targetConnectionId)?.forPerson === true);
  /** Every data type that travels, once, in the order a person reads them. */
  const types: ReadonlyArray<DiscoveryDomain> = TYPE_ORDER.filter((d) => needs.some((n) => n.types.includes(d)));
  const destinationOf = (type: DiscoveryDomain): string =>
    destination[type] ?? defaultDestination(type, accounts.saved);

  /** Every data type's journey, once each account is chosen (T4, *Underneath*). */
  const routes: ReadonlyArray<Route> = needs.flatMap((need) => {
    const from = sourceOf(need);
    if (from === undefined) return [];
    return need.types.flatMap((type): Route[] => {
      const to = accounts.signed(destinationOf(type));
      if (to === undefined) return [];
      return [
        {
          type,
          provider: need.provider,
          // A saved Google Calendar or Contacts account is made with its own
          // card, since the create door holds a reused account to its kind.
          sourceCard: RETIRED_GOOGLE_CARDS[from.card] === undefined ? need.card : from.card,
          sourceConnectionId: from.connectionId,
          sourceUsername: from.username,
          targetCard: to.card as WizardTargetType,
          targetConnectionId: to.connectionId,
          ...(to.username ? { targetUsername: to.username } : {}),
        },
      ];
    });
  });
  /**
   * Where an export is read from and written to (0148 D11): what was chosen,
   * else the files' destination where it can serve one, else a saved
   * Nextcloud or WebDAV account, else a new Nextcloud.
   */
  const exportDestinationOf = (): string => {
    if (exportTo !== undefined) return exportTo;
    if (types.includes('file')) {
      const files = destinationOf('file');
      const card = cardOfDestination(files, accounts);
      if (card !== undefined && exportDestinations().includes(card)) return files;
    }
    return defaultExportDestination(accounts.saved);
  };
  const exportTarget = exporting.length === 0 ? undefined : accounts.signed(exportDestinationOf());
  const planned = [
    ...migrationsFor(routes),
    ...(exportTarget === undefined
      ? []
      : exporting.map((provider) =>
          exportMigration(provider, {
            card: exportTarget.card as WizardTargetType,
            connectionId: exportTarget.connectionId,
            ...(exportTarget.username ? { username: exportTarget.username } : {}),
          }),
        )),
  ];

  /**
   * WHAT THE PERSON'S LINK ASKS FOR, BOTH ROLES (0174 §8.1): each account a
   * migration here waits for, once, sources first, by its provider and the
   * account as saved. The last screen counts them.
   */
  // Whether the link asks a Google account, for the Alpha's lines where it
  // is made (0176 T8): a source that waits for the person's sign-in.
  const linkAsksGoogle = planned.some(
    (m) => awaitsGrant(m) && byLink(m.sourceCard) && isGoogleKind(m.sourceCard) && accounts.signed(m.sourceConnectionId)?.ready !== true,
  );
  const linkAsks: ReadonlyArray<string> = [
    ...new Set([
      ...planned.flatMap((m) =>
        awaitsGrant(m) && byLink(m.sourceCard) && accounts.signed(m.sourceConnectionId)?.ready !== true
          ? [`${providerName(m.sourceCard, 'source', locale)} (${m.sourceUsername})`]
          : [],
      ),
      ...planned.flatMap((m) => {
        const to = accounts.signed(m.targetConnectionId);
        return who.someoneElse && to?.forPerson === true
          ? [`${providerName(m.targetCard, 'target', locale)} (${to.username})`]
          : [];
      }),
    ]),
  ];

  // A NEW ADDRESS FOR ONE YOU CANNOT TAKE ALONG (workplan 0168 §6.1, §6.2).
  // The old address is each account being left (`sourceUsername`); the new
  // one is the account the mail goes to, else the contacts' or the
  // calendar's, read as its mail signs in (`mailLoginOf`). The step shows
  // where an old address is on the list, where the new account's login is on
  // another domain than an old address (the owner's decision (b), 2026-11-23;
  // never for a login under `onmicrosoft.com`), where the organisation's table
  // already holds a row for this person, or where the person says so on `to`.
  const [alsoChanging, setAlsoChanging] = useKeptState('alsoChanging', false);
  const addressTable = useQuery({ queryKey: ['address-changes'], queryFn: fetchAddressChanges, retry: false });
  const newAccount = (['email', 'contact', 'calendar', 'file'] as const)
    .filter((type) => types.includes(type))
    .map((type) => accounts.signed(destinationOf(type)))
    .find((signed) => signed !== undefined);
  const newLogin = newAccount === undefined ? '' : (newAccount.mailLogin || newAccount.username).trim();
  // What this flow wrote at a Start that went no further (a row refused, or
  // no migration started), by old key. A row it added stays asked as it was
  // answered, so Back and another Start change that row rather than add it
  // twice, and only a No to it (or its *Others* row removed) deletes it. A
  // row of the table it confirmed goes back to waiting when its tick is taken
  // off. Nothing else is ever deleted here (B1).
  const [writtenHere, setWrittenHere] = useKeptState<Readonly<Record<string, WrittenHere>>>('writtenHere', {});
  const addedHere = new Set(
    Object.entries(writtenHere)
      .filter(([, w]) => w.kind !== 'existing')
      .map(([key]) => key),
  );
  const proposals = addressProposals({
    sources: routes.map((r) => r.sourceUsername),
    newLogin,
    declared: alsoChanging,
    table: addressTable.data?.rows ?? [],
    personId: who.personId,
    addedHere,
  });
  const showAddress = proposals.asked.length > 0 || proposals.existing.length > 0 || alsoChanging;
  const steps: ReadonlyArray<Step> = showAddress ? WITH_ADDRESS : STEPS;
  const [answers, setAnswers] = useKeptState<Readonly<Record<string, AddressAnswer>>>('answers', {});
  const [others, setOthers] = useKeptState<ReadonlyArray<OtherChange>>('others', []);
  const [confirmExisting, setConfirmExisting] = useKeptState<Readonly<Record<string, boolean>>>('confirmExisting', {});
  const [addressFailures, setAddressFailures] = React.useState<ReadonlyArray<AddressFailure>>([]);
  // Once a migration has started, the way back to the step closes: its rows
  // were written with that Start, and are changed on the person's page.
  const [startedAny, setStartedAny] = useKeptState('startedAny', false);
  /**
   * WHO CONFIRMS (0168 §4.4, D6). Whoever signs in to the accounts confirms
   * the person's own rows with Start: their own, or, for a person who has no
   * page of their own, as an owner or admin confirming for them, which the
   * server attributes. A person who connects by a link confirms on their own
   * page, so their rows are written waiting for them.
   */
  const confirmsOwn = !who.someoneElse;
  const forYourself = who.personId !== null && people.some((p) => p.id === who.personId && p.you);
  /** A row of the table this flow may confirm (N12): one that waits, or one it confirmed itself. */
  const confirmable = (r: AddressChange): boolean =>
    confirmsOwn && (r.state === 'proposed' || writtenHere[r.oldKey]?.kind === 'existing');
  /**
   * A SECOND MOVE (2026-12-26). The rows of the table that end at an asked
   * address move on with it: the table takes no chain, and *A becomes B*
   * beside *B becomes C* is refused. They are written before their asked
   * address, each to the same new one, and stay confirmed where they were and
   * whoever presses Start may confirm them: their own row, or one that is
   * nobody's. One that waited and was ticked for confirming here (N12) is
   * confirmed as it moves: the tick was the person's word for that address,
   * and one change says both. Otherwise the table sends them back to waiting,
   * as it does for any row whose new address changes.
   *
   * A row this flow moved at a Start that went no further no longer ends at
   * the asked address, so the table no longer names it: it is kept in view
   * from what was written (`writtenHere`), or a second Start would take the
   * answer for withdrawn and put it back.
   */
  const movedOnWith = (p: AskedAddress, next: string): PlannedChange[] => {
    const forKey = addressKey(p.old);
    const mayConfirm = (row: AddressChange | undefined) =>
      confirmsOwn && (row === undefined || row.person === null || row.person.id === who.personId);
    const now = (p.follows ?? [])
      .filter((row) => movesOnTo(row, next))
      .map(
        (row): PlannedChange => ({
          key: row.oldKey,
          old: row.oldAddress,
          new: next,
          confirm:
            (row.state === 'confirmed' || (confirmable(row) && confirmExisting[row.oldKey] === true)) && mayConfirm(row),
          kind: 'follows',
          for: forKey,
          row,
        }),
      );
    const before = Object.entries(writtenHere)
      .filter(([key, w]) => w.kind === 'follows' && w.for === forKey && !now.some((c) => c.key === key))
      .map(
        ([key, w]): PlannedChange => ({
          key,
          old: w.old,
          new: next,
          confirm: w.was?.confirm === true,
          kind: 'follows',
          for: forKey,
        }),
      );
    return [...now, ...before];
  };
  /** Each question answered with an address, and before it the rows that move on with it. */
  const askedChanges: ReadonlyArray<PlannedChange> = proposals.asked.flatMap((p): PlannedChange[] => {
    const a = answers[addressKey(p.old)];
    if (a === undefined || a.choice === 'no') return [];
    const next = a.choice === 'yes' ? proposals.newAddress : a.typed.trim();
    return next === undefined || next === ''
      ? []
      : [...movedOnWith(p, next), { key: addressKey(p.old), old: p.old, new: next, confirm: confirmsOwn, kind: 'asked' }];
  });
  const movedOn = new Set(askedChanges.filter((c) => c.kind === 'follows').map((c) => c.key));
  /** What Start writes: each question answered with an address, each *Others* row, and each row of the table ticked. */
  const plannedChanges: ReadonlyArray<PlannedChange> = [
    ...askedChanges,
    ...others
      .filter((o) => o.old.trim() !== '' || o.new.trim() !== '')
      .map((o): PlannedChange => ({
        key: addressKey(o.old),
        old: o.old.trim(),
        new: o.new.trim(),
        confirm: false,
        kind: 'other',
      })),
    ...proposals.existing
      // A row that moves on is written as that, and its tick says nothing more.
      .filter((r) => confirmable(r) && confirmExisting[r.oldKey] === true && !movedOn.has(r.oldKey))
      .map((r): PlannedChange => ({
        key: r.oldKey,
        old: r.oldAddress,
        new: r.newAddress,
        confirm: true,
        kind: 'existing',
        row: r,
      })),
  ];
  /**
   * WHAT *Check, then start* SAYS (0168 §6.2): a row that will be confirmed
   * *becomes*, said as confirmed for the person where somebody else confirms
   * it (D6); a row that will be written waiting, or waits already, waits for a
   * confirmation and changes nothing until then, since only a confirmed row
   * reaches a writer (ADR-0055). Never *becomes* for a row that waits (S1).
   */
  const addressLines: ReadonlyArray<AddressCheckLine> = [
    ...proposals.existing
      // A row that moves on is said once, as what it becomes, below.
      .filter((r) => !(confirmable(r) && confirmExisting[r.oldKey] === true) && !movedOn.has(r.oldKey))
      .map((r): AddressCheckLine => {
        const waits = r.state === 'proposed' || writtenHere[r.oldKey]?.kind === 'existing';
        if (!waits) return { key: r.oldKey, old: r.oldAddress, new: r.newAddress, said: 'becomes' };
        return r.person === null
          ? { key: r.oldKey, old: r.oldAddress, new: r.newAddress, said: 'waits' }
          : { key: r.oldKey, old: r.oldAddress, new: r.newAddress, said: 'waitsFor', person: r.person.displayName };
      }),
    ...plannedChanges.map((c): AddressCheckLine => {
      if (c.confirm) {
        return forYourself || personName === ''
          ? { key: c.key, old: c.old, new: c.new, said: 'becomes' }
          : { key: c.key, old: c.old, new: c.new, said: 'becomesFor', person: personName };
      }
      // A row that moved on and is not confirmed with it waits for its own person.
      const whose = c.kind === 'follows' ? (c.row?.person?.displayName ?? '') : c.kind === 'asked' ? personName : '';
      return whose !== ''
        ? { key: c.key, old: c.old, new: c.new, said: 'waitsFor', person: whose }
        : { key: c.key, old: c.old, new: c.new, said: 'waits' };
    }),
  ];

  /**
   * START WRITES THE ROWS (0168 §6.2), before any migration starts, and only
   * then: *"Nothing is copied yet. You can change this until you press
   * Start"* (S5). The person's own rows confirmed by whoever signs in, or
   * waiting for a person who connects by a link (§4.4); an *Others* row
   * waiting for its person; a ticked row of the table confirmed. A row this
   * flow wrote before is changed, never added again; one it added that was
   * answered No since is deleted, and one of the table it confirmed is sent
   * back to waiting. A refusal is said, in the server's words and in both
   * languages, and nothing starts. Never throws: every press is caught.
   */
  const writeAddresses = async (): Promise<boolean> => {
    const failures: AddressFailure[] = [];
    const written: Record<string, WrittenHere> = { ...writtenHere };
    const personId = made.personId ?? who.personId ?? undefined;
    const planned = new Set(plannedChanges.map((c) => c.key));
    // An asked address whose rows could not be moved on is not written: the
    // table would refuse it for the chain, and say so a second time.
    const notMovedOn = new Set<string>();
    try {
      for (const [key, w] of Object.entries(writtenHere)) {
        if (planned.has(key) || w.kind === 'follows') continue;
        try {
          if (w.kind === 'existing') {
            // Confirmed here at a Start that went no further, and untick since.
            await updateAddressChange(key, { state: 'proposed' });
            delete written[key];
          } else if (w.kind === 'other' || answers[key]?.choice === 'no') {
            await deleteAddressChange(key);
            delete written[key];
          }
        } catch (error) {
          failures.push({ old: w.old, why: serverMessage(error) });
        }
      }
      // And only then is a row that moved on put back where it ended: the
      // address it ended at must be rid of its own change first, or the table
      // refuses the way back as a chain.
      for (const [key, w] of Object.entries(writtenHere)) {
        if (planned.has(key) || w.kind !== 'follows' || w.was === undefined) continue;
        try {
          await updateAddressChange(key, {
            newAddress: w.was.newAddress,
            ...(w.was.confirm ? { state: 'confirmed' as const } : {}),
          });
          delete written[key];
        } catch (error) {
          failures.push({ old: w.old, why: serverMessage(error) });
        }
      }
      for (const c of plannedChanges) {
        if (c.kind === 'asked' && notMovedOn.has(c.key)) continue;
        try {
          const before = written[c.key];
          if (c.kind === 'follows') {
            await updateAddressChange(c.key, { newAddress: c.new, ...(c.confirm ? { state: 'confirmed' as const } : {}) });
            // Where it ended before this flow touched it, kept from the first time.
            written[c.key] =
              before?.kind === 'follows'
                ? before
                : {
                    old: c.old,
                    kind: 'follows',
                    ...(c.for === undefined ? {} : { for: c.for }),
                    was: { newAddress: c.row?.newAddress ?? c.new, confirm: c.confirm },
                  };
          } else if (c.kind === 'existing') {
            await updateAddressChange(c.key, {
              state: 'confirmed',
              ...(c.row?.person === null && personId !== undefined ? { personId } : {}),
            });
            written[c.key] = { old: c.old, kind: 'existing' };
          } else if (before !== undefined && before.kind !== 'existing') {
            await updateAddressChange(c.key, { newAddress: c.new, ...(c.confirm ? { state: 'confirmed' as const } : {}) });
          } else {
            await createAddressChange({
              oldAddress: c.old,
              newAddress: c.new,
              ...(c.confirm ? { confirm: true } : {}),
              ...(c.kind === 'asked' && personId !== undefined ? { personId } : {}),
            });
            written[c.key] = { old: c.old, kind: c.kind };
          }
        } catch (error) {
          if (c.kind === 'follows' && c.for !== undefined) notMovedOn.add(c.for);
          failures.push({ old: c.old, why: serverMessage(error) });
        }
      }
    } finally {
      setWrittenHere(written);
      setAddressFailures(failures);
      void queryClient.invalidateQueries({ queryKey: ['address-changes'] });
    }
    return failures.length === 0;
  };
  /** Whether a change of the step is not in the table yet: said beside *Not now*, which writes none. */
  const addressesUnsaved = plannedChanges.some((c) => writtenHere[c.key] === undefined);

  // THE WORDS FOR A MIGRATION: *"{person} — {provider} to {destination}"*
  // (T4, *Underneath*), and on the check screen its data types, from and to.
  // Another mail provider is named by its address's domain, which says more
  // than "IMAP" does.
  const typeWords = (types: ReadonlyArray<DiscoveryDomain>) =>
    list(types.map((d) => t(DOMAIN_STRING_KEY[d]).toLocaleLowerCase(locale)));
  const fromWord = (m: PlannedMigration) => {
    const archive = m.sourceCard === EXPORT_CARD ? exportOf(m.provider)?.archive : undefined;
    if (archive !== undefined) return ARCHIVE_PROVIDER_NAMES[archive];
    return m.provider === 'imap'
      ? m.sourceUsername.split('@')[1] || t('start.from.otherMail')
      : providerName(m.sourceCard, 'source', locale);
  };
  const toWord = (m: PlannedMigration) => providerName(m.targetCard, 'target', locale);
  const names: Readonly<Record<string, string>> = (() => {
    const base = planned.map((m) =>
      t('start.migrationName', { person: personName, provider: fromWord(m), destination: toWord(m) }),
    );
    // Two migrations of one person between the same two providers (Google's
    // account and its Gmail, say) say which data types each carries.
    return Object.fromEntries(
      planned.map((m, i) => [
        pairKey(m),
        base.filter((b) => b === base[i]).length > 1 ? `${base[i]} (${typeWords(m.types)})` : base[i]!,
      ]),
    );
  })();
  const titles: Readonly<Record<string, string>> = Object.fromEntries(
    planned.map((m) => {
      // An export's files are its photos (owner decision D5), and it says so.
      // Apple's holds iCloud Drive's files beside them, and says that.
      const types = m.sourceCard === EXPORT_CARD ? t(EXPORT_CARRIES[exportOf(m.provider)!.archive]) : typeWords(m.types);
      return [
        pairKey(m),
        t('start.check.route', {
          types: types.charAt(0).toLocaleUpperCase(locale) + types.slice(1),
          from: fromWord(m),
          to: toWord(m),
        }),
      ];
    }),
  );

  /**
   * WHERE A MIGRATION'S COPIES LAND (0153 open question 5, item 4): what was
   * typed, else a folder named after the account it comes from where another
   * migration sends the same data types to the same destination, else none,
   * so the copies merge into the destination's own folders, as before. Named
   * as the create door takes a folder (`folderNamedAfter`), since nobody may
   * have looked at the box.
   */
  const prefixOf = (m: PlannedMigration): string =>
    prefixes[pairKey(m)] ?? (sharesItsDestination(m, planned) ? folderNamedAfter(m.sourceUsername) || fromWord(m) : '');
  const prefixFor = (m: PlannedMigration) => {
    const folder = prefixOf(m).trim();
    return folder === '' ? {} : { targetFolderPrefix: folder };
  };
  /**
   * Only the last 90 days, where that was chosen and the migration carries a
   * data type it applies to: the server refuses it on contacts and tasks alone,
   * which are copied whole either way.
   */
  const recentOnlyFor = (m: PlannedMigration): Pick<CreateMappingInput, 'recentOnly'> =>
    recentOnly && m.types.some(isWindowedDomain) ? { recentOnly: true } : {};
  /** Where a migration's files start, where only one folder of them moves: after the account's own. */
  const folderOf = (m: PlannedMigration) => {
    const key = folderKeyOf(m.sourceCard);
    if (key === undefined || !m.types.includes('file') || !oneFolder.includes(m.provider)) return {};
    const folder = folderValue(m.sourceCard, folders[m.sourceCard] ?? '');
    return folder === '' ? {} : { [key]: folder };
  };
  /**
   * WHAT A MIGRATION IS MADE WITH: the two accounts chosen, whose data it is,
   * what a reused account must say again (Box's subject, a root folder), the
   * folder its files start from, the formats chosen on *What moves?*, and
   * where its copies land. No schedule: the automatic cadence (workplan 0157
   * T7; the owner, 2026-10-05: *"sync slow down once a migration is in step:
   * yes"*), every hour for 14 days as the owner's *"paid default: hourly"* of
   * 2026-10-04 asked, then every 6 hours, then once a day from day 30, the 14
   * days starting again when somebody opens the migration or presses *Sync
   * now*. It was daily at 02:00 (0153 T4 *Underneath*), then hourly. A first
   * copy runs pass after pass whatever the schedule says (0156 T5); Free's
   * pace is the tick's to keep (0157 T2).
   */
  const inputFor = (m: PlannedMigration): CreateMappingInput => {
    if (m.sourceCard === EXPORT_CARD) {
      // An export (0153 open question 5, item 2): no account to reuse, so its
      // source is made with it, as a folder of the destination's own files.
      return {
        name: names[pairKey(m)] ?? '',
        sourceType: 'archive',
        targetType: m.targetCard,
        targetConnectionId: m.targetConnectionId,
        sourceConfig: {
          username: '',
          provider: exportOf(m.provider)!.archive,
          // A folder of its own for each export (workplan 0189, small finding s).
          path: exportFolderOf(exportOf(m.provider)!.archive),
          where: 'target',
        },
        targetConfig: { username: m.targetUsername ?? '', password: '' },
        syncConfig: { domains: [...m.types] },
        ...prefixFor(m),
        ...recentOnlyFor(m),
      };
    }
    const files = m.types.includes('file');
    return {
      name: names[pairKey(m)] ?? '',
      sourceType: m.sourceCard as CreateMappingInput['sourceType'],
      targetType: m.targetCard,
      sourceConnectionId: m.sourceConnectionId,
      targetConnectionId: m.targetConnectionId,
      sourceConfig: {
        username: m.sourceUsername,
        ...(accounts.signed(m.sourceConnectionId)?.perMapping ?? {}),
        ...folderOf(m),
        ...(files && (m.sourceCard === 'google' || m.sourceCard === 'google-drive')
          ? { nativeFilePolicies: { ...nativeFormats } }
          : {}),
        ...(files && m.sourceCard === 'dropbox' ? { nativeFilePolicies: { paper: paperFormat } } : {}),
      },
      targetConfig: { username: m.targetUsername ?? '', password: '' },
      syncConfig: { domains: [...m.types] },
      ...prefixFor(m),
      ...recentOnlyFor(m),
    };
  };

  const [made, setMade] = useKeptState<Made>('made', { personId: undefined, migrations: {} });
  const [settingUp, setSettingUp] = React.useState(false);
  const [personFailed, setPersonFailed] = React.useState<string | null>(null);
  /**
   * THE PERSON, MADE WHEN AN ACCOUNT IS FIRST SAVED FOR THEM (workplan 0174
   * §8.2): a password account saved for somebody names them at the create
   * door (`forPerson`), which may be before *Set up* makes a new person. Made
   * once, whoever asks first; *Set up* then finds them made.
   */
  const personMade = React.useRef<Promise<string> | null>(null);
  const personFor = (): Promise<string> => {
    const known = made.personId ?? who.personId ?? undefined;
    if (known !== undefined) return Promise.resolve(known);
    personMade.current ??= createPerson({ displayName: who.name.trim(), email: null }).then(
      ({ id }) => {
        setMade((prev) => ({ ...prev, personId: id }));
        void queryClient.invalidateQueries({ queryKey: ['people'] });
        return id;
      },
      (error: unknown) => {
        personMade.current = null;
        throw error;
      },
    );
    return personMade.current;
  };
  /** Once anything is made, going back would make it twice: the way back closes. */
  const madeAny = Object.values(made.migrations).some((m) => m.id !== undefined);

  /**
   * THE SCREEN THAT IS DRAWN: the one the address names, unless something is
   * set up already (workplan 0189 T13). The page's own Back goes once a
   * migration is made, because going back would make it twice. The browser's
   * Back and Forward reach an earlier screen's address all the same, so that
   * address then shows the screen the flow is on: *Where does it go?* while a
   * part of the set-up was refused, and the screens after it once all is made.
   */
  const afterSetUp: ReadonlyArray<Step> = showAddress ? ['address', 'check'] : ['check'];
  const allMade = planned.length > 0 && planned.every((m) => made.migrations[pairKey(m)]?.id !== undefined);
  const step: Step = !madeAny
    ? addressed
    : !allMade
      ? 'to'
      : afterSetUp.includes(addressed)
        ? addressed
        : afterSetUp[0]!;
  /** On to a screen: a new entry in the history, one deeper in the flow. */
  const goTo = (screen: Step): void =>
    void navigate(addressOf(screen), { state: { startFlow: flow, depth: entry.depth + 1 } satisfies FlowEntry });
  /**
   * The page's own Back is the browser's: one entry back, and none added.
   * Where the flow has no entry before this one, the screen takes this
   * entry's place.
   */
  const goBack = (screen: Step): void =>
    void (entry.depth > 0 ? navigate(-1) : navigate(addressOf(screen), { replace: true, state: entry }));
  /**
   * THE SCREENS BEFORE THIS ONE LEAVE THE HISTORY, once everything is set up:
   * the browser goes back to the flow's first entry, and that entry becomes
   * the screen after the set-up. So the browser's Back leaves the flow from
   * there, and does not walk through screens that no longer answer. `leaving`
   * is the screen to end on while the browser is on its way back.
   */
  const leaving = React.useRef<Step | null>(null);
  const closeTheScreensBefore = (screen: Step): void => {
    const onto = (): void =>
      void navigate(addressOf(screen), { replace: true, state: { startFlow: flow, depth: 0 } satisfies FlowEntry });
    if (entry.depth === 0) return onto();
    leaving.current = screen;
    void navigate(-entry.depth);
  };
  React.useEffect(() => {
    const screen = leaving.current;
    if (screen === null) return;
    leaving.current = null;
    void navigate(addressOf(screen), { replace: true, state: { startFlow: flow, depth: 0 } satisfies FlowEntry });
    // When the browser has arrived at the flow's first entry.
  }, [location.key]);

  /**
   * SET UP, PAUSED (T4, *Review and start*): the person, if new, then one
   * migration per pair of accounts, each added to the person. Nothing copies
   * before *Start*: a migration is made paused. Pressed again after a refusal,
   * only what is not made yet is asked for.
   */
  const setUp = async () => {
    setSettingUp(true);
    setPersonFailed(null);
    const migrations: Record<string, MadeMigration> = { ...made.migrations };
    try {
      let personId = made.personId ?? who.personId ?? undefined;
      if (personId === undefined) {
        try {
          personId = (await createPerson({ displayName: who.name.trim(), email: null })).id;
        } catch (error) {
          setPersonFailed(serverMessage(error));
          return;
        }
        setMade((prev) => ({ ...prev, personId }));
      }
      for (const m of planned) {
        const key = pairKey(m);
        if (migrations[key]?.id !== undefined) continue;
        try {
          // Made for the person (0174 §4.3, §8.2): the door gives it to them in
          // its transaction, and a destination they connected themselves takes
          // it. The add below is the same question again, answered `already
          // theirs`; it stays for a door a release behind.
          const { id } = await mappingApi.create({ ...inputFor(m), forPerson: personId });
          let notAdded: string | undefined;
          try {
            await addMigrationToPerson(personId, id);
          } catch (error) {
            notAdded = serverMessage(error);
          }
          migrations[key] = notAdded === undefined ? { id } : { id, notAdded };
        } catch (error) {
          const guides = serverGuides(error);
          migrations[key] = { failed: serverMessage(error), ...(guides.length > 0 ? { guides } : {}) };
        }
      }
      setMade({ personId, migrations });
      void queryClient.invalidateQueries({ queryKey: ['people'] });
      void queryClient.invalidateQueries({ queryKey: ['mappings'] });
      if (planned.every((m) => migrations[pairKey(m)]?.id !== undefined)) {
        closeTheScreensBefore(showAddress ? 'address' : 'check');
      }
    } finally {
      setSettingUp(false);
    }
  };
  const setUpFailures = planned.flatMap((m) => {
    const { failed, guides } = made.migrations[pairKey(m)] ?? {};
    return failed === undefined ? [] : [{ key: pairKey(m), title: titles[pairKey(m)] ?? '', failed, guides }];
  });

  // A NEW SCREEN STARTS AT THE TOP, with focus on its heading (0145 T3 (a)).
  // Not on the first render: opening the page is `Layout`'s to scroll.
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const shownStep = React.useRef(step);
  React.useLayoutEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    headingRef.current?.focus({ preventScroll: true });
    // Smoothly after a press. Not when the browser brought the screen: it
    // ends a move that is under way as it arrives (see `arrivedBy`).
    window.scrollTo({ top: 0, left: 0, behavior: arrivedBy !== 'POP' && motionWelcome() ? 'smooth' : 'instant' });
  }, [step]);

  const index = steps.indexOf(step);
  const next = steps[index + 1];
  const back = steps[index - 1];

  /** Why Next cannot be pressed yet, in words under it (T7 (a)); undefined when it can. */
  const notYet = ((): string | undefined => {
    switch (step) {
      case 'who':
        return who.personId === null && who.name.trim() === '' ? t('start.who.needName') : undefined;
      case 'from':
        return providers.length === 0 ? t('start.from.needOne') : undefined;
      case 'what':
        return providers.every((p) => movesFrom(p).length === 0) && exporting.length === 0
          ? t('start.what.needOne')
          : undefined;
      case 'connect':
        if (needs.some((need) => sourceOf(need) === undefined)) return t('start.connect.needAll');
        return needs.some((need) => {
          const folder = folderFor(need);
          return folder !== undefined && folderValue(need.card, folder) === '';
        })
          ? t('start.connect.needFolder')
          : undefined;
      case 'to': {
        if (
          types.some((type) => accounts.signed(destinationOf(type)) === undefined) ||
          (exporting.length > 0 && exportTarget === undefined)
        ) {
          return t('start.to.needAll');
        }
        // A destination whose last test found it does not take its type: the
        // create door would refuse it, so the screen says so first.
        const refused = types.find((type) => {
          const chosen = accounts.saved.find((c) => c.id === destinationOf(type));
          return chosen !== undefined && measuredCannotTake(chosen, type) !== undefined;
        });
        return refused === undefined
          ? undefined
          : t('start.to.cannotTakeChosen', { type: t(DOMAIN_STRING_KEY[refused]).toLocaleLowerCase(locale) });
      }
      case 'address': {
        if (proposals.asked.some((p) => answers[addressKey(p.old)] === undefined)) return t('start.address.needAnswer');
        // An old address typed wrong is said as an old one (N3); *Another
        // address…* with nothing typed is no answer yet.
        if (plannedChanges.some((c) => !isAddress(c.old))) return t('start.address.needOldAddress');
        const anotherEmpty = proposals.asked.some((p) => {
          const a = answers[addressKey(p.old)];
          return a?.choice === 'another' && a.typed.trim() === '';
        });
        return anotherEmpty || plannedChanges.some((c) => !isAddress(c.new)) ? t('start.address.needAddress') : undefined;
      }
      default:
        return undefined;
    }
  })();

  const reasonId = React.useId();
  const setUpLineId = React.useId();
  // Each screen is a page of its own to the browser (T13): Back goes one
  // screen back. So each names the tab, the screen before the page (0189 T17, F37).
  usePageNamesTheTab(`${t(HEADING[step])} — ${t('mappings.new')}`);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{t('mappings.new')}</h1>
        <p className="mt-1 text-sm font-medium text-gray-600">
          {t('start.step', { n: index + 1, total: steps.length })}
        </p>
      </div>

      <section className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6">
        <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold text-gray-900 focus:outline-none">
          {t(HEADING[step])}
        </h2>
        <div className="mt-4">
          {step === 'who' && (
            <WhoStep people={people} peopleFailed={peopleQuery.isError} who={who} onWho={answerWho} />
          )}
          {step === 'from' && <FromStep providers={providers} onProviders={setProviders} />}
          {step === 'what' && (
            <WhatStep
              providers={providers}
              served={served}
              movesFrom={movesFrom}
              onTicked={(provider, types) => setTicked((prev) => ({ ...prev, [provider]: types }))}
              nativeFormats={nativeFormats}
              onNativeFormats={setNativeFormats}
              paperFormat={paperFormat}
              onPaperFormat={setPaperFormat}
              microsoftMail={microsoftMail}
              onMicrosoftMail={setMicrosoftMail}
              microsoftCompany={microsoftCompany}
              onMicrosoftCompany={setMicrosoftCompany}
              exports={exportsTicked}
              onExports={setExportsTicked}
              oneFolder={oneFolder}
              onOneFolder={setOneFolder}
              recentOnly={recentOnly}
              onRecentOnly={setRecentOnly}
            />
          )}
          {step === 'connect' && (
            <ConnectStep
              needs={needs}
              accounts={accounts}
              someoneElse={who.someoneElse}
              byLink={byLink}
              personFor={personFor}
              exporting={exporting}
              folderFor={folderFor}
              onFolder={(card, folder) => setFolders((prev) => ({ ...prev, [card]: folder }))}
              companyAnswer={companyAnswer}
            />
          )}
          {step === 'address' && (
            <AddressStep
              proposals={proposals}
              newLogin={newLogin}
              answers={answers}
              onAnswer={(key, answer) => setAnswers((prev) => ({ ...prev, [key]: answer }))}
              others={others}
              onOthers={setOthers}
              confirmable={confirmable}
              confirmExisting={confirmExisting}
              onConfirmExisting={(key, on) => setConfirmExisting((prev) => ({ ...prev, [key]: on }))}
              failures={addressFailures}
            />
          )}
          {step === 'check' && (
            <CheckStep
              addressLines={addressLines}
              addressFailures={addressFailures}
              // The step's rows are written by Start, and only until a
              // migration has started: after that its answers cannot change.
              {...(showAddress && !startedAny ? { beforeStart: writeAddresses } : {})}
              addressesUnsaved={addressesUnsaved}
              onAnyStarted={() => setStartedAny(true)}
              planned={planned}
              made={made}
              titles={titles}
              recentOnly={recentOnly && planned.some((m) => m.types.some(isWindowedDomain))}
              personName={personName}
              awaitsGrant={awaitsGrant}
              linkAsks={linkAsks}
              linkAsksGoogle={linkAsksGoogle}
              onStarted={(started) => {
                void queryClient.invalidateQueries({ queryKey: ['people'] });
                // The flow is over: the tab keeps none of its answers, so the
                // browser's Back into it begins a new one (0189 T13).
                forgetKept();
                // The page it lands on says that it started (`JustStarted`,
                // workplan 0189 T3), unless nothing did: *Done*, for exports.
                void navigate(
                  made.personId === undefined ? '/mappings' : `/people/${made.personId}`,
                  started ? { state: STARTED } : undefined,
                );
              }}
            />
          )}
          {step === 'to' && (
            <ToStep
              types={types}
              accounts={accounts}
              someoneElse={who.someoneElse}
              personFor={personFor}
              destinationOf={destinationOf}
              onDestination={(type, choice) => setDestination((prev) => ({ ...prev, [type]: choice }))}
              onAddedFor={(card, connectionId) => {
                if (exporting.length > 0 && exportDestinationOf() === `new:${card}`) setExportTo(connectionId);
                setDestination((prev) => {
                  const next = { ...prev };
                  for (const type of types) {
                    if ((prev[type] ?? defaultDestination(type, accounts.saved)) === `new:${card}`) {
                      next[type] = connectionId;
                    }
                  }
                  return next;
                });
              }}
              exportRow={
                exporting.length === 0
                  ? undefined
                  : {
                      choice: exportDestinationOf(),
                      onChoice: setExportTo,
                      archives: exporting.map((p) => exportOf(p)!.archive),
                    }
              }
              onLeaveOut={
                types.length > 1 || exporting.length > 0
                  ? (type) => {
                      // Out of every provider's ticks, as if unticked on *What moves?*.
                      setTicked((prev) => {
                        const next = { ...prev };
                        for (const provider of providers) {
                          next[provider] = movesFrom(provider).filter((d) => d !== type);
                        }
                        return next;
                      });
                    }
                  : undefined
              }
              alsoChanging={{ on: alsoChanging, onChange: setAlsoChanging }}
              lands={{
                planned,
                titles,
                prefixOf,
                shared: (m) => sharesItsDestination(m, planned),
                onPrefix: (m, folder) => setPrefixes((prev) => ({ ...prev, [pairKey(m)]: folder })),
              }}
            />
          )}
        </div>
      </section>

      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* Once anything is made the way back closes, except from the check
            to the address step, which writes nothing (Start writes its rows),
            until a migration has started. */}
        {back !== undefined && (!madeAny || (back === 'address' && !startedAny)) ? (
          <button
            type="button"
            onClick={() => goBack(back)}
            className="min-h-[44px] px-5 py-2 bg-white border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-50"
          >
            {t('account.back')}
          </button>
        ) : (
          <span />
        )}
        {next !== undefined && (
          // Beside Back, also on a phone: what it says under it wraps here.
          // Never narrower than its own button (workplan 0189 T17, F36): it
          // could shrink to nothing, and with larger text the button then
          // stood outside it, over Back. Now it goes under Back instead.
          <div className="flex min-w-min flex-1 flex-col items-end">
            <button
              type="button"
              // Leaving *Where does it go?* sets the migrations up, paused,
              // and the button says so: it was *Next*, and once pressed there
              // is no way back (the UX sweep, 2026-10-17).
              onClick={() => {
                if (step === 'to') return void setUp();
                // Leaving *Who is it for?* settles its answer, the member's
                // own person too: the people read again on a later screen
                // (a window refocused) cannot change whom this is for.
                if (step === 'who') {
                  setWho(who);
                  setWhoChosen(true);
                }
                goTo(next);
              }}
              disabled={notYet !== undefined || settingUp}
              aria-describedby={notYet !== undefined ? reasonId : step === 'to' ? setUpLineId : undefined}
              className="min-h-[44px] px-6 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {settingUp ? t('start.to.settingUp') : step === 'to' ? t('start.to.setUp') : t('account.next')}
            </button>
            {notYet !== undefined && (
              <p id={reasonId} className="mt-2 text-sm text-gray-600">
                {notYet}
              </p>
            )}
            {step === 'to' && (
              // Both sentences describe the button: what it does, and that
              // there is no way back to these screens after it (0189 T13).
              <p id={setUpLineId} className="mt-2 max-w-xs text-sm text-gray-600">
                {t('start.to.setUp.line')} <span className="block mt-1">{t('start.to.setUp.noBack')}</span>
              </p>
            )}
            {step === 'to' && personFailed !== null && (
              <p role="alert" className="mt-2 text-sm text-red-800">
                <span className="font-medium">{t('people.new.failed')}</span> {personFailed}
              </p>
            )}
            {step === 'to' &&
              setUpFailures.map((f) => (
                <p key={f.key} role="alert" className="mt-2 text-sm text-red-800">
                  <span className="font-medium">{t('start.to.failed', { migration: f.title })}</span> {f.failed}
                  <GuideLinks handles={f.guides} />
                </p>
              ))}
          </div>
        )}
      </div>
    </div>
  );
};

/** Screen 1: somebody on Migrations already, or a new name. */
export const WhoStep: React.FC<{
  people: ReadonlyArray<Person>;
  peopleFailed: boolean;
  who: Who;
  onWho: (who: Who) => void;
}> = ({ people, peopleFailed, who, onWho }) => {
  const { t } = useLocale();
  const nameId = React.useId();
  // WHO THE CHOICE BELOW IS ABOUT, BY NAME (workplan 0189 T8; the owner on
  // question 9: "Use the name"): the person picked, or the name being typed.
  // Empty until there is one, and the choice then says *that person*.
  const person =
    (who.personId === null ? who.name : (people.find((p) => p.id === who.personId)?.displayName ?? '')).trim();
  const nameField = (
    <div>
      <label htmlFor={nameId} className="block text-sm font-medium text-gray-700">
        {t('people.new.name')}
      </label>
      <input
        id={nameId}
        value={who.name}
        onChange={(e) => onWho({ ...who, personId: null, name: e.target.value })}
        maxLength={200}
        autoComplete="off"
        className="mt-1 w-full max-w-md px-3 py-2 border border-gray-300 rounded-lg"
      />
    </div>
  );
  return (
    <div className="space-y-4">
      {peopleFailed && (
        // The list is an offer, not a need: a new name still works, and the
        // failure says so rather than showing nobody (hard rule 9).
        <p role="alert" className="text-sm text-red-800">
          {t('start.who.peopleFailed')}
        </p>
      )}
      {people.length === 0 ? (
        nameField
      ) : (
        <fieldset>
          <legend className="sr-only">{t('start.who.heading')}</legend>
          <div className="space-y-2">
            {people.map((p) => (
              <label key={p.id} className="flex min-h-[44px] items-center gap-3 cursor-pointer">
                <input
                  type="radio"
                  name="start-who"
                  checked={who.personId === p.id}
                  onChange={() => onWho({ ...who, personId: p.id, name: '' })}
                  className="h-4 w-4"
                />
                <span className="text-gray-900">{p.displayName}</span>
              </label>
            ))}
            <label className="flex min-h-[44px] items-center gap-3 cursor-pointer">
              <input
                type="radio"
                name="start-who"
                checked={who.personId === null}
                onChange={() => onWho({ ...who, personId: null })}
                className="h-4 w-4"
              />
              <span className="text-gray-900">{t('start.who.someoneNew')}</span>
            </label>
          </div>
          {who.personId === null && <div className="mt-2 pl-7">{nameField}</div>}
        </fieldset>
      )}
      {/* WHOSE ACCOUNTS (T4): somebody else connects what a link can reach
          themselves, so the one starting never holds that password (0108). */}
      {/* A QUESTION OF ITS OWN, SAID ON SCREEN (the UX sweep, 2026-10-17):
          with its legend for screen readers only, *I do* read as one more
          answer to *Who is it for?*, under a list of people. The rule above
          it is a wrapper's: on the fieldset itself it runs through the legend. */}
      <div className="border-t border-gray-200 pt-4">
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-gray-900">{t('start.who.whose')}</legend>
          <div className="space-y-1">
            <label className="flex min-h-[44px] items-center gap-3 cursor-pointer">
              <input
                type="radio"
                name="start-whose"
                checked={!who.someoneElse}
                onChange={() => onWho({ ...who, someoneElse: false })}
                className="h-4 w-4"
              />
              <span className="text-gray-900">{t('start.who.myself')}</span>
            </label>
            <label className="flex min-h-[44px] items-center gap-3 cursor-pointer">
              <input
                type="radio"
                name="start-whose"
                checked={who.someoneElse}
                onChange={() => onWho({ ...who, someoneElse: true })}
                className="h-4 w-4"
              />
              <span className="text-gray-900">
                {person ? t('start.who.someoneElse.named', { person }) : t('start.who.someoneElse')}
              </span>
            </label>
            <p className="pl-7 text-sm text-gray-600">
              {person ? t('start.who.someoneElse.line.named', { person }) : t('start.who.someoneElse.line')}
            </p>
          </div>
        </fieldset>
      </div>
    </div>
  );
};

/** Screen 2: the accounts being left, as tiles; none ticked, more than one allowed. */
export const FromStep: React.FC<{
  providers: ReadonlyArray<StartProvider>;
  onProviders: (providers: ReadonlyArray<StartProvider>) => void;
}> = ({ providers, onProviders }) => {
  const { t } = useLocale();
  const label = useProviderLabel();
  const toggle = (provider: StartProvider) =>
    onProviders(
      providers.includes(provider)
        ? providers.filter((p) => p !== provider)
        : START_PROVIDERS.filter((p) => p === provider || providers.includes(p)),
    );
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="text-sm text-gray-600">{t('start.from.hint')}</legend>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {START_PROVIDERS.map((provider) => {
            const on = providers.includes(provider);
            const experimental = sourceCardIsExperimental(provider);
            return (
              // THE WHY FOLDS INSIDE THE TILE, BELOW ITS NAME (the owner,
              // 2026-09-29: "should it go in each ticker box that has that
              // label?"). Inside the tile's border, so it reads as that tile's,
              // and outside its <label>, so opening it does not tick the tile
              // (0145 T2: a fold inside a control is pressed with it).
              <div
                key={provider}
                className={`flex flex-col rounded-lg border-2 focus-within:ring-2 focus-within:ring-blue-500 ${
                  on ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <label className="flex flex-1 min-h-[44px] cursor-pointer items-center justify-between gap-3 p-3">
                  <span className="flex min-w-0 items-center font-medium text-gray-900">
                    <ProviderTile type={provider} role="source" size={48} name={label(provider)}>
                      {experimental && <ExperimentalTag />}
                    </ProviderTile>
                  </span>
                  <input type="checkbox" checked={on} onChange={() => toggle(provider)} className="h-5 w-5 shrink-0" />
                </label>
                {experimental && (
                  <div className="px-3 pb-2">
                    <ExperimentalWhy />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </fieldset>
      {/* No line for an export archive (0153 open question 5, item 2): every
          export has a provider, so it sits under that provider's tile on the
          next screen. */}
      {/* OTHER WAYS TO CONNECT, without the wizard (0153 open question 5): the
          source protocols, IMAP and since workplan 0169 CalDAV, CardDAV and
          WebDAV, each a tile above. JMAP is a destination only. */}
      <details>
        <summary className="cursor-pointer text-sm text-blue-700">{t('start.from.other')}</summary>
        <p className="mt-2 text-sm text-gray-700">{t('start.from.other.line')}</p>
        {!providers.includes('imap') && (
          <button
            type="button"
            onClick={() => toggle('imap')}
            className="mt-2 min-h-[44px] px-4 py-2 bg-white border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-50"
          >
            {t('start.from.other.choose')}
          </button>
        )}
      </details>
    </div>
  );
};

/** Screen 3: per provider, what it can give here, all ticked; what it cannot, said beside it. */
export const WhatStep: React.FC<{
  providers: ReadonlyArray<StartProvider>;
  served: ServedFacts;
  movesFrom: (provider: StartProvider) => ReadonlyArray<DiscoveryDomain>;
  onTicked: (provider: StartProvider, types: ReadonlyArray<DiscoveryDomain>) => void;
  nativeFormats: NativeFilePolicyByKind;
  onNativeFormats: (next: NativeFilePolicyByKind) => void;
  paperFormat: DropboxPaperPolicy;
  onPaperFormat: (next: DropboxPaperPolicy) => void;
  /** A company's mail through its own app, where its administrator chose that (0153 open question 5). */
  microsoftMail?: MicrosoftMailThrough | undefined;
  onMicrosoftMail?: (next: MicrosoftMailThrough | undefined) => void;
  /** The answer to the company question under Microsoft's mail, which the account's form then does not ask. */
  microsoftCompany?: boolean;
  onMicrosoftCompany?: (company: boolean) => void;
  /** The providers whose export was ticked under their tile (0153 open question 5, item 2). */
  exports?: ReadonlyArray<StartProvider>;
  onExports?: (next: ReadonlyArray<StartProvider>) => void;
  /** The providers whose files move from one folder only (0153 open question 5, item 4). */
  oneFolder?: ReadonlyArray<StartProvider>;
  onOneFolder?: (next: ReadonlyArray<StartProvider>) => void;
  /** Only the last 90 days, rather than everything (workplan 0170 §7.1). */
  recentOnly?: boolean;
  onRecentOnly?: (recentOnly: boolean) => void;
}> = ({
  providers,
  served,
  movesFrom,
  onTicked,
  nativeFormats,
  onNativeFormats,
  paperFormat,
  onPaperFormat,
  microsoftMail,
  onMicrosoftMail = () => undefined,
  microsoftCompany = microsoftMail !== undefined,
  onMicrosoftCompany = () => undefined,
  exports = [],
  onExports = () => undefined,
  oneFolder = [],
  onOneFolder = () => undefined,
  recentOnly = false,
  onRecentOnly = () => undefined,
}) => {
  const { t, locale } = useLocale();
  const { list } = useFormatters();
  const label = useProviderLabel();
  const choices: PlanChoices = microsoftMail ? { microsoftMail } : {};
  // The choice of how much is asked only where it changes something: a
  // window applies to mail, files and calendars, and to an export's photos,
  // and contacts and tasks are copied whole either way.
  const windowed = exports.length > 0 || providers.some((p) => movesFrom(p).some(isWindowedDomain));
  const typeWords = (types: ReadonlyArray<DiscoveryDomain>) =>
    list(types.map((d) => t(DOMAIN_STRING_KEY[d]).toLocaleLowerCase(locale)));
  return (
    <div className="space-y-6">
      <p className="text-sm text-gray-600">{t('start.what.hint')}</p>
      {providers.map((provider) => {
        const moves = movesFrom(provider);
        const missing = cannotGive(provider, served);
        const exported = exportOf(provider);
        const why: Partial<Record<StartProvider, StringKey>> = {
          apple: 'start.what.notFrom.apple.why',
          imap: 'start.what.notFrom.imap.why',
        };
        const whyKey = why[provider];
        return (
          <fieldset key={provider}>
            <legend className="font-semibold text-gray-900">
              <ProviderTile
                type={provider}
                role="source"
                size={28}
                name={t('start.what.from', { provider: label(provider, true) })}
              />
            </legend>
            <div className="mt-2 space-y-1">
              {offers(provider, served).map((type) => {
                const on = moves.includes(type);
                const experimental = sourceFaceIsExperimental(
                  carrierOf(provider, type, served, microsoftMail ? { microsoftMail } : {}),
                  type,
                );
                return (
                  <div key={type}>
                    <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() =>
                          onTicked(provider, on ? moves.filter((d) => d !== type) : [...moves, type])
                        }
                        className="h-5 w-5"
                      />
                      <span className="text-gray-900">
                        <DataTypeLabel domain={type} />
                        {experimental && <ExperimentalTag />}
                      </span>
                    </label>
                    {/* Under the line it explains, as the Files hints are (the UX sweep, 2026-10-17). */}
                    {experimental && (
                      <div className="ml-8">
                        <ExperimentalWhy />
                      </div>
                    )}
                    {on && type === 'file' && offersOneFolder(provider, served, choices) && (
                      <FilesFrom
                        provider={provider}
                        card={carrierOf(provider, 'file', served, choices)}
                        one={oneFolder.includes(provider)}
                        onOne={(one) =>
                          onOneFolder(one ? [...oneFolder, provider] : oneFolder.filter((p) => p !== provider))
                        }
                      />
                    )}
                    {on && type === 'file' && provider === 'google' && (
                      <div className="ml-8 mt-1 mb-3">
                        <NativeFilePolicyChooser
                          value={nativeFormats}
                          onChange={onNativeFormats}
                          id="start-native-file-policy"
                        />
                      </div>
                    )}
                    {on && type === 'file' && provider === 'dropbox' && (
                      <div className="ml-8 mt-1 mb-3">
                        <PaperFormatChooser value={paperFormat} onChange={onPaperFormat} id="start-paper-format" />
                      </div>
                    )}
                    {on && type === 'email' && provider === 'microsoft' && (
                      <MicrosoftMailChoice
                        value={microsoftMail}
                        onChange={onMicrosoftMail}
                        company={microsoftCompany}
                        onCompany={onMicrosoftCompany}
                      />
                    )}
                  </div>
                );
              })}
              {exported?.readable === true && (
                <ExportTick
                  archive={exported.archive}
                  on={exports.includes(provider)}
                  onChange={(on) => onExports(on ? [...exports, provider] : exports.filter((p) => p !== provider))}
                />
              )}
              {missing.length > 0 && (
                <Hint
                  className="mt-2"
                  text={t('start.what.notFrom', { provider: label(provider, true), types: typeWords(missing) })}
                  {...(whyKey === undefined ? {} : { why: t(whyKey) })}
                />
              )}
            </div>
          </fieldset>
        );
      })}
      {windowed && <HowMuch recentOnly={recentOnly} onRecentOnly={onRecentOnly} />}
    </div>
  );
};

/**
 * HOW MUCH (workplan 0170 §7.1; the owner, 2026-11-24: *"fit in UX!"*), under
 * the data types: everything, selected, or only the last 90 days. Everything
 * copies the last 90 days first and the rest after, which is how every
 * migration copies and is not a choice (D4); only the last 90 days stops
 * there, until *Copy everything* on the migration's page broadens it. The
 * guide says both, under *Why?*'s line.
 */
const HowMuch: React.FC<{ recentOnly: boolean; onRecentOnly: (recentOnly: boolean) => void }> = ({
  recentOnly,
  onRecentOnly,
}) => {
  const { t } = useLocale();
  const allId = React.useId();
  const recentId = React.useId();
  const name = 'start-how-much';
  return (
    <fieldset data-how-much>
      <legend className="font-semibold text-gray-900">{t('start.what.amount.label')}</legend>
      <div className="mt-2 space-y-1">
        <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
          <input
            type="radio"
            name={name}
            checked={!recentOnly}
            onChange={() => onRecentOnly(false)}
            aria-describedby={allId}
            className="h-4 w-4"
          />
          <span className="text-gray-900">{t('start.what.amount.all')}</span>
        </label>
        <Hint id={allId} className="ml-7" text={t('start.what.amount.all.hint')} />
        <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
          <input
            type="radio"
            name={name}
            checked={recentOnly}
            onChange={() => onRecentOnly(true)}
            aria-describedby={recentId}
            className="h-4 w-4"
          />
          <span className="text-gray-900">{t('start.what.amount.recent')}</span>
        </label>
        <Hint
          id={recentId}
          className="ml-7"
          text={t('start.what.amount.recent.hint')}
          why={t('start.what.amount.recent.why')}
        />
        <GuideLink handle="start#last-90-days-only" className="ml-7 block text-sm text-blue-700 hover:underline" />
      </div>
    </fieldset>
  );
};

/** Where a card's files are, as a person names the whole of them: My Drive, Dropbox, Box. */
function usePlaceName(): (card: string) => string {
  const { t, locale } = useLocale();
  return (card) =>
    card === 'google' || card === 'google-drive' ? t('start.place.myDrive') : providerDisplayName(card, locale);
}

/**
 * WHICH FILES (0153 open question 5, item 4; the owner, 2026-10-04: *"go with
 * the recommendations"*): all of the account, or only one folder, which is
 * asked once the account is connected, when its folders can be listed. A
 * shared drive is a folder here, as it is to a migration.
 */
const FilesFrom: React.FC<{
  provider: StartProvider;
  card: string;
  one: boolean;
  onOne: (one: boolean) => void;
}> = ({ provider, card, one, onOne }) => {
  const { t } = useLocale();
  const place = usePlaceName();
  const lineId = React.useId();
  const name = `start-files-from-${provider}`;
  return (
    <fieldset className="ml-8 mt-1 mb-2">
      <legend className="text-sm text-gray-700">{t('start.what.files.legend')}</legend>
      <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
        <input type="radio" name={name} checked={!one} onChange={() => onOne(false)} className="h-4 w-4" />
        <span className="text-gray-900">{t('start.what.files.all', { place: place(card) })}</span>
      </label>
      <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
        <input
          type="radio"
          name={name}
          checked={one}
          onChange={() => onOne(true)}
          aria-describedby={one ? lineId : undefined}
          className="h-4 w-4"
        />
        <span className="text-gray-900">{t('start.what.files.one')}</span>
      </label>
      {one && (
        <p id={lineId} className="ml-7 text-sm text-gray-600">
          {t('start.what.files.one.line')}
        </p>
      )}
    </fieldset>
  );
};

/** What each export is called under its provider's tile. */
const EXPORT_WORDS: Readonly<Record<ArchiveProvider, StringKey>> = {
  'google-takeout': 'start.what.export.google-takeout',
  'apple-privacy': 'start.what.export.apple-privacy',
};

/**
 * EVERY SENTENCE ABOUT AN EXPORT FOLLOWS WHOSE EXPORT IT IS (workplan 0189,
 * small finding s). Apple's export waited *for the Takeout export*, was to be
 * asked of Google *with only Google Photos ticked*, and went into the folder
 * *Takeout*: the sentences were written when Google's was the only export a
 * reader opened, and Apple's joined in alpha.20 with the tick box alone.
 */
const EXPORT_CARRIES: Readonly<Record<ArchiveProvider, StringKey>> = {
  'google-takeout': 'start.what.photos',
  'apple-privacy': 'start.to.export.apple-privacy',
};
const EXPORT_NO_SIGN_IN: Readonly<Record<ArchiveProvider, StringKey>> = {
  'google-takeout': 'start.connect.exportNoSignIn',
  'apple-privacy': 'start.connect.exportNoSignIn.apple-privacy',
};
/** The check screen's block for an export that waits: its sentences, and the part of the guide that says how to ask. */
const EXPORT_WAITS: Readonly<
  Record<
    ArchiveProvider,
    { readonly waits: StringKey; readonly ask: StringKey; readonly put: StringKey; readonly guide: StringKey; readonly guideAt: string }
  >
> = {
  'google-takeout': {
    waits: 'start.check.export.waits',
    ask: 'start.check.export.ask',
    put: 'start.check.export.put',
    guide: 'start.check.export.guide',
    guideAt: '/docs/archive#from-the-flow',
  },
  'apple-privacy': {
    waits: 'start.check.export.waits.apple-privacy',
    ask: 'start.check.export.ask.apple-privacy',
    put: 'start.check.export.put.apple-privacy',
    guide: 'start.check.export.guide.apple-privacy',
    guideAt: '/docs/archive#apple-request',
  },
};

/** What a readable export's tick box says under it, and why: the company's own words differ. */
const EXPORT_LINES: Readonly<Partial<Record<ArchiveProvider, { readonly line: StringKey; readonly why: StringKey }>>> = {
  'google-takeout': { line: 'start.what.export.google-takeout.line', why: 'start.what.export.google-takeout.why' },
  // Apple's: what Advanced Data Protection leaves out, before it is asked for
  // (workplan 0171 §2.5), in the archive form's own words.
  'apple-privacy': { line: 'account.archiveProvider.apple.adp', why: 'account.archiveProvider.apple.adp.why' },
};

/**
 * A PROVIDER'S EXPORT AS A TICK BOX (0153 open question 5, item 2): Google's
 * photos *from a Takeout export*, tagged as its card's verdict says (0148
 * D10). Unticked, because it costs the person a request to Google and a
 * download. Ticked, it says to ask now: an export can take days to prepare,
 * and the migration it makes waits for it.
 */
const ExportTick: React.FC<{ archive: ArchiveProvider; on: boolean; onChange: (on: boolean) => void }> = ({
  archive,
  on,
  onChange,
}) => {
  const { t } = useLocale();
  const experimental = sourceCardIsExperimental(EXPORT_CARD);
  const lines = EXPORT_LINES[archive];
  return (
    <div data-export={archive}>
      <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
        <input type="checkbox" checked={on} onChange={() => onChange(!on)} className="h-5 w-5" />
        <span className="text-gray-900">
          <span className="inline-flex items-center gap-2">
            <DataTypeIcon name="photos" size={20} className="shrink-0" />
            <span>{t(EXPORT_WORDS[archive])}</span>
          </span>
          {experimental && <ExperimentalTag />}
        </span>
      </label>
      <div className="ml-8">
        {experimental && <ExperimentalWhy />}
        {lines !== undefined && <Hint text={t(lines.line)} why={t(lines.why)} />}
        {on && (
          <p className="mt-1 text-sm text-gray-700">
            {t('start.what.export.askNow')}{' '}
            <a
              href={ARCHIVE_PROVIDER_ORIGINS[archive]}
              target="_blank"
              rel="noreferrer"
              className="text-blue-700 underline hover:no-underline"
            >
              {ARCHIVE_PROVIDER_NAMES[archive]}
            </a>
          </p>
        )}
      </div>
    </div>
  );
};

/** The words for each way a company's mail can be read, in the order they are offered. */
const MAIL_THROUGH: ReadonlyArray<{ readonly value: MicrosoftMailThrough | undefined; readonly key: StringKey }> = [
  { value: undefined, key: 'start.what.orgApp.signIn' },
  { value: 'graph', key: 'start.what.orgApp.graph' },
  { value: 'oauth2', key: 'start.what.orgApp.imap' },
];

/**
 * MAIL THROUGH A COMPANY'S OWN APP (0153 open question 5; the owner, 2026-10-04:
 * *"go with the recommendations"*). Behind the company question, as Google's
 * domain-wide key is in the account form: an administrator's own Entra app,
 * with application permissions, reads the mail, through Microsoft Graph or
 * through IMAP. It is the only way to a shared mailbox. The account's sign-in
 * still carries whatever else was ticked, so a No changes nothing.
 */
export const MicrosoftMailChoice: React.FC<{
  value: MicrosoftMailThrough | undefined;
  onChange: (next: MicrosoftMailThrough | undefined) => void;
  /**
   * The answer, held by the page (the UX sweep, 2026-10-17): the account's
   * form on *Connect your accounts* reads it rather than asking again, and it
   * stands when the person comes back to this screen.
   */
  company: boolean;
  onCompany: (company: boolean) => void;
}> = ({ value, onChange, company, onCompany: setCompany }) => {
  const { t } = useLocale();
  const name = React.useId();
  return (
    <fieldset className="ml-8 mt-1 mb-3">
      <legend className="text-sm text-gray-700">{t('start.company.question')}</legend>
      <div className="mt-1 flex gap-6">
        <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-gray-700">
          <input
            type="radio"
            name={`${name}-company`}
            checked={!company}
            onChange={() => {
              setCompany(false);
              onChange(undefined);
            }}
          />
          {t('start.company.no')}
        </label>
        <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-gray-700">
          <input type="radio" name={`${name}-company`} checked={company} onChange={() => setCompany(true)} />
          {t('start.company.yes')}
        </label>
      </div>
      {company && (
        <div className="mt-2">
          <p className="text-sm text-gray-700">{t('start.what.orgApp.lead')}</p>
          <div className="mt-1 space-y-1">
            {MAIL_THROUGH.map((way) => (
              <label key={way.key} className="flex min-h-[44px] cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name={`${name}-through`}
                  checked={value === way.value}
                  onChange={() => onChange(way.value)}
                  className="h-4 w-4"
                />
                <span className="text-sm text-gray-900">
                  {t(way.key)}
                  {way.value !== undefined && sourceCardIsExperimental(way.value) && <ExperimentalTag />}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}
    </fieldset>
  );
};

/**
 * THE TWO RETIRED GOOGLE CARDS, and the one data type each reads (0153 open
 * question 5, item 3). No new migration is made with either, and an account
 * saved with one is offered for the Google tile where it carries exactly what
 * was ticked.
 */
const RETIRED_GOOGLE_CARDS: Readonly<Record<string, DiscoveryDomain>> = {
  'google-calendar': 'calendar',
  'google-contacts': 'contact',
};

/**
 * Saved accounts a card can sign in with: its own kind, never one whose grant
 * was withdrawn. A company's own app is one kind (`o365`) whichever way its
 * mail is read, so either of its cards offers it. Google's account card also
 * offers a saved Google Calendar or Google Contacts account where the ticked
 * types are that one's alone.
 */
export const savedSources = (
  saved: ReadonlyArray<ConnectionSummary>,
  card: string,
  types: ReadonlyArray<DiscoveryDomain> = [],
): ReadonlyArray<ConnectionSummary> =>
  saved.filter((c) => {
    if (c.role !== 'source' || c.status === 'revoked') return false;
    const kindCard = wizardTypeForConnectionKind(c.kind);
    if (kindCard === card || (card === 'oauth2' && kindCard === 'graph')) return true;
    const only = RETIRED_GOOGLE_CARDS[kindCard];
    return card === 'google' && only !== undefined && types.length === 1 && types[0] === only;
  });

/**
 * Saved destinations that can take a data type (`destinationsFor`), and a
 * saved account that takes it only with a grant it stores (`grantedOnRecord`).
 */
export const savedTargets = (
  saved: ReadonlyArray<ConnectionSummary>,
  type: DiscoveryDomain,
): ReadonlyArray<ConnectionSummary> =>
  saved.filter(
    (c) =>
      c.role === 'target' &&
      c.status !== 'revoked' &&
      (destinationsFor(type).includes(c.kind as WizardTargetType) || grantedOnRecord(c, type)),
  );

/**
 * A face a kind takes only once its account stores a grant for it: a Cirrux
 * account's files, once Cirrux Drive is connected on it (workplan 0160 T5).
 * Offered where the account's own record has the face and it is not a
 * measured no. A new account is never offered for it, and the create door
 * reads the stored grant itself, whatever this screen offered.
 */
function grantedOnRecord(c: ConnectionSummary, type: DiscoveryDomain): boolean {
  if (!grantableTargetFaces(c.kind as WizardTargetType).includes(type)) return false;
  const record = qualifiedAnswerFor(c.qualification, type);
  return record !== undefined && record.answer !== 'no';
}

/**
 * What a saved destination's last test MEASURED it cannot take (0106 T3a): the
 * account's own evidence, or undefined where it can or was never asked. Only
 * a measured no counts, as at the create door (`measuredNoRefusal`), which
 * stays the safety net: *Where does it go?* says it first (the owner,
 * 2026-10-04, on 0153's *not carried over*: *"4. C, without D"*).
 */
export function measuredCannotTake(
  c: ConnectionSummary,
  type: DiscoveryDomain,
): { readonly detail: string; readonly detailNl?: string } | undefined {
  const record = qualifiedAnswerFor(c.qualification, type);
  return record?.answer === 'no' ? record : undefined;
}

/**
 * Where a data type goes until the person says otherwise (T4, *Where to?*):
 * a saved account that takes it, Soverin for mail, calendars, contacts and
 * tasks and Nextcloud for files first, as drawn; and with none saved, a new
 * account of that kind, with its published servers already in the boxes. An
 * account whose last test found it does not take the type is never suggested.
 */
export function defaultDestination(type: DiscoveryDomain, saved: ReadonlyArray<ConnectionSummary>): string {
  const prefer: WizardTargetType = type === 'file' ? 'nextcloud' : 'soverin';
  const candidates = savedTargets(saved, type).filter(
    (c) => c.status === 'connected' && measuredCannotTake(c, type) === undefined,
  );
  const found = candidates.find((c) => c.kind === prefer) ?? candidates[0];
  return found?.id ?? `new:${prefer}`;
}

/** Saved destinations an export can be read from (`exportDestinations`, 0148 D11). */
export const savedExportTargets = (saved: ReadonlyArray<ConnectionSummary>): ReadonlyArray<ConnectionSummary> =>
  saved.filter(
    (c) =>
      c.role === 'target' && c.status !== 'revoked' && exportDestinations().includes(c.kind as WizardTargetType),
  );

/**
 * Where an export is read from when the files go nowhere that can serve it:
 * a saved Nextcloud first, then any saved WebDAV account, and with none saved,
 * a new Nextcloud, as files default to.
 */
export function defaultExportDestination(saved: ReadonlyArray<ConnectionSummary>): string {
  const candidates = savedExportTargets(saved).filter((c) => c.status === 'connected');
  const found = candidates.find((c) => c.kind === 'nextcloud') ?? candidates[0];
  return found?.id ?? 'new:nextcloud';
}

/** The card behind a destination choice: a saved account's kind, or the card a new one is added with. */
const cardOfDestination = (choice: string, accounts: Accounts): WizardTargetType | undefined =>
  (choice.startsWith('new:') ? choice.slice(4) : accounts.signed(choice)?.card) as WizardTargetType | undefined;

/** The accounts, their forms and what was chosen, for screens 4 and 5. */
function useAccounts(personName: string, useKeptState: ReturnType<typeof useKept>): Accounts {
  const queryClient = useQueryClient();
  const connections = useQuery({ queryKey: ['connections'], queryFn: connectionsApi.list });
  // Kept for the tab with the flow's other answers (workplan 0189 T13). What
  // is typed into a form is kept without its secrets: a password is typed
  // again after a reload, and is never written anywhere but the box.
  const [chosen, setChosen] = useKeptState<Record<string, string>>('accounts.chosen', {});
  const [typed, setTyped] = useKeptState<Record<string, Record<string, string>>>('accounts.typed', {}, withoutSecrets);
  const [addedHere, setAddedHere] = useKeptState<Record<string, Signed>>('accounts.addedHere', {});
  const [failedHere, setFailedHere] = useKeptState<Record<string, string>>('accounts.failedHere', {});
  const [formKeys, setFormKeys] = React.useState<Record<string, number>>({});
  const saved = connections.data ?? [];
  return {
    saved,
    loading: connections.isPending,
    failed: connections.isError,
    personName,
    choice: (key, list, noDefault = false) =>
      chosen[key] ??
      (connections.isPending ? undefined : noDefault ? (list.length === 0 ? 'new' : undefined) : defaultChoice(list)),
    keep: (key, connectionId, username, forPerson = false) => {
      setAddedHere((prev) => ({
        ...prev,
        [connectionId]: {
          connectionId,
          card: key.slice(key.indexOf(':') + 1),
          ready: false,
          username,
          perMapping: {},
          ...(forPerson ? { forPerson: true } : {}),
        },
      }));
      setChosen((prev) => ({ ...prev, [key]: connectionId }));
      void queryClient.invalidateQueries({ queryKey: ['connections'] });
    },
    choose: (key, choice) => setChosen((prev) => ({ ...prev, [key]: choice })),
    values: (key, initial) => typed[key] ?? { ...initial },
    onValues: (key, initial) => (action) =>
      setTyped((prev) => {
        const current = prev[key] ?? { ...initial };
        return { ...prev, [key]: typeof action === 'function' ? action(current) : action };
      }),
    signed: (id) => {
      if (id === undefined || id === 'new' || id.startsWith('new:')) return undefined;
      const row = saved.find((c) => c.id === id);
      return row ? signedFrom(row) : addedHere[id];
    },
    onAdded: (key, added, values) => {
      // Saved either way (the form's rule), and kept only where its check
      // passed: a sign-in that does not work yet is not a way forward here.
      if (!added.ok) {
        setFailedHere((prev) => ({ ...prev, [key]: added.id }));
        return;
      }
      setAddedHere((prev) => ({
        ...prev,
        [added.id]: {
          connectionId: added.id,
          // The key is `source:<card>` or `target:<card>`.
          card: key.slice(key.indexOf(':') + 1),
          ready: true,
          username: values.username?.trim() ?? '',
          mailLogin: mailLoginOf(key.slice(key.indexOf(':') + 1), values).username.trim(),
          perMapping: pickPerMapping(values),
        },
      }));
      setChosen((prev) => ({ ...prev, [key]: added.id }));
      void queryClient.invalidateQueries({ queryKey: ['connections'] });
    },
    failedCheck: (key) => failedHere[key],
    tryAgain: (key) => {
      const id = failedHere[key];
      setFailedHere((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setFormKeys((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));
      // The account the failed check left is this flow's own, and nothing
      // uses it yet: it goes, so the Accounts page does not keep a row that
      // never worked. What was typed stays in the form. A removal the server
      // did not make leaves the row in the list read again here; any other
      // failure is this page's own, and is thrown.
      if (id !== undefined) {
        void connectionsApi
          .remove(id)
          .catch((err: unknown) => {
            if (!axios.isAxiosError(err)) throw err;
          })
          .then(() => queryClient.invalidateQueries({ queryKey: ['connections'] }));
      }
    },
    formKey: (key) => formKeys[key] ?? 0,
  };
}

/**
 * Whether a name already says the address, as a whole: *Soverin
 * (anna@jansen-partners.nl)* does, and *Hanna Nextcloud* does not say *anna*.
 */
const nameHolds = (name: string, username: string): boolean => {
  const at = name.indexOf(username);
  if (at < 0) return false;
  const apart = (ch: string | undefined) => ch === undefined || !/[\p{L}\p{N}._@-]/u.test(ch);
  return apart(name[at - 1]) && apart(name[at + username.length]);
};

/**
 * A saved account as a choice reads: its name, and the address where the name
 * does not already say it. A name typed with the address in it read *Soverin
 * (anna@…) (anna@…)* (the UX sweep, 2026-10-17).
 */
function useAccountLabel(): (c: ConnectionSummary) => string {
  return (c) => {
    const username = c.knownValues?.username;
    return username && username !== c.displayName && !nameHolds(c.displayName, username)
      ? `${c.displayName} (${username})`
      : c.displayName;
  };
}

/**
 * Screen 4: one sign-in per card the ticks need, each asking for exactly what
 * was ticked (T1 (c)). Where Google's restricted scopes are not declared, how
 * many Google takes is said before the first (T4). A saved account is offered
 * first (0064), and the one saved account is the default.
 */
export const ConnectStep: React.FC<{
  needs: ReadonlyArray<ConnectionNeed>;
  accounts: Accounts;
  /** The accounts are somebody else's: nothing saved is chosen for them by default. */
  someoneElse?: boolean;
  /** Which cards the person connects themselves, by a grant link. */
  byLink?: (card: string) => boolean;
  /** The person the accounts are saved for, made if new (0174 §8.2). */
  personFor?: () => Promise<string>;
  /** The providers whose export moves: it needs no sign-in, and the screen says so. */
  exporting?: ReadonlyArray<StartProvider>;
  /** The folder a need's files start from, where only one folder of them moves (0153 open question 5, item 4). */
  folderFor?: (need: ConnectionNeed) => string | undefined;
  onFolder?: (card: string, folder: string) => void;
  /**
   * The company question's answer from *What moves?*, where it was asked
   * there: the Microsoft 365 account's form does not ask it again.
   */
  companyAnswer?: boolean | undefined;
}> = ({
  needs,
  accounts,
  someoneElse = false,
  byLink = () => false,
  personFor,
  exporting = [],
  folderFor = () => undefined,
  onFolder = () => undefined,
  companyAnswer,
}) => {
  const { t, locale } = useLocale();
  const { list } = useFormatters();
  const linesId = React.useId();
  // Whether the deployment carries Google's application: read as each card's
  // own form reads it (`useProviderConsent`), for the lines said once below.
  const { data: providerClients } = useQuery({
    queryKey: ['provider-clients'],
    queryFn: providerClientsApi.get,
    retry: false,
    staleTime: Infinity,
  });
  const google = needs.filter((n) => n.provider === 'google');
  if (accounts.loading) return <p className="text-sm text-gray-500">{t('common.loading')}</p>;

  /**
   * SEVERAL GOOGLE CARDS ARE ONE ACCOUNT (workplan 0189 T11, F6). Where
   * Google's restricted scopes are not declared, a Gmail user signs in three
   * times: for the account, for mail and for files. Each card had its own
   * address box and the same four paragraphs about its button. The address
   * typed in the first card left the other two empty.
   *
   *  - One line says how often, and what each sign-in is for.
   *  - The address is typed once. A later card follows the first one's, and
   *    says so with a tick that can be taken off.
   *  - The lines about the button stand once, above the cards.
   *
   * A card that is connected by a link is not signed in to here, so it is not
   * counted. It still hands on its address: mail and files of somebody else's
   * account are signed in to together, with the same address.
   */
  const choiceOf = (need: ConnectionNeed): string | undefined =>
    accounts.choice(
      `source:${need.card}`,
      savedSources(accounts.saved, need.card, need.types),
      byLink(need.card) || someoneElse,
    );
  /** What a card is connected or saved as, or else what is typed in it. Undefined where it is connected and nobody knows as what. */
  const addressOf = (need: ConnectionNeed): string | undefined => {
    const signed = accounts.signed(choiceOf(need));
    if (signed !== undefined) return signed.username.trim() || undefined;
    return (accounts.values(`source:${need.card}`, formDefaultsFor('source', need.card)).username ?? '').trim();
  };
  const signIns = google.filter((n) => !byLink(n.card));
  const firstGoogle = google[0];
  const addressAbove = firstGoogle === undefined ? undefined : addressOf(firstGoogle);
  /** The Google cards whose text about the button is said once, above them: every one, where there is more than one. */
  const saidOnce = signIns.length > 1;
  const timesKey = `start.connect.googleSignIns.${signIns.length}`;
  return (
    <div className="space-y-4">
      {accounts.failed && (
        <p role="alert" className="text-sm text-red-800">
          {t('start.accountsFailed')}
        </p>
      )}
      {/* During the Alpha, before the first Google sign-in: the guide's
          section on connecting Google (the owner, 2026-10-18). Above the
          cards, which is above the first Google card: Google's come first. */}
      {google.length > 0 && <AlphaGoogleLine />}
      {saidOnce && timesKey in STRINGS.en && (
        <p className="text-sm text-gray-700">
          {t('start.connect.googleSignIns', {
            times: t(timesKey as StringKey),
            what: list(
              signIns.map((need) =>
                t('start.connect.googleSignIns.for', {
                  types: list(need.types.map((d) => t(DOMAIN_STRING_KEY[d]).toLocaleLowerCase(locale))),
                }),
              ),
            ),
          })}
        </p>
      )}
      {/* The lines about *Connect with Google*, once for all its cards, while
          a card still has the button. What they describe is everything the
          cards ask for between them. */}
      {saidOnce && signIns.some((need) => choiceOf(need) === 'new') && (
        <div data-google-lines>
          <ConsentLines
            provider="google"
            asked={[...new Set(signIns.flatMap((need) => need.types))]}
            idBase={linesId}
            tokenInView={providerClients?.google !== 'deployment'}
          />
        </div>
      )}
      <ul className="space-y-4">
        {needs.map((need) =>
          byLink(need.card) ? (
            <LinkedNeedRow
              key={need.card}
              need={need}
              accounts={accounts}
              {...(personFor ? { personFor } : {})}
              folder={folderFor(need)}
              onFolder={(folder) => onFolder(need.card, folder)}
            />
          ) : (
            <NeedRow
              key={need.card}
              need={need}
              accounts={accounts}
              someoneElse={someoneElse}
              folder={folderFor(need)}
              onFolder={(folder) => onFolder(need.card, folder)}
              companyAnswer={need.card === 'microsoft' ? companyAnswer : undefined}
              // A later Google card follows the first one's address, where that is known.
              above={need.provider === 'google' && need !== firstGoogle ? addressAbove : undefined}
              linesAt={need.provider === 'google' && saidOnce ? linesId : undefined}
            />
          ),
        )}
      </ul>
      {exporting.map((provider) => (
        <p key={provider} className="text-sm text-gray-700">
          {t(EXPORT_NO_SIGN_IN[exportOf(provider)!.archive])}
        </p>
      ))}
    </div>
  );
};

/** What a row asks of its files' folder: the folder as typed, where only one folder moves. */
interface FolderAsked {
  readonly folder?: string | undefined;
  readonly onFolder?: (folder: string) => void;
}

const NeedRow: React.FC<
  {
    need: ConnectionNeed;
    accounts: Accounts;
    someoneElse?: boolean;
    companyAnswer?: boolean | undefined;
    /**
     * The address of the first card of this provider, which this card follows
     * until its tick is taken off (workplan 0189 T11, F6). Undefined on the
     * first card, on another provider's, and where the first is connected as
     * nobody knows what.
     */
    above?: string | undefined;
    /** The lines about the button stand above the cards, under this id (`ConnectStep`). */
    linesAt?: string | undefined;
  } & FolderAsked
> = ({ need, accounts, someoneElse = false, folder, onFolder = () => undefined, companyAnswer, above, linesAt }) => {
  const { t, locale } = useLocale();
  const [same, setSame] = React.useState(true);
  const { list } = useFormatters();
  const accountLabel = useAccountLabel();
  const key = `source:${need.card}`;
  const saved = savedSources(accounts.saved, need.card, need.types);
  const choice = accounts.choice(key, saved, someoneElse);
  const signed = accounts.signed(choice);
  const name = providerDisplayName(need.card, locale);
  // *Another mail provider* is the IMAP card, named as step 2 named it; the
  // DAV protocol cards (workplan 0169) are named as their tiles name them.
  const title =
    need.card === 'imap'
      ? t('start.from.otherMail')
      : need.card === 'caldav' || need.card === 'carddav' || need.card === 'webdav'
        ? providerName(need.card, 'source', locale)
        : name;
  const initial = formDefaultsFor('source', need.card);
  // THE SAME ADDRESS AS ABOVE: while the tick stands, this card's address is
  // the first card's, as it is typed there, and the form draws no box for it.
  // What is typed in this card's own box is kept for when the tick comes off.
  const follows = above !== undefined && same;
  const own = accounts.values(key, initial);
  const values = follows ? { ...own, username: above } : own;
  return (
    <li className="rounded-lg border border-gray-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-gray-900">
          <ProviderTile type={need.card} role="source" size={28} name={title} />
        </span>
        {signed && (
          <span className="text-sm text-green-700">
            {t('start.connect.as', { account: signed.username || name })}
          </span>
        )}
      </div>
      <p className="mt-1 text-sm text-gray-600">
        {t('start.connect.asks', {
          types: list(need.types.map((d) => t(DOMAIN_STRING_KEY[d]).toLocaleLowerCase(locale))),
        })}
      </p>
      {someoneElse && (
        // No link reaches this provider: said, rather than promised.
        <p className="mt-1 text-sm text-gray-700">
          {t('start.connect.together', { provider: title, person: accounts.personName })}
        </p>
      )}
      {saved.length > 0 && (
        <fieldset className="mt-3">
          <legend className="sr-only">{t('start.connect.which', { provider: title })}</legend>
          <div className="space-y-1">
            {saved.map((c) => (
              <label key={c.id} className="flex min-h-[44px] cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name={`start-${key}`}
                  checked={choice === c.id}
                  onChange={() => accounts.choose(key, c.id)}
                  className="h-4 w-4"
                />
                <span className="text-gray-900">
                  {accountLabel(c)}
                  {c.status === 'error' && (
                    <span className="ml-2 text-sm text-amber-800">{t('start.connect.errored')}</span>
                  )}
                </span>
              </label>
            ))}
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
              <input
                type="radio"
                name={`start-${key}`}
                checked={choice === 'new'}
                onChange={() => accounts.choose(key, 'new')}
                className="h-4 w-4"
              />
              <span className="text-gray-900">{t('start.connect.another')}</span>
            </label>
          </div>
        </fieldset>
      )}
      {choice === 'new' && (
        <div className="mt-3">
          {above !== undefined && (
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-gray-900">
              <input type="checkbox" className="h-4 w-4" checked={same} onChange={(e) => setSame(e.target.checked)} />
              {t('start.connect.sameAddress')}
            </label>
          )}
          <AccountForm
            key={`${key}:${accounts.formKey(key)}:${need.types.join(',')}`}
            role="source"
            type={need.card}
            variant="flow"
            domains={need.types}
            values={values}
            onValues={accounts.onValues(key, initial)}
            displayName={`${accounts.personName} · ${name}`}
            onDisplayName={() => undefined}
            onAdded={(added) => accounts.onAdded(key, added, values)}
            {...(companyAnswer === undefined ? {} : { companyAnswer })}
            carried={follows ? ['username'] : undefined}
            consentLinesAt={linesAt}
          />
          {accounts.failedCheck(key) !== undefined && (
            <button
              type="button"
              onClick={() => accounts.tryAgain(key)}
              className="mt-3 min-h-[44px] px-5 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700"
            >
              {t('start.connect.tryAgain')}
            </button>
          )}
        </div>
      )}
      {signed !== undefined && folder !== undefined && (
        // Keyed by the account, so a list read from another one is not shown for it.
        <FolderToStartFrom
          key={signed.connectionId}
          card={need.card}
          signed={signed}
          value={folder}
          onChange={onFolder}
        />
      )}
    </li>
  );
};

/**
 * A PASSWORD ACCOUNT SAVED FOR THE PERSON (workplan 0174 §8.1, §8.2): its
 * server and its account, as the create door's descriptor names them, and no
 * box for a secret. Saved with `forPerson`, never probed; the person types
 * the password on the page their link opens, where it is tested before it is
 * stored, and it never reaches the one saving it. The server and the account
 * are the owner's to set (D2), so Save waits for every one the kind requires.
 */
const SaveForPerson: React.FC<{
  role: 'source' | 'target';
  card: string;
  accounts: Accounts;
  personFor: () => Promise<string>;
  onSaved: (connectionId: string, username: string) => void;
}> = ({ role, card, accounts, personFor, onSaved }) => {
  const { t, locale } = useLocale();
  const reasonId = React.useId();
  const idPrefix = React.useId();
  const fields = credentialFieldsFor(role, card).filter((f) => f.secret !== true);
  const [values, setValues] = React.useState<Record<string, string>>(() => {
    const initial = formDefaultsFor(role, card);
    return Object.fromEntries(fields.map((f) => [f.key, initial[f.key] ?? '']));
  });
  const [saving, setSaving] = React.useState(false);
  const [refused, setRefused] = React.useState<string | null>(null);
  const name = providerDisplayName(card, locale);
  // What the person's page lets them fill when left empty (Infomaniak's sync
  // user name, D2), by the rule the card and the door read (`@openmig/shared`):
  // never demanded here.
  const theirs = isPasswordKind(role, card) ? personFillableKeys(role, card) : new Set<string>();
  const missing = fields.some((f) => f.required === true && !theirs.has(f.key) && (values[f.key] ?? '').trim() === '');
  const save = async () => {
    setSaving(true);
    setRefused(null);
    try {
      const forPerson = await personFor();
      const added = await connectionsApi.addForPerson({
        role,
        type: card,
        displayName: `${accounts.personName} · ${name}`,
        values: Object.fromEntries(
          Object.entries(values)
            .map(([k, v]) => [k, v.trim()] as const)
            .filter(([, v]) => v !== ''),
        ),
        forPerson,
      });
      onSaved(added.id, (values.username ?? '').trim());
    } catch (error) {
      setRefused(serverMessage(error));
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="mt-3 space-y-3" data-for-person={card}>
      <p className="text-sm text-gray-700">{t('start.forPerson.line', { person: accounts.personName })}</p>
      {fields.map((f) => (
        <div key={f.key}>
          <label htmlFor={`${idPrefix}-${f.key}`} className="block text-sm font-medium text-gray-700">
            {t(f.labelKey as StringKey)}
          </label>
          <input
            id={`${idPrefix}-${f.key}`}
            type="text"
            autoComplete="off"
            value={values[f.key] ?? ''}
            onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
            className="input mt-1 min-h-[44px] w-full max-w-sm"
          />
        </div>
      ))}
      <div className="flex flex-col items-start">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving || missing}
          aria-describedby={missing ? reasonId : undefined}
          className="min-h-[44px] px-5 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {t('start.forPerson.save', { person: accounts.personName })}
        </button>
        {missing && (
          <p id={reasonId} className="mt-1 text-sm text-gray-600">
            {t('start.forPerson.needed')}
          </p>
        )}
      </div>
      {refused !== null && (
        <p role="alert" className="text-sm text-red-800">
          {refused}
        </p>
      )}
    </div>
  );
};

/**
 * Screen 4 for an account somebody else connects themselves (T4, 0108): only
 * its address, saved with no credential, so the migration can name whose it
 * is. They grant it from a link on the last screen, and the one starting
 * never holds that password. A saved account is offered, never chosen: one
 * may be the starter's own.
 */
const LinkedNeedRow: React.FC<
  { need: ConnectionNeed; accounts: Accounts; personFor?: () => Promise<string> } & FolderAsked
> = ({ need, accounts, personFor, folder, onFolder = () => undefined }) => {
  const { t, locale } = useLocale();
  const { list } = useFormatters();
  const accountLabel = useAccountLabel();
  const addressId = React.useId();
  const reasonId = React.useId();
  const key = `source:${need.card}`;
  const saved = savedSources(accounts.saved, need.card, need.types);
  const choice = accounts.choice(key, saved, true);
  /** A password source (0174 §8.1): saved with its server for the person, who types the password. */
  const byPassword = isPasswordKind('source', need.card) && personFor !== undefined;
  const signed = accounts.signed(choice);
  const name = providerDisplayName(need.card, locale);
  // Kept with the accounts and not in this card (workplan 0189 T11, F6): mail
  // and files of the same account are signed in to together, in the cards
  // under this one, and they follow the address typed here.
  const address = accounts.values(key, {}).username ?? '';
  const setAddress = (typedNow: string): void => accounts.onValues(key, {})((v) => ({ ...v, username: typedNow }));
  const [saving, setSaving] = React.useState(false);
  const [refused, setRefused] = React.useState<string | null>(null);
  const typed = address.trim();
  const save = async () => {
    setSaving(true);
    setRefused(null);
    try {
      // Saved even though its check cannot pass: there is nothing to check
      // with until they grant it. The migration reuses it, and the grant
      // lands on the migration (0108).
      const added = await connectionsApi.add({
        role: 'source',
        type: need.card,
        displayName: `${accounts.personName} · ${name}`,
        values: { username: typed },
      });
      accounts.keep(key, added.id, typed);
    } catch (error) {
      setRefused(serverMessage(error));
    } finally {
      setSaving(false);
    }
  };
  return (
    <li className="rounded-lg border border-gray-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-gray-900">
          <ProviderTile type={need.card} role="source" size={28} />
        </span>
        {signed && (
          <span className="text-sm text-gray-700">
            {t('start.connect.byLinkFor', { account: signed.username || name })}
          </span>
        )}
      </div>
      <p className="mt-1 text-sm text-gray-600">
        {t('start.connect.asks', {
          types: list(need.types.map((d) => t(DOMAIN_STRING_KEY[d]).toLocaleLowerCase(locale))),
        })}
      </p>
      <p className="mt-1 text-sm text-gray-700">{t('start.connect.byLink', { person: accounts.personName })}</p>
      {saved.length > 0 && (
        <fieldset className="mt-3">
          <legend className="sr-only">{t('start.connect.which', { provider: name })}</legend>
          <div className="space-y-1">
            {saved.map((c) => (
              <label key={c.id} className="flex min-h-[44px] cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name={`start-${key}`}
                  checked={choice === c.id}
                  onChange={() => accounts.choose(key, c.id)}
                  className="h-4 w-4"
                />
                <span className="text-gray-900">{accountLabel(c)}</span>
              </label>
            ))}
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
              <input
                type="radio"
                name={`start-${key}`}
                checked={choice === 'new'}
                onChange={() => accounts.choose(key, 'new')}
                className="h-4 w-4"
              />
              <span className="text-gray-900">{t('start.connect.another')}</span>
            </label>
          </div>
        </fieldset>
      )}
      {choice === 'new' && byPassword && (
        // A PASSWORD ACCOUNT (0174 §8.1): its server and account, saved for
        // the person, who types the password on the link's page.
        <SaveForPerson
          role="source"
          card={need.card}
          accounts={accounts}
          personFor={personFor!}
          onSaved={(id, username) => accounts.keep(key, id, username, true)}
        />
      )}
      {choice === 'new' && !byPassword && (
        <div className="mt-3">
          <label htmlFor={addressId} className="block text-sm font-medium text-gray-700">
            {t('start.connect.theirAddress', {
              provider: providerName(need.card, 'source', locale),
              person: accounts.personName,
            })}
          </label>
          <div className="mt-1 flex flex-wrap items-start gap-3">
            <input
              id={addressId}
              type="email"
              autoComplete="off"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="input min-h-[44px] w-full max-w-sm"
            />
            <div className="flex flex-col">
              <button
                type="button"
                onClick={() => void save()}
                disabled={saving || !typed.includes('@')}
                aria-describedby={typed.includes('@') ? undefined : reasonId}
                className="min-h-[44px] px-5 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {t('start.connect.saveAddress')}
              </button>
              {!typed.includes('@') && (
                <p id={reasonId} className="mt-1 text-sm text-gray-600">
                  {t('start.connect.addressNeeded', { person: accounts.personName })}
                </p>
              )}
            </div>
          </div>
          {refused !== null && (
            <p role="alert" className="mt-2 text-sm text-red-800">
              {refused}
            </p>
          )}
        </div>
      )}
      {/* Their account is not connected yet, so its folders cannot be listed: typed or pasted.
          Keyed by the account, as on the row above. */}
      {signed !== undefined && folder !== undefined && (
        <FolderToStartFrom
          key={signed.connectionId}
          card={need.card}
          signed={signed}
          value={folder}
          onChange={onFolder}
        />
      )}
    </li>
  );
};

/**
 * THE FOLDER A MIGRATION'S FILES START FROM (0153 open question 5, item 4),
 * once its account is chosen: typed, or its address pasted (`folderValue`
 * reads the id or path out of it), or picked from the drives and folders
 * shared with the account where those can be listed. The wizard's *Browse…*,
 * reading the stored sign-in rather than a typed one; a folder in the
 * account's own Drive is pasted, as it was there. An account whose sign-in
 * does not work yet, or has none, offers no list.
 */
const FolderToStartFrom: React.FC<{
  card: string;
  signed: Signed;
  value: string;
  onChange: (value: string) => void;
}> = ({ card, signed, value, onChange }) => {
  const { t } = useLocale();
  const inputId = React.useId();
  const hintId = React.useId();
  const [listing, setListing] = React.useState<FolderListing | 'loading' | undefined>(undefined);
  const byPath = folderKeyOf(card) === 'rootPath';
  const hint: StringKey =
    card === 'box'
      ? 'start.connect.folder.box.hint'
      : byPath
        ? 'start.connect.folder.dropbox.hint'
        : 'start.connect.folder.google.hint';
  const chosen = folderValue(card, value);
  const browse = () => {
    setListing('loading');
    connectionsApi.folders(signed.connectionId).then(setListing, (error: unknown) =>
      setListing({ ok: false, reason: serverMessage(error) }),
    );
  };
  return (
    <div className="mt-4 border-t border-gray-100 pt-3">
      <label htmlFor={inputId} className="block text-sm font-medium text-gray-900">
        {t(byPath ? 'start.connect.folder.path' : 'start.connect.folder.id')}
      </label>
      <input
        id={inputId}
        type="text"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={hintId}
        className="input mt-1 min-h-[44px] w-full max-w-md"
      />
      <p id={hintId} className="mt-1 text-sm text-gray-600">
        {t(hint)}
      </p>
      {signed.ready && foldersListable(card) && (
        <button
          type="button"
          onClick={browse}
          disabled={listing === 'loading'}
          className="mt-2 min-h-[44px] px-4 py-2 bg-white border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-50 disabled:opacity-50"
        >
          {t(card === 'dropbox' ? 'start.connect.folder.browse.dropbox' : 'start.connect.folder.browse.google')}
        </button>
      )}
      {listing === 'loading' && <p className="mt-2 text-sm text-gray-500">{t('common.loading')}</p>}
      {listing !== undefined && listing !== 'loading' && !listing.ok && (
        <p role="alert" className="mt-2 text-sm text-red-800">
          <span className="font-medium">{t('start.connect.folder.refused')}</span> {listing.reason}
        </p>
      )}
      {listing !== undefined && listing !== 'loading' && listing.ok && (
        <>
          {listing.folders.length === 0 ? (
            <p className="mt-2 text-sm text-gray-700">{t('start.connect.folder.none')}</p>
          ) : (
            <fieldset className="mt-2">
              <legend className="text-sm font-medium text-gray-900">{t('start.connect.folder.found')}</legend>
              <div className="mt-1 space-y-1">
                {listing.folders.map((f) =>
                  f.value === undefined ? (
                    <p key={`unchosen:${f.name}`} className="text-sm text-gray-600">
                      {f.name}: {t('start.connect.folder.notAdded')}
                    </p>
                  ) : (
                    <label key={f.value} className="flex min-h-[44px] cursor-pointer items-center gap-3">
                      <input
                        type="radio"
                        name={`${inputId}-found`}
                        checked={chosen === f.value}
                        onChange={() => onChange(f.value!)}
                        className="h-4 w-4"
                      />
                      <span className="text-gray-900">
                        {f.name}
                        {/* A space, not a margin: a screen reader reads the name and its tag apart. */}
                        {(f.kind === 'shared-drive' || f.owner) && (
                          <>
                            {' '}
                            <span className="text-sm text-gray-600">
                              {f.kind === 'shared-drive'
                                ? t('start.connect.folder.drive')
                                : t('start.connect.folder.from', { owner: f.owner! })}
                            </span>
                          </>
                        )}
                      </span>
                    </label>
                  ),
                )}
              </div>
            </fieldset>
          )}
          {listing.refused !== undefined && (
            <p className="mt-2 text-sm text-amber-800">
              <span className="font-medium">{t('start.connect.folder.refused')}</span> {listing.refused}
            </p>
          )}
        </>
      )}
    </div>
  );
};

/**
 * Screen 5: where each data type goes. A saved account that takes it is
 * suggested; otherwise a new one, whose form shows only what a person must
 * type (T7 (b), (c)). A card chosen for one data type that cannot take
 * another is blamed by name under it (T7 (e)): *Soverin does not take files*.
 *
 * A NEW ACCOUNT'S FORM STANDS UNDER THE FIRST ROW THAT ASKS FOR IT (the owner,
 * 2026-12-24, on *Accounts*: *"it is weird to select a provider, and find the
 * fields to fill in way at the bottom"*). The forms stood under all the rows,
 * so with five data types on a phone a form began a screen below the row whose
 * choice made it. Every later row that asks for the same new account says that
 * it goes to the one added above: one account, typed once.
 */
/** The export's row, as a key beside the data types' own. */
const EXPORT_ROW = 'export';

export const ToStep: React.FC<{
  types: ReadonlyArray<DiscoveryDomain>;
  accounts: Accounts;
  destinationOf: (type: DiscoveryDomain) => string;
  onDestination: (type: DiscoveryDomain, choice: string) => void;
  onAddedFor: (card: WizardTargetType, connectionId: string) => void;
  /**
   * Where an export is read from, on a row of its own (0153 open question 5,
   * item 2). `archives` are the exports on it: one row serves them all, and
   * each has a folder of its own in those files (0189, small finding s).
   */
  exportRow?:
    | {
        readonly choice: string;
        readonly onChoice: (choice: string) => void;
        readonly archives: ReadonlyArray<ArchiveProvider>;
      }
    | undefined;
  /** Where each migration's copies land, once its accounts are chosen (0153 open question 5, item 4). */
  lands?: LandsProps;
  /**
   * Take a data type out of what moves, where a saved account's last test
   * found it does not take it; absent where nothing else would move.
   */
  onLeaveOut?: ((type: DiscoveryDomain) => void) | undefined;
  /**
   * *I am also changing my email address* (0168 §6.2): the own domain being
   * given up, which no list can detect. Ticked, the address step follows. A
   * one-line hint under it says when to tick it, and *Why?* folds the rest.
   */
  alsoChanging?: { readonly on: boolean; readonly onChange: (on: boolean) => void };
  /** *They do, with a link* was chosen: a password destination may be the person's own (0174 §8.1). */
  someoneElse?: boolean;
  /** The person an account is saved for, made if new (0174 §8.2). */
  personFor?: () => Promise<string>;
}> = ({
  types,
  accounts,
  destinationOf,
  onDestination,
  onAddedFor,
  exportRow,
  lands,
  onLeaveOut,
  alsoChanging,
  someoneElse = false,
  personFor,
}) => {
  const { t, locale } = useLocale();
  const accountLabel = useAccountLabel();
  const alsoChangingHintId = React.useId();
  if (accounts.loading) return <p className="text-sm text-gray-500">{t('common.loading')}</p>;
  const word = (d: DiscoveryDomain) => t(DOMAIN_STRING_KEY[d]).toLocaleLowerCase(locale);
  const chosenCards = [
    ...new Set(
      types.flatMap((type) => {
        const card = cardOfDestination(destinationOf(type), accounts);
        return card === undefined ? [] : [card];
      }),
    ),
  ];
  // Which row is the first to ask for each new account, in the order the rows
  // stand: its form is drawn there, once.
  const newCardOf = (choice: string): WizardTargetType | undefined =>
    choice.startsWith('new:') ? (choice.slice(4) as WizardTargetType) : undefined;
  const firstToAsk = new Map<WizardTargetType, string>();
  for (const [row, choice] of [
    ...types.map((type) => [type, destinationOf(type)] as const),
    ...(exportRow ? [[EXPORT_ROW, exportRow.choice] as const] : []),
  ]) {
    const card = newCardOf(choice);
    if (card !== undefined && !firstToAsk.has(card)) firstToAsk.set(card, row);
  }
  /** Under a row that asks for a new account: its form, or that it is the one added above. */
  const newAccountUnder = (row: string, choice: string): React.ReactNode => {
    const card = newCardOf(choice);
    if (card === undefined) return null;
    if (firstToAsk.get(card) !== row) {
      return (
        <p data-same-new={card} className="mt-1 text-sm text-gray-600 sm:ml-36">
          {t('start.to.sameNew', { provider: providerDisplayName(card, locale) })}
        </p>
      );
    }
    return (
      <div className="mt-3">
        <NewDestination
          card={card}
          accounts={accounts}
          onAdded={(id) => onAddedFor(card, id)}
          {...(someoneElse && personFor && destinationByLink(card) ? { personFor } : {})}
        />
      </div>
    );
  };
  // The export's row: *Photos* for Google's alone, as it was. Apple's export
  // holds iCloud Drive's files too, so its row says so, and so does a row
  // that serves both (0189, small finding s).
  const rowArchives = exportRow?.archives ?? [];
  const applesToo = rowArchives.includes('apple-privacy');
  const both = applesToo && rowArchives.length > 1;
  const photos = both
    ? t('start.to.export.both')
    : applesToo
      ? t('start.to.export.apple-privacy')
      : t('start.what.photos');
  const exportRowName = both
    ? t('start.to.exportRow.both')
    : applesToo
      ? t('start.to.exportRow.apple-privacy')
      : t('start.to.row', { type: photos.toLocaleLowerCase(locale) });
  const savedForExport = savedExportTargets(accounts.saved);
  return (
    <div className="space-y-6">
      {accounts.failed && (
        <p role="alert" className="text-sm text-red-800">
          {t('start.accountsFailed')}
        </p>
      )}
      <ul className="space-y-3">
        {types.map((type) => {
          const saved = savedTargets(accounts.saved, type);
          // Not a card whose saved account takes this type through a grant it
          // stores (Cirrux Drive, 0160 T5): that account is in the list above.
          const blamed = chosenCards.filter(
            (card) => !TARGET_TYPE_DOMAINS[card].includes(type) && !saved.some((c) => c.kind === card),
          );
          // A saved account whose last test found it does not take this type:
          // marked in the list, never suggested, and said under the row with
          // its own evidence (the owner, 2026-10-04: "4. C, without D").
          const refusing = saved.flatMap((c) => {
            const cannot = measuredCannotTake(c, type);
            return cannot === undefined
              ? []
              : [{ account: c, detail: locale === 'nl' ? (cannot.detailNl ?? cannot.detail) : cannot.detail }];
          });
          return (
            <li key={type}>
              <div className="flex flex-wrap items-center gap-3">
                {/* The data type over its select on a phone, where beside it the
                    select showed only "Soverin (anna@ja" (the UX sweep, 2026-10-17). */}
                <span className="w-full shrink-0 text-gray-900 sm:w-32">
                  <DataTypeLabel domain={type} />
                </span>
                <span aria-hidden="true" className="hidden text-gray-500 sm:inline">
                  →
                </span>
                <select
                  aria-label={t('start.to.row', { type: word(type) })}
                  value={destinationOf(type)}
                  onChange={(e) => onDestination(type, e.target.value)}
                  className="input min-h-[44px] w-full sm:w-auto sm:flex-1"
                >
                  {saved.length > 0 && (
                    <optgroup label={t('start.to.yours')}>
                      {saved.map((c) => {
                        const cannot = refusing.some((r) => r.account.id === c.id);
                        return (
                          <option key={c.id} value={c.id} disabled={cannot}>
                            {cannot
                              ? t('start.to.cannotTake.option', { account: accountLabel(c), type: word(type) })
                              : accountLabel(c)}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                  <optgroup label={t('start.to.new')}>
                    {destinationsFor(type).map((card) => (
                      <option key={card} value={`new:${card}`}>
                        {t('start.to.add', { provider: providerDisplayName(card, locale) })}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
              {blamed.map((card) => (
                <p key={card} className="mt-1 text-sm text-gray-600 sm:ml-36">
                  {t('start.to.doesNotTake', { provider: providerDisplayName(card, locale), type: word(type) })}
                </p>
              ))}
              {refusing.length > 0 && (
                <div className="mt-1 space-y-1 text-sm sm:ml-36" data-cannot-take={type}>
                  {refusing.map(({ account, detail }) => (
                    <div key={account.id}>
                      <p className={destinationOf(type) === account.id ? 'text-red-800' : 'text-gray-600'}>
                        {t('start.to.cannotTake', { account: accountLabel(account), type: word(type) })}
                      </p>
                      <details>
                        <summary className="cursor-pointer text-blue-700">{t('start.to.cannotTake.why')}</summary>
                        {detail !== '' && <p className="mt-1 text-gray-700">{detail}</p>}
                        <p className="mt-1 text-gray-600">{t('start.to.cannotTake.retest')}</p>
                      </details>
                    </div>
                  ))}
                  {onLeaveOut && (
                    <button
                      type="button"
                      onClick={() => onLeaveOut(type)}
                      className="min-h-[44px] px-3 py-1.5 border border-gray-300 rounded-lg text-gray-800 hover:bg-gray-50"
                    >
                      {t('start.to.leaveOut', { type: word(type) })}
                    </button>
                  )}
                </div>
              )}
              {newAccountUnder(type, destinationOf(type))}
            </li>
          );
        })}
        {exportRow && (
          // AN EXPORT'S ROW (0153 open question 5, item 2): read from a folder
          // of these files and written beside it, so only destinations whose
          // files serve byte ranges are offered (0148 D11).
          <li data-export-row="">
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-full shrink-0 text-gray-900 sm:w-32">
                <span className="inline-flex items-center gap-2">
                  <DataTypeIcon name="photos" size={20} className="shrink-0" />
                  <span>{photos}</span>
                </span>
              </span>
              <span aria-hidden="true" className="hidden text-gray-500 sm:inline">
                →
              </span>
              <select
                aria-label={exportRowName}
                value={exportRow.choice}
                onChange={(e) => exportRow.onChoice(e.target.value)}
                className="input min-h-[44px] w-full sm:w-auto sm:flex-1"
              >
                {savedForExport.length > 0 && (
                  <optgroup label={t('start.to.yours')}>
                    {savedForExport.map((c) => (
                      <option key={c.id} value={c.id}>
                        {accountLabel(c)}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label={t('start.to.new')}>
                  {exportDestinations().map((card) => (
                    <option key={card} value={`new:${card}`}>
                      {t('start.to.add', { provider: providerDisplayName(card, locale) })}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            {/* One export: where it is read from. Two: each by its name, with the folder of its own. */}
            {rowArchives.map((archive) => (
              <p key={archive} data-export-folder={archive} className="mt-1 text-sm text-gray-600 sm:ml-36">
                {rowArchives.length > 1
                  ? t('start.to.exportFolder.named', {
                      export: ARCHIVE_PROVIDER_NAMES[archive],
                      folder: exportFolderOf(archive),
                    })
                  : t('start.to.exportFolder', { folder: exportFolderOf(archive) })}
              </p>
            ))}
            {newAccountUnder(EXPORT_ROW, exportRow.choice)}
          </li>
        )}
      </ul>
      {someoneElse && types.some((type) => accounts.signed(destinationOf(type))?.forPerson === true) && (
        // Their own destination, saved for them (0174 §8.1): said once.
        <p data-theirs="" className="text-sm text-gray-700">
          {t('start.connect.byLink', { person: accounts.personName })}
        </p>
      )}
      {lands && lands.planned.length > 0 && <WhereTheCopiesLand {...lands} />}
      {alsoChanging && (
        <div>
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-gray-800">
            <input
              type="checkbox"
              checked={alsoChanging.on}
              onChange={(e) => alsoChanging.onChange(e.target.checked)}
              aria-describedby={alsoChangingHintId}
            />
            {t('start.to.alsoChanging')}
          </label>
          <Hint
            id={alsoChangingHintId}
            className="ml-6"
            text={t('start.to.alsoChanging.hint')}
            why={t('start.to.alsoChanging.why')}
          />
        </div>
      )}
    </div>
  );
};

/** What *Where the copies land* reads and writes, from the flow's own state. */
interface LandsProps {
  readonly planned: ReadonlyArray<PlannedMigration>;
  readonly titles: Readonly<Record<string, string>>;
  readonly prefixOf: (m: PlannedMigration) => string;
  readonly shared: (m: PlannedMigration) => boolean;
  readonly onPrefix: (m: PlannedMigration, folder: string) => void;
}

/**
 * WHERE THE COPIES LAND (0153 open question 5, item 4; the owner, 2026-10-04:
 * *"go with the recommendations"*). One fold per migration, *Put it in a
 * folder of its own*: closed and empty, so the copies merge into the
 * destination's own folders as before, except where another migration sends
 * the same data types to the same place. There it is open and filled in with
 * the account each comes from, and says why. It is also the way past the
 * refusal of a second migration between the same two accounts, whose remedy,
 * *a different target folder*, no screen offered.
 */
const WhereTheCopiesLand: React.FC<LandsProps> = ({ planned, titles, prefixOf, shared, onPrefix }) => {
  const { t } = useLocale();
  const headingId = React.useId();
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="text-sm font-semibold text-gray-900">
        {t('start.to.lands')}
      </h3>
      <ul className="mt-2 space-y-3">
        {planned.map((m) => {
          const key = pairKey(m);
          const folder = prefixOf(m);
          const inputId = `lands-${key}`;
          return (
            <li key={key} data-lands={key} className="rounded-lg border border-gray-200 p-3">
              <p className="text-sm text-gray-900">{titles[key] ?? ''}</p>
              {shared(m) && <p className="mt-1 text-sm text-gray-600">{t('start.to.ownFolder.shared')}</p>}
              <details open={shared(m) || folder !== ''} className="mt-1">
                <summary className="cursor-pointer text-sm text-blue-700">{t('start.to.ownFolder')}</summary>
                <div className="mt-2 flex flex-col gap-1">
                  <label htmlFor={inputId} className="text-sm font-medium text-gray-700">
                    {t('start.to.ownFolder.label')}
                  </label>
                  <input
                    id={inputId}
                    className="input min-h-[44px] max-w-md"
                    value={folder}
                    onChange={(e) => onPrefix(m, e.target.value)}
                  />
                  <p className="text-sm text-gray-600">{t('start.to.ownFolder.hint')}</p>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

const NewDestination: React.FC<{
  card: WizardTargetType;
  accounts: Accounts;
  onAdded: (connectionId: string) => void;
  /**
   * Given where the destination may be the person's own (*They do, with a
   * link*, a password destination, 0174 §8.1): the step asks whose it is.
   */
  personFor?: () => Promise<string>;
}> = ({ card, accounts, onAdded, personFor }) => {
  const { t, locale } = useLocale();
  const key = `target:${card}`;
  const initial = formDefaultsFor('target', card);
  const name = providerDisplayName(card, locale);
  const [whose, setWhose] = React.useState<'mine' | 'theirs'>('mine');
  const theirs = personFor !== undefined && whose === 'theirs';
  return (
    <section className="rounded-lg border border-gray-200 p-4">
      <h3 className="font-medium text-gray-900">
        <ProviderTile type={card} role="target" size={28} name={t('start.to.add', { provider: name })} />
      </h3>
      {personFor !== undefined && (
        // WHOSE ACCOUNT IS THE DESTINATION? (0174 §8.1). The person's own is
        // saved with its server and account and no password; they type it
        // on the link's page. The owner's, or the organisation's, is
        // connected here as always.
        <fieldset className="mt-3">
          <legend className="text-sm font-medium text-gray-900">{t('start.to.whose', { provider: name })}</legend>
          <div className="mt-1 space-y-1">
            {(['mine', 'theirs'] as const).map((w) => (
              <label key={w} className="flex min-h-[44px] cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name={`whose-${key}`}
                  checked={whose === w}
                  onChange={() => setWhose(w)}
                  className="h-4 w-4"
                />
                <span className="text-gray-900">
                  {w === 'mine' ? t('start.to.whose.mine') : t('start.to.whose.theirs', { person: accounts.personName })}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {theirs && (
        <SaveForPerson
          role="target"
          card={card}
          accounts={accounts}
          personFor={personFor}
          onSaved={(id, username) => {
            accounts.keep(key, id, username, true);
            onAdded(id);
          }}
        />
      )}
      {!theirs && (
        <AccountForm
          key={`${key}:${accounts.formKey(key)}`}
          role="target"
          type={card}
          variant="flow"
          values={accounts.values(key, initial)}
          onValues={accounts.onValues(key, initial)}
          displayName={`${accounts.personName} · ${name}`}
          onDisplayName={() => undefined}
          onAdded={(added) => {
            accounts.onAdded(key, added, accounts.values(key, initial));
            if (added.ok) onAdded(added.id);
          }}
        />
      )}
      {!theirs && accounts.failedCheck(key) !== undefined && (
        <button
          type="button"
          onClick={() => accounts.tryAgain(key)}
          className="mt-3 min-h-[44px] px-5 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700"
        >
          {t('start.connect.tryAgain')}
        </button>
      )}
    </section>
  );
};

/**
 * Screen 6: one screen, and it is the green light (T4, 0013, 0037). Each
 * migration's count with the tick for files a format would refuse, the scope
 * manifest's rows true of these sources, and one *Start*, which waits for
 * every count and every tick. Nothing copies before it; after it, the
 * person's page (T5).
 *
 * **Start when granted** (ADR-0035's amendment; the owner, 2026-10-03:
 * *"After preflight the start needs to be given at least once, the grant may
 * arrive later"*, per person). A migration that waits for its person's link
 * is not waited for once another one's count is in: *Start* starts the
 * counted ones, and the waiting one starts by itself when they connect, since
 * their move is then running (`start-when-granted.ts`). With nothing counted
 * yet, *Start* waits, as before.
 */
export const CheckStep: React.FC<{
  planned: ReadonlyArray<PlannedMigration>;
  made: Made;
  titles: Readonly<Record<string, string>>;
  /** The flow is done. `started`: whether a migration was started, and not only set up (an export's *Done*). */
  onStarted: (started: boolean) => void;
  /** Whose accounts they are, for the words that wait on them. */
  personName?: string;
  /** A migration whose account its person connects by a link, and has not yet. */
  awaitsGrant?: (m: PlannedMigration) => boolean;
  /** Each account the person's link asks for, both roles, as the last screen names them (0174 §8.1). */
  linkAsks?: ReadonlyArray<string>;
  /** Whether one of them is a Google account, for the Alpha's lines where the link is made (0176 T8). */
  linkAsksGoogle?: boolean;
  /** One line per changed address (0168 §6.2): the rule, never a count discovery could not have. */
  addressLines?: ReadonlyArray<AddressCheckLine>;
  /**
   * Writes the address step's rows (0168 §6.2), awaited before any migration
   * starts; false when a row could not be written, and then nothing starts.
   */
  beforeStart?: () => Promise<boolean>;
  /** The rows the last Start could not write, with the server's words. */
  addressFailures?: ReadonlyArray<AddressFailure>;
  /** Whether a change of the address step is not written yet: *Not now* says it is not. */
  addressesUnsaved?: boolean;
  /** Told once any migration has started, so the way back to the address step closes. */
  onAnyStarted?: () => void;
  /** Only the last 90 days were chosen, for a migration a window applies to (workplan 0170 §7.1). */
  recentOnly?: boolean;
}> = ({
  planned,
  made,
  titles,
  recentOnly = false,
  onStarted,
  personName = '',
  awaitsGrant = () => false,
  linkAsks = [],
  linkAsksGoogle = false,
  addressLines = [],
  beforeStart,
  addressFailures = [],
  addressesUnsaved = false,
  onAnyStarted,
}) => {
  const { t, locale } = useLocale();
  const queryClient = useQueryClient();
  const waitsId = React.useId();
  const [ready, setReady] = React.useState<Readonly<Record<string, boolean>>>({});
  const onReady = React.useCallback(
    (id: string, now: boolean) => setReady((prev) => (prev[id] === now ? prev : { ...prev, [id]: now })),
    [],
  );
  // What each migration's count measured, for the data ceiling (0109 T6).
  const [measured, setMeasured] = React.useState<Readonly<Record<string, number>>>({});
  const onMeasured = React.useCallback(
    (id: string, bytes: number) => setMeasured((prev) => (prev[id] === bytes ? prev : { ...prev, [id]: bytes })),
    [],
  );
  // Whose destination is known to be too small (workplan 0171 T9, D4 (a)):
  // Start then reads *Start anyway*.
  const [spaceHeld, setSpaceHeld] = React.useState<Readonly<Record<string, boolean>>>({});
  const onSpaceHolds = React.useCallback(
    (id: string, holds: boolean) => setSpaceHeld((prev) => (prev[id] === holds ? prev : { ...prev, [id]: holds })),
    [],
  );
  const [starting, setStarting] = React.useState(false);
  const [started, setStarted] = React.useState<ReadonlySet<string>>(new Set());
  const [startFailed, setStartFailed] = React.useState<Readonly<Record<string, string>>>({});
  // Whether the question at Start stands (0109 T6, the path axis): the plain
  // Start gives way to its two ways on, since the server would refuse it.
  const [askingPaths, setAskingPaths] = React.useState(false);

  const made_ = planned.flatMap((m) => {
    const one = made.migrations[pairKey(m)];
    const archive = m.sourceCard === EXPORT_CARD ? exportOf(m.provider)?.archive : undefined;
    return one?.id === undefined
      ? []
      : [
          {
            key: pairKey(m),
            id: one.id,
            notAdded: one.notAdded,
            byLink: awaitsGrant(m),
            archive,
            destination: providerName(m.targetCard, 'target', locale),
          },
        ];
  });
  const anyByLink = made_.some((m) => m.byLink) && made.personId !== undefined;
  // Whether the person's one link was used: every account on it connected
  // (ADR-0035, amended 2026-09-29). Until then each migration it serves waits.
  const [granted, setGranted] = React.useState(false);
  const waits = (m: (typeof made_)[number]) => m.byLink && anyByLink && !granted;
  // What Start starts: every migration not waiting for the link. It may go once
  // there is one, and each has its count and its tick; the waiting ones start
  // by themselves when the person connects.
  // An export's migration is not counted here and not started by Start: its
  // export is not there yet, and a start follows a count (the owner,
  // 2026-10-03). It is started on its own page once the export is in place.
  const counted = made_.filter((m) => !waits(m) && m.archive === undefined);
  const allReady = counted.length > 0 && counted.every((m) => ready[m.id] === true);
  /** Only exports were set up: nothing to start here, so the screen ends with *Done*. */
  const onlyExports = made_.length > 0 && made_.every((m) => m.archive !== undefined);

  // The manifest's rows true of a migration here, for what was ticked for it,
  // and of no other (`scopeManifestForEach`).
  const manifest = useQuery({ queryKey: ['scope-manifest'], queryFn: () => scopeManifestApi.get() });
  const scoped = manifest.data && scopeManifestForEach(manifest.data, planned);

  /**
   * Start each migration not yet started, or only those named (what fits now,
   * at the question about the paths); a refusal is said beside its own count,
   * and the rest go on.
   */
  const start = async (only?: ReadonlyArray<string>) => {
    setStarting(true);
    // The address step's rows first, and only now (0168 §6.2): a row that
    // cannot be written stops the start, so nothing is copied without it.
    if (beforeStart !== undefined && !(await beforeStart())) {
      setStarting(false);
      return;
    }
    const now = new Set(started);
    const failed: Record<string, string> = {};
    for (const m of counted) {
      if (now.has(m.id) || (only !== undefined && !only.includes(m.id))) continue;
      try {
        await mappingApi.start(m.id);
        now.add(m.id);
        await forgetMappingLifecycle(queryClient, m.id);
      } catch (error) {
        failed[m.id] = serverMessage(error);
      }
    }
    setStarted(now);
    setStartFailed(failed);
    setStarting(false);
    if (now.size > 0) onAnyStarted?.();
    if (Object.keys(failed).length === 0) onStarted(now.size > 0);
  };
  /** *Done*, where only exports were set up: it ends the flow as Start would, the address step's rows written first. */
  const done = async () => {
    setStarting(true);
    const saved = beforeStart === undefined || (await beforeStart());
    setStarting(false);
    if (saved) onStarted(false);
  };
  const addressLine = (line: AddressCheckLine): string => {
    const words = { old: line.old, new: line.new, person: line.person ?? '' };
    switch (line.said) {
      case 'becomes':
        return t('start.check.address', words);
      case 'becomesFor':
        return t('start.check.address.forPerson', words);
      case 'waitsFor':
        return t('start.check.address.waitsFor', words);
      case 'waits':
        return t('start.check.address.waits', words);
    }
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-gray-700">{t('start.check.intro')}</p>
      {/* HOW MUCH, said again where it starts (0170 §7.1), in the choice's own words. */}
      {recentOnly && (
        <p className="text-sm font-medium text-gray-900" data-recent-only>
          {t('start.what.amount.recent')}
        </p>
      )}
      {addressLines.length > 0 && (
        <ul className="space-y-1 text-sm text-gray-700 break-words" data-address-lines>
          {addressLines.map((line) => (
            <li key={line.key} data-address-line={line.said}>
              {addressLine(line)}
            </li>
          ))}
        </ul>
      )}
      {anyByLink && made.personId !== undefined && (
        <PersonAwaitingGrant
          personId={made.personId}
          personName={personName}
          mappingIds={made_.filter((m) => m.byLink).map((m) => m.id)}
          asks={linkAsks}
          asksGoogle={linkAsksGoogle}
          onGranted={setGranted}
        />
      )}
      {made_.map((m) => {
        if (m.archive !== undefined) {
          return (
            <ExportWaits
              key={m.id}
              archive={m.archive}
              title={titles[m.key] ?? ''}
              destination={m.destination}
              {...(m.notAdded === undefined ? {} : { notAdded: m.notAdded })}
            />
          );
        }
        const check = (
          <MigrationCheck
            key={m.id}
            mappingId={m.id}
            title={titles[m.key] ?? ''}
            onReady={onReady}
            onMeasured={onMeasured}
            onSpaceHolds={onSpaceHolds}
            {...(m.notAdded === undefined ? {} : { notAdded: m.notAdded })}
            {...(startFailed[m.id] === undefined ? {} : { failed: startFailed[m.id] })}
          />
        );
        return waits(m) ? (
          <div key={m.id} className="rounded-lg border border-gray-200 p-4">
            <h3 className="text-sm font-medium text-gray-700">{titles[m.key] ?? ''}</h3>
            <p className="mt-1 text-sm text-gray-600">{t('start.check.waitsForLink', { person: personName })}</p>
            {counted.length > 0 && (
              <p className="mt-1 text-sm text-gray-600">{t('start.check.startsWhenGranted', { person: personName })}</p>
            )}
          </div>
        ) : (
          check
        );
      })}
      {/* Under its heading, as on Review and start (`Confirm.tsx`). */}
      {scoped && (
        <section className="p-4 bg-white border border-gray-200 rounded-lg">
          <h3 className="font-semibold text-gray-900 mb-3">{t('confirm.whatMigrates')}</h3>
          <ScopeManifestPanel manifest={scoped} />
        </section>
      )}
      {manifest.isError && (
        <p className="text-sm text-red-600" role="alert">
          {t('confirm.manifestError')} {serverMessage(manifest.error)}
        </p>
      )}
      <LimitsBeforeStart carries={planned.flatMap((m) => m.types)} />
      {/* What a start does and does not do, before the press (workplan 0189
          T3). Not where only exports were set up: nothing starts there. */}
      {!onlyExports && <WhatStartDoes carries={planned.flatMap((m) => m.types)} />}
      {/* The data ceiling, before the press (0109 T6): what Start starts, added
          to what has moved. A note, never a block. */}
      {allReady && <CeilingAtStartNote bytes={counted.reduce((sum, m) => sum + (measured[m.id] ?? 0), 0)} />}
      {/* More at the same time than the tier runs (0109 T6, the path axis):
          move up and start everything, or start what fits now, side by side. */}
      {allReady && (
        <PathsAtStartNote
          mappingIds={counted.filter((m) => !started.has(m.id)).map((m) => m.id)}
          disabled={starting}
          onAsking={setAskingPaths}
          onStart={(only) => void start(only)}
        />
      )}
      {/* A row Start could not write (0168 §6.2): which, and why, in the
          server's words; nothing started, and Back leads to the step. */}
      {addressFailures.length > 0 && (
        <div role="alert" className="text-sm text-red-800 break-words" data-address-failures>
          {addressFailures.map((f) => (
            <p key={f.old}>
              <span className="font-medium">{t('start.address.saveFailed', { old: f.old })}</span> {f.why}
            </p>
          ))}
          <p className="mt-1">{t('start.check.address.notStarted')}</p>
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* NOT NOW (the UX sweep, 2026-10-17): the way back closed once the
            migrations were made, and Start was the only way on. They are on
            the person's page, set up and paused, whatever is pressed here. */}
        {!onlyExports && made.personId !== undefined ? (
          <div className="min-w-0 flex-1">
            <Link
              to={`/people/${made.personId}`}
              className="min-h-[44px] inline-flex items-center px-5 py-2 bg-white border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-50"
            >
              {t('start.check.notNow')}
            </Link>
            {/* Not where *start.check.later*, beside Start, already says it. */}
            {(allReady || !anyByLink) && (
              <p className="mt-1 max-w-xs text-sm text-gray-600">
                {t('start.check.notNow.line', { person: personName })}
              </p>
            )}
            {/* Not now writes none of the address step's rows: Start does. */}
            {addressesUnsaved && (
              <p className="mt-1 max-w-xs text-sm text-gray-600">{t('start.check.notNow.addresses')}</p>
            )}
          </div>
        ) : (
          <span />
        )}
        {/* At the right, also on its own line where a phone wraps the row. */}
        <div className="ml-auto flex flex-col items-end">
          {onlyExports ? (
            <button
              type="button"
              onClick={() => void done()}
              disabled={starting}
              className="min-h-[44px] px-6 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {t('start.check.done')}
            </button>
          ) : (
            <>
              {!askingPaths && (
                <button
                  type="button"
                  onClick={() => void start()}
                  disabled={starting || !allReady}
                  aria-describedby={allReady ? undefined : waitsId}
                  className="min-h-[44px] px-6 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {starting
                    ? t('confirm.starting')
                    : t(
                        counted.some((m) => !started.has(m.id) && spaceHeld[m.id] === true)
                          ? 'start.check.space.startAnyway'
                          : 'start.check.start',
                      )}
                </button>
              )}
              {!allReady && (
                <p id={waitsId} className="mt-2 text-sm text-gray-600">
                  {t(counted.length === 0 ? 'start.check.waitsForACount' : 'start.check.waits', { person: personName })}
                </p>
              )}
              {!allReady && anyByLink && (
                <p className="mt-1 text-sm text-gray-600">{t('start.check.later', { person: personName })}</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * AN EXPORT'S MIGRATION ON THE CHECK SCREEN (0153 open question 5, item 2):
 * set up, and waiting for its export, with the three things to do: ask for
 * it, put the download in the folder, and start it on its own page, where it
 * is counted first. *Start* leaves it, because there is nothing to count until
 * the export is there.
 */
const ExportWaits: React.FC<{
  archive: ArchiveProvider;
  title: string;
  /** The destination's name, whose files the export goes in. */
  destination: string;
  notAdded?: string;
}> = ({ archive, title, destination, notAdded }) => {
  const { t } = useLocale();
  // In the words of whose export it is (workplan 0189, small finding s).
  const says = EXPORT_WAITS[archive];
  return (
    <div data-export-waits={archive} className="rounded-lg border border-gray-200 p-4">
      {notAdded !== undefined && (
        <div role="alert" className="mb-3 text-sm text-amber-900">
          <p>
            <span className="font-medium">{t('people.notAdded')}</span> {notAdded}
          </p>
          <p className="mt-1">{t('people.notAdded.where')}</p>
        </div>
      )}
      <h3 className="text-sm font-medium text-gray-900">{title}</h3>
      <p className="mt-1 text-sm text-gray-700">{t(says.waits)}</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-gray-700">
        <li>
          {t(says.ask)}{' '}
          <a
            href={ARCHIVE_PROVIDER_ORIGINS[archive]}
            target="_blank"
            rel="noreferrer"
            className="text-blue-700 underline hover:no-underline"
          >
            {ARCHIVE_PROVIDER_NAMES[archive]}
          </a>
        </li>
        <li>{t(says.put, { folder: exportFolderOf(archive), destination })}</li>
        <li>{t('start.check.export.start')}</li>
      </ol>
      <p className="mt-2 text-sm">
        <Link to={says.guideAt} className="text-blue-700 hover:underline">
          {t(says.guide)} →
        </Link>
      </p>
    </div>
  );
};

/**
 * The person's ONE link (ADR-0035, amended 2026-09-29; 0153 T5 (b)): until it
 * is used, which is when every account on it is connected, the link to make
 * and send, and Start waits. Asked for again every ten seconds, so the counts
 * appear once they have connected. It replaces a link per migration: one
 * Google account read by two migrations is signed in to once.
 *
 * Only a link used AFTER this screen first read them counts. A person chosen
 * from the list may have used a link before these migrations were theirs, and
 * that link granted none of them; one used since was spent only once every
 * account of theirs was granted, these migrations' included.
 *
 * THE ONE LINK (workplan 0176 T4) is never used up: it stays the person's
 * page. So the screen also reads which of their migrations still wait for
 * them, and goes on once none of the migrations it set up does. A read that
 * failed says nothing, and the screen waits.
 */
const PersonAwaitingGrant: React.FC<{
  personId: string;
  personName: string;
  /** The migrations this screen set up that wait for the person's link. */
  mappingIds: ReadonlyArray<string>;
  /** Each account the link asks for, both roles (0174 §8.1); none named where the flow does not know. */
  asks?: ReadonlyArray<string>;
  /** Whether it asks a Google account, for the Alpha's lines where the link is made (0176 T8). */
  asksGoogle?: boolean;
  onGranted: (granted: boolean) => void;
}> = ({ personId, personName, mappingIds, asks = [], asksGoogle = false, onGranted }) => {
  const { t } = useLocale();
  const { list } = useFormatters();
  // How their pages speak to them, as chosen before (0176 T7): from the list
  // this flow already read, so nothing more is asked of the server.
  const people = useQuery({ queryKey: ['people'], queryFn: fetchPeople });
  const personVoice = people.data?.people.find((p) => p.id === personId)?.voice ?? null;
  const links = useQuery({
    queryKey: ['person-links', personId],
    queryFn: () => personLinkApi.list(personId),
    refetchInterval: 10_000,
    retry: false,
  });
  // Which of their migrations still wait for them. Under the links' own key,
  // so making a link reads it again with the list.
  const awaiting = useQuery({
    queryKey: ['person-links', personId, 'awaiting'],
    queryFn: () => personLinkApi.awaiting(personId),
    refetchInterval: 10_000,
    retry: false,
  });
  const usedBefore = React.useRef<ReadonlySet<string> | null>(null);
  if (links.data !== undefined && usedBefore.current === null) {
    usedBefore.current = new Set(links.data.filter((l) => l.state === 'used').map((l) => l.id));
  }
  const usedSince =
    links.data?.some((l) => l.purpose === 'grant' && l.state === 'used' && !usedBefore.current?.has(l.id)) ?? false;
  const noneWaits =
    awaiting.data !== undefined && !mappingIds.some((id) => awaiting.data.some((a) => a.mappingId === id));
  const granted = usedSince || noneWaits;
  React.useEffect(() => onGranted(granted), [granted, onGranted]);
  if (granted) return null;
  return (
    <div className="rounded-lg border border-gray-200 p-4">
      <p className="text-sm text-gray-900">{t('start.check.waitsFor', { person: personName })}</p>
      {asks.length > 0 && (
        <p data-link-asks={asks.length} className="mt-1 text-sm text-gray-900">
          {asks.length === 1
            ? t('start.check.linkAsks.one', { person: personName, accounts: list(asks) })
            : t('start.check.linkAsks.many', { person: personName, n: asks.length, accounts: list(asks) })}
        </p>
      )}
      <PersonGrantLinkSection
        personId={personId}
        personName={personName}
        links={links.data}
        loadFailed={links.isError}
        asksGoogle={asksGoogle}
        personVoice={personVoice}
      />
    </div>
  );
};

/** One migration's part of the green light: its count, and whether Start may go. */
const MigrationCheck: React.FC<{
  mappingId: string;
  title: string;
  notAdded?: string;
  failed?: string;
  onReady: (mappingId: string, ready: boolean) => void;
  onMeasured?: (mappingId: string, bytes: number) => void;
  /** Whether its destination is known to be too small (workplan 0171 T9). */
  onSpaceHolds?: (mappingId: string, holds: boolean) => void;
}> = ({ mappingId, title, notAdded, failed, onReady, onMeasured, onSpaceHolds }) => {
  const { t } = useLocale();
  const count = useMigrationCount(mappingId);
  const [acked, setAcked] = React.useState(false);
  const ready = !count.stillCounting && (!needsAcknowledgement(count.domains) || acked);
  React.useEffect(() => onReady(mappingId, ready), [mappingId, ready, onReady]);
  const bytes = measuredBytes(count.domains);
  React.useEffect(() => onMeasured?.(mappingId, bytes), [mappingId, bytes, onMeasured]);
  return (
    <div className="rounded-lg border border-gray-200 p-4">
      {notAdded !== undefined && (
        <div role="alert" className="mb-3 text-sm text-amber-900">
          <p>
            <span className="font-medium">{t('people.notAdded')}</span> {notAdded}
          </p>
          <p className="mt-1">{t('people.notAdded.where')}</p>
        </div>
      )}
      <MigrationCountSection
        mappingId={mappingId}
        count={count}
        acked={acked}
        onAcked={setAcked}
        heading={title}
        ackId={`start-ack-${mappingId}`}
      />
      {/* Free space at the destination, once the count (the need) is in. */}
      <DestinationSpaceLines mappingId={mappingId} enabled={!count.stillCounting} counted={count.domains} onHolds={onSpaceHolds} />
      {count.countUnfinished && (
        <p className="mt-2 text-sm text-amber-700" role="note">
          {t('confirm.countUnfinished')}
        </p>
      )}
      {failed !== undefined && (
        <p className="mt-2 text-sm text-red-600" role="alert">
          {t('confirm.startError')} {failed}
        </p>
      )}
    </div>
  );
};

export default StartMigration;
