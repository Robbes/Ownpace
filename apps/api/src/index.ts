// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Ownpace API Server
 * 
 * Express-based REST API for the managed edition.
 * Provides tenant management, migration control, and billing endpoints.
 */

import express from 'express';
import type { Request, Response, NextFunction, Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Pool } from 'pg';
import { accessLog } from './access-log.ts';
import { apiRateLimit, apiRateLimitAtStart, apiRateLimitFromEnv } from './api-rate-limit.ts';
import {
  appEventSinkOn,
  auditExportOn,
  migrationConnectionString,
  pgDriver,
  poolerInFront,
  closePools,
  resilientPool,
  runMigrations,
} from '@openmig/ledger';

// Import types
import type { AuthenticatedRequest, JwtPayload } from './types/api.ts';

// Import routes
// NOTE: there is deliberately no Trigger.dev webhook route (0020 T7). The old
// /api/webhooks/trigger was an unauthenticated no-op sink expecting a payload
// shape the self-hosted v4 platform never sends; job state lands on
// verification_run/apply_receipt rows by the jobs themselves.
import tenantRoutes from './routes/tenants/index.ts';
import mappingRoutes from './routes/migrations/index.ts';
import peopleRoutes from './routes/people.ts';
import addressChangeRoutes from './routes/address-changes.ts';
import correspondentRoutes from './routes/correspondents.ts';
import grantRoutes from './routes/grant.ts';
import viewRoutes from './routes/view.ts';
import decisionRoutes from './routes/decisions.ts';
import attentionRoutes from './routes/attention.ts';
import sharedAddressRoutes from './routes/shared-addresses.ts';
import permissionRoutes from './routes/permissions.ts';
import billingRoutes from './routes/billing/index.ts';
import billingWebhookRoutes from './routes/billing/webhooks.ts';
import scopeManifestRoutes from './routes/scope-manifest.ts';
import limitRoutes from './routes/limits.ts';
import providerAccountRoutes from './routes/provider-accounts.ts';
import providerClientRoutes from './routes/provider-clients.ts';
import redirectUriRoutes from './routes/redirect-uris.ts';
import setupRoutes from './routes/setup.ts';
import connectionRoutes from './routes/connections.ts';
import accessRequestRoutes from './routes/access-requests.ts';
import giftRoutes from './routes/gifts.ts';
import meRoutes from './routes/me.ts';
import sessionRoutes from './routes/session.ts';
import invitationRoutes from './routes/invitations.ts';
import readyRoutes from './routes/ready.ts';
import supportRoutes from './routes/support.ts';
import platformPauseRoutes from './routes/platform-pause.ts';
import { problemReportRoutes } from './routes/problem-reports.ts';
import { linkReportRoutes } from './routes/link-reports.ts';
import { unreadableAnswerRoutes } from './routes/unreadable-answers.ts';
import {
  assertManagedAudience,
  assertProductionAuthConfig,
  assertTokenVerifierConfigured,
  getDbPool,
  selectAuthMode,
} from './middleware/auth.ts';
import {
  assertBackupRetentionConfig,
  assertMoneybirdConfig,
  assertProductionUrlConfig,
} from './config-guards.ts';
import { maxMigrationsPerOrganisationFromEnv } from './routes/migrations/migration-cap.ts';
import { refuseInternalAddressesFromEnv } from '@openmig/shared/reachable-host';
import { holdAnswersToASize } from '@openmig/shared/what-an-answer-may-take';
import { serverFault } from './server-fault.ts';
import { API_BODY_LIMIT, readingTheBody, unreadableBody } from './unreadable-body.ts';
import { undecodablePath } from './undecodable-path.ts';
import { nothingAtThisAddress } from './nothing-at-this-address.ts';
import { buildIdentity } from '@openmig/core';
import { secretKeysAtStart } from '@openmig/core/secrets';
import { renderMetrics, METRICS_CONTENT_TYPE } from '@openmig/shared';
import { runManagedMigrations } from '@openmig/managed';
import { log, privacyPolicyUrl, setAppEventSink, setAuditExportSink } from '@openmig/shared';
import { setAuditKeyDriver } from './audit-key.ts';
import { closeJobRunner, jobRunner } from './job-runner.ts';
import { endWhenAsked } from './the-end-of-the-api.ts';
import { acceptanceAtStart } from './conditions-not-accepted.ts';

