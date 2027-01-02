// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The §14.2 permission runbook (workplan 0029 T3).
 *
 * Turns T1's findings and T2's mapping table into the document an owner
 * actually reads before a cutover. Pure: it takes listings and renders
 * Markdown, so what it says can be tested without a tenant.
 *
 * TWO STRUCTURAL CHOICES, both about what a reader does with this.
 *
 * **Blind spots come FIRST, above the findings.** The instinct is to lead
 * with what was found, but a section headed "could not be inventoried" placed
 * under two pages of successful findings gets skipped — and it is the
 * dangerous half. Mailbox delegation is always in it (Graph does not expose
 * FullAccess or SendAs), and those are precisely the rights whose silent loss
 * on cutover day §14.2 exists to prevent.
 *
 * What the migration does not copy is no blind spot (2027-01-01). Nobody
 * looked there either, but nothing of it ends when this migration switches, so
 * it stands apart, at the end, and never under the sentence that says so.
 *
 * **`clean` never reads as `handled`.** §14.2's apply step is deferred by
 * owner decision, so a clean mapping means *this is what it corresponds to on
 * the target*, not *we will create it*. Every item in this document is a step
 * for a person, and the document says so before the first finding rather than
 * leaving `clean` to be read as done.
 */

import type { PermissionGrant, PermissionListing } from '@openmig/shared';
import { mapGrant, type CalendarTarget, type ReportLanguage } from './permission-map.ts';

/**
 * The reader's language (workplan 0144). English is the default and the
 * language every other caller reads; Dutch is what the Alpha's testers read.
 *
 * It covers the FRAME: headings, table headers and every sentence this module
 * writes, and the target each mapping names. It never covers the FINDING: an
 * address, a folder name, a right as the source names it (FullAccess, SendAs)
 * and a blind spot's reason are rendered exactly as they arrived.
 */
export type { ReportLanguage };

export interface PermissionSection {
  /** What this group of rights is, in the owner's terms. */
  readonly title: string;
  readonly listing: PermissionListing;
  /** The migration does not copy this kind of data, and the listing's reason is that sentence. */
  readonly notCopied?: boolean;
}

export interface PermissionReportInput {
  readonly sections: readonly PermissionSection[];
  /** Which migration this is, rendered into the header. */
  readonly mappingLabel?: string;
  /** ISO date, passed in rather than read: this module stays pure. */
  readonly generatedOn?: string;
  /**
   * A test migration's marker (workplan 0162): its rights were kept only on
   * the items whose own name carries it, and the header says so, beside the
   * migration's name. The Finish page's banner is not in the Markdown it
   * downloads, so the document says it itself.
   */
  readonly testMarker?: string;
  /**
   * What the TARGET will do with what this migration writes (0105 T0) —
   * will-do/cannot-do sentences MEASURED against the target, never assumed.
   * Rendered right after the header, before the blind spots: it answers the
   * owner's first question ("will this make noise?") before the document
   * asks them for any work. Omitted entirely when nothing was measured —
   * an empty section would read as "nothing to say", which is `unknown`
   * wearing a safe face.
   */
  readonly targetConduct?: readonly string[];
  /**
   * The language `targetConduct` is written in; English when omitted. The
   * target's measurements are English sentences today, so a Dutch report
   * says so under their heading rather than letting them pass as translated.
   */
  readonly targetConductLang?: ReportLanguage;
  /** The language of the frame; English when omitted. */
  readonly lang?: ReportLanguage;
  /** Where this migration's calendars go, which decides what a calendar's right becomes (`mapGrant`). */
  readonly calendars?: CalendarTarget;
}

