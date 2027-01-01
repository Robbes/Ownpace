// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE WRITER AT A TIME FOR ONE LETTER (0092 T38, 2027-01-01).
 *
 * Somebody brings two old mailboxes to one new one, and much of the mail is in both: one was forwarded to the other for
 * years. Two passes run at once, and each asks the new mailbox for a letter before it puts it there. Between that question
 * and the end of the write lies the upload of the whole letter, and meanwhile the other pass asks the same and hears the
 * same. The pass that is behind finds what the other brought, so it has less to do and catches up. From there on the two
 * keep pace, and nearly every letter arrives twice: 339 of 400, with two passes that started together.
 *
 * A mail server takes a second copy of a letter without a word, over IMAP and over JMAP. A write to a calendar, an address
 * book or a folder says that nothing may be there yet, and the server holds it to that, except at the very same moment. So
 * those writes take turns as well, each for the one address it writes to (`dav-first-write.ts`, T43).
 *
 * So whoever writes a letter takes its turn for it first, and looks when it has it. Within one process that is the list
 * below. In the managed edition each pass is a process of its own, and the worker that started them has the list
 * (`packages/scheduler/src/pg-boss/run-in-child.ts`).
 *
 * A turn says as well whether somebody else writes to that account at the moment. A writer that is alone need not ask the
 * server before every letter what others put there.
 */

/** Who asks for which turn. */
export interface TurnAsked {
  /** The account that is written to, by the name one signs in with there. */
  readonly account: string;
  /** The letter, by its Message-ID. */
  readonly letter: string;
  /** The writer, by a name of its own (`aNameForAWriter`). */
  readonly writer: string;
}

export interface Turn {
  /** Somebody else writes to this account as well, or did in the last minute. */
  readonly othersWrite: boolean;
  /** The turn is over, and the next one who waits has it. Saying so twice changes nothing. */
  readonly over: () => void;
}

/** Waits until it is this one's turn. */
export type TakeTurn = (asked: TurnAsked) => Promise<Turn>;

/**
 * How often a writer that is alone asks the server what came in: mail is delivered to the account, or forwarded by the
 * old one, while the first copy runs.
 */
export const LOOK_AGAIN_AFTER_MS = 10_000;

/**
 * How long a writer counts as writing after it last asked for a turn or ended one. Well over `LOOK_AGAIN_AFTER_MS`: then
 * what a writer put there before it stopped counting was there at every other writer's last look.
 */
const STILL_AT_IT_MS = 60_000;

/** The list of one process. Whoever asks first goes first. */
export function turnsOfThisProcess(now: () => number = () => Date.now()): TakeTurn {
  const lastInLine = new Map<string, Promise<void>>();
  const lastSeen = new Map<string, Map<string, number>>();

  /** Notes that this writer is at work in its account. Says whether others are. */
  const atWork = ({ account, writer }: TurnAsked): boolean => {
    const writers = (lastSeen.get(account) ?? new Map<string, number>()).set(writer, now());
    lastSeen.set(account, writers);
    for (const [who, at] of writers) if (now() - at > STILL_AT_IT_MS) writers.delete(who);
    return writers.size > 1;
  };

  return async (asked) => {
    const place = JSON.stringify([asked.account, asked.letter]);
    const before = lastInLine.get(place);
    let end!: () => void;
    const mine = new Promise<void>((resolve) => {
      end = resolve;
    });
    lastInLine.set(place, mine);
    atWork(asked);
    await before;
    return {
      othersWrite: atWork(asked),
      over: () => {
        atWork(asked);
        if (lastInLine.get(place) === mine) lastInLine.delete(place);
        end();
      },
    };
  };
}

let take: TakeTurn = turnsOfThisProcess();

/** Who gives out the turns from now on: for a process that is one of several. */
export function takeTurnsFrom(giver: TakeTurn): void {
  take = giver;
}

/** Runs `work` in this writer's turn for this letter. */
export async function inTurn<T>(asked: TurnAsked, work: (turn: Pick<Turn, 'othersWrite'>) => Promise<T>): Promise<T> {
  const turn = await take(asked);
  try {
    return await work(turn);
  } finally {
    turn.over();
  }
}

/** A name no other writer has, in this process or in another. */
export function aNameForAWriter(): string {
  return globalThis.crypto.randomUUID();
}