// Re-export for backwards compatibility
export type { AuthenticatedRequest, JwtPayload };

// Configuration
const app: Application = express();
const PORT = process.env.API_PORT || 3001;

/**
 * Whether to believe `X-Forwarded-For` (workplan 0093).
 *
 * Off unless set, deliberately: trusting that header when nothing strips it
 * lets any caller claim any address, which would turn the access-request rate
 * limit into a header somebody chooses. Set it ONLY where an ingress is known
 * to overwrite the header — then `req.ip` is the real client and the limit
 * becomes per-caller instead of service-wide.
 *
 * Express's own values: a number of hops ("1"), a comma-separated list of
 * trusted addresses/subnets, or "true" for all (which is the unsafe one, and is
 * why it has to be typed out rather than being the default).
 */
const trustProxy = process.env.TRUST_PROXY;
if (trustProxy) {
  app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);
}

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:3123',
  credentials: true,
  // Where the audit export's next page starts, and whether there is one (0129
  // T4): the operator's page reads both, and a browser shows a page on
  // another origin only the headers named here.
  exposedHeaders: ['Ownpace-Next-After', 'Ownpace-Caught-Up'],
}));
// Without the link credentials, OAuth codes and query values `combined` wrote
// out in full: `access-log.ts` says what is kept and why.
app.use(accessLog());
/**
 * One request limit for the whole API (workplan 0178 T6; the maintainer's
 * decision of 2026-11-27): per address, generous, `/api/ready` never limited.
 * HERE, before every `/api` route and router, the problem reports included,
 * because Express runs middleware in the order it is mounted, and a router
 * mounted above this line would not be limited at all. The doors' own stricter
 * limits stay behind it. `api-rate-limit.ts` says why, and
 * `one-limit-for-the-whole-api.unit.test.ts` fails on a route above it.
 */
const apiLimit = apiRateLimitFromEnv();
app.use('/api', apiRateLimit(apiLimit));
// "Report a problem" (workplan 0130), BEFORE the global JSON parser: its body
// carries a screenshot, and it parses with a larger limit of its own.
app.use('/api/problem-reports', problemReportRoutes());
// Through `readingTheBody`, so a body the parser could not read is known as
// the caller's even when its error names no type (`unreadable-body.ts`).
// Both with `API_BODY_LIMIT`, 100 kB, written out (`unreadable-body.ts` says why).
app.use(readingTheBody(express.json({ limit: API_BODY_LIMIT })));
// Mollie posts webhooks as application/x-www-form-urlencoded (id=<paymentId>).
app.use(readingTheBody(express.urlencoded({ extended: false, limit: API_BODY_LIMIT })));

// Health check — also under /api so the web image's same-origin proxy (which
// forwards only /api/*) can reach it; the smoke script asserts that path.
const health = (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
};
app.get('/health', health);
app.get('/api/health', health);

// What build is this? Unauthenticated on purpose, like /health: version and
// commit are on every release page; the answer starts support conversations.
const version = (req: Request, res: Response) => {
  res.json(buildIdentity());
};
app.get('/version', version);
app.get('/api/version', version);

/**
 * WHICH CREDENTIAL THIS API WILL ACTUALLY ACCEPT (workplan 0102 T1).
 *
 * The sign-in page used to decide what to offer from `VITE_OIDC_ISSUER`, a
 * BUILD-time value baked into the bundle. The authority is here, at REQUEST
 * time: `selectAuthMode` returns `managed` the moment `JWT_ISSUER` is set, and
 * managed mode verifies against the provider's JWKS and never falls back to
 * `JWT_SECRET` — deliberately, so a lingering secret cannot silently downgrade
 * verification. A seed token is signed with that secret, so on such a stack it
 * is well-formed, unexpired and unusable.
 *
 * The two agreed only because `setup-zitadel.sh` writes both. They were still
 * two values in two processes, and the page was guessing — which showed as a
 * textarea that accepted a token, logged somebody in, and bounced them straight
 * back here (reported from the test host, 2026-08-25).
 *
 * `acceptsSeedToken` IS THE ANSWER, not `mode`. A page that read the mode would
 * have to re-derive "managed means no" — the same rule in a second process,
 * which is the shape of the bug this endpoint exists to end. The mode is
 * reported alongside it because it is what an operator wants when the answer
 * surprises them.
 *
 * UNAUTHENTICATED, like /health and /version, and necessarily so: it is read by
 * somebody who has no credential yet, to find out which kind to bring. It
 * publishes no secret — which sign-in a deployment offers is visible from the
 * page itself.
 */
