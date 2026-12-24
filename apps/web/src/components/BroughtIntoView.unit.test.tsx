// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHEN A CARD THAT A LINK NAMES IS BROUGHT INTO VIEW (`useBroughtIntoView`).
 * Billing's own test holds the rest on the real page. This one holds what no
 * page of ours does today: a card above whose answer starts a read of its own.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { useBroughtIntoView } from './BroughtIntoView.tsx';

const answer: Record<string, (words: string) => void> = {};
const read = (name: string) => () => new Promise<string>((resolve) => (answer[name] = resolve));

const OneCardAbove: React.FC = () => <p>{useQuery({ queryKey: ['one'], queryFn: read('one') }).data}</p>;

const AnotherInTwoSteps: React.FC = () => {
  const { data: first } = useQuery({ queryKey: ['first'], queryFn: read('first') });
  const { data: second } = useQuery({ queryKey: ['second'], queryFn: read('second'), enabled: first !== undefined });
  return (
    <>
      <p>{first}</p>
      <p>{second}</p>
    </>
  );
};

const TheCard: React.FC = () => {
  const card = React.useRef<HTMLElement>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  useBroughtIntoView('card', card, heading);
  return (
    <section ref={card}>
      <h2 ref={heading} tabIndex={-1}>
        The card
      </h2>
    </section>
  );
};

describe('a card that a link names', () => {
  const scrollIntoView = Element.prototype.scrollIntoView;
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    cleanup();
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  it('waits for the read that one of the last answers starts', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/page#card']}>
          <OneCardAbove />
          <AnotherInTwoSteps />
          <TheCard />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    // In one moment: the first is drawn while the other, read as well, is not.
    act(() => {
      answer['one']!('its only answer');
      answer['first']!('the first answer');
    });
    await screen.findByText('its only answer');
    await screen.findByText('the first answer');
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(Element.prototype.scrollIntoView, 'it did not wait').not.toHaveBeenCalled();

    act(() => answer['second']!('the second answer'));
    await screen.findByText('the second answer');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'The card' })).toHaveFocus());
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
  });
});
