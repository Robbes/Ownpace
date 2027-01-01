// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A TURN FOR AN ADDRESS (`firstWriteTo`, 0092 T43): who takes one, and that it is always given back.
 *
 * `two-first-writes-at-once.unit.test.ts` holds the writers to it. Here it is the turn alone.
 */
import { describe, expect, it } from 'vitest';
import { firstWriteTo } from './dav-first-write.ts';

const AT = 'https://cloud.example/remote.php/dav/files/noor/cv.pdf';
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A server that looks first and writes then, as a real Nextcloud does. */
function server() {
  const files = new Map<string, string>();
  return {
    files,
    async put(text: string): Promise<number> {
      const there = files.has('cv.pdf');
      await pause(10);
      if (there) return 412;
      files.set('cv.pdf', text);
      return 201;
    },
  };
}

describe('a turn for an address', () => {
  it('a write that throws, at once or later, gives its turn back, and its error comes out', async () => {
    const order: string[] = [];
    const first = firstWriteTo(AT, 'a', async () => {
      await pause(5);
      order.push('a');
      throw new Error('fetch failed');
    });
    const second = firstWriteTo(AT, 'b', () => {
      order.push('b');
      throw new Error('at once');
    });
    const third = firstWriteTo(AT, 'c', async () => void order.push('c'));
    await expect(first).rejects.toThrow('fetch failed');
    await expect(second).rejects.toThrow('at once');
    await third;
    expect(order).toEqual(['a', 'b', 'c']);
  });

  it('of thirty at once one is written, each once, and another address waits for nobody', async () => {
    const { files, put } = server();
    let sent = 0;
    const said = await Promise.all(Array.from({ length: 30 }, (_, n) => firstWriteTo(AT, `w${n}`, () => ((sent += 1), put(`of ${n}`)))));
    expect([sent, said.filter((status) => status === 201).length, files.get('cv.pdf')]).toEqual([30, 1, 'of 0']);
    let over = false;
    const slow = firstWriteTo(AT, 'slow', () => pause(200)).then(() => (over = true));
    await firstWriteTo(`${AT}x`, 'other', async () => undefined);
    expect(over).toBe(false);
    await slow;
  });
});

describe('one place, written in two ways', () => {
  it('the two addresses that a Nextcloud has for one file take turns as well', async () => {
    const { put } = server();
    const USER = 'noor';
    const old = 'https://cloud.example/remote.php/webdav/cv.pdf';
    const said = await Promise.all([firstWriteTo(AT, 'a', () => put('of one')), firstWriteTo(old, 'b', () => put('of the other'), USER)]);
    expect(said).toEqual([201, 412]);
  });
});

it('the two addresses of one file take turns also for a name with an @, as it is mostly typed in an address', async () => {
  const files = new Set<string>();
  const put = async (): Promise<number> => {
    const there = files.has('cv.pdf');
    await new Promise((resolve) => setTimeout(resolve, 10));
    if (there) return 412;
    files.add('cv.pdf');
    return 201;
  };
  const user = 'noor@home.example';
  const said = await Promise.all([
    firstWriteTo(`https://cloud.example/remote.php/dav/files/${user}/cv.pdf`, 'a', put, user),
    firstWriteTo('https://cloud.example/remote.php/webdav/cv.pdf', 'b', put, user),
  ]);
  expect(said).toEqual([201, 412]);
});