const authMode = (req: Request, res: Response) => {
  const mode = selectAuthMode(process.env.JWT_ISSUER, process.env.JWT_SECRET);
  res.json({ mode, acceptsSeedToken: mode !== 'managed' });
};
app.get('/api/auth/mode', authMode);

// Readiness, which unlike /health can answer NO (workplan 0094 T1). Mounted at
// both paths for the same reason /health is: the web image's same-origin proxy
// forwards only /api/*, and the status page reaches it through that proxy.
app.use('/ready', readyRoutes);
app.use('/api/ready', readyRoutes);

/**
 * Prometheus metrics (0026 T3 row 19, owner decision 2026-08-05: option A).
 *
 * The appliance has served `/metrics` since workplan 0010; the managed API
 * served nothing at all — an asymmetry that ran backwards from what anyone
 * would expect, since the single-tenant box an operator can SSH into was
 * observable and the multi-tenant service they cannot reach was not.
 *
 * Same `renderMetrics()` as the appliance, deliberately: two renderers would
 * drift, and a dashboard that reads one edition's series names cannot read the
 * other's. The counters are registered by the packages that increment them, so
 * this endpoint exposes whatever the process has actually loaded rather than a
 * list maintained here.
 *
 * **Unauthenticated, like `/health` above, and that is a decision rather than
 * an oversight.** The body carries counts and durations only — no addresses,
 * no folder names, no tenant identifiers (§17). What it does reveal is
 * aggregate volume, so it belongs behind the ingress that already fronts this
 * service rather than on a public route; docs/managed-bring-up.md (Ports) says so.
 *
 * What this does NOT deliver: §19's per-tenant dashboards, alert rules and
 * SLOs. Those were deferred in the same decision — thresholds chosen before
 * there is traffic to measure would be guesses wearing the costume of a
 * service level. The endpoint is what makes them possible later.
 */
app.get('/metrics', (req: Request, res: Response) => {
  res.set('content-type', METRICS_CONTENT_TYPE).send(renderMetrics());
});

/**
 * Asking for an account (workplan 0093 T2).
 *
 * Mounted here among the unauthenticated routes rather than under
 * `/api/tenants`, because the whole point is that the asker has no tenant yet
 * — and its own file carries the four things that make a public WRITE safe.
 */
app.use('/api/access-requests', accessRequestRoutes);

/**
 * Gifts (workplan 0172): a place in the alpha given as a present. Beside the
 * access requests because its door is the same kind of door, anonymous and
 * writing a request; the giver's and the operator's halves authenticate in
 * the file itself.
 */
app.use('/api/gifts', giftRoutes);

/**
 * Who am I, and where may I go (ADR-0042).
 *
 * Mounted before the tenant-scoped routes because it is the one that answers
 * the question they all presuppose: after ADR-0042 a token need not name a
 * tenant, so a freshly signed-in client has a subject and nothing else.
 */
// The sign-in in a cookie no script reads (workplan 0158 T2).
app.use('/api/session', sessionRoutes);
app.use('/api/me', meRoutes);
app.use('/api/invitations', invitationRoutes);

// API Routes
app.use('/api/tenants', tenantRoutes);
app.use('/api/scope-manifest', scopeManifestRoutes);
app.use('/api/limits', limitRoutes);
/**
 * What one account of each provider kind may serve HERE (ADR-0041).
 *
 * Beside the scope manifest and unauthenticated for its reason: a static fact
 * about the deployment, naming no customer and no data. The wizard asks it
 * because `GOOGLE_ACCOUNT_SCOPE_CLASS` is read at run time and the browser
 * bundle was built before anybody set it — see the route's own header.
 */
