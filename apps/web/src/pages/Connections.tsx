// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Connections, as things you can see and re-test (workplan 0062).
 *
 * These rows have always existed — creating a mapping inserts two — but
 * nothing ever showed them, so a credential could expire and the only way to
 * find out was a failing pass. The point of this page is the **Test** button:
 * it runs the same read-only probe the wizard runs, through the builders a
 * sync pass uses, against the stored credentials, and shows the provider's
 * own words.
 *
 * A refusal is an ANSWER here, not an error state: "your refresh token was
 * revoked" is exactly what somebody came to find out, so it renders as text
 * rather than a toast that disappears.
 */

import React from 'react';
import { Link, useLocation } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, XCircle, HelpCircle, Loader2, Plus, UserCheck } from 'lucide-react';
import {
  addressKey,
  credentialFieldsFor,
  isAddress,
  isFailureCategory,
  formDefaultsFor,
  qualifiedAnswerFor,
  wizardTypeForConnectionKind,
  type CredentialField,
  type DiscoveryDomain,
  type FailureCategory,
  isServerSetting,
} from '@openmig/shared';
import { connectionKindName } from '../components/ProviderTile.tsx';
import { FrontDoorChooser } from '../components/FrontDoorChooser.tsx';
import { frontDoorCards, googleCardSays, type FrontDoorCard } from '../components/front-door-cards.ts';
import { isSelfHost } from '../services/edition.ts';
import { EXPORT_CARD } from '../services/start-plan.ts';
import {
  type ConnectionDeleted,
  connectionsApi,
  type ConnectionSummary,
  providerAccountsApi,
  type TestConnectionResult,
} from '../services/mapping-service.ts';
import { useT, useLocale, useFormatters, type StringKey } from '../i18n/index.tsx';
import {
  measuredText,
  probeText,
  qualificationEvidence,
  qualificationText,
  signInText,
  tlsText,
} from '../i18n/probe-text.ts';
import { GuideLink } from '../components/GuideLink.tsx';
import { WhoWritesAccountLink } from '../components/WhoWritesEntry.tsx';
// The remedy sentence per failure category — the one map the migration page
// and the operator's support screen read too, so all three say the same words.
import { FAILURE_KEY } from '../i18n/failure-key.ts';
import { SendItToUs } from '../components/SendItToUs.tsx';
import { theirLinkPage } from '../components/SignInEnded.tsx';
import { PasswordNotice } from '../components/PasswordNotice.tsx';
import { DOMAIN_STRING_KEY } from '../i18n/domain-words.ts';
import { serverMessage } from '../services/api.ts';
import { Hint } from '../components/Hint.tsx';
import { ProviderConsentPanel, landsInView, useProviderConsent, withoutToken } from '../components/ProviderConsent.tsx';
import { AccountForm, usePlaceholderFor, useRefusalText } from '../components/AccountForm.tsx';
import { CredentialInput } from '../components/CredentialInput.tsx';
import { CirruxDrivePanel, isCirruxAccount } from '../components/CirruxDrive.tsx';
import { useBroughtIntoView } from '../components/BroughtIntoView.tsx';
import { allowSharingAnchor } from '../services/allow-sharing-link.ts';

/**
 * The categories where the CONNECTION is the thing to act on (workplan 0094
 * T5), so the standing line invites a Test to tell which of a migration's two
 * connections failed.
 *
 * EVERY OTHER CATEGORY IS LEFT OUT FOR ITS OWN REASON, and this comment said
 * "the other three resolve on their own" until 2026-09-18 — true of the six,
 * and quietly false from the moment there were eight. Three kinds of absence,
 * and none of them wants a Test:
 *
 *  - `rate_limited`, `quota_exceeded`, `network` resolve on their own, and
 *    their sentence says "no action needed"; a tail inviting a Test would
 *    contradict it.
 *  - `source_refused` and `format_refused` DO need a person, but not here —
 *    the thing to change is a file's sharing setting or the mapping's export
 *    format, and the connection is fine.
 *  - `policy_refused` is this migration's own decision (0125 T4). Testing a
 *    connection over it would be the wrong errand in the purest form: nothing
 *    about either account is in question.
 *  - `too_large` is this service's own limit (0143 T4): a file larger than a
 *    pass may carry, refused before a byte was read. Neither account is in
 *    question there either.
 *  - `target_full` is a destination with no room left (2026-12-23). It signs in
 *    as it should, so a Test would say nothing the sentence does not: make room
 *    there, or ask that provider for more.
 *  - `fault_on_our_side` is a fault of ours (0182 T10): our own database
 *    failed, and the remedy says so and offers *Send it to us*. No account is
 *    in question, so testing one would be the wrong errand.
 */
const ASK_TEST: ReadonlySet<FailureCategory> = new Set<FailureCategory>([
  'auth_expired',
  'target_refused',
  'unknown',
]);

/**
 * The stored kinds that more than one card saves as, where those cards'
 * checklists differ (workplan 0148 T5 (a)).
 *
 * *Via IMAP* and *Via the Graph API* both store `o365` with the same fields,
 * and nothing on a stored row says which card made it.
 * `wizardTypeForConnectionKind` answers `graph`, which is right for the fields
 * and wrong for a Via IMAP connection's checklist: its token needs Office 365
 * Exchange Online's `IMAP.AccessAsApp`, and Graph's recipe says `Mail.Read`
 * and nothing else. So the row links both checklists, each by its card's
 * name, and the person picks the card they used.
 */
const CARDS_OF_ONE_KIND: ReadonlyMap<string, ReadonlyArray<{ type: string; nameKey: StringKey }>> = new Map([
  [
    'o365',
    [
      { type: 'oauth2', nameKey: 'account.m365.viaImap' },
      { type: 'graph', nameKey: 'account.m365.viaGraph' },
    ],
  ],
]);

/**
 * THE FACES A RECONNECT STARTS FROM (the owner, 2026-11-15).
 *
 * *Reconnect* on a provider account opened its face ticks empty, so an
 * account that already carried calendars, contacts and tasks had to be ticked
 * again, face by face, to replace a token it already had. What the account
 * carries is on the row: the record its last Test measured (`qualification`,
 * 0106 T2), which for a Google or Microsoft account is read off the grant
 * itself. A face the grant does not carry is a measured no; a face it carries
 * is a yes, or unknown when its service did not answer; and a grant the
 * provider would not exchange (an expired token, the usual reason to be here)
 * leaves every face unknown.
 *
 * So the ticks start from every face this deployment serves (`served`) but
 * those the record measured as a no: the rule the product already reads a
 * record by, where only a measured no constrains anything and unmeasured is
 * never a wall (0106 T3a). A grant that carried calendars and contacts starts
 * with exactly those; no record, or nothing measured, starts from every face
 * served. Either way the ticks stay on screen and can be changed before
 * anything is asked, and what is asked is exactly what is ticked
 * (`consentAsks`, and the server after it). A new account has no record and
 * starts from every face served too (the owner, 2026-12-22).
 *
 * Not the standing failures: they name only the faces a migration failed on,
 * which is part of what the grant carries, not all of it.
 */
