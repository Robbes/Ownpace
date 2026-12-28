// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DISCLOSURE SHORTENED AWAY IS A PROMISE NOBODY MADE.
 *
 * The scope manifest is §11.2's "no silent omissions": what migrates, what
 * migrates partially, what does not, shown before the green light rather than
 * discovered afterwards. On 2026-09-17 the owner read it on the confirm screen
 * and asked for less text — *"the explaining tekst about 'Migrates' in green,
 * 'Partial' in orange and 'Does not migrate' in grey contain alot of tekst.
 * Please compres/rewrite to contain the Essentials"* — and he was right: four
 * rows had grown to five and six lines, and three columns of paragraphs at the
 * moment of deciding is a wall nobody finishes.
 *
 * **Which puts two correct instincts in direct opposition.** Shorter is better
 * on that screen; every long sentence in there was a caveat somebody needs. The
 * resolution is `detail` (one line) plus `more` (the rest, folded) — and this
 * guard is what makes that resolution survive the next person who is asked for
 * less text. Each phrase below is a fact a customer acts on:
 *
 *  - that at a new provider that uses JMAP the check cannot compare contacts' contents,
 *    so it counts them and checks that each one is there instead;
 *  - that an identifier of our own (a generated Message-ID) is added to the
 *    COPY and the original is never touched;
 *  - that permissions are inventoried and NOT applied for them;
 *  - that who else could open or send from a mailbox cannot be read at all,
 *    so they must note it themselves before they switch over;
 *  - that a shared mailbox needs application permissions in Microsoft 365;
 *  - that mail in Trash and Spam is not copied, and how to bring a message
 *    along (2026-12-23).
 *
 * Each may be worded any way at all, and it may sit in `detail` or behind the
 * fold. It may not vanish.
 */

import { describe, it, expect } from 'vitest';
import { DEFAULT_EXCLUDE_SPECIAL_USE } from './config.ts';
import { SCOPE_MANIFEST, type ScopeManifestEntry } from './scope-manifest.ts';

const COLUMNS = ['migrates', 'partial', 'doesNotMigrate'] as const;

const everyEntry = (): ScopeManifestEntry[] => COLUMNS.flatMap((c) => [...SCOPE_MANIFEST[c]]);

/** Everything a reader can reach about one row: the line plus what it folds. */
const wholeOf = (entry: ScopeManifestEntry): string => `${entry.detail} ${entry.more ?? ''}`;

/** Every word of the manifest a reader can reach, however it is laid out. */
const everything = (): string => everyEntry().map((e) => `${e.item}. ${wholeOf(e)}`).join('\n');

describe('the line is one line', () => {
  it('keeps every `detail` to something a column can show', () => {
    // 90 characters is roughly a line of a three-column layout on a laptop.
    // The bound is arbitrary; having one is not — without it the rows grow
    // back a clause at a time, which is exactly how they got to six lines.
    for (const entry of everyEntry()) {
      expect(
        entry.detail.length,
        `"${entry.item}" is ${entry.detail.length} characters. Put the essential in ` +
          '`detail` and the rest in `more`, which the screen folds.',
      ).toBeLessThanOrEqual(90);
    }
  });

  it('never leaves a fold that says what the line already said', () => {
    // A fold worth opening ADDS something. One that does not is a click for
    // nothing, and a reader who finds one learns to skip folds — which is how
    // a real disclosure ends up unread.
    //
    // Deliberately not "longer than the line": a fold may be short, and
    // `SharePoint extras`' is among the most valuable in the column — the line
    // lists what stays behind, the fold says which files come across and
    // which do not yet.
    for (const entry of everyEntry()) {
      if (entry.more === undefined) continue;
      expect(entry.more.trim(), `"${entry.item}" folds nothing`).not.toBe('');
      expect(entry.detail, `"${entry.item}" folds a copy of its own line`).not.toContain(
        entry.more,
      );
    }
  });
});

