// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Connect with Dropbox (2026-09-02): the two routes of Google's consent, for
 * Dropbox. `POST /dropbox/authorize` is authenticated and resolves the app the
 * way every Google door resolves its client — the caller's whole pair, else
 * the deployment's, else a refusal naming both ways forward — and begins a
 * signed, single-use, ten-minute state in the ONE consent store. `GET
 * /dropbox/callback` is public by nature, trusted by nothing but that state,
 * exchanges the code and hands the refresh token to the wizard window under
 * the page's own headers (`callbackPageHeaders`: helmet's defaults would deny
 * the page its script and its opener, as they did Google's on the same day).
 *
 * Since alpha.21 the callback also ends a GRANT LINK's consent (workplan 0174
 * §6): the branch Microsoft's callback has, through the same ending
 * (`dropbox-link-ending.ts`). The token goes into the database and stops
 * there; the page is drawn from the decision alone.
 *
 * And since 2026-12-23 the authorize call names the ACCOUNT the sign-in is
 * for, and the owner's own ending hands nothing back when Dropbox says another
 * one signed in (`own-sign-in.ts`). Dropbox cannot be told the account.
 *
 * And since 2027-01-01 it says whether Ownpace may read who the person shares
 * with as well (`readSharing`; `dropbox-consent.ts` says why it is asked).
 */

import { Router } from 'express';
import { idsThatAreNoUuid } from '../../an-id-that-is-no-uuid.ts';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { authenticate, getDbPool } from '../../middleware/auth.ts';
import { closedOrganisation } from '../../closed-organisation.ts';
import { serverFault } from '../../server-fault.ts';
import { writeRefusal } from '../../write-refusal.ts';
import { GRANT_PROVIDERS } from '../grant-providers.ts';
import { storeGrantedToken } from './grant-ending.ts';
import { mintPersonProgressLink, mintProgressLinkForMigration, storePersonGrant } from './person-grant-ending.ts';
import { startWhenGranted } from './start-when-granted.ts';
import { landOn, whereALinkHolderLands } from './link-landing.ts';
import { decideDropboxLinkEnding } from './dropbox-link-ending.ts';
import type { AuthenticatedRequest } from '../../types/api.ts';
import { inLocale, localeOf, log, resolveDropboxClient, type Bilingual, withoutTrailing } from '@openmig/shared';
import {
  CONSENT_NOT_AWAITED,
  browserLocale,
  callbackPageHeaders,
  consentResultPage,
  grantResultPage,
  noCodeFrom,
  providerReported,
  rawIpCallbackRefusal,
  unreachableCallbackRefusal,
  type ForThePage,
} from './google-consent.ts';
import { consentFlows as flows } from './consent-flows.ts';
import { dropboxConsentUrl, dropboxSignedInAccount, exchangeDropboxCode } from './dropbox-consent.ts';
import { OWN_ACCOUNT_FIELDS, askedWho, ownAccountFor, ownEnding } from './own-sign-in.ts';

const router = idsThatAreNoUuid(Router());

const AuthorizeSchema = z.object({
  // Optional, as Google's became (ADR-0041): a deployment that configured its
  // own Dropbox app needs neither; a caller that sends the pair still wins.
  clientId: z.string().min(1).optional(),
  clientSecret: z.string().min(1).optional(),
  // Ticked beside the button, and off unless it is.
  readSharing: z.boolean().optional(),
  ...OWN_ACCOUNT_FIELDS,
});

function callbackUri(req: Request): string {
  const base = withoutTrailing(process.env.API_URL ?? `${req.protocol}://${req.get('host')}`, '/');
  return `${base}/api/migrations/dropbox/callback`;
}

function webOrigin(): string | undefined {
  const raw = process.env.WEB_URL;
  if (!raw) return undefined;
  try {
    return new URL(raw).origin;
  } catch {
    return undefined;
  }
}

router.post('/dropbox/authorize', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = AuthorizeSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return void writeRefusal(res, 400, {
      error: 'invalid_body',
      message:
        'Send { account }, the account that will sign in, and either { clientId, clientSecret } ' +
        '(the App key and App secret) as a pair, or neither to use this deployment\'s own ' +
        'Dropbox app. `readSharing`, where it is sent, is true or false.',
    });
  }
  const client = resolveDropboxClient(parsed.data);
  if (!client.ok) {
    return void writeRefusal(res, 400, { error: client.error, message: client.reason });
  }
  const redirectUri = callbackUri(req);
  const ipRefusal = rawIpCallbackRefusal(redirectUri);
  if (ipRefusal) {
    return void writeRefusal(res, 400, { error: 'raw_ip_callback', message: ipRefusal });
  }
  const unreachable = unreachableCallbackRefusal(redirectUri, process.env.WEB_URL);
  if (unreachable) {
    return void writeRefusal(res, 400, { error: 'unreachable_callback', message: unreachable });
  }
  let own;
  try {
    own = await ownAccountFor(res, req.tenantId, 'dropbox', parsed.data);
  } catch (error) {
    return void serverFault(res, 'authorize_failed', 'starting the Dropbox sign-in', error);
  }
  if (!own) return;
  const state = flows.begin({
    clientId: client.clientId,
    clientSecret: client.clientSecret,
    scope: '',
    redirectUri,
    provider: 'dropbox',
    own,
    // The page's language, for the ending (workplan 0145 T6); never in the redirect.
    locale: localeOf((req.body as { locale?: unknown } | undefined)?.locale),
  });
  res.json({
    url: dropboxConsentUrl({ clientId: client.clientId, redirectUri, state, readSharing: parsed.data.readSharing }),
    redirectUri,
  });
});

