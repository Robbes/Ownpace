// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FAULT THAT LEFT A BLANK PAGE (workplan 0145).
 *
 * React takes the whole tree away when a component throws and nothing above it
 * catches, and nothing in the app did. So one fault anywhere was a white page,
 * and so was a deploy: the Billing screen and the two notes at *Start* are
 * files of their own, and a tab left open across a deploy asks for a name that
 * is gone.
 *
 * This holds that the catching is THERE: around the app (`App.tsx`), around
 * the Billing screen (`AppRoutes.tsx`) and around each note. What it says, and
 * when the page reloads by itself, is
 * `components/a-part-that-did-not-load.unit.test.tsx`'s. The last test holds
 * that the next part somebody loads on its own is caught too: there is one way
 * to do it, `lazyPart`, which brings the catching with it.
 */

import type { ReactNode } from 'react';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Which file is gone in a test; every other loads. */
const { gone } = vi.hoisted(() => ({ gone: { billing: false, ceiling: false, paths: false } }));

vi.mock('./pages/Billing.tsx', () => {
  if (gone.billing) throw new Error('Failed to fetch dynamically imported module');
  return { default: () => <div>screen:billing</div> };
});
vi.mock('./components/CeilingAtStart.tsx', () => {
  if (gone.ceiling) throw new Error('Failed to fetch dynamically imported module');
  return { default: () => <div>note:ceiling</div> };
});
vi.mock('./components/PathsAtStart.tsx', () => {
  if (gone.paths) throw new Error('Failed to fetch dynamically imported module');
  return { default: () => <div>note:paths</div> };
});
vi.mock('./stores/auth-store.ts', () => {
  const state = { isAuthenticated: true, user: null, logout: () => {}, operator: false, tenantCount: 1 };
  return { useAuthStore: (selector?: (s: typeof state) => unknown) => (selector ? selector(state) : state) };
});
vi.mock('./components/AcceptanceGate.tsx', () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

/** The site serves this page's own build: what it says here is not what is asked. */
const NOT_LOADED = 'This part of the page could not be loaded.';
const WRONG = 'Something went wrong on this page.';
const RELOAD = 'Reload the page';

beforeEach(() => {
  gone.billing = gone.ceiling = gone.paths = false;
  vi.resetModules();
  window.localStorage.setItem('ownpace.locale', 'en');
  window.sessionStorage.clear();
  // Nothing here reaches a server: every read is refused.
  vi.stubGlobal('fetch', vi.fn(async () => new Response('Not found', { status: 404 })));
  // React writes every fault it hands to a boundary to the console.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.doUnmock('./AppRoutes.tsx');
});

describe('a fault anywhere in the app', () => {
  it('is said, with a way out, where the page used to be', async () => {
    vi.doMock('./AppRoutes.tsx', () => ({
      default: () => {
        throw new Error('the words of an error');
      },
    }));
    const { default: App } = await import('./App.tsx');
    render(<App />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(WRONG);
    expect(screen.getByRole('button', { name: RELOAD })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('the words of an error');
  });
});

describe('a file of the build before, gone after a deploy', () => {
  it('leaves the Billing page its frame and its heading, and says so', async () => {
    gone.billing = true;
    const { default: AppRoutes } = await import('./AppRoutes.tsx');
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/billing']}>
          <AppRoutes />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(NOT_LOADED);
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Billing']);
    expect(screen.getByRole('button', { name: RELOAD })).toBeInTheDocument();
    // The menu is still there, so every other page is one press away.
    expect(screen.getByRole('link', { name: 'Migrations' })).toBeInTheDocument();
  });

  it.each(['ceiling', 'paths'] as const)('leaves the page around the %s note at Start as it was', async (which) => {
    gone[which] = true;
    const { CeilingAtStartNote } = await import('./components/CeilingAtStartNote.tsx');
    const { PathsAtStartNote } = await import('./components/PathsAtStartNote.tsx');
    render(
      <main>
        {which === 'ceiling' ? (
          <CeilingAtStartNote bytes={1} />
        ) : (
          <PathsAtStartNote mappingIds={['m-1']} disabled={false} onAsking={() => {}} onStart={() => {}} />
        )}
        <button type="button">Start</button>
      </main>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(NOT_LOADED);
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
  });
});

describe('the next part somebody loads on its own', () => {
  const SRC = import.meta.dirname;
  const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => ({ file: relative(SRC, join(SRC, f)), code: readFileSync(join(SRC, f), 'utf8') }));

  it('goes through lazyPart, which catches for it', () => {
    const lazies = sources.filter(({ code }) => /\blazy\(/.test(code)).map(({ file }) => file);
    expect(lazies, 'a part loaded with React.lazy has no boundary around it: use lazyPart').toEqual(['components/lazy-part.tsx']);

    const loads = sources.flatMap(({ file, code }) => [...code.matchAll(/^(?!\s*(?:\*|\/\/)).*\bimport\(/gm)].map((m) => ({ file, line: m[0] })));
    expect(loads.map(({ file }) => file).sort()).toEqual([
      'AppRoutes.tsx',
      'components/CeilingAtStartNote.tsx',
      'components/PathsAtStartNote.tsx',
    ]);
    for (const { file, line } of loads) expect(line, `${file} loads a part outside lazyPart`).toMatch(/lazyPart\(\(\) => import\($/);
  });
});
