// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * What a migration will do, confirmed before it runs: discovery, decisions and the destructive flags.
 *
 * One area of the dictionary (`../strings.ts`), English and Dutch in one
 * file, the Dutch in the English order. `nl` is typed against `en`, so a
 * key missing from either is a typecheck failure here.
 */

export const en = {
  'confirm.progress.lastSynced': 'last pass',
  'discovery.scanning': 'Counting what is in the old account. Nothing changes there.',
  // Named rather than counted, and present tense: the reader is watching this
  // happen. See DiscoveryCounts for the three-row table that read as finished.
  'discovery.stillCounting': 'Still counting: {domains}. This page updates on its own.',
  // The ceiling, not an error: the rows above are real, and the one that has
  // not answered may still. Never "something went wrong" — nothing is known to
  // have gone wrong, and saying so would be a claim we cannot support (rule 9).
  'discovery.stillCounting.slow':
    'Still counting: {domains}. Taking longer than usual; reload to check again.',
  // A count and an error in one row say nothing about which of the two is
  // current. This names the rows where they disagree — the numbers are real,
  // they are just older than the error beside them. See DiscoveryCounts.
  'discovery.countedEarlier':
    'Numbers for {domains} are from an earlier check; the latest one failed.',
  'discovery.th.type': 'Type',
  'discovery.th.collections': 'Collections',
  'discovery.th.items': 'Items',
  'discovery.th.size': 'Size',
  'discovery.th.existing': 'Already in the new account',
  'discovery.th.problem': 'Problem',
  'discovery.keptAsIs': 'kept as-is',
  'discovery.generatedId.pre.one': 'message arrived without a Message-ID. We generate one and add it to',
  'discovery.generatedId.pre.many': 'messages arrived without a Message-ID. We generate one and add it to',
  'discovery.generatedId.strong': 'the copy in your new account.',
  'discovery.generatedId.post':
    'The original in your old account is not changed. Such a message is copied with the rest.',
  // The other half of the same absence (ADR-0020's amendment of 2026-10-03):
  // a source that cannot give a message an id, Microsoft 365 through Graph,
  // leaves it behind. Said here, before Start, and never as a generated id.
  'discovery.unlisted.pre.one': 'message has no Message-ID, and this connection cannot give it one, so it',
  'discovery.unlisted.pre.many': 'messages have no Message-ID, and this connection cannot give them one, so they',
  'discovery.unlisted.strong.one': 'will not be copied.',
  'discovery.unlisted.strong.many': 'will not be copied.',
  'discovery.unlisted.post': 'Nothing in your old account changes.',
  // Mail in Trash and Spam (2026-12-23): counted, never copied, and said
  // here. {folders} is each folder's own name with its count.
  'discovery.leftOut.one': '{count} message stays behind: {folders}.',
  'discovery.leftOut.many': '{count} messages stay behind: {folders}.',
  // Where the folder's own name is not sent to the page (ADR-0035 decision 5).
  'discovery.leftOut.trash': 'Trash',
  'discovery.leftOut.junk': 'Spam',
  'discovery.leftOut.how':
    'These folders are not copied. To bring a message along, move it to another folder in your old account.',
  // Gmail's own count beside ours (the owner, 2026-11-24): All Mail holds
  // every message once, so the Check has a figure no copy can make up.
  'discovery.gmailTotal':
    'Gmail itself counts {count} messages, not counting Spam and Trash. The check compares against this number.',
  'discovery.errorWithheld.cell': 'Stopped on an error',
  'discovery.errorWithheld':
    "The provider's message for a count that stopped is not shown: the person connected this account themselves, and it can name their files.",
  'discovery.colliding.pre.one':
    'item already in the new account matches something in the old account. We will',
  'discovery.colliding.pre.many':
    'items already in the new account match something in the old account. We will',
  'discovery.colliding.strong': 'keep the copy in the new account',
  'discovery.colliding.post': 'and not overwrite it. Anything else already there is left untouched.',
  'discovery.refusedNative.kind.document': 'Google Docs',
  'discovery.refusedNative.kind.spreadsheet': 'Google Sheets',
  'discovery.refusedNative.kind.presentation': 'Google Slides',
  'discovery.refusedNative.kind.drawing': 'Google Drawings',
  // A Dropbox migration's one kind (workplan 0150 T3 (d)): Paper docs and
  // templates alike, which the same setting decides.
  'discovery.refusedNative.kind.paper': 'Dropbox Paper docs',
  'discovery.refusedNative.kind.other': 'Google files',
  // One of a kind, by its own name (workplan 0189 T18; the owner,
  // 2026-12-29). The tick read *1 Google Docs (1 file)*.
  'discovery.refusedNative.kind.document.one': 'Google Doc',
  'discovery.refusedNative.kind.spreadsheet.one': 'Google Sheet',
  'discovery.refusedNative.kind.presentation.one': 'Google Slides presentation',
  'discovery.refusedNative.kind.drawing.one': 'Google Drawing',
  'discovery.refusedNative.kind.paper.one': 'Dropbox Paper doc',
  'discovery.refusedNative.kind.other.one': 'Google file',
  'discovery.refusedNative.strong': 'will not be copied',
  // Fifteen words, like every `discovery.*.post` beside it (0118). The whole
  // reasoning — the measurement, or that this policy exports nothing for the
  // kind — is in the connector's refusal, which the failures queue prints
  // verbatim. This line is the one an owner reads while the choice is open.
  //
  // REASON-NEUTRAL since the count stopped being instability-only: the same
  // sentence now covers a format that renders the kind unstably and a policy
  // that renders it not at all, and naming one of those would be wrong about
  // the other. What both readers need is identical — pick a format that
  // carries these, or decide to leave them.
  'discovery.refusedNative.post':
    "with this migration's export format. Choose one that covers them, or accept leaving them behind.",
  // Exactly one file: the same sentence, said of one.
  'discovery.refusedNative.strong.one': 'will not be copied',
  'discovery.refusedNative.post.one':
    "with this migration's export format. Choose one that covers it, or accept leaving it behind.",
  // The tick-box beside that sentence. Named counts, never "some files": a
  // person who reads "3 items" goes hunting through their Drive.
  'confirm.refusedAck': 'I understand that {kinds} ({n} files) will not be copied.',
  // One file is said as one (workplan 0189 T18, r): it read *(1 files)*.
  'confirm.refusedAck.one': 'I understand that {kinds} (1 file) will not be copied.',
  // After a format is saved where the count is read (workplan 0189 T13, F14).
  // The numbers above it go at that moment, and the second sentence says why.
  // It is shown until the new count is in.
  'confirm.format.saved': 'Saved.',
  'confirm.format.countingAgain': 'The files are counted again.',
  // THE FORMAT, ALWAYS SAID BEFORE START (the owner, 2026-12-28). Since the
  // screens start each kind on a format that can be edited, the count names
  // nothing, and the last screen named no format at all. So the format each
  // kind arrives in is said under the count, in the chooser's own words, with
  // one press that opens the chooser there. A kind that stays behind is said
  // in the chooser's sentence for it (`account.nativePolicy.leftBehind`,
  // `account.paperFormat.leftBehind`). `{kinds}` is the kinds as a list with
  // the brand said once, and `{exts}` what each of them lands as.
  'confirm.format.office': '{kinds} arrive as Microsoft Office files ({exts}).',
  'confirm.format.odf': '{kinds} arrive as OpenDocument files ({exts}).',
  'confirm.format.image': '{kinds} arrive as images ({exts}).',
  'confirm.format.pdf': '{kinds} arrive as PDF files, which cannot be edited.',
  'confirm.format.paper.markdown': 'Dropbox Paper docs arrive as Markdown files (.md).',
  'confirm.format.paper.html': 'Dropbox Paper docs arrive as HTML files (.html).',
  'confirm.format.change': 'Change the format',
  // The Deletions page's two switches (workplan 0156 T6). They shared a verb,
  // "applying", and the owner read "Applying deletions is ON" as deletions
  // happening by themselves. The first only lets the delete buttons work, one
  // item at a time; the second removes moved files' old copies unattended.
  // So the first said BY HAND and the second AUTOMATIC, and neither borrowed
  // the other's words. Since alpha.21 the first is gone (ADR-0024,
  // 2026-11-25; workplan 0173): deleting by hand needs no switch, and only
  // the automatic one is left on the page.
  'applyFlag.readFailed': "Could not read whether the automatic removal of moved files' old copies is on:",
  'applyFlag.config.pre': "On this appliance the value lives in the mapping's config file",
  'applyFlag.config.post': '; edit the file and restart to change it.',
  'autoApply.on': "Automatic removal of moved files' old copies is on for this migration.",
  'autoApply.off': "Automatic removal of moved files' old copies is off for this migration (the default).",
  'autoApply.hint': 'It runs without you: old copies of moved files only, never deletions.',
  'autoApply.why':
    'Only where the same bytes are confirmed present under the new name, the pairing is unique, the report survived a full pass, and no mass event is suspected. Everything it refuses stays on the Moves screen for you. Deletions are never removed automatically.',
  'autoApply.turnOn': 'Turn on automatic removal',
  'autoApply.turnOnArmed': 'Confirm: remove old copies unattended',
  'autoApply.turnOff': 'Turn off automatic removal',
  // Its door is the owner's alone (workplan 0019 T3): said to whoever is not, in place of a press.
  'autoApply.ownerOnly': "Only the organisation's owner can turn this on or off.",
  'confirm.nextSteps': 'Next, in cutover order:',
  'confirm.title': 'Review & confirm your migration',
  'confirm.intro': 'Nothing has been copied yet. Review what will be copied, then start it.',
  // The same screen, reached by Review and start on a paused migration that
  // already copied (UX sweep, 2026-10-17): 'confirm.intro' is true only
  // before the first pass.
  'confirm.introResume':
    'This migration is paused. What was already copied stays, and starting it again carries on where it stopped.',
  // Its heading (workplan 0189 T14, F18): a migration that copied before is
  // continued, and Start does not wait for the count.
  'confirm.titleResume': 'Continue this migration',
  'confirm.readError': 'Could not read the migrations.',
  'confirm.noMappings': 'No mappings configured.',
  'confirm.noMappings.how': 'The appliance reads mappings from JSON files in its config directory.',
  'confirm.noMappings.more':
    'On Docker that is the mounted config folder; on Windows C:\\ProgramData\\Ownpace\\config. Copy mapping.json.example, fill in your source and target, reference secrets by environment-variable name, and restart the appliance: it reads the directory once at start. The full walkthrough is docs/selfhost-quickstart.md, step 3.',
  'confirm.start': 'Start migration',
  'confirm.startError': 'Could not start it:',
  'confirm.startErrorFallback': 'the request failed',
  // The count this screen starts by itself, refused (0132 T6 (b)): the
  // server's sentence follows, verbatim. While the hold that refused it is
  // still on, the second line says the screen asks again when it lifts, which
  // it does (`ConfirmMigration.tsx`); nothing else here is there to press.
  'confirm.countError': 'Counting did not start:',
  'confirm.countAgain': 'This screen counts again by itself once copying resumes.',
  // Start waits for the count it would be pressed on, fifteen minutes at most
  // (the owner, 2026-09-28), and then opens without it, saying so
  // (`ConfirmMigration.tsx`, `stillCounting`).
  'confirm.startWaits': 'You can start once the count is in, or after 15 minutes at most.',
  'confirm.countUnfinished':
    'The count did not finish within 15 minutes. You can start anyway: anything that cannot be copied is listed on the migration’s page once it is found.',
  // The manifest that could not be read (0153 T1 (a)): the reason follows,
  // verbatim, so this is the frame and not the finding.
  'confirm.manifestError': 'The list of what is copied could not be read:',
  // Under a column of that list with nothing in it (UX sweep, 2026-10-17): it
  // says the list is empty for this source, not that nothing is left behind.
  'scope.noneListed': 'Nothing listed for this provider.',
  'confirm.openConsole': 'Open the migration console',
  'confirm.whatMigrates': 'What is copied',
  // What this service holds a migration to, before Start (2026-12-23). The
  // numbers are the server's, never typed here (`LimitsBeforeStart.tsx`).
  // *Usually*, because a pass somebody starts by hand is not held back.
  'limits.title': 'Limits',
  'limits.file':
    'A file larger than {size}, or one that takes longer than an hour to copy, is not copied. You find it under Failures, and copy it by hand.',
  'limits.trashAndSpam': 'Mail in Trash and Spam is not copied. Move a message you want to keep to another folder first.',
  'limits.migrations':
    'Your organisation can have {n} migrations at once that are not finished. One migration goes from one old account to one new one, so one person can need more than one.',
  'limits.turns':
    'Migrations take turns: usually at most {n} at a time for your organisation, fewer when it is busy. The others wait.',
  'limits.notRead': 'The limits of this service could not be read just now.',
  'confirm.note.active': 'Active. It syncs on its schedule and reports anything that needs you.',
  'confirm.note.cutover': 'In cutover.',
  'confirm.note.done': 'Finished. This migration no longer syncs.',
  'confirm.note.continuous': 'Continuous. Cutover has happened; this keeps copying instead of ending.',
  'confirm.introStarted':
    'Migrations have started. Live progress is per migration; the scan stays as a snapshot.',
  'confirm.progress.heading': 'Live progress',
  // OF ABOUT HOW MANY (0154 T2): what arrived, set against what discovery
  // found. *About* is literal: discovery is a snapshot, and the source keeps
  // changing. One sentence for the items and for the bytes (*"3.1 of
  // ~3.4 GB"*).
  'confirm.progress.ofAbout': '{done} of ~{total}',
  // Once a first pass is in and the copies are all of it (workplan 0189, small finding e).
  'confirm.progress.allCopied': 'All {count} copied',
  'confirm.progress.allCopied.one': '1 copied',
  // Discovery has no count of this data type: the copies stand alone, and the
  // row says so rather than *"of 0"* (hard rule 9).
  'confirm.progress.totalNotKnown': '{done} copied · total not known',
  // Discovery counted none, and none arrived: a real answer, not a gap.
  'confirm.progress.noneFound': 'none found to copy',
  // CALENDARS FOUND, NO EVENT READ (2026-11-24): not *none found*. Calendars
  // that exist are where events are kept, so finding them and reading nothing
  // is a listing that may be failing, or calendars truly empty; said in amber.
  'confirm.progress.listedButEmpty.one': '1 calendar found, but not one event read from it',
  'confirm.progress.listedButEmpty.many': '{count} calendars found, but not one event read from them',
  'confirm.progress.failed': 'failed',
  'confirm.progress.retrying': 'retrying',
  // A draft somebody is writing waits until it has rested a day (0092 T19).
  'confirm.progress.draftsWait.one': '1 draft waits',
  'confirm.progress.draftsWait.many': '{count} drafts wait',
  'confirm.progress.draftsWait.why':
    'Somebody wrote in it within the last day. Ownpace copies a draft once nothing in it has changed for a day. Sync now copies it at once, as it is.',
  // LEFT ALONE IS NOT COPIED (0124 T2). Two different rows wear the ledger's
  // `adopted` status — an item the target already held, and one we wrote that
  // the customer has since edited — and the ledger cannot tell them apart after
  // the fact. One sentence true of both; inventing the split would be a worse
  // lie than the silence this replaces. Its meaning is on screen since 0154 T2,
  // where it lived only in a tooltip; the longer reassurance stays there.
  'confirm.progress.leftAsIs': '{count} left as they are: already in the new account, or changed there since',
  'confirm.progress.leftAsIs.why':
    'These were already in the new account, or have been changed there since, so they were left as they are. Nothing was copied over them: this tool never overwrites what it did not write. They are counted here rather than among the copies because nothing happened to them. A file whose name another file has there is counted here too. It was not copied, and the report names it.',
  // When a pass last touched this data type — NOT when it last finished.
  // A first copy that runs for two days used to show no time at all, because
  // every time on these screens came from a completion. A migration that is
  // working must never look like one that has died.
  'confirm.progress.lastActive': 'last active',
  // A data type switched off after copying (0125 T7). Said, because silence
  // is what was wrong: its copies stopped following the source without a word.
  'confirm.progress.stopped': 'Switched off: these copies stay, but no longer follow the old account.',
  'confirm.progress.stopped.why':
    'Nothing was removed. What was copied and their records stay where they are, as they were when it stopped. Switching it back on continues where it stopped: new items are copied, edits are picked up, and deletions in the old account are reported.',
  // One its owner stopped (0128 T4): the same state, and Resume is the way back.
  'confirm.progress.stoppedByYou':
    'Stopped by you: these copies stay, but no longer follow the old account until resumed.',
  'confirm.progress.stoppedByYou.why':
    "Nothing was removed. The copies and their record stay as they were when you stopped it. Resuming it, on the migration's page, continues where it stopped. New items are copied, edits are picked up, and deletions in the old account are reported.",
  'confirm.snapshot.heading': 'Pre-start scan (snapshot)',
  'confirm.snapshot.more':
    'Counted once before the start, to show what would be copied. The old account keeps changing after that, and these numbers do not. Live progress above shows where things stand now.',
  'confirm.state.pending': 'Pending',
  'confirm.state.in_progress': 'Syncing',
  'confirm.state.completed': 'Completed',
  'confirm.state.failed': 'Failed',
  'confirm.state.skipped': 'Skipped',
  'confirm.state.stopped': 'Stopped',
  'confirm.foundInSource': 'What we found in the old account',
  'confirm.starting': 'Starting…',
  'decisions.presets.heading': 'Standing answers',
  'decisions.presets.intro':
    'Categories set to answer themselves are still recorded here, but need nothing from you.',
  'decisions.presets.intro.more': 'You can see what was noticed and what closed it.',
  'decisions.presets.newMailbox': 'When a mailbox appears that no migration covers',
  'decisions.presets.ask': 'Ask me',
  'decisions.presets.auto': 'Answer automatically',
  'decisions.presets.saved': 'Saved.',
  'decisions.presets.readError':
    'Could not read the standing answers; some categories may be answered without showing which.',
  'decisions.presets.readOnly': 'An owner or admin sets these.',
  // The permission handover, on Finish (workplan 0029 T4, SAD §14.2).
  // The list before the switch, the shares right after it (ADR-0032 §5; the
  // owner, 2026-12-29). The heading and its line are the same with mail and
  // without. Only what was shared differs.
  'permissions.heading': 'Share again right after the switch',
  'permissions.body': 'Shares do not come along, so get the list before you switch.',
  'permissions.body.more':
    'Who could see whose calendar, and who had access to which shared files. None of that comes along. Get the list before you switch, because it is read from the old account. Work through it in the new account right after the switch. Until you share something again, the other person cannot open it there. The list starts with naming what it could not read.',
  'permissions.body.more.noMail':
    'Who had access to which shared files and folders. None of that comes along. Get the list before you switch, because it is read from the old account. Work through it in the new account right after the switch. Until you share something again, the other person cannot open it there. The list starts with naming what it could not read.',
  // In step with the managed report's own sentence for the second blind spot
  // (`DRIVE_SHARING_NOT_INVENTORIED_FOR_A_TESTER` in connectors, the owner,
  // 2026-10-14): a permission that reaches every file in the organisation,
  // not asked for, so note the sharing by hand. Said for both editions, since
  // the appliance's owner may grant it: "only if".
  'permissions.blindSpot':
    "Two blind spots: who could open or send from someone else's mailbox, and sharing on OneDrive and SharePoint.",
  'permissions.blindSpot.more':
    "Who had full access to someone else's mailbox or could send as it: Microsoft does not give us that, so you set it up again yourself in the new account. Sharing on OneDrive and SharePoint is read only if Ownpace was given an extra permission that reaches every file in your organisation, and Ownpace does not ask for it. Where it was not read, note your file and folder sharing by hand before you switch over. The document says which of the two it actually read, and how to cover the rest.",
  // A Microsoft account connected with one person's own sign-in (the `microsoft`
  // kind, as an Outlook.com account is connected; the owner, 2026-10-16). The
  // two lines above are an organisation's: someone else's mailbox, and every
  // file in the organisation. This one is true of a personal and a work or
  // school account alike, in step with the report's `microsoftAccount…NotRead`.
  'permissions.blindSpot.microsoftAccount':
    'Three blind spots: who else could open or send from this mailbox, calendar sharing, and OneDrive sharing.',
  'permissions.blindSpot.microsoftAccount.more':
    "Ownpace does not read who you gave access to in a Microsoft account connected with your own sign-in. Note who could open your mailbox or send from it, and who you shared calendars, files and folders with, from Outlook's and OneDrive's settings before you switch over. The document lists the same three.",
  // The same line for a Google source: Drive sharing IS read, and so is who a
  // calendar is shared with, since 2026-12-24 (workplan 0171 T7), so the one
  // blind spot left is the mailbox's. Google can still refuse a list, and the
  // document says so when it did.
  'permissions.blindSpot.google': 'One blind spot: Gmail delegation and send-as.',
  'permissions.blindSpot.google.more':
    'Who could read or send from someone’s Gmail: Ownpace does not read that from Google, so note it yourself in the Gmail settings. Who files on Google Drive and copied calendars are shared with is read, and is in the list. Where Google would not say, the document says so.',
  'permissions.download': 'Get the list of shares',
  'permissions.failed': 'The list of shares could not be fetched.',
  // Shared addresses, on Review & confirm (workplan 0027 T4).
  'sharedAddresses.heading': 'Shared addresses found',
  'sharedAddresses.pattern.shared_s': 'Shared mailbox (the store is copied)',
  'sharedAddresses.pattern.distribution_d': 'Distribution list (the members are recreated)',
  'sharedAddresses.pattern.unknown': 'Which kind? Waiting on you',
  'sharedAddresses.members': 'members',
  // Not "0 members": the list could not be read, and recreating a group from
  // an unread list would produce an empty one on the target.
  'sharedAddresses.membersUnknown': 'members could not be read',
  'sharedAddresses.empty': 'Nothing listed; the old provider may not be able to list groups at all.',
  'sharedAddresses.empty.why':
    'An IMAP account cannot list groups at all, and a Microsoft 365 account needs application permissions before it can. Shared addresses can also be added by hand.',
  'sharedAddresses.readError': 'Could not read the discovered shared addresses.',
  // Pattern D recreation is entirely manual: no target platform this tool
  // supports exposes an interface for creating a mail group.
  'sharedAddresses.runbook.intro':
    'Distribution lists are recreated at the new provider by hand; no provider offers a way.',
  'sharedAddresses.runbook.download': 'Get the step-by-step list',
  'sharedAddresses.runbook.failed': 'The steps could not be fetched.',
  'decisions.title': 'Needs you',
  'decisions.waiting': 'Needs a decision',
  'decisions.intro':
    'Changes the sync noticed that only you can decide about. Nothing happens until you answer.',
  'decisions.readError': 'Could not read what is waiting on you.',
  'decisions.dismiss': 'Dismiss',
  // The two named answers to §14.1's question. This category has no proposed
  // default on purpose — not knowing which of the two it is is the whole
  // reason it is being asked — so the answers are buttons rather than an
  // accept. Kept short: the question itself is in the summary above them.
  'decisions.sharedAddress.shared_s': 'One shared mailbox',
  'decisions.sharedAddress.distribution_d': 'A distribution list',
  // The recorded answer under "Already decided", in words rather than the
  // JSON it is stored as (UX sweep, 2026-10-17), and the two facts the
  // Details fold shows.
  'decisions.answer.acceptDefault': 'Accepted the proposal',
  'decisions.answer.preset': 'Your standing answer',
  'decisions.detail.address': 'Address',
  'decisions.detail.displayName': 'Name',
  // Who closed it, when there is no answer in words to hang "by" on.
  'decisions.decidedBy': 'Decided by {who}',
  'decisions.empty.noDetectors':
    'Nothing needs a decision. We look for changes once a day, such as a new mailbox. Where we could not look, an empty list does not mean nothing changed.',
  'decisions.empty.answered': 'Nothing has been decided yet.',
  'decisionCategory.new_mailbox': 'New mailbox',
  'decisionCategory.deleted_mailbox': 'Deleted mailbox',
  'decisionCategory.quota': 'Quota',
  'decisionCategory.shared_address_pattern': 'Shared address',
  'decisionCategory.offboarding': 'Offboarding',
  'decisionCategory.alias_removed': 'Alias removed',
  'decisionCategory.new_domain': 'New domain',
  'decisionCategory.rules_detected': 'Rules detected',
  'decisionCategory.target_drift': 'Changed in the new account',
  'decisionCategory.other': 'Other',
  'decisions.answeredBy': 'by',
  'decisions.answer': 'Answer:',
  'decisions.detailToggle': 'Details',
  'decisionStatus.resolved': 'Decided',
  'decisionStatus.auto_resolved': 'Decided by preset',
  'decisionStatus.dismissed': 'Dismissed',
} as const;

