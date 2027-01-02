// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The spec describes THIS API, and keeps describing it.
 *
 * `docs/openapi.yaml` spent its life as markdown prose in a file named
 * `openapi.yaml`, announcing itself as an "OpenAPI 3.0 specification" while
 * containing no `openapi:`, `info:` or `paths:` key. Nothing could read it, so
 * nothing noticed when it drifted: it documented `PUT` for a member role the
 * code serves with `PATCH`, and knew nothing of verify, apply-deletions, runs,
 * discovery, shared addresses or the permission report — roughly half the
 * surface, missing, in the file a client generator would trust.
 *
 * Rewriting it fixed today. This test is what stops it happening again, and it
 * checks the two directions separately because they fail differently:
 *
 *  - **Documented but absent** builds a client against an endpoint that 404s.
 *  - **Present but undocumented** is the quiet one: the spec still parses,
 *    still looks complete, and simply omits the route somebody needed. That is
 *    exactly how the old file rotted, so it is asserted rather than trusted.
 *
 * It parses the file with a real YAML parser instead of pattern-matching the
 * text, because "a tool can read this" is the property being claimed.
 *
 * ## The guard itself drifted, which is the failure it was written to stop
 *
 * Both checks below run only over the mounts named in `MOUNTS`, and a router
 * absent from that table is not "undocumented" — it is INVISIBLE. Three arrived
 * afterwards and none was added: `/api/me`, `/api/access-requests` and
 * readiness, seven operations between them, including the only unauthenticated
 * WRITE in the whole surface. The spec looked complete and the test agreed,
 * exactly as the markdown-in-a-yaml-suit did.
 *
 * So the table is not the source of truth about what exists — `index.ts` is.
 * `everyRouterMountIsListed` reads the mounts straight out of it and fails when
 * one is missing here, which turns the next forgotten `app.use` into a red test
 * rather than a silently narrower guard.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { DISCOVERY_DOMAINS, credentialFieldsFor } from '@openmig/shared';
import { GOOGLE_ACCOUNT_CONSENT_DOMAINS } from './routes/migrations/google-account-consent.ts';
import { CreateMappingBase } from './routes/migrations/index.ts';
import { MICROSOFT_CONSENT_DOMAINS } from './routes/migrations/microsoft-consent.ts';
import { UUID_PATH_PARAMS } from './an-id-that-is-no-uuid.ts';

const API_ROOT = join(import.meta.dirname, '..');

/**
 * Where each URL prefix is served from — the same table `src/index.ts` builds
 * with `app.use(...)`. Longest prefix wins, so `/api/billing/webhooks` is not
 * swallowed by `/api/billing`, and the members router (mounted INSIDE the
 * tenants router) is not swallowed by `/api/tenants`.
 *
 * Mount strings are asserted against index.ts below, so moving a router in the
 * code fails here rather than silently making the checks vacuous.
 */
const MOUNTS: ReadonlyArray<{ prefix: string; files: string[]; mountedIn?: string; mountedBy?: string }> = [
  {
    prefix: '/api/tenants/{tenantId}/members',
    files: ['src/routes/tenants/members.ts'],
    mountedIn: 'src/routes/tenants/index.ts',
    mountedBy: "router.use('/:tenantId/members'",
  },
  // A list of who writes, made from an account (workplan 0188 §12): its own
  // file, mounted on the list's router under a fixed first segment, before
  // the doors whose first segment is a migration's id.
  {
    prefix: '/api/correspondents/accounts',
    files: ['src/routes/correspondents/accounts.ts'],
    mountedIn: 'src/routes/correspondents.ts',
    mountedBy: "router.use('/accounts'",
  },
  { prefix: '/api/billing/webhooks', files: ['src/routes/billing/webhooks.ts'] },
  { prefix: '/api/tenants', files: ['src/routes/tenants/index.ts'] },
  // One router, two prefixes — `/ready` for a probe that speaks to the API
  // directly and `/api/ready` for a browser going through the web front, the
  // same pairing `/health` and `/version` have.
  { prefix: '/ready', files: ['src/routes/ready.ts'] },
  { prefix: '/api/ready', files: ['src/routes/ready.ts'] },
  { prefix: '/api/session', files: ['src/routes/session.ts'] },
  { prefix: '/api/me', files: ['src/routes/me.ts'] },
  { prefix: '/api/invitations', files: ['src/routes/invitations.ts'] },
  { prefix: '/api/access-requests', files: ['src/routes/access-requests.ts'] },
  { prefix: '/api/gifts', files: ['src/routes/gifts.ts'] },
  { prefix: '/api/scope-manifest', files: ['src/routes/scope-manifest.ts'] },
  { prefix: '/api/limits', files: ['src/routes/limits.ts'] },
  { prefix: '/api/provider-accounts', files: ['src/routes/provider-accounts.ts'] },
  { prefix: '/api/provider-clients', files: ['src/routes/provider-clients.ts'] },
  { prefix: '/api/redirect-uris', files: ['src/routes/redirect-uris.ts'] },
  { prefix: '/api/setup', files: ['src/routes/setup.ts'] },
  { prefix: '/api/connections', files: ['src/routes/connections.ts'] },
  // Four files, not one: `migrations/index.ts` mounts three SUB-routers on
  // itself, and each is a separate file the extractor has to be pointed at.
  // `everySubRouterIsListed` below reads those mounts out of the code so a
  // fourth cannot arrive unlisted — which is how `google-oauth-routes.ts`
  // served two operations nothing checked.
  {
    prefix: '/api/migrations',
    files: [
      'src/routes/migrations/index.ts',
      'src/routes/migrations/operating-routes.ts',
      'src/routes/migrations/google-oauth-routes.ts',
      'src/routes/migrations/dropbox-oauth-routes.ts',
      'src/routes/migrations/microsoft-oauth-routes.ts',
      'src/routes/migrations/cirrux-oauth-routes.ts',
      'src/routes/migrations/link-routes.ts',
      'src/routes/migrations/finish-checks-routes.ts',
      'src/routes/migrations/destination-space-route.ts',
      'src/routes/migrations/start-over-routes.ts',
    ],
  },
  // The person a migration is for (ADR-0050, amended 2026-09-28).
  // A person's links (0153 T5 (b)) are their own file, mounted on the people router.
  { prefix: '/api/people', files: ['src/routes/people.ts', 'src/routes/person-link-routes.ts'] },
  // The organisation's address changes (ADR-0055; workplan 0168 T2).
  { prefix: '/api/address-changes', files: ['src/routes/address-changes.ts'] },
  { prefix: '/api/correspondents', files: ['src/routes/correspondents.ts'] },
  { prefix: '/api/decisions', files: ['src/routes/decisions.ts'] },
  // Every queue at once, for the screen that showed only the one above.
  { prefix: '/api/attention', files: ['src/routes/attention.ts'] },
  { prefix: '/api/shared-addresses', files: ['src/routes/shared-addresses.ts'] },
  { prefix: '/api/permissions', files: ['src/routes/permissions.ts'] },
  { prefix: '/api/billing', files: ['src/routes/billing/index.ts'] },
  // The migrator's surface (workplan 0108 T4). Its own prefix because nothing
  // under it authenticates a session — the link in the path is the credential.
  // With "report this link" beside each kind of link (0108 T8 (d)): one
  // router file, mounted under both prefixes, each authenticating its own.
  { prefix: '/api/grant', files: ['src/routes/grant.ts', 'src/routes/link-reports.ts'] },
  // The same population's SECOND surface (workplan 0122): the progress page.
  // Its own prefix, not a route under `/api/grant`, because the purposes carry
  // different lifetimes and `verifyMappingLink` refuses a token at the wrong one.
  { prefix: '/api/view', files: ['src/routes/view.ts', 'src/routes/link-reports.ts'] },
  // The operator's support surface (workplan 0110 T4). Its own prefix because
  // nothing under it resolves a tenant — these read across all of them.
  { prefix: '/api/support', files: ['src/routes/support.ts'] },
  // The operator hold (managed migration 0023). Its own prefix because the
  // READ is a customer's — the sentence explaining their own screen — while
  // the writes are an operator's, and everything under `/api/support` is
  // unreachable by anyone else.
  { prefix: '/api/platform-pause', files: ['src/routes/platform-pause.ts'] },
  // "Report a problem" (workplan 0130). Mounted ahead of the global JSON
  // parser, with a larger limit of its own, for the screenshot.
  { prefix: '/api/problem-reports', files: ['src/routes/problem-reports.ts'] },
  { prefix: '/api/unreadable-answers', files: ['src/routes/unreadable-answers.ts'] },
];

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
type Method = (typeof METHODS)[number];

