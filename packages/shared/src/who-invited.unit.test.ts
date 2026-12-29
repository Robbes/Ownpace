// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO INVITED, HELD TO A SHAPE (workplan 0189 T18, small finding i).
 *
 * An invitation's page shows the inviter's address, and their name beside it
 * where they gave one. This holds the rule both the writer and the reader
 * pass a value through: no inviter without an address, no name in an
 * address's place, and nothing that could carry a second line or a hidden
 * character onto somebody's page.
 */

import { describe, it, expect } from 'vitest';
import { INVITER_ADDRESS_MAX_LENGTH, whoInvitedFrom } from './who-invited.ts';

describe('who invited, as an invitation’s page may show them', () => {
  it('an address alone', () => {
    expect(whoInvitedFrom({ email: 'rob@example.test' })).toEqual({ email: 'rob@example.test' });
    expect(whoInvitedFrom({ email: 'rob@example.test', name: null })).toEqual({ email: 'rob@example.test' });
  });

  it('an address and the name the member gave', () => {
    expect(whoInvitedFrom({ email: 'rob@example.test', name: 'Rob Jansen' })).toEqual({
      email: 'rob@example.test',
      name: 'Rob Jansen',
    });
  });

  it('keeps the address without the spaces around it, as an invitation’s own address is kept', () => {
    expect(whoInvitedFrom({ email: '  Rob@Example.test ' })).toEqual({ email: 'Rob@Example.test' });
  });

  it('nobody without an address: a name alone could be anybody’s', () => {
    expect(whoInvitedFrom({ email: null, name: 'Mama' })).toBeNull();
    expect(whoInvitedFrom({ email: undefined, name: 'Mama' })).toBeNull();
    expect(whoInvitedFrom({ email: '', name: 'Mama' })).toBeNull();
    expect(whoInvitedFrom({ email: 42, name: 'Mama' })).toBeNull();
  });

  it.each([
    ['no @', 'rob'],
    ['two @', 'rob@example.test@example.test'],
    ['nothing before the @', '@example.test'],
    ['nothing after the @', 'rob@'],
    ['a space inside', 'rob jansen@example.test'],
    ['a line break, which would start a second line', 'rob@example.test\nBcc: x@example.test'],
    ['a tab', 'rob\t@example.test'],
    ['a space that is not a plain space', 'rob\u00a0@example.test'],
    ['a character that is not written', 'rob\u200b@example.test'],
    ['a control character', 'rob\u0007@example.test'],
    ['longer than an address can be', `${'a'.repeat(INVITER_ADDRESS_MAX_LENGTH)}@example.test`],
  ])('an address with %s is nobody', (_what, email) => {
    expect(whoInvitedFrom({ email, name: 'Rob Jansen' })).toBeNull();
  });

  it('an address of the longest length is kept', () => {
    const email = `${'a'.repeat(INVITER_ADDRESS_MAX_LENGTH - '@example.test'.length)}@example.test`;
    expect([...email]).toHaveLength(INVITER_ADDRESS_MAX_LENGTH);
    expect(whoInvitedFrom({ email })).toEqual({ email });
  });

  it.each([
    ['a web address', 'bank.example'],
    ['an address', 'rob@example.test'],
    ['digits', '0612345678'],
    ['longer than a name can be', 'R'.repeat(61)],
    ['only spaces', '   '],
  ])('a name that is %s is left out, and the address stands alone', (_what, name) => {
    expect(whoInvitedFrom({ email: 'rob@example.test', name })).toEqual({ email: 'rob@example.test' });
  });
});
