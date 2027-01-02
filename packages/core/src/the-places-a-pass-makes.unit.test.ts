// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE FOLDERS A PASS MAKES ARE WRITTEN DOWN (workplan 0190 T2, 2027-01-02).
 *
 * Nothing said which folders of the new account a migration had made, and which it had found there. Starting over removes the first, once
 * they are empty, and never the second. So a writer that makes one says so, and the pass writes it down for its own data type: here, over the
 * real passes, and with two data types that write to calendars at one time.
 *
 * And what starting over leaves in the bin of the new account is not there for the passes after it: a copy of ours that its provider empties
 * away by itself.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, type FileSource, type FileTargetWriter, log, type PlaceMade, STARTED_OVER_KEY, type TargetWriter } from '@openmig/shared';
import { CalDAVSource } from '../../connectors/src/caldav-source.ts';
import { FAKE_CALDAV_URL, FAKE_HOME, GoogleLikeCalDav } from '../../connectors/src/__testing__/google-like-caldav.ts';
import { NewAccount } from './__testing__/calendars.ts';
import { MemoryCursorStore, MemoryLedger, MemorySource, MemoryTarget } from './__testing__/memory.ts';
import { runCalendarSync, runFileSync, runTaskSync } from './dav-sync.ts';
import { runShadowPass } from './reconcile.ts';

const TENANT = asTenantId('0190b00d-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0190b00d-e29b-41d4-a716-446655440002');
const warned: string[] = [];

beforeEach(() => {
  warned.length = 0;
  for (const said of ['info', 'error'] as const) vi.spyOn(log, said).mockImplementation(() => undefined);
  vi.spyOn(log, 'warn').mockImplementation((...said) => void warned.push(said.join(' ')));
});

/** A writer that says what it makes: every place that this one call added, and none that was there. */
function saysWhatItMakes<T extends object>(target: T, ensure: string, hasNow: () => readonly string[]): T {
  let tell: ((made: PlaceMade) => Promise<void>) | undefined;
  const make = (target as Record<string, (...asked: unknown[]) => Promise<string>>)[ensure]!.bind(target);
  return Object.assign(target, {
    tellWhatYouMake: (how: typeof tell) => void (tell = how),
    removePlace: () => Promise.reject(new Error('not asked here')),
    placesOf: () => Promise.reject(new Error('not asked here')),
    [ensure]: async (...asked: unknown[]) => {
      const before = new Set(hasNow());
      const id = await make(...asked);
      for (const name of hasNow()) if (!before.has(name)) await tell?.({ targetId: `id of ${name}`, name, depth: name.split('/').length - 1 });
      return id;
    },
  });
}

const both = { tenantId: TENANT, mappingId: MAPPING, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true };

function mailbox() {
  const source = new MemorySource();
  const add = (folderPath: string, id: string) => source.add({ folderPath, messageId: `<${id}@example.org>`, rfc822: `Message-ID: <${id}@example.org>\r\nSubject: x\r\n\r\n${id}` });
  const target = new MemoryTarget();
  const [ledger, cursors] = [new MemoryLedger(), new MemoryCursorStore()];
  return { add, source, target, ledger, cursors, pass: () => runShadowPass({ ...both, source, target, ledger, cursors, concurrency: 1 }) };
}

