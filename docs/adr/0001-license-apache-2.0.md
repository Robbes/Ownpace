# ADR-0001: License is Apache-2.0

- **Status:** Accepted; reaffirmed 2026-12-25 (*Asked again*, below)
- **Date:** 2026-06-20

## Operative rules

<!-- What holds NOW. Amend these bullets in place when a later decision changes them;
     the narrative below stays append-only. Assembled into OPERATIVE.md by
     scripts/adr-operative.mjs (drift-guarded by scripts/adr-operative.unit.test.ts). -->

- The whole product is **Apache-2.0**; source headers and NOTICE conventions apply.
- No copyleft: a third party running the code as a closed SaaS is an accepted trade.

## Context
The project optimizes for maximal adoption AND being open. Copyleft (AGPL) protects "stays open" but deters commercial/MSP adoption.

## Decision
License the whole product under **Apache-2.0** (OSI-approved, permissive, includes a patent grant).

## Consequences
- Maximizes adoption; MSPs/communities and commercial users can build on and host it.
- No copyleft protection: a third party may run the code as a closed SaaS (accepted trade-off).
- Apache-2.0 source headers + NOTICE conventions apply.

## Alternatives considered
- AGPL-3.0: rejected — would limit the "maximal use" goal.
- MIT: viable but lacks the explicit patent grant.

## Asked again, 2026-12-25: nothing changes

The question came back whether AGPL-3.0 would protect the project better against open washing. The
two records that had weighed it were read again: this one, and
[ADR-0039](./0039-no-open-core-and-what-ops-privacy-means.md), which considered AGPL-3.0 for the
managed part and declined it. Both reasons still hold: the most use, by the most people, is what
the licence is for, and a second licence costs clarity in the headers, in the software bill of
materials and for whoever contributes. Asked whether anything should change, the owner answered:
*"No, it stands"*. The whole product stays under Apache-2.0.
