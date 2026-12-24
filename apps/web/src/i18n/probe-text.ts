// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A probe result in the reader's language — except the half that is not ours
 * (workplan 0080; 0068 T10d asked for exactly this).
 *
 * The owner met *Connected. 12 folders visible.* in a Dutch UI and reported
 * it. The naive fix — translate the probe result — is wrong, and the reason
 * is the whole design: half of what a probe returns is the PROVIDER's. When
 * Dropbox answers `invalid_client`, that string is the one you paste into
 * their console, and a Dutch rendering of it would be a Dutch rendering of
 * somebody else's identifier (rule 9, `docs/i18n-prose-boundary.md`).
 *
 * So the probe now says whose words these are, as a code plus data, and this
 * is where that gets read: our codes become dictionary sentences, and
 * `providerRefused` falls through to the verbatim text. A result with no
 * outcome at all — an older API, a cached response — also falls through, so
 * this can never render less than what arrived.
 *
 * `credentialsRefused` (workplan 0083) is the case that was on the wrong side
 * of that line: *dropbox source: clientId … are not set* reads like a
 * provider's error and is not one — we wrote it — so it was rendering verbatim
 * in a Dutch UI under a rule meant for somebody else's strings.
 */

import {
  inLocale,
  plainFailureText,
  type PlainFailure,
  REFUSED_LOGIN,
  refusalText,
  DOMAIN_FOR_QUALIFICATION_KEY,
  QUALIFICATION_KEYS,
  type ProbeOutcome,
  type ProbeUnit,
  type QualificationKey,
  type QualificationReason,
  type RefusalLocale,
  type WhatHappenedAnswer,
  reasonEarnsASentence,
  soverinRecordOf,
  tlsVersionLabel,
  type TlsVersionSeen,
} from '@openmig/shared';
import type { StringKey } from './strings.ts';
import { DOMAIN_STRING_KEY } from './domain-words.ts';
import { formatBytes } from './bytes.ts';

type Translate = (key: StringKey, vars?: Readonly<Record<string, string | number>>) => string;

/**
 * One face of a stored qualification record, as the three functions below
 * read it. `volume` is absent from the capability line's own reading and
 * present in the other two; typed together because they are one row.
 */
interface QualifiedFace {
  readonly answer: 'yes' | 'no' | 'unknown';
  readonly reason?: QualificationReason;
  readonly detail?: string;
  /** The same in Dutch. Absent on a record stored before 2026-12-24, whose English is said then. */
  readonly detailNl?: string;
  readonly count?: number;
  readonly unit?: ProbeUnit;
  /**
   * The listing stopped at its cap, so `count` is a LOWER BOUND.
   *
   * This fact used to live in the headline (*Connected. At least 23 folders
   * visible.*) and nowhere else. When the headline stopped carrying a count
   * it would have gone with it — leaving a bounded number rendered exactly
   * like a complete one, which is the quiet kind of wrong this product is
   * built not to do. It rides the face now, beside the count it qualifies.
   */
  readonly floor?: boolean;
  readonly volume?: {
    readonly items?: number;
    readonly bytes?: number;
    readonly estimated?: boolean;
    readonly nativeFilesExcluded?: boolean;
    readonly unreadable?: number;
    readonly failed?: string;
  };
  /**
   * What happened at an address the tester typed, in parts, with the
   * reference the full text is under (0136 T3). `detail` is the server's
   * English for the same thing; `saidText` says it in the reader's language.
   */
  readonly said?: WhatHappenedAnswer;
  /** Beside `said`: it was the sign-in the server refused, which is said plainly first (2026-12-23). */
  readonly refusedLogin?: true;
  /** What a provider's own service answered, in parts (2026-11-25): said in the reader's language. */
  readonly plain?: PlainFailure;
}

