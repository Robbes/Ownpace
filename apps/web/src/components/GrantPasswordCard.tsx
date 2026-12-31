// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE OWN-PASSWORD CARD on a person's grant page (workplan 0174 T4: §5.2,
 * §5.7, §5.8). The person types the password of their own account, and it
 * never passes through whoever set up the migration.
 *
 * ## What it shows before the box, and why (§5.8, D3)
 *
 * A link that asks for a password is shaped exactly like phishing (ADR-0035
 * *Consequences*). So before the box, the card says three things:
 * - where the password goes: the server it is tried against, with its
 *   registrable domain in bold, and that only the person's own provider's
 *   server deserves it. For a provider that publishes its servers (Apple)
 *   it says that this is the provider's own server.
 * - D3's warning (the owner, 2026-11-25), when the route found the server is
 *   neither the address's domain nor one of its MX hosts' domains. It is a
 *   warning and never a refusal: the person decides.
 * - who will see the password: nobody, the one who asked included; and what
 *   Ownpace never does.
 *
 * ## What the person fills, and what they only read (§5.2, D2)
 *
 * The fields come from the API's `fields`, built from the one field table
 * (`credentialFieldsFor`). The owner's fields are shown with their values as
 * text, never as boxes. The person's fields are boxes, with the descriptor's
 * own label, hint, placeholder and autofill, so this card and the owner's form
 * cannot word one field two ways. A secret is `type="password"`, with *Show*
 * where the descriptor offers it. The box itself is `CredentialInput`, which
 * the member's forms draw too, so that a phone is asked the same of all three
 * (workplan 0189 T11).
 *
 * ## How it is sent (§5.3, §5.6, §7.3)
 *
 * By `fetch` (`grantApi.putPassword`), as a JSON body of a `PUT`. The page's
 * policy has `form-action 'none'`, and the form is never submitted: its submit
 * event is stopped, and no box has a `name`, so there is nothing a browser
 * could put into a URL. After every answer but two the boxes are emptied, and
 * nothing on the page keeps the password.
 *
 * ## What it says after (§5.7)
 *
 * Only the category, in the person's language: refused (with the tries left),
 * not reachable (no try counted), a face refused, or locked after five tries.
 * Never the server's own words.
 *
 * ## The box after an answer (workplan 0189 T15, finding F27)
 *
 * A review on a phone found three things after an answer that leaves the form
 * on screen. The focus was nowhere: the box is disabled while the password is
 * checked, and a browser drops the focus of a box that goes dark. The
 * sentence stood under the button, where a phone's keyboard lies over it. And
 * the box was emptied even when the server could not be reached, so an app
 * password of sixteen characters was typed again for a fault that was not the
 * person's.
 *
 * - THE SENTENCE STANDS AT THE BOX, between the boxes and the button, and the
 *   first password box is described by it (`aria-describedby`, after the
 *   box's own line). A screen reader says it with the box's name.
 * - THE FOCUS GOES BACK INTO THAT BOX, and the sentence is brought into view
 *   with it. Enter in the box sends the form, so a try again is one key.
 * - AFTER *NOT REACHABLE* THE BOXES KEEP WHAT WAS TYPED (the owner,
 *   2026-12-27, which changes 0174 §5.7 for this one answer). The server was
 *   at fault and the password was never judged. It is kept where it was
 *   typed, in this card's own state, and written nowhere.
 * - AND AFTER AN ANSWER THAT NEVER CAME (the owner, 2026-12-29: *"yes, keep
 *   what was typed also when the page got no answer at all"*). The connection
 *   dropped or the request timed out, and the sentence says to check the
 *   connection and try again. Nobody can say whether that password was
 *   judged: where it was, and was refused, the next press may count a second
 *   try, and the sentence it then gets says so with the tries left. After
 *   every other answer the boxes are emptied as before.
 * - A PASSWORD THAT WAS SHOWN IS MASKED AGAIN after any answer. *Not
 *   reachable* says to try again in a few minutes, and a phone lies on a table
 *   for those minutes.
 */

import React from 'react';
import { AlertTriangle, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import type { DiscoveryDomain } from '@openmig/shared';
import {
  grantApi,
  type GrantServer,
  type PasswordAnswer,
  type PasswordKind,
  type PersonField,
  type PersonGrantCard,
} from '../services/grant-service.ts';
import { useT, useFormatters, useLocale } from '../i18n/index.tsx';
import { CredentialInput } from './CredentialInput.tsx';
import { PersonsFact, PersonsFacts } from './PersonsFacts.tsx';
import type { StringKey } from '../i18n/strings.ts';
import { DOMAIN_STRING_KEY } from '../i18n/domain-words.ts';

/** The tries a link gives each account (0174 §5.5, D4). Fewer than this is said on the card. */
export const TRIES_PER_LINK = 5;

/**
 * A provider's own name, for a kind that names one. A generic protocol kind
 * names none: its server is whoever the owner typed. Brand names, never
 * translated.
 */
const PROVIDER_NAME: Readonly<Partial<Record<PasswordKind, string>>> = {
  apple: 'Apple',
  soverin: 'Soverin',
  nextcloud: 'Nextcloud',
  cirrux: 'Cirrux',
  infomaniak: 'Infomaniak',
};

/** The kinds whose provider refuses the password the person signs in with: a refusal says to use an app password. */
const APP_PASSWORD_ONLY: ReadonlySet<PasswordKind> = new Set(['apple', 'cirrux', 'nextcloud']);

/**
 * The provider's own help, per kind (§5.2's last column). Apple and Nextcloud
 * fold their steps under a question; Cirrux and Infomaniak say theirs under
 * the box, through the descriptor's hint; every other kind gets the one line.
 */
const HOW: Readonly<Partial<Record<PasswordKind, { readonly question: StringKey; readonly steps: StringKey }>>> = {
  apple: { question: 'grant.apple.how', steps: 'grant.apple.how.more' },
  nextcloud: { question: 'grant.nextcloud.how', steps: 'grant.nextcloud.how.more' },
};
const HINT_UNDER_THE_BOX: ReadonlySet<PasswordKind> = new Set(['cirrux', 'infomaniak']);

/**
 * A host with its registrable domain in bold: `imap.` then **example.com**. Whole host bold when the domain is not its tail.
 *
 * WHOLE ON A LINE WHERE IT FITS ONE (workplan 0189 T15). It broke wherever its
 * line ended, so the name the reader is asked to check stood as *example.n*
 * and *et*. Now it moves to the next line whole, and breaks only when it is
 * longer than a line.
 */
const BoldDomain: React.FC<{ host: string; domain: string | undefined }> = ({ host, domain }) => {
  if (domain && host !== domain && host.endsWith(`.${domain}`)) {
    return (
      <span className="font-mono wrap-anywhere" data-server-host={host}>
        {host.slice(0, host.length - domain.length)}
        <strong className="font-semibold text-gray-900">{domain}</strong>
      </span>
    );
  }
  return (
    <span className="font-mono wrap-anywhere" data-server-host={host}>
      <strong className="font-semibold text-gray-900">{host}</strong>
    </span>
  );
};

/** The hosts as one phrase of nodes, joined as the page's language joins a list. */
const Hosts: React.FC<{ server: GrantServer }> = ({ server }) => {
  const { list } = useFormatters();
  // The formatter joins markers, and each marker becomes its host's node.
  // A private-use character, which no host and no translation contains.
  const joined = list(server.hosts.map((_, i) => `\uE000${i}\uE000`));
  const parts = joined.split(/\uE000(\d+)\uE000/);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part === '' ? null : <React.Fragment key={i}>{part}</React.Fragment>;
        const h = Number(part);
        return <BoldDomain key={i} host={server.hosts[h]!} domain={server.domains?.[h]} />;
      })}
    </>
  );
};

