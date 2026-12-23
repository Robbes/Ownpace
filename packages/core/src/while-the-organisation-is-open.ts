// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WORK ALREADY RUNNING WHEN THE ACCOUNT CLOSES STOPS BETWEEN ITS STEPS
 * (workplan 0139 T7; terms briefing, precondition B; `site/legal/README.md`,
 * *Nothing uses your access after closing*), AND SO IT DOES WHEN THE PERSON
 * WHO GAVE THE ACCESS TAKES IT BACK (2026-12-23).
 *
 * Since #1320 nothing new starts for a closed organisation: the tick starts no
 * pass, a pass under way stops starting new items within about fifteen seconds
 * and finishes the ones it has begun (it hears the close from inside a data
 * type since 2026-09-29, through `PassClock.whyItStops`), and the builders of
 * every reader refuse. A verification, a confirmation or a discovery that was
 * already running had built its readers before the close, so the builders'
 * refusal never reached it; the close asks the orchestrator to cancel sync
 * passes only (`close-account.ts`). Each read on to its end with the stored
 * access.
 *
 * So each asks, between its steps, whether its migration's access has ended:
 * the verification before each listing of a target (`runVerification`) and
 * before each sample it downloads (`createRealVerificationDeps`), the
 * confirmation before each item it reads the target for
 * (`runConfirmationPass`), the discovery before each collection it lists
 * (`discoverSource`). The step in flight when the close lands finishes, and
 * no other begins. A step is a listing with all its pages, one download, or
 * one item; a file source's walk of its folder tree (`listFolders`) comes
 * before the discovery's first question, and runs to its end.
 *
 * Until 2026-12-23 the question was about the close alone. A sync pass has
 * always stopped for a grant taken back as well (0108 T8 (c)); these three
 * read on with the access that had just been taken back.
 *
 * The question is the CALLER's, because the answer lives in the ledger and
 * this package does not reach for one (`accessEndedNow` in `@openmig/ledger`
 * is the managed worker's and the orchestration's answer). Left out, nobody
 * asks: the appliance's one organisation is always open, and it has no grants
 * to take back.
 */

import { CredentialRefusalError, accessEndedRefusal, type AccessEnded } from '@openmig/shared';

/** Has the migration's access ended, and why? A fresh read each time it is asked; null while it stands. */
export type AccessEndedNow = () => Promise<AccessEnded | null>;

/**
 * Throw the builders' own refusal once the access has ended.
 *
 * The same refusal the builders throw (`refuseAClosedOrganisation`,
 * `refuseAWithdrawnGrant`), with the same code and the same sentence in both
 * languages, so a run stopped between its steps records what a run started
 * afterwards records: no verdict, and the reason. The close's is without the
 * days, which are the managed edition's.
 */
export async function refuseOnceAccessEnded(ask: AccessEndedNow | undefined): Promise<void> {
  const ended = (await ask?.()) ?? null;
  if (ended !== null) throw new CredentialRefusalError(accessEndedRefusal(ended));
}