/**
 * A stored record's faces — PARTIAL, and that is the contract rather than a
 * looseness.
 *
 * Every qualification written before 2026-09-03 has four faces, because that
 * is how many there were; the browser reads those rows for as long as their
 * connections go untested (workplan 0113 T5). A total `Record` would have had
 * this code walk five keys over four-key JSON and throw on the first old row
 * — the fifth-domain failure this workplan exists to stop, landing in the one
 * layer with no compiler to catch it, since the record arrives over the wire.
 */
type QualifiedDomains = Partial<Record<QualificationKey, QualifiedFace>>;

/**
 * The word for one face. The record says `mail` where the rest of the product
 * says `email`; shared owns that mapping and `DOMAIN_STRING_KEY` owns the
 * word. The three functions below kept a label map each until T5 — three
 * copies of four domains, which is how a fifth face reached the record while
 * every line on screen still listed four.
 */
function faceLabel(face: QualificationKey): StringKey {
  return DOMAIN_STRING_KEY[DOMAIN_FOR_QUALIFICATION_KEY[face]];
}

/**
 * A FACE THE RECORD DOES NOT MENTION IS UNMEASURED, not missing.
 *
 * `?`, not omission and not a no: shared's `qualifiedAnswerFor` already says
 * a face with no well-formed answer must be treated exactly like `unknown`,
 * and one rule read the same way at every door is why it was written down
 * once. The line then carries the unmeasured hint, and the remedy is the Test
 * button the reader is already looking at.
 */
const UNMEASURED_FACE: QualifiedFace = { answer: 'unknown', detail: '' };

function faceOf(domains: QualifiedDomains, face: QualificationKey): QualifiedFace {
  return domains[face] ?? UNMEASURED_FACE;
}

/** The counted noun, in the right number. */
function unitWord(t: Translate, unit: ProbeUnit, count: number): string {
  const suffix = count === 1 ? 'one' : 'many';
  return t(`probe.unit.${unit}.${suffix}` as StringKey);
}

/** A sentence ends with a stop, so the reference after it reads as its own. */
function stopped(sentence: string): string {
  return /[.!?…]$/.test(sentence) ? sentence : `${sentence}.`;
}

/**
 * WHAT HAPPENED AT AN ADDRESS THE TESTER TYPED, in the reader's language
 * (workplan 0136 T3).
 *
 * The managed API answers a Test at a typed address from its parts: a status,
 * a server's own words only when they came as an error document we know, or
 * what kind of failure it was. It keeps the parts beside its English sentence,
 * with the reference that finds the full text in its log, and this says the
 * same thing in the reader's language. The server's words stay as they came
 * (rule 9); the sentence around them is ours.
 *
 * Null without a reference: the parts are then not an answer of the managed
 * API's (the appliance, whose owner reads the full text, or a record stored
 * before), and the caller shows the text it has, as before.
 */
export function saidText(t: Translate, said: WhatHappenedAnswer | undefined): string | null {
  if (!said?.reference) return null;
  const sentence = ((): string => {
    switch (said.kind) {
      case 'answered': {
        const who = said.protocol === 'imap' ? t('probe.said.mailServer') : t('probe.said.server');
        if (said.providerWords !== undefined) {
          return stopped(
            said.status === undefined
              ? t('probe.said.answeredWordsNoStatus', { who, words: said.providerWords })
              : t('probe.said.answeredWords', { who, status: said.status, words: said.providerWords }),
          );
        }
        return said.status === undefined
          ? t('probe.said.answeredOtherNoStatus', { who })
          : t('probe.said.answeredOther', { who, status: said.status });
      }
      case 'unreachable':
        return t('probe.said.unreachable');
      case 'certificate':
        return t('probe.said.certificate');
      case 'insideOurNetwork':
        return t('probe.said.insideOurNetwork');
      case 'tooLarge':
        return t('probe.said.tooLarge');
      case 'unknown':
        return t('probe.said.unknown');
    }
  })();
  return `${sentence} ${t('probe.said.reference', { reference: said.reference })}`;
}

/**
 * What a server answered, after our own sentence where it turned the sign-in
 * down (2026-12-23). Alone, its words are a status code or a mail server's
 * line, which is what somebody who mistyped a password used to read.
 */
