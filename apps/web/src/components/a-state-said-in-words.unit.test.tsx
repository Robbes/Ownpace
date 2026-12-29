// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A STATE SAID IN WORDS, NOT ONLY IN A COLOUR OR AN ICON (workplan 0145 T2).
 *
 * The chooser's cards showed which one was picked by a blue border and a
 * blue-tinted background, and by nothing else: a screen reader read every
 * card the same, picked or not, and somebody who does not see the difference
 * between two light colours had nothing to go by either. The picked card
 * then said so with `aria-pressed`, and with a check mark beside its name,
 * which is a shape, not a colour.
 *
 * THE PICKED CARD STANDS ALONE (the owner, 2026-12-24: *"it is weird to
 * select a provider, and find the fields to fill in way at the bottom"*).
 * The Accounts page drew its form under the whole list, which is some
 * fifteen cards one under the other on a phone. A pick now folds the list
 * away, so what says *picked* is the group the card stands in, which a
 * screen reader calls *Chosen: …* and which gets the focus, and the same
 * check mark.
 *
 * Pinned here: before a pick every card is a button and none carries the
 * mark; after it only the picked card is drawn, a button no more, in a group
 * named after it, with the mark hidden from that name; the page is moved to
 * that group and focus is on it; the button under it draws every card again,
 * none marked, with focus on the first; and a door that opens on a card it
 * remembered moves nothing. (The Finish steps' half of 0145 T2 is pinned in
 * its own file, beside Finish.)
 */

import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { FrontDoorChooser } from './FrontDoorChooser.tsx';
import { frontDoorCards, type FrontDoorCard } from './front-door-cards.ts';
import { LocaleProvider } from '../i18n/index.tsx';

/** What was brought to the top of the window, in order. jsdom has no layout, so the setup's stand-in does nothing. */
const broughtIntoView: Array<{ element: Element; how: unknown }> = [];
const scrollIntoView = Element.prototype.scrollIntoView;

beforeEach(() => {
  broughtIntoView.length = 0;
  Element.prototype.scrollIntoView = function (this: Element, how?: unknown) {
    broughtIntoView.push({ element: this, how });
  };
});

afterEach(() => {
  Element.prototype.scrollIntoView = scrollIntoView;
  cleanup();
  vi.restoreAllMocks();
});

/** The chooser as a page draws it: the picked id held by its parent. */
const Harness: React.FC<{ role: 'source' | 'target'; remembered?: string }> = ({ role, remembered = '' }) => {
  const [picked, setPicked] = React.useState(remembered);
  return (
    <LocaleProvider>
      <FrontDoorChooser
        cards={frontDoorCards(role)}
        role={role}
        selectedId={picked}
        onPick={(card: FrontDoorCard) => setPicked(card.id)}
        onChooseAnother={() => setPicked('')}
        gridClass="sm:grid-cols-2"
      />
    </LocaleProvider>
  );
};

/** The cards under *More ways to connect* are drawn once it is open (workplan 0189 T12). */
const openMore = (): boolean => fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
/** Every card of the list: the buttons that pick one. */
const cards = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('button[data-card]')];
const marks = (): Element[] => [...document.querySelectorAll('[data-picked-mark]')];
const another = (): HTMLElement | null => screen.queryByRole('button', { name: 'Choose another provider' });
/** The picked card's group. By its mark, since a card's *Why?* fold is a group to a screen reader too. */
const chosenGroup = (): Element | null => document.querySelector('[data-chosen-card]');

describe('the picked card says it is picked, and stands alone (0145 T2)', () => {
  for (const role of ['source', 'target'] as const) {
    it(`${role}: every card is a choice before a pick, then only the picked one is drawn, as what was chosen`, () => {
      render(<Harness role={role} />);
      openMore();
      const all = cards();
      expect(all.map((b) => b.dataset.card), 'a card is missing from the list').toEqual(
        expect.arrayContaining(frontDoorCards(role).map((c) => c.id)),
      );
      expect(all).toHaveLength(frontDoorCards(role).length);
      expect(marks()).toHaveLength(0);
      expect(chosenGroup()).toBeNull();
      expect(another()).toBeNull();

      // The last card: on a phone it is the one farthest from the top.
      const pressed = all[all.length - 1]!;
      const id = pressed.dataset.card!;
      // The card's own name: the word of its tag is not part of what was chosen.
      const name = within(pressed).getByText(/./, { selector: 'p.font-medium' }).firstChild!.textContent!;
      fireEvent.click(pressed);

      expect(cards(), 'the list is still drawn under the pick').toHaveLength(0);
      const group = screen.getByRole('group', { name: `Chosen: ${name}` });
      expect(group).toBe(chosenGroup());
      expect(group.getAttribute('data-chosen-card')).toBe(id);
      expect(group.textContent).toContain(name);
      // A shape beside the colour, inside the picked card, and hidden from
      // the name: the group's own name already says it to a screen reader.
      expect(marks()).toHaveLength(1);
      expect(group.contains(marks()[0]!)).toBe(true);
      expect(marks()[0]!.getAttribute('aria-hidden')).toBe('true');
      // What was chosen is no choice: the one button here opens the list.
      const buttons = [...group.querySelectorAll('button')].filter((b) => !b.closest('details'));
      expect(buttons.filter((b) => b.textContent === 'Choose another provider')).toHaveLength(1);
      expect(buttons.some((b) => b.textContent?.includes(name))).toBe(false);

      // The page goes to the picked card, and so does the focus.
      expect(broughtIntoView).toEqual([{ element: group, how: { block: 'start', behavior: 'instant' } }]);
      expect(document.activeElement).toBe(group);
    });

    it(`${role}: the button under the picked card draws the list again, none marked, with focus on its first card`, () => {
      render(<Harness role={role} />);
      openMore();
      const before = cards().map((b) => b.dataset.card);
      fireEvent.click(cards()[2]!);
      broughtIntoView.length = 0;
      fireEvent.click(another()!);

      expect(cards().map((b) => b.dataset.card)).toEqual(before);
      expect(marks()).toHaveLength(0);
      expect(chosenGroup()).toBeNull();
      expect(document.activeElement).toBe(cards()[0]);
      // The list begins where the picked card stood: nothing is moved.
      expect(broughtIntoView).toEqual([]);
    });
  }

  it('a door that opens on a card it remembered moves neither the page nor the focus', () => {
    render(<Harness role="target" remembered="soverin" />);
    expect(screen.getByRole('group', { name: 'Chosen: Soverin' })).toBeInTheDocument();
    expect(broughtIntoView).toEqual([]);
    expect(document.activeElement).toBe(document.body);
  });

  it('an id none of the cards has draws the list, as before a pick', () => {
    render(<Harness role="source" remembered="soverin-of-another-side" />);
    openMore();
    expect(cards()).toHaveLength(frontDoorCards('source').length);
    expect(chosenGroup()).toBeNull();
  });
});
