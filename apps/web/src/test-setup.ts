// Copyright 2026 The Ownpace authors (Apache-2.0)

// Vitest setup for web component tests: registers @testing-library/jest-dom
// matchers (toBeInTheDocument, etc.) and clears the DOM between tests.
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { confirmGuard } from './components/queues/confirm-guard.ts';

afterEach(() => {
  cleanup();
});

// A two-press button ignores a confirming click within 800 ms of arming
// (workplan 0173 T0). Component tests press both in the same tick to test
// what the press DOES; the guard has its own tests, which set it back
// (`components/queues/primitives.unit.test.tsx`).
confirmGuard.ms = 0;

// jsdom has no layout, so its `window.scrollTo` only prints "Not implemented".
// The app sends the page to the top on every wizard step and every new page
// (workplan 0145 T3 (a)), so every test that walks the wizard or follows a
// link printed that line, 83 times for the wizard's files alone. A test that
// asks where the page went spies on this (`a-step-that-starts-at-the-top`).
// Through `globalThis`, which is the window here: this file is also in the
// root program, which has no DOM lib.
Object.defineProperty(globalThis, 'scrollTo', {
  configurable: true,
  writable: true,
  value: () => {},
});

// And no `scrollIntoView` at all, for the same reason. The chooser on the
// Accounts page brings the picked card to the top of the window
// (`FrontDoorChooser`), so every test that picks a card would stop there. A
// test that asks what was brought into view puts its own function here
// (`a-state-said-in-words`), as the tests of the guide and of *Invoice
// details* did before this stood here.
const elementPrototype = (globalThis as { Element?: { prototype: object } }).Element?.prototype;
if (elementPrototype !== undefined && !('scrollIntoView' in elementPrototype)) {
  Object.defineProperty(elementPrototype, 'scrollIntoView', {
    configurable: true,
    writable: true,
    value: () => {},
  });
}
