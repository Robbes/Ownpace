// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT A TAB KEEPS OF *START A MIGRATION* (workplan 0189 T13, finding F13).
 *
 * The step and every answer of the flow lived in the page's memory. A reload
 * on the third screen showed the first one again, empty. The phone's own Back
 * left for Migrations without a question, and threw away up to five screens.
 * On a phone the system's Back is the way back.
 *
 * So each screen is an entry in the browser's history (`StartMigration`), and
 * the answers are kept here, for the tab, until the flow ends, another one is
 * begun or somebody signs out (`SignOut.tsx`).
 *
 * - **For the tab only.** `sessionStorage` is this tab's, and goes with it. A
 *   second tab begins a flow of its own. Nothing is sent anywhere.
 * - **Never a password** (plan 0068's rule for the wizard this flow replaced:
 *   what is not a secret survives, and a secret never does). What is typed into
 *   an account's form is kept by its boxes' own keys, and only for a box that
 *   the one field table lists and does not call a secret (`withoutSecrets`). A
 *   key the table does not know is dropped, so a secret under a new name is
 *   not kept by default.
 * - **One flow at a time.** A flow has an id, which its history entries carry.
 *   What is kept belongs to one id. An entry of another flow, or of none,
 *   finds nothing, and the page then begins at its first screen.
 * - **Storage that throws breaks nothing.** A browser may refuse storage. The
 *   flow then works as it did before: in memory, and a reload begins again.
 */

import React from 'react';
import { credentialFieldsFor } from '@openmig/shared';

const KEY = 'ownpace.start';

/** The answers of one flow, by the name each is kept under. */
export type KeptAnswers = Readonly<Record<string, unknown>>;

interface Kept {
  readonly flow: string;
  readonly answers: KeptAnswers;
}

/** This tab's storage, or null where the browser has none or refuses it. */
function storage(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** What the tab keeps for this flow, or null: nothing kept, another flow's, or not readable. */
export function readKept(flow: string): KeptAnswers | null {
  try {
    const raw = storage()?.getItem(KEY);
    if (raw === null || raw === undefined) return null;
    const kept = JSON.parse(raw) as Partial<Kept> | null;
    if (kept === null || typeof kept !== 'object' || kept.flow !== flow) return null;
    return kept.answers !== null && typeof kept.answers === 'object' ? kept.answers : null;
  } catch {
    return null;
  }
}

function writeKept(flow: string, answers: KeptAnswers): void {
  try {
    storage()?.setItem(KEY, JSON.stringify({ flow, answers } satisfies Kept));
  } catch {
    // A full or refused storage: the flow goes on in memory.
  }
}

/** The flow is over, another one begins, or somebody signed out: nothing of it is kept any longer. */
export function forgetKept(): void {
  try {
    storage()?.removeItem(KEY);
  } catch {
    // Nothing to forget where nothing could be kept.
  }
}

/**
 * What is typed into the accounts' forms, without any secret. `typed` is by
 * side and card (`source:gmail`, `target:soverin`), as the flow keeps it. Only
 * a box that the field table lists for that card, and does not call a secret,
 * is kept.
 */
export function withoutSecrets(
  typed: Readonly<Record<string, Readonly<Record<string, string>>>>,
): Record<string, Record<string, string>> {
  const kept: Record<string, Record<string, string>> = {};
  for (const [key, values] of Object.entries(typed)) {
    const at = key.indexOf(':');
    const role = key.slice(0, at);
    if (role !== 'source' && role !== 'target') continue;
    const open = new Set(
      credentialFieldsFor(role, key.slice(at + 1))
        .filter((field) => field.secret !== true)
        .map((field) => field.key),
    );
    kept[key] = Object.fromEntries(Object.entries(values).filter(([box]) => open.has(box)));
  }
  return kept;
}

/**
 * State that the tab keeps: `React.useState`, begun from what was kept under
 * this name, and written back whenever it changes. `toKeep` says what of a
 * value is kept, where not all of it may be (`withoutSecrets`).
 *
 * The hook it answers is called once per answer, in the page's own order, as
 * any hook is.
 */
export function useKept(flow: string, restored: KeptAnswers | null) {
  const all = React.useRef<Record<string, unknown>>({ ...(restored ?? {}) });
  return function useKeptState<T>(
    name: string,
    initial: T,
    toKeep: (value: T) => unknown = (value) => value,
  ): [T, React.Dispatch<React.SetStateAction<T>>] {
    const [value, setValue] = React.useState<T>(() =>
      restored !== null && name in restored ? (restored[name] as T) : initial,
    );
    React.useEffect(() => {
      all.current[name] = toKeep(value);
      writeKept(flow, all.current);
      // `toKeep` is the same function on every render of a page.
    }, [name, value]);
    return [value, setValue];
  };
}