function afterRefusedLogin(refusedLogin: true | undefined, words: string, locale: RefusalLocale): string {
  return refusedLogin ? `${inLocale(REFUSED_LOGIN, locale)} ${words}` : words;
}

/**
 * The sentence to show for a probe result.
 *
 * `fallback` is the server's own English (`detail` or `reason`) and is what
 * comes back whenever the outcome is the provider's or is missing — never a
 * blank, and never a worse sentence than the one that arrived.
 */
export function probeText(
  t: Translate,
  outcome: ProbeOutcome | undefined,
  fallback: string,
  locale: RefusalLocale = 'en',
  said?: WhatHappenedAnswer,
  plain?: PlainFailure,
  refusedLogin?: true,
): string {
  // An address the tester typed, answered from its parts (0136 T3): ours,
  // whatever code the outcome carries, and said before the code is read.
  const fromParts = saidText(t, said);
  if (fromParts !== null) return afterRefusedLogin(refusedLogin, fromParts, locale);
  // A provider's own service, from its status and words, never its body
  // (2026-11-25): the same words as the API's `reason`, in this language.
  if (plain) return inLocale(plainFailureText(plain), locale);
  if (!outcome) return fallback;
  switch (outcome.code) {
    case 'connected':
      // JUST "CONNECTED." (2026-09-07). This used to read *Connected. 23
      // folders visible.* — one face's count, whichever the probe reached
      // first, above a Found line that already listed every face with its
      // own. The owner, on his own cards: *"why next to 'connected' only
      // part of what we know? leave that, since we mention what is
      // measured."* Worse than redundant on a target: *Connected. 0
      // collections visible.* read as a failure over a Found line saying
      // Email 6 folders.
      //
      // The count is not lost — `measuredText` has always carried it, per
      // face. What WAS only here is the cap: a listing that stopped early
      // saw at least this many, and `probe.measured.atLeast` now says so
      // beside the number rather than above it.
      return t('probe.connected');
    case 'connectedSession':
      return t('probe.connectedSession');
    case 'targetStatus': {
      const answered = t('probe.targetStatus', { url: outcome.url, status: outcome.status });
      return outcome.status === 401
        ? afterRefusedLogin(true, answered, locale)
        : `${answered} ${t('probe.targetStatus.check')}`;
    }
    case 'noProbe':
      return t('probe.noProbe', { kind: outcome.kind });
    case 'timedOut':
      // Ours: unknown, not refused — the credentials may be fine.
      return t('probe.timedOut', { seconds: outcome.seconds });
    case 'waitingForPerson':
      // A person's sign-in account whose sign-in none of their migrations
      // holds yet (0174 §8.2): nothing is wrong, and nothing was probed.
      return t('probe.waitingForPerson', { person: outcome.person });
    case 'countedAtPreflight':
      // Ours: unknown, and nothing is wrong. An archive inside the migration's
      // own file target has no target to be read through until a migration
      // names one (0116 T4).
      return t('probe.countedAtPreflight');
    case 'fewerParts':
      // Ours: the folder holds fewer parts than the person said Apple gave
      // them (0171 T2). Adding the missing part answers it.
      return t('account.archiveProvider.apple.fewerParts', { found: outcome.found, expected: outcome.expected });
    case 'tlsOlderThanWeAccept':
      // OURS (workplan 0185 T2): Microsoft, Google or Dropbox answered below
      // TLS 1.3 and nothing was sent. The pair rides on the outcome, written
      // beside its English in `@openmig/shared`, so the appliance says it too.
      return locale === 'nl' ? outcome.reasonNl : outcome.reason;
    case 'credentialsRefused':
      // OURS, so it gets translated — the opposite of the case below, and the
      // distinction the outcome exists to carry. The field names inside the
      // sentence are still verbatim in both languages: they are the literal
      // thing the operator has to go and set (workplan 0083).
      return refusalText(outcome.refusal, locale);
    case 'providerRefused':
      // Theirs. Verbatim, always — this is the string somebody pastes into a
      // provider's console, and the only thing translating it could do is
      // make it useless. Ours may come before it, never instead of it.
      return afterRefusedLogin(refusedLogin, fallback, locale);
    default:
      return fallback;
  }
}

