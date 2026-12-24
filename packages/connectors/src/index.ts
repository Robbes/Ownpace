// Copyright 2026 The Ownpace authors (Apache-2.0)
// T1 contracts live in @openmig/shared (see ports.ts); implement impls per docs/workplans/0001-first-slice-jmap-mail.md.
export const packageName = '@openmig/connectors';

// The IMAP conventions both clients share — flag mapping both ways, the two
// message-id conventions, the cursor encoding. Client-neutral by design.
export * from './imap-conventions.ts';

// A zip read where it lies (workplan 0116 D7 = C): the random-access,
// zip64-aware, streaming reader an export the size of a photo library needs.
export * from './zip-archive.ts';
// Where archives live (0116 T4, the relay's first slice): the appliance's disk, or a
// file in the customer's own target read by byte range.
export * from './archive-store.ts';
export * from './webdav-archive-store.ts';


// The IMAP read path. `imap-parity.integration.test.ts` compared it field by
// field against the `imap-simple` implementation on a real server before that
// one was removed (0032 T3a/T3b).
export * from './imapflow-source.ts';

// Session loading for every JMAP writer here (0031 T4 follow-up). Its own file
// because all four call sites must share it: the moment one of them keeps
// `JamClient.loadSession`, a rejected credential goes back to being reported as
// a missing account on that one path only.
export * from './jmap-session.ts';

export * from './jmap-target.ts';
// Contacts over JMAP (0031 T2). Beside the mail target rather than beside the
// DAV writers in @openmig/engines: it shares this file's transport concerns —
// session discovery, the unroutable advertised apiUrl, rate-limit retry — not
// theirs.
export * from './jmap-contact-target.ts';

// Files as a JMAP target (0031 T3). Same reasoning as the contacts writer for
// why it lives here rather than beside the WebDAV writer in @openmig/engines.
export * from './jmap-file-target.ts';
// Cirrux Drive (workplan 0160 T5): the writer, its API, its format, and the
// token provider that writes a rotated refresh token back (ADR-0052).
export * from './cirrux-drive-target.ts';
export * from './cirrux-drive-api.ts';
export * from './cirrux-drive-format.ts';
export * from './cirrux-token-provider.ts';

// Which domains a JMAP server can actually carry (0031 T4) — the question the
// per-domain target picker cannot be built without being able to ask.
export * from './jmap-capabilities.ts';

// The IMAP write path. Both parity harnesses — read and write — and the
// `imap-simple` implementation they compared against were removed by 0032 T3b
// once the e2e was green on this path twice. What that bought and what it cost
// is written down in that workplan's T3b row rather than implied here.
export * from './imapflow-dav-target.ts';

// DAV shared HTTP types
export * from './dav-http.types.ts';

// CalDAV source connector
export * from './caldav-source.ts';
export * from './caldav-source.types.ts';
// Whose each Google calendar is, which its CalDAV does not say (workplan 0171 T6).
export { GoogleCalendarsWithOwners } from './google-calendar-owners.ts';
// Who each calendar is shared with, for the sharing report (workplan 0171 T7).
export { GoogleCalendarsWithSharing } from './google-calendar-sharing.ts';
export { scanCalendarSharing } from './calendar-sharing-scan.ts';

// CardDAV source connector
export * from './carddav-source.ts';
export * from './carddav-source.types.ts';

// WebDAV file source connector
export * from './webdav-source.ts';
export * from './webdav-source.types.ts';

// Token provider
export * from './token-provider.ts';

// Graph Calendar source connector
export * from './graph-calendar-source.ts';
// Microsoft To Do as a task source (workplan 0114 T9): Graph's fifth face, VTODO built here.
export * from './graph-todo-source.ts';
export type * from './graph-todo-source.types.ts';
export * from './graph-calendar-source.types.ts';

// Graph Contacts source connector
export * from './graph-contacts-source.ts';
export * from './graph-contacts-source.types.ts';
// Dropbox as a file source (workplan 0055).
export * from './dropbox-file-source.ts';
export * from './dropbox-file-source.types.ts';
export * from './dropbox-token-provider.ts';
export * from './box-file-source.ts';
export * from './box-file-source.types.ts';
export * from './box-token-provider.ts';
// OneDrive/SharePoint (workplan 0054) — unexported until its first caller.
export * from './graph-drive-source.ts';
export * from './graph-drive-source.types.ts';

export * from './graph-mail-source.ts';
export * from './graph-mail-source.types.ts';

export * from './mail-source-with-graph-fallback.ts';

// The notification channel's SMTP binding (workplan 0030 T1) — the only
// nodemailer import in the workspace; see the file header for why it lives
// here rather than in @openmig/shared.
export * from './smtp-transport.ts';
export * from './notifier-from-env.ts';
export * from './graph-scope.ts';
export * from './graph-directory.ts';
// Finish's addresses that receive mail, from Graph and Gmail (workplan 0171 T10).
export * from './receiving-addresses.ts';
export * from './directory-availability.ts';
// Shared-address discovery (0027 T1) — and IMAP's honest "I cannot look".
export * from './graph-groups.ts';
export * from './imap-groups.ts';
// The permission inventory's read layer (0029 T1, SAD §14.2).
export * from './graph-permissions.ts';
export * from './graph-permission-scan.ts';
export * from './drive-sharing-availability.ts';
export * from './nextcloud-ocs.ts';
// A calendar's own share there, over CalDAV (workplan 0171 T7).
export * from './nextcloud-calendar-share.ts';
export * from './nextcloud-share-scan.ts';
// Proving the consent runbook actually worked (0027 T0).
export * from './graph-access-check.ts';
// Google Drive as a file source (workplan 0042): the connector, the OAuth flow
// it deliberately knows nothing about, and the transport that joins them.
export * from './drive-refusal.ts';
export * from './google-drive-source.ts';
export * from './google-drive-source.types.ts';
export * from './google-drive-transport.ts';
export * from './google-token-provider.ts';
export * from './token-revoker.ts';
export * from './google-jwt-bearer-provider.ts';
// Google Tasks as a task source (workplan 0126 T1).
export * from './google-tasks-source.ts';
export type * from './google-tasks-source.types.ts';
export * from './caldav-scheduling-probe.ts';
// The Google Takeout archive reader (workplan 0116 T3a), behind the T2 seam.
// A reader rather than a connector: it opens a file the person downloaded,
// reaches no network at all, and answers the `ArchiveReader` interface.
export * from './takeout-archive-reader.ts';
export * from './apple-privacy-archive-reader.ts';
// An export archive as a FileSource (workplan 0116 T5/T6): placement, the manifest, and
// a snapshot's refusal to report deletions — over whichever reader opened it.
export * from './archive-file-source.ts';
