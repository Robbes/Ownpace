// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A START-UP LINE THAT NAMES NO RECIPIENT (an outside, read-only check, RSK-01,
 * 2026-12-20; workplan 0006 §AD).
 *
 * The appliance logs `announcement` once at start-up, at info
 * (`apps/selfhost/src/index.ts`). It read `notifications: ON → owner@…, …`,
 * every address in `NOTIFY_TO`, in a log that on Windows keeps ProgramData's
 * permissive defaults and whose last lines `collect-evidence.ps1` pastes into
 * a file meant for chats and issues. The line now says how many and where:
 * the count and the domains. It keeps the relay, its port and the language,
 * which is what somebody reading the log needs ("the box has three mail
 * relays"). The OFF lines name variables, never people, and stay as they were.
 *
 * Since 2026-12-29 an entry that is not one address gets no mail (workplan
 * 0119; `smtp-transport.ts`), so the line says that of each one it counts. A
 * name before an address in angle brackets is such an entry.
 */

import { describe, it, expect } from 'vitest';
import { notifierFromEnv } from './notifier-from-env.ts';

const TWO_DOMAINS = {
  SMTP_HOST: 'smtp.example.nl',
  NOTIFY_FROM: 'ownpace@example.nl',
  NOTIFY_TO: 'owner@example.nl, Partner@Example.NL,accounts@example.org',
  NOTIFY_LOCALE: 'nl',
};

function onLine(env: { readonly [key: string]: string | undefined }): string {
  const channel = notifierFromEnv(env, () => {});
  expect(channel.config.enabled).toBe(true);
  return channel.announcement;
}

/** How many times `needle` occurs in `haystack`. */
function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe('the ON line', () => {
  it('holds no @, so no address and no part of one', () => {
    const line = onLine(TWO_DOMAINS);
    expect(line).not.toContain('@');
    for (const name of ['owner', 'partner', 'Partner', 'accounts']) {
      expect(line).not.toContain(name);
    }
  });

  it('names the count and each domain once, a domain shared by two recipients too', () => {
    const line = onLine(TWO_DOMAINS);
    expect(line).toBe('notifications: ON → 3 recipients at example.nl, example.org (nl, via smtp.example.nl:587)');
    // The relay's own name holds `example.nl` too, so count in the part before it.
    const who = line.slice(0, line.lastIndexOf(' ('));
    expect(occurrences(who, '3 recipients')).toBe(1);
    expect(occurrences(who, 'example.nl')).toBe(1);
    expect(occurrences(who, 'example.org')).toBe(1);
  });

  it('says "recipient" for one', () => {
    expect(onLine({ ...TWO_DOMAINS, NOTIFY_TO: 'owner@example.nl', NOTIFY_LOCALE: undefined })).toBe(
      'notifications: ON → 1 recipient at example.nl (en, via smtp.example.nl:587)',
    );
  });

  it('keeps the relay, its port and the language', () => {
    const line = onLine({ ...TWO_DOMAINS, SMTP_PORT: '2525' });
    expect(line).toContain('via smtp.example.nl:2525');
    expect(line).toContain('(nl, ');
  });

  it('counts a value that is not an address, without echoing it', () => {
    const line = onLine({ ...TWO_DOMAINS, NOTIFY_TO: 'owner@example.nl,owner.example.org' });
    expect(line).toBe(
      'notifications: ON → 2 recipients at example.nl; 1 is not an address, and gets no mail (nl, via smtp.example.nl:587)',
    );
    expect(line).not.toContain('owner');
  });

  it('counts an entry with a name before the address, and two of them, and says they get no mail', () => {
    const named = onLine({ ...TWO_DOMAINS, NOTIFY_TO: 'owner@example.nl, The Partner <partner@example.org>' });
    expect(named).toBe(
      'notifications: ON → 2 recipients at example.nl; 1 is not an address, and gets no mail (nl, via smtp.example.nl:587)',
    );
    const two = onLine({ ...TWO_DOMAINS, NOTIFY_TO: 'owner@example.nl, The Partner <partner@example.org>, accounts@example.org;books@example.org' });
    expect(two).toBe(
      'notifications: ON → 3 recipients at example.nl; 2 are not addresses, and get no mail (nl, via smtp.example.nl:587)',
    );
    for (const line of [named, two]) {
      expect(line).not.toContain('@');
      for (const part of ['Partner', 'partner', 'accounts', 'books', 'example.org']) expect(line).not.toContain(part);
    }
  });
});

describe('the OFF lines', () => {
  it('are unchanged: nothing set', () => {
    expect(notifierFromEnv({}, () => {}).announcement).toBe(
      'notifications: OFF — no SMTP settings configured (SMTP_HOST, NOTIFY_FROM, NOTIFY_TO)',
    );
  });

  it('are unchanged: half set', () => {
    expect(notifierFromEnv({ SMTP_HOST: 'smtp.example.nl' }, () => {}).announcement).toBe(
      'notifications: OFF — SMTP is partly configured and therefore OFF — missing: NOTIFY_FROM, NOTIFY_TO. ' +
        'Set them all, or unset the rest to silence this.',
    );
  });

  it('are unchanged: self-signed in production', () => {
    const line = notifierFromEnv(
      { ...TWO_DOMAINS, SMTP_ALLOW_SELF_SIGNED: 'true', NODE_ENV: 'production' },
      () => {},
    ).announcement;
    expect(line.startsWith('notifications: OFF — SMTP_ALLOW_SELF_SIGNED is set and NODE_ENV is production.')).toBe(true);
    expect(line).not.toContain('@');
  });
});
