// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE THE SIGN-IN BECOMES A COOKIE, AND WHERE IT ENDS (workplan 0158 T2).
 *
 * `POST /api/session` takes the ID token the sign-in page has just received,
 * once, verifies it exactly as every signed-in request is verified (issuer,
 * audience, signature, expiry: `verifyToken`), and answers with the session
 * cookie (`session-cookie.ts`), ending when the token ends. The page keeps
 * nothing: from then on the browser sends the cookie with every request to
 * this origin by itself, and no script can read it.
 *
 * The sign-out is a NAVIGATION, `GET /api/session/end`: the page leaves for
 * it, and the API expires the cookie, ENDS THE TOKEN ITSELF (below), and
 * answers `303` to the issuer's end-session address, so the issuer's session
 * ends too; or to the sign-in page where there is no address to build (no
 * cookie, no issuer, an issuer that publishes no end-session endpoint, a
 * document naming another issuer, or one that cannot be read). The address
 * rides in the `Location` of an answer to a navigation, which no script reads:
 * answered as JSON, it handed the token to any script on the page that asked,
 * which is what the cookie is for (a review of 2026-12-23). `POST
 * /api/session/end` only expires the cookie, with nothing in the answer, for a
 * page that must drop it and stay: a sign-in that failed after the hand-over,
 * which nobody signed out of.
 *
 * ## The token ends here first, and only then goes anywhere
 *
 * The issuer's end-session address takes the token as `id_token_hint`, which
 * says whose session to end. An address is written down: by the issuer, and by
 * whatever stands in front of it. Until 2026-12-25 the token in it was still a
 * sign-in at this API until its own time ran out, for whoever read it there
 * (the sweep of 2026-12-23). So the sign-out now ends the token at this API
 * before it answers (`endTheSignInOf`: the list every verification asks,
 * managed migration 0077), and the token rides in the address only once it is
 * worth nothing here: ended now, ended before, or past its own time.
 *
 * Where that cannot be said (the token could not be verified, or the list
 * could not be written, each logged as an error), the address goes WITHOUT
 * the token: `client_id` and `post_logout_redirect_uri` alone. The issuer
 * then ends the session by its own cookie in the browser: its end-session
 * endpoint needs "no parameters ... apart from the user agent cookie", and
 * checks the return address against the client named (Zitadel's
 * documentation of its OpenID Connect endpoints, read 2026-12-25). That leg
 * is the exception and not the rule, because RP-Initiated Logout 1.0 lets an
 * issuer ask the person to confirm when no token says whose session it is.
 *
 * Every route here refuses another site's request (`crossSiteRefusal`)
 * whatever it carries: a cross-site sign-in would sign a person's browser in
 * as somebody else. And no answer here may be kept by a cache.
 */

import { Router, type Request, type Response } from 'express';
import { decodeJwt } from 'jose';
import { log, withoutTrailing, loggableWords } from '@openmig/shared';
import { appUrl } from '../access-notify.ts';
import { endTheSignInOf, respondToAuthError, verifyToken } from '../middleware/auth.ts';
import {
  NOT_TO_BE_KEPT,
  crossSiteRefusal,
  crossSiteSaid,
  sessionCookie,
  sessionCookieCleared,
  sessionCookieOf,
} from '../session-cookie.ts';
import { writeRefusal } from '../write-refusal.ts';

const router = Router();

/** How long a token without `exp` is kept: never longer than an hour. */
const AN_HOUR_IN_SECONDS = 3600;

router.post('/', async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', NOT_TO_BE_KEPT);
  const why = crossSiteRefusal(req);
  if (why) return void writeRefusal(res, 403, crossSiteSaid(why));

  const token = (req.body as { token?: unknown } | undefined)?.token;
  if (typeof token !== 'string' || token.trim() === '') {
    return void writeRefusal(res, 400, { error: 'invalid_body', message: 'A sign-in token is required.' });
  }
  let exp: number;
  try {
    const payload = (await verifyToken(token)) as { exp?: unknown };
    const now = Math.floor(Date.now() / 1000);
    exp = typeof payload.exp === 'number' ? Math.min(payload.exp, now + 24 * AN_HOUR_IN_SECONDS) : now + AN_HOUR_IN_SECONDS;
  } catch (error) {
    return void respondToAuthError(res, error);
  }
  res.append('Set-Cookie', sessionCookie(token, exp));
  res.status(204).end();
});

