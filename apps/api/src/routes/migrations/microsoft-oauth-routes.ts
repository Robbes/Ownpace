// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Connect with Microsoft (workplan 0114 T2b): the two routes `POST
 * /microsoft/authorize` and `GET /microsoft/callback`, the third instance of
 * the shape Google and Dropbox already have.
 *
 * The authorize half is authenticated and resolves the application the way
 * every other door does — the caller's WHOLE pair, else the deployment's, else
 * a refusal naming both ways forward — and begins a signed, single-use,
 * ten-minute state in the ONE consent store. The callback half is public by
 * nature, trusted by nothing but that state, exchanges the code and hands the
 * refresh token to the wizard window under the page's own headers
 * (`callbackPageHeaders`: helmet's defaults would deny the page its script and
 * its opener, as they did Google's — the #721 lesson).
 *
 * The authorize call also names the ACCOUNT the sign-in is for (2026-12-23),
 * and the callback hands nothing back when Microsoft says another one signed
 * in (`own-sign-in.ts`), as a grant link's has refused since alpha.20.
 *
 * ## Two things here are Microsoft's alone
 *
 * **The TENANT rides the pending state.** Microsoft's authorize and token
 * endpoints are directory-scoped, so the callback must exchange the code at
 * the same authority the authorize call used. Recomputing it at the callback
 * would be correct almost always and wrong exactly when it matters: a
 * deployment whose `MICROSOFT_OAUTH_TENANT` changed between the two halves
 * would fail with a message about the application not being found in the
 * directory, which reads like a typo and is not one.
 *
 * **The DOMAINS decide the scopes**, as they do for the Google account kind:
 * the consent asks for exactly the faces that were ticked and nothing more, so
 * the screen and the ticks cannot disagree. An empty set is refused rather
 * than defaulted — a consent nobody chose the shape of is a consent nobody can
 * check.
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
import { decideMicrosoftLinkEnding } from './microsoft-link-ending.ts';
import type { AuthenticatedRequest } from '../../types/api.ts';
import { inLocale, localeOf, log, microsoftDeploymentClient, resolveMicrosoftClient, microsoftTenant, type Bilingual, withoutTrailing } from '@openmig/shared';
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
import {
  MICROSOFT_CONSENT_DOMAINS,
  microsoftConsentUrl,
  microsoftConsentRefusal,
  exchangeMicrosoftCode,
} from './microsoft-consent.ts';
import { microsoftSignedInAccount } from './microsoft-signed-in-account.ts';
import { OWN_ACCOUNT_FIELDS, askedWho, ownAccountFor, ownEnding } from './own-sign-in.ts';

const router = idsThatAreNoUuid(Router());

const AuthorizeSchema = z.object({
  // Optional, as Google's and Dropbox's are (ADR-0041): a deployment that
  // configured its own app registration needs neither; a caller that sends the
  // pair still wins, and half a pair is refused by `resolveMicrosoftClient`
  // rather than completed with the deployment's other half.
  clientId: z.string().min(1).optional(),
  clientSecret: z.string().min(1).optional(),
  // A caller's OWN registration carries its own directory, and it travels with
  // their pair rather than being replaced by the deployment's (0114 T1).
  tenantId: z.string().min(1).optional(),
  // Which faces to ask for. Constrained to the ones that HAVE a Graph scope,
  // so a domain nobody can consent to is a 400 here rather than a scope string
  // with an `undefined` in it.
  domains: z.array(z.enum(MICROSOFT_CONSENT_DOMAINS as [string, ...string[]])).min(1),
  ...OWN_ACCOUNT_FIELDS,
});

function callbackUri(req: Request): string {
  const base = withoutTrailing(process.env.API_URL ?? `${req.protocol}://${req.get('host')}`, '/');
  return `${base}/api/migrations/microsoft/callback`;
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

