// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHY A BUTTON IS PALE, SAID UNDER IT (workplan 0145 T7 (a); 0189 T7, small
 * finding g).
 *
 * A button that cannot be pressed yet goes pale, and a pale button gives no
 * reason. The request form and the wizard say theirs in a line under the
 * button, tied to it, so a screen reader hears the reason with the button's
 * name. Five more buttons said nothing: *Add person*, *Create grant link*,
 * *Save this schedule*, *Invite* and *Close the organisation…*. This is that
 * line, once, so the six cannot drift into six ways of doing it.
 *
 * The line is there only while the reason holds, and never while the button
 * is pale because its own press is under way: then the button says so itself.
 * Give the button `aria-describedby={when ? id : undefined}` with the same
 * `id` and `when`.
 */
import React from 'react';

export const PaleBecause: React.FC<{
  /** The id the button names in `aria-describedby`. */
  readonly id: string;
  /** Whether the button is pale for this reason now. */
  readonly when: boolean;
  readonly className?: string;
  readonly children: React.ReactNode;
}> = ({ id, when, className = 'mt-2 text-sm text-gray-600', children }) =>
  when ? (
    <p id={id} className={className}>
      {children}
    </p>
  ) : null;

export default PaleBecause;
