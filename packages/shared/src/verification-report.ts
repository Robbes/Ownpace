// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The §20 verification report, as a wire shape (ADR-0026).
 *
 * These types describe the ANSWER the verification gate produces, not the
 * engine that produces it — the engine, its sampling config and its
 * dependencies stay in `@openmig/core`. They live here because the report is
 * something a UI renders and both editions serve, and a browser bundle should
 * not have to reach into the reconcile package to know the shape of a JSON
 * document it was handed.
 *
 * `@openmig/core` re-exports them, so every existing
 * `import type { VerificationResult } from '@openmig/core'` keeps working and
 * there is still exactly one declaration.
 */

import type { TenantId, MappingId } from './ids.ts';

/**
 * Verification status for a single data type.
 *
 * `SKIPPED` and `NOT_VERIFIABLE` are deliberately distinct from PASS. A domain
 * nobody looked at has not passed:
 *  - SKIPPED — the operator turned this domain off in the config. Their call, so
 *    it does not block cutover, but it is reported rather than dressed as a pass.
 *  - NOT_VERIFIABLE — the domain IS enabled but there is no way to read the
 *    target for it (no reindexer). This blocks cutover. It used to produce
 *    nonsense instead: `getTargetCount` fell back to the LEDGER count (perfect
 *    fabricated parity) while `findMissingOnTarget` reported every item missing.
 */
export type DataTypeVerificationStatus = 'PASS' | 'WARN' | 'FAIL' | 'SKIPPED' | 'NOT_VERIFIABLE';

/** How much of §20's content leg had evidence — see `VerificationReport.contentEvidence`. */
export type ContentEvidence = 'checked' | 'partial' | 'none';

/**
 * EVERY domain this report accounts for — the one list, and the reason this
 * file has one (workplan 0113, the follow-up to T5).
 *
 * T5 gave the report's `dataType` a fifth member and gave the web screen a
 * TOTAL label map, whose comment says why: "a sixth domain is a compile error
 * here rather than a row on the gate with no name". The type was widened
 * everywhere and the ITERATION was not, because an array literal is never a
 * compile error. So five places went on walking four domains:
 *
 *   - `runVerification` called `verifyDomain` four times, never for 'tasks',
 *   - `allVerifications` held four, so the overall status, the score, the
 *     recommendations, every total and `canProceedToCutover` were computed
 *     over four domains,
 *   - `VerificationResult` had four literal keys and no `tasks` at all,
 *   - the web screen's `domains` array listed four (its `tasks` label was
 *     already there, and unused),
 *   - the two self-hosted e2e gates defaulted to four and looped over four.
 *
 * The consequence was the exact shape hard rule 9 names: `run-cutover.ts`
 * passes `verifyTasks: true`, so a cutover carrying a task list reached
 * `canProceedToCutover: true` having never once looked at the task domain.
 *
 * Hence a TUPLE, with the union derived from it and `VerificationResult`'s
 * per-domain keys derived from that. A sixth domain is now one word here and a
 * compile error at every site that must answer for it.
 */
export const VERIFICATION_DOMAINS = ['mail', 'calendar', 'contacts', 'files', 'tasks'] as const;

/**
 * The report's own spelling of a domain: PLURAL, and `mail`/`contacts`/`files`
 * where the wizard's `DiscoveryDomain` says `email`/`contact`/`file`.
 *
 * Deliberately still its own vocabulary rather than folded into
 * `DiscoveryDomain` — this is a wire shape somebody's stored report is already
 * written in, and renaming its keys would silently reinterpret those. What was
 * missing was not one vocabulary but the SEAM between the two, which
 * `VERIFICATION_DOMAIN_FOR_DISCOVERY_DOMAIN` below now is.
 */
export type VerificationDomain = (typeof VERIFICATION_DOMAINS)[number];

/** Verification status for a single data type */
export interface DataTypeVerification {
  dataType: VerificationDomain;
  status: DataTypeVerificationStatus;

  // Statistics
  sourceCount: number;
  targetCount: number;
  matchedCount: number;
  missingOnTarget: number;
  extraOnTarget: number;
  /**
   * Of `missingOnTarget`, those the source itself holds and no pass ever
   * copied (Gmail's All Mail, counted up to the last completed pass's start,
   * one per Message-ID; the owner, 2026-11-24). Absent when none.
   */
  neverCopied?: number;

  // Content verification
  /**
   * How many items were actually EXAMINED, not how many were asked for.
   *
   * `checksumMatches + checksumMismatches + checksumUnavailable` always equals
   * this. It used to carry the requested figure instead, which is a ceiling
   * rather than a count: `minSampleSize` is a floor on the percentage and not a
   * promise that many items exist, so a domain holding 8 items with a floor of
   * 10 reported `checksumSampleSize: 10` over 8 examined rows. A coverage
   * number that can exceed what was examined can only ever overstate.
   */
  checksumSampleSize: number;
  checksumMatches: number;
  checksumMismatches: number;
  /**
   * Sampled items whose content could NOT be compared, because the target did
   * not expose a content hash for them. Not a mismatch and not a match — the
   * checksum leg simply had no evidence for these. Non-zero here means the
   * "checksum sampling" half of the §20 gate did not really run.
   */
  checksumUnavailable: number;
  /**
   * Of `checksumUnavailable`, the emails that came along from another old account into this new one and
   * are not the same there to the last byte (0092 T41): an email that reached two addresses has the
   * lines of the servers it passed in each. They are there as the migration that wrote them
   * wrote them, so nothing is wrong with them. Absent when none.
   */
  cameAlong?: number;

