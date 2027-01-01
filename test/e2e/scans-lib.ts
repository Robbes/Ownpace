// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// Three scans under one Message-ID (workplan 0092 T17), for the gates that walk them: the
// hands of their owner in the two mailboxes, each one line of `several-emails-under-one-id.mjs`.

import { execFileSync } from 'node:child_process';
import { SOURCE_IMAP_PASSWORD, STALWART_IMAPS_PORT, TARGET_JMAP_PASSWORD } from './apply-deletion-lib.ts';

type Account = 'old' | 'new';

/** The scans of one run, under a Message-ID of its own, so that nothing else here reads or counts them. */
export function scansOf(run: string): {
  /** What a person does in one of the two accounts, or sees there. */
  readonly hand: (account: Account, ...what: ReadonlyArray<string | number>) => string;
  /** Which of them an account holds outside its bin, in whatever folder, one of each number that it holds twice too. */
  readonly in: (account: Account) => number[];
} {
  const hand = (account: Account, ...what: ReadonlyArray<string | number>): string =>
    execFileSync('node', ['test/e2e/several-emails-under-one-id.mjs', ...what.map(String)], {
      encoding: 'utf8',
      env: {
        ...process.env,
        IMAP_HOST: '127.0.0.1',
        IMAP_PORT: STALWART_IMAPS_PORT,
        IMAP_TLS: 'true',
        IMAP_USER: account === 'old' ? 'source@dev.local' : 'target@dev.local',
        IMAP_PASSWORD: account === 'old' ? SOURCE_IMAP_PASSWORD : TARGET_JMAP_PASSWORD,
        MESSAGE_ID: `<${run}@scans.example>`,
      },
    }).trim();
  return {
    hand,
    in: (account) => {
      const [outsideTheBin] = hand(account, 'list').split('; in the bin: ');
      return [...outsideTheBin!.matchAll(/(\d+) (?:un)?read/g)].map(([, n]) => Number(n)).sort((a, b) => a - b);
    },
  };
}