app.use('/api/provider-accounts', providerAccountRoutes);
app.use('/api/provider-clients', providerClientRoutes);
/**
 * Every address this deployment needs registered elsewhere (2026-09-01).
 *
 * Beside the two above and unauthenticated for their reason: each value is an
 * address published to a provider and typed into a browser's location bar. It
 * names no customer, no connection and no secret — see the route's header.
 */
app.use('/api/redirect-uris', redirectUriRoutes);
app.use('/api/setup', setupRoutes);
app.use('/api/connections', connectionRoutes);
app.use('/api/migrations', mappingRoutes);
/**
 * The people being moved (ADR-0050, amended 2026-09-28; workplan 0153 T2).
 *
 * Its own prefix and not `/api/moves`: the moves queue under each migration
 * is a different thing, and the appliance's `/moves` is that queue. The
 * appliance answers `GET /people` in the same shapes, with one implicit person.
 */
app.use('/api/people', peopleRoutes);
/**
 * The organisation's address changes, old to new (ADR-0055; workplan 0168 T2).
 * The appliance answers `/address-changes` in the same shapes.
 */
app.use('/api/address-changes', addressChangeRoutes);
// The list of who writes to a mailbox (workplan 0188 T5; ADR-0056): off unless OWNPACE_WHO_WRITES=true.
app.use('/api/correspondents', correspondentRoutes);
/**
 * The migrator's own surface (workplan 0108 T4, ADR-0035).
 *
 * Its own prefix rather than a corner of `/api/migrations`, because everything
 * under it authenticates a LINK and not a session — no bearer header, no
 * subject, no tenant claim, no role. Keeping the boundary visible in the URL
 * is the point: a route added here is a route somebody with no account can
 * reach, and that should be a decision rather than an inheritance.
 */
app.use('/api/grant', grantRoutes);
// "Report this link" (workplan 0108 T8 (d)): the person holding a link can
// tell the owner they doubt it, as a ticket on the owner's Zammad or, without
// one, as a mail to the support mailbox (0130, services/report-channel.ts).
// Beside each kind of link's own routes, authenticating that kind only.
app.use('/api/grant', linkReportRoutes('grant'));
/**
 * The link's OTHER lifetime (workplan 0122, ADR-0035): the progress page.
 *
 * Its own prefix beside `/api/grant` rather than a route under it, because
 * `verifyMappingLink` refuses a token whose purpose does not match — so the two
 * prefixes are what stop a short-lived credential link being opened at the
 * long-lived page's address, and the reverse.
 */
app.use('/api/view', viewRoutes);
app.use('/api/view', linkReportRoutes('view'));
// The §11.1 drift decision queue (workplan 0028 T1).
app.use('/api/decisions', decisionRoutes);
// Everything waiting on a person, across every queue — the read the
// "Attention" screen was missing, which showed drift alone.
app.use('/api/attention', attentionRoutes);
// An answer a page could not read, told by the page once, and kept on the log
// page under the reference the page showed (workplan 0145, the owner's "Log it").
app.use('/api/unreadable-answers', unreadableAnswerRoutes());
app.use('/api/shared-addresses', sharedAddressRoutes);
app.use('/api/permissions', permissionRoutes);
app.use('/api/billing', billingRoutes);
// Mount at /webhooks so the route resolves to /api/billing/webhooks/mollie —
// the exact URL advertised to Mollie in createPayment's webhookUrl.
app.use('/api/billing/webhooks', billingWebhookRoutes);

/**
 * The operator's support surface (workplan 0110 T4).
 *
 * Its own prefix rather than a corner of `/api/tenants`, because everything
 * under it reads ACROSS tenants: the routes authenticate a subject and never
 * resolve one organisation, and what decides whether they see anything is a
 * predicate in the database, not this mount. Keeping that visible in the URL
 * is the point — a route added here is a route that can look at every
 * customer, and that should be a decision rather than an inheritance.
 */
app.use('/api/support', supportRoutes);

