// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * What the check found, in the reader's words (the owner, 2026-10-18).
 *
 * A Dutch screen read `NOT_VERIFIABLE` beside *Geverifieerd*, and *ERROR
 * PROPFIND on / failed with 401 Unauthorized* under *Problemen*. The owner's
 * answer: the client's word on the screen, and the server's token kept where
 * somebody can still quote it in a support thread — in the title, under
 * *Technical details*, and in every download, which this does not touch.
 *
 * One map for the verdicts, read by Verify and by Finish's step 1, so the two
 * screens cannot say the same verdict in two ways. Total records: a sixth
 * verdict or a third severity is a compile error here, not a token on screen.
 */

import type { DataTypeVerification, DataTypeVerificationStatus } from '@openmig/shared';
import type { StringKey } from './strings.ts';

export const VERDICT_KEY: Readonly<Record<DataTypeVerificationStatus, StringKey>> = {
  PASS: 'verify.verdict.PASS',
  WARN: 'verify.verdict.WARN',
  FAIL: 'verify.verdict.FAIL',
  SKIPPED: 'verify.verdict.SKIPPED',
  NOT_VERIFIABLE: 'verify.verdict.NOT_VERIFIABLE',
};

type Issue = DataTypeVerification['issues'][number];

export const SEVERITY_KEY: Readonly<Record<Issue['severity'], StringKey>> = {
  ERROR: 'verify.severity.ERROR',
  WARNING: 'verify.severity.WARNING',
};

/**
 * The reference a fault on our side carries in its sentence (`faultOnOurSide`
 * in `@openmig/shared`: "Reference 0a1b2c3d: mention it when you contact
 * us."), read as `referenceIn` reads a fault's answer (`services/api.ts`).
 */
const REFERENCE = /\bReference ([0-9a-f]{8})\b/;

/**
 * The twin for one of each sentence that says a count. Total over those
 * sentences: `a-count-of-one-is-said-as-one.unit.test.ts` reads the
 * dictionary for every `verify.issue.*` text with `{n}` and holds it to a
 * row here.
 */
export const ONE: Readonly<Partial<Record<StringKey, StringKey>>> = {
  'verify.issue.missing': 'verify.issue.missing.one',
  'verify.issue.neverCopied': 'verify.issue.neverCopied.one',
  'verify.issue.checksum': 'verify.issue.checksum.one',
  'verify.issue.extra': 'verify.issue.extra.one',
  'verify.issue.cameAlong': 'verify.issue.cameAlong.one',
  'verify.issue.nameTaken': 'verify.issue.nameTaken.one',
  'verify.issue.contentUnavailable': 'verify.issue.contentUnavailable.one',
  'verify.issue.notSampled': 'verify.issue.notSampled.one',
  'verify.issue.notSampledHeld': 'verify.issue.notSampledHeld.one',
  'verify.issue.notCompared': 'verify.issue.notCompared.one',
  'verify.issue.addressOlder': 'verify.issue.addressOlder.one',
  'verify.issue.addressOlderPress': 'verify.issue.addressOlderPress.one',
  'verify.issue.addressOlderEnded': 'verify.issue.addressOlderEnded.one',
  'verify.issue.addressOlderChoice': 'verify.issue.addressOlderChoice.one',
  'verify.issue.addressUnguarded': 'verify.issue.addressUnguarded.one',
  'verify.issue.addressLeft': 'verify.issue.addressLeft.one',
};

/**
 * The client's sentence for a finding it knows by its id, or `null`, which
 * keeps the server's text: nothing found is dropped for want of a sentence.
 *
 * The ids are the ones `runVerification` writes (`packages/core/src/
 * verification.ts`), each `<prefix>_<dataType>`, matched whole: the prefix
 * `CHECKSUM` alone would also catch `CHECKSUM_UNAVAILABLE_…`, which says
 * something else. `Verify.unit.test.tsx` reads that file for each one.
 *
 * `{type}` is filled by the caller, with the data type's own word; `{n}` is
 * the count as the report holds it, for the caller to say in the reader's
 * digits; `{reference}` is a fault's, as the report holds it.
 *
 * A COUNT OF ONE IS SAID AS ONE (workplan 0189 T18, small finding r): the
 * page read *1 email items are in the old account*. A sentence that opens on
 * a count has a twin for one (`ONE`), and a finding of exactly one gets it.
 */
export function issueSentence(
  issue: Issue,
  d: DataTypeVerification,
): { key: StringKey; n?: number; reference?: string } | null {
  const said = sentenceForMany(issue, d);
  if (said === null || said.n !== 1) return said;
  const one = ONE[said.key];
  return one === undefined ? said : { ...said, key: one };
}

