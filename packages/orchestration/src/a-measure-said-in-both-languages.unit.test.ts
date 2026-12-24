// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TEST'S LINE PER DATA TYPE, IN BOTH LANGUAGES (2026-12-24).
 *
 * A Test says under the account why a data type was not measured, and *Where
 * does it go?* says why a saved account does not take one. Both show the
 * sentence the measure wrote, and it was written in English alone: a Dutch
 * page read *Email: Not measured: the server did not accept this user name and
 * password (it answered 401).* What a provider answered with a status has had
 * its Dutch since 2026-11-25 (`plain`), and a refusal at an address the tester
 * typed since workplan 0136 T3 (`said`); every sentence beside those had none.
 *
 * What this holds: each sentence a screen can say has its Dutch beside it,
 * for every kind of account that is measured, with the server's or the
 * provider's own words inside it as they came; no face is written in these
 * two files without it, unless nobody could ask about it, which no screen
 * says; and a Dutch guide that quotes such a line quotes the Dutch one.
 */

import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reasonEarnsASentence } from '@openmig/shared';
import {
  qualifyAccount,
  qualifyArchive,
  qualifyCirruxDrive,
  qualifyDropbox,
  qualifyGoogleGrant,
  type AccountQualification,
  type QualifiedDomain,
} from './account-qualification.ts';
import { qualifyMicrosoftAccount } from './microsoft-account-test.ts';

const CREDS = { username: 'anna@example.test', password: 'a-password' };
const THEIR_WORDS = 'the words of somebody else, as they came';
/** Words an English sentence of ours has and a Dutch one never does. */
const ENGLISH = /\b(?:the|this|that|not|and|from|was|with|does|cannot|answered|unmeasured)\b/i;

const answering = (status: number, body: unknown = '') =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })));
const failing = (message = THEIR_WORDS) =>
  vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error(message))));
afterEach(() => vi.unstubAllGlobals());

/** Whether a screen can say this face's sentence: a measured no, or an unknown whose reason earns one. */
const canBeSaid = (face: QualifiedDomain): boolean =>
  face.answer === 'no' || (face.answer === 'unknown' && reasonEarnsASentence(face.reason));

/** Every face of an answer that a screen can say, held to the rule. `theirs` is what is not ours to translate. */
function held(what: string, faces: Iterable<QualifiedDomain>, theirs = THEIR_WORDS): QualifiedDomain[] {
  const said = [...faces].filter(canBeSaid);
  expect(said.length, `${what}: nothing to say`).toBeGreaterThan(0);
  for (const face of said) {
    expect(face.detailNl, `${what}: "${face.detail}" has no Dutch`).toBeTypeOf('string');
    const ours = face.detailNl!.replace(theirs, '');
    expect(ours, `${what}: English left in the Dutch`).not.toMatch(ENGLISH);
    // What somebody else said stands in both, as it came.
    expect(face.detailNl!.includes(theirs), what).toBe(face.detail.includes(theirs));
  }
  return said;
}
const facesOf = (q: AccountQualification | undefined): QualifiedDomain[] => Object.values(q!.domains);

describe('a JMAP server that refuses the password, or does not answer', () => {
  const measured = () => qualifyAccount('jmap', { baseUrl: 'https://mail.example.test' }, CREDS);

  it('says so of each data type in Dutch beside the English', async () => {
    answering(401);
    for (const face of held('401', facesOf(await measured()))) {
      expect(face.detail).toBe('Not measured: the server did not accept this user name and password (it answered 401).');
      expect(face.detailNl).toBe(
        'Niet gemeten: de server accepteerde deze gebruikersnaam en dit wachtwoord niet (antwoord: 401).',
      );
    }
  });

  it('and so for another status, an answer that cannot be read, and what the server says it does not offer', async () => {
    answering(500);
    for (const face of held('500', facesOf(await measured()))) expect(face.detailNl).toContain('antwoordde 500');
    failing();
    for (const face of held('unread', facesOf(await measured()))) expect(face.detailNl).toContain(THEIR_WORDS);
    answering(200, { capabilities: {} });
    const none = (await measured())!.domains;
    held('no capability', Object.values(none));
    expect(none.mail.detailNl).toBe('De server antwoordde, en zegt dat hij geen e-mail aanbiedt.');
    expect(none.contact.detailNl).toBe('De server antwoordde, en zegt dat hij geen contacten aanbiedt.');
  });
});

