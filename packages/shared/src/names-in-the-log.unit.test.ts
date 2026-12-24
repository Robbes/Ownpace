// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ERROR'S WORDS WITHOUT THE NAME OF WHAT IT IS ABOUT (2026-12-24; workplans
 * 0055 T3 (e) and 0129).
 *
 * The operator's log names an item by a hash and no folder at all, and said so.
 * It then repeated the server's error, whose last words were the command we had
 * sent: `EXAMINE "Personal/Divorce lawyer"`. A server says a name back in more
 * ways than one, so each way is a case here.
 */

import { describe, expect, it } from 'vitest';
import { loggableError, loggableWords } from './loggable-error.ts';
import { NAME_LEFT_OUT, aboutThese, askingAbout, inTheLog, namesItIsAbout, namesOf, withoutNames } from './names-in-the-log.ts';
import { RemoteRefusal } from './remote-refusal.ts';

const FOLDER = 'Personal/Divorce lawyer';

describe('what a log line calls a folder', () => {
  it('is twelve characters of its name’s sha256, the same on every line and as PostgreSQL makes them', () => {
    // SELECT left(encode(sha256(convert_to('Privé', 'UTF8')), 'hex'), 12)
    expect(inTheLog('Privé')).toBe('15d4543db06f');
    expect(inTheLog(FOLDER)).toMatch(/^[0-9a-f]{12}$/);
    expect(inTheLog(FOLDER)).not.toBe(inTheLog(`${FOLDER}s`));
  });
});

describe('words without the names they hold', () => {
  it.each([
    ['as it is', FOLDER, `NO [NONEXISTENT] Unknown Mailbox: ${FOLDER} (Failure)`, `NO [NONEXISTENT] Unknown Mailbox: ${NAME_LEFT_OUT} (Failure)`],
    ['its last part alone', FOLDER, 'NO [NOPERM] No right to read "Divorce lawyer"', `NO [NOPERM] No right to read "${NAME_LEFT_OUT}"`],
    ['inside a quoted string', 'My "ex"', 'BAD in answer to: EXAMINE "My \\"ex\\""', `BAD in answer to: EXAMINE "${NAME_LEFT_OUT}"`],
    ['in IMAP’s own encoding', 'Privé & Müller', 'NO no such mailbox: Priv&AOk- &- M&APw-ller', `NO no such mailbox: ${NAME_LEFT_OUT}`],
    ['with a slash in that encoding', '東京', 'NO no such mailbox: &Z3FOrA-', `NO no such mailbox: ${NAME_LEFT_OUT}`],
    ['percent-encoded', 'Privé notes', '404 for https://cloud.example.org/dav/Priv%C3%A9%20notes/', `404 for https://cloud.example.org/dav/${NAME_LEFT_OUT}/`],
    ['percent-encoded, a folder inside a folder', 'Privé notes/Müller', '404 for https://cloud.example.org/dav/Priv%C3%A9%20notes/M%C3%BCller', `404 for https://cloud.example.org/dav/${NAME_LEFT_OUT}`],
    ['percent-encoded as one value, its slash too', 'Letters & photos/2024', 'GET /v2/list?folder=Letters%20%26%20photos%2F2024 failed', `GET /v2/list?folder=${NAME_LEFT_OUT} failed`],
    ['decoded, where the path we know is encoded', '/dav/someone/Priv%C3%A9%20notes/', 'File not found: Privé notes', `File not found: ${NAME_LEFT_OUT}`],
    ['twice', 'Lawyers', 'Lawyers is gone, so Lawyers cannot be read', `${NAME_LEFT_OUT} is gone, so ${NAME_LEFT_OUT} cannot be read`],
  ])('%s', (_how, name, said, left) => {
    expect(withoutNames(said, [name])).toBe(left);
  });

  it('takes the longest first, so half a path is not left standing', () => {
    expect(withoutNames('no Taxes/2024/Letters here', ['Letters', 'Taxes/2024/Letters'])).toBe(`no ${NAME_LEFT_OUT} here`);
  });

  it('leaves the words whole where nobody is named: a name of two characters, INBOX, and none at all', () => {
    const said = 'NO [SERVERBUG] INBOX is not ok';
    expect(withoutNames(said, ['ok', 'INBOX', '', '  ', undefined])).toBe(said);
  });

  it('reads a name that is no percent-encoding as it is', () => {
    expect(withoutNames('no such folder: 100% sure', ['100% sure'])).toBe(`no such folder: ${NAME_LEFT_OUT}`);
  });
});