const read = (rel: string): string => readFileSync(join(API_ROOT, rel), 'utf-8');

/** `:mappingId` in Express is `{mappingId}` in a spec path. One vocabulary for comparing. */
const toSpecPath = (expressPath: string): string => expressPath.replace(/:([A-Za-z0-9_]+)/g, '{$1}');

/** Every `router.<method>('<path>')` in a router file, as full spec-shaped paths. */
function routesInFile(rel: string, prefix: string): Array<{ method: Method; path: string }> {
  const src = read(rel);
  const re = /router\.(get|post|put|patch|delete)\(\s*'([^']*)'/gm;
  const out: Array<{ method: Method; path: string }> = [];
  for (const m of src.matchAll(re)) {
    const tail = m[2] === '/' ? '' : m[2]!;
    out.push({ method: m[1] as Method, path: toSpecPath(prefix + tail) });
  }
  return out;
}

/** The routes `index.ts` registers directly on the app (health, version, metrics). */
function appLevelRoutes(): Array<{ method: Method; path: string }> {
  const src = read('src/index.ts');
  const re = /app\.(get|post|put|patch|delete)\(\s*'([^']*)'/gm;
  return [...src.matchAll(re)].map((m) => ({ method: m[1] as Method, path: toSpecPath(m[2]!) }));
}

function codeRoutes(): Array<{ method: Method; path: string }> {
  const all = [...appLevelRoutes()];
  for (const { prefix, files } of MOUNTS) {
    for (const f of files) all.push(...routesInFile(f, prefix));
  }
  return all;
}

const spec = parse(read('docs/openapi.yaml')) as {
  openapi?: string;
  info?: { title?: string; version?: string; description?: string };
  paths?: Record<string, Record<string, unknown>>;
  components?: { securitySchemes?: Record<string, unknown> };
  security?: unknown[];
};

function specOperations(): Array<{ method: Method; path: string }> {
  const out: Array<{ method: Method; path: string }> = [];
  for (const [path, item] of Object.entries(spec.paths ?? {})) {
    for (const method of METHODS) {
      if (item && Object.prototype.hasOwnProperty.call(item, method)) out.push({ method, path });
    }
  }
  return out;
}

const key = (r: { method: Method; path: string }) => `${r.method.toUpperCase()} ${r.path}`;

describe('openapi.yaml is a real OpenAPI document', () => {
  it('parses as YAML into an object', () => {
    // The claim the old file could not have survived: a tool can read this.
    expect(spec).toBeTypeOf('object');
    expect(spec).not.toBeNull();
  });

  it('declares an OpenAPI version, info and paths', () => {
    expect(spec.openapi).toMatch(/^3\.\d+\.\d+$/);
    expect(spec.info?.title).toBeTruthy();
    expect(spec.info?.version).toBeTruthy();
    expect(Object.keys(spec.paths ?? {}).length).toBeGreaterThan(20);
  });

  it('declares the bearer scheme and applies it by default', () => {
    const bearer = spec.components?.securitySchemes?.bearerAuth as
      | { type?: string; scheme?: string }
      | undefined;
    expect(bearer?.type).toBe('http');
    expect(bearer?.scheme).toBe('bearer');
    // Default-on, so an operation is authenticated unless it opts out with
    // `security: []` — the safe direction for a spec somebody generates a
    // client from.
    expect(spec.security).toEqual([{ bearerAuth: [] }]);
  });

  it('every path is absolute and free of Express parameter syntax', () => {
    for (const path of Object.keys(spec.paths ?? {})) {
      expect(path.startsWith('/'), `${path} must be absolute`).toBe(true);
      expect(path, `${path} uses Express ':param' instead of '{param}'`).not.toMatch(/\/:/);
    }
  });
});

