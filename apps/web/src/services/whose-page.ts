// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHOSE PAGE THIS IS, SAID WITH EVERY REQUEST (workplan 0099, 2026-12-24).
 *
 * The sign-in is a cookie, and every tab of a browser sends the same one. When
 * somebody else signed in in a second tab, the first one's pages stayed as they
 * were and each press on them was the second one's: an account typed there was
 * saved in the second one's organisation. So a page names the person it was
 * opened by, and the API refuses a request whose sign-in is somebody else's
 * (409 `somebody_else_signed_in`, `apps/api/src/middleware/auth.ts`).
 *
 * EVERY CLIENT A SIGNED-IN PAGE READS WITH TAKES THIS
 * (`scripts/a-sentence-two-files-must-agree-on.unit.test.ts` holds them to it).
 * Not the calls that start, read and end a sign-in (`signInClient`), which are
 * about whoever signs in; nor a link's, whose link is the whole credential; nor
 * the report of an answer a page could not read (`unreadable-answer.ts`), which
 * holds nobody's data and changes nothing of anybody's.
 *
 * No import from `api.ts`, which imports this.
 */
import type { AxiosInstance } from 'axios';
import { SIGNED_IN_AS_HEADER, SOMEBODY_ELSE_SIGNED_IN } from '@openmig/shared';
import { useAuthStore } from '../stores/auth-store.ts';

/** The person this page was opened by, as a request says it; nothing where nobody signed in. */
export function whosePage(): Readonly<Record<string, string>> {
  const id = useAuthStore.getState().user?.id;
  return id ? { [SIGNED_IN_AS_HEADER]: id } : {};
}

const listeners = new Set<() => void>();

/** Be told whenever the API refuses this page as somebody else's; returns the way to stop. */
export function onSomebodyElse(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Have a client say whose page it asks for, and pass on the refusal of somebody else's. */
export function saysWhosePage(client: AxiosInstance): void {
  client.interceptors.request.use((config) => {
    for (const [name, value] of Object.entries(whosePage())) config.headers.set(name, value);
    return config;
  });
  client.interceptors.response.use(undefined, (error: unknown) => {
    const { response } = error as { response?: { status?: number; data?: { error?: unknown } } };
    if (response?.status === 409 && response.data?.error === SOMEBODY_ELSE_SIGNED_IN) {
      for (const listener of [...listeners]) listener();
    }
    return Promise.reject(error);
  });
}
