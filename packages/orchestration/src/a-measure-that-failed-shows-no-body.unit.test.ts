// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MEASURE THAT FAILED SHOWS NO BODY (workplan 0006 §AD, an outside, read-only
 * check read on 2026-12-20).
 *
 * A face that answered and then could not be measured keeps its yes, with
 * `volume.failed` saying why, and the Test's result prints that verbatim
 * (`apps/web/src/i18n/probe-text.ts`). It was the error's raw message, so a
 * provider's answer reached the screen with its body: an HTML error page or a
 * JSON document, as the face's own listing failure stopped doing on 2026-11-25
 * (`a-provider-error-page-read-aloud.unit.test.ts`). Four places: Google's
 * measure, Microsoft's, Dropbox's space usage and Cirrux Drive's storage.
 *
 * Each now goes through `withoutABody`, as the listing failure beside it does:
 * the words before the body are kept, cut where markup or a JSON document
 * begins, and capped.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { CIRRUX_DRIVE_GRANT_KEY, PROVIDER_ANSWER_WORDS_CAP } from '@openmig/shared';
import { qualifyCirruxDrive, qualifyDropbox, qualifyGoogleGrant, type CirruxDriveReach } from './account-qualification.ts';
import { qualifyMicrosoftAccount } from './microsoft-account-test.ts';

/** An error page, as a provider sends one. */
const PAGE = '<!DOCTYPE html><html><head><title>Error 500</title></head><body><p>That’s an error.</p></body></html>';
/** An error document, as an API sends one. */
const DOCUMENT = '{"error":{"code":"serviceNotAvailable","message":"The service is unavailable, request id 7f3e"}}';

/** What a failed measure may say: no markup, no JSON, not longer than the cap. */
function expectNoBody(failed: string | undefined): void {
  expect(failed).toBeDefined();
  expect(failed).not.toMatch(/<\s*[!?/a-z]|\{\s*"/i);
  expect(failed).not.toContain('request id');
  expect(failed!.length).toBeLessThanOrEqual(PROVIDER_ANSWER_WORDS_CAP + 20);
}

/** A token endpoint that grants `scope`, and nothing else asked of it. */
const granting = (scope: string) =>
  vi.fn(async () => ({
    ok: true,
    status: 200,
    text: async () => '',
    json: async () => ({ token_type: 'Bearer', access_token: 'at', expires_in: 3600, scope }),
  }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a measure that failed keeps the yes and says why, without the body', () => {
  it('Google: a mailbox that could not be measured — the finding', async () => {
    vi.stubGlobal('fetch', granting('https://mail.google.com/'));
    const q = await qualifyGoogleGrant('gmail', { clientId: 'cid', clientSecret: 'sec', refreshToken: 'rt' }, {
      tokenEndpoint: 'https://token.example.invalid',
      reach: {
        user: 'family@example.invalid',
        listable: () =>
          ({
            listFolders: async () => [{ path: 'INBOX' }, { path: 'Sent' }],
            measureMailbox: async () => {
              throw new Error(`Gmail answered 500: ${PAGE}`);
            },
          }) as never,
      },
    });

    expect(q!.domains.mail).toMatchObject({ answer: 'yes', count: 2, volume: { failed: 'Gmail answered 500' } });
    expectNoBody(q!.domains.mail.volume?.failed);
  });

  it('Microsoft: a drive whose quota could not be read', async () => {
    vi.stubGlobal('fetch', granting('Files.Read'));
    const q = await qualifyMicrosoftAccount('microsoft', { user: 'someone@contoso.example' }, {
      clientId: 'entra-app-id',
      clientSecret: 'placeholder',
      refreshToken: 'placeholder-token',
    }, {
      tokenEndpoint: 'https://token.example.invalid',
      source: (face: string) =>
        (face === 'file'
          ? {
              listTopLevelFolders: async () => ({ folders: [{}], truncated: false }),
              storageUsage: async () => {
                throw new Error(`Graph GET /me/drive answered 503: ${DOCUMENT}`);
              },
            }
          : { listFolders: async () => [] }) as never,
    });

    expect(q!.domains.file).toMatchObject({ answer: 'yes', volume: { failed: 'Graph GET /me/drive answered 503' } });
    expectNoBody(q!.domains.file.volume?.failed);
  });

  it('Dropbox: a space usage Dropbox answered with a page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const answer = (status: number, body: string) => ({
          ok: status < 400,
          status,
          text: async () => body,
          json: async () => JSON.parse(body) as unknown,
        });
        const ok = (payload: unknown) => answer(200, JSON.stringify(payload));
        if (url.includes('/oauth2/token')) return ok({ access_token: 'at', token_type: 'bearer', expires_in: 14400 });
        if (url.endsWith('/files/list_folder')) {
          return ok({
            entries: [{ '.tag': 'folder', id: 'id:1', name: 'Docs', path_display: '/Docs' }],
            cursor: 'c',
            has_more: false,
          });
        }
        if (url.endsWith('/users/get_space_usage')) return answer(400, PAGE);
        throw new Error(`the qualifier asked ${url}`);
      }),
    );
    const q = await qualifyDropbox('dropbox', {}, { clientId: 'app-key', clientSecret: 'app-secret', refreshToken: 'refresh' });

    expect(q!.domains.file).toMatchObject({
      answer: 'yes',
      volume: { failed: 'space usage: Dropbox answered 400 on users/get_space_usage' },
    });
    expectNoBody(q!.domains.file.volume?.failed);
  });

  it('Cirrux Drive: a storage pool that could not be read', async () => {
    const reach = (): CirruxDriveReach => ({
      profile: async () => ({ user: { username: 'anna' } }),
      listFolder: async () => ({ folders: [{ uuid: 'f1', name: 'Photos' }], files: [] }),
      storage: async () => {
        throw new Error(`Cirrux answered storage with 502: ${PAGE}`);
      },
    });
    const face = await qualifyCirruxDrive(
      { username: 'anna@example.com', password: 'app-password', [CIRRUX_DRIVE_GRANT_KEY]: 'rt-stored' },
      { env: { CIRRUX_OAUTH_CLIENT_ID: 'ownpace-ota' }, cirruxDrive: reach },
    );

    expect(face).toMatchObject({ answer: 'yes', volume: { failed: 'storage: Cirrux answered storage with 502' } });
    expectNoBody(face.volume?.failed);
  });

  it('a message with no body in it is kept as it was', async () => {
    vi.stubGlobal('fetch', granting('https://mail.google.com/'));
    const q = await qualifyGoogleGrant('gmail', { clientId: 'cid', clientSecret: 'sec', refreshToken: 'rt' }, {
      tokenEndpoint: 'https://token.example.invalid',
      reach: {
        user: 'family@example.invalid',
        listable: () =>
          ({
            listFolders: async () => [{ path: 'INBOX' }],
            measureMailbox: async () => {
              throw new Error('FETCH timed out');
            },
          }) as never,
      },
    });

    expect(q!.domains.mail.volume).toEqual({ failed: 'FETCH timed out' });
  });
});