describe('the caveats a customer acts on are still there', () => {
  // Phrase by phrase rather than whole sentences: the wording is free to
  // change, the fact is not.
  //
  // Reworded in plain words on 2026-10-14, each pattern with its fact: the
  // JMAP contacts narrowing said "content-checksum sampling does not run", and
  // says now that the check does not compare their contents there; the
  // permissions said "nothing is auto-applied" and "NOT readable through
  // Graph", and say now that nothing is applied for you and that Ownpace
  // cannot read who else could use a mailbox; distribution lists said
  // "recreating them is manual", and say now that you recreate them yourself.
  const MUST_SURVIVE: ReadonlyArray<readonly [string, RegExp]> = [
    ['JMAP contacts cannot be compared by content', /provider that uses JMAP[^.]*does not compare\s+their contents/i],
    ['…so verification checks counts and presence', /how many there are and that each one is there/i],
    // In plain words since 2026-10-18 (the owner): *an identifier of our own
    // on the copy*, where it said *a generated Message-ID on the copy*.
    ['an identifier of our own goes on the copy', /identifier of our own on the copy/i],
    ['…and the original is never modified', /original in your old account is never modified/i],
    ['…and mail a connection cannot give one is not migrated', /cannot give one, which are not migrated/i],
    // Since 0171 T7 a press can share a calendar again, as it could a file.
    ['permissions are not given again by themselves', /nothing is shared again by itself/i],
    ['mailbox delegation cannot be read', /Send As\)\s+cannot be read by Ownpace at all/i],
    ['…so they capture it themselves', /Exchange Online PowerShell/i],
    ['a shared mailbox needs application permissions', /application permissions in Microsoft 365/i],
    ['distribution lists are manual', /you recreate them yourself/i],
    // OneDrive's, and only OneDrive's, since 2026-11-24 (the owner): it said
    // the SharePoint files came across, and the source reads no site at all.
    ['OneDrive files DO migrate', /OneDrive's files and folders[^.]*are migrated/i],
    ['…a SharePoint site\'s or Teams\' files do not, yet', /SharePoint site[^.]*Teams channel[^.]*are not read yet/i],
    ['…and they can be copied into OneDrive first', /copy the files you need into your own OneDrive/i],
    ['the online archive is not migrated', /mail in the online archive is not migrated/i],
    ['…and its folders can be moved into the mailbox first', /move the online archive’s folders into the mailbox/i],
    ['Google Photos come from a Takeout export', /Google Takeout export/i],
    // 2026-12-23. No pass copies them, and nothing said so.
    ['mail in Trash and Spam is not copied', /Trash and Spam\. Not copied/i],
    ['…and a message moved to another folder is', /move a message to another folder and it comes along/i],
    ['tags and colour categories of mail do not travel', /tags and colour categories do not/i],
    // 2026-12-24 (0171 T6): left to its owner, and no longer copied unasked.
    ['a shared calendar does not come along by itself', /somebody else shares with you does not come along by itself/i],
    ['…and a copy of one, when chosen, is a separate copy', /your own, separate copy/i],
    ['…and one that is not on the list IS copied', /not on that list is copied/i],
    // T7, the same day: a Nextcloud's calendars can be shared from the app.
    ['…and who your own are shared with does not either', /your own calendars with does not come along by itself/i],
    ['…and that it takes a press, after the switch, at a Nextcloud', /After the switch the app can[^.]*when you press for it, if the new provider runs Nextcloud/i],
    ['…and everywhere else is yours to do again', /Everywhere else you share it again yourself/i],
  ];

  for (const [what, pattern] of MUST_SURVIVE) {
    it(`still says ${what}`, () => {
      expect(
        pattern.test(everything()),
        `The manifest no longer tells the customer ${what}. If the wording changed, update ` +
          'this pattern; if the sentence was dropped to shorten a column, put it back — the ' +
          'fold exists so that nothing has to be dropped.',
      ).toBe(true);
    });
  }

  it('still says where to read about a shared mailbox, as a guide beside the row (0148 T7)', () => {
    // It named `docs/shared-mailboxes.md`, a file no customer can open. The
    // row now carries the guide's section, which the screen links.
    const row = everyEntry().find((entry) => /application permissions in Microsoft 365/i.test(wholeOf(entry)));
    expect(row?.guide).toBe('microsoft#application');
  });

  it('says nothing about a row it does not carry', () => {
    // The other direction of §11.2, and the reason this file is not just a
    // list of greps: a manifest that promised something the code does not do
    // would pass every test above. Proton and the auto-applied permission
    // write are the two the repository has already had to retract.
    expect(everything()).not.toMatch(/Proton/i);
    expect(everything()).not.toMatch(/reversible subset is auto-applied/i);
  });

  // 2026-12-23. *Every folder, … with flags, tags and dates* and *Every field
  // comes across*, where seven marks travel (`MailKeyword`), Trash and Spam
  // never do (`DEFAULT_EXCLUDE_SPECIAL_USE`), and a Microsoft contact is a
  // card built from the fields the source reads (`mapContactToVCardFields`).
  it('promises no more of a message or a contact than what is carried', () => {
    const rows = (item: string) => SCOPE_MANIFEST.migrates.filter((e) => e.item === item);
    expect(DEFAULT_EXCLUDE_SPECIAL_USE).toEqual(['trash', 'junk']);
    const [mail] = rows('Email');
    expect(mail!.detail).toMatch(/^Every folder but Trash and Spam/);
    expect(mail!.nl!.detail).toMatch(/^Elke map behalve prullenbak en spam/);
    for (const text of [everything(), ...everyEntry().map((e) => `${e.nl?.detail} ${e.nl?.more}`)]) {
      expect(text).not.toMatch(/every field|elk veld/i);
      expect(text).not.toMatch(/flags, tags/i);
    }
    // Microsoft's contacts have a row of their own, which says which fields stay.
    const microsoft = rows('Contacts').find((e) => e.appliesTo?.includes('microsoft'));
    expect(microsoft?.appliesTo).toEqual(['microsoft']);
    expect(microsoft?.more).toMatch(/nickname[^.]*do not/i);
  });
});