function carriedFaces(
  qualification: ConnectionSummary['qualification'],
  served: ReadonlyArray<DiscoveryDomain>,
): ReadonlyArray<DiscoveryDomain> {
  return served.filter((face) => qualifiedAnswerFor(qualification, face)?.answer !== 'no');
}

/**
 * The client pair and the token, which a *Reconnect* panel folds away where
 * the deployment carries the provider's application (see `Row`). And the
 * directory a Microsoft app of one's own belongs to (2026-12-24): one stored in
 * a form that is refused since was asked for by name, and had no box here.
 */
const OWN_CLIENT_KEYS: ReadonlySet<string> = new Set(['clientId', 'clientSecret', 'refreshToken', 'tenantId']);

/**
 * Whether a box still says what the account is saved as, as the server judges
 * it: an address in any capitals, with Google's own fold at Google, and a login
 * that is no address only as it is.
 */
const saysTheSame = (key: string, atGoogle: boolean, saved: string, typed: string): boolean => {
  if (saved === typed) return true;
  if (key !== 'tenantId' && !(isAddress(saved) && isAddress(typed))) return false;
  return atGoogle ? addressKey(saved) === addressKey(typed) : saved.toLowerCase() === typed.toLowerCase();
};

const StatusIcon: React.FC<{ status: ConnectionSummary['status'] }> = ({ status }) => {
  if (status === 'connected') return <CheckCircle2 className="w-4 h-4 text-green-600" />;
  if (status === 'error') return <XCircle className="w-4 h-4 text-red-600" />;
  return <HelpCircle className="w-4 h-4 text-gray-400" />;
};