/** Every fixed word the report says, in each language. */
const WORDS = {
  en: {
    title: '# Who can see what, and what happens to it',
    migration: '**Migration:**',
    generated: '**Generated:**',
    testOnly: (marker: string) =>
      `**Test migration:** only the rights on items whose own name contains ${codeSpan(marker)} are ` +
      'listed. Every other right in the account is left out.',
    nothingApplied:
      '**Nothing in this document has been applied, and nothing will be applied automatically.** ' +
      'Where a right has a clean equivalent in the new account, that equivalent is named — but ' +
      'creating it is a step for a person. This report is read-only by construction: it never ' +
      'writes to either account.',
    breaksQuietly:
      'Permissions are the part of a migration that breaks quietly. Mail, calendars and files ' +
      'move and you can see that they moved; a delegation that did not move shows up as ' +
      'somebody unable to do their job on the first Monday after you switch over.',
    conduct: '## What the new provider will do with what we write',
    conductInEnglish: '',
    // In a tester's words since 2026-10-16 (the owner): "could NOT be
    // inventoried" and "at cutover" were the developer's.
    blind: '## Read this first: what was NOT read',
    blindIntro:
      'Nobody looked at the rights below — that is not "there are none". Anything granted here ' +
      'stops working without warning when you switch over, unless you note it by hand.',
    blindInEnglish: '',
    found: '## What was found',
    noneFound: '_No rights were found in the categories that were read._',
    noneFoundBeside: 'Read the section above before concluding that nothing is shared.',
    // Of a migration of contacts alone, and of one whose readings all failed.
    nothingRead: '_Nothing was read, so there is nothing to list here._',
    fromOthers:
      'What somebody else shares with you is not listed here. The others who can open it do not come along to the ' +
      'new account.',
    apartInTheirs:
      'In a folder of somebody else, a file is shared separately, perhaps by you. That is not listed here, so look it ' +
      'up in the old account.',
    tableHead: '| What | Who | Right | In the new account |',
    viaLink: '_anyone with the link_',
    notStated: '_not stated_',
    byHand: '**by hand**',
    steps: '## The steps only you can do',
    noSteps:
      '_Nothing in the categories that were read needs a manual decision._ That is not the ' +
      'same as "nothing needs doing" — everything above still has to be created in the ' +
      'new account.',
    noStepsBeside: 'And nothing in the first section was read.',
    notCopied: '## Not part of this migration',
  },
  // The owner's conventions: short sentences, "u", *migratie*, and the app's
  // own words for the same things (postvak, rechten, het nieuwe account,
  // overstap, handmatig, iedereen met de link).
  nl: {
    title: '# Wie kan wat zien, en wat gebeurt ermee',
    migration: '**Migratie:**',
    generated: '**Gemaakt op:**',
    testOnly: (marker: string) =>
      `**Testmigratie:** alleen de rechten op items waarvan de eigen naam ${codeSpan(marker)} bevat, ` +
      'staan hierin. Alle andere rechten in het account zijn weggelaten.',
    nothingApplied:
      '**Niets in dit document is toegepast, en niets wordt vanzelf toegepast.** ' +
      'Heeft een recht een duidelijke tegenhanger in het nieuwe account, dan staat die erbij. ' +
      'Die aanmaken doet u zelf. Dit rapport leest alleen: het schrijft nooit naar het oude ' +
      'of het nieuwe account.',
    breaksQuietly:
      'Rechten zijn het deel van een migratie dat stil misgaat. E-mail, agenda\'s en bestanden ' +
      'worden gekopieerd, en u ziet dat ze er zijn. Een recht dat niet is meegegaan, merkt u ' +
      'pas als iemand op de eerste maandag nadat u bent overgestapt zijn werk niet kan doen.',
    conduct: '## Wat de nieuwe aanbieder doet met wat wij schrijven',
    conductInEnglish: 'Deze metingen staan nog in het Engels.',
    // The words #1605 gave the Sharing page and the blind spots themselves:
    // *Niet gelezen*, *noteer … zelf*, *zodra u overstapt*.
    blind: '## Lees dit eerst: wat NIET is gelezen',
    blindIntro:
      'Niemand heeft de rechten hieronder bekeken. Dat is iets anders dan "er zijn er geen". ' +
      'Wat hier is gegeven, werkt zonder waarschuwing niet meer zodra u overstapt, tenzij u ' +
      'het zelf noteert.',
    blindInEnglish: 'Een deel van de uitleg hieronder staat nog in het Engels.',
    found: '## Wat is gevonden',
    noneFound: '_Er zijn geen rechten gevonden in de onderdelen die zijn gelezen._',
    noneFoundBeside: 'Lees eerst het deel hierboven, voordat u concludeert dat er niets is gedeeld.',
    nothingRead: '_Er is niets gelezen, dus hier staat niets._',
    fromOthers:
      'Wat iemand anders met u deelt, staat hier niet bij. Wie er nog meer bij kan, gaat niet mee naar het nieuwe ' +
      'account.',
    apartInTheirs:
      'In een map van iemand anders is een bestand apart gedeeld, misschien door u. Dat staat hier niet bij, dus kijk ' +
      'het na in het oude account.',
    tableHead: '| Wat | Wie | Recht | In het nieuwe account |',
    viaLink: '_iedereen met de link_',
    notStated: '_niet vermeld_',
    byHand: '**handmatig**',
    steps: '## De stappen die alleen u kunt doen',
    noSteps:
      '_Niets in de onderdelen die zijn gelezen, vraagt een beslissing van u._ Dat is niet ' +
      'hetzelfde als "er hoeft niets te gebeuren". Alles hierboven moet u nog aanmaken in het ' +
      'nieuwe account.',
    noStepsBeside: 'En wat in het eerste deel staat, is niet gelezen.',
    notCopied: '## Hoort niet bij deze migratie',
  },
} as const satisfies Record<ReportLanguage, Record<string, string | ((marker: string) => string)>>;