describe('what the log may repeat of an error', () => {
  const refusal = (words?: string) =>
    new RemoteRefusal(`The IMAP server refused: ${words ?? 'NO'} (in answer to: EXAMINE "${FOLDER}")`, {
      protocol: 'imap',
      ...(words === undefined ? {} : { providerWords: words }),
    });

  it('is what an IMAP server answered, and never the command we sent it, which names the folder', () => {
    expect(loggableWords(refusal('NO [NOPERM] You may not read this'))).toBe('The IMAP server refused: NO [NOPERM] You may not read this');
    expect(loggableWords(refusal())).toBe('The IMAP server refused.');
  });

  it('is without the names whoever threw it said it is about, at any depth, and the error keeps its words', () => {
    const error = refusal(`NO no such mailbox: ${FOLDER}`);
    expect(aboutThese(error, [FOLDER, undefined])).toBe(error);
    expect(loggableWords(error)).toBe(`The IMAP server refused: NO no such mailbox: ${NAME_LEFT_OUT}`);
    expect(error.message).toContain(FOLDER);

    const further = new Error(`25 items failed in a row. Last error: ${error.message}`, { cause: error });
    expect(loggableWords(further)).not.toContain('Divorce');
    expect(loggableWords(further)).toContain('25 items failed in a row. Last error: ');
  });

  it('is another error’s own words, and a thrown value that is no error', () => {
    expect(loggableWords(aboutThese(new Error('File source returned no content for Taxes/2024.pdf'), ['Taxes/2024.pdf']))).toBe(
      `File source returned no content for ${NAME_LEFT_OUT}`,
    );
    expect(loggableWords('just words')).toBe('just words');
    expect(aboutThese('just words', ['words'])).toBe('just words');
  });

  it('adds what a caller further up knows, and keeps the newest when one error is thrown for every item of a folder', () => {
    const error = new Error('Nothing about "Item one", "Item 99" or "Letters"');
    aboutThese(error, ['Item one']);
    aboutThese(error, ['Letters']);
    expect(loggableWords(error)).toBe(`Nothing about "${NAME_LEFT_OUT}", "Item 99" or "${NAME_LEFT_OUT}"`);

    for (let at = 2; at < 100; at += 1) aboutThese(error, [`Item ${at}`]);
    expect(loggableWords(error)).toBe(`Nothing about "Item one", "${NAME_LEFT_OUT}" or "Letters"`);
  });

  it('does not turn in circles where a cause is its own', () => {
    const error = new Error('one') as Error & { cause?: unknown };
    error.cause = error;
    expect(loggableWords(error)).toBe('one');
  });

  it('is what a thrown thing says that is no Error but has a message', () => {
    expect(loggableWords({ message: 'said by a client of its own' })).toBe('said by a client of its own');
    expect(loggableWords(undefined)).toBe('undefined');
  });
});

