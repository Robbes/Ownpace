// Copyright 2026 The Ownpace authors (Apache-2.0)

/** What Nextcloud keeps by itself, told by the last part of an address (`kept-by-nextcloud.ts`). */

import { describe, expect, it } from 'vitest';
import { isKeptByNextcloud } from './kept-by-nextcloud.ts';

describe('a collection that Nextcloud keeps by itself', () => {
  it.each([
    '/remote.php/dav/calendars/anna%40example.test/contact_birthdays/',
    '/addressbooks/users/anna/z-server-generated--system/',
    'https://cloud.example.test/remote.php/dav/addressbooks/users/anna/z-app-generated--contactsinteraction--recent',
    'contact_birthdays',
  ])('is known by the last part of its address: %s', (path) => {
    expect(isKeptByNextcloud(path)).toBe(true);
  });

  it.each(['/calendars/anna/personal/', '/calendars/contact_birthdays/personal/', '/calendars/anna/contact_birthdays_2026/', '/calendars/anna/', '/', ''])(
    'is no other one: "%s"',
    (path) => {
      expect(isKeptByNextcloud(path)).toBe(false);
    },
  );
});