/** Render the permission inventory as Markdown. Always returns a document. */
export function renderPermissionReport(input: PermissionReportInput): string {
  const lang = input.lang ?? 'en';
  const w = WORDS[lang];
  const out: string[] = [];
  const unread = input.sections.filter((s) => s.listing.kind === 'not_discoverable');
  const blind = unread.filter((s) => !s.notCopied);
  const notCopied = unread.filter((s) => s.notCopied);
  // A reason in the reader's language where one was written (`reasonNl`,
  // #1605); a provider's words or an error have none, and are said as they
  // came, with one sentence saying so rather than passing as translated.
  const reasonOf = ({ listing }: PermissionSection): { readonly reason: string; readonly translated: boolean } =>
    listing.kind !== 'not_discoverable'
      ? { reason: '', translated: true }
      : lang === 'nl' && listing.reasonNl !== undefined
        ? { reason: listing.reasonNl, translated: true }
        : { reason: listing.reason, translated: lang === 'en' };
  const found = input.sections.filter((s) => s.listing.kind === 'listed');

  out.push(w.title);
  out.push('');
  if (input.mappingLabel) out.push(`${w.migration} ${input.mappingLabel}  `);
  if (input.generatedOn) out.push(`${w.generated} ${input.generatedOn}  `);
  if (input.testMarker !== undefined) out.push(`${w.testOnly(input.testMarker)}  `);
  out.push('');
  out.push(w.nothingApplied);
  out.push('');
  out.push(w.breaksQuietly);
  out.push('');

  if (input.targetConduct && input.targetConduct.length > 0) {
    out.push(w.conduct);
    out.push('');
    if (w.conductInEnglish && (input.targetConductLang ?? 'en') !== lang) {
      out.push(w.conductInEnglish);
      out.push('');
    }
    for (const line of input.targetConduct) out.push(`- ${line}`);
    out.push('');
  }

  // Blind spots first, deliberately — see the module comment.
  if (blind.length > 0) {
    out.push(w.blind);
    out.push('');
    const said = blind.map((section) => ({ title: section.title, ...reasonOf(section) }));
    out.push(said.every((s) => s.translated) || !w.blindInEnglish ? w.blindIntro : `${w.blindIntro} ${w.blindInEnglish}`);
    out.push('');
    for (const section of said) {
      out.push(`### ${section.title}`);
      out.push('');
      out.push(section.reason);
      out.push('');
    }
  }

  const manual: Array<{ readonly grant: PermissionGrant; readonly target: string }> = [];

  out.push(w.found);
  out.push('');
  const total = found.reduce(
    (n, s) => n + (s.listing.kind === 'listed' ? s.listing.grants.length : 0),
    0,
  );
  // Pointed at only where it is there: a files-only migration whose files were
  // read has nothing that was not.
  const beside = (said: string, more: string): string => (blind.length > 0 ? `${said} ${more}` : said);
  // What nobody looked for was not *not found*, and no step follows from it.
  const nothingRead = found.length === 0;
  // Seen, and not among them: then it is not so that there are none.
  const apartInTheirs = found.some((s) => s.listing.kind === 'listed' && s.listing.apartInTheirs === true);
  if (total === 0 && !apartInTheirs) {
    out.push(nothingRead ? w.nothingRead : beside(w.noneFound, w.noneFoundBeside));
    out.push('');
  }
  if (apartInTheirs) {
    out.push(w.apartInTheirs);
    out.push('');
  }
  // Copied as well, and theirs to say who else has it (workplan 0052 T7).
  if (found.some((s) => s.listing.kind === 'listed' && s.listing.fromOthers === true)) {
    out.push(w.fromOthers);
    out.push('');
  }

  for (const section of found) {
    if (section.listing.kind !== 'listed' || section.listing.grants.length === 0) continue;
    out.push(`### ${section.title}`);
    out.push('');
    out.push(w.tableHead);
    out.push('|---|---|---|---|');
    for (const g of section.listing.grants) {
      const m = mapGrant(g, lang, input.calendars);
      // The grantee column says LINK rather than a name when there is no
      // person: "anyone with this link" is a different risk, and a blank
      // cell would read as an oversight.
      const who = g.viaLink ? w.viaLink : (g.grantee ?? w.notStated);
      const verdict = m.verdict === 'clean' ? m.target : `${w.byHand} — ${m.target}`;
      out.push(`| ${cell(g.on)} | ${cell(who)} | ${cell(g.role)} | ${cell(verdict)} |`);
      if (m.verdict === 'manual') manual.push({ grant: g, target: m.target });
    }
    out.push('');
  }

  if (!nothingRead) {
    out.push(w.steps);
    out.push('');
  }
  if (!nothingRead && manual.length === 0) {
    out.push(beside(w.noSteps, w.noStepsBeside));
    out.push('');
  }
  for (const item of manual) {
    out.push(`- **${item.grant.on}**${item.grant.grantee ? ` (${item.grant.grantee})` : ''} — ${item.target}`);
  }
  if (manual.length > 0) out.push('');

  if (notCopied.length > 0) {
    out.push(w.notCopied);
    out.push('');
    for (const section of notCopied) out.push(`- ${reasonOf(section).reason}`);
    out.push('');
  }

  return out.join('\n');
}

/**
 * Text as a Markdown code span, whatever backticks it holds: CommonMark's
 * fence one backtick longer than the text's longest run, with a space inside
 * it when the text has one. A test's marker is the operator's own text, and a
 * backtick is a printable character it may hold.
 */
function codeSpan(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  if (longest === 0) return `\`${text}\``;
  const fence = '`'.repeat(longest + 1);
  return `${fence} ${text} ${fence}`;
}

/** Keep a source's own words from breaking the table they sit in. */
function cell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}
