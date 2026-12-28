// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LABEL AND ITS VALUE ON A PERSON'S OWN PAGE (workplan 0189 T15, finding
 * F27).
 *
 * Five lists drew a label and its value as a grid of two columns. With the
 * text twice as large the label took the row, and a server's name stood one
 * letter to a line beside it. Each pair is now a row of its own that wraps.
 *
 * What a browser lays out is held by the browser suite, at 390 pixels, at 320
 * and with the text twice as large. This holds what the page is built of: a
 * list of terms that a screen reader still reads as one, with each pair in a
 * row of its own, and the value found by what its caller names it.
 */
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { PersonsFact, PersonsFacts } from './PersonsFacts.tsx';

describe('a label and its value on a person’s own page', () => {
  it('is a list of terms, each with its value in a row of its own', () => {
    render(
      <PersonsFacts data-owner-fields className="mt-3">
        <PersonsFact label="Host" labels="long" valueClassName="break-all" valueAttributes={{ 'data-owner-field': 'host' }}>
          imap.example.com
        </PersonsFact>
        <PersonsFact label="Username">anna@example.com</PersonsFact>
      </PersonsFacts>,
    );
    const list = document.querySelector('dl[data-owner-fields]') as HTMLElement;
    expect(list).not.toBeNull();
    // What HTML gives a list of terms for a pair: a `div` around each, and nothing else.
    expect([...list.children].map((row) => row.tagName)).toEqual(['DIV', 'DIV']);
    for (const row of list.children) expect([...row.children].map((part) => part.tagName)).toEqual(['DT', 'DD']);
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual(['Host', 'Username']);
    expect(screen.getAllByRole('definition').map((value) => value.textContent)).toEqual(['imap.example.com', 'anna@example.com']);
    // The value is found by what its caller names it.
    expect(list.querySelector('[data-owner-field="host"]')?.textContent).toBe('imap.example.com');
  });

  it('lets a row wrap, the value asking for room of its own before it shares one', () => {
    render(
      <PersonsFacts>
        <PersonsFact label="Sender">owner@example.org</PersonsFact>
      </PersonsFacts>,
    );
    const row = screen.getByRole('term').parentElement!;
    expect(row.className.split(' ')).toEqual(expect.arrayContaining(['flex', 'flex-wrap']));
    const value = within(row).getByRole('definition');
    // Room of its own first, and free to shrink once it has a row to itself.
    expect(value.className.split(' ')).toEqual(expect.arrayContaining(['flex-1', 'basis-[10rem]', 'min-w-0']));
    // A long word in it breaks, unless its caller says how.
    expect(value.className.split(' ')).toContain('wrap-anywhere');
  });
});