router.post('/microsoft/authorize', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = AuthorizeSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return void writeRefusal(res, 400, {
      error: 'invalid_body',
      message:
        'Send { domains, account }: at least one of ' +
        `${MICROSOFT_CONSENT_DOMAINS.join(', ')}, and the account that will sign in. And either ` +
        "{ clientId, clientSecret } as a pair or nothing at all to use this deployment's own app " +
        'registration.',
    });
  }
  const client = resolveMicrosoftClient(parsed.data);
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
  // `resolveMicrosoftClient` already decided WHOSE application this is and
  // answers with the directory that goes with it — a caller's own tenant when
  // they sent their own pair, the deployment's authority otherwise. Reading
  // the environment again here is exactly what would send a single-tenant
  // registration to `common` (0114 T1's second refusal).
  const tenant = client.tenant;
  let own;
  try {
    own = await ownAccountFor(res, req.tenantId, 'microsoft', parsed.data);
  } catch (error) {
    return void serverFault(res, 'authorize_failed', 'starting the Microsoft sign-in', error);
  }
  if (!own) return;
  const state = flows.begin({
    clientId: client.clientId,
    clientSecret: client.clientSecret,
    scope: '',
    redirectUri,
    provider: 'microsoft',
    tenant,
    own,
    // The page's language, for the ending (workplan 0145 T6); never in the redirect.
    locale: localeOf((req.body as { locale?: unknown } | undefined)?.locale),
  });
  res.json({
    url: microsoftConsentUrl({
      clientId: client.clientId,
      tenant,
      redirectUri,
      state,
      domains: parsed.data.domains,
    }),
    redirectUri,
  });
});

/**
 * WHOSE registration a consent used (workplan 0148 T2 (d)). The start route
 * decided it (`resolveMicrosoftClient`: a pair the caller sent wins, the
 * deployment's answers otherwise) and the flow carried that client id here.
 * An Entra refusal about the deployment's own registration is worded for a
 * tester who can change none of its settings; one about a registration the
 * person typed in tells them which setting to change.
 */
function whoseRegistration(clientId: string): 'deployment' | 'connection' {
  return clientId === microsoftDeploymentClient()?.clientId ? 'deployment' : 'connection';
}

router.get('/microsoft/callback', async (req: Request, res: Response) => {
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
        provider: 'microsoft',
        locale,
      }),
    );

  const taken = state ? flows.take(state) : undefined;
  const pending = taken && taken.provider === 'microsoft' ? taken : undefined;
  if (!pending) return refuse(400, CONSENT_NOT_AWAITED);
  locale = localeOf(pending.locale);
  // A grant link's consent (workplan 0171 §3.2): the same branches Google's
  // callback has, in `microsoft-link-ending.ts`. The token goes into the
  // database and stops there; the page is drawn from the decision alone.
  if (pending.link ?? pending.personLink) {
    // How a person's pages speak to them (workplan 0176 T7): their ending says it.
    const register = pending.personLink?.register;
    const finish = GRANT_PROVIDERS.microsoft?.finish;
    const decided = await decideMicrosoftLinkEnding(
      pending,
      { error: req.query.error, error_description: req.query.error_description, code: req.query.code },
      {
        closedOrganisation: (tenantId) => closedOrganisation(tenantId, getDbPool()),
        finish: (code, redirectUri, client) => {
          if (!finish) throw new Error('the Microsoft grant provider has no ending');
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
            provider: 'microsoft',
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
    const description =
      typeof req.query.error_description === 'string' ? req.query.error_description : '';
    // AADSTS codes arrive inside `error_description` and say something a
    // person can act on — an administrator must approve this, or the tenant
    // does not allow user consent at all. Rendering the raw code alone would
    // send them searching for it (0114 T6's treatment, and #722's for
    // Google's accessNotConfigured).
    const sentence = microsoftConsentRefusal(description, whoseRegistration(pending.clientId));
    return refuse(200, sentence ?? providerReported('microsoft', req.query.error, description));
  }
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  if (!code) return refuse(400, noCodeFrom('microsoft'));
  const outcome = await exchangeMicrosoftCode({
    code,
    clientId: pending.clientId,
    clientSecret: pending.clientSecret,
    // The authority the authorize half used — see the header. Never recomputed.
    tenant: pending.tenant ?? microsoftTenant(),
    redirectUri: pending.redirectUri,
    whose: whoseRegistration(pending.clientId),
  });
  if (!outcome.ok) {
    // The owner reads the sentence for what went wrong, in their language;
    // Microsoft's own answer goes to the log (the owner, 2026-10-16, as
    // Google's and Dropbox's did on 2026-10-14). It never echoes the secret,
    // and no token exists on this branch.
    log.warn(`[api] an owner's Connect with Microsoft code exchange failed: ${outcome.reason}`);
    return refuse(400, outcome.said);
  }
  // And whose account it was (2026-12-23): another one's is never handed back.
  const ending = ownEnding({
    provider: 'microsoft',
    own: pending.own,
    who: await askedWho('microsoft', () =>
      microsoftSignedInAccount({
        idToken: outcome.idToken,
        accessToken: outcome.accessToken,
        clientId: pending.clientId,
      }),
    ),
    granted: outcome,
    webOrigin: webOrigin(),
    locale,
    state,
  });
  if (!ending.ok) return refuse(403, ending.said, ending.toThePage);
  page(200, ending.html);
});

export default router;
