// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The guides the app SERVES are end-user documents (owner decision, 0068).
 *
 * Workplan 0063 T5 inlined the repository's own `*-setup.md` into `/docs`, and
 * the reasoning still holds: a separately-written guide drifts from its
 * connector, and that is how somebody follows five correct steps and one that
 * stopped being true two releases ago.
 *
 * What that reasoning got wrong is the AUDIENCE. Those files were written for
 * whoever is building this, so they cite ADRs, name workplans, and explain what
 * the appliance does differently from the managed service — none of which means
 * anything to a customer, and the last of which is actively confusing to
 * somebody who will only ever see one of the two. The owner found all three in
 * the first minute of reading `box-setup.md` on a phone.
 *
 * So the anti-drift decision stands and the audience is enforced here instead:
 *
 *  1. **No internal references.** ADR numbers, workplan numbers, SAD section
 *     marks and hard-rule citations are how WE argue about the product; a
 *     customer reading "(ADR-0011)" has been handed a dead reference to a
 *     document they cannot open.
 *  2. **No edition asides.** A guide served to somebody is served to somebody
 *     running exactly one edition.
 *  3. **Every credential the connector actually needs is mentioned.** This is
 *     the drift half, and the reason these stay in-repo: if a provider gains a
 *     required field, the guide that never mentions it fails here rather than
 *     in front of a customer at step four.
 *
 * WHAT MOVED, AND WHY (workplan 0148 T1, the owner's D1). The three rules were
 * narrow, and a guide passed them while telling the reader to edit `.env`,
 * run `pnpm exec tsx` from the repository root and re-run `set-task-env.sh`.
 * The owner's answer was to split the audience rather than soften the text:
 * the customer half of each guide now lives in `docs/guides/<locale>/<slug>.md`
 * and is what `/docs` serves; `docs/*-setup.md` keep their names and are the
 * operator and self-host documents, which are not served. The patterns below
 * were widened at the same time (`OPERATOR_MATERIAL`), and a file named
 * `*-setup.md` may not appear under `docs/guides/`, so an operator document
 * cannot be served by being moved into the folder.
 *
 * The guides are read through the SAME `import.meta.glob` the page uses, so a
 * renamed or unpublished document fails here rather than 404ing for a customer.
 */
import { describe, it, expect } from 'vitest';
import {
  credentialFieldsFor,
  followedField,
  MICROSOFT_DOMAIN_SCOPES,
  MICROSOFT_OFFLINE_SCOPE,
  type CredentialField,
} from '@openmig/shared';
import { STRINGS, LOCALES, type Locale, type StringKey } from '../i18n/strings.ts';
import { SOURCE_CARDS, TARGET_CARDS, type FrontDoorCard } from '../components/front-door-cards.ts';

/** Every served guide, `docs/guides/<locale>/<slug>.md`, as `Docs.tsx` inlines them. */
const GUIDES = import.meta.glob('../../../../docs/guides/*/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/**
 * Every Markdown file anywhere under `docs/guides/`, by path only (not
 * loaded): the folder the page serves from, at any depth.
 */
const EVERYTHING_UNDER_GUIDES = Object.keys(import.meta.glob('../../../../docs/guides/**/*.md'));

const slugOf = (path: string) => path.split('/').pop()!.replace(/\.md$/, '');
/** The folder a guide sits in: its language. */
const langOf = (path: string) => path.split('/').slice(-2)[0]!;
/** `en/box`: how a failure names a guide, since a slug exists once per language. */
const nameOf = (path: string) => `${langOf(path)}/${slugOf(path)}`;

/** Internal vocabulary, with the shape each one actually appears in. */
const INTERNAL_REFERENCE = [
  { label: 'an ADR citation', re: /\bADR[-\s]?\d{3,4}\b/i },
  { label: 'a workplan number', re: /\bworkplan\s+\d{3,4}\b/i },
  { label: 'a SAD section mark', re: /§\s?\d+/ },
  { label: 'a hard-rule citation', re: /\bhard rule\s+\d+\b/i },
];

/**
 * Edition asides. Deliberately narrow: the bare words "managed" and
 * "self-host" appear in legitimate customer sentences ("a managed European
 * platform"), so only the constructions that ADDRESS one edition are banned.
 */
const EDITION_ASIDE = [
  { label: 'a self-host aside', re: /\bself-host(ed)?\s+(edition|only|users?|operators?)\b/i },
  { label: 'a managed-edition aside', re: /\bmanaged\s+edition\b/i },
  { label: 'an appliance aside', re: /\bthe appliance\b/i },
  // The same asides in Dutch (0148 T4): the three above are English, and a
  // Dutch guide that says "op de appliance" addresses one edition just as much.
  { label: 'an appliance aside, in Dutch', re: /\bde appliance\b/i },
  { label: 'an edition aside, in Dutch', re: /\b(beheerde|managed|zelf-?gehoste)\s+(editie|versie)\b/i },
];

/**
 * Operator material (workplan 0148 T1, the owner's D1). The three rules above
 * were narrow, and what passed them was served: an "**Appliance** —
 * environment variables" heading in the Box guide, the deployment's
 * `DROPBOX_OAUTH_CLIENT_ID=` in the Dropbox guide, a `pnpm exec tsx` command
 * and a dated note in the Google guide, "Configure it (operators)" and
 * `set-task-env.sh` in the Microsoft guide, and "Managed Path" in the O365
 * guide. Each pattern carries what to write instead, because the person who
 * trips one is mid-sentence and needs the other half of the rule, not a
 * reference to it.
 *
 * The field names a person TYPES stay allowed: they are camelCase or the
 * provider's own words, and the i18n boundary already calls them findings.
 */
const OPERATOR_MATERIAL = [
  {
    label: 'an edition heading',
    re: /^\*\*(Appliance|Managed)\b/m,
    instead:
      'Write the one way this reader connects, in Start a migration or on the Accounts page; ' +
      'what an appliance owner sets stays in the operator document in docs/.',
  },
  {
    label: 'an edition path',
    re: /\b(Managed|Self-Host) Path\b/,
    instead: 'Describe the card the reader picked; the two editions are not two paths through one guide.',
  },
  {
    label: 'a task reference',
    re: /\b\d{4} T\d+\b/,
    instead: 'Say what the step does; the plan that decided it is ours to read, not the reader’s.',
  },
  {
    label: 'a workplan reference, in Dutch',
    re: /\bwerkplan\s+\d{3,4}\b/i,
    instead: 'Zeg wat de stap doet; het plan waarin het besloten is, is voor ons.',
  },
  {
    label: 'an owner-runbook reference',
    re: /\bowner runbook\b/i,
    instead: 'Say what is known and what is not yet; the runbook it came from is ours.',
  },
  {
    label: 'an ISO date',
    re: /\b20\d\d-\d\d-\d\d\b/,
    instead:
      'Write a date out, as "4 September 2026", and only where the reader needs it; a dated ' +
      'internal note belongs in the operator document.',
  },
  {
    label: 'a command',
    re: /\b(pnpm|docker compose|psql|curl)\b/,
    instead:
      'Name the button that does it (Test, Connect with …); a command is for whoever runs the ' +
      'service and stays in the operator document.',
  },
  {
    label: 'a repository path',
    re: /`(apps|packages|scripts|deploy)\//,
    instead: 'Say what the product does; where the code lives is not something the reader can open.',
  },
  {
    label: 'an environment file',
    re: /\.env\b/,
    instead: 'Name the field on the account form the value goes in; the environment file is the operator’s.',
  },
  {
    label: 'the task-environment script',
    re: /\bset-task-env\b/,
    instead: 'Leave deployment steps to the operator document; the reader cannot run them.',
  },
  {
    label: 'an environment assignment',
    re: /^\s*[A-Z][A-Z0-9]*_[A-Z0-9_]+=/m,
    instead: 'Name the field on the account form the value goes in, with the form’s own label.',
  },
  {
    label: 'a constant or variable in backticks',
    re: /`[A-Z][A-Z0-9]*_[A-Z0-9_]+`/,
    instead: 'Say what it holds in words ("Apple’s published addresses"), not its name in the code.',
  },
  {
    label: 'the operator',
    re: /\boperators?\b/i,
    instead:
      'Write "this service" ("deze dienst"), and "whoever runs it" where the reader needs help: a customer guide never names the operator.',
  },
];

describe('the guides the app serves are written for customers', () => {
  it('ships at least one guide, read through the page\'s own import', () => {
    // Guards the rest: a glob that silently matches nothing would pass every
    // assertion below without reading a single document.
    expect(Object.keys(GUIDES).length).toBeGreaterThan(0);
  });

  it('serves no file named *-setup.md: an operator document is not served by moving it here', () => {
    // The operator documents keep their `-setup.md` names because refusals,
    // runbooks, scripts and ci.yml cite them. So the name is the tell, and a
    // move into docs/guides/ would put one in front of customers unchanged.
    expect(EVERYTHING_UNDER_GUIDES.length, 'the folder glob matched nothing').toBeGreaterThan(0);
    expect(
      EVERYTHING_UNDER_GUIDES.filter((path) => /-setup\.md$/.test(path)),
      'a *-setup.md under docs/guides/ is an operator document in the served folder. Keep it ' +
        'in docs/, and write the customer half as docs/guides/<locale>/<slug>.md.',
    ).toEqual([]);
  });

  it('keeps every guide in a folder named after a language the app speaks', () => {
    const locales = new Set<string>(Object.keys(STRINGS) as Locale[]);
    const stray = EVERYTHING_UNDER_GUIDES.filter(
      (path) => !/\/docs\/guides\/[^/]+\/[^/]+\.md$/.test(path) || !locales.has(langOf(path)),
    );
    expect(
      stray,
      'the page serves docs/guides/<locale>/<slug>.md for the locales in strings.ts, and ' +
        'nothing else: a file anywhere else under docs/guides/ is never shown.',
    ).toEqual([]);
  });

  it.each(Object.keys(GUIDES))('%s cites nothing internal', (path) => {
    const text = GUIDES[path]!;
    for (const { label, re } of INTERNAL_REFERENCE) {
      const hit = re.exec(text);
      expect(
        hit,
        `${nameOf(path)} contains ${label} (“${hit?.[0]}”). These guides are served to ` +
          `customers at /docs, and an internal reference is a pointer to something they ` +
          `cannot open. Say the thing itself instead of citing where it was decided.`,
      ).toBeNull();
    }
  });

  it.each(Object.keys(GUIDES))('%s does not address one edition', (path) => {
    const text = GUIDES[path]!;
    for (const { label, re } of EDITION_ASIDE) {
      const hit = re.exec(text);
      expect(
        hit,
        `${nameOf(path)} contains ${label} (“${hit?.[0]}”). Whoever reads this is running ` +
          `exactly one edition and cannot tell which paragraphs are theirs.`,
      ).toBeNull();
    }
  });

  it.each(Object.keys(GUIDES))('%s carries no operator material', (path) => {
    const text = GUIDES[path]!;
    for (const { label, re, instead } of OPERATOR_MATERIAL) {
      const hit = re.exec(text);
      expect(
        hit,
        `${nameOf(path)} contains ${label} (“${hit?.[0]}”). A guide served at /docs is read by ` +
          `the person connecting an account, not by whoever runs the service. ${instead}`,
      ).toBeNull();
    }
  });
});

/**
 * Which guide covers which card: the card's own `guide`, `<slug>#<section>`,
 * in `front-door-cards.ts` (workplan 0148 T4). This file restated the map as a
 * `guideSlugFor` function, a second copy of `Setup.tsx`'s, and read source
 * types only; both pages now read the card, and so does this.
 */
const EVERY_CARD: ReadonlyArray<{ role: 'source' | 'target'; card: FrontDoorCard }> = [
  ...SOURCE_CARDS.map((card) => ({ role: 'source' as const, card })),
  ...TARGET_CARDS.map((card) => ({ role: 'target' as const, card })),
];

/** A card's guide, split at the `#`. The field is required, so a card always names one. */
function guideOf(card: FrontDoorCard): { slug: string; section: string } {
  const [slug = '', section = ''] = String((card as { guide?: string }).guide ?? '').split('#');
  return { slug, section };
}

describe('the guides mention what the connector actually needs', () => {
  // The synonyms below are English, so this reads the English guides. The
  // account form's own labels, in each language, are read by the label cases after
  // this one (0148 T4), which cover the Dutch guides as well; this one stays,
  // since it also accepts the provider's own word.
  const bySlug = new Map(
    Object.entries(GUIDES)
      .filter(([p]) => langOf(p) === 'en')
      .map(([p, t]) => [slugOf(p), t]),
  );

  /**
   * The words a guide may use for a field. A guide should speak the PROVIDER's
   * vocabulary — Dropbox says "App key" where the schema says `clientId` — so
   * this accepts either, and fails only when a required credential goes
   * completely unmentioned.
   */
  const SYNONYMS: Record<string, RegExp> = {
    clientId: /client\s*id|app\s*key|application\s*\(?client\)?\s*id/i,
    clientSecret: /client\s*secret|app\s*secret/i,
    refreshToken: /refresh\s*token/i,
    tenantId: /tenant\s*id|directory\s*\(?tenant\)?\s*id/i,
    userId: /user\s*id/i,
    serviceAccountKey: /service\s*account/i,
    username: /user\s*name|email address|mailbox|\baccount\b/i,
    password: /password/i,
    // The export archive's two fields (0116 T8). Neither is a credential, and
    // that is exactly why they need entries here: without one, a guide could
    // ship saying nothing about WHICH export or WHERE it is — the only two
    // things a person has to arrive with — and this test would pass, because
    // an unknown key is deliberately not judged.
    provider: /which export|google takeout|apple data & privacy/i,
    path: /folder|extracted/i,
  };

  // EVERY CARD, BOTH SIDES, AND NO SKIP (workplan 0148 T4). This read source
  // types only and dropped a type whose guide did not ship, so the IMAP source
  // and all seven targets were never judged: a card with no guide passed by
  // not being asked. A card now names its guide, and a guide that is not
  // served fails here by name.
  const cases = EVERY_CARD.map(({ role, card }) => ({ role, type: card.id, slug: guideOf(card).slug }));

  it('covers every source and target card', () => {
    expect(cases.length).toBe(SOURCE_CARDS.length + TARGET_CARDS.length);
    expect(cases.filter(({ role }) => role === 'target').length).toBeGreaterThan(0);
  });

  it.each(cases)('$role $type — $slug names every required credential', ({ role, type, slug }) => {
    const text = bySlug.get(slug);
    expect(text, `the ${role} card '${type}' names the guide '${slug}', and en/${slug}.md is not served`).toBeDefined();
    const missing = credentialFieldsFor(role, type)
      .filter((f) => f.required)
      .map((f) => f.key)
      .filter((key) => {
        const re = SYNONYMS[key];
        // A field with no known synonym is not something this test can judge;
        // saying nothing is better than failing on a pattern it invented.
        return re ? !re.test(text!) : false;
      });

    expect(
      missing,
      `en/${slug}.md never mentions ${missing.join(', ')}, which the account form REQUIRES for a ` +
        `'${type}' ${role}. Somebody following this guide reaches the form without the ` +
        `value it demands. Either the guide is out of date or the field is.`,
    ).toEqual([]);
  });
});

/**
 * THE ACCOUNT FORM'S OWN LABELS, IN EACH LANGUAGE (workplan 0148 T4).
 *
 * The case above reads English synonyms, so it could not read a Dutch guide,
 * and it accepts a provider's word for a field ("App key") where the form
 * shows another. A guide is followed with the form open beside it, so in the
 * card's own section every field the form REQUIRES is named as the form
 * labels it, in that guide's language: `STRINGS[locale][field.labelKey]` for
 * `credentialFieldsFor(side, card)`. The labels are the account form's keys
 * (`account.*`; `wizard.*` until 2026-10-11, after the wizard that retired in 0153 D5).
 *
 * `LABELS_PENDING` names the guides split out of the operator documents
 * before this case existed, whose card sections name a field in the
 * provider's words or not at all (the Dropbox section never says Username).
 * They are quoted when those guides are next written; a listed guide that
 * passes in every language it is written in fails, so the list only shrinks.
 * Box and Dropbox came off it when #1189 quoted their fields in both languages.
 *
 * A LABEL THAT FOLLOWS ANOTHER ANSWER is every label it can be (2026-09-26).
 * The archive's path is *Where the archive is* on a disk and *Folder in your
 * destination's files* in the destination's files (0148 T9, the descriptor's
 * `follows`), and which one a tester sees depends on the choice above it.
 * This case read the declared label only, so it asked the guide for the disk's
 * label and never for the one managed shows by default; after #1178 the guide
 * named neither and wrote *The folder*. Each answer of the followed field is
 * resolved through `followedField`, the function both doors draw the label
 * with, and the section must name the label of every answer.
 *
 * A SECOND LOGIN is named too, though neither of its boxes is required
 * (workplan 0161 T1). Infomaniak's mailbox address and password are optional
 * because an account for calendars alone needs neither, and a guide that
 * misnamed them passed this case: a mutation that renamed the Dutch guide's
 * **Adres van de mailbox** went unseen. A field the descriptor pairs into a
 * login (`loginPairedWith`) is asked for as a required one is.
 */
const LABELS_PENDING: readonly string[] = ['google', 'microsoft'];

/** The fields a card's section must name: the required ones, and both halves of a second login. */
const mustBeNamed = (f: CredentialField): boolean => f.required === true || f.loginPairedWith !== undefined;

/** Every label a field is shown under: its own, or one per answer of the field it follows. */
function labelKeysOf(fields: ReadonlyArray<CredentialField>, field: CredentialField): string[] {
  const follows = field.follows;
  if (!follows) return [field.labelKey];
  const answers = fields.find((f) => f.key === follows.key)?.options?.map((o) => o.value) ?? [];
  if (answers.length === 0) return [field.labelKey];
  return [...new Set(answers.map((answer) => followedField(field, { [follows.key]: answer }).labelKey))];
}

/** A card's own section: its `{#section}` heading, to the next heading at its depth or above. */
function sectionOf(body: string, section: string): string | undefined {
  const lines = body.split('\n');
  const start = lines.findIndex((line) => new RegExp(`^#{1,4} .*\\{#${section}\\}\\s*$`).test(line));
  if (start === -1) return undefined;
  const depth = /^#+/.exec(lines[start]!)![0].length;
  const end = lines.findIndex((line, i) => i > start && /^#{1,4} /.test(line) && /^#+/.exec(line)![0].length <= depth);
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

describe('each card\'s section names its fields as the account form labels them, in the guide\'s language', () => {
  const guideText = (locale: Locale, slug: string) =>
    Object.entries(GUIDES).find(([p]) => nameOf(p) === `${locale}/${slug}`)?.[1];

  /** The labels the card's section must name (`mustBeNamed`) and does not, per language its guide is written in. */
  const unnamed = (role: 'source' | 'target', card: FrontDoorCard) => {
    const { slug, section } = guideOf(card);
    const out: Array<{ locale: Locale; missing: string[] }> = [];
    for (const locale of LOCALES) {
      const body = guideText(locale, slug);
      if (body === undefined) continue;
      const text = sectionOf(body, section) ?? '';
      const fields = credentialFieldsFor(role, card.id);
      const labels = fields
        .filter(mustBeNamed)
        .flatMap((f) => labelKeysOf(fields, f))
        .map((key) => STRINGS[locale][key as StringKey]);
      out.push({ locale, missing: labels.filter((label) => !text.includes(label)) });
    }
    return out;
  };

  const judged = EVERY_CARD.filter(({ card }) => !LABELS_PENDING.includes(guideOf(card).slug));

  it('judges the cards of every guide not pending, targets included', () => {
    expect(judged.filter(({ role }) => role === 'target').length).toBe(TARGET_CARDS.length);
    expect(judged.some(({ role, card }) => role === 'source' && card.id === 'imap')).toBe(true);
  });

  it('judges a field whose label follows another answer by more than one label', () => {
    // Guards the resolution above: with no such field judged, it would pass on nothing.
    const following = judged.flatMap(({ role, card }) => {
      const fields = credentialFieldsFor(role, card.id);
      return fields.filter((f) => f.required && f.follows).map((f) => labelKeysOf(fields, f));
    });
    expect(following.length).toBeGreaterThan(0);
    expect(following.every((keys) => keys.length > 1)).toBe(true);
  });

  it.each(judged.map(({ role, card }) => ({ role, id: card.id, card })))('$role $id', ({ role, id, card }) => {
    const { slug, section } = guideOf(card);
    const results = unnamed(role, card);
    expect(results.length, `${slug} is written in no language`).toBeGreaterThan(0);
    for (const { locale, missing } of results) {
      expect(
        missing,
        `${locale}/${slug}.md's section {#${section}} does not name ${missing.join(', ')}, which the ` +
          `account form asks for on the ${role} card '${id}' under exactly that label. Quote it as the ` +
          `form shows it, so the reader can find the box.`,
      ).toEqual([]);
    }
  });

  it.each(LABELS_PENDING)('%s is still pending: some card section of it misses a label', (slug) => {
    const cards = EVERY_CARD.filter(({ card }) => guideOf(card).slug === slug);
    expect(cards.length, `no card names ${slug}; drop it from LABELS_PENDING`).toBeGreaterThan(0);
    const stillMissing = cards.some(({ role, card }) => unnamed(role, card).some(({ missing }) => missing.length > 0));
    expect(stillMissing, `${slug} now names every label: take it off LABELS_PENDING`).toBe(true);
  });
});

/**
 * THE PRODUCT'S OWN LABELS, IN THE GUIDE'S OWN LANGUAGE (workplan 0148 T4).
 *
 * The synonym list above is English, so it read the English guides only, and
 * it accepts any word for a field ("App key" for `clientId`) because it was
 * written to catch a field nobody mentions. A Dutch guide needs the other
 * half: a reader following it holds a screen that says "Gebruikersnaam" and
 * "Clientgeheim", and a guide that says "Username", or a Dutch word the
 * screen does not use, sends them hunting for a box that is not there.
 *
 * Two cases, each per language, both read from `strings.ts`:
 *
 *  1. every field the account form REQUIRES for a card is named in that
 *     card's guide by the label the form shows in the guide's language
 *     (`STRINGS[locale][field.labelKey]`), not by a synonym;
 *  2. a label the guide quotes in bold is the label of ITS language: a bold
 *     span that is one of the product's labels in the other language, and not
 *     in this one, is a label left untranslated; and a label quoted in one
 *     language's guide is named in the other's too, so the two guides send
 *     their readers to the same controls.
 *
 * "One of the product's labels" is a string under the keys a guide quotes
 * from — the account form's (`account.*`, the descriptor's keys), *Start a
 * migration*'s (`start.*`, since the guides walk it: 0153 D5), the Accounts
 * page's, the grant links' and the navigation's — short enough to be a label
 * rather than a sentence.
 */
describe('each guide quotes the product\'s labels in its own language (0148 T4)', () => {
  const LABEL_KEYS = /^(wizard|start|connections|grantLink|nav|hub)\./;
  /** label → the keys that carry it, per language. */
  const labels = (locale: Locale) => {
    const out = new Map<string, string[]>();
    for (const [key, value] of Object.entries(STRINGS[locale])) {
      if (!LABEL_KEYS.test(key) || value.length > 50 || value.includes('{')) continue;
      out.set(value, [...(out.get(value) ?? []), key]);
    }
    return out;
  };
  const LABELS = Object.fromEntries(LOCALES.map((locale) => [locale, labels(locale)])) as Record<
    Locale,
    Map<string, string[]>
  >;
  /** A bold span's text, as a label would be compared: a trailing full stop or colon dropped. */
  const boldIn = (text: string) =>
    [...text.matchAll(/\*\*([^*\n]+)\*\*/g)].map((m) => m[1]!.trim().replace(/[.:]$/, ''));
  const guideAt = (locale: string, slug: string) =>
    Object.entries(GUIDES).find(([p]) => nameOf(p) === `${locale}/${slug}`)?.[1];

  const fieldCases = LOCALES.flatMap((locale) =>
    SOURCE_CARDS.map((card) => ({ locale, type: card.id, slug: guideOf(card).slug }))
      .filter(({ locale: l, slug }) => guideAt(l, slug) !== undefined),
  );

  it('reads a guide in every language the app speaks', () => {
    for (const locale of LOCALES) {
      expect(fieldCases.filter((c) => c.locale === locale).length, `no ${locale} guide to read`).toBeGreaterThan(0);
    }
  });

  // The label is QUOTED: a bold span that is the label exactly, as the guides
  // quote every control. Until 2026-09-26 this was a case-insensitive search
  // of the whole text, and a review showed what that let through: change
  // nl/microsoft's **Refresh-token** to **Vernieuwingstoken** and the case
  // still passed, because "een refresh-token" stood in plain prose two lines
  // up. A word in a sentence is not the reader's way to the box.
  it.each(fieldCases)('$locale/$slug quotes every required field of $type by the form\'s label', ({ locale, type, slug }) => {
    const quoted = new Set(boldIn(guideAt(locale, slug)!));
    const missing = credentialFieldsFor('source', type)
      .filter((f) => f.required)
      .map((f) => STRINGS[locale][f.labelKey as keyof (typeof STRINGS)['en']])
      .filter((label) => !quoted.has(label));

    expect(
      missing,
      `${locale}/${slug}.md never quotes ${missing.map((l) => `“**${l}**”`).join(', ')}, which is how the ` +
        `account form labels a field it REQUIRES for a '${type}' source in this language. Quote the label in ` +
        'bold, exactly as the screen shows it, so the reader can find the box.',
    ).toEqual([]);
  });

  const guidePaths = Object.keys(GUIDES);

  it.each(guidePaths)('%s quotes no label in the other language', (path) => {
    const locale = langOf(path) as Locale;
    const untranslated = boldIn(GUIDES[path]!).filter(
      (span) =>
        !LABELS[locale].has(span) &&
        LOCALES.some(
          (other) =>
            other !== locale &&
            (LABELS[other].get(span) ?? []).some(
              (key) => STRINGS[locale][key as keyof (typeof STRINGS)['en']] !== span,
            ),
        ),
    );
    expect(
      untranslated,
      `${nameOf(path)} quotes ${untranslated.map((s) => `“${s}”`).join(', ')} in bold, which is the ` +
        'product’s label in another language. Quote the label this language’s screen shows ' +
        '(strings.ts has it under the same key).',
    ).toEqual([]);
  });

  it.each(guidePaths)('%s: a label it quotes is named in the guide’s other language too', (path) => {
    const locale = langOf(path) as Locale;
    const slug = slugOf(path);
    for (const other of LOCALES.filter((l) => l !== locale)) {
      const twin = guideAt(other, slug);
      if (twin === undefined) continue;
      const lower = twin.toLowerCase();
      const unmatched = boldIn(GUIDES[path]!).filter((span) => {
        const keys = LABELS[locale].get(span);
        if (keys === undefined) return false;
        return !keys.some((key) => lower.includes(STRINGS[other][key as keyof (typeof STRINGS)['en']].toLowerCase()));
      });
      expect(
        unmatched,
        `${nameOf(path)} quotes ${unmatched.map((s) => `“${s}”`).join(', ')}, and ${other}/${slug}.md ` +
          'names no twin of it. The two languages of a guide send their readers to the same controls.',
      ).toEqual([]);
    }
  });
});

/**
 * APPLE'S EXPORT IS EXPERIMENTAL, AND SAYS WHAT IT LEAVES OUT (workplan 0171
 * T2). Until alpha.20 every guide that sent a reader to Apple's export carried
 * 0148 D7's *To be tested* and *we cannot read it yet*. The reader landed
 * (T1), so the guides say *Experimental*, as the archive card does, and the
 * archive guide says before *Asking for it* what Advanced Data Protection
 * leaves out, in the form's own words, with the part count the form asks.
 */
describe("Apple's export: Experimental, and Advanced Data Protection before the request (0171 T2)", () => {
  const TAG = { en: '**Experimental.**', nl: '**Experimenteel.**' } as const;
  const OLD_LINE = {
    en: 'We cannot read an Apple export yet.',
    nl: 'Een Apple-export kunnen we nog niet lezen.',
  } as const;
  const guide = (locale: Locale, slug: string): string => {
    const found = Object.entries(GUIDES).find(([p]) => nameOf(p) === `${locale}/${slug}`)?.[1];
    expect(found, `docs/guides/${locale}/${slug}.md is not served`).toBeDefined();
    return found!;
  };
  const section = (text: string, from: string, to: string): string =>
    text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from)));

  const cases = (['en', 'nl'] as Locale[]).flatMap((locale) =>
    ['apple', 'archive'].map((slug) => ({ locale, slug })),
  );

  it.each(cases)('$locale/$slug: tagged Experimental, and no longer unreadable', ({ locale, slug }) => {
    const text = guide(locale, slug);
    expect(text).toContain(TAG[locale]);
    expect(text).not.toContain(OLD_LINE[locale]);
    expect(text).not.toContain(locale === 'en' ? '**To be tested.**' : '**Te testen.**');
  });

  it.each(['en', 'nl'] as Locale[])('%s/archive: Advanced Data Protection comes before the request, with the count', (locale) => {
    const apple = section(guide(locale, 'archive'), '{#apple-privacy}', '{#from-the-flow}');
    const adp = apple.indexOf('{#apple-adp}');
    expect(adp).toBeGreaterThan(0);
    expect(adp).toBeLessThan(apple.indexOf('{#apple-request}'));
    // The form's why, in the guide, word for word.
    expect(apple).toContain(STRINGS[locale]['account.archiveProvider.apple.adp.why'].split('. ')[1]);
    expect(apple).toContain(`**${STRINGS[locale]['account.archiveProvider.apple.parts']}**`);
    // And Apple's own words, quoted, from its support pages.
    expect(apple).toContain('support.apple.com');
  });
});

/**
 * The wizard had four steps once it stopped having six, and the guides went on
 * sending people to "the credentials step", which it no longer had. The wizard
 * has retired since (0153 D5). *Start a migration* has screens, each named by
 * its heading, and no steps, so a guide names none: a step named to a customer
 * is one that does not exist.
 */
describe('the guides name no step, since no screen has one', () => {
  const STEPS_THAT_EXIST = new Set<string>();
  const NAMED_STEP = /\b(?:on|at|to|rides) the ([a-z-]+) step\b/gi;
  const stepsNamedIn = (text: string) =>
    [...text.matchAll(NAMED_STEP)].map((m) => m[1]!.toLowerCase()).filter((s) => !STEPS_THAT_EXIST.has(s));

  it('reads a step name where one is written', () => {
    expect(stepsNamedIn('the secret rides the credentials step; the id goes on the source step')).toEqual([
      'credentials',
      'source',
    ]);
  });

  it.each(Object.keys(GUIDES))('%s', (path) => {
    expect(stepsNamedIn(GUIDES[path]!)).toEqual([]);
  });

  /**
   * The Dutch guides named a step by its Dutch name, as the wizard's step bar
   * showed it ("in de stap Bron"), so the English pattern above cannot see
   * them. None is named now either.
   */
  const NAMED_STEP_NL = /\b(?:in|bij|op|naar) de stap ([A-Z][\p{L}&-]*)/gu;
  const dutchStepsNamedIn = (text: string) => [...text.matchAll(NAMED_STEP_NL)].map((m) => m[1]!);

  it('reads a Dutch step name where one is written', () => {
    expect(dutchStepsNamedIn('het geheim komt in de stap Inloggegevens; het id in de stap Bron')).toEqual([
      'Inloggegevens',
      'Bron',
    ]);
  });

  it.each(Object.keys(GUIDES).filter((path) => langOf(path) === 'nl'))('%s, by its Dutch names', (path) => {
    expect(dutchStepsNamedIn(GUIDES[path]!)).toEqual([]);
  });

  it('the product\'s own words, in both languages', () => {
    expect(Object.values(STRINGS.en).flatMap(stepsNamedIn)).toEqual([]);
    expect(Object.values(STRINGS.nl).filter((v) => /stap met inloggegevens/i.test(v))).toEqual([]);
  });
});

/**
 * A guide is served by whoever runs the service, so it calls it "this service"
 * ("deze dienst"), not "this product". Dutch "dienst" is a de-word, so a
 * sentence that points back to it says "hij", not "het". When "dit product"
 * became "deze dienst", two "het" stayed behind in the Apple guide ("het meet
 * ze, of zegt dat het dat niet deed"). The review found them.
 */
describe('the guides call it "this service", and Dutch points back to it with "hij"', () => {
  const PRODUCT = { en: /\bthis product\b/i, nl: /\bdit product\b/i } as const;
  /** "deze dienst … als het dat …" or "… dat het dat …" in one sentence. */
  const NEUTER_BACK = /\bdeze dienst\b[^.]*?\b(?:als|dat) het dat\b/gi;
  const neuterBackIn = (text: string) => [...text.matchAll(NEUTER_BACK)].map((m) => m[0]);

  it('reads "het" pointing back to "deze dienst" where it is written', () => {
    expect(neuterBackIn('Deze dienst gokt niets: het meet ze, of zegt dat het dat niet deed.')).toHaveLength(1);
    expect(neuterBackIn('Dus kan deze dienst niet schrijven, ook niet als het dat zou willen.')).toHaveLength(1);
    expect(neuterBackIn('Deze dienst meet ze, of zegt dat hij dat niet deed.')).toEqual([]);
  });

  it.each(Object.keys(GUIDES))('%s', (path) => {
    const text = GUIDES[path]!;
    const lang = langOf(path);
    if (lang === 'en' || lang === 'nl') {
      expect(PRODUCT[lang].exec(text)?.[0], `${nameOf(path)} says "this product": say "this service"`).toBeUndefined();
    }
    if (lang === 'nl') {
      expect(neuterBackIn(text), `${nameOf(path)}: "deze dienst" is a de-word, so it is "hij", not "het"`).toEqual([]);
    }
  });
});

/**
 * microsoft-setup.md told the administrator to add "exactly" four `.Read`
 * permissions and offline_access, and "nothing else" — while the consent asks
 * for `Tasks.Read` whenever Tasks is ticked, and the same guide said so further
 * down. An administrator who followed the table to the letter would leave it
 * out. The list is what somebody copies, so it names every delegated
 * permission the consent can ask for. Since workplan 0148 T1 the list lives in
 * the served Microsoft guide's own-app section, one permission per bullet,
 * which an administrator copies line by line (the renderer took no tables
 * then; it does since 0148 T6 (b)).
 */
describe('the Microsoft guide lists every permission the consent asks for', () => {
  // In both languages since 0148 T4: the Dutch administrator copies the same list.
  const cases = (['en', 'nl'] as const).flatMap((locale) =>
    [...Object.values(MICROSOFT_DOMAIN_SCOPES), MICROSOFT_OFFLINE_SCOPE].map((scope) => ({ locale, scope })),
  );

  it.each(cases)('$locale: $scope', ({ locale, scope }) => {
    const guide = Object.entries(GUIDES).find(([p]) => nameOf(p) === `${locale}/microsoft`)?.[1];
    expect(guide, `docs/guides/${locale}/microsoft.md is not served`).toBeDefined();
    expect(guide).toMatch(new RegExp(`^- \`${scope.replace(/\./g, '\\.')}\` `, 'm'));
  });
});

/**
 * THE LIST THAT WAS WRONG (workplan 0148 T8). `o365-setup.md`'s
 * application-permission list for the *Via IMAP* and *Graph API* cards named
 * `IMAP.AccessAsUser.All` and `offline_access` under Microsoft Graph's
 * APPLICATION permissions. Microsoft's permissions reference lists both as
 * delegated only (no application identifier), and an app-only token carries
 * neither. When the customer half moved into `docs/guides/`, that list stayed
 * behind, and T8 wrote the recipes afresh (below). This holds that no served
 * guide names the permission that existed only in the wrong list.
 */
describe('no served guide names the delegated IMAP permission the wrong list used', () => {
  it.each(Object.keys(GUIDES))('%s', (path) => {
    expect(
      GUIDES[path]!.includes('IMAP.AccessAsUser.All'),
      `${nameOf(path)} names IMAP.AccessAsUser.All, a DELEGATED permission that o365-setup.md ` +
        'listed as an application one. The Via IMAP card takes IMAP.AccessAsApp, under Office 365 ' +
        'Exchange Online (0148 T8).',
    ).toBe(false);
  });
});

/**
 * THE TWO RECIPES (workplan 0148 T8 (a) and (b)), in both languages.
 *
 * *Via the Graph API* and *Via IMAP* take a registration of the customer's
 * own, with APPLICATION permissions and an administrator's consent: their
 * fields are a mailbox, a tenant, a client id and a secret, and no refresh
 * token (`o365Fields()`), so the pass always mints an app-only token.
 *
 *  - (a) *Via the Graph API* mints for `https://graph.microsoft.com/.default`
 *    (`mail-source-factory.ts`) and reads `/users/{mailbox}/\u2026`, which is
 *    Microsoft Graph's application `Mail.Read`. The list names it, and names
 *    neither `IMAP.AccessAsUser.All` nor `offline_access`, which have no
 *    application form at all.
 *  - (b) *Via IMAP* mints for `https://outlook.office365.com/.default`
 *    (`buildImapSourceFromCredentials`). That token carries only permissions
 *    configured on Office 365 Exchange Online, so the recipe names
 *    `IMAP.AccessAsApp` under that API, and the two Exchange Online steps
 *    Microsoft documents for app-only IMAP: registering the application's
 *    service principal (`New-ServicePrincipal`) and giving it the mailbox
 *    (`Add-MailboxPermission`).
 *
 * The recipes sit in `{#application}`, with a subsection per card, because
 * those two cards always take the customer's own registration: a fold that
 * closes where the deployment carries Microsoft's app would hide them.
 */
describe('the Microsoft guide carries both registration recipes (0148 T8)', () => {
  /** A section's lines, from its `{#id}` heading to the next heading of its level or above, fences skipped. */
  function sectionOf(text: string, id: string): string | undefined {
    const lines: string[] = [];
    let inFence = false;
    for (const line of text.split('\n')) {
      if (line.startsWith('```')) inFence = !inFence;
      lines.push(inFence || line.startsWith('```') ? '' : line);
    }
    const raw = text.split('\n');
    const heading = new RegExp(`^(#{1,4}) .*\\{#${id}\\}\\s*$`);
    const start = lines.findIndex((line) => heading.test(line));
    if (start === -1) return undefined;
    const level = heading.exec(lines[start]!)![1]!.length;
    const end = lines.findIndex((line, i) => i > start && /^#{1,4} /.test(line) && /^#+/.exec(line)![0].length <= level);
    return raw.slice(start, end === -1 ? undefined : end).join('\n');
  }
  /**
   * The permissions a list names: one per bullet, in backticks at its start,
   * a sub-list's bullet indented under the step it belongs to.
   */
  const listed = (section: string) => [...section.matchAll(/^[ \t]*- `([^`]+)`/gm)].map((m) => m[1]!);
  const DELEGATED_ONLY = ['IMAP.AccessAsUser.All', 'offline_access'];
  /**
   * Entra's words for the kind of permission and for the consent button, as
   * its screen shows them. The Dutch guide names Entra's screens by their
   * English names until 0148 T0 reads Microsoft's Dutch screens against it,
   * and class 5 of `docs/i18n-prose-boundary.md` then wants Microsoft's own
   * Dutch, so a Dutch guide may carry either and the correct change does not
   * turn this red. The permission names, the API names and the cmdlets are
   * the same in every language and are held exactly.
   */
  const ENTRA_WORDS = {
    en: { application: /Application permissions/, consent: /Grant admin consent/ },
    nl: {
      application: /Application permissions|Toepassingsmachtigingen/,
      consent: /Grant admin consent|Beheerderstoestemming verlenen/,
    },
  } as const;

  it('reads a section to the next heading of its level, and not past it', () => {
    const doc = '### A {#a}\n- `One`\n#### B {#b}\n- `Two`\n```\n# not a heading\n```\n### C {#c}\n- `Three`\n';
    expect(listed(sectionOf(doc, 'a')!)).toEqual(['One', 'Two']);
    expect(listed(sectionOf(doc, 'b')!)).toEqual(['Two']);
    expect(sectionOf(doc, 'b')).toContain('# not a heading');
    expect(sectionOf(doc, 'missing')).toBeUndefined();
  });

  for (const locale of ['en', 'nl'] as const) {
    const guide = () => {
      const text = Object.entries(GUIDES).find(([p]) => nameOf(p) === `${locale}/microsoft`)?.[1];
      expect(text, `docs/guides/${locale}/microsoft.md is not served`).toBeDefined();
      return text!;
    };

    it(`${locale}: Via the Graph API's application permissions name Mail.Read, and no delegated-only one`, () => {
      const graph = sectionOf(guide(), 'application-graph');
      expect(graph, `${locale}/microsoft.md has no {#application-graph} section`).toBeDefined();
      expect(graph).toContain('Microsoft Graph');
      expect(graph).toMatch(ENTRA_WORDS[locale].application);
      expect(listed(graph!)).toContain('Mail.Read');
      for (const permission of DELEGATED_ONLY) {
        expect(listed(graph!), `${permission} is delegated only`).not.toContain(permission);
      }
      // Nowhere in the registration these cards need, not even in passing.
      const application = sectionOf(guide(), 'application')!;
      for (const permission of DELEGATED_ONLY) expect(application).not.toContain(permission);
      expect(application).toMatch(ENTRA_WORDS[locale].consent);
    });

    it(`${locale}: Via IMAP's recipe names IMAP.AccessAsApp under Office 365 Exchange Online, and the two Exchange steps`, () => {
      const imap = sectionOf(guide(), 'application-imap');
      expect(imap, `${locale}/microsoft.md has no {#application-imap} section`).toBeDefined();
      expect(imap).toContain('Office 365 Exchange Online');
      expect(listed(imap!)).toContain('IMAP.AccessAsApp');
      expect(imap).toMatch(ENTRA_WORDS[locale].consent);
      expect(imap).toMatch(/\bNew-ServicePrincipal\b/);
      expect(imap).toMatch(/\bAdd-MailboxPermission\b/);
      // The Via IMAP card's own subsection points at its recipe.
      expect(sectionOf(guide(), 'oauth2')).toContain('](#application-imap)');
      expect(sectionOf(guide(), 'graph')).toContain('](#application-graph)');
    });
  }
});
