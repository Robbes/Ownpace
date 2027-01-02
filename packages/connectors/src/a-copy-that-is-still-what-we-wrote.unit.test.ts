// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHETHER A FILE'S NEW COPY IS STILL WHAT WE WROTE (0058 T31, 2027-01-02), at Cirrux Drive and over JMAP. Why it is asked, and how a WebDAV
 * server answers, is in engines (the test of the same name).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canSayHowItStands, type RawFileItem } from '@openmig/shared';
import { cirruxDrive } from '../../core/src/__testing__/file-accounts.ts';
import type { CirruxDriveTarget } from './cirrux-drive-target.ts';
import { JmapFileTarget } from './jmap-file-target.ts';

const file = (path: string, text: string): RawFileItem =>
  ({ item: { path, name: path.split('/').at(-1)!, isDirectory: false, size: text.length, modifiedAt: '2026-08-01T10:00:00Z', sourceRef: 'id:1' }, content: new TextEncoder().encode(text) }) as RawFileItem;

describe('how a copy stands at Cirrux Drive', () => {
  it('as we wrote it, changed, or gone, and not to be told where no version was recorded', async () => {
    const drive = cirruxDrive();
    const target = drive.target() as unknown as CirruxDriveTarget;
    expect(canSayHowItStands(target)).toBe(true);
    const { targetId, targetVersion } = await target.upsertFile('', file('cv.pdf', 'the first'));
    expect(targetVersion).toBeDefined();
    expect(await target.standsAs(targetId, targetVersion)).toBe('written');
    expect(await target.standsAs(targetId, undefined)).toBe('unknown');
    // Worked on there: the file has its next version.
    await target.upsertFile('', file('cv.pdf', 'the second'), { overwrite: true, expectedTargetVersion: targetVersion } as never);
    expect(await target.standsAs(targetId, targetVersion)).toBe('changed');
    drive.loses('cv.pdf');
    expect(await target.standsAs(targetId, targetVersion)).toBe('gone');
  });

  it('changed where it stands under another name than its file has, which leaves its version as it was', async () => {
    const drive = cirruxDrive();
    const target = drive.target() as unknown as CirruxDriveTarget;
    const { targetId, targetVersion } = await target.upsertFile('', file('Job/cv.pdf', 'the first'));
    drive.renames('Job/cv.pdf', 'cv of Ana.pdf');
    expect(await target.standsAs(targetId, targetVersion, 'Job/cv.pdf')).toBe('changed');
    expect(await target.standsAs(targetId, targetVersion, 'Job/cv of Ana.pdf')).toBe('written');
  });

  it('gone as well where its owner threw the whole folder away', async () => {
    const drive = cirruxDrive();
    const target = drive.target() as unknown as CirruxDriveTarget;
    const { targetId, targetVersion } = await target.upsertFile('', file('Job/2026/cv.pdf', 'the first'));
    expect(await target.standsAs(targetId, targetVersion, 'job/2026/CV.pdf'), 'Cirrux counts no capitals').toBe('written');
    drive.throwsAway('Job');
    expect(await target.standsAs(targetId, targetVersion)).toBe('gone');
  });
});