/**
 * A sentence with `{server}` in it, the hosts drawn in place of the token.
 * The dictionary fills strings; this splits the filled sentence at a marker
 * no translation contains and puts the nodes between.
 */
const MARK = '\u0000';
function withServer(sentence: string, server: GrantServer): React.ReactNode {
  const [before, after] = sentence.split(MARK);
  return (
    <>
      {before}
      <Hosts server={server} />
      {after}
    </>
  );
}

/** One box the person fills: a password with *Show* where offered, or text. */
const PersonBox: React.FC<{
  field: PersonField;
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
  idBase: string;
  /** The id of the last answer's sentence, for the box it is said at. */
  saidId?: string | undefined;
  /** The box itself, for the card to give it the focus back. */
  inputRef?: React.Ref<HTMLInputElement> | undefined;
}> = ({ field, value, onChange, disabled, idBase, saidId, inputRef }) => {
  const t = useT();
  const id = `${idBase}-${field.key}`;
  const hintId = field.hintKey ? `${id}-hint` : undefined;
  // The box's own line first, then what the last try was answered.
  const describedBy = [hintId, saidId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="text-lg" data-person-field={field.key}>
      <label htmlFor={id} className="block text-gray-900 mb-1">
        {t(field.labelKey as StringKey)}
      </label>
      {/* The one box all three forms draw (workplan 0189 T11): no `name`, so
          nothing here can ever be serialised into a URL, and never marked as
          a new password, where a wrong try costs one of five. */}
      <CredentialInput
        id={id}
        field={field}
        value={value}
        onChange={onChange}
        words={{ show: t('grant.password.show'), hide: t('grant.password.hide') }}
        placeholder={field.placeholder}
        heldByTheBrowser
        disabled={disabled}
        describedBy={describedBy}
        inputRef={inputRef}
        // THE BOX AND ITS BUTTON, BESIDE EACH OTHER WHERE BOTH FIT (workplan
        // 0189 T15, F27). The box asked for the whole row and the button gave
        // way, so *Verbergen* stood 8 pixels out of it. Now the button is never
        // narrower than its word, and as wide for *Tonen* as for *Verbergen*,
        // so the row does not move at the press. Where the two do not fit, on
        // a phone of 320 pixels or with large text, the button goes under the
        // box, and the box has the row for a password of sixteen characters.
        rowClassName="flex flex-wrap gap-2"
        className="input flex-1 basis-[12rem] min-w-0 h-auto min-h-[44px] text-lg border-2 border-gray-600"
        buttonClassName="shrink-0 min-h-[44px] min-w-[6.5rem] px-3 text-base rounded-lg border-2 border-gray-600 text-gray-900"
      />
      {field.hintKey && (
        <p id={hintId} className="mt-1 text-base text-gray-800">
          {t(field.hintKey as StringKey)}
        </p>
      )}
    </div>
  );
};

