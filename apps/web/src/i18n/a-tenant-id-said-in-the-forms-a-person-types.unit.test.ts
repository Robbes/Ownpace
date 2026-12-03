// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A TENANT ID SAID IN THE FORMS A PERSON TYPES (the owner, 2026-12-03, in their
 * words *"a, but with a different example then contoso.onmicrosoft.com. why not
 * somename.onmicrosoft.com?"*, then *"a"* for lines that fit a hint's budget of
 * one sentence and twelve words, `words-that-fit-on-one-line`).
 *
 * Since alpha.27 a Microsoft 365 tenant id is taken only in a form Microsoft
 * takes (#2284), and the refusal names the forms; the form named none. A
 * connection's tenant id had no line under it, so a person learned what to type
 * from the refusal, and the consent's said only when to leave it empty. Both now
 * say the two forms a person types, the tenant ID from Microsoft Entra or a
 * domain, and the field itself shows one example everywhere a person sees one:
 * `somename.onmicrosoft.com`, not Microsoft's sample company, which says
 * nothing to a reader who has never met it. The three words Microsoft also
 * takes (`common`, `organizations`, `consumers`) stay accepted, and the refusal
 * still names them; the form does not, as nobody types them into it.
 */
import { describe, it, expect } from 'vitest';
import { credentialFieldsFor, MICROSOFT_TENANT_FORMS } from '@openmig/shared';
import { STRINGS } from './strings.ts';

const EXAMPLE = 'somename.onmicrosoft.com';
const en = STRINGS.en as Record<string, string>;
const nl = STRINGS.nl as Record<string, string>;

function tenantField(type: string) {
  const field = credentialFieldsFor('source', type).find((f) => f.key === 'tenantId');
  if (!field) throw new Error(`no tenantId field for ${type}`);
  return field;
}

describe('a tenant id is said in the forms a person types', () => {
  it.each(['graph', 'oauth2', 'microsoft'])('%s: the field shows the one example, and a line under it', (type) => {
    const field = tenantField(type);
    expect(field.placeholder).toBe(EXAMPLE);
    expect(field.hintKey).toBeTruthy();
    for (const [locale, words] of [['en', en], ['nl', nl]] as const) {
      const hint = words[field.hintKey!];
      expect(hint, `${type} ${locale}`).toBeTruthy();
      expect(hint, `${type} ${locale}`).toMatch(/tenant[- ]ID/i);
      expect(hint, `${type} ${locale}`).not.toMatch(/contoso/i);
    }
  });

  it('a connection asks for the tenant ID from Microsoft Entra or a domain, in the owner’s words', () => {
    expect(en[tenantField('graph').hintKey!]).toBe(`Your tenant ID from Microsoft Entra, or a domain such as ${EXAMPLE}.`);
    expect(nl[tenantField('graph').hintKey!]).toBe(`Uw tenant-ID uit Microsoft Entra, of een domein zoals ${EXAMPLE}.`);
  });

  it('the consent says when to leave it empty, and what to type when not', () => {
    expect(en[tenantField('microsoft').hintKey!]).toBe('Empty unless the app is single-tenant; then its tenant ID or domain.');
    expect(nl[tenantField('microsoft').hintKey!]).toBe('Leeg laten, behalve bij één tenant: dan de tenant-ID of het domein.');
  });

  it('the refusal that names the forms gives the same example', () => {
    expect(MICROSOFT_TENANT_FORMS).toContain(EXAMPLE);
    expect(MICROSOFT_TENANT_FORMS).not.toMatch(/contoso/i);
  });
});
