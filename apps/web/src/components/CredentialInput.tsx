// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE BOX AN ACCOUNT'S DETAILS ARE TYPED INTO (workplan 0189 T11, finding F7).
 *
 * Three forms drew it, each in its own way: *Add an account*, *Replace
 * credentials*, and a relative's own password card. A review on a phone found
 * what that cost. The member's two forms started an address with a capital
 * and corrected a server's name, because a plain text box does. They marked a
 * password as a new one, which invites a phone to make one up, where the
 * password exists at the provider already. And they had no way to see what was
 * typed, since the wizard that had one was retired. A relative's card got the
 * capitals right and the new password wrong, where a wrong try costs one of
 * five.
 *
 * So there is one box, and all three forms draw it:
 *
 *  - No capital to start with, no correcting and no spell check, whatever the
 *    box holds. No box here holds prose.
 *  - The keyboard that fits: for an address, for a server's name, or digits
 *    (`keyboardOf`, read from the one field table by the box's key).
 *  - `autocomplete="off"` for a secret, and never `new-password`. A card that
 *    an older server describes with `new-password` is drawn with `off` too.
 *  - *Show* beside a password that the table says can be checked by eye
 *    (`revealable`). A token or a pasted key gets none: it is too long to read,
 *    and a button would only widen the window for a look over the shoulder.
 *
 * NO `name`. A relative's page must hold nothing that a browser could put into
 * an address (0174 §5.6), and the member's forms send JSON as well.
 *
 * THE LABEL IS THE CALLER'S, by `id`. A button inside a `<label>` would be read
 * as part of the box's name, so the box does not sit in one.
 *
 * THE BUTTON'S NAME IS ITS STATE. It reads *Show* while the password is masked
 * and *Hide* while it is not, and carries no `aria-pressed`: a screen reader
 * that says *Hide, pressed* leaves its listener to guess which of the two is
 * on. The card this box was taken from had both.
 */

import React from 'react';
import { keyboardOf } from '@openmig/shared';

/** What the box needs to know of a field: the table's row, or what a person's page is sent of it. */
export interface CredentialInputField {
  readonly key: string;
  readonly secret?: boolean;
  readonly numeric?: boolean;
  readonly revealable?: boolean;
  /** `new-password` is what a server from before workplan 0189 T11 may still send. It is drawn as `off`. */
  readonly autoComplete?: 'username' | 'off' | 'new-password';
}

export interface CredentialInputProps {
  readonly id: string;
  readonly field: CredentialInputField;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** The two words of the button, in the page's language and form of address. */
  readonly words: { readonly show: string; readonly hide: string };
  readonly placeholder?: string | undefined;
  /** Said to a screen reader. The red star beside the label is only seen. */
  readonly required?: boolean | undefined;
  /**
   * Also held by the browser: a form with this box empty is not sent. A
   * relative's card asks for it, because a try with an empty box would cost one
   * of five. The member's forms keep their own button from being pressed.
   */
  readonly heldByTheBrowser?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  /** The ids of the lines that explain the box, in the order they are read. */
  readonly describedBy?: string | undefined;
  /** The box itself, for a form that gives it the focus back after an answer (workplan 0189 T15). */
  readonly inputRef?: React.Ref<HTMLInputElement> | undefined;
  /** The box's own classes. The default is the form's shared box. */
  readonly className?: string | undefined;
  /** The button's classes: a relative's page draws it larger. */
  readonly buttonClassName?: string | undefined;
  /** The classes of the row that holds the box and its button: a relative's page lets the button go under the box. */
  readonly rowClassName?: string | undefined;
}

const BUTTON =
  'shrink-0 min-h-[40px] px-3 text-sm rounded-md border border-gray-300 text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export const CredentialInput: React.FC<CredentialInputProps> = ({
  id,
  field,
  value,
  onChange,
  words,
  placeholder,
  required,
  heldByTheBrowser,
  disabled,
  describedBy,
  inputRef,
  className = 'input w-full',
  buttonClassName = BUTTON,
  rowClassName = 'flex gap-2',
}) => {
  const [shown, setShown] = React.useState(false);
  const secret = field.secret === true;
  const canShow = secret && field.revealable === true;
  const keyboard = keyboardOf(field);
  const box = (
    <input
      id={id}
      ref={inputRef}
      // Masked for the same reason no door hands a secret back: nothing should
      // read one over a shoulder. A number is a number here too (0072).
      type={secret && !shown ? 'password' : field.numeric === true ? 'number' : 'text'}
      inputMode={keyboard}
      autoComplete={field.autoComplete === 'username' ? 'username' : 'off'}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      required={heldByTheBrowser === true ? true : undefined}
      aria-required={required === true && heldByTheBrowser !== true ? true : undefined}
      aria-describedby={describedBy}
      placeholder={placeholder}
      className={className}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    />
  );
  if (!canShow) return box;
  return (
    <div className={rowClassName}>
      {box}
      <button type="button" className={buttonClassName} aria-controls={id} onClick={() => setShown((s) => !s)}>
        {shown ? words.hide : words.show}
      </button>
    </div>
  );
};