describe('a place that a pass makes', () => {
  it('is written down for the migration, and one that was there already is not', async () => {
    const mail = mailbox();
    await mail.target.ensureMailbox({ path: 'INBOX', specialUse: 'inbox' });
    saysWhatItMakes(mail.target, 'ensureMailbox', () => mail.target.mailboxNames());
    mail.add('INBOX', 'one');
    mail.add('Trips/Norway', 'two');
    await mail.pass();
    const made = [{ targetId: 'id of Trips/Norway', name: 'Trips/Norway', depth: 1 }];
    expect(await mail.ledger.placesMade(TENANT, MAPPING, 'email')).toEqual(made);
    await mail.pass();
    expect(await mail.ledger.placesMade(TENANT, MAPPING, 'email')).toEqual(made);
  });

  it('is known before the first thing is copied into it', async () => {
    const mail = mailbox();
    saysWhatItMakes(mail.target, 'ensureMailbox', () => mail.target.mailboxNames());
    const seen: string[] = [];
    const upsert = mail.target.upsertEmail.bind(mail.target);
    mail.target.upsertEmail = async (...asked) => {
      seen.push((await mail.ledger.placesMade(TENANT, MAPPING, 'email')).map(({ name }) => name).join());
      return upsert(...asked);
    };
    mail.add('Trips', 'one');
    await mail.pass();
    expect(seen).toEqual(['Trips']);
  });

  it('is of its own data type, also where calendars and tasks are copied at one time', async () => {
    const old = new GoogleLikeCalDav();
    old.holds = 'both';
    old.add(old.addCalendar('agenda', 'Agenda'), 'dentist', 'dentist', 'VEVENT');
    old.add(old.addCalendar('chores', 'Chores'), 'milk', 'milk', 'VTODO');
    const ledger = new MemoryLedger();
    const of = (component: 'VEVENT' | 'VTODO') => {
      const source = new CalDAVSource({ url: FAKE_CALDAV_URL, username: 'noor@example.com', password: 'app-password', component }, { httpClient: old.client });
      (source as unknown as { calendarHomeSet: string }).calendarHomeSet = FAKE_HOME;
      const target = new NewAccount();
      const made: string[] = [];
      const make = target.ensureCalendar.bind(target);
      target.ensureCalendar = async (folder) => {
        const id = await make(folder);
        if (!made.includes(`${component} ${id}`)) made.push(`${component} ${id}`);
        return id;
      };
      return { ...both, ledger, cursors: new MemoryCursorStore(), source, target: saysWhatItMakes(target, 'ensureCalendar', () => made) };
    };
    const [events, tasks] = [of('VEVENT'), of('VTODO')];
    await Promise.all([runCalendarSync(events), runTaskSync(tasks)]);
    const made = async (domain: 'calendar' | 'task') => (await ledger.placesMade(TENANT, MAPPING, domain)).map(({ name }) => name);
    expect(await made('calendar')).toEqual(['VEVENT Agenda', 'VEVENT Chores']);
    expect(await made('task')).toEqual(['VTODO Agenda', 'VTODO Chores']);
  });

  it('that cannot be written down stops nothing, and is said without its name', async () => {
    const mail = mailbox();
    saysWhatItMakes(mail.target, 'ensureMailbox', () => mail.target.mailboxNames());
    mail.ledger.notePlaceMade = (_tenant, _mapping, _domain, { name }) => Promise.reject(new Error(`no room for "${name}"`));
    mail.add('Divorce papers', 'one');
    const result = await mail.pass();
    expect([result.created, mail.target.size()]).toEqual([1, 1]);
    const said = warned.filter((line) => line.includes('could not write down'));
    expect(said).toHaveLength(1);
    expect(said[0]).toContain('email');
    expect(said[0]).not.toContain('Divorce papers');
  });

  it('asks nothing of a writer, or of a ledger, that does not know it', async () => {
    const mail = mailbox();
    saysWhatItMakes(mail.target, 'ensureMailbox', () => mail.target.mailboxNames());
    (mail.ledger as { notePlaceMade?: unknown }).notePlaceMade = undefined;
    mail.add('Trips', 'one');
    expect((await mail.pass()).created).toBe(1);
    const other = mailbox();
    other.add('Trips', 'one');
    expect((await other.pass()).created).toBe(1);
    expect(await other.ledger.placesMade(TENANT, MAPPING, 'email')).toEqual([]);
  });

  it('of a folder of files is known too, with the folder above it that the writer made on its way', async () => {
    const folder = { path: 'Work/Old', name: 'Old' };
    const item = { path: 'Work/Old/a.txt', folder, sourcePath: 'Work/Old/a.txt', size: 1, etag: '1' };
    const source = {
      listFolders: async () => [folder],
      listSince: async () => ({ items: [{ item }], nextCursor: { value: '1' } }),
      fetch: async () => ({ item, content: new Uint8Array([1]) }),
    } as unknown as FileSource;
    const have: string[] = [];
    const target = saysWhatItMakes(
      {
        ensureDirectory: async () => {
          have.push('Work', 'Work/Old');
          return 'Work/Old';
        },
        upsertFile: async () => ({ targetId: 'Work/Old/a.txt', created: true }),
      },
      'ensureDirectory',
      () => have,
    ) as unknown as FileTargetWriter;
    const ledger = new MemoryLedger();
    await runFileSync({ ...both, source, target, ledger, cursors: new MemoryCursorStore() });
    expect((await ledger.placesMade(TENANT, MAPPING, 'file')).map(({ name, depth }) => [name, depth])).toEqual([['Work/Old', 1], ['Work', 0]]);
  });
});