describe('every other account that is measured', () => {
  const refusing = { imapListable: () => ({ listFolders: async () => Promise.reject(new Error(THEIR_WORDS)) }) };

  it('a refused question, at an address somebody typed and at a provider’s own', async () => {
    failing();
    held('imap', facesOf(await qualifyAccount('imap', { host: 'imap.example.test' }, CREDS, refusing)));
    held('caldav', facesOf(await qualifyAccount('caldav', { url: 'https://dav.example.test/dav/' }, CREDS)));
    held('apple', facesOf(await qualifyAccount('apple', {}, CREDS, refusing)));
    held('soverin', facesOf(await qualifyAccount('soverin', { host: 'dav.example.test' }, CREDS, refusing)));
    held('infomaniak', facesOf(await qualifyAccount('infomaniak', { host: 'dav.example.test' }, CREDS, refusing)));
  });

  it('a mail face that is a field short, each of its three ways', async () => {
    failing();
    const mail = async (kind: string, config: Record<string, unknown>, creds: Record<string, string>) =>
      held(kind, [(await qualifyAccount(kind, { host: 'dav.example.test', ...config }, creds, refusing))!.domains.mail])[0]!;
    // A Soverin account saved without its mail server.
    expect((await mail('soverin', {}, CREDS)).detailNl).toBe(
      'Bij dit account staat geen adres van een mailserver, dus is de e-mail niet gemeten. Vul de mailserver (mailHost) ' +
        'in bij het account om dat wel te doen.',
    );
    // An Infomaniak account without the mailbox's own login, and without its mail server too.
    expect((await mail('infomaniak', { mailHost: 'mail.example.test' }, CREDS)).detailNl).toMatch(
      /^Bij dit account staan geen inloggegevens voor e-mail, dus is de e-mail niet gemeten: .+ ontbreken\./,
    );
  });

  it('Cirrux Drive: no app here, not connected, and a refusal', async () => {
    const grant = { ...CREDS, cirruxDriveRefreshToken: 'x' };
    const app = { CIRRUX_OAUTH_CLIENT_ID: 'an-id', CIRRUX_OAUTH_CLIENT_SECRET: 'a-secret' };
    held('no app', [await qualifyCirruxDrive(CREDS, { env: {} })]);
    const [notConnected] = held('not connected', [await qualifyCirruxDrive(CREDS, { env: app })]);
    expect(notConnected!.detailNl).toContain('Cirrux Drive verbinden');
    const refused = await qualifyCirruxDrive(grant, {
      env: app,
      cirruxDrive: () => ({
        profile: async () => Promise.reject(new Error(THEIR_WORDS)),
        storage: async () => ({}) as never,
        listFolder: async () => ({ folders: [], files: [] }) as never,
      }),
    });
    held('refused', [refused]);
  });

  it('Google: a service account, a token that is none, an exchange that failed, and a data type not granted', async () => {
    const google = (creds: Record<string, string>, reach?: Error) =>
      qualifyGoogleGrant('google', { clientId: 'c', clientSecret: 's', ...creds }, {
        tokenEndpoint: 'https://token.example.test',
        ...(reach ? { reach: { user: 'anna@example.test', listable: () => ({ listFolders: async () => Promise.reject(reach) }) } } : {}),
      });
    held('domain-wide delegation', facesOf(await google({ serviceAccountKey: '{}' })));
    held('no sign-in yet', facesOf(await google({})));
    answering(200, 'not json');
    held('no token', facesOf(await google({ refreshToken: 'r' })));
    failing();
    held('the exchange failed', facesOf(await google({ refreshToken: 'r' })));
    answering(200, { access_token: 'a', scope: 'https://mail.google.com/' });
    const some = await google({ refreshToken: 'r' }, new Error(THEIR_WORDS));
    held('not granted, and one refused', facesOf(some));
    expect(some!.domains.mail.detailNl).toBe(`Kon niet worden gelezen: ${THEIR_WORDS}`);
    expect(some!.domains.contact.detailNl).toContain('https://www.googleapis.com/auth/carddav niet');
  });

  it('Microsoft: no permission kept, an exchange that failed, a token that is none, and a data type not granted', async () => {
    const microsoft = (creds: Record<string, string>) =>
      qualifyMicrosoftAccount('microsoft', {}, { clientId: 'c', ...creds }, { tokenEndpoint: 'https://token.example.test' });
    const none = held('no refresh token', facesOf(await microsoft({})));
    expect(none[0]!.detailNl).toMatch(/^Niet gemeten — .*Verbinden met Microsoft/s);
    failing();
    held('the exchange failed', facesOf(await microsoft({ refreshToken: 'r' })));
    answering(200, 'not json');
    held('no token', facesOf(await microsoft({ refreshToken: 'r' })));
    answering(200, { access_token: 'a', scope: '' });
    held('not granted', facesOf(await microsoft({ refreshToken: 'r' })));
  });

  it('a Dropbox and an export: what they have not got, and what could not be opened', async () => {
    failing();
    held('dropbox', facesOf(await qualifyDropbox('dropbox', {}, { clientId: 'k', clientSecret: 's', refreshToken: 'r' })));
    // A refusal of ours says its own Dutch, and not the English inside a Dutch frame.
    const noApp = (await qualifyDropbox('dropbox', {}, { refreshToken: 'r' }))!.domains.file;
    held('dropbox with no app', [noApp]);
    expect(noApp.detailNl).toMatch(/^Kon niet worden gelezen: De Dropbox-bron: App-sleutel en App-secret zijn niet ingesteld\. /);
    // Why an export did not open is the archive reader's to say, in its own words.
    for (const provider of ['google-takeout', 'apple-privacy']) {
      const export_ = (await qualifyArchive('archive', { provider, path: '/no/such/export' }))!;
      const reader = export_.domains.file.detail.replace('Unmeasured — the archive could not be opened: ', '');
      expect(reader).toContain('nothing is at /no/such/export');
      held(provider, facesOf(export_), reader);
      expect(export_.domains.task.detailNl).toContain(provider === 'apple-privacy' ? 'geen herinneringen' : 'geen taken');
    }
  });
});

