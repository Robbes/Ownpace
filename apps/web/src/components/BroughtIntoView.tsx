// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A card a link names, brought into view when the address says so: the card
 * scrolled to the top, and focus on its heading, so a keyboard and a screen
 * reader arrive where the eye does. Two cards are named this way: *Invoice
 * details* on the Billing page (`InvoiceDetailsFirst`), and *Close this
 * organisation* on the Team page (`CloseOrganisation`).
 *
 * Once per arrival, keyed on the location: following the link again, on the
 * card's own page, is a new arrival, since the path does not change and
 * nothing remounts; scrolling away afterwards is the person's own. And only
 * once every read has settled: the cards above this one load after it is
 * drawn, and would push it back down past the place it was scrolled to.
 *
 * The card carries `scroll-mt-20`, as a guide's headings do: the layout's
 * header stays at the top of the window, and without it lies over the card's
 * heading. A page too short to scroll that far hides that, and a phone's does not.
 */
import React from 'react';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router';

export function useBroughtIntoView(
  /** What the address names it by, after the `#`. */
  anchor: string,
  card: React.RefObject<HTMLElement | null>,
  heading: React.RefObject<HTMLElement | null>,
): void {
  const { hash, key } = useLocation();
  const queryClient = useQueryClient();
  const fetching = useIsFetching();
  const arrived = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (hash !== `#${anchor}` || arrived.current === key) return;
    // The live count as well as the drawn one: the cards drawn with this one
    // start their reads in their own effects, after this render counted.
    if (fetching > 0 || queryClient.isFetching() > 0) return;
    arrived.current = key;
    card.current?.scrollIntoView({ block: 'start' });
    heading.current?.focus({ preventScroll: true });
  }, [anchor, hash, key, fetching, queryClient, card, heading]);
}