/**
 * The operator hold (managed migration 0023).
 *
 * NOT under `/api/support`, even though two of its three operations are an
 * operator's: the READ is for the customer, and it is the sentence that
 * explains why their migration is not moving. Everything under the support
 * prefix is unreachable by anyone but an operator, by design. Read and write
 * stay on one prefix because they are one resource, and splitting them to
 * satisfy a naming instinct is how two halves of a thing drift apart.
 */
app.use('/api/platform-pause', platformPauseRoutes);

// An /api path no router above answered, in any method: 404 route_not_found,
// through the writer, where Express answered an HTML page (workplan 0182 T3).
// After every /api router, so it answers only what none of them did; paths
// outside /api are answered as before (`nothing-at-this-address.ts`).
app.use('/api', nothingAtThisAddress);

// A body the parser could not read (not JSON, too large, a charset or an
// encoding it does not read) is the caller's 400, 413 or 415, and nothing of
// it reaches the log (#1490's review, workplan 0093): `unreadable-body.ts`.
app.use(unreadableBody);
// A path parameter the router could not decode (`/api/grant/<link>%ZZ`) is the
// caller's 400, and the link in it stays out of the log (workplan 0108):
// `undecodable-path.ts`.
app.use(undecodablePath);

// Error handling middleware
app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  serverFault(res, 'unhandled', 'handling this request', err);
});