export interface GrantPasswordCardProps {
  readonly link: string;
  readonly card: PersonGrantCard;
  /** Who asked, as the page names them; the organisation when the member is gone. */
  readonly askedBy: string;
  readonly organisation: string;
  /** The card's state as the page holds it: connected here, or the tries the last answer left. */
  readonly onAnswer: (ref: string, answer: PasswordAnswer) => void;
  /** Connected through this page, this visit. */
  readonly connectedHere: boolean;
  /** Tries as the last answer left them, over the read's. */
  readonly tries: { readonly left: number; readonly locked: boolean } | null;
}

/** The body of a password card: everything under its heading and migration lines. */
export const GrantPasswordCard: React.FC<GrantPasswordCardProps> = ({
  link,
  card,
  askedBy,
  organisation,
  onAnswer,
  connectedHere,
  tries,
}) => {
  const t = useT();
  const { locale } = useLocale();
  const { list } = useFormatters();
  const idBase = React.useId();
  const kind = card.provider as PasswordKind;
  const server: GrantServer = card.server ?? { hosts: [], published: false };
  const fields = card.fields ?? [];
  const owners = fields.filter((f) => f.who === 'owner');
  const persons = fields.filter((f) => f.who === 'person');
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [checking, setChecking] = React.useState(false);
  const [answer, setAnswer] = React.useState<PasswordAnswer | null>(null);
  const hostsText = server.hosts.length > 0 ? list(server.hosts) : card.account;
  // THE BOX AFTER AN ANSWER (F27, above). The answers so far: each one draws
  // the boxes anew, masked, and gives the first password box the focus.
  const [answers, setAnswers] = React.useState(0);
  const box = React.useRef<HTMLInputElement>(null);
  const said = React.useRef<HTMLParagraphElement>(null);
  React.useLayoutEffect(() => {
    if (answers === 0) return;
    // Nothing to do where the form went with the answer: connected, or locked.
    box.current?.focus({ preventScroll: true });
    // The sentence first, since it stands under the box, and then the box, so
    // a window too short for both shows the box.
    said.current?.scrollIntoView({ block: 'nearest' });
    box.current?.scrollIntoView({ block: 'nearest' });
  }, [answers]);

  if (connectedHere) {
    return (
      <p role="status" className="mt-3 flex items-center gap-2 text-lg font-medium text-green-900">
        <CheckCircle2 className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
        {t('grant.password.connected')}
      </p>
    );
  }
  if (tries?.locked === true || answer?.kind === 'locked') {
    return (
      <p role={answer?.kind === 'locked' ? 'alert' : undefined} className="mt-3 flex items-start gap-2 text-lg text-amber-900">
        <Lock className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
        <span>{t('grant.password.locked', { askedBy })}</span>
      </p>
    );
  }

  const submit = async (e: React.FormEvent) => {
    // Never submitted by the browser: the policy has `form-action 'none'`,
    // and the password belongs in a body, not a URL.
    e.preventDefault();
    if (checking) return;
    setChecking(true);
    setAnswer(null);
    const sent = Object.fromEntries(persons.map((f) => [f.key, values[f.key] ?? '']));
    const got = await grantApi.putPassword(link, card.ref, sent, locale);
    // Emptied after every answer but two: the form stays, empty (§5.7). After
    // *not reachable* the server was at fault and the password was never
    // judged, and after no answer at all nothing said it was wrong, so what
    // was typed stays where it was typed (F27, above).
    if (got.kind !== 'unreachable' && got.kind !== 'no_answer') setValues({});
    setChecking(false);
    setAnswer(got);
    setAnswers((n) => n + 1);
    onAnswer(card.ref, got);
  };

  const faces = (ds: ReadonlyArray<DiscoveryDomain>) =>
    list(ds.map((d) => t(DOMAIN_STRING_KEY[d]).toLocaleLowerCase(locale)));

  /** What the last answer says, by category only (§5.7). */
  const failure = (a: PasswordAnswer): string | null => {
    switch (a.kind) {
      case 'refused_login': {
        const refused = t('grant.password.refused', {
          server: hostsText,
          left: a.left ?? (tries?.left ?? TRIES_PER_LINK),
        });
        return APP_PASSWORD_ONLY.has(kind) ? `${refused} ${t('grant.password.refused.app')}` : refused;
      }
      case 'unreachable':
        return t('grant.password.unreachable', { server: hostsText, askedBy });
      case 'face_missing': {
        const line = t('grant.password.faceMissing', { server: hostsText, faces: faces(a.faces) });
        // The provider's line under the box that names the password it wants (Infomaniak's mail).
        const hint = persons.find((f) => f.secret && f.hintKey && f.key === 'mailPassword')?.hintKey;
        return hint ? `${line} ${t(hint as StringKey)}` : line;
      }
      case 'refusal':
        return a.sentence ? (locale === 'nl' ? a.sentence.nl : a.sentence.en) : t('link.unreadable');
      case 'no_answer':
        return t('link.unreachable');
      default:
        return null;
    }
  };
  const sentence = answer ? failure(answer) : null;
  const saidId = `${idBase}-said`;
  // The box the sentence is said at, and the focus goes back to: the first password.
  const first = persons.find((f) => f.secret) ?? persons[0];
  const left = tries?.left ?? TRIES_PER_LINK;
  const how = HOW[kind];
  const provider = PROVIDER_NAME[kind];

  return (
    <div className="mt-3" data-password-card={kind}>
      <p className="text-lg font-semibold text-gray-900 break-words">{t('grant.password.title', { account: card.account })}</p>

      {/* WHERE THE PASSWORD GOES, AND WHO SEES IT (§5.8, D3), before any box. */}
      <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg space-y-2 text-lg text-blue-950" data-anti-phishing>
        <p className="flex items-start gap-2">
          <ShieldCheck className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
          <span data-server-line>
            {server.published && provider
              ? withServer(t('grant.password.published', { provider, server: MARK }), server)
              : withServer(t('grant.password.server', { server: MARK }), server)}
          </span>
        </p>
        {!server.published && (server.notTheAddressMail?.length ?? 0) > 0 && (
          <p className="flex items-start gap-2 text-amber-900" data-not-the-address-mail={server.notTheAddressMail!.join(' ')}>
            <AlertTriangle className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
            <span>{t('grant.password.notAddressMail')}</span>
          </p>
        )}
        <p>{t('grant.password.nobody', { askedBy, organisation })}</p>
        <p>{t('grant.password.never')}</p>
      </div>

      {/* What the owner fixed (D2): shown, never a box. */}
      {owners.length > 0 && (
        <PersonsFacts className="mt-3" data-owner-fields>
          {owners.map((f) => (
            <PersonsFact
              key={f.key}
              label={t(f.labelKey as StringKey)}
              labels="long"
              valueClassName="break-all"
              valueAttributes={{ 'data-owner-field': f.key }}
            >
              {f.value}
            </PersonsFact>
          ))}
        </PersonsFacts>
      )}

      {how && (
        <details className="mt-3 text-lg">
          <summary className="inline-flex min-h-[44px] items-center cursor-pointer select-none underline text-gray-900">{t(how.question)}</summary>
          <p className="mt-1 text-gray-800">{t(how.steps)}</p>
        </details>
      )}
      {!how && !HINT_UNDER_THE_BOX.has(kind) && <p className="mt-3 text-lg text-gray-800">{t('grant.password.appPassword')}</p>}

      <form className="mt-3 space-y-3" onSubmit={(e) => void submit(e)} autoComplete="off">
        {persons.map((f) => (
          <PersonBox
            // Anew after each answer, so a password that was shown is masked again.
            key={`${f.key}:${answers}`}
            field={f}
            idBase={idBase}
            value={values[f.key] ?? ''}
            disabled={checking}
            onChange={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))}
            saidId={sentence !== null && f === first ? saidId : undefined}
            inputRef={f === first ? box : undefined}
          />
        ))}
        {/* At the boxes, before the press: where the eye is, and above a phone's keyboard. */}
        {sentence !== null && (
          <p ref={said} id={saidId} role="alert" className="text-lg text-amber-900">
            {sentence}
          </p>
        )}
        {left < TRIES_PER_LINK && answer === null && (
          <p className="text-lg text-gray-900">{t('grant.password.triesLeft', { left })}</p>
        )}
        <button
          type="submit"
          disabled={checking || persons.length === 0}
          data-main
          className="block w-full min-h-[60px] px-4 py-3 text-lg font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 break-words"
        >
          {t('grant.password.submit')}
        </button>
        {checking && (
          <p role="status" className="text-lg text-gray-800">
            {t('grant.password.checking', { server: hostsText })}
          </p>
        )}
      </form>
    </div>
  );
};

export default GrantPasswordCard;
