#!/usr/bin/env node
// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE PROBE FROM OUTSIDE (workplan 0132 T3 (c)).
 *
 * 0132 D2 says the reference machine's ports cannot be reached from outside
 * the private network and the mesh; D4 puts testers on the internet, so live's
 * production names, and the site's, must answer there, and nothing else may.
 * The exposure check (`deploy/compose/exposure-check.sh`) reads what Docker
 * publishes, on the machine. This asks from where a stranger stands: a
 * GitHub-hosted runner, on the internet and on neither the mesh nor the
 * private network. `.github/workflows/exposure-probe.yml` runs it, by dispatch
 * only (0132 open question 6).
 *
 * WHAT IT TRIES. It resolves the production names (`app.ownpace.eu`,
 * `id.ownpace.eu`, `status.ownpace.eu`) and the OTA names
 * (`app.ota.ownpace.eu`, `id.ota.ownpace.eu`, `www.ota.ownpace.eu`), and tries
 * every port either stack publishes, the site's and the demo's two, on every
 * address those names resolve to, and on the machine's own address when the
 * repository secret `EXPOSURE_PROBE_HOST` holds it. The list is derived from
 * the files (`exposure-probe-ports.mjs`), plus live's own `*_PORT` values from
 * the repository variable `EXPOSURE_PROBE_LIVE_PORTS`, which it will not run
 * without.
 *
 * WHEN IT PASSES. 443 on each production name answers over TLS, with a
 * certificate for the name. The discovery document at
 * `https://id.ownpace.eu/.well-known/openid-configuration` names
 * `https://id.ownpace.eu` as its issuer, so the production names reach live and
 * not the OTA stack. The form that founds an organisation there answers 404
 * (below). The app's page carries the headers its template states (below).
 * And no tried port answers (a TCP connection is accepted) on any of those
 * addresses. An address this runner cannot reach (a GitHub-hosted runner has
 * no IPv6 route) is said to be NOT TRIED, never counted as closed.
 *
 * THE OTA NAMES (0132 open question 7, answered 2026-11-08: on the mesh only,
 * once testers are on the production names, which is from the first
 * invitation). `EXPOSURE_PROBE_OTA_NAMES` (the dispatch input `ota_names`) is
 * `report` by default, which records what answered without failing on it;
 * `mesh-only` requires none of the three to answer on 443 at all, so a name
 * that no longer resolves passes, and one that still leads to a front fails,
 * whatever that front answers; `internet` requires each to answer over TLS, as
 * they do today. `report` stays the default until the owner's step that takes
 * them off the internet is done (0132 open question 7 says what it takes);
 * from then on the probe is dispatched with `mesh-only`.
 *
 * THE PRODUCTION SITE, `www.ownpace.eu` (workplan 0139 T10), is live's only
 * once live's `.env` says `WWW_LIVE=true` and the name is routed to live's
 * front, which waits on the legal texts. Until then the name points
 * elsewhere (the apex's host, today), and that host is not the machine's. So
 * the probe tries no port on an address of it that is not live's front: an
 * address a production name, or `EXPOSURE_PROBE_HOST`, resolves to. It does
 * not ask 443 for the name unless every address of it is live's front, since
 * that would test the other host too. `EXPOSURE_PROBE_SITE_NAME` (the
 * dispatch input `site_name`) is `report` by default, which records what it
 * found without failing on it; `required`, once the site is switched on and
 * routed, requires the name to resolve to live's front alone and 443 to
 * answer over TLS.
 *
 * PORTS THE FRONT ANSWERS BY ITSELF (the owner, 2026-10-29). The front in
 * front of live can hold a port open that never reaches the machine. On
 * 2026-10-28 and 2026-10-29 TCP 5432 answered on both of live's front IPv4
 * addresses, and a 15-minute capture on the machine, across a probe run, saw
 * no connection to 5432 arrive from outside: only the containers' own. So the
 * repository variable `EXPOSURE_PROBE_FRONT_PORTS` lists such ports, and on an
 * address a production name resolves to, and only there, a listed port that
 * answers is a note, not a finding. It is never a blind spot: the probe then
 * sends that port PostgreSQL's SSLRequest, and an answer in PostgreSQL's
 * protocol (`S` or `N`) FAILS, since a database answering there is not the
 * front's, and so does a tripwire that could not ask. The machine's own
 * address (`EXPOSURE_PROBE_HOST`), and an address only the OTA names resolve
 * to, get no such list: there every answer still fails. An address the OTA
 * names share with a production name is a production name's. A listed port
 * that no longer answers is said, so the list can shrink. The variable is
 * optional; unset, every answer fails, as before.
 *
 * THE DASHBOARD'S CERTIFICATE, A SECOND TRIPWIRE (the owner, 2026-11-21).
 * That day five more ports answered on both front addresses, and a capture
 * on the machine's mesh interface across a probe run saw nothing arrive: the
 * front is NetBird's shared proxy, and holds them for someone else. The owner
 * listed them. Of this repository's services, the one a forward from the
 * front could reach and that is not public otherwise is the OTA stack's
 * Trigger.dev dashboard, through its TLS front (`trigger-tls`,
 * `deploy/compose/trigger-tls.Caddyfile`, with `TRIGGER_TLS_BIND`). That
 * front presents a certificate from Caddy's own local CA (`tls internal`),
 * for whatever address or name `TRIGGER_TLS_HOST` gives it. So the probe also
 * sends each listed port a TLS hello with no server name, as a browser does
 * to an address, and FAILS on a certificate whose issuer is Caddy's local CA
 * (`CADDY_LOCAL_CA`), and on a hello it could not send. The issuer is read
 * and never printed; a certificate from any other issuer, and a port that
 * finishes no TLS handshake, are notes. The hello names no server, so it
 * meets the dashboard behind a service that relays the port as it is; a
 * service that routes by a server name answers only the name it was given,
 * which the probe does not know, and NetBird's dashboard is where such a
 * service shows. Only PostgreSQL and Caddy's local CA trip the wires:
 * anything else answering on a listed port is a note, which is why a port
 * goes on the list only after the machine has shown that nothing arrives
 * (docs/managed-bring-up.md).
 *
 * ITS LOG NEVER NAMES AN ADDRESS. The run's log is public. Every address, and
 * the secret, is masked with `::add-mask::` before anything else is printed,
 * and nothing printed carries one: an address is named by the names that
 * resolve to it, the machine's own by the secret that holds it, and a failure
 * by its error CODE, never Node's message, which names the address it failed
 * on. `scripts/exposure-probe.unit.test.ts` holds both halves.
 *
 * NO NETBIRD SIGN-IN IN FRONT OF THE FOUR NAMES (workplan 0139, item 8; the
 * owner, 2026-09-28, *"Off everywhere at launch"*). NetBird's reverse proxy can
 * put a sign-in of its own in front of a name it serves: SSO, a password, a
 * PIN. The owner switches it off on `app.`, `id.`, `status.` and
 * `www.ownpace.eu` before the first invitation. So the probe asks each for the
 * page a visitor asks for first (`SIGN_IN_PAGES`), without following a
 * redirect, and passes a name only when it answers itself: a 2xx, or a
 * redirect that stays on the name. A redirect to another host is NetBird's
 * sign-in (SSO sends a visitor to its identity provider), a page that loads
 * NetBird's own assets (`/__netbird__/`) is NetBird's (its password and PIN
 * page answers 401), and so is a redirect on the same name into them; a
 * redirect with no Location points nowhere and is not the service; and
 * anything else that is not the service fails too:
 * netbirdio/netbird at 002755c4, proxy/internal/auth/middleware.go,
 * `authenticateWithSchemes`. It is asked from here, off the mesh, because a
 * request that arrives over the tunnel from a peer of the account can pass
 * NetBird's SSO without a sign-in page (`forwardWithTunnelPeer`), so the
 * owner's own laptop on the mesh, or the machine, would not see it. A
 * redirect is named by its host, never its query (it carries a state and a
 * client), and never when the host is an address. `www.ownpace.eu` is asked
 * only on live's front, as above; not answering there fails only when
 * `site_name` is `required`, NetBird's sign-in fails either way.
 *
 * NOBODY CAN FOUND AN ORGANISATION AT LIVE'S SIGN-IN SERVICE (workplan 0135
 * T1, the ask 0132 T3 records). Zitadel serves `/ui/login/register/org` to
 * anybody who can load the sign-in page unless the instance restriction
 * `disallowPublicOrgRegistration` is set, and with it set the handler answers
 * a GET with 404. `setup-zitadel.sh` sets it and reads it back on every
 * bring-up, and the smoke asks the page on the OTA instance every night; the
 * smoke never runs on live (`deploy-live.sh` skips it), so nothing asked
 * live's page from outside after the owner's read of 2026-10-29. The probe
 * asks `ORG_REGISTRATION`, the issuer's page, once and without following a
 * redirect, and passes a 404 only. A 2xx is the form. A redirect is not the
 * refusal: it leads to the form elsewhere, a sign-in, or NetBird's own page,
 * and is named by its host, never its query. Any other status, and no answer
 * at all, fails as the discovery document's does: a page nobody could ask is
 * not known to be closed, and so does NetBird's own page, whatever its
 * status. No setting makes a finding here a note, as
 * `EXPOSURE_PROBE_FRONT_PORTS` does for a port the front holds by itself
 * (above): the page is the sign-in service's, and only its 404 refuses.
 *
 * WHAT A TESTER'S BROWSER GETS FROM THE APP (workplan 0158 T4). The app's
 * nginx states a policy and four headers on every page (0158 T1), and before
 * this nothing read them where a browser gets them: at live's https address,
 * through NetBird's proxy, which ends TLS. The probe reads the commit live's
 * web app was built from in its own `APP_VERSION`, reads
 * `apps/web/nginx.conf.template` at that commit (`io.template`: from this
 * checkout's git, fetched by its id when the checkout does not have it), and
 * holds the headers of `APP_PAGE` to what that template states with `ISSUER`
 * (`app-headers.mjs`): each once, with its value. So a change of the template
 * on main is not held against a live that runs an older one. A page that does
 * not answer 200, a commit that cannot be read, and a template that states no
 * policy or no HSTS each fail: a check nobody could make is not passed. A
 * finding names the header, never the value that arrived.
 *
 * Not yet: the forged `X-Forwarded-For` request (0132 T3 (d)), which needs
 * live standing.
 *
 * Usage:  EXPOSURE_PROBE_LIVE_PORTS='4123 4126' [EXPOSURE_PROBE_FRONT_PORTS=5432] node scripts/exposure-probe.mjs
 * Exit: 0 pass; 1 a finding; 2 the configuration, or the port list, is wrong.
 */

import { promises as dns } from 'node:dns';
import { Buffer } from 'node:buffer';
import { execFile } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { get as httpGet } from 'node:http';
import { get as httpsGet } from 'node:https';
import { connect as netConnect, isIP } from 'node:net';
import { dirname, resolve as resolvePath } from 'node:path';
import { connect as tlsConnect } from 'node:tls';
import { fileURLToPath } from 'node:url';
import { APP_TEMPLATE, expectedAppHeaders, headerFindings } from './app-headers.mjs';
import { readPorts } from './exposure-probe-ports.mjs';

export const PRODUCTION_NAMES = ['app.ownpace.eu', 'id.ownpace.eu', 'status.ownpace.eu'];
export const OTA_NAMES = ['app.ota.ownpace.eu', 'id.ota.ownpace.eu', 'www.ota.ownpace.eu'];
/** The production site (0139 T10): live's once switched on and routed, and only then. */
export const SITE_NAME = 'www.ownpace.eu';
export const SITE_MODES = ['report', 'required'];
export const ISSUER = 'https://id.ownpace.eu';
export const DISCOVERY = `${ISSUER}/.well-known/openid-configuration`;
/**
 * The form that founds an organisation, at live's issuer: Zitadel's login v1
 * path, which answers 404 once `disallowPublicOrgRegistration` holds (0135 T1).
 */
export const ORG_REGISTRATION = `${ISSUER}/ui/login/register/org`;
export const OTA_MODES = ['report', 'internet', 'mesh-only'];
/** The app's page as a browser asks it first, and the web app's own build stamp beside it (workplan 0158 T4). */
export const APP_PAGE = 'https://app.ownpace.eu/';
export const APP_VERSION = 'https://app.ownpace.eu/version.json';
export const TLS_PORT = 443;
/**
 * The page each of the four names answers a visitor first, and what answers
 * it when nothing stands in front (workplan 0139, item 8). The sign-in
 * service's is its discovery document, which the app's sign-in reads before
 * anything else.
 */
export const SIGN_IN_PAGES = [
  { name: 'app.ownpace.eu', path: '/', what: 'the app' },
  { name: 'id.ownpace.eu', path: '/.well-known/openid-configuration', what: 'the sign-in service' },
  { name: 'status.ownpace.eu', path: '/', what: 'the status page' },
  { name: SITE_NAME, path: '/', what: 'the website' },
];
/** Where NetBird's proxy serves the assets of its own pages (proxy/web/web.go, PathPrefix). */
export const NETBIRD_ASSETS = '/__netbird__/';

/**
 * PostgreSQL's SSLRequest (protocol 3, "SSL Session Encryption"): length 8,
 * code 80877103. A PostgreSQL server answers it with one byte, `S` or `N`,
 * before anything else; nothing is sent after it, and no credential ever.
 */
export const SSL_REQUEST = Buffer.from([0x00, 0x00, 0x00, 0x08, 0x04, 0xd2, 0x16, 0x2f]);

/**
 * The name Caddy's own local CA gives itself (`tls internal`): its root is
 * "Caddy Local Authority - <year> ECC Root", and the intermediate that signs a
 * site's certificate "Caddy Local Authority - ECC Intermediate" (caddy
 * v2.11.9, modules/caddypki/ca.go, the default names). The Trigger.dev
 * dashboard's TLS front presents such a certificate, read on 2026-11-21 from
 * main's own build and Caddyfile, for an address and for a name alike.
 */
export const CADDY_LOCAL_CA = 'Caddy Local Authority';

/**
 * Whether a certificate's issuer, by the common names it carries, is Caddy's
 * own local CA: on a port the front answers by itself, the dashboard's front
 * reached through a forward (2026-11-21). The names are read, never printed.
 */
export function fromCaddyLocalCa(issuer) {
  return issuer.some((name) => name.startsWith(CADDY_LOCAL_CA));
}

/** How the machine's own address is named in the log: by the secret that holds it. */
const HOST_LABEL = "the machine's own address (EXPOSURE_PROBE_HOST)";

/**
 * The probe's configuration from the environment the workflow hands it, or
 * the reasons it cannot run. No value from the environment is repeated.
 */
export function probeConfig(env, derivedPorts) {
  const errors = [];
  const live = (env.EXPOSURE_PROBE_LIVE_PORTS ?? '').trim();
  const livePorts = [];
  if (live === '') {
    errors.push(
      "EXPOSURE_PROBE_LIVE_PORTS is not set, so live's own ports (the *_PORT values in its .env, 0132 T1b) " +
        "would not be tried, and 'nothing else answers' would not cover live. Set the repository variable " +
        '(Settings, Secrets and variables, Actions, Variables) to those port numbers, separated by spaces or commas.',
    );
  } else {
    live
      .split(/[\s,]+/)
      .filter(Boolean)
      .forEach((token, i) => {
        const port = /^\d+$/.test(token) ? Number(token) : NaN;
        if (port >= 1 && port <= 65535) livePorts.push(port);
        else errors.push(`EXPOSURE_PROBE_LIVE_PORTS, entry ${i + 1}, is not one port number (1 to 65535).`);
      });
  }
  const frontPorts = [];
  (env.EXPOSURE_PROBE_FRONT_PORTS ?? '')
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .forEach((token, i) => {
      const port = /^\d+$/.test(token) ? Number(token) : NaN;
      if (!(port >= 1 && port <= 65535)) {
        errors.push(`EXPOSURE_PROBE_FRONT_PORTS, entry ${i + 1}, is not one port number (1 to 65535).`);
      } else if (port === TLS_PORT) {
        errors.push(
          `EXPOSURE_PROBE_FRONT_PORTS names ${TLS_PORT}, which is not a port the front holds by itself: ` +
            'it is the one port the production names must answer on, over TLS, and it is asked that way.',
        );
      } else frontPorts.push(port);
    });
  const otaMode = (env.EXPOSURE_PROBE_OTA_NAMES ?? '').trim() || 'report';
  if (!OTA_MODES.includes(otaMode)) {
    errors.push(`EXPOSURE_PROBE_OTA_NAMES must be one of ${OTA_MODES.join(', ')}.`);
  }
  const siteMode = (env.EXPOSURE_PROBE_SITE_NAME ?? '').trim() || 'report';
  if (!SITE_MODES.includes(siteMode)) {
    errors.push(`EXPOSURE_PROBE_SITE_NAME must be one of ${SITE_MODES.join(', ')}.`);
  }
  if (errors.length) return { errors };
  // A listed port is tried everywhere too: what the list says is checked, not taken on trust.
  const ports = [...new Set([...derivedPorts, ...livePorts, ...frontPorts])].sort((a, b) => a - b);
  return {
    config: {
      ports,
      frontPorts: [...new Set(frontPorts)].sort((a, b) => a - b),
      host: (env.EXPOSURE_PROBE_HOST ?? '').trim(),
      otaMode,
      siteMode,
    },
    errors: [],
  };
}

/** Run `fn` over `items`, at most `limit` at a time, keeping the order. */
async function inPool(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** A name, or several, and which of their addresses this is, never the address. */
function labelAddresses(groups) {
  const out = [];
  for (const { label, addresses } of groups) {
    addresses.forEach((address, i) => {
      const family = isIP(address) === 6 ? 'IPv6' : 'IPv4';
      const which = addresses.length > 1 ? `${family}, ${i + 1} of ${addresses.length}` : family;
      out.push({ address, label: `${label} (${which})` });
    });
  }
  return out;
}

/** One label of a name these print: letters, digits and hyphens. */
const NAME_LABEL = /^[a-z0-9-]+$/;
const NAME_LABEL_ANY_CASE = /^[a-z0-9-]+$/i;
/** The last label of a host these print: two or more letters. */
const TOP_LABEL = /^[a-z]{2,}$/i;

/*
 * The names below are split at their dots and each label is matched alone, so
 * the time taken is in proportion to the name (JS-04). Each accepts exactly
 * what its pattern did: `^https:\/\/(?:[a-z0-9-]+\.)+ownpace\.eu$` and
 * `^(?:[a-z0-9-]+\.)+[a-z]{2,}$` (case-insensitive), each matched against the
 * value as text.
 */

/** An issuer to print: only a name under ownpace.eu, which cannot be an address. */
export function shownIssuer(issuer) {
  const text = String(issuer);
  const labels = text.startsWith('https://') ? text.slice('https://'.length).split('.') : [];
  const underOurs =
    labels.length >= 3 && labels.at(-2) === 'ownpace' && labels.at(-1) === 'eu' && labels.every((label) => NAME_LABEL.test(label));
  return underOurs ? issuer : 'an issuer that is not an ownpace.eu name (not printed)';
}

/** A redirect's host to print: a name, never an address, and never the rest of the URL. */
export function shownHost(host) {
  const bare = host.replace(/^\[|\]$/g, '');
  if (isIP(bare)) return 'an address (not printed)';
  const labels = host.split('.');
  const top = labels.pop();
  const aName = labels.length >= 1 && TOP_LABEL.test(top) && labels.every((label) => NAME_LABEL_ANY_CASE.test(label));
  return aName ? host : 'a host (not printed)';
}

/**
 * What one of the four names answered, as a verdict: `itself`, `signin`
 * (NetBird's sign-in, or its page), `silent` (no answer at all) or `other`,
 * with the words for the log. `page` is `SIGN_IN_PAGES`'s entry.
 */
export function signInVerdict(page, answer) {
  const why = answer.why;
  if (answer.status === undefined) return { kind: 'silent', words: `does not answer (${why ?? 'no reason'})` };
  const status = answer.status;
  const own = `workplan 0139, item 8: switch NetBird's sign-in off for ${page.name}`;
  if (answer.netbird) {
    return {
      kind: 'signin',
      words: `${status}, NetBird's own page (it loads ${NETBIRD_ASSETS}), not ${page.what}: its sign-in (a password or a PIN), or its error page (${own})`,
    };
  }
  if (status >= 300 && status < 400) {
    // A redirect that points nowhere is not the service answering: resolved
    // against the page asked for, it would look like one that stays.
    if (answer.location === undefined || answer.location.trim() === '') {
      return { kind: 'other', words: `${status} with no Location, not ${page.what}` };
    }
    let target;
    try {
      target = new URL(answer.location, `https://${page.name}${page.path}`);
    } catch {
      target = undefined;
    }
    if (target && target.hostname === page.name) {
      if (!target.pathname.startsWith(NETBIRD_ASSETS)) {
        return { kind: 'itself', words: `${page.what} answers itself (${status} on the same name)` };
      }
      return {
        kind: 'signin',
        words: `${status} on the same name into ${NETBIRD_ASSETS}, NetBird's own page, not ${page.what}: its sign-in, or its error page (${own})`,
      };
    }
    const where = target ? shownHost(target.hostname) : 'a Location that is not a URL';
    return {
      kind: 'signin',
      words: `${status} to another host, ${where}, not ${page.what}: NetBird's sign-in (SSO) sends a visitor to its identity provider this way (${own})`,
    };
  }
  if (status >= 200 && status < 300) return { kind: 'itself', words: `${page.what} answers itself (${status})` };
  if (status === 401 || status === 403) {
    return { kind: 'other', words: `${status}, a sign-in or access page, not ${page.what}` };
  }
  return { kind: 'other', words: `${status}, not ${page.what}` };
}

/**
 * What the form that founds an organisation answered, as a verdict: `closed`
 * for a 404 and nothing else, `open` otherwise, with the words for the log.
 * A redirect is named by its host, never its query (it can carry a request's
 * id), and never when the host is an address.
 */
export function orgRegistrationVerdict(answer) {
  const rule = 'workplan 0135 T1';
  const fix = `${rule}: read disallowPublicOrgRegistration back on live's instance, and set it, with 0135 §4, T0 step 1`;
  if (answer.status === undefined) {
    return {
      kind: 'open',
      words: `does not answer (${answer.why ?? 'no reason'}), so the form that founds an organisation is not known to be closed (${rule})`,
    };
  }
  const status = answer.status;
  if (answer.netbird) {
    return {
      kind: 'open',
      words: `answers ${status}, NetBird's own page (it loads ${NETBIRD_ASSETS}), not the sign-in service's 404 (${rule}; workplan 0139, item 8)`,
    };
  }
  if (status === 404) return { kind: 'closed', words: `answers 404: the form that founds an organisation is not served (${rule})` };
  if (status >= 200 && status < 300) {
    return { kind: 'open', words: `answers ${status}, not 404: the form that founds an organisation is served, and anybody can found one (${fix})` };
  }
  if (status >= 300 && status < 400) {
    if (answer.location === undefined || answer.location.trim() === '') {
      return { kind: 'open', words: `answers ${status} with no Location, not 404, so the form is not known to be closed (${rule})` };
    }
    let where;
    try {
      where = shownHost(new URL(answer.location, ORG_REGISTRATION).hostname);
    } catch {
      where = 'a Location that is not a URL';
    }
    return {
      kind: 'open',
      words: `answers ${status}, a redirect to ${where}, not 404: not the refusal, and the form may be where it leads (${fix})`,
    };
  }
  return { kind: 'open', words: `answers ${status}, not 404, so the form that founds an organisation is not known to be closed (${rule})` };
}

/**
 * The probe. `io` is the network and the log: `resolve`, `connect`, `tls`,
 * `issuer`, `page` and `print`. Returns the exit code.
 */
export async function runProbe(config, io) {
  const masked = new Set();
  const mask = (value) => {
    if (value && !masked.has(value)) {
      masked.add(value);
      io.print(`::add-mask::${value}`);
    }
  };

  // ---- Everything that could name the machine is masked first ------------
  let hostAddresses = [];
  let hostError;
  if (config.host) {
    mask(config.host);
    if (isIP(config.host)) {
      hostAddresses = [config.host];
    } else {
      const r = await io.resolve(config.host);
      r.addresses.forEach(mask);
      hostAddresses = r.addresses;
      if (!r.addresses.length) hostError = r.error ?? 'no address';
    }
  }
  const resolved = new Map();
  for (const name of [...PRODUCTION_NAMES, ...OTA_NAMES]) {
    const r = await io.resolve(name);
    r.addresses.forEach(mask);
    resolved.set(name, r);
  }
  const site = await io.resolve(SITE_NAME);
  site.addresses.forEach(mask);

  // ---- From here on, names and ports only ---------------------------------
  const findings = [];
  const say = (line) => io.print(line);
  const pass = (line) => say(`pass  ${line}`);
  const fail = (line) => {
    findings.push(line);
    say(`FAIL  ${line}`);
  };
  const note = (line) => say(`note  ${line}`);

  say(`exposure-probe: from outside, workplan 0132 T3. Ports tried on every address: ${config.ports.join(' ')}`);
  say(`exposure-probe: OTA names: ${config.otaMode} (open question 7)`);
  say(`exposure-probe: ${SITE_NAME}: ${config.siteMode} (workplan 0139 T10)`);

  // Live's front: what a production name, or the machine's own secret,
  // resolves to. The site's name is tried only there (above).
  const front = new Set([...PRODUCTION_NAMES.flatMap((n) => resolved.get(n).addresses), ...hostAddresses]);
  const siteOnFront = site.addresses.filter((a) => front.has(a));
  const siteElsewhere = site.addresses.length - siteOnFront.length;

  // Each address once, named by every name that resolves to it.
  const namesOf = new Map();
  for (const [name, r] of resolved) {
    for (const a of r.addresses) namesOf.set(a, [...(namesOf.get(a) ?? []), name]);
  }
  for (const a of siteOnFront) namesOf.set(a, [...(namesOf.get(a) ?? []), SITE_NAME]);
  const groups = new Map();
  for (const [address, names] of namesOf) {
    const label = names.join(', ');
    groups.set(label, [...(groups.get(label) ?? []), address]);
  }
  const targets = labelAddresses([...groups].map(([label, addresses]) => ({ label, addresses })));
  if (config.host && !hostError) targets.push(...labelAddresses([{ label: HOST_LABEL, addresses: hostAddresses }]));

  for (const [name, r] of [...resolved, [SITE_NAME, site]]) {
    if (r.addresses.length && r.error) note(`${name}: part of the lookup failed (${r.error}); tried what it did return`);
  }
  if (!config.host) note("EXPOSURE_PROBE_HOST is not set: the machine's own address was not tried");
  else if (hostError) fail(`EXPOSURE_PROBE_HOST does not resolve (${hostError}), so the machine's own address was not tried`);

  // ---- Nothing else answers -------------------------------------------------
  const tries = targets.flatMap((t) => config.ports.map((port) => ({ ...t, port })));
  const answers = await inPool(tries, 32, ({ address, port }) => io.connect(address, port));
  // Where a port the front holds by itself may answer: an address a
  // production name resolves to, and never the machine's own.
  const frontPorts = new Set(config.frontPorts ?? []);
  const machine = new Set(hostAddresses);
  const productionFront = new Set(
    PRODUCTION_NAMES.flatMap((n) => resolved.get(n).addresses).filter((a) => !machine.has(a)),
  );
  const held = [];
  const untried = new Map();
  let open = 0;
  tries.forEach(({ address, label, port }, i) => {
    const answer = answers[i];
    if (answer === 'open' && frontPorts.has(port) && productionFront.has(address)) {
      held.push({ address, label, port });
    } else if (answer === 'open') {
      open++;
      fail(`${label}: port ${port} answers`);
    } else if (typeof answer === 'object' && answer !== null) {
      const key = `${label}\u0000${answer.untried}`;
      untried.set(key, [...(untried.get(key) ?? []), port]);
    }
  });
  for (const [key, ports] of untried) {
    const [label, why] = key.split('\u0000');
    const which = ports.length === config.ports.length ? `any of the ${ports.length} ports` : `ports ${ports.join(' ')}`;
    note(`${label}: not tried from this runner (${why}), on ${which}; nothing is known about it`);
  }
  // ---- The front's own ports: answering is the front's; PostgreSQL and the dashboard are not ----
  const spoke = await inPool(held, 8, ({ address, port }) => io.postgres(address, port));
  const hello = await inPool(held, 8, ({ address, port }) => io.certificate(address, port));
  held.forEach(({ label, port }, i) => {
    const answer = spoke[i];
    const tls = hello[i];
    if (answer?.kind === 'postgres') {
      open++;
      fail(
        `${label}: port ${port} answers as PostgreSQL. EXPOSURE_PROBE_FRONT_PORTS lists it as one the front ` +
          'answers by itself, and a database answering there is not the front',
      );
    } else if (!['other', 'silent', 'closed'].includes(answer?.kind)) {
      // Fail closed: a port the tripwire could not ask is a port nobody knows.
      open++;
      fail(
        `${label}: port ${port} answers, and could not be asked in PostgreSQL's protocol ` +
          `(${answer?.untried ?? 'no reason'}), so it is counted`,
      );
    } else if (tls?.kind === 'tls' && fromCaddyLocalCa(tls.issuer)) {
      open++;
      fail(
        `${label}: port ${port} presents a certificate from Caddy's own local CA, as the Trigger.dev dashboard's ` +
          'TLS front does. EXPOSURE_PROBE_FRONT_PORTS lists it as one the front answers by itself, and the ' +
          'dashboard answering there is not the front',
      );
    } else if (!['tls', 'not-tls'].includes(tls?.kind)) {
      // Fail closed, as for PostgreSQL's: a hello that could not be sent asked nothing.
      open++;
      fail(
        `${label}: port ${port} answers, and could not be asked over TLS ` +
          `(${tls?.untried ?? 'no reason'}), so it is counted`,
      );
    } else {
      const words =
        answer.kind === 'other'
          ? `answered ${answer.bytes} byte(s) that are not PostgreSQL's`
          : answer.kind === 'silent'
            ? 'said nothing'
            : 'closed the connection';
      const overTls =
        tls.kind === 'tls' ? "presented a certificate from an issuer that is not Caddy's local CA" : 'finished no TLS handshake';
      note(
        `${label}: port ${port} answers, the front's own (EXPOSURE_PROBE_FRONT_PORTS); asked in PostgreSQL's ` +
          `protocol it ${words}, and over TLS it ${overTls}, so not counted`,
      );
    }
  });
  // A listed port that stopped answering: said, from the answers that came
  // back only. An address this runner could not try says nothing about it.
  for (const port of frontPorts) {
    if (held.some((h) => h.port === port)) continue;
    const onFront = tries.flatMap((t, i) => (t.port === port && productionFront.has(t.address) ? [answers[i]] : []));
    const answered = onFront.filter((a) => typeof a === 'string').length;
    if (!answered) continue;
    if (answered === onFront.length) {
      note(`port ${port} is in EXPOSURE_PROBE_FRONT_PORTS, and no address of the production names answers on it now: the entry can go`);
    } else {
      note(
        `port ${port} is in EXPOSURE_PROBE_FRONT_PORTS, and no address of the production names this runner could try ` +
          `answers on it now (${onFront.length - answered} not tried)`,
      );
    }
  }
  if (!open) {
    pass(
      held.length
        ? `no tried port answers on ${targets.length} address(es), beside ${held.length} the front answers by itself`
        : `no tried port answers on ${targets.length} address(es)`,
    );
  }

  // ---- 443 on the production names, over TLS -------------------------------
  for (const name of PRODUCTION_NAMES) {
    const r = resolved.get(name);
    if (!r.addresses.length) {
      fail(`${name} does not resolve (${r.error ?? 'no address'})`);
      continue;
    }
    const t = await io.tls(name);
    if (t.state === 'tls') pass(`${name}: ${TLS_PORT} answers over TLS`);
    else if (t.state === 'tcp-only') fail(`${name}: ${TLS_PORT} answers, but not over TLS for the name (${t.why ?? 'no reason'})`);
    else fail(`${name}: ${TLS_PORT} does not answer (${t.why ?? 'no reason'})`);
  }

  // ---- The production site, as live's .env and its route will decide ----------
  const siteSays = config.siteMode === 'required' ? fail : note;
  const siteWhy = config.siteMode === 'required' ? 'site_name is required' : 'recorded; site_name is report';
  const frontIs = `an address of ${PRODUCTION_NAMES.join(', ')} or EXPOSURE_PROBE_HOST`;
  if (!site.addresses.length) {
    siteSays(`${SITE_NAME} does not resolve (${site.error ?? 'no address'}); ${siteWhy}`);
  } else if (siteElsewhere) {
    siteSays(
      `${SITE_NAME}: ${siteElsewhere} of its ${site.addresses.length} address(es) are not live's front (${frontIs}), ` +
        `so no port was tried there and ${TLS_PORT} was not asked; ${siteWhy}`,
    );
  } else {
    const t = await io.tls(SITE_NAME);
    if (t.state === 'tls') pass(`${SITE_NAME}: ${TLS_PORT} answers over TLS, on live's front`);
    else if (t.state === 'tcp-only') siteSays(`${SITE_NAME}: ${TLS_PORT} answers, but not over TLS for the name (${t.why ?? 'no reason'}); ${siteWhy}`);
    else siteSays(`${SITE_NAME}: ${TLS_PORT} does not answer (${t.why ?? 'no reason'}); ${siteWhy}`);
  }

  // ---- The production names reach live --------------------------------------
  const doc = await io.issuer(DISCOVERY);
  if (doc.issuer === ISSUER) pass(`${DISCOVERY} names ${ISSUER} as its issuer`);
  else if (doc.issuer !== undefined) fail(`${DISCOVERY} names ${shownIssuer(doc.issuer)} as its issuer, not ${ISSUER}`);
  else fail(`${DISCOVERY} could not be read (${doc.why ?? 'no reason'})`);

  // ---- Nobody can found an organisation there (0135 T1) ---------------------
  const form = orgRegistrationVerdict(await io.page(ORG_REGISTRATION));
  (form.kind === 'closed' ? pass : fail)(`${ORG_REGISTRATION} ${form.words}`);

  // ---- What a tester's browser gets from the app (0158 T4) ------------------
  await appHeaders(io, pass, fail);

  // ---- No NetBird sign-in in front of the four names (0139, item 8) ----------
  say(`exposure-probe: NetBird's sign-in off on ${SIGN_IN_PAGES.map((p) => p.name).join(', ')} (workplan 0139, item 8)`);
  const siteAsked = site.addresses.length > 0 && siteElsewhere === 0;
  for (const page of SIGN_IN_PAGES) {
    const isSite = page.name === SITE_NAME;
    if (isSite && !siteAsked) {
      note(`${SITE_NAME}: not asked for NetBird's sign-in, since it is not on live's front (${frontIs}) or does not resolve`);
      continue;
    }
    const label = `${page.name}${page.path}`;
    const verdict = signInVerdict(page, await io.page(`https://${label}`));
    if (verdict.kind === 'itself') pass(`${label}: ${verdict.words}, no NetBird sign-in in front`);
    else if (isSite && verdict.kind === 'silent') siteSays(`${label}: ${verdict.words}; ${siteWhy}`);
    else fail(`${label}: ${verdict.words}`);
  }

  // ---- The OTA names (0132 open question 7: on the mesh only) -----------------
  for (const name of OTA_NAMES) {
    const r = resolved.get(name);
    const t = r.addresses.length ? await io.tls(name) : { state: 'none', why: r.error ?? 'no address' };
    const what =
      t.state === 'tls'
        ? `${TLS_PORT} answers over TLS`
        : t.state === 'tcp-only'
          ? `${TLS_PORT} answers, not over TLS for the name (${t.why ?? 'no reason'})`
          : `${TLS_PORT} does not answer (${t.why ?? 'no reason'})`;
    if (config.otaMode === 'report') {
      note(`${name}: ${what}; recorded: on the mesh only from the owner's step (0132 open question 7), then ota_names is mesh-only`);
    }
    else if (config.otaMode === 'internet') (t.state === 'tls' ? pass : fail)(`${name}: ${what}; ota_names is internet`);
    else (t.state === 'none' ? pass : fail)(`${name}: ${what}; ota_names is mesh-only`);
  }

  if (findings.length) {
    say(`exposure-probe: FAIL, ${findings.length} finding(s)`);
    return 1;
  }
  say('exposure-probe: pass');
  return 0;
}

/**
 * The app's page against the template at the commit live's web app was built
 * from (workplan 0158 T4). Each step that cannot be made is a finding.
 */
async function appHeaders(io, pass, fail) {
  const rule = 'workplan 0158 T4';
  const built = await io.version(APP_VERSION);
  if (built.commit === undefined) {
    fail(`${APP_VERSION} ${built.why ?? 'names no commit'}: the commit live's web app was built from is not known, so its page was not held to a template (${rule})`);
    return;
  }
  const at = `${APP_TEMPLATE} at ${built.commit.slice(0, 12)}`;
  const template = await io.template(built.commit);
  if (template.text === undefined) {
    fail(`${at}, the commit ${APP_VERSION} names, could not be read (${template.why ?? 'no reason'}), so the app's page was not held to it (${rule})`);
    return;
  }
  const { headers, errors } = expectedAppHeaders(template.text, ISSUER);
  if (errors.length) {
    for (const e of errors) fail(`${e.replace(APP_TEMPLATE, at)} (${rule})`);
    return;
  }
  const page = await io.headers(APP_PAGE);
  if (page.status === undefined) {
    fail(`${APP_PAGE} does not answer (${page.why ?? 'no reason'}), so its headers were not read (${rule})`);
    return;
  }
  if (page.status !== 200) {
    fail(`${APP_PAGE} answers ${page.status}, not the app's page, so its headers were not held to ${at} (${rule})`);
    return;
  }
  const findings = headerFindings(headers, page.headers);
  if (findings.length) {
    for (const f of findings) fail(`${APP_PAGE} ${f}, held to ${at} with ${ISSUER} (${rule})`);
    return;
  }
  pass(`${APP_PAGE} carries ${headers.map((h) => h.name).join(', ')}, each once, as ${at} states them with ${ISSUER} (${rule})`);
}

/** A commit as git names one in full: what `/version.json` must say before it reaches git. */
const COMMIT = /^[0-9a-f]{40}$/;

/** Error codes that say the runner could not try, not that the port is closed. */
const CANNOT_TRY = new Set(['ENETUNREACH', 'EADDRNOTAVAIL', 'EAFNOSUPPORT', 'EPERM', 'EACCES']);

/**
 * The real network, with its timeouts. Nothing here reads an error's message.
 * `connectTls` is `tls.connect`, replaceable for the guard, as clock-watch's
 * is: the hello on a front port goes through it.
 */
export function realNetwork({ connectMs = 5000, tlsMs = 10000, fetchMs = 15000, gitMs = 60000, connectTls = tlsConnect } = {}) {
  return {
    async resolve(name) {
      const [v4, v6] = await Promise.allSettled([dns.resolve4(name), dns.resolve6(name)]);
      const addresses = [
        ...(v4.status === 'fulfilled' ? v4.value : []),
        ...(v6.status === 'fulfilled' ? v6.value : []),
      ];
      const benign = new Set(['ENODATA', 'ENOTFOUND']);
      const codes = [v4, v6].filter((r) => r.status === 'rejected').map((r) => r.reason?.code ?? 'error');
      const hard = codes.find((c) => !benign.has(c));
      if (hard) return { addresses, error: hard };
      return addresses.length ? { addresses } : { addresses, error: codes[0] ?? 'no address' };
    },

    connect(address, port) {
      return new Promise((done) => {
        const socket = netConnect({ host: address, port });
        const finish = (answer) => {
          socket.destroy();
          done(answer);
        };
        socket.setTimeout(connectMs, () => finish('silent'));
        socket.once('connect', () => finish('open'));
        socket.once('error', (e) => {
          const code = e?.code ?? 'error';
          finish(CANNOT_TRY.has(code) ? { untried: code } : 'closed');
        });
      });
    },

    /**
     * PostgreSQL's SSLRequest, and what came back: `postgres` when the first
     * byte is `S` or `N`, as PostgreSQL answers it; `other` with how many
     * bytes, never what they were; `silent`; `closed`; or `untried`. Fail
     * closed: an `S` or `N` first counts as PostgreSQL whatever follows, and
     * a connection that never formed, so the request was never sent, is
     * `untried` (its code), never an answer: the probe fails it.
     */
    postgres(address, port) {
      return new Promise((done) => {
        const socket = netConnect({ host: address, port });
        let asked = false;
        let bytes = 0;
        let first;
        const finish = (answer) => {
          socket.destroy();
          done(answer);
        };
        socket.setTimeout(connectMs, () =>
          finish(!asked ? { untried: 'timeout' } : bytes ? { kind: 'other', bytes } : { kind: 'silent' }),
        );
        socket.once('connect', () => {
          asked = true;
          socket.write(SSL_REQUEST);
        });
        socket.on('data', (chunk) => {
          if (first === undefined) first = chunk[0];
          bytes += chunk.length;
          finish(first === 0x53 || first === 0x4e ? { kind: 'postgres' } : { kind: 'other', bytes });
        });
        socket.once('end', () => finish(bytes ? { kind: 'other', bytes } : { kind: 'closed' }));
        socket.once('error', (e) => {
          const code = e?.code ?? 'error';
          finish(!asked || CANNOT_TRY.has(code) ? { untried: code } : { kind: 'closed' });
        });
      });
    },

    /**
     * A TLS hello with no server name, as a browser sends one to an address,
     * and the common names of the certificate's issuer: read whether or not it
     * verifies (`rejectUnauthorized: false`, since an internal CA never does),
     * and never printed. Nothing else of the certificate is kept. `tls` with
     * them; `not-tls` when the port took the connection and no handshake
     * finished (not TLS, a reset, or nothing within the timeout); `untried`
     * when no connection formed, so nothing was asked: the probe fails that,
     * as it does PostgreSQL's (2026-11-21).
     */
    certificate(address, port) {
      return new Promise((done) => {
        let tcp = false;
        let settled = false;
        const socket = connectTls({ host: address, port, rejectUnauthorized: false });
        const finish = (answer) => {
          if (settled) return;
          settled = true;
          socket.destroy();
          done(answer);
        };
        socket.setTimeout(tlsMs, () => finish(tcp ? { kind: 'not-tls' } : { untried: 'timeout' }));
        socket.once('connect', () => {
          tcp = true;
        });
        socket.once('secureConnect', () => {
          const names = socket.getPeerCertificate()?.issuer?.CN;
          const issuer = Array.isArray(names) ? names.map(String) : names === undefined ? [] : [String(names)];
          finish({ kind: 'tls', issuer });
        });
        socket.once('error', (e) => {
          const code = e?.code ?? 'error';
          finish(!tcp || CANNOT_TRY.has(code) ? { untried: code } : { kind: 'not-tls' });
        });
      });
    },

    tls(name) {
      return new Promise((done) => {
        let tcp = false;
        const socket = tlsConnect({ host: name, port: TLS_PORT, servername: name });
        const finish = (answer) => {
          socket.destroy();
          done(answer);
        };
        socket.setTimeout(tlsMs, () => finish({ state: tcp ? 'tcp-only' : 'none', why: 'timeout' }));
        socket.once('connect', () => {
          tcp = true;
        });
        socket.once('secureConnect', () => finish({ state: 'tls' }));
        socket.once('error', (e) => finish({ state: tcp ? 'tcp-only' : 'none', why: e?.code ?? 'error' }));
      });
    },

    /**
     * One page as a visitor's first request gets it: no redirect followed, the
     * status, a redirect's Location, and whether the body loads NetBird's own
     * assets. Nothing of the body is kept, and a failure is its code alone.
     */
    async page(url) {
      try {
        const res = await fetch(url, { redirect: 'manual', signal: globalThis.AbortSignal.timeout(fetchMs) });
        const body = await res.text();
        const location = res.headers.get('location');
        return {
          status: res.status,
          ...(location === null ? {} : { location }),
          netbird: body.includes(NETBIRD_ASSETS),
        };
      } catch (e) {
        return { why: e?.cause?.code ?? e?.name ?? 'error' };
      }
    },

    async issuer(url) {
      try {
        const res = await fetch(url, { redirect: 'manual', signal: globalThis.AbortSignal.timeout(fetchMs) });
        if (res.status !== 200) return { why: `HTTP ${res.status}` };
        const body = await res.json();
        return typeof body?.issuer === 'string' ? { issuer: body.issuer } : { why: 'no issuer in the document' };
      } catch (e) {
        return { why: e?.cause?.code ?? e?.name ?? 'error' };
      }
    },

    /** The commit a web build's `version.json` names, in full, or why there is none (0158 T4). */
    async version(url) {
      try {
        const res = await fetch(url, { redirect: 'manual', signal: globalThis.AbortSignal.timeout(fetchMs) });
        if (res.status !== 200) return { why: `answers HTTP ${res.status}` };
        const body = await res.json();
        return typeof body?.commit === 'string' && COMMIT.test(body.commit) ? { commit: body.commit } : { why: 'names no commit in full' };
      } catch (e) {
        return { why: `could not be read (${e?.cause?.code ?? e?.name ?? 'error'})` };
      }
    },

    /**
     * The app's template at a commit, from the git of the checkout this runs
     * in, fetched from its origin by the commit's id when the checkout does not
     * have it (a depth-1 checkout of main has only main's tip). No shell; the
     * id is checked before it reaches git.
     */
    async template(commit) {
      if (!COMMIT.test(commit)) return { why: 'not a commit id' };
      const root = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
      const git = (args) =>
        new Promise((done) =>
          execFile('git', ['-C', root, ...args], { timeout: gitMs, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8' }, (e, stdout) =>
            done(e ? { code: e.code ?? 'error' } : { stdout }),
          ),
        );
      const show = () => git(['show', `${commit}:${APP_TEMPLATE}`]);
      let shown = await show();
      if (shown.stdout === undefined) {
        const fetched = await git(['fetch', '--quiet', '--no-tags', '--depth=1', 'origin', commit]);
        if (fetched.stdout === undefined) return { why: `git fetch of the commit failed (${fetched.code})` };
        shown = await show();
      }
      return shown.stdout === undefined ? { why: `git show failed (${shown.code})` } : { text: shown.stdout };
    },

    /**
     * One page's status and headers as they arrived, no redirect followed:
     * Node's raw list, so a header sent twice is seen twice. A failure is its
     * code alone.
     */
    headers(url) {
      return new Promise((done) => {
        const get = url.startsWith('https:') ? httpsGet : httpGet;
        const req = get(url, { timeout: fetchMs }, (res) => {
          const pairs = [];
          for (let i = 0; i + 1 < res.rawHeaders.length; i += 2) pairs.push([res.rawHeaders[i], res.rawHeaders[i + 1]]);
          res.resume();
          done({ status: res.statusCode, headers: pairs });
        });
        req.once('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'timeout' })));
        req.once('error', (e) => done({ why: e?.code ?? 'error' }));
      });
    },
  };
}

async function main() {
  // The secret first, before anything could print it.
  const host = (process.env.EXPOSURE_PROBE_HOST ?? '').trim();
  if (host) console.log(`::add-mask::${host}`);

  const derived = readPorts();
  if (derived.problems.length) {
    for (const p of derived.problems) console.log(`exposure-probe: cannot read ${p}`);
    console.log('exposure-probe: the port list is incomplete, so nothing was tried (scripts/exposure-probe-ports.mjs)');
    return 2;
  }
  const { config, errors } = probeConfig(
    process.env,
    derived.ports.map((p) => p.port),
  );
  if (!config) {
    for (const e of errors) console.log(`exposure-probe: ${e}`);
    return 2;
  }
  const report = [];
  const code = await runProbe(config, {
    ...realNetwork(),
    print: (line) => {
      console.log(line);
      if (!line.startsWith('::')) report.push(line);
    },
  });
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) appendFileSync(summary, `## Exposure probe\n\n\`\`\`\n${report.join('\n')}\n\`\`\`\n`);
  return code;
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      // The code only: a message may name the address it failed on.
      console.log(`exposure-probe: stopped (${e?.code ?? e?.name ?? 'error'})`);
      process.exitCode = 2;
    },
  );
}
