// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A BROWSER MAY DO WITH THE APPLIANCE (workplan 0158 T3; the owner,
 * 2026-12-06: *"5 yes"*).
 *
 * The appliance serves the same React bundle as the managed image, and until
 * alpha.32 it sent it with `content-type` and `cache-control` alone. The
 * managed image's nginx has sent a policy and four headers with it since
 * 2026-10-05 (0158 T1, `apps/web/nginx.conf.template`). These are the same,
 * on every answer the appliance makes, set before any route runs
 * (`index.ts`):
 *
 * - **the policy is the managed image's, without the sign-in host.** The
 *   appliance has no identity provider, so `connect-src` is its own origin
 *   alone, which is what the managed template renders to on a stack without
 *   sign-in. Each part, and the evidence the bundle needs it, is in 0158 D1.
 *   Zod's eval probe is off at the bundle's entry for both editions
 *   (`apps/web/src/zod-without-eval.ts`);
 * - **`nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer`**,
 *   the template's values;
 * - **no Strict-Transport-Security** (0158 D11). The appliance serves plain
 *   http and does not end TLS, so it does not know whether a browser reaches
 *   it over https, nor the name it is reached by. HSTS behind somebody's own
 *   proxy would pin https on that name, and its subdomains, for a year: a
 *   browser could not reach the appliance again over http on that name.
 *
 * WHY A CONSTANT HERE AND NOT THE TEMPLATE ITSELF. The managed policy's one
 * source is the nginx template, which the nginx image renders with `envsubst`
 * when it starts. The appliance cannot read it: the payload does not carry
 * it, and it is nginx's syntax with a variable in it. Sharing it would mean
 * moving the managed policy into a module the template is generated from,
 * which changes the managed image. So this is a copy, held to the template
 * word for word by `scripts/what-a-browser-may-do-with-the-appliance.unit.test.ts`,
 * which renders the template without an issuer and fails when the two differ.
 *
 * On every answer, the JSON included, and not on the screens' alone: the
 * managed API sends its own through helmet, and the appliance has no helmet.
 * No route of the appliance serves a page of its own with an inline script,
 * so one policy fits them all.
 */

/** The managed image's policy (0158 D1), with `connect-src` its own origin alone. */
export const APPLIANCE_POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'self'; " +
  "worker-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** Every header the appliance sends a browser on every answer, by name. */
export const APPLIANCE_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  'Content-Security-Policy': APPLIANCE_POLICY,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
});

/** Set them on a response, before its route writes its head. */
export function setBrowserHeaders(res: { setHeader(name: string, value: string): unknown }): void {
  for (const [name, value] of Object.entries(APPLIANCE_HEADERS)) res.setHeader(name, value);
}