describe('who says what an error is about', () => {
  it('whoever asked: what the question ends in is about the names it was asked with, and an answer passes', async () => {
    const thrown = new Error(`404 for ${FOLDER}`);
    await expect(askingAbout([FOLDER, undefined], () => Promise.reject(thrown))).rejects.toBe(thrown);
    expect(namesItIsAbout(thrown)).toEqual([FOLDER]);
    await expect(askingAbout([FOLDER], () => Promise.resolve('listed'))).resolves.toBe('listed');
  });

  it('an item’s row: its folder, itself and what it is called, and where its copy stands when that is a path', () => {
    const row = { collection: 'Taxes', naturalKey: 'Taxes/2024.pdf', displayName: '2024.pdf', targetId: '/files/someone/Taxes/2024.pdf' };
    expect(namesOf(row)).toEqual(['Taxes', 'Taxes/2024.pdf', '2024.pdf', '/files/someone/Taxes/2024.pdf']);
    expect(namesOf({ ...row, targetId: '14012' })).toEqual(['Taxes', 'Taxes/2024.pdf', '2024.pdf', undefined]);
  });

  it('an error’s causes add theirs', () => {
    const cause = aboutThese(new Error('no such folder'), ['Taxes']);
    expect(namesItIsAbout(aboutThese(new Error('the pass ended', { cause }), ['Letters']))).toEqual(['Letters', 'Taxes']);
  });
});

describe('an error handed to the logger whole', () => {
  /** Every string the logged copy holds, wherever: what `console.error` would print. */
  const printed = (error: unknown): string => {
    const seen = new Set<unknown>();
    const read = (value: unknown): string => {
      if (typeof value === 'string') return value;
      if (typeof value !== 'object' || value === null || seen.has(value)) return '';
      seen.add(value);
      return Reflect.ownKeys(value)
        .map((key) => read((value as Record<PropertyKey, unknown>)[key]))
        .join('\n');
    };
    return read(loggableError(error));
  };

  it('loses the names in its message, its stack, its other texts, its cause and the errors it gathers', () => {
    const cause = Object.assign(new Error(`no such mailbox: ${FOLDER}`), { responseText: `Unknown Mailbox: ${FOLDER}` });
    const error = Object.assign(new AggregateError([new Error(`once more: ${FOLDER}`)], `could not read ${FOLDER}`, { cause }), {
      where: `in ${FOLDER}`,
    });
    aboutThese(error, [FOLDER]);
    expect(printed(error)).not.toContain('Divorce');
    expect(printed(error)).toContain(`could not read ${NAME_LEFT_OUT}`);
    expect(printed(error)).toContain(`no such mailbox: ${NAME_LEFT_OUT}`);
    expect(printed(error)).toContain(`once more: ${NAME_LEFT_OUT}`);
    expect(printed(error)).toContain(`in ${NAME_LEFT_OUT}`);
    // The one that was thrown keeps its words: the owner's screen shows them.
    expect(error.message).toBe(`could not read ${FOLDER}`);
    expect(cause.responseText).toContain(FOLDER);
  });

  it('is printed as it is where nothing in it names what it is about', () => {
    const error = aboutThese(new Error('the connection was closed'), [FOLDER]);
    expect(loggableError(error)).toBe(error);
  });

  it('says nothing of the command imapflow sent, nor of the mailbox a lock waited for, though nobody tagged it', () => {
    // As imapflow 2.15 throws a refused command, and a lost connection.
    const refused = Object.assign(new Error('Command failed'), {
      response: { tag: '7', command: 'NO', attributes: [{ type: 'TEXT', value: `Unknown Mailbox: ${FOLDER}` }] },
      responseStatus: 'NO',
      executedCommand: `7 EXAMINE "${FOLDER}"`,
      responseText: 'Server Unavailable',
    });
    expect(printed(refused)).not.toContain('Divorce');
    expect(printed(refused)).toContain('Server Unavailable');
    const lost = Object.assign(new Error('Connection not available'), { code: 'NoConnection', rejectedFrom: 'connection', path: FOLDER });
    expect(printed(lost)).not.toContain('Divorce');
    // A file error's path is a place of ours, and stays.
    const file = Object.assign(new Error('ENOENT'), { code: 'ENOENT', path: '/data/openmig.db' });
    expect(loggableError(file)).toBe(file);
  });
});