  /**
   * Files that were not copied because the new account has another file with the same name, or another version of it, which
   * was left alone (0058 T23). In none of the counts here: they are not in the new account, and nobody expects them
   * there. Absent when none.
   */
  namesTaken?: number;

  /**
   * The address table's part of this data type (ADR-0055; workplan 0168 T5,
   * S3), when the ledger keeps one: the table's digest now, named; how many
   * copies carry a change and wait for none; and how many wait for a change
   * (`older`), with what they wait for: the next pass, or past the data
   * type's cutover the press (`waitsFor`). A sample of one that waits is
   * never a match: it is counted in `checksumUnavailable` and said as an
   * issue, and a sample of nothing else holds the gate. Of `older`,
   * `unguarded` have no version to guard the write, and `left` were changed
   * at the source after the switch (ADR-0055 decision 6): no pass and no
   * press reaches either, so they keep the old address, are sampled and
   * compared as plain copies (the bytes as copied), and never hold the gate
   * (the owner, 2026-11-23). `waitsFor` is what the rest wait for (0168):
   * `ended` when the data type has ended, and `choice` when its grace period is
   * over and nobody chose; nothing changes either until its owner keeps it
   * migrating.
   */
  addressChanges?: {
    digest: string | null;
    changed: number;
    older: number;
    unguarded?: number;
    left?: number;
    waitsFor?: 'pass' | 'press' | 'ended' | 'choice';
  };
  
  // Bytes.
  //
  // `totalBytesSource` is the sum of the per-item sizes the ledger recorded when
  // each item was copied — i.e. what we read from the source.
  //
  // `totalBytesTarget` is `null` when the target could not be measured, which is
  // currently the case for every target: `TargetEntry` (the shape `listEntries`
  // yields) carries no size, so there is nothing to sum. It used to be filled
  // with the SOURCE figure, which made every report show perfect byte parity —
  // a number that looked verified and never was. `null` says "not measured";
  // only set it from a real target-side measurement.
  totalBytesSource: number;
  totalBytesTarget: number | null;
  
  // Issues
  issues: Array<{
    id: string;
    severity: 'ERROR' | 'WARNING';
    message: string;
    sourceRef?: string;
    targetRef?: string;
  }>;
}

/**
 * Overall verification result.
 *
 * The per-domain results are a TOTAL record over `VERIFICATION_DOMAINS`, not
 * four hand-written keys. That is what turns a domain the report forgot into a
 * compile error at every construction site — `runVerification`'s return, and
 * every fixture — instead of a `tasks` field that quietly does not exist.
 */
export interface VerificationResult extends Record<VerificationDomain, DataTypeVerification> {
  tenantId: TenantId;
  mappingId: MappingId;
  timestamp: string;
  overallStatus: 'PASS' | 'WARN' | 'FAIL';
  /**
   * HOW MUCH OF THE CONTENT LEG ACTUALLY RAN — a second axis, beside the
   * verdict rather than inside it.
   *
   * The owner asked (2026-09-21) for a `PASS_ON_COUNTS` status, and a fourth
   * value of `overallStatus` cannot carry it: health and thoroughness are
   * independent. A migration where nothing could be hashed AND items are
   * missing is a FAIL, and "on counts" is beside the point; one that is WARN
   * with nothing hashed would lose the fact entirely. So it is its own field.
   *
   * - `checked` — every sampled item was compared byte-for-byte (or by the
   *   canonical fingerprint, for the two DAV domains that cannot hash bytes).
   * - `partial` — some were, some could not be.
   * - `none` — NOT ONE sampled item could be compared. The verdict rests on
   *   counts and sizes alone.
   *
   * WHY IT MATTERS: `determineVerificationStatus` is passed counts and
   * percentages and never `issues`, so `CHECKSUM_UNAVAILABLE_*` findings sit
   * in the report without touching the verdict. A run that hashed NOTHING can
   * therefore read PASS, score 1, `canProceedToCutover` — and the person
   * deciding whether to delete their Google account cannot tell that from a
   * run that checked everything. This field is the difference, in the report
   * rather than buried in `issues`.
   *
   * It does not close the gate itself. The owner decided on 2026-09-21 that
   * a count-only PASS still opens it, and on 2026-09-24 narrowed that
   * (workplan 0149 D2, T4): a domain whose target CAN hash, and from which not
   * one sampled item came back hashed, now FAILs. So `none` beside a ready
   * verdict means a target with no way to hash, which is JMAP contacts by
   * design, and there the counts decide. What this field removes is the
   * silence.
   */
  contentEvidence: ContentEvidence;
  score: number; // 0.0 to 1.0

  // Summary
  totalItemsSource: number;
  totalItemsTarget: number;
  totalDiscrepancies: number;
  /**
   * Bytes we copied, summed from the ledger's per-item source sizes. This is a
   * statement about what was read and sent — NOT a target-side measurement, and
   * not evidence of byte-level parity. Per-domain target bytes live in
   * `DataTypeVerification.totalBytesTarget` and are `null` while unmeasured.
   */
  totalBytesTransferred: number;
  
  // Recommendations
  canProceedToCutover: boolean;
  recommendations: string[];
  /**
   * The marker of a test migration (workplan 0162 T3), when the migration is
   * one; absent for every other. A test migration is measured as any other,
   * and never switched over: `canProceedToCutover` is false whatever the
   * verdict, and the first recommendation says why. The pages read this, and
   * not the recommendation's text, to say it in their reader's language.
   */
  testMarker?: string;
}
