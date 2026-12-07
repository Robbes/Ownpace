// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A Test shows its TLS version, and a provider below TLS 1.3 is refused in
 * the reader's language (workplan 0185 T2; ADR-0037 decision 5).
 *
 * The API answers `tls`: each host a Test's connections reached and the
 * version they used, `null` without TLS. The screens say it on one line, in
 * English and Dutch. The hosts are findings and stay as they came; the
 * versions read as people write them (`TLS 1.3`, not `TLSv1.3`).
 *
 * The refusal is ours, so it is said in the reader's language from the pair
 * the outcome carries, never the English left as it came.
 */
import { describe, expect, it } from 'vitest';
import type { ProbeOutcome } from '@openmig/shared';
import { probeText, tlsText } from './probe-text.ts';
import { STRINGS, type StringKey } from './strings.ts';

const translator =
  (locale: 'en' | 'nl') =>
  (key: StringKey, vars?: Readonly<Record<string, string | number>>): string =>
    STRINGS[locale][key].replace(/\{(\w+)\}/g, (whole, name: string) =>
      vars && name in vars ? String(vars[name]) : whole,
    );

const en = translator('en');
const nl = translator('nl');

const SEEN = [
  { host: 'graph.microsoft.com', version: 'TLSv1.3' },
  { host: 'mail.example.org', version: 'TLSv1.2' },
  { host: 'dav.example.org', version: null },
];

describe('a Test shows its TLS version (workplan 0185 T2)', () => {
  it('says each host and its version on one line, in English', () => {
    expect(tlsText(en, SEEN)).toBe(
      'Connection security: graph.microsoft.com TLS 1.3 · mail.example.org TLS 1.2 · dav.example.org not encrypted',
    );
  });

  it('and in Dutch, with the hosts as they came', () => {
    expect(tlsText(nl, SEEN)).toBe(
      'Beveiliging van de verbinding: graph.microsoft.com TLS 1.3 · mail.example.org TLS 1.2 · dav.example.org niet versleuteld',
    );
  });

  it('says nothing when the answer named no connection, or came from an API before it', () => {
    expect(tlsText(en, [])).toBeNull();
    expect(tlsText(en, undefined)).toBeNull();
  });

  it('says the refusal of an older connection in the reader’s language', () => {
    const outcome: ProbeOutcome = {
      code: 'tlsOlderThanWeAccept',
      provider: 'Dropbox',
      reason: "Dropbox's connection is older than we accept (below TLS 1.3), so nothing was sent.",
      reasonNl: 'De verbinding van Dropbox is ouder dan wij accepteren (lager dan TLS 1.3), dus er is niets verzonden.',
    };
    expect(probeText(en, outcome, 'the English', 'en')).toBe(outcome.reason);
    expect(probeText(nl, outcome, 'the English', 'nl')).toBe(outcome.reasonNl);
  });
});