/**
 * WHAT A TEST'S CONNECTIONS USED (workplan 0185 T2; ADR-0037 decision 5: the
 * negotiated version surfaced, not logged and lost). One line: each host the
 * Test reached, as the API named it (a finding, the same in both languages),
 * and its TLS version as people write it, or that it was not encrypted.
 *
 * Null when the answer names no connection: a Test refused before it
 * connected, or an API from before the field, so a screen renders no empty
 * lead.
 */
export function tlsText(t: Translate, tls: readonly TlsVersionSeen[] | undefined): string | null {
  if (!tls || tls.length === 0) return null;
  const parts = tls.map(({ host, version }) => `${host} ${tlsVersionLabel(version) ?? t('probe.tls.none')}`);
  return `${t('probe.tls.lead')} ${parts.join(' · ')}`;
}

/**
 * WHOSE SIGN-IN AN ACCOUNT HOLDS, where a door found that to be news
 * (2026-12-23, workplan 0108 T8 (e)): another account's than the one it is
 * saved as, with the way to put it right, or whose it is where the account has
 * no address of its own. Null when there is nothing to say.
 */
export function signInText(
  t: Translate,
  signIn: { readonly signedInAs: string; readonly named?: string } | undefined,
): string | null {
  if (!signIn) return null;
  const account = signIn.signedInAs;
  return signIn.named === undefined
    ? t('connections.signIn.whose', { account })
    : t('connections.signIn.another', { account, named: signIn.named, button: t('connections.reconnect') });
}

/**
 * WHAT THIS CONNECTION CARRIES — the names, and nothing else (2026-09-07).
 *
 * This line used to mark every face the record mentions: *Email ? · Calendar
 * ✓ 1 calendar · Contacts ✓ 1 address book · Files ✓ 4 folders · Tasks ✓ 0
 * task lists — '?' is unmeasured*. Five faces, three marks, two units and a
 * disclaimer, to say that a Nextcloud carries four things.
 *
 * The owner read that on his own card and asked for the obvious: **list what
 * it carries.** A face that is not a `yes` is not a capability, and marking
 * its absence costs a reader more than it tells them — the more domains this
 * product supports, the longer the line of things a connection is not.
 *
 * So the marks are gone with the faces they marked. `✓` is implied by being
 * on the line at all, and the counts moved off it (see `measuredText`) so
 * that "what" and "how much" are one question each rather than one and a
 * half. What is NOT on the line is explained underneath, but only where a
 * person can act on it — `qualificationEvidence` owns that judgement.
 *
 * Returns null when nothing was measured as carried, so a caller renders no
 * empty lead; the evidence lines still speak, and a record that never
 * qualified says so through `probe.qualify.none`.
 */
export function qualificationText(
  t: Translate,
  qualification:
    | { domains: QualifiedDomains; soverin?: unknown }
    | undefined,
): string | null {
  if (!qualification) return null;
  const carried = QUALIFICATION_KEYS.filter(
    (domain) => faceOf(qualification.domains, domain).answer === 'yes',
  );
  if (carried.length === 0) return null;
  const line = `${t('probe.qualify.lead')} ${carried.map((d) => t(faceLabel(d))).join(' · ')}`;
  // WHICH KIND OF SOVERIN MAILBOX (workplan 0175 §5.5): one card serves both,
  // and the line says which the Test found, in the provider's own words. A
  // kind not told apart is said under the card (`qualificationEvidence`).
  const kind = soverinRecordOf(qualification)?.kind;
  if (kind === 'personal') return `${t('probe.soverin.personal')} ${line}`;
  if (kind === 'suite') return `${t('probe.soverin.suite')} ${line}`;
  return line;
}