export const nl: Record<keyof typeof en, string> = {
  'confirm.progress.lastSynced': 'laatste ronde',
  'discovery.scanning': 'Wij tellen wat er in het oude account staat. Daar verandert niets.',
  'discovery.stillCounting': 'Nog aan het inventariseren: {domains}. Deze pagina werkt zichzelf bij.',
  'discovery.stillCounting.slow':
    'Nog aan het inventariseren: {domains}. Dit duurt langer dan normaal; herlaad de pagina om bij te werken.',
  'discovery.countedEarlier':
    'Cijfers voor {domains} komen van een eerdere inventarisatie, de laatste poging mislukte.',
  'discovery.th.type': 'Type',
  'discovery.th.collections': 'Collecties',
  'discovery.th.items': 'Items',
  'discovery.th.size': 'Grootte',
  'discovery.th.existing': 'Al in het nieuwe account',
  'discovery.th.problem': 'Probleem',
  'discovery.keptAsIs': 'blijven ongewijzigd',
  'discovery.generatedId.pre.one':
    'bericht kwam aan zonder Message-ID. We genereren er een en voegen die toe aan',
  'discovery.generatedId.pre.many':
    'berichten kwamen aan zonder Message-ID. We genereren er een en voegen die toe aan',
  'discovery.generatedId.strong': 'de kopie in uw nieuwe account.',
  'discovery.generatedId.post':
    'Het origineel in uw oude account verandert niet. Zo’n bericht wordt met de rest gekopieerd.',
  'discovery.unlisted.pre.one': 'bericht heeft geen Message-ID, en deze verbinding kan het er geen geven, dus het',
  'discovery.unlisted.pre.many': 'berichten hebben geen Message-ID, en deze verbinding kan ze er geen geven, dus ze',
  'discovery.unlisted.strong.one': 'wordt niet gekopieerd.',
  'discovery.unlisted.strong.many': 'worden niet gekopieerd.',
  'discovery.unlisted.post': 'Er verandert niets in uw oude account.',
  'discovery.leftOut.one': '{count} bericht blijft achter: {folders}.',
  'discovery.leftOut.many': '{count} berichten blijven achter: {folders}.',
  'discovery.leftOut.trash': 'Prullenbak',
  'discovery.leftOut.junk': 'Spam',
  'discovery.leftOut.how':
    'Deze mappen worden niet gekopieerd. Wilt u een bericht toch meenemen, verplaats het dan in uw oude account naar een andere map.',
  'discovery.gmailTotal':
    'Gmail telt zelf {count} berichten, zonder Spam en Prullenbak. De verificatie vergelijkt met dit aantal.',
  'discovery.errorWithheld.cell': 'Gestopt op een fout',
  'discovery.errorWithheld':
    'De melding van de aanbieder bij een inventarisatie die stopte, wordt niet getoond: de persoon heeft dit account zelf verbonden, en de melding kan bestanden van die persoon vermelden.',
  'discovery.colliding.pre.one':
    'item dat al in het nieuwe account staat, komt overeen met iets in het oude account. We',
  'discovery.colliding.pre.many':
    'items die al in het nieuwe account staan, komen overeen met iets in het oude account. We',
  'discovery.colliding.strong': 'behouden de kopie in het nieuwe account',
  'discovery.colliding.post': 'en overschrijven die niet. Al het andere dat er al staat, blijft ongemoeid.',
  'discovery.refusedNative.kind.document': 'Google Documenten',
  'discovery.refusedNative.kind.spreadsheet': 'Google Spreadsheets',
  'discovery.refusedNative.kind.presentation': 'Google Presentaties',
  'discovery.refusedNative.kind.drawing': 'Google Tekeningen',
  'discovery.refusedNative.kind.paper': 'Dropbox Paper-documenten',
  'discovery.refusedNative.kind.other': 'Google-bestanden',
  'discovery.refusedNative.kind.document.one': 'Google-document',
  'discovery.refusedNative.kind.spreadsheet.one': 'Google-spreadsheet',
  'discovery.refusedNative.kind.presentation.one': 'Google-presentatie',
  'discovery.refusedNative.kind.drawing.one': 'Google-tekening',
  'discovery.refusedNative.kind.paper.one': 'Dropbox Paper-document',
  'discovery.refusedNative.kind.other.one': 'Google-bestand',
  'discovery.refusedNative.strong': 'worden niet gekopieerd',
  'discovery.refusedNative.post':
    'met dit exportformaat. Kies er een die wel zou passen, of laat ze achter.',
  'discovery.refusedNative.strong.one': 'wordt niet gekopieerd',
  'discovery.refusedNative.post.one':
    'met dit exportformaat. Kies er een die wel zou passen, of laat het achter.',
  'confirm.refusedAck': 'Ik begrijp dat {kinds} ({n} bestanden) niet worden gekopieerd.',
  'confirm.refusedAck.one': 'Ik begrijp dat {kinds} (1 bestand) niet wordt gekopieerd.',
  'confirm.format.saved': 'Opgeslagen.',
  'confirm.format.countingAgain': 'De bestanden worden opnieuw geteld.',
  'confirm.format.office': '{kinds} komen aan als Microsoft Office-bestanden ({exts}).',
  'confirm.format.odf': '{kinds} komen aan als OpenDocument-bestanden ({exts}).',
  'confirm.format.image': '{kinds} komen aan als afbeeldingen ({exts}).',
  'confirm.format.pdf': '{kinds} komen aan als PDF-bestanden, die niet te bewerken zijn.',
  'confirm.format.paper.markdown': 'Dropbox Paper-documenten komen aan als Markdown-bestanden (.md).',
  'confirm.format.paper.html': 'Dropbox Paper-documenten komen aan als HTML-bestanden (.html).',
  'confirm.format.change': 'Formaat wijzigen',
  'applyFlag.readFailed':
    'Het is niet gelukt te lezen of het automatisch verwijderen van oude kopieën van inmiddels verplaatste bestanden aan staat:',
  'applyFlag.config.pre': 'Op deze appliance staat de waarde in het configuratiebestand van de mapping',
  'applyFlag.config.post': '; bewerk het bestand en herstart om dit te wijzigen.',
  'autoApply.on':
    'Automatisch verwijderen van oude kopieën van inmiddels verplaatste bestanden staat aan voor deze migratie.',
  'autoApply.off':
    'Automatisch verwijderen van oude kopieën van inmiddels verplaatste bestanden staat uit voor deze migratie (de standaard).',
  'autoApply.hint':
    'Werkt automatisch: alleen oude kopieën van inmiddels verplaatste bestanden, nooit verwijderingen.',
  'autoApply.why':
    'Alleen wanneer dezelfde bytes aantoonbaar onder de nieuwe naam aanwezig zijn, de koppeling uniek is, de melding een volledige ronde heeft doorstaan en er geen onevenredige bulkgebeurtenis optreedt. Alles wat wordt geweigerd, blijft op het scherm Verplaatsingen staan, voor u om te beoordelen. Wat in het oude account is verwijderd, wordt in het nieuwe account nooit automatisch verwijderd.',
  'autoApply.turnOn': 'Automatisch verwijderen inschakelen',
  'autoApply.turnOnArmed': 'Bevestig: oude kopieën onbeheerd verwijderen',
  'autoApply.turnOff': 'Automatisch verwijderen uitschakelen',
  'autoApply.ownerOnly': 'Alleen de eigenaar van de organisatie kan dit aan- of uitzetten.',
  'confirm.nextSteps': 'Hierna, in volgorde nodig voor de overstap:',
  'confirm.title': 'Controleer en bevestig uw migratie',
  'confirm.intro': 'Er is nog niets gekopieerd. Controleer wat er wordt gekopieerd en start het daarna.',
  'confirm.introResume':
    'Deze migratie is gepauzeerd. Wat al gekopieerd is, blijft staan. Als u haar opnieuw start, gaat ze verder waar ze gebleven was.',
  'confirm.titleResume': 'Verder gaan met deze migratie',
  'confirm.readError': 'De migraties konden niet worden gelezen.',
  'confirm.noMappings': 'Geen migraties geconfigureerd.',
  'confirm.noMappings.how':
    'De appliance leest migraties als JSON-bestanden uit de configuratiemap.',
  'confirm.noMappings.more':
    'Op Docker is dat de gekoppelde config-map; op Windows C:\\ProgramData\\Ownpace\\config. Kopieer mapping.json.example, vul uw bron en doel in, verwijs naar geheimen via de naam van een omgevingsvariabele en herstart de appliance: de map wordt eenmalig bij het starten gelezen. De volledige uitleg staat in docs/selfhost-quickstart.md, stap 3.',
  'confirm.start': 'Start migratie',
  'confirm.startError': 'Starten is niet gelukt:',
  'confirm.startErrorFallback': 'het verzoek is mislukt',
  'confirm.countError': 'Het inventariseren is niet gestart:',
  'confirm.countAgain': 'Dit scherm gaat vanzelf verder zodra een migratie weer begint.',
  'confirm.startWaits': 'U kunt starten zodra de inventarisatie binnen is, of uiterlijk na 15 minuten.',
  'confirm.countUnfinished':
    'De inventarisatie was na 15 minuten niet klaar. U kunt toch starten: wat niet gekopieerd kan worden, staat op de pagina van de migratie zodra het gevonden is.',
  'confirm.manifestError': 'De lijst van wat er wordt gekopieerd kon niet worden gelezen:',
  'scope.noneListed': 'Voor deze aanbieder is hier niets vermeld.',
  'confirm.openConsole': 'Open de migratieconsole',
  'confirm.whatMigrates': 'Wat wordt er gekopieerd',
  'limits.title': 'Limieten',
  'limits.file':
    'Een bestand dat groter is dan {size}, of waarvan het kopiëren langer dan een uur duurt, wordt niet gekopieerd. U vindt het bij Mislukkingen en kopieert het met de hand.',
  'limits.trashAndSpam':
    'E-mail in de prullenbak en in spam wordt niet gekopieerd. Verplaats een bericht dat u wilt houden eerst naar een andere map.',
  'limits.migrations':
    'Uw organisatie kan {n} migraties tegelijk hebben die nog niet zijn afgerond. Eén migratie gaat van één oud account naar één nieuw account, dus één persoon kan er meer nodig hebben.',
  'limits.turns':
    'Migraties gaan om de beurt: meestal hooguit {n} tegelijk voor uw organisatie, minder als het druk is. De andere wachten.',
  'limits.notRead': 'De limieten van deze dienst konden nu niet worden gelezen.',
  'confirm.note.active': 'Actief. Er wordt gesynchroniseerd volgens schema en wat uw aandacht nodig heeft wordt gemeld.',
  'confirm.note.cutover': 'In overstap.',
  'confirm.note.done': 'Afgerond. Deze migratie synchroniseert niet meer.',
  'confirm.note.continuous':
    'Doorlopend. De overstap is gemaakt, maar we blijven synchroniseren.',
  'confirm.introStarted':
    'Migraties hier zijn gestart. Live voortgang staat per migratie; de telling blijft als momentopname.',
  'confirm.progress.heading': 'Live voortgang',
  'confirm.progress.ofAbout': '{done} van ~{total}',
  'confirm.progress.allCopied': 'Alle {count} gekopieerd',
  'confirm.progress.allCopied.one': '1 gekopieerd',
  'confirm.progress.totalNotKnown': '{done} gekopieerd · totaal niet bekend',
  'confirm.progress.noneFound': 'niets gevonden om te kopiëren',
  'confirm.progress.listedButEmpty.one': '1 agenda gevonden, maar er is geen enkele afspraak uit gelezen',
  'confirm.progress.listedButEmpty.many': "{count} agenda's gevonden, maar er is geen enkele afspraak uit gelezen",
  'confirm.progress.failed': 'mislukt',
  'confirm.progress.retrying': 'in nieuwe poging',
  'confirm.progress.draftsWait.one': '1 concept wacht',
  'confirm.progress.draftsWait.many': '{count} concepten wachten',
  'confirm.progress.draftsWait.why':
    'Daar is de afgelopen dag nog aan geschreven. Ownpace kopieert een concept als er een dag niets aan is veranderd. Met Synchroniseer nu wordt het meteen gekopieerd, zoals het is.',
  'confirm.progress.leftAsIs':
    '{count} ongemoeid gelaten: deze stonden al in het nieuwe account, of waren sindsdien gewijzigd',
  'confirm.progress.leftAsIs.why':
    'Deze stonden al in het nieuwe account, of waren sindsdien gewijzigd, en zijn daarom met rust gelaten. Ze zijn niet overschreven. Ook een bestand waarvan een ander bestand daar de naam heeft, telt hier mee. Dat is niet gekopieerd, en het rapport noemt het.',
  'confirm.progress.lastActive': 'laatst actief',
  'confirm.progress.stopped':
    'Uitgeschakeld: deze kopieën blijven, maar blijven niet langer in sync met het oude account.',
  'confirm.progress.stopped.why':
    'Er is niets verwijderd. De kopieën en hun migratie-administratie blijven zoals toen het stopte. Bij inschakelen worden nieuwe items weer gekopieerd, wijzigingen opgepakt en verwijderingen in het oude account gemeld.',
  'confirm.progress.stoppedByYou':
    'Door u gestopt: deze kopieën blijven, maar volgen het oude account pas weer na hervatten.',
  'confirm.progress.stoppedByYou.why':
    'Er is niets verwijderd. De kopieën en hun migratie-administratie blijven zoals ze waren toen u het stopte. Hervatten, op de pagina van de migratie, gaat verder waar het stopte: nieuwe items worden gekopieerd, wijzigingen opgepakt en verwijderingen in het oude account gemeld.',
  'confirm.snapshot.heading': 'Scan van voor de start (momentopname)',
  'confirm.snapshot.more':
    'Een eenmalige inventarisatie, vóór u start, zodat helder is wat we gaan kopiëren. U kunt gewoon blijven werken in het oude account. Deze aantallen wijzigen verder niet. De voortgang hierboven laat zien hoe het er nu voor staat.',
  'confirm.state.pending': 'In afwachting',
  'confirm.state.in_progress': 'Synchroniseert',
  'confirm.state.completed': 'Voltooid',
  'confirm.state.failed': 'Mislukt',
  'confirm.state.skipped': 'Overgeslagen',
  'confirm.state.stopped': 'Gestopt',
  'confirm.foundInSource': 'Wat we in het oude account hebben gevonden',
  'confirm.starting': 'Bezig met starten…',
  'decisions.presets.heading': 'Vaste antwoorden',
  'decisions.presets.intro':
    'Categorieën die vanzelf worden opgelost via uw eerdere beslissingen, worden hier nog vastgelegd.',
  'decisions.presets.intro.more': 'U ziet wat is opgemerkt en waardoor het is afgesloten.',
  'decisions.presets.newMailbox': 'Als er een postvak verschijnt dat geen migratie omvat',
  'decisions.presets.ask': 'Vraag het mij',
  'decisions.presets.auto': 'Automatisch beantwoorden',
  'decisions.presets.saved': 'Opgeslagen.',
  'decisions.presets.readError':
    'De vaste antwoorden zijn niet gelezen; sommige categorieën worden mogelijk beantwoord zonder te tonen welke.',
  'decisions.presets.readOnly': 'Een eigenaar of beheerder stelt dit in.',
  'permissions.heading': 'Deel opnieuw, meteen na de overstap',
  'permissions.body': 'Deelrechten gaan niet mee, dus haal de lijst op voordat u overstapt.',
  'permissions.body.more':
    'Wie wiens agenda kon zien, en wie bij welke gedeelde bestanden kon. Dat gaat niet mee. Haal de lijst op voordat u overstapt, want die wordt uit het oude account gelezen. Werk de lijst meteen na de overstap door in het nieuwe account. Tot u iets opnieuw deelt, kan de ander er daar niet bij. Bovenaan de lijst staat wat niet kon worden gelezen.',
  'permissions.body.more.noMail':
    'Wie bij welke gedeelde bestanden en mappen kon. Dat gaat niet mee. Haal de lijst op voordat u overstapt, want die wordt uit het oude account gelezen. Werk de lijst meteen na de overstap door in het nieuwe account. Tot u iets opnieuw deelt, kan de ander er daar niet bij. Bovenaan de lijst staat wat niet kon worden gelezen.',
  'permissions.blindSpot':
    'Twee blinde vlekken: wie het postvak van een ander kon openen of eruit kon verzenden, en delen op OneDrive en SharePoint.',
  'permissions.blindSpot.more':
    'Wie volledige toegang tot een (ander) postvak had of uit die naam kon verzenden: Microsoft geeft deze info niet aan Ownpace, dat moet u zelf overzetten. Delen op OneDrive en SharePoint wordt alleen gelezen als Ownpace een extra toestemming kreeg die bij elk bestand in uw organisatie kan, en Ownpace vraagt daar niet om. Is het niet gelezen, noteer dan zelf hoe uw bestanden en mappen gedeeld zijn voordat u overstapt. Het document zegt welke wel te lezen waren, en hoe u de rest overzet.',
  'permissions.blindSpot.microsoftAccount':
    'Drie blinde vlekken: wie dit postvak nog meer kon openen of eruit kon verzenden, delen van agenda’s, en delen op OneDrive.',
  'permissions.blindSpot.microsoftAccount.more':
    'Bij een Microsoft-account dat met uw eigen aanmelding is verbonden, leest Ownpace niet aan wie u toegang gaf. Noteer vanuit de instellingen van Outlook en OneDrive wie uw postvak kon openen of eruit kon verzenden, en met wie u agenda’s, bestanden en mappen deelde, voordat u overstapt. Het document noemt dezelfde drie.',
  'permissions.blindSpot.google': 'Eén blinde vlek: Gmail-gemachtigden en verzenden-als.',
  'permissions.blindSpot.google.more':
    "Wie iemand anders' Gmail kon lezen of uit die mailbox kon verzenden: dat leest Ownpace niet uit bij Google, dus noteer deze instellingen zelf en zet ze over. Met wie bestanden op Google Drive en gekopieerde agenda's gedeeld zijn, wordt wel gelezen en staat in de lijst. Wilde Google het niet zeggen, dan staat dat in het document.",
  'permissions.download': 'Haal de lijst met deelrechten op',
  'permissions.failed': 'De lijst met deelrechten kon niet worden opgehaald.',
  'sharedAddresses.heading': 'Gevonden gedeelde adressen',
  'sharedAddresses.pattern.shared_s': 'Gedeeld postvak (het postvak wordt gekopieerd)',
  'sharedAddresses.pattern.distribution_d': 'Distributielijst (de leden worden opnieuw aangemaakt)',
  'sharedAddresses.pattern.unknown': 'Welke soort? Wacht op u',
  'sharedAddresses.members': 'leden',
  'sharedAddresses.membersUnknown': 'leden konden niet worden gelezen',
  'sharedAddresses.empty': 'Niets gevonden; de oude aanbieder kan groepen misschien helemaal niet opsommen.',
  'sharedAddresses.empty.why':
    'Een IMAP-account kan groepen helemaal niet opsommen, en een Microsoft 365-account heeft daarvoor toepassingsmachtigingen nodig. Gedeelde adressen kunnen ook met de hand worden toegevoegd.',
  'sharedAddresses.readError': 'De gevonden gedeelde adressen konden niet worden gelezen.',
  'sharedAddresses.runbook.intro':
    'Distributielijsten maakt u met de hand opnieuw aan; geen aanbieder doet dat voor u.',
  'sharedAddresses.runbook.download': 'Haal de stappenlijst op',
  'sharedAddresses.runbook.failed': 'De stappen konden niet worden opgehaald.',
  'decisions.title': 'Wacht op u',
  'decisions.waiting': 'Vraagt om een beslissing',
  'decisions.intro':
    'Veranderingen die de synchronisatie opmerkte en waarover alleen u beslist; niets gebeurt tot u antwoordt.',
  'decisions.readError': 'Het is niet gelukt te lezen wat op u wacht.',
  'decisions.dismiss': 'Terzijde leggen',
  'decisions.sharedAddress.shared_s': 'Eén gedeeld postvak',
  'decisions.sharedAddress.distribution_d': 'Een distributielijst',
  'decisions.answer.acceptDefault': 'Voorstel aangenomen',
  'decisions.answer.preset': 'Uw vaste antwoord',
  'decisions.detail.address': 'Adres',
  'decisions.detail.displayName': 'Naam',
  'decisions.decidedBy': 'Besloten door {who}',
  'decisions.empty.noDetectors':
    'Er hoeft niets beslist te worden. We kijken eenmaal per dag of er iets veranderd is, zoals een nieuw postvak. Waar we niet konden kijken, betekent een lege lijst niet dat er niets veranderd is.',
  'decisions.empty.answered': 'Er is nog niets besloten.',
  'decisionCategory.new_mailbox': 'Nieuw postvak',
  'decisionCategory.deleted_mailbox': 'Verwijderd postvak',
  'decisionCategory.quota': 'Quotum',
  'decisionCategory.shared_address_pattern': 'Gedeeld adres',
  'decisionCategory.offboarding': 'Vertrek',
  'decisionCategory.alias_removed': 'Alias verwijderd',
  'decisionCategory.new_domain': 'Nieuw domein',
  'decisionCategory.rules_detected': 'Regels gedetecteerd',
  'decisionCategory.target_drift': 'Gewijzigd in het nieuwe account',
  'decisionCategory.other': 'Overig',
  'decisions.answeredBy': 'door',
  'decisions.answer': 'Antwoord:',
  'decisions.detailToggle': 'Details',
  'decisionStatus.resolved': 'Besloten',
  'decisionStatus.auto_resolved': 'Besloten via vast antwoord',
  'decisionStatus.dismissed': 'Terzijde gelegd',
};
