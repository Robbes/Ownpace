// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE THOUGHT, THEN A FULL STOP (the owner, 2026-12-27: *"Also make sure text
 * do not have the default AI LLM pitfalls, but sound normal human."*; workplan
 * 0189 T9).
 *
 * A review of the site and the app on 2026-12-27 found that what the words
 * say is good, and that in places their shape gives them away. The screens'
 * dictionary held 102 texts with a long dash and 294 with a semicolon. All 49
 * Dutch texts with a long dash had one in their English twin, and so did 123
 * of the 151 with a semicolon: the Dutch had been translated mark for mark.
 * Every mail subject carried the dash (*"Ownpace — een migratie wacht op
 * u"*). A relative's page said one aside between dashes four times. Twenty
 * Dutch texts opened a sentence with *Kon* and nobody in front of it, and a
 * word stood in capitals where a person stresses with the order of the words
 * (*"dit SOORT bestand"*). People know that sound by now. Where a screen asks
 * for trust (a password, a permission, the stop) it costs the most.
 *
 * The owner said yes to a style note of eleven lines that day,
 * `apps/web/src/i18n/VOICE.md`. This guard holds the lines of it that can be
 * counted, in every place it reads:
 *
 *  1. each area of the web dictionary, in both languages
 *     (`apps/web/src/i18n/strings/`), and the informal layer
 *     (`apps/web/src/i18n/informal.ts`);
 *  2. the mails (`packages/shared/src/notifications.ts`), what the server
 *     answers on a relative's pages
 *     (`packages/shared/src/link-holder-refusals.ts`, since workplan 0189
 *     T10) and the site's copy (`site/copy.mjs`): every string of three words
 *     or more, read by TypeScript's parser, so that a comment is never read;
 *  3. the site's pages (`site/pages/`) and the guides the app serves
 *     (`docs/guides/`): every line outside a code block and a comment.
 *
 * WHAT IT COUNTS, per file and per language: the texts with a long dash, with
 * a semicolon, with a colon that joins two sentences (four words or more on
 * each side, lower case after it), and with a sentence of more than
 * twenty-five words (not on a page of Markdown, where a table row or a list
 * is a line and no sentence). In Dutch
 * also the texts with a sentence that opens with *Kon*, and with *u heeft*
 * where the house form is *u hebt*. And the texts with a word in capitals
 * that is no abbreviation (`NO_STRESS`).
 *
 * A NUMBER HERE ONLY GOES DOWN. `HELD` has, for each file, what it carried on
 * 2026-12-27 less what has been mended since. A file it does not name is held
 * to nothing at all: a new area, a new page or a new guide starts clean. A
 * sentence that brings a mark back makes its file carry more than its number,
 * and the failure names every text in that file with the mark. A change that
 * mends a sentence lowers the number in the same change: the test fails on
 * less than it holds too, so that no room is left for the next one.
 *
 * A MAIL'S SUBJECT KEEPS ITS DASH. Asked on 2026-12-28, the owner answered:
 * *"mail's subject keep its dash: yes"*. In *Ownpace — een migratie wacht op
 * u* the dash parts the sender's name from what the mail is about. It joins
 * no two thoughts, which is what the note's second line is about. So a text
 * that opens with *Ownpace —* and holds no other dash is not counted
 * (`isSubjectWithItsDash`). The mails carried 40 texts with a dash that day,
 * and 36 of them were subjects.
 *
 * NOT READ. The legal texts (`site/legal/`): they are version 1.0 and the
 * owner's, and a legal text may sound like one. The operator's screens,
 * which are English only and no tester's. The server's other sentences (the
 * operating contract, the scope manifest and the files like them): such a
 * file joins `HELD` in the change that first mends it, as the refusals on a
 * relative's pages did. Test files, which quote what they forbid.
 *
 * NO COUNT OF A TEXT'S LENGTH. The review proposed to hold the texts of more
 * than sixty words to a number as well. Of the 39 the screens had, 33 open
 * under a word (`.why`, `.more`, `.detail`), and such a text has no budget,
 * by the owner's rule of workplan 0118: nobody reads it until they ask. So
 * the sentence is counted, which is the note's own sixth line, and the text
 * is left to `apps/web/src/i18n/words-that-fit-on-one-line.unit.test.ts`.
 *
 * WHAT NO COUNT CAN HOLD is whether a sentence sounds like a person. For that
 * the note's last line stands: read it aloud.
 *
 * With `HELD` empty it failed on bc8418d for 59 of the 62 files it reads. The
 * three that passed carried none of the marks: one area of the dictionary
 * (`apps/web/src/i18n/strings/one-page.ts`) and the site's two gift pages.
 * With that day's numbers it passed, and a long dash put by hand into a
 * sentence of `apps/web/src/i18n/strings/gifts.ts` made it fail and name the
 * sentence.
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import { NL_JE } from '../apps/web/src/i18n/informal.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** What is counted. */
export const MARKS = ['dash', 'semicolon', 'colon', 'long', 'kon', 'uHeeft', 'capitals'] as const;
export type Mark = (typeof MARKS)[number];
export type Counts = Partial<Record<Mark, number>>;

/** The note's line a mark breaks, in the words a failure shows. */
const SAYS: Readonly<Record<Mark, string>> = {
  dash: 'a long dash. The note: "No long dash and no semicolon." Give the aside a sentence of its own, or leave it out.',
  semicolon: 'a semicolon. The note: "One thought, then a full stop."',
  colon: 'a colon that joins two sentences. The note: "A colon only before a list or an example."',
  long: 'a sentence of more than twenty-five words. The note: "Twenty-five words at most in a sentence on a screen."',
  kon: 'a sentence that opens with "Kon". Dutch says who: "Het is niet gelukt om …", or for a label "Niet gelezen".',
  uHeeft: '"u heeft". The house form is "u hebt" (apps/web/src/i18n/GLOSSARY.md).',
  capitals: 'a word in capitals. A person stresses with the order of the words. An abbreviation is named in NO_STRESS.',
};

/** The em dash anywhere, and the en dash with a space on each side. A range (*2–3 dagen*) is no dash. */
export function hasLongDash(text: string): boolean {
  return /\u2014|\s\u2013\s/.test(text);
}

/**
 * A mail's subject with the one dash the owner keeps (2026-12-28): the
 * sender's name, a dash, and what the mail is about. A second dash in it is
 * an aside like any other.
 */
export function isSubjectWithItsDash(text: string): boolean {
  return /^Ownpace \u2014 [^\u2014]*$/.test(text) && !/\s\u2013\s/.test(text);
}

/** A semicolon a reader sees. `&amp;` and its kind end on one and are none. */
export function hasSemicolon(text: string): boolean {
  return text.replace(/&#?[a-z0-9]+;/gi, '').includes(';');
}

export function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length;
}

/** A new sentence starts after a full stop, a question mark or an exclamation mark, and a capital, a digit or a placeholder. */
export function sentences(text: string): string[] {
  return text.split(/(?<=[.!?…])["”’)]?\s+(?=["“‘(]?[A-ZÀ-Þ0-9{])/);
}

/**
 * A colon in the middle of a sentence with four words or more on each side,
 * and lower case after it: *"Laat Mailserver dan ingevuld: een account
 * zonder omvat geen mail."* A label (*Let op:*), a time (*12:30*) and a list
 * of two or three words are none. A long list after a long lead is counted
 * with the rest: it reads better as sentences as well.
 */
export function hasJoiningColon(text: string): boolean {
  return sentences(text).some((sentence) => {
    const parts = /^(.*?):\s+([a-zà-ÿ{].*)$/s.exec(sentence);
    return parts !== null && wordCount(parts[1]!) >= 4 && wordCount(parts[2]!) >= 4;
  });
}

/** A sentence of more than twenty-five words: the note's sixth line. */
export function hasLongSentence(text: string): boolean {
  return sentences(text).some((sentence) => wordCount(sentence) > 25);
}

/** A sentence, or a label, that opens with *Kon* and nobody in front of it. */
export function opensWithKon(text: string): boolean {
  return sentences(text).some((sentence) => /^Kon\s/.test(sentence.trimStart()));
}

/**
 * *u heeft*, and a question that opens with *Heeft u*. A *heeft u* in the
 * middle of a sentence is not read: there *u* may be the one something
 * happened to (*"Iemand heeft u aanbevolen"*), which is right as it stands.
 */
export function saysUHeeft(text: string): boolean {
  return /\bu heeft\b/i.test(text) || sentences(text).some((sentence) => /^["“‘(]?Heeft u\b/.test(sentence.trimStart()));
}

/**
 * Words in capitals that are a name or an abbreviation, and no stress. A new
 * one is added here by name. The server's verdict tokens (`PASS`, `FAIL`)
 * are in the glossary's prose boundary and are not words of a sentence.
 */
export const NO_STRESS: ReadonlySet<string> = new Set([
  // Protocols, formats and registers a person meets by that name.
  'IMAP', 'JMAP', 'SMTP', 'DAV', 'DNS', 'DKIM', 'DMARC', 'SPF', 'TLS', 'SSL', 'URL', 'URI', 'API', 'REST', 'JSON', 'XML',
  'PDF', 'CSV', 'ZIP', 'PNG', 'JPEG', 'SVG', 'ODG', 'ICS', 'HTML', 'VAT', 'VIES', 'WCAG', 'IAM', 'CCG', 'INBOX', 'SMS',
  // The box at home that whoever runs it themselves already calls by this name.
  'NAS',
  // The server's verdict tokens, shown as they are (the glossary's prose boundary).
  'PASS', 'WARN', 'FAIL', 'SKIPPED', 'ERROR', 'WARNING',
]);

/** The words in capitals a text holds that are no abbreviation. */
export function shouted(text: string): string[] {
  const plain = text
    .replace(/\{[^}]*\}/g, ' ') // a placeholder
    .replace(/«[^»]*»/g, ' ') // an example of how a marked passage looks
    .replace(/\[\[[^\]]*\]\]/g, ' '); // a slot the site's build fills
  // Three capitals or more that stand alone: no part of an address, a key or a compound.
  return (plain.match(/(?<![A-Za-z0-9_.@/-])[A-ZÀ-Þ]{3,}(?![A-Za-z0-9_@/-])/g) ?? []).filter((word) => !NO_STRESS.has(word));
}

/** One text a person reads, and where it stands. */
export type Text = { readonly where: string; readonly text: string };

/**
 * Which texts of a file carry each mark. `dutch` turns on the two Dutch
 * marks. `lines` is a page of Markdown, where a text is a line, and a table
 * row or a list is one without being a sentence: no length is counted.
 */
export function marksIn(texts: ReadonlyArray<Text>, dutch: boolean, lines = false): Record<Mark, Text[]> {
  const found: Record<Mark, Text[]> = { dash: [], semicolon: [], colon: [], long: [], kon: [], uHeeft: [], capitals: [] };
  for (const entry of texts) {
    if (hasLongDash(entry.text) && !isSubjectWithItsDash(entry.text)) found.dash.push(entry);
    if (hasSemicolon(entry.text)) found.semicolon.push(entry);
    if (hasJoiningColon(entry.text)) found.colon.push(entry);
    if (!lines && hasLongSentence(entry.text)) found.long.push(entry);
    if (dutch && opensWithKon(entry.text)) found.kon.push(entry);
    if (dutch && saysUHeeft(entry.text)) found.uHeeft.push(entry);
    if (shouted(entry.text).length > 0) found.capitals.push(entry);
  }
  return found;
}

/**
 * What is wrong between what a file carries and what it is held to: one
 * message for each mark that differs, and none when they agree.
 */
export function differs(file: string, found: Record<Mark, Text[]>, held: Counts): string[] {
  const out: string[] = [];
  for (const mark of MARKS) {
    const carries = found[mark].length;
    const holds = held[mark] ?? 0;
    if (carries > holds) {
      out.push(
        `${file}: ${carries} text(s) with ${SAYS[mark]}\n` +
          `This guard holds the file to ${holds}, so a sentence in this change brought one in. ` +
          `Write it again, and leave the number as it is. Every text that carries it now:\n` +
          found[mark].map((entry) => `  ${entry.where}: ${entry.text}`).join('\n'),
      );
    } else if (carries < holds) {
      out.push(
        `${file}: ${carries} text(s) with ${SAYS[mark].split('.')[0]}, and HELD still says ${holds}. ` +
          `Lower it to ${carries} in this change, so that the next sentence finds no room.`,
      );
    }
  }
  return out;
}

/** Every string a source file writes of three words or more, with its line. A comment is never read. */
export function stringsOf(path: string, source = readFileSync(path, 'utf8')): Text[] {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, path.endsWith('.mjs') ? ts.ScriptKind.JS : ts.ScriptKind.TS);
  const out: Text[] = [];
  const add = (node: ts.Node, text: string) => {
    if (wordCount(text) < 3) return;
    out.push({ where: `line ${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}`, text });
  };
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) add(node, node.text);
    else if (ts.isTemplateExpression(node)) add(node, [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join('{…}'));
    ts.forEachChild(node, visit);
  };
  visit(file);
  return out;
}

/** Every line of a Markdown page a person reads: no code block, no code in a line, no comment, no address of a link. */
export function linesOf(markdown: string): Text[] {
  const out: Text[] = [];
  let fenced = false;
  const lines = markdown.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, '')).split('\n');
  lines.forEach((line, index) => {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      return;
    }
    if (fenced) return;
    const text = line
      .replace(/`[^`]*`/g, '`…`')
      .replace(/\]\([^)]*\)/g, ']')
      .replace(/\{#[^}]*\}/g, '')
      .trim();
    if (text !== '') out.push({ where: `line ${index + 1}`, text });
  });
  return out;
}

/**
 * file → language → what it is held to. A mark that is not named is held to
 * none. `both` is a file that writes its two languages side by side.
 *
 * Lower a number in the change that mends the sentence. Never raise one. A
 * file brought to nothing keeps its row, empty: it is held to nothing like a
 * file that is not named, and `docs/LESSONS.md` still names this guard under it.
 */
const HELD: Readonly<Record<string, Readonly<Partial<Record<'en' | 'nl' | 'both', Counts>>>>> = {
  'apps/web/src/i18n/strings/addresses.ts': { en: { semicolon: 2, colon: 1 }, nl: { semicolon: 2, colon: 2 } },
  'apps/web/src/i18n/strings/app.ts': { en: { semicolon: 3, colon: 1 }, nl: { semicolon: 2, colon: 1 } },
  'apps/web/src/i18n/strings/billing.ts': { en: { semicolon: 9, colon: 8, long: 2 }, nl: { semicolon: 10, colon: 11, long: 1 } },
  'apps/web/src/i18n/strings/confirm.ts': { en: { semicolon: 9, colon: 7, long: 3 }, nl: { semicolon: 8, colon: 6, long: 6 } },
  'apps/web/src/i18n/strings/confirmed.ts': { en: { semicolon: 3, colon: 1 }, nl: { semicolon: 3, colon: 1 } },
  'apps/web/src/i18n/strings/connect.ts': { en: { semicolon: 35, colon: 26, long: 15 }, nl: { semicolon: 39, colon: 28, long: 17 } },
  'apps/web/src/i18n/strings/finish.ts': {},
  'apps/web/src/i18n/strings/gifts.ts': { en: { colon: 5 }, nl: { colon: 8 } },
  'apps/web/src/i18n/strings/grant.ts': { en: { semicolon: 3, colon: 8, long: 5 }, nl: { colon: 7, long: 3 } },
  'apps/web/src/i18n/strings/migrations.ts': { en: { semicolon: 7, colon: 9, long: 2 }, nl: { semicolon: 9, colon: 11, long: 2 } },
  'apps/web/src/i18n/strings/organisation.ts': { en: { semicolon: 14, colon: 9, long: 9 }, nl: { semicolon: 9, colon: 11, long: 8 } },
  'apps/web/src/i18n/strings/people.ts': { en: { semicolon: 2, colon: 3 }, nl: { semicolon: 2, colon: 7 } },
  'apps/web/src/i18n/strings/queues.ts': { en: { semicolon: 5, colon: 11, long: 3 }, nl: { semicolon: 8, colon: 10, long: 3 } },
  'apps/web/src/i18n/strings/report.ts': { en: { semicolon: 1, colon: 3, long: 2 }, nl: { colon: 3, long: 2 } },
  'apps/web/src/i18n/strings/sign-in.ts': { en: { semicolon: 5, colon: 4 }, nl: { semicolon: 2, colon: 6 } },
  'apps/web/src/i18n/strings/start.ts': { en: { dash: 1, semicolon: 2, colon: 10, long: 1 }, nl: { dash: 1, semicolon: 3, colon: 10 } },
  'apps/web/src/i18n/strings/verify.ts': { en: { semicolon: 4, colon: 1, long: 1 }, nl: { semicolon: 3, colon: 2, long: 1 } },
  'apps/web/src/i18n/strings/who-writes.ts': { en: { semicolon: 5, colon: 4, long: 2 }, nl: { semicolon: 5, colon: 6, long: 1 } },
  'apps/web/src/i18n/informal.ts': { nl: { semicolon: 3, colon: 4 } },
  'packages/shared/src/notifications.ts': { both: { dash: 4, semicolon: 4, colon: 22, long: 4, capitals: 2 } },
  'site/copy.mjs': { both: { dash: 7, semicolon: 8, colon: 28, long: 16 } },
  'site/pages/en/accessibility.md': { en: { semicolon: 1, colon: 1 } },
  'site/pages/en/alpha-guide.md': { en: { dash: 1, semicolon: 1, colon: 3 } },
  'site/pages/en/how-it-works.md': { en: { dash: 4, semicolon: 1, colon: 2 } },
  'site/pages/en/pricing.md': { en: { dash: 4, semicolon: 2, colon: 1 } },
  'site/pages/nl/alpha-handleiding.md': { nl: { dash: 1, semicolon: 1, colon: 3 } },
  'site/pages/nl/hoe-het-werkt.md': { nl: { dash: 4, semicolon: 1, colon: 3 } },
  'site/pages/nl/prijzen.md': { nl: { dash: 4, semicolon: 2, colon: 5 } },
  'site/pages/nl/toegankelijkheid.md': { nl: { semicolon: 2, colon: 2 } },
  'docs/guides/en/apple.md': { en: { dash: 23, semicolon: 11, colon: 14 } },
  'docs/guides/en/archive.md': { en: { dash: 18, semicolon: 10, colon: 22 } },
  'docs/guides/en/box.md': { en: { dash: 8, semicolon: 2, colon: 3 } },
  'docs/guides/en/cirrux.md': { en: { dash: 1, semicolon: 10, colon: 21 } },
  'docs/guides/en/dav.md': { en: { dash: 1, semicolon: 5, colon: 16 } },
  'docs/guides/en/dropbox.md': { en: { dash: 3, semicolon: 10, colon: 6 } },
  'docs/guides/en/google.md': { en: { dash: 26, semicolon: 21, colon: 27, capitals: 2 } },
  'docs/guides/en/imap.md': { en: { dash: 1, semicolon: 3, colon: 10 } },
  'docs/guides/en/infomaniak.md': { en: { dash: 1, semicolon: 6, colon: 14 } },
  'docs/guides/en/jmap.md': { en: { dash: 1, semicolon: 4, colon: 9 } },
  'docs/guides/en/microsoft.md': { en: { dash: 22, semicolon: 9, colon: 15 } },
  'docs/guides/en/new-address.md': { en: { semicolon: 1, colon: 9 } },
  'docs/guides/en/nextcloud.md': { en: { dash: 1, semicolon: 3, colon: 10 } },
  'docs/guides/en/soverin.md': { en: { dash: 3, semicolon: 6, colon: 15 } },
  'docs/guides/en/start.md': { en: { semicolon: 6, colon: 15 } },
  'docs/guides/nl/apple.md': { nl: { dash: 1, semicolon: 11, colon: 24 } },
  'docs/guides/nl/archive.md': { nl: { dash: 1, semicolon: 10, colon: 34 } },
  'docs/guides/nl/box.md': { nl: { dash: 1, semicolon: 4, colon: 8 } },
  'docs/guides/nl/cirrux.md': { nl: { dash: 1, semicolon: 11, colon: 21 } },
  'docs/guides/nl/dav.md': { nl: { dash: 1, semicolon: 5, colon: 16 } },
  'docs/guides/nl/dropbox.md': { nl: { dash: 2, semicolon: 10, colon: 7 } },
  'docs/guides/nl/google.md': { nl: { dash: 1, semicolon: 23, colon: 35, capitals: 2 } },
  'docs/guides/nl/imap.md': { nl: { dash: 1, semicolon: 3, colon: 10 } },
  'docs/guides/nl/infomaniak.md': { nl: { dash: 1, semicolon: 7, colon: 17 } },
  'docs/guides/nl/jmap.md': { nl: { dash: 1, semicolon: 4, colon: 9 } },
  'docs/guides/nl/microsoft.md': { nl: { dash: 14, semicolon: 11, colon: 18 } },
  'docs/guides/nl/new-address.md': { nl: { semicolon: 1, colon: 9 } },
  'docs/guides/nl/nextcloud.md': { nl: { dash: 1, semicolon: 3, colon: 10 } },
  'docs/guides/nl/soverin.md': { nl: { dash: 3, semicolon: 7, colon: 15 } },
  'docs/guides/nl/start.md': { nl: { semicolon: 6, colon: 16 } },
};

type Part = { readonly texts: Text[]; readonly dutch: boolean; readonly lines?: boolean };

/** Everything this reads: file → language → its texts. */
async function whatIsRead(): Promise<Map<string, Map<string, Part>>> {
  const read = new Map<string, Map<string, Part>>();

  const areas = 'apps/web/src/i18n/strings';
  for (const name of readdirSync(join(ROOT, areas)).filter((f) => f.endsWith('.ts')).sort()) {
    const words = (await import(pathToFileURL(join(ROOT, areas, name)).href)) as {
      en: Record<string, string>;
      nl: Record<string, string>;
    };
    const entries = (table: Record<string, string>) => Object.entries(table).map(([where, text]) => ({ where, text }));
    read.set(`${areas}/${name}`, new Map([
      ['en', { texts: entries(words.en), dutch: false }],
      ['nl', { texts: entries(words.nl), dutch: true }],
    ]));
  }

  read.set('apps/web/src/i18n/informal.ts', new Map([
    ['nl', { texts: Object.entries(NL_JE).map(([where, text]) => ({ where, text: text ?? '' })), dutch: true }],
  ]));

  for (const file of ['packages/shared/src/notifications.ts', 'packages/shared/src/link-holder-refusals.ts', 'site/copy.mjs']) {
    read.set(file, new Map([['both', { texts: stringsOf(join(ROOT, file)), dutch: true }]]));
  }

  for (const dir of ['site/pages', 'docs/guides']) {
    for (const locale of ['en', 'nl']) {
      for (const name of readdirSync(join(ROOT, dir, locale)).filter((f) => f.endsWith('.md')).sort()) {
        const file = `${dir}/${locale}/${name}`;
        read.set(file, new Map([[locale, { texts: linesOf(readFileSync(join(ROOT, file), 'utf8')), dutch: locale === 'nl', lines: true }]]));
      }
    }
  }
  return read;
}

describe('the marks, each read on an example first', () => {
  const one = (text: string): Text[] => [{ where: 'x', text }];
  const carried = (text: string, dutch = true): Mark[] => {
    const found = marksIn(one(text), dutch);
    return MARKS.filter((mark) => found[mark].length > 0);
  };

  it('finds a long dash, and leaves a range alone', () => {
    expect(carried('Het hervat morgen vanzelf — u hoeft niets te doen.')).toEqual(['dash']);
    expect(carried('Het duurt lang – soms een week.')).toEqual(['dash']);
    expect(carried('Dat duurt 2–3 dagen.')).toEqual([]);
    expect(carried('Een e-mailadres van 5-10 tekens.')).toEqual([]);
  });

  // 2026-12-28: the owner keeps the dash in a mail's subject (*"mail's subject keep its dash: yes"*).
  it('leaves a mail’s subject its dash, and counts a second one, and a dash in any other text', () => {
    const subject = { where: 'a subject', text: 'Ownpace \u2014 een migratie wacht op u' };
    const twice = { where: 'a subject with an aside', text: 'Ownpace \u2014 uw migratie \u2014 de eerste \u2014 is klaar' };
    const line = { where: 'a line', text: 'Het hervat morgen vanzelf \u2014 u hoeft niets te doen.' };
    expect(isSubjectWithItsDash(subject.text)).toBe(true);
    expect(isSubjectWithItsDash(twice.text)).toBe(false);
    expect(isSubjectWithItsDash(line.text)).toBe(false);
    expect(isSubjectWithItsDash('Ownpace \u2014 a first copy \u2013 and a second')).toBe(false);
    expect(marksIn([subject, twice, line], true).dash).toEqual([twice, line]);
  });

  it('finds a semicolon, and none in an entity', () => {
    expect(carried('Afronden stopt het migreren; doorloop de stappen.')).toEqual(['semicolon']);
    expect(carried('Tom &amp; Anna zijn klaar.')).toEqual([]);
  });

  it('finds a colon that joins two sentences, and leaves a label, a short list and a time alone', () => {
    expect(carried('Gaat er mail mee, laat Mailserver dan ingevuld: een account zonder Mailserver omvat geen mail.')).toEqual(['colon']);
    expect(carried('Let op: dit kan niet ongedaan worden gemaakt.')).toEqual([]);
    expect(carried('U kiest uit deze drie soorten gegevens: mail, agenda, contacten.')).toEqual([]);
    expect(carried('De ronde begint om 12:30 en duurt een uur.')).toEqual([]);
    expect(carried('Kies wat er meegaat. Daarna volgt de controle: Ownpace telt wat er staat.')).toEqual([]);
  });

  it('finds a sentence of more than twenty-five words, and passes one of twenty-five and a long text of short ones', () => {
    expect(carried(`${'woord '.repeat(25)}woord.`)).toEqual(['long']);
    expect(carried(`${'woord '.repeat(24)}woord.`)).toEqual([]);
    expect(carried(`${'Vier woorden per zin. '.repeat(20)}`)).toEqual([]);
    // On a page of Markdown a table row is a line and no sentence.
    expect(marksIn(one('woord '.repeat(40)), true, true).long).toEqual([]);
  });

  it('finds a Dutch sentence that opens with Kon, wherever it stands, and none in English', () => {
    expect(carried('Kon deze persoon niet laden.')).toEqual(['kon']);
    expect(carried('De kopie is klaar. Kon niet mee: 3.')).toEqual(['kon']);
    expect(carried('Het is niet gelukt om deze persoon te laden.')).toEqual([]);
    expect(carried('Dat kon niet worden gelezen.')).toEqual([]);
    expect(carried('Kon deze persoon niet laden.', false)).toEqual([]);
  });

  it('finds u heeft and a question that opens with Heeft u, and leaves a u that something happened to', () => {
    expect(carried('Het aanbod is veranderd, u heeft nog nergens mee ingestemd.')).toEqual(['uHeeft']);
    expect(carried('Heeft u al een account?')).toEqual(['uHeeft']);
    expect(carried('Iemand die Ownpace al gebruikt, heeft u aanbevolen.')).toEqual([]);
    expect(carried('U hebt nog nergens mee ingestemd. Hebt u al een account?')).toEqual([]);
  });

  it('finds a word in capitals, and leaves an abbreviation, a placeholder, a key and a token alone', () => {
    expect(carried('De bestemming accepteert dit SOORT bestand niet.')).toEqual(['capitals']);
    expect(shouted('The check did NOT pass.')).toEqual(['NOT']);
    expect(carried('Kies een PNG of een JPEG, of controleer bij VIES.')).toEqual([]);
    expect(carried('Verdict {VERDICT} is NOT_VERIFIABLE, see SMTP_HOST and IMAP-server.')).toEqual([]);
    expect(carried('Stukken die er zo «UITZIEN» zijn nog niet ingevuld.')).toEqual([]);
    expect(carried('Hier staat [[TIERS]].')).toEqual([]);
  });

  it('reads the strings of a source file and never its comments', () => {
    const source = [
      '// A comment — with a dash; and a semicolon.',
      "const a = 'One two — three';",
      'const b = `Dear ${name}, your move — it waits`;',
      "const c = 'short one';",
      "import x from 'node:fs';",
    ].join('\n');
    expect(stringsOf('x.ts', source)).toEqual([
      { where: 'line 2', text: 'One two — three' },
      { where: 'line 3', text: 'Dear {…}, your move — it waits' },
    ]);
  });

  it('reads the lines of a page and never its code, its comments or a link’s address', () => {
    const page = [
      '# A title — with a dash',
      '<!-- FOR THE OWNER — not for a reader;',
      'still the comment -->',
      'Press `a; b` and open [the guide](https://example.test/a;b).',
      '```',
      'code — here; and there',
      '```',
      '#### Redirect URI {#own-app-redirect}',
    ].join('\n');
    expect(linesOf(page)).toEqual([
      { where: 'line 1', text: '# A title — with a dash' },
      { where: 'line 4', text: 'Press `…` and open [the guide].' },
      { where: 'line 8', text: '#### Redirect URI' },
    ]);
  });

  it('says what to do when a file carries more than it is held to, and when it carries less', () => {
    const found = marksIn([{ where: 'a.key', text: 'Een zin — met een streep.' }], true);
    const more = differs('strings/x.ts (nl)', found, {});
    expect(more).toHaveLength(1);
    expect(more[0]).toMatch(/1 text\(s\) with a long dash/);
    expect(more[0]).toMatch(/holds the file to 0/);
    expect(more[0]).toMatch(/a\.key: Een zin — met een streep\./);
    const less = differs('strings/x.ts (nl)', found, { dash: 3 });
    expect(less).toHaveLength(1);
    expect(less[0]).toMatch(/HELD still says 3\. Lower it to 1 in this change/);
    expect(differs('strings/x.ts (nl)', found, { dash: 1 })).toEqual([]);
  });
});

