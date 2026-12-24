// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE ENDING GATE (workplan 0179 T12; 0085 T9; the owner's rule of 2026-12-24,
 * *"Make sure you add features into the E2e and/or integration tests"*): an
 * owner ends the service, by `docs/selfhost-ending-the-service.md`, to its end.
 *
 * Run by `.github/workflows/e2e.yml` on both nights and every dispatch, last of
 * the gates, on the appliance they all drove: its database holds what they
 * copied, and its mapping files name real sources and targets. The commands are
 * the page's own, read from the page: on PGlite first a dry run beside the
 * running appliance, which must refuse and say how to stop it; the appliance
 * stopped; the dry run; the run, which must end in *Done*; the data deleted;
 * and the run once more, as after a wipe, which must end WITHOUT THE DATA, exit
 * 2, and never *Done*. `ending-gate-lib.ts` has the steps and what each is held
 * to, and `ending-gate-lib.unit.test.ts` runs them against a stand-in.
 *
 * What it does not prove: that Google withdraws a token. The appliance has
 * none, so Google is never asked; `packages/connectors`' revoker is held by its
 * own unit tests. Nor Windows: `windows-payload.yml` runs `forget-me.mjs` there
 * from the zip.
 *
 * Needs, from the workflow: SELFHOST_COMPOSE_FILES and SELFHOST_COMPOSE_OVERRIDE
 * as the other gates read them, deploy/selfhost/.env and the mapping files as
 * the job's earlier steps leave them, and ENDING_GATE_DELETES_THE_DATA=yes,
 * without which it does nothing. It prints a line per step, and nothing of the
 * machine it runs on.
 */

import { describe, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PAGE, followThePage, runDocker, theNight } from './ending-gate-lib.ts';

describe('the ending gate: the page on ending the service, followed to its end', () => {
  // Every command has a limit of its own, of four minutes. A run takes under
  // one on PostgreSQL, and about two on PGlite, most of it the refusal's wait.
  it(
    'a dry run, Done, the data deleted, and WITHOUT THE DATA after it',
    async () => {
      const night = theNight(process.env);
      await followThePage({ ...night, page: readFileSync(PAGE, 'utf8'), docker: runDocker, say: (line) => console.log(line) });
    },
    1_800_000,
  );
});