/** One answer to *Delete {name}?*: both are drawn with it, so neither is louder than the other. */
const DELETE_ANSWER =
  'min-h-[44px] px-3 py-2 text-sm border border-gray-400 rounded-md bg-white text-gray-900 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const Row: React.FC<{
  connection: ConnectionSummary;
  onChanged: () => void;
  /**
   * A delete that went through, with what happened to the grant behind it.
   * Lifted to the page rather than shown here: `onChanged` refetches the list
   * and this row is gone with it, and the one sentence that matters — "we
   * could not revoke it, withdraw it yourself" — must outlive the row.
   */
  onRemoved: (answer: ConnectionDeleted | null) => void;
}> = ({ connection, onChanged, onRemoved }) => {
  const { t, locale } = useLocale();
  const { relativeToNow } = useFormatters();
  const [testing, setTesting] = React.useState(false);
  const [result, setResult] = React.useState<TestConnectionResult | null>(null);
  const [rotating, setRotating] = React.useState(false);
  const [newValues, setNewValues] = React.useState<Record<string, string>>({});
  // What the account is saved as since the last replacement, where that changed it.
  const [savedNow, setSavedNow] = React.useState<string | null>(null);
  // Where one link to a checklist would pick a card for the person (0148 T5 (a)).
  const cardsOfThisKind = CARDS_OF_ONE_KIND.get(connection.kind);

  /**
   * Every field the rotate ROUTE requires, plus the secrets (workplan 0071).
   *
   * This used to be `f.secret || f.key === 'username'`, on the reasoning that
   * rotation replaces a credential and re-presenting a root folder id would
   * invite somebody to change where a migration is rooted while fixing a
   * login. That reasoning is still right, and it is why the non-required
   * extras stay out — but it silently dropped the required fields that are
   * not secret, and the route validates EVERY required field. Dropbox's App
   * key is required and not a secret, so the panel could not supply it and
   * the refusal read `Still needed: clientId.` — naming a storage key for an
   * input that was never on screen. Rotation was therefore impossible for
   * every type except the four Google ones: box, dropbox, graph, oauth2, imap
   * and EVERY target were all dead ends (the owner found it on Dropbox).
   *
   * This is the fourth time a gate has demanded a field its screen does not
   * render — 0037 T1, 0067 T1, 0067 T2 — so the rule is pinned by a test
   * across every connectable type rather than restated in a comment.
   */
  const placeholderFor = usePlaceholderFor();
  const allFields = credentialFieldsFor(
    connection.role,
    wizardTypeForConnectionKind(connection.kind),
  );
  // And the OTHER HALF of any pair a secret belongs to (ADR-0041): a Google
  // client id is neither required nor secret since the deployment may carry
  // the client, and a panel offering the secret alone sent half a pair to a
  // door that now refuses exactly that. The descriptor says which field is
  // whose partner; this reads it rather than naming Google here. A second
  // login's halves come together too (`loginPairedWith`, workplan 0161 T1):
  // Infomaniak's mailbox address is neither required nor secret, and a new
  // mail password sent without it is half a login, which every door refuses.
  // And a Microsoft app's own directory, which is optional (2026-12-24).
  //
  // WHERE THE ACCOUNT'S SERVER IS HAS NO BOX HERE (2026-12-26,
  // `SERVER_SETTING_KEYS`). The door stores none of it, by its own rule: a
  // rotation replaces a sign-in, not where the migrations on the account are
  // rooted. As boxes they let somebody type another server, see the check
  // pass against the old one, and believe the account had moved. They are
  // shown as what the account has, with a line that says so, and not sent.
  const rotatableFields = allFields.filter(
    (f) =>
      !isServerSetting(f.key) &&
      (f.required || f.secret || f.pairedWith || f.loginPairedWith || f.key === 'tenantId'),
  );
  const serverSettings = allFields.flatMap((f) => {
    const value = isServerSetting(f.key) ? connection.knownValues?.[f.key] : undefined;
    return value === undefined ? [] : [{ field: f, value }];
  });
  const refusalText = useRefusalText(allFields);
  // AND THE WAY TO OBTAIN ONE (owner, 2026-09-08). A refresh token is the
  // credential most likely to need replacing — it is the one a provider
  // revokes — and this panel offered a box for it with no button beside it.
  // On a managed deployment the person has no client pair of their own, so
  // there was no way to mint a replacement anywhere in the product for a
  // connection that already existed: the panel was unusable for exactly the
  // credential it exists to fix.
  //
  // The same hook the add form uses, over the same descriptors, writing into
  // the same box a pasted token goes in. Not a second implementation of the
  // consent — the add door and this one are the same question asked about the
  // same connection, and two implementations of that drift.
  // Whose sign-in this row's is, where it is not the member's: the person it
  // waits for, or who connected it through their link. Such a row has no
  // *Reconnect* or *Replace credentials* (below), so a line about a sign-in
  // that ended names a new link instead (workplan 0189 T2).
  const theirSignIn = connection.connectedBy ?? connection.waitingFor;
  const rotateConsent = useProviderConsent({
    role: connection.role,
    type: wizardTypeForConnectionKind(connection.kind),
    fields: rotatableFields,
    values: newValues,
    // Compared with this account's own address, or with the one typed in its place.
    connectionId: connection.id,
    onToken: (filled) => setNewValues((v) => ({ ...v, ...filled })),
    onForget: (token) => setNewValues(withoutToken(token)),
    refusalText,
    // An account's face ticks start from what it already carries
    // (`carriedFaces`), and opening or closing the panel puts them back there.
    initialDomains: (served) => carriedFaces(connection.qualification, served),
  });

  /**
   * The panel, opened: on what the connection ALREADY knows (workplan 0078).
   * Rotating an expired secret used to mean retyping the server address and the
   * account name that had not changed. Only non-secret values arrive here: the
   * settings, and what the account is saved as (2026-12-24), which a DAV
   * account keeps beside its password. So the secrets are still, correctly,
   * blank. Never where its server is: that is shown, not sent.
   *
   * Closed or opened, the fold starts without the last consent's answer (0145
   * T4). The note outlives the fold, and a panel drawn again with a refusal
   * already in it is a new alert: a screen reader would say a failure nobody
   * just caused. And with the face ticks back where they start, on what the
   * account carries (`carriedFaces`), not on none.
   */
  const openPanel = (): void => {
    rotateConsent.reset();
    const known = Object.entries(connection.knownValues ?? {}).filter(([key]) => !isServerSetting(key));
    setNewValues({ ...Object.fromEntries(known), ...(connection.savedAs ?? {}) });
    setRotating(true);
  };

  // A LINK THAT NAMES THIS ACCOUNT AND WHAT TO ALLOW ON IT (workplan 0055 T6).
  // The Sharing page cannot read who a Dropbox is shared with until its sign-in
  // may, and only a new sign-in can change that. So the panel is opened with the
  // box ticked, and the box is what the reader lands on. Once for each arrival:
  // whoever closes the panel, or unticks the box, has decided.
  const row = React.useRef<HTMLLIElement>(null);
  const sharingBox = React.useRef<HTMLInputElement>(null);
  const { hash, key: arrival } = useLocation();
  const mayAllowSharing = rotateConsent.provider === 'dropbox' && theirSignIn === undefined;
  const sentToAllow = mayAllowSharing && hash === `#${allowSharingAnchor(connection.id)}`;
  React.useEffect(() => {
    if (!sentToAllow) return;
    openPanel();
    rotateConsent.setReadSharing(true);
  }, [sentToAllow, arrival]); // the arrival alone: what is typed or ticked after it is the person's
  useBroughtIntoView(allowSharingAnchor(connection.id), row, sharingBox);

  // THE CLIENT FOLDS AWAY HERE TOO (the owner, 2026-11-15). Where this kind
  // has a consent button and the deployment carries the provider's own
  // application (ADR-0041), Reconnect is that button: the token comes back
  // from the provider, and the person never had a client pair. Every box in
  // plain view above the button asked for what the button supplies. So the
  // pair and the token fold away as the add form folds them (`AccountForm`'s
  // `folded`), in its words, and the other ways in, which are nobody's
  // default (Google's service account key, Gmail's app password), fold under
  // More options, as the flow folds what a family seldom needs. What the
  // consent itself needs stays in view: the account, which `knownValues`
  // fills in. The folds are inside the panel, not instead of it: a box typed
  // into is kept when its fold closes, and sent like any other.
  //
  // Without the deployment's application every box stays in view, as before:
  // there the person brings their own client, and the button cannot run
  // without it.
  const clientFolded =
    rotateConsent.isGrantKind &&
    rotateConsent.deploymentClient &&
    rotatableFields.some((f) => f.key === 'clientId' && f.pairedWith === 'clientSecret');
  const ownClientFields = clientFolded ? rotatableFields.filter((f) => OWN_CLIENT_KEYS.has(f.key)) : [];
  const moreFields = clientFolded
    ? rotatableFields.filter((f) => !f.required && !OWN_CLIENT_KEYS.has(f.key))
    : [];
  const fieldsInView = rotatableFields.filter((f) => !ownClientFields.includes(f) && !moreFields.includes(f));

  // ANOTHER ADDRESS THAN THE ACCOUNT IS SAVED AS (2026-12-24). The box that
  // names the account is where a wrong one is put right, so what that does, and
  // when it can be done, is said under it before the press. The server decides
  // (`apps/api/src/routes/saved-address.ts`), and its refusal is the message.
  const atGoogle = allFields.some((f) => f.consent === 'google');
  const typedInstead = (key: string): string | null => {
    const saved = connection.savedAs?.[key];
    const typed = (newValues[key] ?? '').trim();
    return saved === undefined || typed === '' || saysTheSame(key, atGoogle, saved, typed) ? null : typed;
  };

  /** One labelled box of the panel, in view or in a fold. */
  const fieldBox = (field: CredentialField) => {
    const to = typedInstead(field.key);
    const becomes = `${connection.id}-${field.key}-becomes`;
    const says =
      field.key === 'tenantId'
        ? 'connections.tenant.becomes'
        : rotateConsent.isGrantKind
          ? 'connections.address.becomes.signIn'
          : 'connections.address.becomes';
    return (
      <div key={field.key} className="text-sm">
        {/* The label is tied to its box by id and does not wrap it (workplan
            0189 T11): a password has *Show* beside it, and a button inside a
            label would be read as part of the box's name. */}
        <label htmlFor={`${connection.id}-${field.key}-box`} className="block text-gray-700 mb-1">
          {t(field.labelKey as StringKey)}
        </label>
        <CredentialInput
          id={`${connection.id}-${field.key}-box`}
          // The one box every form draws for an account's details (0189 T11).
          // A numeric field says so (0072): a port asked for in a bare text
          // box came back as `port: Invalid input: expected number, received
          // NaN`, a zod path, in English, for a mistake the box could have
          // prevented.
          field={field}
          value={newValues[field.key] ?? ''}
          onChange={(typed) => setNewValues((v) => ({ ...v, [field.key]: typed }))}
          words={{ show: t('account.secret.show'), hide: t('account.secret.hide') }}
          // The example the wizard has always shown, from the same descriptor
          // (0077): an App key is a good deal easier to paste correctly when
          // the box says what one looks like.
          placeholder={placeholderFor(field)}
          describedBy={to === null ? undefined : becomes}
        />
        {to !== null && (
          <p id={becomes} className="mt-1 text-amber-900 break-words">
            {t(says, { from: connection.savedAs?.[field.key] ?? '', to })}
          </p>
        )}
      </div>
    );
  };

  /**
   * DELETE ASKS FIRST (workplan 0189 T12, F10). It acted at once, a finger's
   * width from *Test*, on a page that holds the sign-ins a helper collected
   * from a whole family: one slip cost a consent that somebody else had to
   * give again. The question stands under the row, with two answers of one
   * size. The safe one comes first and takes the focus, so the question is
   * read out with it. A no gives the focus back to *Delete*.
   */
  const [asking, setAsking] = React.useState(false);
  const questionId = React.useId();
  const deleteButton = React.useRef<HTMLButtonElement>(null);
  const noButton = React.useRef<HTMLButtonElement>(null);
  React.useLayoutEffect(() => {
    if (asking) noButton.current?.focus();
  }, [asking]);

  /** The server decides whether this is allowed; its refusal is the message. */
  const remove = async () => {
    setTesting(true);
    setResult(null);
    try {
      const answer = await connectionsApi.remove(connection.id);
      onRemoved(answer);
      onChanged();
    } catch (err) {
      setResult({ ok: false, reason: refusalText(err) });
    } finally {
      setTesting(false);
    }
  };

  const rotate = async () => {
    setTesting(true);
    setResult(null);
    setSavedNow(null);
    rotateConsent.checked();
    try {
      const answer = await connectionsApi.rotate(connection.id, newValues);
      setResult(answer);
      if (answer.rotated) {
        setSavedNow(typedInstead('username') ?? typedInstead('userId'));
        setRotating(false);
        setNewValues({});
        onChanged();
      }
    } catch (err) {
      setResult({ ok: false, reason: refusalText(err) });
    } finally {
      setTesting(false);
      rotateConsent.settled();
    }
  };

  // A CONSENT THAT LANDS IS STORED AND TESTED AT ONCE (2026-12-23), as the
  // account form's is (`AccountForm`): the person has just given the access,
  // and the line under the button says that it is being saved. It said so
  // before anything was: the token went into its box, behind a fold, and the
  // connection stayed dead until a second button was found. When the test
  // refuses it, or it could not be stored, the panel stays open as it did, with
  // the token in its box and that button. Which is also where a sign-in waits
  // that nobody can say is this account's (`toCheck`).
  const rotateRef = React.useRef(rotate);
  rotateRef.current = rotate;
  React.useEffect(() => {
    // Only the landing counts, not what is typed after it. The values of this
    // render carry the token the hook has just handed over (`onToken`).
    if (rotateConsent.landed > 0 && rotateConsent.toCheck === null) void rotateRef.current();
  }, [rotateConsent.landed]);

  const test = async () => {
    setTesting(true);
    setResult(null);
    setSavedNow(null);
    try {
      setResult(await connectionsApi.test(connection.id));
    } catch (err) {
      setResult({ ok: false, reason: refusalText(err) });
    } finally {
      setTesting(false);
      // AND RE-READ THE ROW, or the card contradicts its own answer.
      //
      // `POST /:id/test` writes: the status, and the qualification
      // `qualifyAndRemember` just measured. The list was fetched when the page
      // opened and nothing refetched it, so the card kept rendering the
      // record from page load while the panel directly beneath it showed the
      // new one — the same account, the same screen, two different answers,
      // for as long as nobody reloaded.
      //
      // The owner met this on 2026-09-07 and reasonably read it as the Test
      // having failed to save, asking whether he should have deleted the
      // connections and made them again. (He should not: every one of those
      // rows was used by a migration, and `mailbox.connection_id` cascades.)
      //
      // In `finally` rather than beside the success: a failed probe writes
      // `status: 'error'` too, so the card is out of date either way, and a
      // refetch after a client-side throw costs one request and resyncs.
      onChanged();
    }
  };

  return (
    /* ONE ROW OF A WHITE CARD (2026-10-05). The owner, on the paper the app
       took that day: the rows sat on the page with nothing to lift them, and
       each wrapped wherever its words ran out. Now the name leads, what it is
       used by and what it carries are the lines under it, and the actions
       keep one place, at the right, on every row. */
    <li ref={row} className="scroll-mt-20 py-4 first:pt-3 last:pb-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {connection.waitingFor ? (
              <Clock className="w-4 h-4 text-gray-500" aria-hidden="true" />
            ) : connection.signInOnMigrations && connection.connectedBy && !connection.qualification ? (
              // A person's sign-in account, connected by them on their
              // migrations and not yet tested through it (0174 §8.2): the
              // row's own status was written with no token and says nothing.
              <UserCheck className="w-4 h-4 text-gray-500" aria-hidden="true" />
            ) : (
              <StatusIcon status={connection.status} />
            )}
            <span className="font-medium text-gray-900">{connection.displayName}</span>
            {connectionKindName(connection.kind, locale) && (
              <span className="text-xs text-gray-600 bg-gray-100 rounded px-1.5 py-0.5">
                {connectionKindName(connection.kind, locale)}
              </span>
            )}
          </div>
          {connection.waitingFor && (
            // Saved for a person, who types its password on their grant
            // link's page (0174 §8.2): not an error, and nothing to Test
            // until they have.
            <p data-waiting-for={connection.waitingFor.personId} className="mt-1 text-sm text-gray-700">
              {t(connection.signInOnMigrations ? 'connections.waitingForSignIn' : 'connections.waitingFor', {
                person: connection.waitingFor.name,
              })}
            </p>
          )}
          {connection.connectedBy && (
            // Connected by the person themselves (0174 §4.3, D6): the rotation
            // door refuses a new password, in these words, so none is offered.
            <p data-connected-by={connection.connectedBy.personId} className="mt-1 text-sm text-gray-700">
              {t('connections.connectedBy', { person: connection.connectedBy.name })}
            </p>
          )}
          <p className="mt-1 text-sm text-gray-600">
            <span>
              {connection.usedByMigrations === 0
                ? t('connections.usedBy.none')
                : connection.usedByMigrations === 1
                  ? t('connections.usedBy.one')
                  : t('connections.usedBy.other', { count: connection.usedByMigrations })}
            </span>
            <span aria-hidden="true"> · </span>
            <span>{t('connections.addedWhen', { when: relativeToNow(connection.createdAt) })}</span>
            {/* The way to the list of who writes to this account's mailbox, before it is in
                any migration (0188 §12). Drawn only for an account the server names. */}
            <WhoWritesAccountLink accountId={connection.id} before={<span aria-hidden="true"> · </span>} />
            <span aria-hidden="true"> · </span>
            {/* The prerequisites for this provider, in case the answer is
                "somebody has to re-authorise the app". On this line rather
                than among the buttons, which keep the same width on every
                row (2026-10-05). */}
            {cardsOfThisKind ? (
              // A kind two cards store as, whose checklists differ: one link per
              // card, by the card's name, rather than one of them picked for the
              // person (0148 T5 (a)).
              <span>
                <span className="whitespace-nowrap">{t('connections.setupSteps')}:</span>{' '}
                {cardsOfThisKind.map((card, i) => (
                  <React.Fragment key={card.type}>
                    {i > 0 && <span aria-hidden="true"> · </span>}
                    <Link
                      to={`/setup/${connection.role}/${card.type}`}
                      className="whitespace-nowrap text-blue-700 underline underline-offset-2 hover:text-blue-900"
                    >
                      {t(card.nameKey)}
                    </Link>
                  </React.Fragment>
                ))}
              </span>
            ) : (
              <Link
                // BY WIZARD TYPE, not by kind: the profiles are keyed the wizard's
                // way, and looking one up by kind answers an empty checklist that
                // reads as "nothing to set up" (workplan 0065).
                to={`/setup/${connection.role}/${wizardTypeForConnectionKind(connection.kind)}`}
                className="whitespace-nowrap text-blue-700 underline underline-offset-2 hover:text-blue-900"
              >
                {t('connections.setupSteps')}
              </Link>
            )}
          </p>
          {connection.qualification && (
            /* What the LAST test measured this account can carry (0106 T2) —
               the stored record, visible without pressing Test. Its evidence
               lines were this line's hover text, in the server's English and
               with the figures the card leaves out on purpose (below); a
               finger could not open them (0145 T7 (b)). Test says them fresh. */
            <p className="mt-0.5 text-sm text-gray-500">{qualificationText(t, connection.qualification)}</p>
          )}
          {/* NO `Found:` LINE HERE, deliberately (owner, 2026-09-07).
            
              Three surfaces measure the same account and this is the worst of
              them: the card's figures are from whenever Test was last pressed —
              days, weeks — while Test re-measures on the spot and the preflight
              counts every collection properly for the decision that actually
              needs a number. Showing the stalest and least precise one
              permanently, with no age beside it, invited people to size a
              migration off it. *"If one wants to know a bit more, they press
              Test or look at the preflight."*
            
              So the card answers WHICH connection this is and WHETHER it is
              healthy — the two questions a list item is scanned for — and the
              quantities live where they are fresh. `measuredText` is unchanged
              and still renders in the three places below that show a result
              somebody just asked for. */}
          {/* WHY a face is missing, on screen (2026-09-02): the hover above is
              not on a phone, and the sentence is the remedy. `measures: false`
              drops the failed-MEASURE footnote with the line it footnotes — a
              note explaining a missing number, under a card that shows no
              numbers, explains nothing. It still speaks in the Test panel. */}
          {qualificationEvidence(t, connection.qualification ?? undefined, { measures: false, locale }).map(
            (line) => (
              <span key={line} className="mt-1 block text-xs text-amber-800 break-words">
                {line}
              </span>
            ),
          )}
          {/* What is STANDING against this connection (workplan 0094 T5): a
              pass that failed since the last Test, by category, with the
              category's own remedy — and the button it names is beside it.
              The line sits on the side the pass named, or on both cards when
              it could not tell; where the connection is the thing to act on,
              the tail says which case this is. The guard is against a category
              this build has no sentence for.

              AN EXPIRED CONNECTION, SAID FOR THIS ROW (UX sweep 2026-10-17).
              `failure.authExpired` sends somebody to the Accounts page and
              names both buttons, because wherever else it is read nobody
              knows which the row shows (0140 T2 (b)). Here the row knows, so
              the line names its own button, and the side the pass named needs
              no second sentence: "this account" is already in the first. */}
          {(connection.standingFailures ?? [])
            .filter((f) => isFailureCategory(f.category))
            .map((f) => (
              <span
                key={`${f.mappingId}:${f.category}`}
                className="mt-1 block text-sm text-red-900 break-words"
              >
                {t('connections.standing.migration')}{' '}
                <Link to={`/mappings/${f.mappingId}`} className="underline">
                  {f.mappingName ?? f.mappingId.slice(0, 8)}
                </Link>{' '}
                {t('connections.standing.stopped', {
                  when: relativeToNow(f.asOf),
                  domains: f.domains.map((d) => t(DOMAIN_STRING_KEY[d])).join(', '),
                })}{' '}
                {f.category === 'auth_expired' && theirSignIn ? (
                  // ITS PERSON SIGNED IN TO IT (workplan 0189 T2): the row
                  // has no *Reconnect* (below), so the line names none. A new
                  // link asks them again, and is made on their page.
                  <>
                    {t('connections.standing.authExpired.theirs', { person: theirSignIn.name })}{' '}
                    <Link to={theirLinkPage(theirSignIn.personId)} className="font-medium underline">
                      {t('people.signIn.toTheirLink', { name: theirSignIn.name })}
                    </Link>
                  </>
                ) : f.category === 'auth_expired'
                  ? t('connections.standing.authExpired', {
                      // A Cirrux account's files fail on its Drive sign-in,
                      // which its own button renews; the app password is
                      // not what expired (0160 T5).
                      button:
                        isCirruxAccount(connection) && f.domains.includes('file')
                          ? t('account.cirrux.connect')
                          : rotateConsent.isGrantKind
                            ? t('connections.reconnect')
                            : t('connections.rotate'),
                    })
                  : t(FAILURE_KEY[f.category])}{' '}
                <SendItToUs
                  category={f.category}
                  migrationId={f.mappingId}
                  {...(f.side ? { side: f.side } : {})}
                  {...(f.domains.length === 1 ? { dataType: f.domains[0] } : {})}
                />
                {ASK_TEST.has(f.category) && !(f.category === 'auth_expired' && f.side) && (
                  <> {t(f.side ? 'connections.standing.thisSide' : 'connections.standing.whichSide')}</>
                )}
              </span>
            ))}
          {/* Connect Cirrux Drive (0160 T5): the file face a sign-in adds to a
              Cirrux account. Draws nothing anywhere else, or without the
              deployment's Cirrux client. */}
          <CirruxDrivePanel connection={connection} onChanged={onChanged} />
        </div>

        {/* wrap, and only push right once there is room to (workplan 0068):
            on a phone these four actions overflowed the card horizontally and
            the last one sat off-screen. Beside the details from `sm` up,
            under them on a phone. */}
        <div className="flex flex-wrap items-center gap-2 sm:max-w-[55%] sm:shrink-0 sm:justify-end">
          {!connection.waitingFor && (
            <button
              type="button"
              onClick={test}
              disabled={testing}
              className="text-sm px-3 py-1.5 border border-gray-300 rounded-md bg-white hover:bg-gray-50 disabled:opacity-50 inline-flex items-center gap-1"
            >
              {testing && <Loader2 className="w-3 h-3 animate-spin" />}
              {testing ? t('connections.testing') : t('connections.test')}
            </button>
          )}
          {/* No new password on a row the person types it for, or typed it on
              (0174 §4.3, §8.2, D6): the rotation door refuses the second in
              the sentence above, and the first is theirs to fill. */}
          {!connection.waitingFor && !connection.connectedBy && (
            <button
              type="button"
              onClick={() => {
                if (!rotating) return openPanel();
                rotateConsent.reset();
                setRotating(false);
              }}
              className="text-sm px-3 py-1.5 border border-gray-300 rounded-md bg-white hover:bg-gray-50"
            >
              {/* NAMED FOR WHAT IT DOES HERE (workplan 0140 T2 (b)). On a row
                  whose kind has a consent button, what this panel mints is a new
                  token from the provider's consent: Reconnect, the word the
                  failure line always used and no button said. Every other row
                  keeps Replace credentials. The same panel either way, and the
                  same fact the panel reads to draw its consent button (the
                  descriptor's `consent`), not a list of kinds kept here. So it
                  follows the KIND, not what the row stores: a Gmail row holding
                  an app password says Reconnect too, which is why
                  failure.authExpired names both words and leaves the choice to
                  the row. */}
              {rotateConsent.isGrantKind ? t('connections.reconnect') : t('connections.rotate')}
            </button>
          )}
          <button
            ref={deleteButton}
            type="button"
            onClick={() => setAsking(true)}
            disabled={testing}
            className="text-sm px-3 py-1.5 border border-gray-300 rounded-md bg-white text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            {t('connections.delete')}
          </button>
        </div>
      </div>

      {asking && (
        <div role="group" aria-labelledby={questionId} className="mt-3 border-t border-gray-200 pt-3">
          <p id={questionId} className="text-sm text-gray-900 break-words">
            {t('connections.delete.question', { name: connection.displayName })}
          </p>
          {/* Two answers of one size, and neither louder: each row of the grid is as tall as the taller one. */}
          <div className="mt-2 grid auto-rows-fr grid-cols-2 gap-2 sm:max-w-md">
            <button
              ref={noButton}
              type="button"
              aria-describedby={questionId}
              className={DELETE_ANSWER}
              onClick={() => {
                setAsking(false);
                deleteButton.current?.focus();
              }}
            >
              {t('connections.delete.no')}
            </button>
            <button
              type="button"
              className={DELETE_ANSWER}
              onClick={() => {
                setAsking(false);
                void remove();
              }}
            >
              {t('connections.delete.yes')}
            </button>
          </div>
        </div>
      )}

      {rotating && (
        <div className="mt-3 border-t border-gray-200 pt-3">
          <Hint className="" text={t('connections.rotate.hint')} why={t('connections.rotate.why')} />
          {serverSettings.length > 0 && (
            <div className="mt-2 text-sm">
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                {serverSettings.map(({ field, value }) => (
                  <React.Fragment key={field.key}>
                    <dt className="text-gray-600">{t(field.labelKey as StringKey)}</dt>
                    <dd className="text-gray-900 break-all">{value}</dd>
                  </React.Fragment>
                ))}
              </dl>
              <Hint text={t('connections.rotate.server')} why={t('connections.rotate.server.why')} />
            </div>
          )}
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {fieldsInView.map((field) => fieldBox(field))}
            {ownClientFields.length > 0 && (
              <details className="sm:col-span-2 rounded-md border border-gray-200 p-3">
                <summary className="cursor-pointer text-sm text-gray-700">{rotateConsent.words('ownClient')}</summary>
                <p className="mt-2 text-sm text-gray-500">{rotateConsent.words('deploymentClient')}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {ownClientFields.map((field) => fieldBox(field))}
                </div>
              </details>
            )}
            {moreFields.length > 0 && (
              <details className="sm:col-span-2 rounded-md border border-gray-200 p-3">
                <summary className="cursor-pointer text-sm text-gray-700">{t('start.moreOptions')}</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">{moreFields.map((field) => fieldBox(field))}</div>
              </details>
            )}
          </div>
          {/* What becomes of a new password typed above, and the policy
              (workplan 0189 T4): under the box, before the button. */}
          {[...fieldsInView, ...moreFields].some((f) => f.secret === true && /password/i.test(f.key)) && (
            <PasswordNotice className="mt-3" />
          )}
          {/* The lines under the button say the token box is below only
              where it is: in view, not folded away. */}
          <ProviderConsentPanel
            consent={rotateConsent}
            className="mt-3"
            tokenInView={fieldsInView.some((f) => f.key === 'refreshToken')}
            saveButton={t('connections.rotate.save')}
            sharingBox={sharingBox}
          />
          <button
            type="button"
            disabled={testing}
            onClick={rotate}
            className="mt-3 text-sm px-3 py-1.5 bg-blue-600 text-white rounded disabled:opacity-50"
          >
            {testing ? t('connections.testing') : t('connections.rotate.save')}
          </button>
        </div>
      )}

      {result && (
        // Heard as well as seen (0145 T4): a landed consent is stored with no
        // press of its own, so nothing else says how that went.
        <p
          // Brought into view when it lands (workplan 0189 T11, F9): after a
          // sign-in that landed it stands under the panel, which a phone may
          // not show. Where the window shows it already, nothing moves.
          ref={landsInView}
          role={result.ok ? 'status' : 'alert'}
          // Not drawn as good news where the sign-in turned out to be another account's.
          className={`mt-3 text-sm ${result.ok && result.signIn?.named === undefined ? 'text-green-800 bg-green-50 border-green-200' : 'text-amber-900 bg-amber-50 border-amber-200'} border rounded p-2`}
        >
          {/* Verbatim, both ways: the provider's sentence is the whole value. */}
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
          {savedNow !== null && (
            <span className="block mt-1">{t('connections.address.changed', { to: savedNow })}</span>
          )}
          {signInText(t, result.signIn) && (
            /* Whose sign-in it holds, where that is news (2026-12-23). */
            <span className="block mt-1">{signInText(t, result.signIn)}</span>
          )}
          {result.qualification && (
            /* What this account CAN CARRY (0106 T0) — per domain, measured. */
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
            /* Why a face is `?` — on screen, since a phone has no hover. */
            <span key={line} className="block mt-1 text-xs break-words">
              {line}
            </span>
          ))}
        </p>
      )}
    </li>
  );
};

