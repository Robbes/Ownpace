// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT HAPPENS WHEN YOU START (workplan 0189 T3, F12). Before *Start* the two
 * screens said what they hold a person to, the counts and the limits, and
 * nothing of what Ownpace promises: that nothing is deleted in the old account,
 * that mail keeps arriving there, that the page need not stay open, and that a
 * pause is possible. At that button the question is what can go wrong.
 *
 * Each sentence is a promise, so each must hold for every source. The one
 * about mail is said only where mail is copied.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LocaleProvider } from '../../i18n/index.tsx';
import { WhatStartDoes } from './WhatStartDoes.tsx';

afterEach(() => window.localStorage.removeItem('ownpace.locale'));

const block = () => screen.getByRole('region', { name: /What happens when you start|Wat er gebeurt als u start/ });

describe('what happens when you start', () => {
  it('says what is copied, that the page may close, that the old account stays, and that a pause is possible', () => {
    render(<WhatStartDoes carries={['file']} />);
    expect(block().textContent).toBe(
      'What happens when you start' +
        'Ownpace copies what is listed above to the new account. You can close this page. The copying carries on. ' +
        'Nothing is deleted in the old account, and it keeps working until you close it yourself. ' +
        'You can pause whenever you like.',
    );
  });

  it('says that mail keeps arriving, where mail is copied', () => {
    render(<WhatStartDoes carries={['email', 'calendar']} />);
    expect(block().textContent).toContain(
      'New mail keeps arriving there. Whoever writes to that address notices nothing until you switch over yourself.',
    );
  });

  it('says nothing of mail for a migration without it', () => {
    render(<WhatStartDoes carries={['file', 'calendar']} />);
    expect(block().textContent).not.toContain('mail');
  });

  it('says it of mail too while the data types are not known yet, as the limits do', () => {
    render(<WhatStartDoes carries={undefined} />);
    expect(block().textContent).toContain('New mail keeps arriving there.');
  });

  it('nl', () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    render(
      <LocaleProvider>
        <WhatStartDoes carries={['email']} />
      </LocaleProvider>,
    );
    expect(block().textContent).toBe(
      'Wat er gebeurt als u start' +
        'Ownpace kopieert wat hierboven staat naar het nieuwe account. U kunt deze pagina sluiten. Het kopiëren gaat gewoon door. ' +
        'In het oude account wordt niets verwijderd, en het blijft werken tot u het zelf opzegt. ' +
        'Nieuwe mail blijft daar binnenkomen. Wie naar dat adres schrijft, merkt niets tot u zelf overstapt. ' +
        'U kunt altijd pauzeren.',
    );
  });
});
