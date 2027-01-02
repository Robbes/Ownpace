// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * What the three queues mean, and what can be done about their rows, in the
 * words of the person working through them: English and Dutch side by side
 * (the owner, 2026-10-18, option A of the UX sweep's word choices).
 *
 * The queues' `whatThisMeans` and `howToResolve` (`operating-contract.ts`)
 * are the operator's. They name the API paths and fields a script or an
 * appliance's owner calls, and the API keeps serving them unchanged
 * (ADR-0026). Until this file the screens showed that text too, under *What
 * this means and what you can do*, and a tester read
 * `POST /mappings/{mappingId}/moves/{naturalKeyHash}/keep` and
 * `toNaturalKeyHash` beneath a Dutch heading.
 *
 * Shared, not in the web app's dictionary, for the reason
 * `DELETE_BY_HAND_WARNING_NL` is (`docs/i18n-prose-boundary.md`, class 4): the
 * words in front of the destructive path have one source, next to the
 * operator's, so a change to what an action does is made beside both. Update
 * BOTH languages or neither.
 *
 * Each option is labelled with the name the screen gives the button (or the
 * section) it is about, so a reader can find what the sentence talks about.
 * `apps/web/src/components/queues/primitives.unit.test.tsx` holds every
 * label to the screen's own words, in both languages.
 */

/** Something a person can do about a queue's rows, named as the screen names it. */
export interface QueueGuidanceOption {
  /** The button's (or the section's) name, as the screen draws it. */
  readonly label: string;
  /** What it does: the sentence after the label's colon. */
  readonly text: string;
}

/** What a queue means and what can be done about it, for the person reading it. */
export interface QueueGuidance {
  /** What the rows are. Absent where the page's own title already says it. */
  readonly meaning?: string;
  readonly options: readonly QueueGuidanceOption[];
  /** A last sentence, after the options: what can be done outside Ownpace. */
  readonly closing?: string;
}

/** The queues that carry guidance. */
export type GuidedQueue = 'deletions' | 'moves' | 'failures';

/** The languages a customer reads the app in (ADR-0013). */
export type GuidanceLocale = 'en' | 'nl';

export const QUEUE_GUIDANCE: Readonly<
  Record<GuidedQueue, Readonly<Record<GuidanceLocale, QueueGuidance>>>
> = {
  deletions: {
    en: {
      meaning:
        'These items were deleted in the old account. The new account still has its copy, and nothing is ' +
        'deleted there unless you choose so.',
      options: [
        { label: 'Keep our copy', text: 'the copy stays in the new account. This is usually the right answer.' },
        {
          label: 'Delete it here too',
          // *Assumed* is the chip an `inferred` deletion carries
          // (`evidence.inferred` in the web app's dictionary).
          text:
            'the copy in the new account is deleted as well, after you confirm it. This never works for an ' +
            'item marked Assumed.',
        },
        {
          // One press for the rows above (workplan 0164 T3; ADR-0024,
          // amended 2026-11-21), each decided by itself.
          label: 'Delete all of these here too',
          text:
            'the same, for every row that has its own delete button, one after another, after one ' +
            'confirmation that names how many. Each is checked by itself first; one that is refused stays ' +
            'here, with the reason. A refusal that speaks for all of them, or a delete that did not ' +
            'answer, stops the rest.',
        },
        { label: 'Do nothing', text: 'the row stays here and nothing happens.' },
      ],
    },
    nl: {
      meaning:
        'Deze items zijn in het oude account verwijderd. Het nieuwe account heeft de kopie nog, en daar ' +
        'wordt niets verwijderd tenzij u daarvoor kiest.',
      options: [
        {
          label: 'Behoud de kopie',
          text: 'de kopie blijft in het nieuwe account staan. Meestal is dit het juiste antwoord.',
        },
        {
          label: 'Verwijder het hier ook',
          text:
            'de kopie in het nieuwe account wordt ook verwijderd, nadat u dat hebt bevestigd. Dit kan ' +
            'nooit voor een item met het label Vermoeden.',
        },
        {
          label: 'Verwijder deze allemaal hier ook',
          text:
            'hetzelfde, voor elke regel met een eigen verwijderknop, de een na de ander, na één ' +
            'bevestiging die zegt hoeveel. Elk wordt eerst afzonderlijk gecontroleerd; wat wordt geweigerd, ' +
            'blijft hier staan, met de reden. Een weigering die voor allemaal geldt, of een verwijdering die ' +
            'geen antwoord gaf, stopt de rest.',
        },
        { label: 'Niets doen', text: 'de regel blijft hier staan en er gebeurt niets.' },
      ],
    },
  },
  moves: {
    en: {
      meaning:
        'These items have another place or name in the old account than our copy. In the new account they ' +
        'are still where we put them.',
      options: [
        { label: 'Leave it where it is', text: 'nothing changes on either side.' },
        {
          label: 'Remove the old copy (files only)',
          text:
            'the file is already in its new folder in the new account; this deletes the copy in the old ' +
            'folder.',
        },
        {
          // One press for all of them (workplan 0058 T31), for the files of which it is sure.
          label: 'Remove all old copies',
          text:
            'the same for every file of which the number in the old account and the content say that both ' +
            'copies are the same file. You press once, and confirm how many there are. The next passes ' +
            'remove them one by one. What is not sure stays here, with the reason. Folders that are left ' +
            'empty stay as well.',
        },
      ],
      closing: 'Or move it yourself in the new account, then press Leave it where it is.',
    },
    nl: {
      meaning:
        'Deze items hebben in het oude account een andere plek of naam dan onze kopie. In het nieuwe ' +
        'account staan ze nog waar wij ze neerzetten.',
      options: [
        { label: 'Laat staan', text: 'aan geen van beide kanten verandert iets.' },
        {
          label: 'Verwijder de oude kopie (alleen bestanden)',
          text:
            'het bestand staat al in de nieuwe map in het nieuwe account; dit verwijdert de kopie in de ' +
            'oude map.',
        },
        {
          label: 'Verwijder alle oude kopieën',
          text:
            'hetzelfde voor elk bestand waarvan het nummer in het oude account en de inhoud zeggen dat beide ' +
            'kopieën hetzelfde bestand zijn. U drukt één keer en bevestigt hoeveel het er zijn. De volgende ' +
            'rondes verwijderen ze een voor een. Wat niet zeker is, blijft hier staan, met de reden. Mappen ' +
            'die leeg achterblijven, blijven ook staan.',
        },
      ],
      closing: 'Of verplaats het zelf in het nieuwe account en druk daarna op Laat staan.',
    },
  },
  failures: {
    en: {
      options: [
        { label: 'Try again', text: 'the next pass tries this item again. Use it once the cause is fixed.' },
        {
          label: 'Migrate without it',
          text:
            'the migration goes on without this item, and it no longer counts as failed. This cannot be ' +
            'undone.',
        },
        {
          label: 'Still trying',
          text: 'these are tried again by themselves on every pass. You need not do anything.',
        },
      ],
    },
    nl: {
      options: [
        {
          label: 'Probeer opnieuw',
          text: 'de volgende ronde probeert dit item opnieuw. Gebruik dit als de oorzaak is opgelost.',
        },
        {
          label: 'Migreer zonder dit item',
          text:
            'de migratie gaat verder zonder dit item, en het telt niet meer als mislukt. Dit kunt u niet ' +
            'terugdraaien.',
        },
        {
          label: 'Wordt nog geprobeerd',
          text: 'deze worden elke ronde vanzelf opnieuw geprobeerd. U hoeft niets te doen.',
        },
      ],
    },
  },
};

/**
 * A queue's guidance in the reader's language: Dutch for `nl`, English for
 * anything else, as the rest of the app falls back.
 */
export function queueGuidance(queue: GuidedQueue, locale: string): QueueGuidance {
  return QUEUE_GUIDANCE[queue][locale === 'nl' ? 'nl' : 'en'];
}