describe('the spec and the routers agree', () => {
  it('mounts the routers where MOUNTS says they are', () => {
    const index = read('src/index.ts');
    for (const { prefix, files, mountedIn, mountedBy } of MOUNTS) {
      if (mountedIn) {
        // Nested router: asserted where it is actually mounted, by the call that mounts it.
        expect(mountedBy, `${prefix} is nested and does not say by which call`).toBeDefined();
        expect(read(mountedIn)).toContain(mountedBy!);
        continue;
      }
      expect(index, `index.ts should mount ${prefix}`).toContain(`app.use('${prefix}'`);
      expect(files.length).toBeGreaterThan(0);
    }
  });

  it('documents nothing that does not exist', () => {
    const inCode = new Set(codeRoutes().map(key));
    const undocumentedTruth = specOperations()
      .filter((op) => !inCode.has(key(op)))
      .map(key);
    expect(undocumentedTruth, 'documented in openapi.yaml but no such route in the code').toEqual([]);
  });

  it('documents everything that does exist', () => {
    const inSpec = new Set(specOperations().map(key));
    const missing = codeRoutes()
      .filter((r) => !inSpec.has(key(r)))
      .map(key);
    expect(missing, 'route exists in the code but is absent from openapi.yaml').toEqual([]);
  });

  it('finds the surface it claims to cover, so the checks are not vacuous', () => {
    // Both directions above pass trivially if the extractors return nothing.
    expect(codeRoutes().length).toBeGreaterThan(40);
    expect(specOperations().length).toBe(codeRoutes().length);
  });

  it('lists EVERY router index.ts mounts, so a new one cannot slip past both checks', () => {
    // The hole this file itself fell into. Both checks above run only over
    // MOUNTS, so a router missing from that table is not undocumented — it is
    // invisible, and the suite stays green while the guard quietly covers less.
    // Three had arrived that way (`/api/me`, `/api/access-requests`, readiness:
    // seven operations, including the only unauthenticated WRITE in the API).
    //
    // index.ts is the truth about what is served, so it is read directly rather
    // than compared against a second hand-kept list. `app.use(express.json())`
    // and friends are excluded by requiring a quoted path. So are the two
    // middlewares mounted on a path, by their names: the whole API's request
    // limit (workplan 0178 T6), whose place before every router is held by
    // `one-limit-for-the-whole-api.unit.test.ts`, and the answer for an /api
    // path no router answers (workplan 0182 T3), held by
    // `an-address-with-nothing-at-it.unit.test.ts`. Neither serves a route.
    const mounted = [
      ...read('src/index.ts').matchAll(/app\.use\(\s*'([^']+)'(?!,\s*(?:apiRateLimit\(|nothingAtThisAddress\)))/gm),
    ].map((m) =>
      toSpecPath(m[1]!),
    );
    expect(mounted.length, 'index.ts should mount several routers').toBeGreaterThan(5);

    const listed = new Set(MOUNTS.map((m) => m.prefix));
    const forgotten = mounted.filter((prefix) => !listed.has(prefix));
    expect(forgotten, 'mounted in index.ts but absent from MOUNTS — its routes are unchecked').toEqual(
      [],
    );
  });

  it('lists every SUB-router a listed router mounts on itself', () => {
    // The same hole, one level down, and it had already swallowed something.
    // `everyRouterMountIsListed` reads `app.use('/prefix', …)` out of the API's
    // own index.ts — but `/api/migrations` is not one router, it is a router
    // that mounts three more on itself with `router.use('/', …)`. Those files
    // are reachable only through the `files` array above, and
    // `google-oauth-routes.ts` was never added to it: `POST /google/authorize`
    // and `GET /google/callback` — one of them the beginning of an OAuth
    // consent — existed, served, and were checked by nothing.
    //
    // A router file is read for its OWN routes only, so listing the parent is
    // not enough and never was. This resolves the imports the parent actually
    // mounts, which makes the next sub-router's arrival a red test.
    //
    // Covered ANYWHERE in MOUNTS counts: `members.ts` is mounted inside the
    // tenants router but carries its own prefix entry, because its paths are
    // nested rather than shared. What is being asserted is that the file is
    // read by something, not that it is read under its parent.
    const everyListedFile = new Set(MOUNTS.flatMap((m) => m.files));
    for (const { prefix, files } of MOUNTS) {
      const parent = files[0]!;
      if (!parent.endsWith('/index.ts')) continue;
      const src = read(parent);
      const dir = parent.slice(0, parent.lastIndexOf('/'));
      const mountedNames = [...src.matchAll(/router\.use\(\s*'[^']*'\s*,\s*(\w+)\s*\)/gm)].map(
        (m) => m[1]!,
      );
      for (const name of mountedNames) {
        const imported = src.match(
          new RegExp(`import\\s+${name}\\s+from\\s+'\\.\\/([^']+)'`),
        );
        // A sub-router imported from elsewhere is out of this check's reach;
        // say so rather than pass quietly.
        expect(imported, `${parent} mounts ${name} but does not import it from ./`).toBeTruthy();
        const file = `${dir}/${imported![1]!}`;
        expect(
          [...everyListedFile],
          `${file} is mounted under ${prefix} but is not in MOUNTS — its routes are unchecked`,
        ).toContain(file);
      }
    }
  });
});

describe('the spec says the things a reader would otherwise get wrong', () => {
  it('documents tenant creation as the 405 it really is, and as no server error', () => {
    const post = spec.paths?.['/api/tenants']?.post as { responses?: Record<string, unknown> };
    expect(Object.keys(post?.responses ?? {}).sort()).toEqual(['401', '405']);
  });

  it('documents a report where none is set up as a 404, an answer about the service, not a 5xx', () => {
    const ops: Array<[string, 'get' | 'post']> = [
      ['/api/problem-reports/preview', 'get'],
      ['/api/problem-reports', 'post'],
      ['/api/grant/{link}/report', 'post'],
      ['/api/view/{link}/report', 'post'],
    ];
    for (const [path, method] of ops) {
      const op = spec.paths?.[path]?.[method] as { responses?: Record<string, { description?: string }> };
      const responses = op?.responses ?? {};
      const at = `${method.toUpperCase()} ${path}`;
      expect(Object.keys(responses), at).toContain('404');
      // A 503 stays only for what is down for a while (a link that could not
      // be checked just now), never for what this service does not have.
      expect(responses['503']?.description ?? '', at).not.toMatch(/set up/);
    }
  });

  it('keeps applying a deletion behind a refusal path', () => {
    const apply = spec.paths?.['/api/migrations/{mappingId}/deletions/{hash}/apply']?.post as {
      responses?: Record<string, unknown>;
    };
    expect(Object.keys(apply?.responses ?? {})).toEqual(expect.arrayContaining(['202', '403']));
  });

  it('marks every stored secret write-only', () => {
    // Reads the components the create body $refs, rather than the refs themselves.
    const components = (spec as { components?: { schemas?: Record<string, unknown> } }).components;
    const { SourceConfig, TargetConfig } = components?.schemas ?? {};
    const schema = JSON.stringify([SourceConfig, TargetConfig]);
    // A generated client must not be told it will get these back; the API
    // masks them on every read.
    expect(schema).toContain('"writeOnly":true');
    for (const secret of ['password', 'clientSecret']) {
      expect(schema, `${secret} must be writeOnly`).toMatch(
        new RegExp(`"${secret}":\\{[^}]*"writeOnly":true`),
      );
    }
  });

  /**
   * A body that is described as *some object* is refused at the door, whoever makes it from the description: the scan of the running API
   * asked five doors for nothing but their refusals, and somebody who wrote a program had to guess (workplan 0178 T7, 2027-01-02).
   */
  it('says what each body holds', () => {
    const guessed: string[] = [];
    for (const [path, item] of Object.entries(spec.paths ?? {})) {
      for (const [method, op] of Object.entries(item ?? {})) {
        const body = (op as { requestBody?: { content?: Record<string, { schema?: Record<string, unknown> }> } }).requestBody;
        for (const { schema } of Object.values(body?.content ?? {})) {
          if (schema && !['$ref', 'properties', 'oneOf', 'anyOf', 'allOf'].some((word) => word in schema)) guessed.push(`${method.toUpperCase()} ${path}`);
        }
      }
    }
    expect(guessed).toEqual([]);
  });

  /**
   * The body of a new migration had its data types and its schedule beside the accounts. The door reads them under `syncConfig` and passes
   * over what it does not know, so whoever went by the description had their mail copied and nothing else. It named no `sourceType` either,
   * without which there is no migration at all.
   */
  it('names nothing in the body of a migration that the door does not read, and every kind that it takes', () => {
    const schemas = (spec as { components: { schemas: Record<string, { properties?: Record<string, { properties?: object }>; enum?: string[]; required?: string[] }> } }).components.schemas;
    const fieldsOf = (name: string) => Object.keys(schemas[name]!.properties!);
    const shape = CreateMappingBase.shape;
    for (const name of ['CreateMappingRequest', 'UpdateMappingRequest']) {
      expect(Object.keys(shape), name).toEqual(expect.arrayContaining(fieldsOf(name)));
    }
    expect(Object.keys(shape.sourceConfig.shape)).toEqual(expect.arrayContaining(fieldsOf('SourceConfig')));
    expect(Object.keys(shape.targetConfig.shape)).toEqual(expect.arrayContaining(fieldsOf('TargetConfig')));
    const sync = Object.keys(schemas.CreateMappingRequest!.properties!.syncConfig!.properties!);
    expect(sync).toEqual(['domains', 'schedule']);
    expect(Object.keys(shape.syncConfig.unwrap().shape)).toEqual(expect.arrayContaining(sync));
    // What it cannot do without is said to be so.
    const needed = Object.entries(shape).filter(([, field]) => !(field as { isOptional(): boolean }).isOptional()).map(([name]) => name);
    expect([...schemas.CreateMappingRequest!.required!].sort()).toEqual(needed.sort());
    expect(schemas.SourceKind!.enum).toEqual(shape.sourceType.options);
    expect(schemas.TargetKind!.enum).toEqual(shape.targetType.options);
  });

  it('names every field that the form of an account has, and its secrets as secrets', () => {
    const schemas = (spec as { components: { schemas: Record<string, { properties?: Record<string, { writeOnly?: boolean }> }> } }).components.schemas;
    const asked = [
      ...CreateMappingBase.shape.sourceType.options.flatMap((kind) => credentialFieldsFor('source', kind)),
      ...CreateMappingBase.shape.targetType.options.flatMap((kind) => credentialFieldsFor('target', kind)),
    ];
    const described = schemas.AccountValues!.properties!;
    expect(Object.keys(described).sort()).toEqual([...new Set(asked.map((field) => field.key))].sort());
    expect(Object.keys(described).filter((key) => described[key]!.writeOnly)).toEqual(
      Object.keys(described).filter((key) => asked.some((field) => field.key === key && field.secret === true)),
    );
  });

  it('offers no way to leave a server’s certificate unchecked, because no door takes one (2026-12-24)', () => {
    // `tlsVerify` is a mapping file's, for a development server (ADR-0037
    // decision 5). The description offered it to every caller, and the doors
    // that store an account, all on these two shapes, dropped it in silence.
    const { sourceConfig, targetConfig } = CreateMappingBase.shape;
    const typed = { host: 'imap.example.test', username: 'jan@example.test', password: 'typed', tlsVerify: false };
    expect(sourceConfig.parse(typed)).not.toHaveProperty('tlsVerify');
    expect(targetConfig.parse(typed)).not.toHaveProperty('tlsVerify');
    expect(sourceConfig.partial().parse(typed)).not.toHaveProperty('tlsVerify');
    expect(read('docs/openapi.yaml').includes('tlsVerify'), 'the description names it').toBe(false);
  });
});

/**
 * The consent doors a wizard starts from, and where each one's refusals come
 * from: `error: <name>.error` in a handler passes on another module's refusal,
 * and `passedOn` says which module that is, so its codes are read too. A
 * member's own doors also ask whose sign-in it is for, and the function they
 * call answers a refusal itself (`WHOSE_SIGN_IN`, 2026-12-23).
 */
interface ConsentDoor {
  readonly path: string;
  readonly provider: string;
  readonly handler: string;
  /** What `domains` may carry, for a door that takes the account ask. */
  readonly domains?: ReadonlyArray<string>;
  readonly passedOn: Readonly<Record<string, string>>;
}

/** What asks whose sign-in a member's own consent is for, and where it answers a refusal. */
const WHOSE_SIGN_IN = { call: 'ownAccountFor(res, ', file: 'src/routes/migrations/own-sign-in.ts' } as const;

const CONSENT_DOORS: ReadonlyArray<ConsentDoor> = [
  {
    path: '/api/migrations/google/authorize',
    provider: 'google',
    handler: 'src/routes/migrations/google-oauth-routes.ts',
    domains: GOOGLE_ACCOUNT_CONSENT_DOMAINS,
    passedOn: {
      client: '../../packages/shared/src/google-deployment-client.ts',
      consent: 'src/routes/migrations/google-account-consent.ts',
    },
  },
  {
    path: '/api/migrations/microsoft/authorize',
    provider: 'microsoft',
    handler: 'src/routes/migrations/microsoft-oauth-routes.ts',
    domains: MICROSOFT_CONSENT_DOMAINS,
    passedOn: { client: '../../packages/shared/src/microsoft-deployment-client.ts' },
  },
  {
    // Files only, so no `domains`: the server puts the read scopes on the URL
    // itself, the same for every ask (workplan 0140 T7 (b)).
    path: '/api/migrations/dropbox/authorize',
    provider: 'dropbox',
    handler: 'src/routes/migrations/dropbox-oauth-routes.ts',
    passedOn: { client: '../../packages/shared/src/dropbox-deployment-client.ts' },
  },
  {
    // Files only, on a stored Cirrux account, with the deployment's public
    // client or none (workplan 0160 T5): no pair, no `domains`.
    path: '/api/migrations/cirrux/authorize',
    provider: 'cirrux',
    handler: 'src/routes/migrations/cirrux-oauth-routes.ts',
    passedOn: {},
  },
];

interface DocumentedPost {
  requestBody?: {
    content?: Record<
      string,
      { schema?: { required?: string[]; properties?: Record<string, { items?: { enum?: string[] } }> } }
    >;
  };
  responses?: Record<string, { description?: string }>;
}

const documentedPost = (path: string) => spec.paths?.[path]?.post as DocumentedPost | undefined;
const documentedBody = (path: string) =>
  documentedPost(path)?.requestBody?.content?.['application/json']?.schema;

/** Every refusal code a door answers with: its handler's own, and those it passes on. */
function refusalsOf(door: ConsentDoor): { codes: string[]; passedOn: string[] } {
  const src = read(door.handler);
  const start = src.indexOf(`router.post('/${door.provider}/authorize'`);
  const end = src.indexOf(`router.get('/${door.provider}/callback'`);
  expect(start, `${door.handler} should serve the authorize route`).toBeGreaterThan(-1);
  expect(end, `${door.handler} should serve the callback after it`).toBeGreaterThan(start);
  const handler = src.slice(start, end);
  const literal = (text: string) => [...text.matchAll(/error: '([a-z_]+)'/g)].map((m) => m[1]!);
  // Its 400s only: the saved account it cannot find is a 404, and said there.
  const answered400 = (text: string) =>
    [...text.matchAll(/writeRefusal\(res, 400, \{ error: '([a-z_]+)'/g)].map((m) => m[1]!);
  const codes = [
    ...literal(handler),
    ...Object.values(door.passedOn).flatMap((file) => literal(read(file))),
    ...(handler.includes(WHOSE_SIGN_IN.call) ? answered400(read(WHOSE_SIGN_IN.file)) : []),
  ];
  return {
    codes: [...new Set(codes)].sort(),
    passedOn: [...handler.matchAll(/error: (\w+)\.error/g)].map((m) => m[1]!).sort(),
  };
}

describe('each consent door documents what its route does', () => {
  // Both routes were right and both specs were behind. Microsoft's `domains`
  // enum stayed at four when To Do's scope row arrived; Google's body went on
  // requiring a client pair after ADR-0041 made the deployment's own client
  // the fallback, and its refusals stopped at the ones it had before that. So
  // each fact below is read from the code, not from a second list kept here.
  for (const door of CONSENT_DOORS) {
    describe(door.path, () => {
      const { domains } = door;
      if (domains) {
        it('offers every face its route accepts, and no other', () => {
          const documented = documentedBody(door.path)?.properties?.domains?.items?.enum;
          expect([...(documented ?? [])].sort()).toEqual([...domains].sort());
        });
      }

      it("requires no client pair: with none sent, the deployment's own client serves", () => {
        const body = documentedBody(door.path);
        expect(body, 'the request body schema should be found').toBeDefined();
        expect(body?.required ?? []).not.toContain('clientId');
        expect(body?.required ?? []).not.toContain('clientSecret');
      });

      it('names exactly the refusals the route answers with', () => {
        const { codes, passedOn } = refusalsOf(door);
        // A refusal passed on from a module the table does not name would keep
        // that module's codes out of the comparison below.
        expect(passedOn, 'each passed-on refusal needs its module in CONSENT_DOORS').toEqual(
          Object.keys(door.passedOn).sort(),
        );
        expect(codes.length, 'the extractor should find the refusals').toBeGreaterThanOrEqual(5);
        const said = documentedPost(door.path)?.responses?.['400']?.description ?? '';
        const documented = [...new Set([...said.matchAll(/`([a-z_]+)`/g)].map((m) => m[1]!))].sort();
        expect(documented).toEqual(codes);
      });
    });
  }
});

/**
 * THE LINK PAGES' WIRE, AS IT IS SINCE WORKPLAN 0145 T6.
 *
 * T6 changed three things a generated client reads and left the spec behind:
 * the grant page's subject names data types (`domains`) where it sent an
 * English sentence (`reads`); four authorize routes read a `locale` from the
 * body, which none of them documented; and every refusal a link holder reads
 * carries its Dutch half beside the English one. The paths check above stayed
 * green through all three, because it reads paths and methods only.
 */
describe('the link pages’ wire (0145 T6)', () => {
  interface Documented {
    requestBody?: { content?: Record<string, { schema?: { properties?: Record<string, unknown> } }> };
    responses?: Record<
      string,
      {
        description?: string;
        content?: Record<string, { schema?: { properties?: Record<string, { items?: { enum?: string[] } }> } }>;
      }
    >;
  }
  const op = (path: string, method: 'get' | 'post') => spec.paths?.[path]?.[method] as Documented | undefined;

  it('the grant page’s subject names the data types, not a sentence', () => {
    // Two shapes since a person's link (0153 T5 (b)): a migration's page, and
    // a person's, per account (`PersonGrantPage`). Both name the data types.
    type Props = Record<string, { items?: { enum?: string[]; properties?: Record<string, { items?: { enum?: string[] } }> } }>;
    const schema = op('/api/grant/{link}', 'get')?.responses?.['200']?.content?.['application/json']?.schema as
      | { anyOf?: Array<{ properties?: Props; $ref?: string }> }
      | undefined;
    const subject = schema?.anyOf?.find((alt) => alt.properties && 'from' in alt.properties)?.properties;
    expect(subject, 'the subject schema should be found').toBeDefined();
    expect(subject).not.toHaveProperty('reads');
    expect([...(subject?.domains?.items?.enum ?? [])].sort()).toEqual([...DISCOVERY_DOMAINS].sort());

    expect(schema?.anyOf?.some((alt) => alt.$ref === '#/components/schemas/PersonGrantPage')).toBe(true);
    const person = (spec.components as { schemas?: Record<string, { properties?: Props }> } | undefined)?.schemas
      ?.PersonGrantPage?.properties;
    const account = person?.accounts?.items?.properties;
    expect(account, "the person's page names each account").toBeDefined();
    expect(account).not.toHaveProperty('reads');
    expect([...(account?.domains?.items?.enum ?? [])].sort()).toEqual([...DISCOVERY_DOMAINS].sort());
  });

  // Each route that reads the page's language off the body, found by the
  // line that reads it, so a fifth cannot arrive undocumented.
  const LANGUAGE_DOORS = [
    { path: '/api/grant/{link}/{provider}/authorize', handler: 'src/routes/grant.ts' },
    { path: '/api/migrations/google/authorize', handler: 'src/routes/migrations/google-oauth-routes.ts' },
    { path: '/api/migrations/dropbox/authorize', handler: 'src/routes/migrations/dropbox-oauth-routes.ts' },
    { path: '/api/migrations/microsoft/authorize', handler: 'src/routes/migrations/microsoft-oauth-routes.ts' },
    { path: '/api/migrations/cirrux/authorize', handler: 'src/routes/migrations/cirrux-oauth-routes.ts' },
  ] as const;
  const READS_LOCALE = /localeOf\(\(req\.body as \{ locale\?: unknown \} \| undefined\)\?\.locale\)/;

  it('finds every route that reads the language off the body', () => {
    const readers = [
      'src/routes/grant.ts',
      ...MOUNTS.flatMap((m) => m.files).filter((f) => f.startsWith('src/routes/migrations/')),
    ].filter((f, i, all) => all.indexOf(f) === i && READS_LOCALE.test(read(f)));
    expect(readers.sort()).toEqual(LANGUAGE_DOORS.map((d) => d.handler).sort());
  });

  for (const door of LANGUAGE_DOORS) {
    it(`${door.path} documents the language it records`, () => {
      expect(read(door.handler)).toMatch(READS_LOCALE);
      const locale = op(door.path, 'post')?.requestBody?.content?.['application/json']?.schema?.properties
        ?.locale as { enum?: string[] } | undefined;
      expect(locale, `${door.path} should document \`locale\` in its body`).toBeDefined();
      expect([...(locale?.enum ?? [])].sort()).toEqual(['en', 'nl']);
    });
  }

  // Which Dutch half each link refusal carries: `messageNl`, the link check's
  // own answers and a migration's alike since workplan 0182 T3.
  const PAIRED: ReadonlyArray<{ path: string; method: 'get' | 'post'; status: string; half: string }> = [
    { path: '/api/grant/{link}', method: 'get', status: '401', half: 'messageNl' },
    { path: '/api/grant/{link}', method: 'get', status: '409', half: 'messageNl' },
    { path: '/api/grant/{link}', method: 'get', status: '503', half: 'messageNl' },
    { path: '/api/grant/{link}/{provider}/authorize', method: 'post', status: '401', half: 'messageNl' },
    { path: '/api/grant/{link}/{provider}/authorize', method: 'post', status: '409', half: 'messageNl' },
    { path: '/api/grant/{link}/{provider}/authorize', method: 'post', status: '503', half: 'messageNl' },
    { path: '/api/view/{link}', method: 'get', status: '401', half: 'messageNl' },
    { path: '/api/view/{link}', method: 'get', status: '409', half: 'messageNl' },
    { path: '/api/view/{link}', method: 'get', status: '503', half: 'messageNl' },
    // Not a link's: a share the new system refused, said in our words (0136 T3),
    // in the one shape since 0182 T3.
    { path: '/api/migrations/{mappingId}/sharing/{grantId}/decision', method: 'post', status: '409', half: 'messageNl' },
    // Not a refusal: what answering a decision did, in both languages (0159 §6 item 12).
    { path: '/api/decisions/{decisionId}/resolve', method: 'post', status: '200', half: 'effectNl' },
    { path: '/api/decisions/{decisionId}/dismiss', method: 'post', status: '200', half: 'effectNl' },
    // And what a decision on the item queues did (0159 §6 item 18).
    { path: '/api/migrations/{mappingId}/deletions/{hash}/keep', method: 'post', status: '200', half: 'effectNl' },
    { path: '/api/migrations/{mappingId}/moves/{hash}/keep', method: 'post', status: '200', half: 'effectNl' },
    { path: '/api/migrations/{mappingId}/failures/{hash}/{action}', method: 'post', status: '200', half: 'effectNl' },
    { path: '/api/migrations/{mappingId}/failures', method: 'post', status: '200', half: 'effectNl' },
    // Many left as they are with one press (0164 T6).
    { path: '/api/migrations/{mappingId}/deletions', method: 'post', status: '200', half: 'effectNl' },
    { path: '/api/migrations/{mappingId}/moves', method: 'post', status: '200', half: 'effectNl' },
  ];
  it.each(PAIRED)('$method $path $status says it carries $half', ({ path, method, status, half }) => {
    expect(op(path, method)?.responses?.[status]?.description ?? '').toContain(half);
  });

  // The pair's schema says which language each half is in. An unquoted comma
  // in a YAML flow mapping ends the scalar, so "…did, in English." once parsed
  // as "…did" plus a stray key: the one fact the field documents, lost.
  it.each(['DecisionClosed', 'QueueDecisionAccepted', 'GroupDecisionAccepted', 'ManyKeptAccepted'])(
    '%s’s schema names the language of each half, and requires both',
    (name) => {
      type Field = Record<string, unknown> & { description?: string };
      const schema = (
        spec.components as
          | { schemas?: Record<string, { properties?: Record<string, Field>; required?: string[] }> }
          | undefined
      )?.schemas?.[name];
      const fields = schema?.properties;
      expect(fields?.effect?.description ?? '').toContain('in English');
      expect(fields?.effectNl?.description ?? '').toContain('in Dutch');
      for (const half of ['effect', 'effectNl']) {
        expect(Object.keys(fields?.[half] ?? {}).sort(), `${half} should hold only its type and description`).toEqual([
          'description',
          'type',
        ]);
        expect(schema?.required ?? [], `${name} requires ${half}`).toContain(half);
      }
    },
  );
});

describe('the password card’s server, as the route and the page both read it (0174 §5.3, D3)', () => {
  type Obj = { properties?: Record<string, Obj>; items?: Obj; type?: string };
  const schemas = (spec as { components?: { schemas?: Record<string, Obj> } }).components?.schemas;
  const person = schemas?.PersonGrantPage;

  it('names D3’s two facts as T3 computes them, and not the names the page once read', () => {
    const server = person?.properties?.accounts?.items?.properties?.server;
    expect(Object.keys(server?.properties ?? {}).sort()).toEqual(['domains', 'hosts', 'notTheAddressMail', 'published']);
    expect(server?.properties?.notTheAddressMail?.type).toBe('array');
  });
});

describe('the answers the whole API gives before any door, on every door they reach (0178)', () => {
  // The running API's scan (workplan 0178) reads every answer against this
  // description. The API refuses some requests before any door: a body it
  // cannot read and a text with a NUL character (`unreadable-body.ts`), an id
  // that is no UUID (`an-id-that-is-no-uuid.ts`), another organisation's id
  // (`requireTenantMatch`). Each door's description names them, in a shape that
  // lets them through, so the scan's conformance checks flag only a real
  // mismatch. The fuzzer reaches a different door each night; these hold all.
  type Schema = {
    $ref?: string;
    anyOf?: Schema[];
    required?: string[];
    properties?: Record<string, Schema & { enum?: unknown[] }>;
  };
  type Resp = { $ref?: string; content?: Record<string, { schema?: Schema }> };
  type Param = { $ref?: string; in?: string; name?: string };
  type Op = { requestBody?: unknown; parameters?: Param[]; responses?: Record<string, Resp> };
  const doc = spec as unknown as {
    paths: Record<string, Record<string, unknown> & { parameters?: Param[] }>;
    components: { parameters?: Record<string, Param>; schemas: Record<string, Schema> };
  };
  const ERROR = '#/components/schemas/Error';
  /** A code, as the writer holds one (`write-refusal.ts`, 0182 D2). */
  const CODE = '^[a-z][a-z0-9_]*$';
  const REFUSAL = '#/components/schemas/Refusal';
  const SHARED = ['BadRequest', 'Unauthorized', 'Forbidden', 'NotFound'].map((n) => `#/components/responses/${n}`);
  const byId = new Set<string>(UUID_PATH_PARAMS);
  const param = (p: Param): Param => (p.$ref ? (doc.components.parameters?.[p.$ref.split('/').pop() ?? ''] ?? p) : p);
  const operations = () =>
    specOperations().map(({ method, path }) => {
      const item = doc.paths[path] ?? {};
      const op = (item[method] ?? {}) as Op;
      const params = [...(item.parameters ?? []), ...(op.parameters ?? [])].map(param);
      const namesARow = [...path.matchAll(/\{([^}]+)\}/g)].some((m) => byId.has(m[1] ?? ''));
      return { at: `${method.toUpperCase()} ${path}`, path, op, params, namesARow };
    });
  const codes = (op: Op) => Object.keys(op.responses ?? {});
  // A response lets the API-wide refusal through when it describes no body,
  // is one of the shared refusals, or its schema is `Error` or `Refusal`, or
  // has `Error` among its `anyOf`.
  const letsTheApiWideThrough = (r: Resp | undefined): boolean => {
    if (!r) return true;
    if (r.$ref) return SHARED.includes(r.$ref);
    const s = r.content?.['application/json']?.schema;
    if (!s) return true;
    if (s.$ref === ERROR || s.$ref === REFUSAL) return true;
    return (s.anyOf ?? []).some((x) => x.$ref === ERROR);
  };

  it('names the shape of every refusal as it is: `error`, a code, and `message`, with `messageNl` and `details` (0182 T5)', () => {
    const e = (doc.components.schemas.Error ?? {}) as Schema & { additionalProperties?: unknown; properties?: Record<string, { pattern?: string }> };
    expect(e.required).toEqual(['error', 'message']);
    expect(e.properties?.error?.pattern).toBe(CODE);
    expect(Object.keys(e.properties ?? {}).sort()).toEqual(['details', 'error', 'message', 'messageNl']);
    // One sentence field, not four ways to say why (`reason`, `hint` were two).
    expect(e.anyOf).toBeUndefined();
    // A door's own fields stand beside them.
    expect(e.additionalProperties).not.toBe(false);
  });

  /**
   * EVERY REFUSAL THE DESCRIPTION NAMES, IN THE ONE SHAPE (workplan 0182 T5):
   * each schema an answer from 400 up describes, through `$ref`, `oneOf`,
   * `anyOf` and `allOf`, requires `error`, a code (its pattern, or an enum
   * or a const of codes), and `message`, and describes no `reason`,
   * `reasonNl` or `hint` beside them, which no refusal answers any more. A
   * door's own fields stay, inside which a `reason` is the door's own (the
   * refused fields of a revision). The consents' callback pages answer HTML,
   * and an answer that describes no body describes no shape.
   */
  it('holds every refusal schema to the pair: a code in `error`, the sentence in `message`, and no old field', () => {
    type Node = Schema & {
      allOf?: Node[];
      oneOf?: Node[];
      anyOf?: Node[];
      properties?: Record<string, Node & { pattern?: string; enum?: unknown[]; const?: unknown }>;
    };
    const resolve = (ref: string): Node =>
      ref.replace(/^#\//, '').split('/').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], doc) as Node;
    const isCode = (v: unknown) => typeof v === 'string' && new RegExp(CODE).test(v);
    const wrong = new Set<string>();
    const walk = (node: Node | undefined, at: string, seen: Set<string>): void => {
      if (!node) return;
      if (node.$ref) {
        if (seen.has(node.$ref)) return;
        return walk(resolve(node.$ref), `${at} -> ${node.$ref.split('/').pop()}`, new Set([...seen, node.$ref]));
      }
      for (const branch of [...(node.allOf ?? []), ...(node.oneOf ?? []), ...(node.anyOf ?? [])]) walk(branch, at, seen);
      const props = node.properties;
      if (!props) return;
      for (const old of ['reason', 'reasonNl', 'hint']) if (old in props) wrong.add(`${at}: describes ${old}`);
      const error = props.error;
      if (!error) return;
      const coded =
        error.pattern === CODE || (Array.isArray(error.enum) && error.enum.every(isCode)) || isCode(error.const);
      if (!coded) wrong.add(`${at}: error is not held to a code`);
      for (const field of ['error', 'message']) if (!(node.required ?? []).includes(field)) wrong.add(`${at}: ${field} not required`);
    };
    let refusals = 0;
    for (const { at, op } of operations()) {
      for (const [status, r] of Object.entries(op.responses ?? {})) {
        if (!/^[45]/.test(status)) continue;
        const resp = (r.$ref ? resolve(r.$ref) : r) as Resp;
        const schema = resp.content?.['application/json']?.schema;
        if (!schema) continue;
        refusals += 1;
        walk(schema, `${at} ${status}`, new Set());
      }
    }
    expect(refusals).toBeGreaterThan(300);
    expect([...wrong]).toEqual([]);
  });

  it('every door that takes a body names its 400: a body the API cannot read is refused before any door', () => {
    expect(operations().filter(({ op }) => op.requestBody && !codes(op).includes('400')).map(({ at }) => at)).toEqual([]);
  });

  it('every door that takes a query names its 400: a text with a NUL character is refused before any door', () => {
    const missing = operations().filter(({ op, params }) => params.some((p) => p.in === 'query') && !codes(op).includes('400'));
    expect(missing.map(({ at }) => at)).toEqual([]);
  });

  it('every door that names a row by its id names its 404: an id that is no UUID names nothing', () => {
    expect(operations().filter(({ op, namesARow }) => namesARow && !codes(op).includes('404')).map(({ at }) => at)).toEqual([]);
  });

  it("every door of one organisation names its 403, for another organisation's id", () => {
    const missing = operations().filter(({ op, path }) => path.startsWith('/api/tenants/{tenantId}') && !codes(op).includes('403'));
    expect(missing.map(({ at }) => at)).toEqual([]);
  });

  it("a door's own refusal lets the API-wide one through, where the API refuses first", () => {
    const narrow: string[] = [];
    for (const { at, op, namesARow } of operations()) {
      if (!letsTheApiWideThrough(op.responses?.['400'])) narrow.push(`${at} 400`);
      if (namesARow && !letsTheApiWideThrough(op.responses?.['404'])) narrow.push(`${at} 404`);
    }
    expect(narrow).toEqual([]);
  });

  it('names the receipt of a removal nobody asked for: `none`, with no time', () => {
    const r = doc.components.schemas.DeletionReceipt ?? {};
    expect(r.properties?.state?.enum).toContain('none');
    expect(r.required).toEqual(['state']);
    expect(read('src/routes/migrations/operating-routes.ts')).toContain("{ state: 'none' }");
  });

  it('names dismissing a decision that is answered already as its 409', () => {
    expect(codes((doc.paths['/api/decisions/{decisionId}/dismiss']?.post ?? {}) as Op)).toContain('409');
  });
});