// Start server. Self-migrates first (under migrate.ts's advisory lock, idempotent) --
// the managed edition has no separate migration step, unlike apps/selfhost, so this is
// the only thing that ever creates the managed schema on a fresh database.
if (process.env.NODE_ENV !== 'test') {
  // An issuer without an audience (workplan 0132, 2026-10-04): the API would
  // accept a token the issuer minted for any project. Refused on every
  // NODE_ENV that starts a server, not only production.
  assertManagedAudience();
  // No verifier at all (0006 §X, RSK-01 AUTH): neither JWT_ISSUER nor
  // JWT_SECRET starts only under NODE_ENV development or test, where a token
  // is read unverified; under any other value, unset included, it stops here.
  assertTokenVerifierConfigured();
  // Fail-closed secrets (0020 T2): refuse to boot in production with a
  // known-placeholder JWT_SECRET rather than serve authenticated theater.
  assertProductionAuthConfig();
  // Fail-closed URLs: a localhost API_URL/WEB_URL with billing live means
  // unreachable Mollie webhooks and stranded redirects — refuse at boot,
  // where the operator is looking, not at the first payment.
  assertProductionUrlConfig((m) => log.warn(m));
  // A retention somebody stated (0134 T1): a blank BACKUP_RETENTION_DAYS makes
  // the erasure sentence name 7 days of backups whether or not any exist. A
  // warning in production; with OWNPACE_STAGE=alpha, a refusal to start.
  assertBackupRetentionConfig((m) => log.warn(m));
  // Half a set of MONEYBIRD_* keys (0111): a warning that names them. Off and
  // a whole set say nothing here; `operator.sh moneybird check` says the rest.
  assertMoneybirdConfig((m) => log.warn(m));
  // The cap on unfinished migrations per organisation (0143 T2a). A number the
  // create route could not read stops the start here, naming the value, rather
  // than failing every create afterwards.
  log.info(
    `[api] at most ${maxMigrationsPerOrganisationFromEnv(process.env.MAX_MIGRATIONS_PER_ORGANISATION)} unfinished migrations per organisation`,
  );
  // Whether this deployment asks for the texts to be accepted (0139 T3): said
  // at start, because with OWNPACE_STAGE=alpha and a text still a draft it
  // asks nobody, and nothing else would show that it does not.
  const acceptanceLine = acceptanceAtStart();
  if (acceptanceLine) log.info(acceptanceLine);
  // The rule for a host a tenant gives us (workplan 0136 T1, T2): a connection
  // to an address inside this service's own network is refused, in every
  // managed process, but for the names OWNPACE_REACHABLE_HOSTS admits (the demo
  // targets on the gate's stack). A list it cannot read stops the start here,
  // naming the entry. The appliance never calls this.
  const reachable = refuseInternalAddressesFromEnv();
  log.info(
    `[api] refusing hosts inside this service's network; admitted by name: ${reachable.admitted.join(', ') || 'none'}`,
  );
  // And what such a host may send (2026-12-23): no answer of a typed host is
  // read whole whatever its size, in this process alone. The worker copies
  // files, and never calls this; nor does the appliance.
  holdAnswersToASize();
  // Where the mail to people items were shared with links the privacy policy
  // (0139 T4): LEGAL_SITE_URL, which managed.yml fills from the web build's
  // VITE_LEGAL_SITE_URL. A value the link cannot use stops the start here,
  // naming both, rather than failing each press afterwards.
  log.info(`[api] the share mail links the privacy policy at ${privacyPolicyUrl('en', process.env)}`);
  // Which runner the jobs go to (0167 T6, `job-runner.ts`). A value the switch
  // may not hold stops the start here, in its one sentence, rather than failing
  // each press afterwards.
  log.info(`[api] jobs run on ${jobRunner()}`);
  // The request limit, and whether it is per caller or one budget for every
  // caller (0178 T6): without TRUST_PROXY nothing else would show which.
  log.info(apiRateLimitAtStart(apiLimit, trustProxy));
  // The credentials' keys, by id and never by value (workplan 0186 §4): the
  // current key and, during a rotation, the previous one. The worker says the
  // same line, and the two must name the same ids. A malformed key, the same
  // key twice, or a previous key without a current one stops the start here.
  log.info(`[api] ${secretKeysAtStart(process.env)}`);
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }
  // Migrations go DIRECT to Postgres, never through the transaction-mode
  // pooler (workplan 0082 T4). `migrate.ts` holds `pg_advisory_lock`, which is
  // session-scoped, across every migration's own transaction — through
  // PgBouncer in transaction mode the lock would be taken on one server
  // connection and the migrations applied on others, so two replicas booting
  // at once would stop excluding each other. That is the exact situation the
  // lock exists for, and it would fail silently.
  const migrationUrl = migrationConnectionString(process.env);
  if (poolerInFront(process.env)) {
    log.info('[api] a connection pooler is in front of Postgres; migrations bypass it');
  }
  // Asked to stop from here on, it ends by itself (`the-end-of-the-api.ts`):
  // in its image it is process 1, which the kernel hands no signal it has no
  // handler for.
  const theEnd = endWhenAsked([
    ['the job queue', closeJobRunner],
    ['the database', closePools],
  ]);
  // Both chains, shared first: every table in the managed chain references
  // `public.tenant` (ADR-0036). The API is a MANAGED process, so it applies
  // both; the appliance's entrypoint applies only the shared one, which is the
  // whole mechanism by which it ends up without the managed tables.
  runMigrations({ connectionString: migrationUrl })
    .then(() => runManagedMigrations({ connectionString: migrationUrl }))
    .then(() => {
      // Errors and warnings to the operator's log page (0129 T1), once the
      // table exists. On the application's own role, which may write an
      // event and may not read one (migration 0059).
      setAppEventSink(appEventSinkOn(pgDriver(getDbPool())));
      // Each audit event also as one JSON line on this process's output (0129
      // T4). Not on `getDbPool()`: that is `app_user` on managed, and the
      // pseudonym key is the owner's alone (ledger migration 0062), so every
      // line would fail. The key is read once, on the owner's connection the
      // migrations just used, from a pool of one that closes itself a second
      // after.
      const auditKeyPool = resilientPool(
        new Pool({ connectionString: migrationUrl, max: 1, idleTimeoutMillis: 1_000 }),
        "the audit export's key",
      );
      setAuditExportSink(auditExportOn(pgDriver(auditKeyPool), { 'service.name': 'ownpace-api' }));
      // The same connection for the operator's download of those lines (0129
      // T4, `routes/support.ts`), so a person is the same pseudonym in both.
      setAuditKeyDriver(pgDriver(auditKeyPool));
      theEnd.serves(
        // Express calls this with the error too, when the port could not be opened.
        app.listen(PORT, (refused) => {
          if (refused) {
            log.error(`[api] port ${PORT} could not be opened, so nothing is served:`, refused);
            process.exit(1);
          }
          log.info(`API server running on port ${PORT}`);
          log.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
        }),
      );
    })
    .catch((err) => {
      log.error('API failed to start: migrations failed:', err);
      process.exit(1);
    });
}

export { app };
export default app;
