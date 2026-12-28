// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT BECOMES OF A PASSWORD A MEMBER TYPES (workplan 0189 T4, F8), under the
 * box that takes it, with the privacy policy beside it.
 *
 * A notice stood beside the Google, Microsoft and Dropbox buttons (0139 T4),
 * and a relative's own password card says all of it (`grant.password.nobody`).
 * The cards where a member types a password said nothing: not what happens to
 * it, not who could read it, and no policy. That is the box where somebody
 * hands over the key to a whole mailbox.
 *
 * HELD TO THE POLICY, sentence by sentence: encrypted at rest (privacy §4.1),
 * the person who runs the machine can technically reach the key (§4.5), and it
 * goes when the account is deleted (§9). `a-notice-where-data-is-collected`
 * holds the words and the link at each door.
 *
 * NOT ON THE APPLIANCE: its owner runs the server it speaks of, and this
 * policy is not theirs (the consent line's rule, `ProviderConsent.tsx`).
 */
import React from 'react';
import LegalLinks from './LegalLinks.tsx';
import { isSelfHost } from '../services/edition.ts';
import { useT } from '../i18n/index.tsx';

export const PasswordNotice: React.FC<{ className?: string }> = ({ className }) => {
  const t = useT();
  if (isSelfHost()) return null;
  return (
    <p data-password-notice className={['text-sm text-gray-600', className].filter(Boolean).join(' ')}>
      {t('account.password.kept')} <LegalLinks pages={['privacy']} />
    </p>
  );
};