describe('how a copy stands over JMAP', () => {
  let nodes: Record<string, Record<string, unknown>> = {};
  let asked: string[] = [];
  let fails = false;
  beforeEach(() => {
    nodes = {
      f1: { name: 'cv.pdf', parentId: 'year', nodeType: 'file', blobId: 'stored', size: 9, type: 'application/pdf' },
      f2: { name: 'letter.pdf', parentId: 'year', nodeType: 'file', blobId: 'stored too', size: 9, type: 'application/pdf' },
      year: { name: '2026', parentId: 'job', nodeType: 'directory' },
      job: { name: 'Job', parentId: null, nodeType: 'directory' },
      trash: { name: 'Deleted files', parentId: null, nodeType: 'directory' },
    };
    asked = [];
    fails = false;
    vi.stubGlobal('fetch', async (url: string, init?: { body?: string }) => {
      const say = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
      if (url.includes('/.well-known/jmap')) {
        return say({ accounts: { acct: {} }, primaryAccounts: { 'urn:ietf:params:jmap:filenode': 'acct' }, apiUrl: 'https://0.0.0.0/jmap/', downloadUrl: 'https://0.0.0.0/{accountId}/{blobId}/{name}' });
      }
      if (fails) return say({}, 503);
      const [id] = (JSON.parse(init!.body!) as { methodCalls: [[string, { ids: string[] }]] }).methodCalls[0][1].ids as [string];
      asked.push(id);
      return say({ methodResponses: [['FileNode/get', { list: nodes[id] ? [{ id, ...nodes[id] }] : [], notFound: nodes[id] ? [] : [id] }, '0']] });
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const PATH = 'Job/2026/cv.pdf';
  const target = () => new JmapFileTarget({ baseUrl: 'http://jmap.test', username: 'ana', password: 'p' });
  /** What a write records: the fingerprint of the node as the server has it then. */
  const recorded = async (id = 'f1') => {
    const made = target() as unknown as { ensureConnected(): Promise<void>; fingerprintOf(id: string): Promise<string> };
    await made.ensureConnected();
    return made.fingerprintOf(id);
  };

  it('as we wrote it and where, or changed, or gone', async () => {
    const version = await recorded();
    expect(canSayHowItStands(target())).toBe(true);
    expect(await target().standsAs('f1', version, PATH)).toBe('written');
    nodes['f1'] = { ...nodes['f1'], blobId: 'another', size: 12 };
    expect(await target().standsAs('f1', version, PATH)).toBe('changed');
    delete nodes['f1'];
    expect(await target().standsAs('f1', version, PATH)).toBe('gone');
    fails = true;
    await expect(target().standsAs('f1', version, PATH)).rejects.toThrow();
  });

  it('with no version or no path recorded it is not to be told', async () => {
    expect(await target().standsAs('f1', undefined, PATH)).toBe('unknown');
    expect(await target().standsAs('f1', await recorded())).toBe('unknown');
  });

  it.each([
    ['threw the whole folder away', () => void (nodes['job'] = { ...nodes['job'], parentId: 'trash' })],
    ['threw away the folder that it is in', () => void (nodes['year'] = { ...nodes['year'], parentId: 'trash' })],
    ['gave a folder above it another name', () => void (nodes['job'] = { ...nodes['job'], name: 'Work' })],
    ['a folder above it is gone', () => void delete nodes['job']],
  ])('the file is as it was and not where it was: its owner %s', async (_what, does) => {
    const version = await recorded();
    does();
    expect(await target().standsAs('f1', version, PATH)).toBe('changed');
  });

  it('nor is it under the name that its file has now, after a switch that was undone', async () => {
    expect(await target().standsAs('f1', await recorded(), 'Job/2026/cv 2.pdf')).toBe('changed');
  });

  it('a file at the top has no folder that could go', async () => {
    nodes['f1'] = { ...nodes['f1'], parentId: null };
    expect(await target().standsAs('f1', await recorded(), 'cv.pdf')).toBe('written');
  });

  it('the folders are asked once for many files, and again after half a minute', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T10:00:00Z') });
    const [cv, letter, one] = [await recorded('f1'), await recorded('f2'), target()];
    asked = [];
    expect(await one.standsAs('f1', cv, PATH)).toBe('written');
    expect(await one.standsAs('f2', letter, 'Job/2026/letter.pdf')).toBe('written');
    expect(asked).toEqual(['f1', 'year', 'job', 'f2']);
    nodes['job'] = { ...nodes['job'], parentId: 'trash' };
    vi.setSystemTime(new Date('2027-01-02T10:00:31Z'));
    expect(await one.standsAs('f1', cv, PATH)).toBe('changed');
  });
});