describe('no face is written without it', () => {
  /** The answer, reason and spreads of each object in a file that says a face's answer by a literal. */
  function facesWrittenIn(file: string): Array<{ line: number; answer: string; reason: string | undefined; inBoth: boolean }> {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const found: Array<{ line: number; answer: string; reason: string | undefined; inBoth: boolean }> = [];
    const visit = (node: ts.Node): void => {
      if (ts.isObjectLiteralExpression(node)) {
        const value = (name: string): string | undefined => {
          const p = node.properties.find((x) => ts.isPropertyAssignment(x) && x.name.getText(source) === name);
          return p && ts.isPropertyAssignment(p) ? p.initializer.getText(source).replace(/^'|'$/g, '') : undefined;
        };
        const answer = value('answer');
        if (answer === 'no' || answer === 'unknown') {
          found.push({
            line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
            answer,
            reason: value('reason'),
            inBoth: node.properties.some((x) => ts.isSpreadAssignment(x) && x.expression.getText(source).startsWith('inBoth(')),
          });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return found;
  }

  it.each([
    ['./account-qualification.ts', 20],
    ['./microsoft-account-test.ts', 3],
  ] as const)('in %s: each no and each unknown is said in both languages, or nobody could ask', (file, atLeast) => {
    const faces = facesWrittenIn(file);
    expect(faces.length).toBeGreaterThanOrEqual(atLeast);
    expect(faces.filter((f) => !f.inBoth && f.reason !== 'notAskable').map((f) => `${file}:${f.line}`)).toEqual([]);
  });

  /** What the guides in a language quote of these sentences, in bold, for somebody to find the line on their screen. */
  function quotedIn(language: 'en' | 'nl'): string[] {
    const sentences = ['./account-qualification.ts', './microsoft-account-test.ts']
      .map((file) => readFileSync(new URL(file, import.meta.url), 'utf8').replace(/['"`]\s*\+\s*['"`]/g, ''))
      .join('\n');
    const guides = new URL(`../../../docs/guides/${language}/`, import.meta.url);
    return readdirSync(guides).flatMap((name) =>
      [...readFileSync(new URL(name, guides), 'utf8').matchAll(/\*\*([A-Z][^*\n]+)\*\*/g)]
        .map((match) => match[1]!)
        .filter((quote) => quote.split(' ').length > 4 && sentences.includes(quote))
        .map((quote) => `${name}: ${quote}`),
    );
  }

  it('and the Dutch guides quote it in Dutch, as many of them as the English ones do', () => {
    expect(quotedIn('nl').filter((quote) => ENGLISH.test(quote))).toEqual([]);
    expect(quotedIn('nl')).toHaveLength(quotedIn('en').length);
    expect(quotedIn('en').length).toBeGreaterThan(3);
  });
});