describe('mail of a migration that started over', () => {
  /** A new account that is asked as a whole, as over JMAP: its bin counts for an email, unless the writer is told that it does not. */
  function withOneInTheBin(inTheBin: ReadonlyArray<string>) {
    const mail = mailbox();
    const told: Array<Parameters<TargetWriter['upsertEmail']>[3]> = [];
    const upsert = mail.target.upsertEmail.bind(mail.target);
    const find = mail.target.findByNaturalKey.bind(mail.target);
    const isInTheBin = (bytes: Uint8Array) => inTheBin.some((id) => new TextDecoder().decode(bytes).includes(id));
    mail.target.upsertEmail = async (mailboxId, raw, keywords, options) => {
      told.push(options);
      if (isInTheBin(raw.rfc822) && options?.notFromTheBin !== true) return { targetId: 'in the bin', created: false, adopted: true };
      return upsert(mailboxId, raw, keywords);
    };
    mail.target.findByNaturalKey = async (mailboxId, id) => (inTheBin.some((one) => id.includes(one)) ? 'in the bin' : find(mailboxId, id));
    return { ...mail, told };
  }

  it('is copied again where its copy lies in the new account\'s bin', async () => {
    const mail = withOneInTheBin(['one@example.org']);
    mail.add('INBOX', 'one');
    await mail.cursors.set(TENANT, MAPPING, STARTED_OVER_KEY, { value: '{}' });
    const result = await mail.pass();
    expect([result.created, result.adopted, mail.target.size()]).toEqual([1, 0, 1]);
    expect(mail.told).toEqual([{ notFromTheBin: true }]);
  });

  it('and one that never did is asked for as it always was', async () => {
    const mail = withOneInTheBin(['one@example.org']);
    mail.add('INBOX', 'one');
    const result = await mail.pass();
    expect([result.created, result.adopted]).toEqual([0, 1]);
    expect(mail.told).toEqual([undefined]);
  });

  it('nor is a second folder\'s own copy, which is asked for beside that', async () => {
    const mail = withOneInTheBin([]);
    mail.add('INBOX', 'one');
    mail.add('Sent', 'one');
    await mail.cursors.set(TENANT, MAPPING, STARTED_OVER_KEY, { value: '{}' });
    await mail.pass();
    expect(mail.told).toEqual([{ notFromTheBin: true }, { ownCopyHere: true, notFromTheBin: true }]);
  });

  it('a mail without an id of its own is written too, where its copy of an earlier release lies in that bin', async () => {
    const mail = withOneInTheBin(['@']);
    // No Message-ID, and bytes that an earlier release read in another way (ADR-0020, amended 2026-10-03).
    mail.source.add({ folderPath: 'INBOX', messageId: '', rfc822: 'Subject: x\nFrom: a@example.org\n\nbody\n' });
    await mail.cursors.set(TENANT, MAPPING, STARTED_OVER_KEY, { value: '{}' });
    const result = await mail.pass();
    expect([result.created, mail.target.size()]).toEqual([1, 1]);
  });
});