router.get('/end', async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', NOT_TO_BE_KEPT);
  const why = crossSiteRefusal(req);
  if (why) return void writeRefusal(res, 403, crossSiteSaid(why));

  const token = sessionCookieOf(req);
  res.append('Set-Cookie', sessionCookieCleared());
  // Ended at this API before the browser is sent anywhere, and the address
  // carries the token only when that is so.
  const issuer = token ? await endSessionUrl(token, await endTheSignInOf(token)) : null;
  const app = appUrl();
  // No body: what an answer to a navigation says is for the browser alone.
  res.status(303).location(issuer ?? (app ? `${app}/login` : '/login')).end();
});

router.post('/end', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', NOT_TO_BE_KEPT);
  const why = crossSiteRefusal(req);
  if (why) return void writeRefusal(res, 403, crossSiteSaid(why));
  res.append('Set-Cookie', sessionCookieCleared());
  res.status(204).end();
});

/** The issuer's end-session endpoint, asked once per issuer and kept. */
const endpointByIssuer = new Map<string, Promise<string | null>>();

/** Drop the cache. Exported for tests. */
export function __resetEndSessionCacheForTests(): void {
  endpointByIssuer.clear();
}

/**
 * The issuer's `end_session_endpoint`, from its discovery document, whose
 * `issuer` must be the one configured (OIDC Discovery §4.3, as
 * `discoverJwksUri` asks). Null when it publishes none, or cannot be read.
 */
function endSessionEndpoint(issuer: string): Promise<string | null> {
  let known = endpointByIssuer.get(issuer);
  if (!known) {
    known = (async () => {
      const url = `${withoutTrailing(issuer, '/')}/.well-known/openid-configuration`;
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error(`the discovery document answered ${response.status}`);
      const document = (await response.json()) as { issuer?: unknown; end_session_endpoint?: unknown };
      if (document.issuer !== issuer) throw new Error('the discovery document names another issuer');
      return typeof document.end_session_endpoint === 'string' && document.end_session_endpoint !== ''
        ? document.end_session_endpoint
        : null;
    })().catch((error: unknown) => {
      endpointByIssuer.delete(issuer);
      log.warn(
        `[session] the issuer's end-session endpoint could not be read (${loggableWords(error)}); ` +
          'the sign-out ends this app\'s session only',
      );
      return null;
    });
    endpointByIssuer.set(issuer, known);
  }
  return known;
}

/**
 * Where the browser goes to end the issuer's session as well: its end-session
 * endpoint with `post_logout_redirect_uri` (this app's sign-in page),
 * `client_id` (the token's `azp`, else its first audience) and, when the
 * token is `worthNothingHere`, the token itself as `id_token_hint`. The claims
 * are read without verifying: a client's id is no secret, an expired token
 * still names the session to end, and this address only ever ends a session.
 */
async function endSessionUrl(token: string, worthNothingHere: boolean): Promise<string | null> {
  const issuer = process.env.JWT_ISSUER;
  const app = appUrl();
  if (!issuer || !app) return null;
  let claims: { azp?: unknown; aud?: unknown };
  try {
    claims = decodeJwt(token);
  } catch {
    return null;
  }
  const endpoint = await endSessionEndpoint(issuer);
  if (!endpoint) return null;
  const clientId =
    typeof claims.azp === 'string' ? claims.azp : Array.isArray(claims.aud) ? claims.aud[0] : claims.aud;
  const params = new URLSearchParams({
    ...(worthNothingHere ? { id_token_hint: token } : {}),
    post_logout_redirect_uri: `${app}/login`,
    ...(typeof clientId === 'string' && clientId !== '' ? { client_id: clientId } : {}),
  });
  return `${endpoint}?${params.toString()}`;
}

export default router;
