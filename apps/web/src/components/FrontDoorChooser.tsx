// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The front door: grouped cards with an icon, a name, a hint, and a family
 * heading, so Microsoft 365's two methods and Google's products read as one
 * account each (workplan 0107; owner remark 2026-09-01).
 *
 * The wizard drew it first, and the Accounts page's add-form drew "the same
 * authority" as a drop-down: same ids, same grouping, and to a person two
 * different products. Extracted verbatim, so both rendered one component,
 * which is the only way two screens stop drifting apart. The wizard has
 * retired since (0153 D5), and the Accounts page draws it.
 *
 * A PICKED CARD STANDS ALONE (the owner, 2026-12-24: *"it is weird to select
 * a provider, and find the fields to fill in way at the bottom"*). The
 * Accounts page drew its form under the whole list: some fifteen cards, one
 * under the other on a phone, so the fields began two or three screens below
 * the card that was pressed. A pick now folds the list away: the picked card
 * is drawn alone, with a button under it that opens the list again, and
 * whatever the door draws next begins right under it. The pick moves the page
 * so that card is at the top of the window, with focus on it; opening the
 * list again puts focus on its first card.
 *
 * WHAT A FAMILY NEEDS COMES FIRST (workplan 0189 T12, finding F11; the
 * owner's yes on 2026-12-29). The list drew every card, sorted by technique,
 * and somebody who looked for their provider met *Via the Graph API* second.
 * Now the cards of `FIRST_CARDS` stand first, with no heading between them,
 * and the rest are under *More ways to connect*, closed until somebody opens
 * it. Plan 0107's groups and families still sort what is under it.
 */
import React from 'react';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import { FRONT_DOOR_GROUPS, partitionFrontDoor, providerDisplayName, sourceCardIsExperimental } from '@openmig/shared';
import { useLocale } from '../i18n/index.tsx';
import { ExperimentalTag, ExperimentalWhy } from './ExperimentalTag.tsx';
import { FamilyIcon, FrontDoorIcon } from './FrontDoorIcon.tsx';
import { cardsInTwoParts, type FrontDoorCard } from './front-door-cards.ts';
import { providerName } from './ProviderTile.tsx';

export interface FrontDoorChooserProps<C extends FrontDoorCard> {
  readonly cards: ReadonlyArray<C>;
  /**
   * Which side these cards are for. Required, so no door can forget it: a
   * SOURCE card that has not yet met a real account carries the Experimental
   * tag (workplan 0131 T2), and whether a target should is still open (0131
   * open question 5), so a target card never does. Ids alone cannot say it:
   * `imap` is a card on both sides.
   */
  readonly role: 'source' | 'target';
  /** The picked card's id; empty, or an id none of these cards has, draws the list. */
  readonly selectedId: string;
  readonly onPick: (card: C) => void;
  /** The button under the picked card: the door forgets its pick, and the list is drawn again. */
  readonly onChooseAnother: () => void;
  /** Tailwind columns for the card grid. */
  readonly gridClass: string;
}

export function FrontDoorChooser<C extends FrontDoorCard>({
  cards,
  role,
  selectedId,
  onPick,
  onChooseAnother,
  gridClass,
}: FrontDoorChooserProps<C>): React.ReactElement {
  const { t, locale } = useLocale();
  const { first, more } = cardsInTwoParts(cards, role);
  const grouped = partitionFrontDoor(more, (c) => c.id);
  // Kept while a picked card stands alone, so the list comes back as it was left.
  const [moreOpen, setMoreOpen] = React.useState(false);
  const moreId = React.useId();
  const picked = cards.find((c) => c.id === selectedId);
  const alone = picked !== undefined;
  const chosen = React.useRef<HTMLDivElement>(null);
  const list = React.useRef<HTMLDivElement>(null);
  /**
   * Which press of the person's own changed what is drawn. Only such a press
   * moves the page and the focus: a door that opens on the card it remembered,
   * or forgets its pick for a reason of its own, leaves both where they are.
   */
  const pressed = React.useRef<'card' | 'another' | null>(null);
  // Before the window is drawn again, so nobody sees the shorter page at the
  // place the long one was left.
  React.useLayoutEffect(() => {
    const press = pressed.current;
    pressed.current = null;
    if (press === 'card' && alone) {
      // The card that was pressed is gone from where it was, and the page is
      // some screens shorter: the picked card goes to the top of the window,
      // so what the door draws under it is what the person sees next.
      chosen.current?.focus({ preventScroll: true });
      chosen.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    if (press === 'another' && !alone) {
      list.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    }
  }, [alone]);
  // A card's name in the reader's language: Dutch writes a few its own way
  // (`providerDisplayName`: *Google-account*), and every other card keeps the
  // name it was given. A server somebody leaves is named as its tile in *Start
  // a migration* is: *Calendar server (CalDAV)*.
  const nameOf = (card: FrontDoorCard): string | undefined => {
    if (card.nameKey) return t(card.nameKey);
    if (role === 'source' && FRONT_DOOR_GROUPS[card.id] === 'protocol') return providerName(card.id, role, locale);
    const named = providerDisplayName(card.id, locale);
    return named !== providerDisplayName(card.id, 'en') ? named : card.name;
  };
  const grid = `grid grid-cols-1 gap-4 ${gridClass}`;
  const experimentalHere = (card: FrontDoorCard): boolean => role === 'source' && sourceCardIsExperimental(card.id);

  /** What a card says: its icon, its name with the tag's word, and its hint. */
  const face = (card: FrontDoorCard, mark: boolean): React.ReactElement => (
    <div className="flex items-start gap-3">
      <FrontDoorIcon type={card.id} />
      <div>
        <p className="font-medium text-gray-900">
          {nameOf(card)}
          {experimentalHere(card) && <ExperimentalTag />}
        </p>
        <p className="text-sm text-gray-500 mt-1">{t(card.hintKey)}</p>
      </div>
      {mark && <Check aria-hidden="true" data-picked-mark="" className="ml-auto h-5 w-5 shrink-0 text-blue-700" />}
    </div>
  );

  /**
   * THE PICKED CARD SAYS SO, NOT ONLY IN BLUE (0145 T2). It stands alone, in
   * a group a screen reader calls *Chosen: …*, which is where focus goes; and
   * it carries a check mark beside its name, a shape, for somebody who cannot
   * tell the two light colours apart. The mark is hidden from the name, which
   * the group's own already says. It is no button any more: it is what was
   * chosen, and the choice is the button under it.
   *
   * `scroll-mt-28` keeps the card, and the door's word above it that says
   * what it is, clear of the layout's header, which stays at the top of the
   * window.
   */
  if (picked !== undefined) {
    return (
      <div
        ref={chosen}
        tabIndex={-1}
        role="group"
        aria-label={t('account.chosen', { provider: nameOf(picked) ?? picked.id })}
        data-chosen-card={picked.id}
        className="scroll-mt-28 focus:outline-none"
      >
        <div className="p-4 border-2 rounded-lg border-blue-500 bg-blue-50">{face(picked, true)}</div>
        {experimentalHere(picked) && <ExperimentalWhy />}
        <button
          type="button"
          onClick={() => {
            pressed.current = 'another';
            onChooseAnother();
          }}
          className="mt-3 min-h-[44px] px-4 py-2 border border-gray-300 rounded-lg text-gray-800 hover:bg-gray-50"
        >
          {t('account.chooseAnother')}
        </button>
      </div>
    );
  }

  /**
   * One chooser card — the body every group renders identically.
   *
   * The card is a `<button>` inside a cell of its own, so that an experimental
   * card's fold can sit BESIDE it (0131 T2, 0145 T2): the tag's word is inside
   * the button and part of its name, and the why folds under it, outside, where
   * it can be opened without picking the card. The button fills what its cell
   * leaves: a row of untagged cards stays one height, and a tagged card's
   * button ends a fold's height above an untagged neighbour's, with the fold
   * under it.
   */
  const renderCard = (raw: C): React.ReactElement => (
    <div key={raw.id} className="flex flex-col">
      <button
        type="button"
        data-card={raw.id}
        onClick={() => {
          pressed.current = 'card';
          onPick(raw);
        }}
        className="w-full flex-1 p-4 border-2 rounded-lg text-left transition-colors border-gray-200 hover:border-gray-300"
      >
        {face(raw, false)}
      </button>
      {experimentalHere(raw) && <ExperimentalWhy />}
    </div>
  );

  /*
   * Under the fold the cards render through the shared partition (0107 T1):
   * a provider's cards first, with a heading for each family, because *Via
   * IMAP* says nothing without *Microsoft 365* above it, and then *Any server,
   * by protocol*.
   */
  const Fold = moreOpen ? ChevronDown : ChevronRight;
  return (
    <div ref={list} className="space-y-5">
      {first.length > 0 && <div className={grid}>{first.map(renderCard)}</div>}
      {more.length > 0 && (
        <div>
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-controls={moreOpen ? moreId : undefined}
            onClick={() => setMoreOpen((open) => !open)}
            className="flex min-h-[44px] w-full items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-left text-gray-800 hover:bg-gray-50"
          >
            <Fold className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />
            {t('account.moreWays')}
          </button>
          {moreOpen && (
            <div id={moreId} className="mt-4 space-y-5">
              {(grouped.families.length > 0 || grouped.providers.length > 0) && (
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">{t('account.group.provider')}</h4>
                  <div className="space-y-3">
                    {grouped.families.map((family) => (
                      <div key={family.id}>
                        <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-gray-500 mb-2">
                          <FamilyIcon family={family.id} />
                          {family.label}
                        </p>
                        <div className={grid}>{family.members.map(renderCard)}</div>
                      </div>
                    ))}
                    {grouped.providers.length > 0 && (
                      <div className={grid}>{grouped.providers.map(renderCard)}</div>
                    )}
                  </div>
                </div>
              )}
              {grouped.protocols.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">{t('account.group.protocol')}</h4>
                  <div className={grid}>{grouped.protocols.map(renderCard)}</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