describe('every file a person reads sentences from', async () => {
  const read = await whatIsRead();

  it('reads what it says it reads, so an empty walk cannot pass', () => {
    const files = [...read.keys()];
    expect(files.filter((f) => f.startsWith('apps/web/src/i18n/strings/')).length).toBeGreaterThan(10);
    expect(files.filter((f) => f.startsWith('docs/guides/')).length).toBeGreaterThanOrEqual(30);
    expect(files.filter((f) => f.startsWith('site/pages/')).length).toBeGreaterThanOrEqual(10);
    expect(read.get('apps/web/src/i18n/strings/app.ts')!.get('nl')!.texts.length).toBeGreaterThan(50);
    expect(read.get('apps/web/src/i18n/informal.ts')!.get('nl')!.texts.length).toBeGreaterThan(50);
    expect(read.get('packages/shared/src/notifications.ts')!.get('both')!.texts.length).toBeGreaterThan(100);
    expect(read.get('site/copy.mjs')!.get('both')!.texts.length).toBeGreaterThan(100);
    expect(read.get('docs/guides/nl/google.md')!.get('nl')!.texts.length).toBeGreaterThan(50);
  });

  it('holds only files that are there, and only the languages it reads of them', () => {
    for (const [file, parts] of Object.entries(HELD)) {
      expect(existsSync(join(ROOT, file)), file).toBe(true);
      for (const part of Object.keys(parts)) expect(read.get(file)?.has(part), `${file} (${part})`).toBe(true);
    }
  });

  for (const [file, parts] of read) {
    it(`${file} carries what it is held to, no more and no less`, () => {
      const wrong: string[] = [];
      for (const [part, { texts, dutch, lines }] of parts) {
        wrong.push(...differs(`${file} (${part})`, marksIn(texts, dutch, lines), HELD[file]?.[part as 'en' | 'nl' | 'both'] ?? {}));
      }
      expect(wrong, `\n${wrong.join('\n\n')}\n`).toEqual([]);
    });
  }
});