/**
 * THE SENTENCES A PERSON CAN ACT ON, and only those (2026-09-07).
 *
 * Every unmeasured face used to get a line here. That was right when `?` meant
 * one thing — Google's own words naming an API to switch on, which the owner
 * needed on a phone that has no hover. It stopped being right when the same
 * mark started covering faces nobody ever asked about: a Nextcloud target
 * explaining, in three lines above the fold, that it carries no mail server
 * address.
 *
 * `reasonEarnsASentence` decides, in shared, so this screen and the wizard and
 * the appliance's report cannot form three opinions about one record. What
 * survives is `refused` (we asked, something said no, the words are the
 * remedy) and `incomplete` (a field is missing and the sentence names it).
 * What goes silent is `structural` (a Dropbox is not a calendar), `notAskable`
 * (this row has no such face to ask about) and `notGranted` — the last on the
 * owner's instruction, and sound because the consent door will not store a
 * partial grant, so an ungranted face is one nobody ticked.
 *
 * A failed MEASURE speaks WHERE THE MEASURES DO, and nowhere else — the
 * `measures` option, added when the connection card dropped its `Found:` line
 * (owner, 2026-09-07). The face answered, so it is on the carry line; what
 * failed is the number beside it, and a sentence explaining a missing number
 * under a card that shows no numbers explains nothing. The Test panel and the
 * wizard still render both, together, which is the only place either half
 * means anything.
 */
export function qualificationEvidence(
  t: Translate,
  qualification:
    | { domains: QualifiedDomains; soverin?: unknown }
    | undefined,
  options: { readonly measures?: boolean; readonly locale?: RefusalLocale } = {},
): string[] {
  if (!qualification) return [];
  const measures = options.measures !== false;
  const locale = options.locale ?? 'en';
  const lines: string[] = [];
  // A Soverin mailbox whose kind the Test could not tell (workplan 0175
  // §5.5): said plainly, with the words of what failed verbatim, because
  // they are the remedy. A personal one's files are a reasoned no worth the
  // person's time: a Suite licence is what adds them (§6).
  const soverin = soverinRecordOf(qualification);
  if (soverin?.kind === 'unknown') {
    const reason = locale === 'nl' ? (soverin.reasonNl ?? soverin.reason) : soverin.reason;
    lines.push(reason ? `${t('probe.soverin.unknown')} ${reason}` : t('probe.soverin.unknown'));
  }
  if (soverin?.kind === 'personal' && faceOf(qualification.domains, 'file').answer === 'no') {
    lines.push(`${t(faceLabel('file'))}: ${t('probe.soverin.personalFiles')}`);
  }
  for (const domain of QUALIFICATION_KEYS) {
    const d = faceOf(qualification.domains, domain);
    // A face that answered needs no explanation for not answering; only its
    // measure can still have failed, which the second arm covers.
    if (d.answer !== 'yes' && d.detail && reasonEarnsASentence(d.reason)) {
      // Refused at an address the tester typed (0136 T3): said from its
      // parts, in the reader's language, as the server's `detail` says it.
      const answered = saidText(t, d.said);
      const fromParts = answered === null ? null : afterRefusedLogin(d.refusedLogin, answered, locale);
      const said =
        fromParts !== null
          ? t('probe.said.unmeasured', { sentence: `${fromParts.charAt(0).toLowerCase()}${fromParts.slice(1)}` })
          : d.plain
            // A provider's own service (2026-11-25): its status and words,
            // in the reader's language, after the data type's name.
            ? inLocale(plainFailureText(d.plain), locale)
            // The measure's own sentence, in both languages since 2026-12-24.
            : locale === 'nl' ? (d.detailNl ?? d.detail) : d.detail;
      lines.push(`${t(faceLabel(domain))}: ${said}`);
    } else if (measures && d.volume?.failed) {
      lines.push(`${t(faceLabel(domain))} — ${t('probe.measured.failed')}: ${d.volume.failed}`);
    }
  }
  return lines;
}

type Measured = { domains: QualifiedDomains };