router.get('/dropbox/callback', async (req: Request, res: Response) => {
  const page = (status: number, html: string) =>
    void res
      .status(status)
      .set({ 'Content-Type': 'text/html; charset=utf-8', ...callbackPageHeaders(html) })
      .send(html);
  // In the language the consent began in (workplan 0145 T6), once the pending
  // state says which; a state nobody is waiting for says nothing, so the
  // browser's own language until then (the owner, 2026-10-16).
  let locale = browserLocale(req);
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const refuse = (status: number, reason: Bilingual | string, toThePage?: ForThePage) =>
    page(
      status,
      consentResultPage({
        webOrigin: webOrigin(),
        state,
        outcome: { ok: false, reason: typeof reason === 'string' ? reason : inLocale(reason, locale), toThePage },
        provider: 'dropbox',
        locale,
      }),
    );

  const taken = state ? flows.take(state) : undefined;
  const pending = taken && taken.provider === 'dropbox' ? taken : undefined;
  if (!pending) return refuse(400, CONSENT_NOT_AWAITED);
  locale = localeOf(pending.locale);
  // A grant link's consent (workplan 0174 §6): Microsoft's branches, for
  // Dropbox. Nothing of the owner's ending below is reached.
  if (pending.link ?? pending.personLink) {
    // How a person's pages speak to them (workplan 0176 T7): their ending says it.
    const register = pending.personLink?.register;
    const finish = GRANT_PROVIDERS.dropbox?.finish;
    const decided = await decideDropboxLinkEnding(
      pending,
      { error: req.query.error, error_description: req.query.error_description, code: req.query.code },
      {
        closedOrganisation: (tenantId) => closedOrganisation(tenantId, getDbPool()),
        finish: (code, redirectUri, client) => {
          if (!finish) throw new Error('the Dropbox grant provider has no ending');
          return finish(code, redirectUri, client);
        },
        storeGrantedToken: (target, granted) => storeGrantedToken(getDbPool(), target, granted),
        storePersonGrant: (target, granted) => storePersonGrant(getDbPool(), target, granted),
        afterMigration: async (target) => {
          await startWhenGranted(getDbPool(), { tenantId: target.tenantId, mappingIds: [target.mappingId], side: 'source' });
          return mintProgressLinkForMigration(getDbPool(), target);
        },
        afterPerson: async (target, granted, { handOver }) => {
          await startWhenGranted(getDbPool(), { tenantId: target.tenantId, mappingIds: granted, side: 'source' });
          return handOver ? mintPersonProgressLink(getDbPool(), target) : null;
        },
      },
    );
    // A stored sign-in lands on an address that can be asked again (workplan
    // 0189 T15, F24): the person's own page, or their link while accounts are
    // left on it. This API's own page only where there is nowhere to send them.
    const landsOn = decided.ok ? whereALinkHolderLands(decided) : null;
    if (landsOn) return landOn(res, landsOn);
    const html = decided.ok
      ? grantResultPage(
          {
            ok: true,
            provider: 'dropbox',
            permission: decided.permission,
            ...(decided.progressUrl ? { progressUrl: decided.progressUrl } : {}),
            ...(decided.more ? { more: decided.more } : {}),
          },
          locale,
          register,
        )
      : grantResultPage(
          {
            ok: false,
            reason: typeof decided.reason === 'string' ? decided.reason : inLocale(decided.reason, locale, register),
            ...(decided.link ? { link: decided.link } : {}),
          },
          locale,
          register,
        );
    return page(decided.status, html);
  }
  if (typeof req.query.error === 'string' && req.query.error.length > 0) {
    const description = typeof req.query.error_description === 'string' ? req.query.error_description : '';
    return refuse(200, providerReported('dropbox', req.query.error, description));
  }
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  if (!code) return refuse(400, noCodeFrom('dropbox'));
  const outcome = await exchangeDropboxCode({
    code,
    clientId: pending.clientId,
    clientSecret: pending.clientSecret,
    redirectUri: pending.redirectUri,
  });
  if (!outcome.ok) {
    // The owner reads the sentence for what went wrong, in their language;
    // Dropbox's own answer goes to the log (the owner, 2026-10-14). It never
    // echoes the secret, and no token exists on this branch.
    log.warn(`[api] an owner's Connect with Dropbox code exchange failed: ${outcome.reason}`);
    return refuse(400, outcome.said);
  }
  // And whose account it was (2026-12-23): another one's is never handed back.
  const ending = ownEnding({
    provider: 'dropbox',
    own: pending.own,
    who: await askedWho('dropbox', () => dropboxSignedInAccount({ accessToken: outcome.accessToken })),
    granted: outcome,
    webOrigin: webOrigin(),
    locale,
    state,
  });
  if (!ending.ok) return refuse(403, ending.said, ending.toThePage);
  page(200, ending.html);
});

export default router;
