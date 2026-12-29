// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE LINK FOR THE WHOLE JOURNEY (ADR-0035, amended 2026-11-26; workplan 0176
 * T4, §8; the owner, 2026-11-26: *"Yes, we work with one link."*).
 *
 * A person was sent two addresses. One asked for permission and said *this
 * link will not work again* once it was used. The other showed how far the
 * copying was. Somebody kept the first, opened it a week later, and read that
 * it no longer worked.
 *
 * This is the one address. It draws one of the two pages there already were:
 *
 * - **the steps that ask** (`Grant`), while an account of theirs waits;
 * - **their progress page** (`View`), once nothing waits, and after the
 *   link's ask date.
 *
 * WHICH, THE SERVER SAYS WITH THEIR PAGE (`asks`, `GET /api/view/…`). The
 * page asks that door first: it answers for as long as the link lives. The
 * door that asks refuses after the ask date, and a page that knocked there
 * on every opening would log a refusal each time somebody looked at their
 * progress.
 *
 * EACH HALF HAS A WAY TO THE OTHER while both have something to say
 * (`one-link.ts`). Somebody who connected one account of two can see how far
 * it is, at `…/progress`, which is always the progress page. And that page
 * says how many accounts still wait, with the way back.
 *
 * A link sent before keeps its own address and its own page. Nothing here is
 * reached through `/grant/…` or `/view/…`.
 */
import React from 'react';
import { useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { viewApi, isPersonView } from '../services/view-service.ts';
import Grant from './Grant.tsx';
import View from './View.tsx';
import PersonGrantOnePage from './PersonGrantOnePage.tsx';
import { OneLinkContext, type OneLinkWays } from './one-link.ts';

const OneLink: React.FC<{ readonly half?: 'progress' }> = ({ half }) => {
  const { link } = useParams<{ link: string }>();
  const queryClient = useQueryClient();
  // The person's page decides, and the progress half reads the same answer.
  const view = useQuery({
    queryKey: ['view', link],
    queryFn: () => viewApi.read(link!),
    enabled: Boolean(link),
    retry: false,
  });
  const person = view.data && isPersonView(view.data) ? view.data : null;
  const waiting = person?.asks?.accounts ?? 0;
  const again = person?.asks?.again ?? 0;
  // The last account was connected on the steps themselves: the page is the
  // person's own from that moment, while it reads itself again.
  const [connectedHere, setConnectedHere] = React.useState(false);
  const allConnected = React.useCallback(() => {
    setConnectedHere(true);
    void queryClient.invalidateQueries({ queryKey: ['view', link] });
  }, [queryClient, link]);

  const ways = React.useMemo<OneLinkWays | null>(
    () => (link ? { link, waiting: connectedHere ? 0 : waiting, again: connectedHere ? 0 : again, allConnected } : null),
    [link, waiting, again, connectedHere, allConnected],
  );
  const asks = half !== 'progress' && !connectedHere && waiting > 0;
  return <OneLinkContext.Provider value={ways}>{asks ? <Grant /> : <View />}</OneLinkContext.Provider>;
};

/**
 * The one link's three addresses: the page, its progress half by name, and
 * everything the steps say on one page, which prints. Public and outside the
 * chrome, as the older pages are: the link in the path is the credential.
 */
export const ONE_LINK_ROUTES = [
  { path: '/link/:link', element: <OneLink /> },
  { path: '/link/:link/progress', element: <OneLink half="progress" /> },
  { path: '/link/:link/all', element: <PersonGrantOnePage /> },
] as const;

export default OneLink;
