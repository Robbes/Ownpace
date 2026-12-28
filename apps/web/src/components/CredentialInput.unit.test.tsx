// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE BOX AN ACCOUNT'S DETAILS ARE TYPED INTO, ON A PHONE (workplan 0189 T11,
 * finding F7).
 *
 * A review on a phone found that the member's forms started an address with a
 * capital and corrected a server's name, marked a password as a new one, which
 * invites a phone to make one up, and offered no way to see what was typed. A
 * relative's own card did the first right and the second wrong, where a wrong
 * try costs one of five. One box serves the three forms now, and this holds
 * what it promises.
 */
import { describe, it, expect } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { CredentialInput } from './CredentialInput.tsx';

const SHOW = { show: 'Show', hide: 'Hide' };

function Box(props: Partial<React.ComponentProps<typeof CredentialInput>> & { field: React.ComponentProps<typeof CredentialInput>['field'] }) {
  const [value, setValue] = React.useState('');
  return (
    <>
      <label htmlFor="box">The box</label>
      <CredentialInput id="box" value={value} onChange={setValue} words={SHOW} {...props} />
    </>
  );
}

describe('the box an account’s details are typed into', () => {
  it('asks a phone for no capital, no correcting and no spell check, whatever the box holds', () => {
    render(<Box field={{ key: 'clientId' }} />);
    const box = screen.getByLabelText('The box');
    expect(box).toHaveAttribute('autocapitalize', 'none');
    expect(box).toHaveAttribute('autocorrect', 'off');
    expect(box).toHaveAttribute('spellcheck', 'false');
    expect(box).toHaveAttribute('type', 'text');
    expect(box).not.toHaveAttribute('inputmode');
    // Nothing a browser could put into an address (0174 §5.6).
    expect(box).not.toHaveAttribute('name');
  });

  it('asks for the e-mail keyboard for an address, the web one for a server, and digits for a number', () => {
    const { rerender } = render(<Box field={{ key: 'username', autoComplete: 'username' }} />);
    expect(screen.getByLabelText('The box')).toHaveAttribute('inputmode', 'email');
    expect(screen.getByLabelText('The box')).toHaveAttribute('autocomplete', 'username');
    rerender(<Box field={{ key: 'host' }} />);
    expect(screen.getByLabelText('The box')).toHaveAttribute('inputmode', 'url');
    rerender(<Box field={{ key: 'port', numeric: true }} />);
    expect(screen.getByLabelText('The box')).toHaveAttribute('inputmode', 'numeric');
    expect(screen.getByLabelText('The box')).toHaveAttribute('type', 'number');
  });

  it('masks a secret and never calls it a new password, also when an older server still says so', () => {
    const { rerender } = render(<Box field={{ key: 'password', secret: true }} />);
    const box = () => screen.getByLabelText('The box');
    expect(box()).toHaveAttribute('type', 'password');
    expect(box()).toHaveAttribute('autocomplete', 'off');
    rerender(<Box field={{ key: 'password', secret: true, autoComplete: 'new-password' }} />);
    expect(box()).toHaveAttribute('autocomplete', 'off');
    // No button to show a secret that the table does not call readable by eye, such as a token.
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows a password on a press, and hides it on the next, where the table says it can be checked by eye', () => {
    render(<Box field={{ key: 'password', secret: true, revealable: true }} />);
    const box = screen.getByLabelText('The box');
    fireEvent.change(box, { target: { value: 'abcd-efgh' } });
    const show = screen.getByRole('button', { name: 'Show' });
    // The button's name is its state. *Hide, pressed* would leave a listener
    // to guess which of the two is on, so it carries no pressed state.
    expect(show).not.toHaveAttribute('aria-pressed');
    expect(show).toHaveAttribute('aria-controls', 'box');
    expect(show).toHaveAttribute('type', 'button');

    fireEvent.click(show);
    expect(box).toHaveAttribute('type', 'text');
    expect(box).toHaveValue('abcd-efgh');
    // Shown, it is still no prose: a phone must not capitalise or correct it.
    expect(box).toHaveAttribute('autocapitalize', 'none');
    expect(box).toHaveAttribute('autocorrect', 'off');
    expect(box).toHaveAttribute('autocomplete', 'off');
    const hide = screen.getByRole('button', { name: 'Hide' });
    expect(hide).not.toHaveAttribute('aria-pressed');
    expect(screen.queryByRole('button', { name: 'Show' })).toBeNull();

    fireEvent.click(hide);
    expect(box).toHaveAttribute('type', 'password');
  });

  it('says that a box must be filled to a screen reader too, and passes on what describes it', () => {
    render(<Box field={{ key: 'username' }} required describedBy="why" placeholder="naam@voorbeeld.nl" disabled />);
    const box = screen.getByLabelText('The box');
    expect(box).toHaveAttribute('aria-required', 'true');
    expect(box).toHaveAttribute('aria-describedby', 'why');
    expect(box).toHaveAttribute('placeholder', 'naam@voorbeeld.nl');
    expect(box).toBeDisabled();
    // The member's forms keep their own button from being pressed, so the browser holds nothing.
    expect(box).not.toHaveAttribute('required');
  });

  it('lets the browser hold an empty box on a relative’s card, where an empty try would cost one of five', () => {
    render(<Box field={{ key: 'password', secret: true, revealable: true }} heldByTheBrowser />);
    const box = screen.getByLabelText('The box');
    expect(box).toHaveAttribute('required');
    // Said once: the browser's own `required` is read out as it is.
    expect(box).not.toHaveAttribute('aria-required');
  });

  // A relative's card gives the box the focus back after an answer, and lets
  // the button go under the box where the two do not fit (workplan 0189 T15).
  it('hands the box itself to a form that asks for it', () => {
    const handle = React.createRef<HTMLInputElement>();
    render(<Box field={{ key: 'password', secret: true, revealable: true }} inputRef={handle} />);
    expect(handle.current).toBe(screen.getByLabelText('The box'));
    handle.current!.focus();
    expect(document.activeElement).toBe(handle.current);
  });

  it('draws the box and its button in one row, with the caller\u2019s classes where it gives some', () => {
    const first = render(<Box field={{ key: 'password', secret: true, revealable: true }} />);
    const row = screen.getByLabelText('The box').parentElement!;
    expect(row).toContainElement(screen.getByRole('button', { name: 'Show' }));
    expect(row.className).toBe('flex gap-2');
    first.unmount();

    render(<Box field={{ key: 'password', secret: true, revealable: true }} rowClassName="flex flex-wrap gap-2" />);
    expect(screen.getByLabelText('The box').parentElement!.className).toBe('flex flex-wrap gap-2');
  });
});
