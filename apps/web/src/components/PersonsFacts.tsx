// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LABEL AND ITS VALUE ON A PERSON'S OWN PAGE (workplan 0189 T15, finding
 * F27).
 *
 * Five lists drew them as a grid of two columns: who sent the link, on the
 * link page, on its one-page twin, on the progress page and at the door of a
 * code, and what the owner fixed, on the password card. The label's column
 * was as wide as its longest word and the value had the rest.
 *
 * With the text twice as large, which is a setting on every phone and one a
 * person of seventy has often made, *Gebruikersnaam* took the row. The value
 * stood beside it one letter to a line: a server's name read downwards, on the
 * card that asks the reader to check that name before typing a password.
 *
 * So each pair is a row of its own that wraps. Side by side where both fit,
 * and the value under its label where they do not. What decides is the room
 * the label's own words take, and that is what a phone's text size changes. A
 * rule by the window's width would not see it: the window is as wide as it
 * was.
 *
 * The label keeps a least width, so that the values of one list begin at one
 * place where they stand side by side. The value asks for 10 rem before it
 * shares a row, and may shrink below that once it has a row to itself.
 *
 * A `<div>` around each pair is what HTML gives a `<dl>` for this, and a
 * screen reader still reads a list of terms with their values.
 */
import React from 'react';

/** The list. Its own spacing and letters; the caller's classes besides. */
export const PersonsFacts: React.FC<React.HTMLAttributes<HTMLDListElement>> = ({ className = '', children, ...rest }) => (
  <dl className={`space-y-2 text-lg ${className}`.trim()} {...rest}>
    {children}
  </dl>
);

export const PersonsFact: React.FC<{
  readonly label: string;
  /**
   * The least room the label takes, so one list's values begin at one place:
   * `short` for *Sender* and *Company*, `long` for a field's own name, such as
   * *Gebruikersnaam*.
   */
  readonly labels?: 'short' | 'long';
  /** The value's own classes: how a long word in it breaks. */
  readonly valueClassName?: string;
  /** What a test or a rule finds the value by. */
  readonly valueAttributes?: Readonly<Record<`data-${string}`, string>>;
  readonly children: React.ReactNode;
}> = ({ label, labels = 'short', valueClassName = 'wrap-anywhere', valueAttributes, children }) => (
  <div className="flex flex-wrap gap-x-4" data-fact>
    <dt className={`${labels === 'long' ? 'min-w-[9rem]' : 'min-w-[6rem]'} text-gray-800`}>{label}</dt>
    <dd className={`flex-1 basis-[10rem] min-w-0 text-gray-900 ${valueClassName}`.trim()} {...valueAttributes}>
      {children}
    </dd>
  </div>
);
