// Copyright 2026 The Ownpace authors (Apache-2.0)
export const packageName = '@openmig/shared';

export * from './ids.ts';
export * from './mail.ts';
export * from './calendar.ts';
export * from './contact.ts';
export * from './file.ts';
export * from './container-hash.ts';
export * from './google-native-coverage.ts';
export * from './dropbox-native-policy.ts';
export * from './fingerprint-scheme.ts';
export * from './hash.ts';
// A run of characters at either end of a text, read in one pass.
export * from './runs-at-the-ends.ts';
// Where a DAV server's path stands under an address of ours, by its names.
export * from './under-an-address.ts';
export * from './kept-by-nextcloud.ts';
// The JMAP parent-chain -> WebDAV path reconstruction (0031 T3). Beside hash.ts
// deliberately: it exists only to produce something fileNaturalKeyHash can key.
export * from './jmap-file-path.ts';
export * from './dav-canonical.ts';
export * from './carddav-query.ts';
export * from './caldav-query.ts';
export * from './generated-message-id.ts';
export * from './sent-at.ts';
export * from './mail-headers.ts';
export * from './mail-subject.ts';
export * from './mail-arrival.ts';
export * from './ports.ts';
// Free space at the destination, read before Start (workplan 0171 T9).
export * from './destination-capacity.ts';
export * from './operating-contract.ts';
export * from './service-limits.ts';
// The queues' guidance in the reader's words, English and Dutch, beside the
// operator's that the contract serves (the owner, 2026-10-18).
export * from './queue-guidance.ts';
// Workplan 0164 T3 — one owner action that orders many removals, each in turn
// through the single press's own path; the breaker, deleting by hand turned
// off, or a removal the ledger could not record stopping the whole run.
export * from './apply-each-in-turn.ts';
export * from './old-copies.ts';
export * from './start-over.ts';
// And its harmless sister (T6): one press that leaves many as they are.
export * from './keep-many.ts';
// Workplan 0122 T1 — what a progress-link holder may see. Beside the
// operating contract it narrows, so the pair is found together.
export * from './migration-view.ts';
export * from './completion-report.ts';
export * from './lifecycle.ts';
// Workplan 0143 T2d: how long the sentence of an operator's hold may be.
export * from './hold-message.ts';
// Workplan 0162 T1: a test organisation's marker, as the operator types it.
export * from './test-marker.ts';
export * from './path-phase.ts';
// Workplan 0154 T1 (a): where a migration is, in a person's words, read from
// the lifecycle and path phase beside it.
export * from './stage.ts';
export * from './progress.ts';
// What a pass that scanned no item found, for its line in the run log.
export * from './a-pass-that-scanned-nothing.ts';
export * from './a-body-a-client-cannot-send.ts';
export * from './time-before-start.ts';
export * from './time-while-copying.ts';
export * from './first-copy.ts';
// ADR-0050 (amended 2026-09-28), workplan 0153 T2: the person a migration is
// for, in the shapes both editions answer.
export * from './people.ts';
export * from './share-gate.ts';
export * from './confirmed-list.ts';
export * from './verification-report.ts';
export * from './discovery.ts';
export * from './decisions.ts';
export * from './decision-words.ts';
export * from './permissions.ts';
export * from './sharing-not-read.ts';
export * from './notifications.ts';
// Workplan 0095 T6: the grant mail's link, written by the API and read by
// the sign-in page.
export * from './registration-link.ts';
export * from './tenant-contact.ts';
export * from './sender.ts';
// Workplan 0189 T18: who invited, as an invitation's page may show them.
export * from './who-invited.ts';
// Workplan 0189 T15: what a sign-in through a link recorded, and when.
export * from './recorded-permission.ts';
export * from './organisation-name.ts';
export * from './voice.ts';
export * from './share-announcement.ts';
export * from './share-decision.ts';
// The privacy policy's address for that mail, from LEGAL_SITE_URL (0139 T4).
export * from './privacy-policy-link.ts';
export * from './share-grouping.ts';
export * from './scope-manifest.ts';
export * from './keywords.ts';
export * from './specialUse.ts';
export * from './cursor.ts';
export * from './concurrency.ts';
// 0092 T38: one writer at a time for one letter, across every pass of an installation.
export * from './turns.ts';
export * from './config.ts';
// Workplan 0170: the last 90 days first, and a migration of only them.
export * from './recent-window.ts';
export * from './a-draft-at-rest.ts';
// Workplan 0171 T6: a calendar somebody else shares, left to its owner's migration.
export * from './calendars-not-owned.ts';
// Workplan 0171 T7: who a calendar is shared with, in one vocabulary for every source.
export * from './calendar-shares.ts';
export * from './file-shares.ts';
export * from './ical-occurrences.ts';
export * from './target-domains.ts';
// Workplan 0148 T9 — which destinations an export can be read from, beside
// the table it derives from.
export * from './archive-in-target.ts';
export * from './provider-setup.ts';
export * from './credential-fields.ts';
export * from './front-door.ts';
export * from './qualification-gate.ts';
export * from './cron-schedule.ts';
export * from './throttling.ts';
export * from './pass-deadline.ts';
export * from './read-back.ts';
export * from './rate-budget.ts';
// One unit for a size: 1,024 MB is 1 GB (the owner, 2026-12-29).
export * from './gb.ts';
export * from './whole-characters.ts';
export * from './unstorable-text.ts';
export * from './uuid.ts';
export * from './pause-reason.ts';
export * from './file-body.ts';
export * from './credential-refusals.ts';
export * from './guide-handle.ts';
export * from './link-holder-refusals.ts';
// The one shape of a refusal and its rules, which both editions' writers answer (0182 §3, T4).
export * from './refusal-shape.ts';
export * from './grant-withdrawal.ts';
export * from './organisation-closed.ts';
export * from './failure-category.ts';
export * from './failure-group.ts';
// Which causes only a person can end: the back-off, the mails and the screens ask it alike.
export * from './needs-a-person.ts';
export * from './needs-decision.ts';
export * from './stated-failure-category.ts';
export * from './unread-collections.ts';
export * from './one-name-for-a-file-and-a-folder.ts';
export * from './target-folder-missing.ts';
export * from './config-revision.ts';
export * from './keep-or-finish.ts';
export * from './kind-addition.ts';
export * from './password-grant-kinds.ts';
export * from './person-fields.ts';
export * from './provider-accounts.ts';
export * from './archive-providers.ts';
export * from './provider-directory.ts';
export * from './provider-endpoints.ts';
export * from './soverin-record.ts';
export * from './google-deployment-client.ts';
export * from './google-read-only.ts';
export * from './dropbox-deployment-client.ts';
// Cirrux Drive's endpoints, scopes, limits and the deployment's public client (workplan 0160 T5).
export * from './cirrux-drive.ts';
export * from './microsoft-deployment-client.ts';
export * from './microsoft-scopes.ts';
export * from './provider-clients.ts';
export * from './consent-state.ts';
// Where each consent sends the browser, read by the API and the web app alike (0163 T4).
export * from './consent-endpoints.ts';
export * from './redirect-uris.ts';
export * from './standing-grants.ts';
export * from './erasure-timeline.ts';
export * from './erasure-scope.ts';
export * from './quiesce.ts';
export * from './token-revocation.ts';
export * from './logger.ts';
export * from './loggable-error.ts';
export * from './loggable-url.ts';
export * from './app-event.ts';
export * from './fault-on-our-side.ts';
export * from './our-application-refused.ts';
export * from './our-database.ts';
export * from './unreadable-answer.ts';
export * from './operator-log.ts';
export * from './audit-export.ts';
export * from './metrics.ts';
// Pricing moved to @openmig/managed (ADR-0036): an appliance has an owner,
// not customers, and @openmig/shared is loaded by both editions.
export * from './probe-outcome.ts';
export * from './dav-refusal.ts';
// A DAV body's elements, read in time linear in its length (workplan 0163, 2026-11-23).
export * from './xml-elements.ts';
// A remote's refusal in parts, so the managed Test button answers without its bytes (0136 T3).
export * from './remote-refusal.ts';
export * from './a-server-that-was-away.ts';
export * from './a-write-nobody-heard-of.ts';
export * from './a-name-that-is-taken.ts';
// What the operator's log calls a folder, and an error's words without its name (0055 T3 (e)).
export * from './names-in-the-log.ts';
export * from './provider-answer.ts';
// A share the new system refused, in parts and in our words (0136 T3, a share's refusal on apply).
export * from './share-refusals.ts';
export * from './calendar-scheduling.ts';
// Not here: the rule for a host a tenant gives us (0136 T1) builds a BlockList
// and loads undici as it is imported, and the browser bundle loads this index.
// Node code imports it as `@openmig/shared/reachable-host`.

// The forms an address takes, and the domains nobody can take along (workplan 0168 T1).
export * from './address-forms.ts';
// Finish's step 4: the addresses that receive mail and the MX check (workplan 0171 T10).
export * from './finish-addresses.ts';
export * from './finish-mx.ts';
// A new address as a declared change to cards and events, never to mail (workplan 0168 T3, ADR-0055).
export * from './address-changes.ts';

// The table of address changes, as both editions serve it (workplan 0168 T2).
export * from './address-change-table.ts';
// Who writes to a mailbox: the header lines read, and the written rules that sort and group
// (workplan 0188 T1, ADR-0056).
export * from './list-headers.ts';
export * from './correspondents.ts';
export * from './header-line-reader.ts';
export * from './correspondent-list.ts';
export * from './tls-floor-hosts.ts';
// An item that is read better than it was, and did not change (0058 T15).
export * from './read-better.ts';
