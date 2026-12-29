// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE ACCOUNT, ADDED AND TESTED (workplan 0153 T4; moved from the Accounts
 * page's *Add an account*, where it was written and where its tests live).
 *
 * For a card already chosen, on either side, this draws what the card asks
 * for and saves the account:
 *
 * - the fields the shared descriptor names (`credentialFieldsFor`), with a
 *   named provider's published servers already in the boxes (0106);
 * - the provider's consent, where the card's token comes from one (0114,
 *   `useProviderConsent`), which saves and tests the account in one go when
 *   it lands;
 * - *Add and test*, which saves the account and runs the probe a sync pass
 *   would run, and the probe's answer in the provider's own words.
 *
 * TWO DOORS, ONE FORM. The Accounts page draws it under its role switch and
 * provider chooser; *Start a migration* draws it on its connect and
 * destination screens, once a person has said which provider and what moves
 * (0153 T4). So both ask for the same fields, in the same words, with the
 * same consent — the drift two copies would grow is 0077's lesson.
 *
 * AS THE FLOW DRAWS IT (`variant="flow"`, 0153 T7). A family's form: the
 * door names the account, so there is no name box; the consent asks for the
 * faces the door already asked about (`domains`), with no ticks of its own;
 * the buttons are primary, at least 44 pixels tall, and the check is *Check
 * the sign-in* (T7 (a)). A named provider's published servers fold under
 * *Server settings*, which opens by itself when the check fails on a server
 * (T7 (b)); a Nextcloud is asked for by its address, and its DAV root is
 * derived and folded with them (T7 (c)); and the company fields wait behind
 * *Is this a company account with an administrator?* (T7 (d)), which splits
 * the fields and never hides them.
 *
 * ONE WAY IN FIRST, THE OTHERS UNDER IT (the owner, 2026-09-29: the default
 * is an address and *Connect with Google*; an app password is the
 * alternative; one's own client the smallest group). Where a card has a
 * consent, the flow draws the address, then the consent's button, and under
 * it, each in its own fold: an app password instead (Gmail's), one's own
 * client where the deployment carries one, the company question, and more
 * options. *Check the sign-in* shows only once one of those ways is in use,
 * so each way has one button. A fold that already holds a value opens by
 * itself.
 *
 * WHAT IS TYPED BELONGS TO THE DOOR. The values and the name are the caller's
 * state: the Accounts page keeps them through a Cancel, and the flow keeps
 * them while a person goes back and forth between its screens. What the form
 * keeps itself — the probe's answer, whether the row now exists, the consent
 * — begins afresh each time the form is drawn, so an old answer is never
 * shown (and announced) as a new one (0145 T4).
 */

import React from 'react';
import { Link } from 'react-router';
import {
  choiceDefaults,
  credentialFieldRequired,
  APP_PASSWORD_HINT,
  credentialFieldsFor,
  fieldsAsked,
  followedField,
  providerDefaultsFor,
  providerDefaultsProvenance,
  type CredentialField,
  type DiscoveryDomain,
  providerDisplayName,
} from '@openmig/shared';
import { ChoiceField } from './ChoiceField.tsx';
import { CredentialInput } from './CredentialInput.tsx';
import { ExperimentalTag, wholeDomainOptionIsExperimental } from './ExperimentalTag.tsx';
import { Hint, whyKeyOf } from './Hint.tsx';
import { ProviderConsentPanel, landsInView, useProviderConsent, withoutToken } from './ProviderConsent.tsx';
import { PasswordNotice } from './PasswordNotice.tsx';
import { isSelfHost } from '../services/edition.ts';
import { connectionsApi, type TestConnectionResult } from '../services/mapping-service.ts';
import {
  inUseMigrations,
  invalidCredentialFields,
  missingCredentialFields,
  serverMessage,
  tooManyTests,
  testsUnderWay,
} from '../services/api.ts';
import { conditionsRefusal } from '../services/acceptance.ts';
import { useT, useLocale, type StringKey } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';
import { optionName } from '../i18n/option-name.ts';
import { measuredText, probeText, qualificationEvidence, qualificationText, signInText, tlsText } from '../i18n/probe-text.ts';
import { GuideLink } from './GuideLink.tsx';
import { nextcloudAddress, nextcloudDavUrl } from '../services/start-plan.ts';
import { cardGuideHref } from './front-door-cards.ts';

/** The fields a company path asks for (T7 (d)): an organisation's own registration, or Google's domain-wide key. */
const COMPANY_FIELDS: ReadonlySet<string> = new Set(['serviceAccountKey', 'tenantId']);

/** The folder a migration starts from: asked by the flow per migration, never on its account form. */
const FOLDER_KEYS: ReadonlySet<string> = new Set(['rootFolderId', 'rootPath']);

/**
 * The cards that ARE a company's own app (0153 open question 5): Microsoft's
 * mail with application permissions, through Graph or IMAP. Chosen behind the
 * company question already, so their fields are shown, not asked about again.
 */
const ORGANISATION_APP_CARDS: ReadonlySet<string> = new Set(['graph', 'oauth2']);

/** A check that failed on the server rather than on the sign-in: *Server settings* opens by itself (T7 (b)). */
const SERVER_OUTCOMES: ReadonlySet<string> = new Set(['unreachable', 'insideOurNetwork', 'timedOut', 'targetStatus']);

/**
 * A refusal in the reader's own language wherever we authored it (0071).
 *
 * A provider's words render verbatim — that is the whole value of a probe
 * result, and translating it would put a layer between the operator and the
 * console they must paste it into. But `missing_fields` is OUR refusal about
 * OUR form, and it arrived as English prose naming storage keys: the owner met
 * `Still needed: clientId.` in a Dutch UI, beside a form whose matching input
 * is labelled *App-sleutel*. The keys are the handle; the labels already exist
 * (the descriptor reuses the wizard's own i18n keys), so this renders the same
 * sentence the wizard's blocked-Next line renders.
 */
export const useRefusalText = (fields: ReadonlyArray<{ key: string; labelKey: string }>) => {
  const t = useT();
  return (err: unknown): string => {
    const label = (key: string) => {
      const field = fields.find((f) => f.key === key);
      // An unknown key is shown as itself rather than swallowed: a descriptor
      // and a route that disagree is a bug worth seeing.
      return field ? t(field.labelKey as StringKey) : key;
    };

    const missing = missingCredentialFields(err);
    if (missing) return `${t('account.missing.lead')} ${missing.map(label).join(', ')}`;

    // Filled in, but the wrong shape — a different sentence from "still
    // needed", and no longer a raw zod path in English (0072).
    const invalid = invalidCredentialFields(err);
    if (invalid) {
      return `${t('connections.invalidValues.lead')} ${invalid.map(label).join(', ')}`;
    }
    const inUse = inUseMigrations(err);
    if (inUse) {
      // The names are the server's, the frame is ours (0068 T4's three
      // questions, in the reader's language and two lines rather than five).
      // A nameless migration still gets a Dutch sentence — dropping back to
      // the server's English for it was the 0072 regression.
      const named =
        inUse.names.length > 0
          ? inUse.names.map((n) => `“${n}”`).join(', ')
          : t('connections.inUse.unnamed');
      return `${t('connections.inUse.lead')} ${named}. ${t('connections.inUse.reason')}`;
    }
    // The limit on tests (0136 T3): ours, so in the reader's language.
    if (tooManyTests(err)) return t('probe.tooManyTests');
    if (testsUnderWay(err)) return t('probe.testsUnderWay');
    // The texts not accepted yet (0139 T3): ours too. The screen comes up at
    // the same time (`AcceptanceGate`); this is what the form says after.
    const conditions = conditionsRefusal(err, t);
    if (conditions) return conditions;
    return serverMessage(err);
  };
};

/**
 * The example value for a field, from the descriptor (workplan 0077).
 *
 * The wizard has always shown these; the Accounts page never did, so somebody
 * adding a Dropbox connection there was asked for an "App key" with no
 * indication of what one looks like — while the same field two screens away
 * showed a shape. Since 0075 the examples live on the descriptor, so every
 * door can read them instead of one door owning them.
 */
export const usePlaceholderFor = () => {
  const t = useT();
  return (field: CredentialField): string | undefined =>
    field.placeholder ?? (field.placeholderKey ? t(field.placeholderKey as StringKey) : undefined);
};

export interface AccountFormProps {
  readonly role: 'source' | 'target';
  /** The card, already chosen: its id in `credentialFieldsFor`. */
  readonly type: string;
  /** What is typed, held by the door (see the header). */
  readonly values: Record<string, string>;
  readonly onValues: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  /** The name the account is saved under. */
  readonly displayName: string;
  readonly onDisplayName: (name: string) => void;
  /** Once the account's row exists, with the probe's answer: it is saved even when that says no. */
  readonly onAdded: (added: TestConnectionResult & { id: string }) => void;
  /** The second button, and what it does. Left out, there is none. */
  readonly onCancel?: () => void;
  /**
   * The faces an account's consent asks for, where the door already asked
   * (0153 T4, T1 (c)). Given, the form draws no ticks of its own.
   */
  readonly domains?: ReadonlyArray<DiscoveryDomain>;
  /** How the form is drawn: the Accounts page's, or *Start a migration*'s (see the header). */
  readonly variant?: 'accounts' | 'flow';
  /**
   * The answer to *Is this a company account with an administrator?*, where
   * the door asked it already (*What moves?*, under Microsoft's mail): the
   * form does not ask again (the UX sweep, 2026-10-17). Yes shows the company
   * fields; No folds them under *More options*, where they can still be
   * reached (0068 T3: the question splits the fields and never hides them).
   * Left out, the form asks, as on the Accounts page.
   */
  readonly companyAnswer?: boolean;
  /**
   * The boxes the door fills in from elsewhere, by their keys, and so does not
   * draw here (workplan 0189 T11, F6): a later Google card's address, which
   * is the first card's. Their values still arrive in `values`, and are sent
   * and compared like any other. The door draws what says so.
   */
  readonly carried?: ReadonlyArray<string> | undefined;
  /** The lines about the consent's button stand elsewhere, under this id (`ProviderConsentPanel`'s `linesAt`). */
  readonly consentLinesAt?: string | undefined;
}

/**
 * A box a person types a password into: a password, a mailbox's own, an app
 * password. Not a token, a key or a client secret, which nobody keeps in their
 * head and the notice does not speak of.
 */
const isAPassword = (field: CredentialField): boolean => field.secret === true && /password/i.test(field.key);

export const AccountForm: React.FC<AccountFormProps> = ({
  role,
  type,
  values,
  onValues: setValues,
  displayName,
  onDisplayName: setDisplayName,
  onAdded,
  onCancel,
  domains,
  variant = 'accounts',
  companyAnswer,
  carried,
  consentLinesAt,
}) => {
  const { t, locale } = useLocale();
  const flow = variant === 'flow';
  /** Prefix for the chosen option's line, which its select points at. */
  const chosenIdBase = React.useId();
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<TestConnectionResult | null>(null);
  /**
   * ONE ROW PER FORM (2026-09-06). A consent that lands saves and tests in
   * one go, and the form stays open so the person can read the verdict —
   * with the Add button live beneath it. The owner's first green Test showed
   * exactly that screen; a second press would have stored a second
   * connection with the same grant. Once a row exists the button says so and
   * does nothing; the way onward is Close.
   */
  const [added, setAdded] = React.useState(false);
  /**
   * THE ACCOUNT THIS FORM SAVED, AND WHETHER ITS SIGN-IN WORKS (workplan 0189
   * T12, F10). A test that is refused saves the account all the same (the
   * owner's decision of August, plan 0068). The button then said *Added*,
   * greyed out, under a sentence that says *test again*, and nothing on the
   * screen could. So the button stays alive as *Test again*, and every press
   * after the first goes to the account that is saved. One row per form still
   * holds:
   *
   *  - Nothing changed in the form: the saved account is tested again.
   *  - Something changed, on a kind that signs in at its provider: the new
   *    sign-in replaces the saved one, in place. Taking the row away would
   *    withdraw at the provider the sign-in that was just given. A second
   *    sign-in that lands goes the same way: it was stored as a second row.
   *  - Something changed, on any other kind: the row that never worked goes,
   *    and the account is added anew. The door that replaces a sign-in keeps
   *    the server it was saved with, and a mistyped server is what is mended.
   *
   * `sent` is what was saved, as it was sent, to tell which of the three it is.
   */
  const [saved, setSaved] = React.useState<{ id: string; works: boolean; sent: string } | null>(null);

  const declared = credentialFieldsFor(role, type);
  /**
   * What the form holds: what was typed, over this edition's default for every
   * choice that has one (0148 T9 — the archive's `where`). It is also what is
   * posted, so an untouched choice is sent as the answer the screen shows.
   */
  const answers: Record<string, string> = { ...choiceDefaults(declared, isSelfHost()), ...values };
  // A field's label, hint and example can follow another answer: the archive's
  // path names a folder of the destination's files, or a path on a disk.
  // And a field asked only while another answer stands (0171 T2: Apple's
  // part count) is left out otherwise, from the screen and from the post.
  const fields = fieldsAsked(declared, answers).map((field) => followedField(field, answers));
  /** What is posted: the answers, less any typed into a field no longer asked. */
  const posted: Record<string, string> = Object.fromEntries(
    Object.entries(answers).filter(
      ([key]) => !declared.some((f) => f.key === key) || fields.some((f) => f.key === key),
    ),
  );
  /** Whose published settings sit in the boxes, when a named provider's do. */
  const provenance = providerDefaultsProvenance(role, type);
  const refusalText = useRefusalText(fields);
  const placeholderFor = usePlaceholderFor();
  // WHOSE CONSENT mints this kind's token, whether the deployment carries the
  // application, which faces to ask for, and the round trip itself — all of it
  // lives in one place every door imports, because Replace credentials
  // needed exactly this and had none of it (`components/ProviderConsent.tsx`).
  const consent = useProviderConsent({
    role,
    type,
    fields,
    values,
    onToken: (filled) => setValues((v) => ({ ...v, ...filled })),
    onForget: (token) => setValues(withoutToken(token)),
    refusalText,
    ...(domains === undefined ? {} : { fixedDomains: domains }),
  });
  const deploymentClient = consent.deploymentClient;
  const clientIdTyped = (values.clientId ?? '').trim() !== '';
  const clientSecretTyped = (values.clientSecret ?? '').trim() !== '';
  // THE PAIR FOLDS AWAY where the deployment carries the application (owner
  // remark 2026-09-02): a person grants Ownpace's own, and "use your own" is
  // the exception. The pair is the descriptor's to name — an id `pairedWith`
  // its secret. Box's id is required, unpaired, and stays in plain view.
  const folded =
    deploymentClient && fields.some((f) => f.key === 'clientId' && f.pairedWith === 'clientSecret');
  const pairedSecret = folded ? fields.find((f) => f.key === 'clientSecret') : undefined;
  // AND THE TOKEN FOLDS WITH THEM (owner remark, after the first round trip):
  // on the consent path the token arrives from the provider and is never
  // typed, so a box with an asterisk above the fold asked for what the button
  // below supplies. Inside the fold it is the manual alternative it always was.
  const pairedToken = folded ? fields.find((f) => f.key === 'refreshToken') : undefined;
  const ps = consent.words;

  // WHERE EACH FIELD GOES, as the flow draws the form (the header). On the
  // Accounts page every field is drawn in the descriptor's order, as before.
  /** A named provider's published servers, and the DAV root, fold under *Server settings* (T7 (b), (c)). */
  const serverKeys: ReadonlySet<string> = flow
    ? new Set([...Object.keys(providerDefaultsFor(role, type)), 'url'])
    : new Set();
  const organisationApp = ORGANISATION_APP_CARDS.has(type);
  // Asked here only where the door has not asked it already: in the flow, and
  // on the Accounts page, which showed Google's domain-wide key, marked
  // experimental, to anybody adding a Google account (the owner, 2026-12-22).
  const companyFields =
    !organisationApp && companyAnswer === undefined ? fields.filter((f) => COMPANY_FIELDS.has(f.key)) : [];
  const [company, setCompany] = React.useState(() =>
    companyFields.some((f) => (values[f.key] ?? '').trim() !== ''),
  );
  const [serverOpen, setServerOpen] = React.useState(false);
  /** Where a manual way in is already in use, its fold starts open. */
  const typedAny = (keys: ReadonlyArray<string>) => keys.some((k) => (values[k] ?? '').trim() !== '');
  const manualKeys = ['appPassword', 'refreshToken', 'serviceAccountKey'];
  /** Where the account is kept, as typed, for a Nextcloud (T7 (c)); its DAV root is derived from it. */
  const [address, setAddress] = React.useState(() => nextcloudAddress(values.url ?? ''));
  const addressId = React.useId();
  /** The card's own section of its guide (`front-door-cards.ts`), where it has one. */
  const guideHref = cardGuideHref(role, type);
  const placement = (
    field: CredentialField,
  ): 'server' | 'company' | 'more' | 'alternative' | 'migration' | 'carried' | 'shown' => {
    // Filled in by the door from elsewhere, and drawn nowhere here (`carried`).
    if (carried?.includes(field.key)) return 'carried';
    // An organisation's own fields wait behind the company question on every
    // door, the Accounts page's included.
    if (COMPANY_FIELDS.has(field.key) && !organisationApp) {
      return companyAnswer === undefined ? 'company' : companyAnswer ? 'shown' : 'more';
    }
    if (!flow) return 'shown';
    if (serverKeys.has(field.key)) return 'server';
    // Gmail's app password: a way in of its own, under the consent's button.
    if (field.key === 'appPassword') return 'alternative';
    // Where in the account a migration starts (a folder, a path) is the
    // migration's, asked once the account is connected, under *Only one
    // folder* (0153 open question 5, item 4). The flow's form does not draw it.
    if (FOLDER_KEYS.has(field.key)) return 'migration';
    // Any other choice of the migration's own, which a family seldom needs.
    if (field.perMapping && !field.required) return 'more';
    return 'shown';
  };

  /**
   * THE NAME IS THE PERSON'S TO GIVE, NOT TO OWE (the owner, 2026-12-24). Its
   * box carries no asterisk, and the button stayed dead until it was filled:
   * a form that said *optional* and meant *required*, which nobody met while
   * the box still held the name of the account added before. Left empty, an
   * account is named as a sign-in that lands already names it: after its
   * address, or after its provider where it has none. The box shows that name
   * in grey until something is typed.
   */
  const nameWhenNoneTyped = (values.username ?? '').trim() || providerDisplayName(type, locale);
  const submit = async (name: string = displayName.trim() || nameWhenNoneTyped) => {
    setBusy(true);
    setResult(null);
    consent.checked();
    try {
      const sent = JSON.stringify(posted);
      /** What the row holds once this press is answered: what was sent, unless the door kept what it had. */
      let stored = sent;
      let answer: TestConnectionResult & { id: string };
      if (saved === null) {
        answer = await connectionsApi.add({ role, type, displayName: name, values: posted });
      } else if (saved.sent === sent) {
        answer = { ...(await connectionsApi.test(saved.id)), id: saved.id };
      } else if (consent.isGrantKind) {
        const replaced = await connectionsApi.rotate(saved.id, posted);
        answer = { ...replaced, id: saved.id };
        // A sign-in that the test refuses is not stored: the row keeps what it had.
        if (!replaced.rotated) stored = saved.sent;
      } else {
        await connectionsApi.remove(saved.id);
        // Gone. Should the add fail now, the form is one that has saved nothing.
        setSaved(null);
        setAdded(false);
        answer = await connectionsApi.add({ role, type, displayName: name, values: posted });
      }
      setSaved({ id: answer.id, works: answer.ok, sent: stored });
      setResult(answer);
      if (!answer.ok && answer.outcome && SERVER_OUTCOMES.has(answer.outcome.code)) setServerOpen(true);
      // Added either way — a credential that does not work YET is still worth
      // keeping while somebody chases an administrator.
      setAdded(true);
      onAdded(answer);
    } catch (err) {
      setResult({ ok: false, reason: refusalText(err) });
      // A server field the door refused as missing or malformed is in the fold.
      const named = [...(missingCredentialFields(err) ?? []), ...(invalidCredentialFields(err) ?? [])];
      if (named.some((key) => serverKeys.has(key))) setServerOpen(true);
    } finally {
      setBusy(false);
      // It is done, so the line that says it is being saved and tested goes
      // (workplan 0189 T11): it stayed, above a result that said how it went.
      consent.settled();
    }
  };

  /**
   * WHERE THE RESULT STANDS (workplan 0189 T11, F9): by the button that was
   * pressed. A sign-in that landed is stored and tested with no press of the
   * form's own button, so its result stands under the provider's button, where
   * the line that said it landed stood. On a phone it was 470 pixels further
   * down, out of sight.
   */
  const [resultUnderConnect, setResultUnderConnect] = React.useState(false);
  /** The form's own button was pressed: from then on its result has a line that is said (below). */
  const [ownPress, setOwnPress] = React.useState(false);

  /**
   * ONE GO (owner remark 2026-09-02): a consent that lands saves and tests
   * the connection at once — the grant is the person's word, and pressing
   * Add after it was a second word for the same thing. The name defaults to
   * the address when none was typed, the way the wizard names what it saves.
   * A counter, not the 'received' flag, so a second consent submits again.
   * A sign-in nobody can vouch for is not saved by landing (2026-12-23): the
   * person reads whose it is and presses the button, which has its name.
   */
  const submitRef = React.useRef<(name?: string) => Promise<void>>(async () => {});
  submitRef.current = submit;
  React.useEffect(() => {
    if (consent.landed === 0) return;
    const name = displayName.trim() || nameWhenNoneTyped;
    if (!displayName.trim()) setDisplayName(name);
    if (consent.toCheck === null) {
      setResultUnderConnect(true);
      void submitRef.current(name);
    }
    // The values of THIS render carry the token the handler just set; the
    // name is read the same way. Re-running on their later changes would
    // submit again for a keystroke, which is why only the landing counts.
  }, [consent.landed]);

  /**
   * THE ASTERISK TELLS THE TRUTH ON AN APPLIANCE TOO (2026-09-07). A client
   * pair is `required: false` because the DEPLOYMENT may carry one; where it
   * does not, the same two fields are the only way forward. Asking the
   * descriptor alone marked them optional at the one moment they were
   * mandatory. The shared rule knows the difference — and the wizard, which
   * learned this first for Google, now asks the same one.
   */
  const requiredHere = (field: CredentialField): boolean =>
    credentialFieldRequired(field, {
      deploymentClient: Boolean(deploymentClient),
      halfPairTyped: clientIdTyped !== clientSecretTyped,
      sideStepped: (values.serviceAccountKey ?? '').trim() !== '',
    });

  /** A box's id, so that its label names it without wrapping it. */
  const boxId = (field: CredentialField): string => `${chosenIdBase}-box-${field.key}`;

  /** The chosen option's own line key, where it has one (0148 T3, D7). */
  const chosenHintKey = (field: CredentialField): string | undefined =>
    field.options?.find((o) => o.value === (values[field.key] ?? ''))?.hintKey;

  /** One labelled box, or a choice with an answer already marked (0148 T9). */
  const labelledBox = (field: CredentialField) =>
    field.defaultValue ? (
      // A choice with an answer already marked (0148 T9): radio buttons, the
      // way the wizard draws it, from the one component both doors use.
      <ChoiceField
        className="text-sm sm:col-span-2"
        field={field}
        name={`add-${field.key}`}
        value={values[field.key]}
        onChange={(v) => setValues((prev) => ({ ...prev, [field.key]: v }))}
      />
    ) : (
    // The label is tied to its box by id and does not wrap it (workplan 0189
    // T11): a password has *Show* beside it, and a button inside a label
    // would be read as part of the box's name.
    <div className={`text-sm ${field.multiline ? 'sm:col-span-2' : ''}`}>
      <label htmlFor={boxId(field)} className="block text-gray-700 mb-1">
        {t(field.labelKey as StringKey)}
        {role === 'source' && wholeDomainOptionIsExperimental(field.key) && <ExperimentalTag />}
        {requiredHere(field) && <span className="text-red-600"> *</span>}
      </label>
      {field.multiline ? (
        <textarea
          id={boxId(field)}
          // A pasted key file is no prose either: no capital, no correcting.
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-required={requiredHere(field) ? true : undefined}
          className="input w-full font-mono text-xs"
          rows={4}
          placeholder={placeholderFor(field)}
          value={values[field.key] ?? ''}
          onChange={(e) => setValues((v) => ({ ...v, [field.key]: e.target.value }))}
        />
      ) : field.options ? (
        // A CLOSED LIST IS A CHOICE, not a box to spell an id into (0116 T1's
        // `options`, first rendered here after E2E (managed) #154 found the
        // kind could be offered and not added). Which export an archive is
        // selects the reader, and a misspelt `google-takeout` is not refused
        // — the wrong reader finds none of its landmarks and reports nothing.
        <select
          id={boxId(field)}
          className="input w-full"
          aria-required={requiredHere(field) ? true : undefined}
          aria-describedby={chosenHintKey(field) ? `${chosenIdBase}-${field.key}` : undefined}
          value={values[field.key] ?? ''}
          onChange={(e) => setValues((v) => ({ ...v, [field.key]: e.target.value }))}
        >
          <option value="">—</option>
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {optionName(t, option)}
            </option>
          ))}
        </select>
      ) : (
        // The one box every form draws for an account's details (workplan
        // 0189 T11): the keyboard that fits, no capital and no correcting,
        // never marked as a new password, and *Show* beside a password.
        <CredentialInput
          id={boxId(field)}
          field={field}
          value={values[field.key] ?? ''}
          onChange={(typed) => setValues((v) => ({ ...v, [field.key]: typed }))}
          words={{ show: t('account.secret.show'), hide: t('account.secret.hide') }}
          placeholder={placeholderFor(field)}
          required={requiredHere(field)}
        />
      )}
    </div>
    );

  /**
   * One labelled box; where it goes is the map below's decision. Under it, the
   * field's own line and its why in a fold, where the descriptor names one
   * (0118 T1): the wizard drew them, and since it retired (0153 D5) this is
   * the form both doors draw, so it draws them here. The service-account key
   * keeps its amber: it is the one line to read before pasting. Google's
   * whole-domain option, not yet run against a real Workspace (0131 T2),
   * carries the tag in its label and its why in the same fold. The line sits
   * outside the `<label>`, so its words are not read as part of the box's name
   * and pressing the fold does not focus the box.
   */
  const fieldBox = (field: CredentialField) => {
    const experimental = role === 'source' && wholeDomainOptionIsExperimental(field.key);
    if (!field.hintKey && !experimental) return labelledBox(field);
    const whyKey = field.hintKey ? whyKeyOf(field.hintKey) : undefined;
    const why = [whyKey ? t(whyKey) : '', experimental ? t('frontDoor.experimental.wholeDomain.why') : '']
      .filter((w) => w !== '')
      .join(' ');
    return (
      <div className={`text-sm ${field.multiline || field.defaultValue ? 'sm:col-span-2' : ''}`}>
        {labelledBox(field)}
        <Hint
          className="mt-1"
          {...(field.hintKey ? { text: t(field.hintKey as StringKey) } : {})}
          {...(why !== '' ? { why } : {})}
          tone={field.key === 'serviceAccountKey' ? 'caution' : 'muted'}
        />
      </div>
    );
  };

  /**
   * The chosen option's own line, under its field (0148 T3, D7): an export no
   * reader opens yet says so before anybody asks Apple for a week's wait. A
   * sibling of the label rather than inside it, so it is not read out as part
   * of the field's name.
   */
  const chosenLine = (field: CredentialField) => {
    const key = chosenHintKey(field);
    // It appears on a choice, so it is a status a screen reader announces,
    // and the select's description while it stands.
    // Its why, where it has one, in the fold (0171 T2: Apple's Advanced
    // Data Protection line).
    const why = key === undefined ? undefined : `${key}.why`;
    return key ? (
      <div id={`${chosenIdBase}-${field.key}`} role="status" className="sm:col-span-2">
        <Hint
          text={t(key as StringKey)}
          {...(why !== undefined && why in STRINGS.en ? { why: t(why as StringKey) } : {})}
          tone="caution"
        />
      </div>
    ) : null;
  };

  /** The form's own button tests again: its account is saved, and the sign-in does not work yet. Not in the flow, which has *Try again*. */
  const testsAgain = !flow && saved !== null && !saved.works;
  /**
   * WORKING, OR DONE, AND STILL IN FOCUS (workplan 0189 T17, finding F35). The
   * form's own button was `disabled` while it tested and once the account was
   * added. That takes focus from a button in every browser, so a person with a
   * keyboard was at the top of the page with the result out of reach. It says
   * `aria-disabled` now, is drawn pale as before, and its press does nothing.
   */
  const pressDoesNothing = busy || (added && !testsAgain);
  /** How the door's test went, drawn by the button that was pressed (above). */
  const resultLine = result && (
    <p
      // Brought into view when it lands (`landsInView`): by the button that was pressed.
      ref={landsInView}
      // Heard as well as seen. A test that is refused is an alert, whichever
      // button was pressed. One that works is a status line: under the
      // provider's button the line itself, as a row's *Reconnect* says it
      // (0145 T4), and by the form's own button a line that was there before
      // the answer (below).
      role={!result.ok ? 'alert' : resultUnderConnect ? 'status' : undefined}
      className={`mt-3 text-sm border rounded p-2 ${result.ok ? 'text-green-800 bg-green-50 border-green-200' : 'text-amber-900 bg-amber-50 border-amber-200'}`}
    >
      {/* What became of the account, said first (workplan 0189 T12, F10): it
          is saved, and its sign-in does not work yet. Then why. The flow has
          a way of its own for this, *Try again* under the form. */}
      {!flow && !result.ok && saved !== null && !saved.works && (
        <span className="block font-medium">{t('connections.savedNotWorking')}</span>
      )}
      {probeText(
        t,
        result.outcome,
        result.ok ? (result.detail ?? t('connections.ok')) : (result.reason ?? t('connections.failed')),
        locale,
        result.said,
        result.plain,
        result.refusedLogin,
      )}
      {!result.ok && <GuideLink handle={result.guide} />}
      {/* A REFUSED SIGN-IN ON A CARD WITH A PLAIN PASSWORD BOX (workplan
          0189 T4, F8): what to do if that was the account's normal
          password. The frightened answer was to type it again. */}
      {result.refusedLogin === true && fields.some((f) => f.hintKey === APP_PASSWORD_HINT) && (
        <span className="block mt-1" data-app-password>
          {t('account.password.refused')}
        </span>
      )}
      {signInText(t, result.signIn) && <span className="block mt-1">{signInText(t, result.signIn)}</span>}
      {result.qualification && (
        <span className="block mt-1">{qualificationText(t, result.qualification)}</span>
      )}
      {result.qualification && measuredText(t, result.qualification, locale) && (
        <span className="block mt-1">{measuredText(t, result.qualification, locale)}</span>
      )}
      {result.qualificationPending && (
        /* The door answered before the measuring finished (2026-09-02). */
        <span className="block mt-1">{t('probe.measuring')}</span>
      )}
      {tlsText(t, result.tls) && (
        /* What each of the Test's connections used (workplan 0185 T2). */
        <span className="block mt-1 text-xs break-words">{tlsText(t, result.tls)}</span>
      )}
      {qualificationEvidence(t, result.qualification, { locale }).map((line) => (
        <span key={line} className="block mt-1 text-xs break-words">
          {line}
        </span>
      ))}
    </p>
  );

  return (
    <>
      {provenance && !flow && (
        <p className="mt-2 text-xs text-gray-600">{t('account.providerDefaults.note', provenance)}</p>
      )}

      {/* Read the asterisks: one line, because "(optional)" is gone from the
          labels and the marker is now the only thing that says which fields
          this deployment demands. Only where there IS one — before a kind is
          picked there are no fields, and a legend about a marker nobody can
          see explains nothing. */}
      {fields.some((f) => requiredHere(f) && placement(f) !== 'carried') && (
        <p className="mt-4 text-xs text-gray-500">{t('form.requiredLegend')}</p>
      )}

      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        {/* The flow names the account itself (the header). */}
        {!flow && (
          <label className="text-sm sm:col-span-2">
            <span className="block text-gray-700 mb-1">{t('connections.name')}</span>
            <input
              className="input w-full"
              value={displayName}
              placeholder={nameWhenNoneTyped}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </label>
        )}

        {/* A NEXTCLOUD IS ITS ADDRESS (T7 (c)): typed as a person opens it,
            with the DAV root derived into the fold below, where it can still
            be edited. */}
        {flow && role === 'target' && type === 'nextcloud' && (
          <div className="text-sm sm:col-span-2">
            <label htmlFor={addressId} className="block text-gray-700 mb-1">
              {t('start.to.nextcloudAddress')}
              <span className="text-red-600"> *</span>
            </label>
            <input
              id={addressId}
              className="input w-full"
              autoComplete="url"
              // A web address: the keyboard for one, no capital to start
              // with and no correcting (workplan 0189 T11).
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-required
              placeholder={t('start.to.nextcloudAddress.placeholder')}
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                const url = nextcloudDavUrl(e.target.value);
                setValues((v) => ({ ...v, url }));
              }}
            />
            <Hint text={t('start.to.nextcloudAddress.hint')} />
          </div>
        )}

        {fields.map((field) => {
          if (placement(field) !== 'shown') return null;
          if (folded && (field.key === 'clientSecret' || field.key === 'refreshToken')) return null;
          if (folded && field.key === 'clientId') {
            // The flow draws this fold under the consent's button (the header).
            if (flow) return null;
            return (
              <details key={field.key} className="sm:col-span-2 rounded-md border border-gray-200 p-3">
                <summary className="cursor-pointer text-sm text-gray-700">
                  {ps('ownClient')}
                </summary>
                <p className="mt-2 text-sm text-gray-500">{ps('deploymentClient')}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {fieldBox(field)}
                  {pairedSecret && fieldBox(pairedSecret)}
                  {pairedToken && fieldBox(pairedToken)}
                </div>
              </details>
            );
          }
          return (
            <React.Fragment key={field.key}>
              {fieldBox(field)}
              {chosenLine(field)}
            </React.Fragment>
          );
        })}
      </div>

      {/* What becomes of a password typed above, and the policy (workplan
          0189 T4): under the box, before the button that sends it. */}
      {fields.some((f) => isAPassword(f) && placement(f) === 'shown') && <PasswordNotice className="mt-3" />}

      <ProviderConsentPanel
        consent={consent}
        primary={flow}
        saveButton={t(flow ? 'start.connect.check' : 'connections.addAndTest')}
        result={resultUnderConnect ? resultLine : undefined}
        linesAt={consentLinesAt}
      />

      {/* GMAIL'S APP PASSWORD, INSTEAD (the owner, 2026-09-29): a password,
          which the flow's default never needs, so it waits in a fold under
          the button. */}
      {fields.some((f) => placement(f) === 'alternative') && (
        <details className="mt-4 rounded-md border border-gray-200 p-3" open={typedAny(['appPassword']) || undefined}>
          <summary className="cursor-pointer text-sm text-gray-700">{t('start.appPassword')}</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {fields
              .filter((f) => placement(f) === 'alternative')
              .map((field) => (
                <React.Fragment key={field.key}>
                  {fieldBox(field)}
                  {chosenLine(field)}
                </React.Fragment>
              ))}
          </div>
          {/* The same notice, where the password is typed in this fold. */}
          {fields.some((f) => isAPassword(f) && placement(f) === 'alternative') && <PasswordNotice className="mt-3" />}
        </details>
      )}

      {/* ONE'S OWN CLIENT, the smallest group, under the button too. */}
      {flow && folded && (
        <details
          className="mt-4 rounded-md border border-gray-200 p-3"
          // A token the window brought was not typed here.
          open={(consent.toCheck === null && typedAny(['clientId', 'clientSecret', 'refreshToken'])) || undefined}
        >
          <summary className="cursor-pointer text-sm text-gray-700">{ps('ownClient')}</summary>
          <p className="mt-2 text-sm text-gray-500">{ps('deploymentClient')}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {fields
              .filter((f) => f.key === 'clientId' || f === pairedSecret || f === pairedToken)
              .map((field) => (
                <React.Fragment key={field.key}>{fieldBox(field)}</React.Fragment>
              ))}
          </div>
        </details>
      )}

      {/* THE COMPANY PATH (T7 (d)): asked, and answered yes, before an
          organisation's own fields appear. The question splits the fields and
          never hides them (0068 T3): a yes shows every one. */}
      {companyFields.length > 0 && (
        <fieldset className="mt-4">
          <legend className="text-sm text-gray-700">{t('start.company.question')}</legend>
          <div className="mt-1 flex gap-6">
            <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-gray-700">
              <input type="radio" checked={!company} onChange={() => setCompany(false)} />
              {t('start.company.no')}
            </label>
            <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-gray-700">
              <input type="radio" checked={company} onChange={() => setCompany(true)} />
              {t('start.company.yes')}
            </label>
          </div>
          {company && (
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {companyFields.map((field) => (
                <React.Fragment key={field.key}>
                  {fieldBox(field)}
                  {chosenLine(field)}
                </React.Fragment>
              ))}
            </div>
          )}
        </fieldset>
      )}

      {fields.some((f) => placement(f) === 'more') && (
        <details className="mt-4 rounded-md border border-gray-200 p-3">
          <summary className="cursor-pointer text-sm text-gray-700">{t('start.moreOptions')}</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {fields
              .filter((f) => placement(f) === 'more')
              .map((field) => (
                <React.Fragment key={field.key}>
                  {fieldBox(field)}
                  {chosenLine(field)}
                </React.Fragment>
              ))}
          </div>
        </details>
      )}

      {/* SERVER SETTINGS (T7 (b)): what a named provider publishes, filled in
          and folded, and opened by itself when the check fails on a server. */}
      {fields.some((f) => placement(f) === 'server') && (
        <details
          className="mt-4 rounded-md border border-gray-200 p-3"
          open={serverOpen}
          onToggle={(e) => setServerOpen(e.currentTarget.open)}
        >
          <summary className="cursor-pointer text-sm text-gray-700">
            {provenance ? t('start.serverSettings.filled', { provider: provenance.provider }) : t('start.serverSettings')}
          </summary>
          {provenance && (
            <p className="mt-2 text-xs text-gray-600">{t('account.providerDefaults.note', provenance)}</p>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {fields
              .filter((f) => placement(f) === 'server')
              .map((field) => (
                <React.Fragment key={field.key}>
                  {fieldBox(field)}
                  {chosenLine(field)}
                </React.Fragment>
              ))}
          </div>
        </details>
      )}

      {/* The prerequisites for whatever is selected — often the reason a value
          is missing is that nobody has been to the provider's console yet.
          In a tab of its own from every door, so what is typed stays where it
          is. On the Accounts page it opened in the same tab and threw the form
          away, a pasted password included (workplan 0189 T12, F10).
          And the card's own section of its guide, in a new tab whichever door
          it is (0148 T4), as the wizard linked it until it retired (0153 D5):
          a guide is read with the form open beside it. */}
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        <Link
          to={`/setup/${role}/${type}`}
          className="text-sm text-blue-700 hover:underline"
          target="_blank"
          rel="noreferrer"
        >
          {t('connections.setupSteps')}
        </Link>
        {guideHref !== undefined && (
          <Link to={guideHref} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-700 hover:underline">
            {t('setup.fullGuide')}
          </Link>
        )}
      </p>

      {/* HOW THE FORM'S OWN PRESS WENT, SAID (workplan 0189 T17, F35). It was
          plain text, which no screen reader says. A test that works stands in
          a line that is there from the press on, empty while the test runs: a
          screen reader says what is put into a line it knows, and not one
          that arrives with its words. A refusal is an alert, and stands
          outside that line, or it would be said twice. */}
      {!resultUnderConnect && ownPress && <div role="status">{result?.ok ? resultLine : null}</div>}
      {!resultUnderConnect && result && !result.ok ? resultLine : null}

      <div className="mt-3 flex gap-2">
        {(!flow || !consent.isGrantKind || typedAny(manualKeys) || busy || added || result !== null) && (
        <button
          type="button"
          // Alive while the saved account does not work yet: it tests again.
          aria-disabled={pressDoesNothing || undefined}
          onClick={() => {
            if (pressDoesNothing) return;
            setOwnPress(true);
            setResultUnderConnect(false);
            void submit();
          }}
          className={
            flow
              ? 'min-h-[44px] px-5 py-2 font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 aria-disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:hover:bg-blue-600'
              : 'text-sm px-3 py-1.5 bg-blue-600 text-white rounded aria-disabled:opacity-50 aria-disabled:cursor-not-allowed'
          }
        >
          {busy
            ? t('connections.testing')
            : testsAgain
              ? t('connections.testAgain')
              : added
                ? t('connections.added')
                : flow
                  ? t('start.connect.check')
                  : t('connections.addAndTest')}
        </button>
        )}
        {onCancel && (
          <button type="button" onClick={onCancel} className="text-sm px-3 py-1.5 border border-gray-300 rounded">
            {added ? t('common.close') : t('common.cancel')}
          </button>
        )}
      </div>
    </>
  );
};