/**
 * Add a connection without creating a mapping.
 *
 * The FIELDS come from the shared descriptor, so this form and the wizard ask
 * for the same things in the same words — and a provider added in the
 * descriptor appears here with no change to this file. What the server does
 * with the answers is the create route's shape builders, unchanged, so a
 * connection added here is one a sync pass can use.
 */
/**
 * The cards this page offers. On managed, not the export archive (the owner,
 * 2026-10-04, on 0153's *not carried over*: *"6. A"*): *Start a migration*
 * reads a Takeout from the folder `Takeout` of the destination's files, and
 * an archive saved here led nowhere. The appliance keeps the card, as before.
 */
function accountCards(
  role: 'source' | 'target',
  googleServes: ReadonlyArray<DiscoveryDomain> | undefined,
): ReadonlyArray<FrontDoorCard> {
  const cards = frontDoorCards(role).map((card) =>
    // What the one Google card covers is this deployment's to say (workplan 0189 T12).
    card.id === 'google' ? { ...card, hintKey: googleCardSays(googleServes) } : card,
  );
  return isSelfHost() ? cards : cards.filter((card) => card.id !== EXPORT_CARD);
}

const AddConnection: React.FC<{
  open: boolean;
  onClose: () => void;
  onAdded: () => void;
  /** The form's heading, which takes focus when the form opens (`Connections`). */
  heading: React.RefObject<HTMLHeadingElement | null>;
}> = ({ open, onClose, onAdded, heading }) => {
  const t = useT();
  const [role, setRole] = React.useState<'source' | 'target'>('source');
  // NO CARD CHOSEN FOR THE PERSON (UX sweep 2026-10-17; 0153's "Provider
  // tiles, with none preselected"). This opened on the side's first card,
  // IMAP, which the chooser draws LAST, so the first thing somebody read was
  // its Host and Port boxes for a provider they had not picked. The form
  // opens, and the role switch below lands, on no card; a pick draws it.
  const [type, setType] = React.useState('');
  // What is typed stays here, so a Cancel keeps it for the next opening; the
  // form below begins its probe answer and its consent afresh each time it
  // is drawn (`AccountForm`, 0145 T4).
  const [displayName, setDisplayName] = React.useState('');
  // Empty until a card is picked: a pick starts from that card's usual port.
  const [values, setValues] = React.useState<Record<string, string>>({});
  /**
   * WHAT IS TYPED IS ONE ACCOUNT'S (the owner, 2026-12-24: *"when adding
   * Microsoft, then Cirrux, and still seeing that Microsoft name"*). The name
   * outlived the account it was typed for: a pick of another card, the other
   * side, and the next opening after an account was added all showed it
   * again, on a form for something else. Each of the three now starts with no
   * name and no card's answers; only a Cancel keeps what was typed, for the
   * same card, as before.
   */
  /** An account was added on the form as it stands: closing it ends that account's form. */
  const added = React.useRef(false);
  const startOver = (card = '', side = role): void => {
    added.current = false;
    setType(card);
    // THE DIRECTORY FILLS THE BOXES (0106 T5, owner 2026-09-03): a named
    // provider's published servers and ports, editable, and measured by Test
    // like anything typed. A protocol card names no provider, so it starts
    // from its usual port alone (owner 2026-10-04): "IMAP" is 993 whoever
    // serves it.
    setValues(card === '' ? {} : { ...formDefaultsFor(side, card) });
    setDisplayName('');
  };
  const close = (): void => {
    if (added.current) startOver();
    onClose();
  };
  // The read the Google form makes too, under the same key. An appliance has
  // no such answer to give.
  const { data: providerAccounts } = useQuery({
    queryKey: ['provider-accounts'],
    queryFn: providerAccountsApi.get,
    enabled: open && !isSelfHost(),
  });

  // Mounted while closed, so what was typed is still here at the next opening.
  // Its button is the page's, beside the title (`Connections`).
  if (!open) return null;

  return (
    <section aria-labelledby="accounts-add" className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6">
      <h2 id="accounts-add" ref={heading} tabIndex={-1} className="text-lg font-semibold text-gray-900 focus:outline-none">
        {t('connections.add')}
      </h2>

      {/* THE SAME DOOR THE WIZARD DRAWS (workplan 0107; owner remark
          2026-09-01). This used to be two drop-downs — role, then a
          `<select>` of raw ids in `<optgroup>`s — which was "the same
          authority, rendered plainly" and read, next to the wizard's cards,
          as a different product. Now the role is a two-way switch and the
          provider is the wizard's own chooser: icons, names, hints, family
          headings, from the one component. Presentation only — every id,
          field and stored kind is exactly what it was. */}
      <div className="mt-3">
        <span className="block text-sm text-gray-700 mb-1">{t('connections.role')}</span>
        <div role="radiogroup" aria-label={t('connections.role')} className="inline-flex rounded-md border border-gray-300 overflow-hidden">
          {(['source', 'target'] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={role === r}
              onClick={() => {
                setRole(r);
                startOver('', r);
              }}
              className={`px-4 py-1.5 text-sm font-medium ${
                role === r ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              {r === 'source' ? t('connections.sources') : t('connections.targets')}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <span className="block text-sm text-gray-700 mb-2">{t('connections.type')}</span>
        <FrontDoorChooser
          // Each side starts with its fold closed.
          key={role}
          cards={accountCards(role, providerAccounts?.google?.domains)}
          role={role}
          selectedId={type}
          onPick={(card) => startOver(card.id)}
          onChooseAnother={() => startOver()}
          gridClass={role === 'source' ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}
        />
      </div>

      {/* A fresh form for each card: its answer and its consent belong to
          the card they were given for. It is drawn right under the picked
          card, which stands alone by then (`FrontDoorChooser`). Before a
          pick, one sentence and the way out, so the form can still be
          closed. */}
      {type !== '' ? (
        <AccountForm
          key={`${role}:${type}`}
          role={role}
          type={type}
          values={values}
          onValues={setValues}
          displayName={displayName}
          onDisplayName={setDisplayName}
          onAdded={() => {
            added.current = true;
            onAdded();
          }}
          onCancel={close}
        />
      ) : (
        <>
          <p className="mt-4 text-sm text-gray-600">{t('connections.pickFirst')}</p>
          <button
            type="button"
            onClick={close}
            className="mt-3 text-sm px-3 py-1.5 border border-gray-300 rounded"
          >
            {t('common.cancel')}
          </button>
        </>
      )}
    </section>
  );
};

/**
 * The sentence for a delete that went through (2026-09-20).
 *
 * The frame is ours and translated; the provider's reason, when there is one,
 * is the finding and renders verbatim after it (prose boundary class 2, as the
 * in-use refusal above). `failed` is the sentence that matters and must not be
 * softened: somebody who reads it goes and withdraws the access themselves.
 */
function removalText(t: ReturnType<typeof useT>, answer: ConnectionDeleted | null): { text: string; tone: string } {
  if (!answer) return { text: '', tone: 'text-gray-700 bg-gray-50 border-gray-200' };
  const { status, reason } = answer.revocation;
  const withReason = (frame: string): string => (reason ? `${frame} ${reason}` : frame);
  switch (status) {
    case 'revoked':
      return { text: t('connections.removed.revoked'), tone: 'text-green-800 bg-green-50 border-green-200' };
    case 'failed':
      return { text: withReason(t('connections.removed.failed')), tone: 'text-amber-900 bg-amber-50 border-amber-200' };
    case 'unsupported':
      return { text: withReason(t('connections.removed.unsupported')), tone: 'text-gray-700 bg-gray-50 border-gray-200' };
    case 'no_credential':
      return { text: t('connections.removed.none'), tone: 'text-gray-700 bg-gray-50 border-gray-200' };
  }
}

const Connections: React.FC = () => {
  const t = useT();
  const { data, isLoading, error, refetch } = useQuery<ConnectionSummary[]>({
    queryKey: ['connections'],
    queryFn: connectionsApi.list,
  });
  const [removed, setRemoved] = React.useState<{ name: string; answer: ConnectionDeleted | null } | null>(null);
  const [adding, setAdding] = React.useState(false);
  /**
   * THE FORM TAKES THE KEYBOARD AND GIVES IT BACK (workplan 0189 T17, finding
   * F35). *Add an account* goes when it is pressed, and *Cancel* and *Close*
   * go with the form they close. Focus was on a button that went each time,
   * so it fell to the top of the page. The form's heading takes it when the
   * form opens, as a new screen's heading does, and the page's button takes it
   * back when the form closes.
   */
  const addButton = React.useRef<HTMLButtonElement>(null);
  const addHeading = React.useRef<HTMLHeadingElement>(null);
  const wasAdding = React.useRef(false);
  React.useLayoutEffect(() => {
    if (adding && !wasAdding.current) addHeading.current?.focus();
    if (!adding && wasAdding.current) addButton.current?.focus();
    wasAdding.current = adding;
  }, [adding]);

  // ONE HEADING ON EVERY STATE (the UX sweep's follow-ups): the frame's bar
  // is a line of text here, because the page draws its own `<h1>` (`Layout`'s
  // OWN_H1_PREFIXES), so the read's two other states draw it too.
  const title = <h1 className="text-2xl font-bold text-gray-900">{t('connections.title')}</h1>;
  if (isLoading) {
    return (
      <div className="space-y-4">
        {title}
        <p className="text-gray-500">{t('common.loading')}</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="space-y-4">
        {title}
        <p className="text-red-700">{serverMessage(error)}</p>
      </div>
    );
  }

  const groups = [
    { id: 'accounts-sources', titleKey: 'connections.sources', rows: (data ?? []).filter((c) => c.role === 'source') },
    { id: 'accounts-targets', titleKey: 'connections.targets', rows: (data ?? []).filter((c) => c.role === 'target') },
  ] as const;

  /* THE PAGE THE OTHERS ARE (2026-10-05): its title and the sentence under it
     on the paper, its one action beside them, and each group a white card,
     as Migrations, Needs you and Team are. It had been a narrower column of
     its own, the rows drawn straight on the page. */
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          {title}
          <p className="mt-1 text-gray-600">{t('connections.intro')}</p>
        </div>
        {!adding && (
          <button
            ref={addButton}
            type="button"
            onClick={() => setAdding(true)}
            className="flex min-h-[44px] items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-5 h-5 mr-2" aria-hidden="true" />
            {t('connections.add')}
          </button>
        )}
      </div>

      <AddConnection open={adding} onClose={() => setAdding(false)} onAdded={() => void refetch()} heading={addHeading} />

      {removed && (
        <div role="status" className={`text-sm border rounded-lg p-3 ${removalText(t, removed.answer).tone}`}>
          <strong>{removed.name}</strong> {t('connections.removed.done')}{' '}
          <span>{removalText(t, removed.answer).text}</span>
        </div>
      )}

      {(data ?? []).length === 0 ? (
        <p className="bg-white rounded-lg border border-gray-200 p-6 text-gray-600">{t('connections.none')}</p>
      ) : (
        groups
          .filter((group) => group.rows.length > 0)
          .map((group) => (
            <section
              key={group.id}
              aria-labelledby={group.id}
              className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6"
            >
              <h2 id={group.id} className="text-lg font-semibold text-gray-900">
                {t(group.titleKey)}
              </h2>
              <ul className="divide-y divide-gray-200">
                {group.rows.map((c) => (
                  <Row
                    key={c.id}
                    connection={c}
                    onChanged={() => void refetch()}
                    onRemoved={(answer) => setRemoved({ name: c.displayName, answer })}
                  />
                ))}
              </ul>
            </section>
          ))
      )}
    </div>
  );
};

export default Connections;
