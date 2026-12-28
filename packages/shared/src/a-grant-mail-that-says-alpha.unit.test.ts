// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A GRANT MAIL THAT SAYS ALPHA (workplan 0131 T1).
 *
 * The access-granted mail is the first thing a tester reads from the service,
 * before any page. During the Alpha its paragraph opens with a welcome: in
 * English the pages' welcome, the owner's own words (0131 D4's amendment,
 * 2026-10-04), in Dutch the owner's own mail welcome of 2026-10-10, "Welkom
 * bij Ownpace in de Alpha-fase!". Then it says what the Alpha means: nothing
 * charged during the Alpha, no backups apart from one copy before each update,
 * kept up to 7 days, and keep the old account until what arrived has been
 * checked. (Since the owner's text review of 2026-10-10 it no longer says
 * that the Alpha can end.) The note on the pages
 * no longer says those facts (the owner: *"Welcome only"*), so the mail keeps
 * them word for word (*"Welcome, then the facts"*). In the language the
 * request was made in (ADR-0013).
 *
 * Off unless the deployment sets it. The API reads `OWNPACE_STAGE` and marks
 * the event (`accessGrantedEvent` in `apps/api/src/access-notify.ts`); this
 * file is about what the mail then says, and that a mail without the mark says
 * nothing about an alpha at all. The pages' half, and the check that the
 * English mail opens with the note's own words, is
 * `apps/web/src/components/an-alpha-said-out-loud.unit.test.tsx`.
 */

import { describe, it, expect } from 'vitest';
import { renderEvent } from './notifications.ts';

const GRANTED = {
  kind: 'access_granted',
  organisation: 'Familie de Vries',
  appUrl: 'https://app.ownpace.eu',
  email: 'stranger@example.test',
} as const;

/**
 * The owner's welcome (2026-10-04; in Dutch the mail's own of 2026-10-10),
 * then the facts in the owner's words of the text review of 2026-10-10, with
 * the copy before an update since 0139 T4 (ops-app-sentences (a)), as the
 * Alpha conditions §6 and privacy §9 say it.
 */
const SAID = {
  en:
    'Welcome to the Alpha! Try Ownpace at your own pace, and help others move to European ' +
    'alternatives. Nothing is charged during the Alpha. There are no backups, apart from one copy ' +
    'before each update, kept up to 7 days. So do keep your old account until you have checked ' +
    'what arrived at your new destination.',
  nl:
    'Welkom bij Ownpace in de Alpha-fase! Probeer Ownpace rustig uit op uw eigen tempo, en help anderen makkelijker over te ' +
    'stappen naar Europese alternatieven. Gedurende de Alpha-fase zijn alle pakketten gratis: er wordt niets in rekening gebracht. ' +
    'Er worden geen back-ups gemaakt, op één kopie vlak voor elke update na, die hoogstens 7 dagen ' +
    // 2026-12-28 (workplan 0189 T7, small finding l): the Dutch said *"before
    // you delete anything from your old system"* where the English says to
    // keep the old account, as the screen that asks for the yes does. Changed
    // under the owner's answer of 2026-12-27, *"Change them, list them"*.
    'wordt bewaard. Houd uw oude account dus aan tot u hebt gecontroleerd wat er is aangekomen.',
} as const;

describe('the access-granted mail during the alpha', () => {
  it.each(['en', 'nl'] as const)('says it is an alpha, in %s', (locale) => {
    const { body } = renderEvent({ ...GRANTED, alpha: true }, locale);
    expect(body).toContain(SAID[locale]);
  });

  it.each(['en', 'nl'] as const)('says it once, as one paragraph of its own, in %s', (locale) => {
    const { body } = renderEvent({ ...GRANTED, alpha: true }, locale);
    expect(body.split(SAID[locale])).toHaveLength(2);
    expect(body.split('\n\n')).toContain(SAID[locale]);
  });

  it('keeps everything the mail said before', () => {
    // The paragraph is added, never swapped for a line the tester needs: where
    // to sign in, and which address the access is tied to.
    for (const locale of ['en', 'nl'] as const) {
      const plain = renderEvent(GRANTED, locale).body;
      const alpha = renderEvent({ ...GRANTED, alpha: true }, locale).body;
      for (const line of plain.split('\n')) expect(alpha).toContain(line);
      expect(renderEvent({ ...GRANTED, alpha: true }, locale).subject).toBe(
        renderEvent(GRANTED, locale).subject,
      );
    }
  });
});

describe('the access-granted mail outside the alpha', () => {
  it.each(['en', 'nl'] as const)('says nothing about an alpha, in %s', (locale) => {
    for (const event of [GRANTED, { ...GRANTED, alpha: false }]) {
      const { body } = renderEvent(event, locale);
      expect(body).not.toMatch(/\balpha\b|\balfa\b/i);
      expect(body).not.toContain(SAID[locale]);
    }
  });
});