/**
 * HOW MUCH EACH CARRIED FACE HOLDS — collections and volume on one line
 * (2026-09-07, replacing the split that shipped 2026-09-02).
 *
 * The counts used to live on the capability line — *Calendar ✓ 1 calendar* —
 * and the volumes on their own line below it. That put two kinds of number in
 * two places for no reason a reader could see: the collection count was
 * EVIDENCE that the tick was real, which is a fine thing for it to be and not
 * a thing anybody reads it as. On screen it is a quantity, and quantities
 * belong together.
 *
 * So the capability line answers "what", this one answers "how much", and a
 * face appears here once with everything known about it: *Files 4 folders,
 * 3.8 GB*. Only carried faces appear — a face that is not a `yes` has no
 * quantity to report and is not on the line above either.
 *
 * A face that answered with NOTHING says so in words. "Tasks ✓ 0 task lists"
 * read as a contradiction and was not one: zero collections is a real answer
 * and the protocol works. `Tasks none` keeps the fact and drops the argument.
 *
 * Counts are formatted for the reader's locale; an extrapolated byte figure
 * carries ≈ and an exact one does not, because the difference is the honesty
 * of the number.
 */
export function measuredText(
  t: Translate,
  qualification: Measured | undefined,
  locale: RefusalLocale = 'en',
): string | null {
  if (!qualification) return null;
  const numberFormat = new Intl.NumberFormat(locale === 'nl' ? 'nl-NL' : 'en-GB');
  const parts: string[] = [];
  for (const domain of QUALIFICATION_KEYS) {
    const face = faceOf(qualification.domains, domain);
    if (face.answer !== 'yes') continue;
    const bits: string[] = [];
    // WHAT THE PROTOCOL ANSWERED WITH, first: the collections are the coarse
    // shape of the account, and the volume the fill inside it.
    if (face.count !== undefined && face.unit) {
      const counted = `${numberFormat.format(face.count)} ${unitWord(t, face.unit, face.count)}`;
      bits.push(
        face.count === 0
          ? t('probe.found.none')
          : face.floor
            // A cap the listing hit, said where the number is. "23 folders"
            // and "at least 23 folders" are different claims about the same
            // account, and only one of them is true here.
            ? t('probe.measured.atLeast', {
                count: numberFormat.format(face.count),
                unit: unitWord(t, face.unit, face.count),
              })
            : counted,
      );
    }
    const v = face.volume;
    if (v && !v.failed) {
      if (v.items !== undefined) {
        const key: StringKey =
          domain === 'mail'
            ? v.items === 1
              ? 'probe.measured.message.one'
              : 'probe.measured.message.many'
            : domain === 'contact'
              ? v.items === 1
                ? 'probe.measured.card.one'
                : 'probe.measured.card.many'
              : v.items === 1
                ? 'probe.measured.item.one'
                : 'probe.measured.item.many';
        bits.push(t(key, { count: numberFormat.format(v.items) }));
      }
      if (v.bytes !== undefined) {
        bits.push(`${v.estimated ? '≈ ' : ''}${formatBytes(v.bytes, locale)}`);
      }
      if (v.nativeFilesExcluded) bits.push(`(${t('probe.measured.driveNote')})`);
      // BESIDE THE COUNT, NOT INSTEAD OF IT (2026-09-07). "0 cards" and "0
      // cards, 25 could not be read" are different facts, and the owner read
      // the first on a live account without being able to tell which it was.
      if (v.unreadable !== undefined && v.unreadable > 0) {
        bits.push(
          t(
            v.unreadable === 1
              ? 'probe.measured.unreadable.one'
              : 'probe.measured.unreadable.many',
            { count: numberFormat.format(v.unreadable) },
          ),
        );
      }
    }
    if (bits.length > 0) parts.push(`${t(faceLabel(domain))} ${bits.join(', ')}`);
  }
  if (parts.length === 0) return null;
  return `${t('probe.measured.lead')} ${parts.join(' · ')}`;
}
