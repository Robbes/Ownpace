// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A BODY A CLIENT CANNOT SEND IS A REFUSAL, NOT A SILENCE (2026-12-25; workplan 0006 §AK).
 *
 * The rule itself. The clients that ask it are held to it, each by a request
 * of its own, in `packages/connectors/src/a-body-a-client-cannot-send.unit.test.ts`
 * and `packages/engines/src/a-body-a-client-cannot-send.unit.test.ts`, and by
 * a reading of the sources in `scripts/a-body-a-client-cannot-send.unit.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { textBodyOf } from './a-body-a-client-cannot-send.ts';

const ITEM = 'https://dav.example.test/calendars/anna%40example.org/home/1.ics';
const asked = (body: unknown, url = ITEM) => (): string | undefined => textBodyOf({ method: 'PUT', url, body }, 'The CalDAV target');

describe('what a client that sends text does with the body it is handed', () => {
  it.each([
    ['text', 'BEGIN:VCALENDAR'],
    ['text that is empty', ''],
    ['no body', undefined],
  ])('%s goes as it is', (_what, body) => {
    expect(asked(body)()).toBe(body);
  });

  it.each([
    ['bytes', new Uint8Array([1, 2, 3]), 'bytes'],
    ['a Buffer', Buffer.from('BEGIN:VCALENDAR'), 'bytes'],
    ['an ArrayBuffer', new ArrayBuffer(4), 'bytes'],
    ['a stream', new ReadableStream<Uint8Array>(), 'a stream'],
    ['an object', { text: 'BEGIN:VCALENDAR' }, 'a body that is not text'],
    ['null', null, 'a body that is not text'],
    ['a number', 0, 'a body that is not text'],
  ])('%s is refused, and said for what it is', (_what, body, handed) => {
    expect(asked(body)).toThrow(
      `The CalDAV target sends text, and was handed ${handed} for PUT to dav.example.test. ` +
        'It refuses rather than send the request without its body: a write without it empties what it was meant to change, and reports success.',
    );
  });

  it('names the method and the host, and never the path, which can hold somebody’s address', () => {
    let said = '';
    try {
      asked(new Uint8Array(1))();
    } catch (err) {
      said = (err as Error).message;
    }
    expect(said).toContain('for PUT to dav.example.test.');
    for (const part of ['anna', 'example.org', 'calendars', '1.ics']) expect(said, part).not.toContain(part);
  });

  it('says so of an address that does not parse, and still refuses', () => {
    expect(asked(new Uint8Array(1), '/calendars/anna/1.ics')).toThrow('for PUT to an address that does not parse.');
  });
});
