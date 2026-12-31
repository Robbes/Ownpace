// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE NAME FOR A FILE AND A FOLDER, IN THE NEW ACCOUNT (0058 T20, 2026-12-31).
 *
 * Somebody throws a file *Notes* away and makes a folder *Notes*. In the new account the copy of that
 * file stands where the folder has to go. Or the other way round. One of the two cannot be there, and
 * neither may be written over the other. So the writer says which one is in the way, in words that say
 * what to do, and it is for a person to decide.
 */

import { markNeedsDecision } from './needs-decision.ts';
import { withFailureCategory } from './stated-failure-category.ts';
import { wouldNotMakeIt } from './unread-collections.ts';

/** A folder that cannot be made. It is about this one, and it is asked for again on every pass. */
export function aFileHasTheNameOf(folder: string): Error {
  const refused = new Error(
    `The folder ${folder} cannot be made: a file has that name in the new account. ` +
      'Rename or remove that file there, and the folder comes by itself.',
  );
  return wouldNotMakeIt(withFailureCategory('format_refused', markNeedsDecision(refused)), [folder]);
}

/** A file that cannot be written. */
export function aFolderHasTheNameOf(file: string): Error {
  const refused = new Error(
    `${file} cannot be copied: a folder has that name in the new account. ` +
      'Rename or remove that folder there and try again, or leave this file behind.',
  );
  return withFailureCategory('format_refused', markNeedsDecision(refused));
}