/** The sentence for a count that is not one, and for a finding with no count. */
function sentenceForMany(
  issue: Issue,
  d: DataTypeVerification,
): { key: StringKey; n?: number; reference?: string } | null {
  const is = (prefix: string) => issue.id === `${prefix}_${d.dataType}`;
  if (is('TARGET_FOLDER_MISSING')) return { key: 'verify.issue.folderMissing' };
  if (is('TARGET_UNREAD')) return { key: 'verify.issue.targetUnread' };
  // A data type our own database failed on (workplan 0182 T9). Its sentence
  // is the server's fault sentence, English only, so it is said as every fault
  // of ours is (`serverMessage`): in the reader's language, the reference kept
  // to be quoted to us. Without a reference to keep, the server's words.
  if (is('FAULT_ON_OUR_SIDE')) {
    const reference = REFERENCE.exec(issue.message)?.[1];
    return reference === undefined ? null : { key: 'answer.fault', reference };
  }
  // `missingOnTarget` counts the never copied too; each sentence says its own.
  const neverCopied = d.neverCopied ?? 0;
  if (is('MISSING') && d.missingOnTarget - neverCopied > 0) {
    return { key: 'verify.issue.missing', n: d.missingOnTarget - neverCopied };
  }
  // Counted by the old account itself (the owner, 2026-11-24).
  if (is('NEVER_COPIED') && neverCopied > 0) return { key: 'verify.issue.neverCopied', n: neverCopied };
  if (is('SOURCE_COUNT_OWN_RECORD')) return { key: 'verify.issue.ownRecord' };
  if (is('CHECKSUM') && d.checksumMismatches > 0) {
    return { key: 'verify.issue.checksum', n: d.checksumMismatches };
  }
  // The four that had no sentence of the client's (workplan 0189 T1, F23), and
  // were shown in the server's English with its own words for the two places.
  // What is in the new account and not in the old: any account that was not
  // empty gives it, and so does a deletion nobody applied.
  if (is('EXTRA') && d.extraOnTarget > 0) return { key: 'verify.issue.extra', n: d.extraOnTarget };
  // Brought by another old account of theirs, and not the same to the last byte (0092 T41): no fault of a copy.
  const cameAlong = d.cameAlong ?? 0;
  if (is('CAME_ALONG') && cameAlong > 0) return { key: 'verify.issue.cameAlong', n: cameAlong };
  // Another file has the name of these in the new account, so they are not there (0058 T23).
  if (is('NAME_TAKEN') && (d.namesTaken ?? 0) > 0) return { key: 'verify.issue.nameTaken', n: d.namesTaken! };
  // No fingerprint to compare with, where the counts still decide.
  if (is('CHECKSUM_UNAVAILABLE') && d.checksumUnavailable - cameAlong > 0) {
    return { key: 'verify.issue.contentUnavailable', n: d.checksumUnavailable - cameAlong };
  }
  // Nothing sampled: an error where the new account can be asked for content
  // and the switch is held, a warning where the counts still decide.
  if (is('CHECKSUM_NOT_SAMPLED')) {
    return { key: issue.severity === 'ERROR' ? 'verify.issue.notSampledHeld' : 'verify.issue.notSampled', n: d.sourceCount };
  }
  // Sampled, and the new account answered for none of them.
  if (is('CHECKSUM_NOT_COMPARED')) return { key: 'verify.issue.notCompared', n: d.checksumSampleSize };
  // A new address (workplan 0168; the screens' review S11): what the copies
  // wait for decides the sentence, the press past the switch, else the pass.
  // Those with no version to guard the write, and those changed in the old
  // account after the switch, wait for neither: they keep the old address,
  // are checked as copied, and are said apart (the owner, 2026-11-23;
  // ADR-0055 decisions 5 and 6). A data type that has ended has no pass for
  // either, and says what comes first; so does one whose grace period is over
  // and that waits for somebody to choose.
  const press = d.addressChanges?.waitsFor === 'press';
  const ended = d.addressChanges?.waitsFor === 'ended';
  const choice = d.addressChanges?.waitsFor === 'choice';
  const older = d.addressChanges?.older ?? 0;
  const unguarded = Math.min(d.addressChanges?.unguarded ?? 0, older);
  const left = Math.min(d.addressChanges?.left ?? 0, older - unguarded);
  const waiting = older - unguarded - left;
  if (is('ADDRESS_OLDER_TABLE') && waiting > 0) {
    if (ended) return { key: 'verify.issue.addressOlderEnded', n: waiting };
    if (choice) return { key: 'verify.issue.addressOlderChoice', n: waiting };
    return { key: press ? 'verify.issue.addressOlderPress' : 'verify.issue.addressOlder', n: waiting };
  }
  if (is('ADDRESS_UNGUARDED') && unguarded > 0) return { key: 'verify.issue.addressUnguarded', n: unguarded };
  if (is('ADDRESS_LEFT') && left > 0) return { key: 'verify.issue.addressLeft', n: left };
  if (is('ADDRESS_NOT_COMPARED')) {
    if (ended) return { key: 'verify.issue.addressNotComparedEnded' };
    if (choice) return { key: 'verify.issue.addressNotComparedChoice' };
    return { key: press ? 'verify.issue.addressNotComparedPress' : 'verify.issue.addressNotCompared' };
  }
  return null;
}
