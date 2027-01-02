// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The organisation: its members, settings, sharing and notifications.
 *
 * One area of the dictionary (`../strings.ts`), English and Dutch in one
 * file, the Dutch in the English order. `nl` is typed against `en`, so a
 * key missing from either is a typecheck failure here.
 */

export const en = {
  // THE SETTINGS PANEL ON A RUNNING MIGRATION (0125 T3) — the screen behind the
  // remedy `policy_refused` prints per item: *"set an export policy on the
  // mapping"*. It named an action the product did not have; these are the words
  // of the one it has now. The chooser's own labels are the wizard's, above,
  // because it is the same control asked in a second place.
  'settings.exportPolicy': 'Export format for Google files',
  'settings.exportPolicy.save': 'Save this format',
  'settings.exportPolicy.saving': 'Saving…',
  'settings.exportPolicy.saved': 'Saved. The next pass uses it.',
  // What changing it does NOT do, before the press rather than after. Items
  // already copied keep the format they arrived in: this tool never overwrites
  // what is on the new system (hard rule 2), so the new format applies from
  // here on.
  // Since 0042 T8 (b)'s second half: what the new names mean for the copies
  // already there (the owner, 2026-09-23: "The export-format setting says this
  // before you save").
  'settings.exportPolicy.consequence':
    'Changed kinds are copied under their new names. Old copies stay, listed as earlier exports.',
  'settings.exportPolicy.consequence.why':
    'A Google document has no file name of its own: its format gives it one (Report.docx, Report.odt), and the name is how a migration recognises a file. So under a new format the next pass copies each document under its new name. Nothing in the new account is rewritten or removed: a copy made in the old format stays where it is, and the Deletions screen lists it as an earlier export, never as deleted in Google. Keep it, or remove it yourself in the new account. Where a new format gives a document the same name, each copy records which format it was made under, so a later pass reads the change as a format change and never as an edit.',
  // WHAT HAPPENS TO THE FILES THE OLD FORMAT REFUSED (0125 T5, and since 0042
  // T8 (b) the pass does it). A Google file's name comes from its format, so
  // under a new one it is a new name: the next pass tries it, and closes the
  // refusal it left under the old name. The save itself changes no row.
  'settings.exportPolicy.refusedBefore':
    'The next pass tries Google files again and will close a previous refusal of old format.',
  // The same sentence with the count, used only when the count is KNOWN and
  // above zero: a queue we could not read must not read as a queue of none.
  // One and many each have their sentence (workplan 0189 T18, r): these read *file(s)* and *doc(s)*.
  'settings.exportPolicy.refusedBefore.count':
    'The next pass tries {count} Google files with the new format that were refused under the old format.',
  'settings.exportPolicy.refusedBefore.count.one':
    'The next pass tries 1 Google file with the new format that was refused under the old format.',
  'settings.exportPolicy.refusedBefore.why':
    'A Google file’s name comes from its format (Report.docx, Report.odt), and the name is how a migration recognises a file, so under a new format each one is new to it. The next pass tries each under its new name. The refusal recorded under the old name closes by itself, because the file is no longer listed by it. If the new format cannot carry a file either, it stays on the Failures screen, under its new name. Saving changes nothing by itself: the pass does. A file you chose to leave behind stays left behind.',
  'settings.exportPolicy.toFailures': 'See them on the Failures screen',
  'settings.exportPolicy.refused': 'This could not be changed:',
  'settings.exportPolicy.failed': 'That did not save:',
  // THE SAME PANEL ON A DROPBOX MIGRATION (workplan 0150 T3 (d); D7: one key,
  // one panel, one rule). Its title is the words the Paper refusal names, on
  // the row and in `failure.policyRefused.dropbox`.
  'settings.exportPolicy.paper': 'Export format for Paper docs',
  'settings.exportPolicy.paper.consequence':
    'Paper docs are copied again under their new names. Old copies stay, listed as earlier exports.',
  'settings.exportPolicy.paper.consequence.why':
    'A Paper doc has no file name of its own: its format adds one to its name (Notes.paper.md, Notes.paper.html), and the name is how a migration recognises a file. So under a new format, the next pass copies each Paper doc under its new name. Nothing in the new account is rewritten or removed: a copy in the old format stays where it is, and the Deletions screen lists it as an earlier export, never as deleted in Dropbox. Keep it, or remove it yourself in the new account.',
  'settings.exportPolicy.paper.refusedBefore':
    'The next pass tries the Paper docs again that were left behind.',
  // With the count, only when it is KNOWN and above zero, as Drive's.
  'settings.exportPolicy.paper.refusedBefore.count':
    'The next pass tries {count} Paper docs in this format again that were left behind.',
  'settings.exportPolicy.paper.refusedBefore.count.one':
    'The next pass tries 1 Paper doc in this format again that was left behind.',
  'settings.exportPolicy.paper.refusedBefore.why':
    'Under a format a Paper doc arrives under a new name (Notes.paper.md), so it is new to the migration. The next pass copies each one, and the line recorded under its old name closes by itself, because the doc is no longer listed by it. A doc Dropbox does not offer in this format stays on the Failures screen. Saving changes nothing by itself: the pass does. Other documents Dropbox keeps in a format of its own stay behind.',
  // HOW OFTEN A MIGRATION SYNCS, changed on its own page (the owner,
  // 2026-09-28). The four cadences are the wizard's own words.
  'settings.schedule': 'How often to look for changes',
  'settings.schedule.own': 'Now: {schedule}, set outside this page.',
  // The first copy runs pass after pass whatever the schedule, and the
  // schedule applies once every data type has been copied once (workplan
  // 0156 T5; the owner, 2026-10-03). Until then this said a daily schedule
  // copied for 50 minutes a day, which was true and was the defect.
  'settings.schedule.hint': 'Passes run back to back until the first copy is done.',
  'settings.schedule.hint.why':
    'A pass runs at most 50 minutes. Until every data type has been copied once in full, the next pass starts as soon as the last one ends, and no sooner than 15 minutes after it started, whatever this schedule says. A daily download limit at the old provider is waited out first. After that, passes follow this schedule and copy only what is new or has changed. Items that could not be copied wait for you on the Failures screen. On Automatic the days count from when everything was copied, or from the last time someone opened this migration or pressed Sync now, whichever is later.',
  // Free's pace (workplan 0157 T4): one pass a day outside the alpha, whatever
  // the schedule; the faster cadences are not offered, and this says why, with
  // the link after it as the way to a higher tier. Also what a schedule the
  // route refused at the pace says (`free_pace_schedule`).
  'settings.schedule.freePace':
    'On Free a migration looks for changes once a day. A higher plan syncs as often as every 15 minutes.',
  'settings.schedule.freePace.link': 'See the plans on the Billing page.',
  'settings.schedule.save': 'Save this schedule',
  // Why the button is pale, under it (workplan 0189 T7, small finding g).
  'settings.schedule.needs': 'Choose another schedule first.',
  'settings.schedule.saving': 'Saving…',
  'settings.schedule.saved': 'Saved. The next pass follows it.',
  'settings.schedule.refused': 'This could not be changed:',
  'settings.schedule.failed': 'That did not save:',
  // WHAT THIS MIGRATION COPIES, and what it may still gain (workplan 0125 T6).
  // Adding only: the page never offers to take a data type off.
  'settings.kinds': 'Data types this migration copies',
  'settings.kinds.add': 'Add {kindWord}',
  'settings.kinds.adding': 'Adding…',
  'settings.kinds.added': '{kind} added. The next pass copies it.',
  // Before the press, like the export format's: what adding does and does not do.
  'settings.kinds.consequence':
    'An added data type is copied from the next pass. Nothing already copied changes.',
  'settings.kinds.consequence.why':
    'The new data type is copied in full from the next pass on, the way every data type is copied the first time: pass after pass, whatever the schedule, until it has been copied once. The ones this migration already copied carry on where they were. A data type cannot be taken off again here: what it had copied would stay in the new account with nothing keeping it up to date.',
  'settings.kinds.failed': 'That was not added:',
  // STOP AND RESUME ONE DATA TYPE (workplan 0128 T4, slice 3c). Offered where
  // the stop door accepts the press; what a stop does is said before it.
  // Sentence case: the data type mid-label is lower-cased ({kindWord}).
  'settings.kinds.stop': 'Stop {kindWord}',
  'settings.kinds.resume': 'Resume {kindWord}',
  'settings.kinds.stopping': 'Stopping…',
  'settings.kinds.resuming': 'Resuming…',
  'settings.kinds.stoppedByYou': 'stopped by you',
  'settings.kinds.stopped': '{kind} is stopped. What was copied stays; resume to continue.',
  'settings.kinds.resumed': '{kind} is resumed. The next pass continues where we left off.',
  'settings.kinds.stop.consequence':
    'A stopped data type keeps what it copied, but no longer follows the old account. Resuming it continues where it stopped.',
  'settings.kinds.stop.consequence.why':
    'For an account that closes before the others: stop the mail on the day the old mailbox closes, while calendars, contacts and files, for example, are still copied. Nothing is removed on either side. The last data type still being copied cannot be stopped; to stop everything, end the migration.',
  'settings.kinds.held.lastOne':
    'The last data type is still active. To stop it, end the migration instead.',
  'settings.kinds.held.notRunning': 'This can be resumed once the migration runs again.',
  'settings.kinds.stop.failed': 'That did not change:',
  // A data type the rule refuses, by its `code` (UX sweep, 2026-10-17): the
  // rule's own `reason` is English for the API and its logs. 'Test' is the
  // Accounts row's button (connections.test).
  'settings.kinds.refused.afterCutover':
    'Can no longer be added once the switch has started. Start a new migration for it.',
  'settings.kinds.refused.measured':
    'One of the two accounts said it cannot hold this. If that has changed, press Test on the Accounts page.',
  // The channel's state, shown only when it is OFF (0043 T3). "On" is not worth
  // a banner; "off" is the state somebody has to act on, and until now it was
  // visible only in a container log line written once at boot.
  'notifications.off': 'Email notifications are off',
  'notifications.offHint':
    'Nobody is emailed when this migration needs a decision; configure SMTP to turn that on.',
  'notifications.offReason': 'Reason given by the server:',
  'sharing.title': 'Sharing checklist',
  'sharing.intro': 'Who you share with, of what this migration copies, one row per share.',
  'sharing.intro.more':
    'Settle each row: apply the share in the new account, tick it as done by hand, or skip on purpose. Done and Skip both settle a row, and they record different things: Done means this access was re-established by hand, Skip means it is deliberately not carried across. After a cutover those are different answers to "why can this person no longer open what was shared?". Every settled row keeps who decided, and when.',
  'sharing.progressSettled': 'settled',
  'sharing.openManualNote.one':
    '1 row needs a step from you in the new account; mark it done here afterwards.',
  'sharing.openManualNote.many':
    '{count} rows need a step from you in the new account; mark them done here afterwards.',
  // BEFORE THE SWITCH NOTHING HERE SHARES (workplan 0052 T10), so there is no press
  // for it. Said once, near the top: what waits, for when, and what can be done now.
  // `{what}` is one of the two under it or both, for each has a switch of its own.
  'sharing.beforeSwitch':
    'Ownpace can only share {what} for you after the switch. You can already mark rows done or skip them.',
  'sharing.beforeSwitch.calendars': 'calendars',
  'sharing.beforeSwitch.files': 'files and folders',
  'sharing.rescan': 'Refresh from the old account…',
  'sharing.reading': 'The old account is being read. This can take a few minutes.',
  // It stands on top of the page, where *The request did not complete.* was read as
  // the answer to a press further down (2027-01-02). So it says which one it was.
  'sharing.reading.noAnswer': 'Reading the old account got no answer. Try again later.',
  // What a refresh did not read, each thing said once (the owner, 2027-01-01): a
  // title, a line for each (`sharing-not-read.ts` in shared), and what it means.
  // Once before the switch, and once for what is past it or finished.
  'sharing.notRead.before': 'Not read. Note this yourself before you switch over:',
  'sharing.notRead.before.end': 'Whoever had access there no longer has it once you have switched.',
  'sharing.notRead.after': 'Not read. Look this up yourself in your old account:',
  'sharing.notRead.after.end': 'Whoever had access there does not have it in the new account by itself.',
  // An empty list says why it is empty. Before a refresh, in words that are true
  // after an earlier visit too: whether it was ever read, nothing remembers.
  'sharing.empty': 'Nothing is listed here yet. Refresh from the old account to see who you shared things with.',
  'sharing.lastRead': 'Last read: {at}',
  // After one: all of it was read; what was read, under a box with the rest; or
  // nothing of it can be, as of a migration of contacts alone.
  'sharing.empty.read': 'The old account has been read. You share nothing of what this migration copies.',
  'sharing.empty.rest': 'What was read, you share with nobody.',
  'sharing.empty.none': 'Ownpace does not read who you shared with for what this migration copies.',
  // Beside the list or in place of it, where the migration copies things of that
  // kind too: only what is somebody's own to share was read.
  'sharing.fromOthers':
    'What somebody else shares with you is not on this list. The others who can open it do not come along to the new account.',
  // And a file in there that has somebody of its own. The old account does not say who put them on it.
  'sharing.apartInTheirs':
    'In a folder of somebody else, a file is shared separately, perhaps by you. That is not on this list, so look it up in the old account.',
  'sharing.apply': 'Share in the new account',
  'sharing.applyArmed': 'Press again: this shares and sends an invitation',
  // A calendar's own two lines (workplan 0171 T7). No mail goes out for one, it
  // can only be shared with an account, and a share shows all of it.
  'sharing.applyArmed.calendar': 'Press again: this shares the whole calendar',
  // A folder's: the new account can hold more in it than this migration brought.
  'sharing.applyArmed.folder': 'Press again: this shares the whole folder and sends an invitation',
  'sharing.wholeFolder': 'This shares the whole folder in the new account, with everything that is in it there.',
  // The same for a press on the items in a folder that is not shared itself, where
  // one of them is a folder: *the whole folder* was read as the one in the title.
  'sharing.wholeFolder.items':
    'An item that is itself a folder is shared in the new account with everything that is in it there.',
  'sharing.done': 'Mark done',
  'sharing.done.why': 'This access was re-established by hand in the new account.',
  'sharing.skip': 'Skip',
  'sharing.skip.why': 'This access is deliberately not carried across.',
  'sharing.linkShare': 'link share',
  // A calendar's right, in words (workplan 0189 T7, small finding j): what the
  // code that judges the row reads it as (`calendarShareIn`), then whose it is
  // where that is not one person's. The old system's own word follows in
  // brackets, as it came. A file's right stays that word alone.
  'sharing.role.read': 'may read',
  'sharing.role.write': 'may change',
  'sharing.role.part': 'sees only part',
  'sharing.role.holder.group': 'as a group',
  'sharing.role.holder.domain': 'everyone in the organisation',
  'sharing.role.holder.notAnswered': 'not answered yet',
  // A file's, where a press may not make the right again (`fileRole`).
  'sharing.role.noAddress': 'no address known',
  'sharing.role.elsewhere': 'on another server',
  'sharing.role.partly': 'not everything in it',
  'sharing.role.twins': 'two folders of this name',
  'sharing.manualBadge': 'manual',
  'sharing.granteeLabel': 'share with',
  'sharing.inviteNote': 'The new provider sends this address an invitation. Check the address first.',
  'sharing.inviteNote.calendar':
    'They need an account at the new provider: enter its name or address. They will then see the whole calendar there, also what was already in it.',
  'sharing.state.applied': 'shared in the new account',
  'sharing.state.doneManual': 'done by hand',
  'sharing.state.skipped': 'skipped',
  'sharing.loadFailed': 'The sharing checklist could not be read.',
  // 0123 T4 — a folder is one row, not two hundred. The fold is a lid, never a
  // replacement: opening a folder shows the very same rows with the very same
  // presses, and anything that differs from its folder never goes under a lid
  // at all.
  'sharing.group.items.one': '1 item',
  'sharing.group.items.many': '{count} items',
  'sharing.group.unnamedFolder': 'One folder (not itself shared)',
  // A folder we have no name for is identified by something inside it, and the
  // grant set is said in WORDS: `grantee:role` is the comparison key, and the
  // owner read one of those glued to a folder called `2017 Q2` and asked why an
  // email address had grown a month on the end of it.
  'sharing.group.holds': 'holds',
  'sharing.group.sharedWith': 'Shared with',
  'sharing.grant.link': 'anyone with the link',
  'sharing.group.doneAll': 'Mark all done',
  'sharing.group.skipAll': 'Skip all',
  // Every open row in it is a link, or a step that a person has to do themselves.
  'sharing.group.byHand.one': 'Ownpace cannot share this for you. Open the folder to see what you can do.',
  'sharing.group.byHand.many': 'Ownpace cannot share these for you. Open the folder to see what you can do.',
  // ONE PRESS OVER ONE FOLDER (2026-09-19), confirm-first. `done` and `skip`
  // record a decision and reach nobody; this one invites every person in the
  // folder the moment it lands, so every address is shown, editable and
  // confirmed before it is offered at all (ADR-0032 §6, at folder scale).
  'sharing.group.applyFolder': 'Share this folder in the new account',
  // Where the folder itself is not shared, the same press shares each of these
  // items and never the folder around them, which holds more than is listed
  // (2027-01-02). So it does not say that it shares the folder.
  'sharing.group.applyItems.one': 'Share this item in the new account',
  'sharing.group.applyItems.many': 'Share these items in the new account',
  'sharing.group.applyFolderArmed': 'Press again to invite them all',
  'sharing.group.confirmFirst': 'First check each address: one press invites them all.',
  'sharing.group.confirmFirst.why':
    'The new provider mails an invitation to each person as soon as something is shared with them. You cannot take that mail back. So you confirm each address here, one at a time. Ownpace fills in the address the old account had. You decide whether it is still right. If someone has moved to a new address too, change it. An address you confirm is remembered for that person’s other rows in this migration.',
  'sharing.group.addressLabel': 'send to',
  'sharing.group.confirmOne': 'Confirm',
  'sharing.group.confirmed': 'confirmed',
  'sharing.group.stillToConfirm.one': '1 address still to check.',
  'sharing.group.stillToConfirm.many': '{count} addresses still to check.',
  // What a folder press could not share (workplan 0136 T3's row-level half):
  // the heading over the server's own sentences, one per person and reason.
  // Not *refused*: a gate of ours (no share API) is in the same list.
  'sharing.group.refused.one':
    'Sharing in the new account did not work for 1 share in this folder. Its row stays open.',
  'sharing.group.refused.many':
    'Sharing in the new account did not work for {count} shares in this folder. Their rows stay open.',
  // What a folder press stopped before at the new system's limit on new
  // shares (workplan 0104): not refused, not tried, waiting. The server's
  // sentence under it says when to apply again.
  'sharing.group.waitingForLimit.one':
    '1 share in this folder waits for the new provider’s limit on new shares. Its row stays open; it was not refused.',
  'sharing.group.waitingForLimit.many':
    '{count} shares in this folder wait for the new provider’s limit on new shares. Their rows stay open; none was refused.',
  // When the answer came, in the reader's own clock, since the line stays on
  // the page until this folder is pressed again: the moment to apply again
  // when the new system named a wait, and the moment it answered otherwise,
  // for the server's sentence under it to count from.
  'sharing.group.waitingForLimit.after': 'Apply again after {time}.',
  'sharing.group.waitingForLimit.answeredAt': 'The new provider gave this answer at {time}.',
  'sharing.alone.unplaced': 'The old provider did not say where this sits, so it is on its own.',
  'sharing.alone.vsFolder': 'Shared differently from its folder',
  'sharing.alone.vsSiblings': 'Shared differently from the other items here',
  'sharing.alone.extra': 'extra:',
  'sharing.alone.missing': 'missing:',
  // Beside its own folder nobody is missing: most old accounts list a thing's own
  // shares alone, and whoever has the folder can open what is in it.
  'sharing.alone.onFolderOnly': 'only on the folder:',
  'sharing.notPlacedYet': 'Not grouped by folder: the old provider did not say which folder each item is in.',
  'tenants.title': 'Team & organisation',
  'tenants.intro':
    'Who can sign in to this organisation and what they may do.',
  'tenants.noTenant': 'No organisation in this session.',
  'tenants.selfDemotionArmed':
    'This lowers your own role; you may not be able to change it back yourself.',
  'tenants.selfDemotionConfirm': 'Confirm role change',
  'tenants.org.heading': 'Organisation',
  // The organisation's phone number (workplan 0108 T8a): optional, and shown
  // on the grant page to the people the organisation asks.
  'tenants.org.phone': 'Phone number',
  'tenants.org.phone.hint': 'Optional; shown to people you send a link to.',
  'tenants.org.phone.save': 'Save',
  'tenants.org.phone.saved': 'Saved.',
  // What a member says of themselves on a person's page (workplan 0176 §7,
  // T3; D11): their name as the people they send a link to know them, and
  // their own number. Their own row only.
  'tenants.sender.heading': 'When you send someone a link',
  'tenants.sender.intro': 'The page they open names you as the sender, with a number to check.',
  'tenants.sender.name': 'Your name, as they know you',
  'tenants.sender.name.hint': 'Without a name, the page shows the address you sign in with.',
  'tenants.sender.phone': 'Your own phone number',
  'tenants.sender.phone.hint': "Without one, the page shows the organisation's number instead.",
  'tenants.sender.save': 'Save name and number',
  'tenants.sender.saved': 'Saved. A person’s page shows it from now on.',
  'tenants.sender.name.refused':
    "That is not a name a person’s page can show. Use only letters, spaces and ' - . (at most 60 characters).",
  'tenants.sender.phone.refused':
    'That is not a phone number a person’s page can show. Use only digits, spaces and + ( ) - . / (6 to 15 digits).',
  'tenants.org.phone.none': 'None given.',
  'tenants.org.readError': "Could not read the organisation's details.",
  'tenants.org.rename': 'Rename',
  // One sentence under the box, said before the door can refuse (2026-12-26).
  'tenants.org.renameHint': 'Write the name as people know it, not an email or web address.',
  // Under a name its own door would refuse today, to who can rename it: an
  // organisation nobody named is called after its first person's address.
  'tenants.org.notAName': 'Your invitations leave this name out: give your organisation the name people know.',
  'tenants.org.renameSave': 'Save name',
  'tenants.org.renameCancel': 'Cancel',
  'tenants.members.heading': 'Members',
  'tenants.members.readError': 'Could not read the member list.',
  'tenants.members.empty': 'No members.',
  'tenants.members.you': 'you',
  'tenants.members.emailHeader': 'Email',
  'tenants.members.roleHeader': 'Role',
  'tenants.members.statusHeader': 'Status',
  'tenants.members.invitedHeader': 'Invited',
  'tenants.members.joinedHeader': 'Joined',
  // The buttons' column, named for a screen reader only: its buttons say what they do.
  'tenants.members.actionsHeader': 'Actions',
  'tenants.members.remove': 'Remove',
  'tenants.members.removeArmed': 'Confirm remove',
  // Under an armed removal (the owner, 2026-12-24): the links they made end
  // with it (`links-a-removed-member-made.ts`).
  'tenants.members.removeArmed.links':
    'Removing them also ends the links they made that still work. A progress page that somebody got by giving access stays.',
  // An open invitation's mail, again (0156 T3).
  'tenants.members.resend': 'Send again',
  'tenants.readOnly': 'Your role here is read-only. An owner or admin manages members.',
  'tenants.invite.heading': 'Invite someone',
  // Above the form during the Alpha (workplan 0189 T18, F31): the words of the
  // Alpha's conditions, section 8. They are the conditions' to change, and
  // this line follows them. One mark is the screen's own: the conditions join
  // the last two sentences with a colon, and a screen ends the first with a
  // full stop (VOICE.md).
  'tenants.invite.alpha':
    "During the Alpha, do not invite anyone else into your organisation. If somebody wants to follow a migration, send them the link of the person it is for. Once every account is connected it shows counts and states, never content.",
  // The invitation is mailed since 0156 T3 (the owner, 2026-10-03). The
  // line said "No email yet; tell them yourself" until then, which was true.
  'tenants.invite.hint':
    'We email them where to sign in; they appear above as invited.',
  // What became of the mail, after Invite or Send again. Each leaves the
  // inviter a different thing to do, so each says it.
  'tenants.invite.mail.sent': 'Invitation emailed to {email}.',
  'tenants.invite.mail.off':
    'Invitation saved for {email}, but this deployment sends no email: tell them yourself.',
  'tenants.invite.mail.failed':
    'Invitation saved for {email}, but its email could not be sent. Send it again, or tell them yourself.',
  'tenants.invite.mail.limited':
    "Invitation saved for {email}, but today's invitation emails are used up. Send it again tomorrow, or tell them yourself.",
  'tenants.invite.email': 'Email address',
  'tenants.invite.role': 'Role',
  // Workplan 0137 T7: the two roles the alpha offers, and what the second one
  // may do. Checked against the API's owner-only routes: close and reopen
  // (tenants/index.ts), the automatic-removal switch (`autoApplyRelocations`),
  // owner-only in both directions (operating-routes.ts), and granting owner
  // (members.ts). `a-role-that-promises-less-than-it-allows.unit.test.ts` in
  // apps/api pins that set and fails when it changes. The switch is named as
  // the Deletions panel names it (0156 T6). Deleting by hand had a switch
  // here too until alpha.21; it has none since (ADR-0024, 2026-11-25).
  'tenants.invite.adminCan':
    "An admin can do everything an owner can, except close or reopen the organisation, have a migration start over, turn the automatic removal of moved files' old copies on or off, make somebody an owner, and change or remove an owner.",
  'tenants.ownerOrAdminOnly': 'During the Alpha, a person can only be an owner or an admin.',
  'tenants.notify.heading': 'Email summaries',
  'tenants.notify.intro':
    'How often a summary is emailed; an empty one is never sent.',
  'tenants.notify.intro.more': 'Silence means nothing is waiting.',
  'tenants.notify.cadence': 'Summary',
  'tenants.notify.daily': 'Daily',
  'tenants.notify.weekly': 'Weekly',
  'tenants.notify.off': 'No summary',
  'tenants.notify.locale': 'Language',
  'tenants.notify.recipients':
    'Sent to every owner and admin below; urgent events are emailed as they happen.',
  'tenants.notify.saved': 'Saved.',
  'tenants.notify.readError': 'Could not read the setting; try again later.',
  'tenants.invite.submit': 'Invite',
  // Why the button is pale, under it (workplan 0189 T7, small finding g).
  'tenants.invite.needs': 'Fill in an email address first.',
  // CLOSING THE ORGANISATION (workplan 0144 T8): the questions its owner
  // answers, and the frame around what the API says of the erasure, whose
  // sentences are its own in both languages (`close-account.ts`). *Close* /
  // *sluiten* is the glossary's, and so is *erased* / *gewist* for the data.
  'tenants.close.heading': 'Close this organisation',
  'tenants.close.intro': 'Closing ends the service for everyone in this organisation.',
  'tenants.close.effect':
    'No new pass starts. On the day you choose below, we erase what we keep about your organisation. That includes the access to your accounts, your migrations with their records, and your members.',
  // Held to section 9 of the privacy policy, row by row, by
  // `a-close-that-says-what-the-policy-keeps.unit.test.ts` (workplan 0189 T6,
  // F28). The policy's link stands beside it, before the press and after it.
  'tenants.close.longer': 'A few things stay longer. The privacy policy lists them in section 9.',
  'tenants.close.untouched': 'What is at your old and your new provider stays where it is.',
  'tenants.close.keep':
    'Until then you can still sign in, read, and download the reports of your migrations. Download what you want to keep first.',
  'tenants.close.credit': 'If credit is left of a year you paid ahead, it ends with the close.',
  'tenants.close.window': 'When should your data be erased?',
  // The purge runs every hour, so 0 days is the next one.
  'tenants.close.window.0': 'At once, within about an hour. You cannot undo this.',
  'tenants.close.window.n': 'After {days} days. Until then you can reopen the organisation.',
  'tenants.close.arm': 'Close the organisation…',
  // Why the button is pale, under it (workplan 0189 T7, small finding g).
  'tenants.close.needs': 'Choose first when the data should be erased.',
  'tenants.close.confirm':
    'Close {name}? Its data is erased after {days} days, unless you reopen it before then.',
  'tenants.close.confirm.0':
    'Close {name}, and erase its data within about an hour? You cannot undo this.',
  'tenants.close.typeName': 'Type the name of the organisation to confirm',
  'tenants.close.yes': 'Yes, close it',
  'tenants.close.closing': 'Closing…',
  'tenants.close.failed': 'It was not closed:',
  'tenants.close.readError':
    'Could not read whether this organisation is closed; try again later.',
  'tenants.closed.heading': 'This organisation is closed',
  'tenants.closed.reopen.until':
    'You can reopen it until {when}. Your migrations then carry on.',
  'tenants.closed.reopen': 'Reopen',
  'tenants.closed.reopening': 'Reopening…',
  'tenants.closed.reopen.failed': 'It was not reopened:',
  'tenants.closed.reopened': 'This organisation is open again. Your migrations carry on.',
  'tenants.closed.final': 'It can no longer be reopened: the next purge erases its data.',
  'tenants.closed.theirs': 'Access that only you can end',
  // The owner's way from the line at the top of every page to the button.
  'tenants.closed.toReopen': 'Reopen this organisation',
} as const;

export const nl: Record<keyof typeof en, string> = {
  'settings.exportPolicy': 'Exportformaat voor Google-bestanden',
  'settings.exportPolicy.save': 'Dit formaat opslaan',
  'settings.exportPolicy.saving': 'Opslaan…',
  'settings.exportPolicy.saved': 'Opgeslagen. De volgende ronde gebruikt het.',
  'settings.exportPolicy.consequence':
    'Gewijzigde soorten worden onder hun nieuwe namen gekopieerd. Oude kopieën blijven, vermeld als eerdere exports.',
  'settings.exportPolicy.consequence.why':
    'Een Google-document heeft geen eigen bestandsformaat: het gekozen exportformaat geeft het er een (Rapport.docx, Rapport.odt), en aan de naam herkent een migratie een bestand. Onder een nieuw formaat kopieert de volgende ronde dus elk document onder die nieuwe naam. In het nieuwe account wordt niets overschreven of verwijderd: een kopie in het oude formaat blijft staan, en het scherm Verwijderingen vermeldt die als eerder geëxporteerd, nooit als verwijderd in Google. Behoud, of verwijder hem zelf in het nieuwe account. Geeft een nieuw formaat een document dezelfde naam, dan staat bij elke kopie onder welk formaat die was gemaakt, dus een latere ronde leest de wijziging als een formaatwijziging en niet als een bewerking.',
  'settings.exportPolicy.refusedBefore':
    'De volgende ronde probeert Google-bestanden die het oude formaat weigerde opnieuw, maar dan in dit formaat.',
  'settings.exportPolicy.refusedBefore.count':
    'De volgende ronde probeert {count} Google-bestanden opnieuw die met het oude formaat werden geweigerd.',
  'settings.exportPolicy.refusedBefore.count.one':
    'De volgende ronde probeert 1 Google-bestand opnieuw dat met het oude formaat werd geweigerd.',
  'settings.exportPolicy.refusedBefore.why':
    'De naam van een Google-bestand komt van het bestandsformaat (Rapport.docx, Rapport.odt), en aan de naam herkent een migratie een bestand, dus onder een nieuw formaat is elk bestand nieuw voor de migratie. De volgende ronde probeert elk bestand onder de nieuwe naam, en de weigering die onder de oude naam is vastgelegd, wordt daarmee vanzelf opgelost. Past het nieuwe formaat ook niet, dan komt dat opnieuw te staan bij Mislukkingen, onder de nieuwe naam. Opslaan verandert zelf niets: de ronde moet dit tegenkomen. Een bestand dat u hebt laten achterblijven, blijft achter.',
  'settings.exportPolicy.toFailures': 'Bekijk ze bij Mislukkingen',
  'settings.exportPolicy.refused': 'Dit kon niet worden gewijzigd:',
  'settings.exportPolicy.failed': 'Dat is niet opgeslagen:',
  'settings.exportPolicy.paper': 'Exportformaat voor Paper-documenten',
  'settings.exportPolicy.paper.consequence':
    'Paper-documenten worden opnieuw gekopieerd onder hun nieuwe namen. Oude kopieën blijven, vermeld als eerdere exports.',
  'settings.exportPolicy.paper.consequence.why':
    'Een Paper-document heeft geen eigen bestandsformaat: het formaat voegt een extensie toe aan de naam (Notities.paper.md, Notities.paper.html), en aan de naam herkent een migratie een bestand. Onder een nieuw formaat kopieert de volgende ronde dus elk Paper-document onder de nieuwe naam. In het nieuwe account wordt niets overschreven of verwijderd: een kopie in het oude formaat blijft staan, en het scherm Verwijderingen vermeldt deze als eerdere export, nooit als verwijderd in Dropbox. Behoud, of verwijder zelf in het nieuwe account.',
  'settings.exportPolicy.paper.refusedBefore':
    'De volgende ronde probeert de Paper-documenten die tot nu toe bleven staan opnieuw, in dit formaat.',
  'settings.exportPolicy.paper.refusedBefore.count':
    'De volgende ronde probeert {count} Paper-documenten die tot nu toe bleven staan opnieuw, in dit formaat.',
  'settings.exportPolicy.paper.refusedBefore.count.one':
    'De volgende ronde probeert 1 Paper-document dat tot nu toe bleef staan opnieuw, in dit formaat.',
  'settings.exportPolicy.paper.refusedBefore.why':
    'Onder een bestandsformaat komt een Paper-document aan met een nieuwe naam (Notities.paper.md), dus het is nieuw voor de migratie. De volgende ronde kopieert elk document, en de regel die onder de oude naam is vastgelegd, sluit vanzelf, omdat het document niet meer onder die naam voorkomt. Een document dat Dropbox niet in dit formaat aanbiedt, komt bij Mislukkingen te staan met die reden. Opslaan verandert zelf niets: dat doet de volgende ronde. Andere documenten die Dropbox in een eigen formaat bewaart, blijven achter.',
  'settings.schedule': 'Frequentie om naar wijzigingen te kijken',
  'settings.schedule.own': 'Nu: {schedule}, buiten deze pagina ingesteld.',
  'settings.schedule.hint': 'Rondes lopen direct na elkaar tot de eerste volledige migratie klaar is.',
  'settings.schedule.hint.why':
    'Een ronde duurt maximaal 50 minuten. Totdat elk gegevenstype één keer volledig is gekopieerd, start de volgende ronde na de vorige, en niet eerder dan 15 minuten na de start, wat dit schema ook zegt. Er wordt rekening gehouden met (dag)limieten, zoals voor downloaden bij de oude aanbieder. Daarna volgen de rondes dit schema en kopiëren alleen wat nieuw of gewijzigd is. Items die niet gekopieerd konden worden, worden geparkeerd bij Mislukkingen. Bij Automatisch tellen de dagen vanaf het moment dat alles was gekopieerd, of vanaf de laatste keer dat iemand deze migratie opende of op Synchroniseer nu drukte, wat het laatst was.',
  'settings.schedule.freePace':
    'Bij Gratis wordt er eenmaal per dag naar wijzigingen gekeken. Een hoger pakket kijkt tot maximaal elke 15 minuten.',
  'settings.schedule.freePace.link': 'Bekijk de pakketten op de pagina Facturering.',
  'settings.schedule.save': 'Dit schema opslaan',
  'settings.schedule.needs': 'Kies eerst een ander schema.',
  'settings.schedule.saving': 'Opslaan…',
  'settings.schedule.saved': 'Opgeslagen. De volgende ronde volgt het.',
  'settings.schedule.refused': 'Dit kon niet worden gewijzigd:',
  'settings.schedule.failed': 'Dat is niet opgeslagen:',
  'settings.kinds': 'Gegevenstypen in deze migratie',
  'settings.kinds.add': '{kind} toevoegen',
  'settings.kinds.adding': 'Toevoegen…',
  'settings.kinds.added': '{kind} toegevoegd. De volgende ronde kopieert het.',
  'settings.kinds.consequence':
    'Een toegevoegd gegevenstype wordt vanaf de volgende ronde gekopieerd. Wat al gekopieerd was, verandert niet.',
  'settings.kinds.consequence.why':
    'Het nieuwe gegevenstype wordt vanaf de volgende ronde volledig gekopieerd, zoals elk gegevenstype de eerste keer: ronde na ronde, wat het schema ook zegt, tot het één keer volledig is gekopieerd. De gegevenstypen die deze migratie al bevat, gaan verder waar zij waren. Een gegevenstype kan hier niet meer worden weggehaald: wat het al had gekopieerd, zou in het nieuwe account blijven staan zonder dat iets het nog bijwerkt.',
  'settings.kinds.failed': 'Dat is niet toegevoegd:',
  'settings.kinds.stop': '{kind} stoppen',
  'settings.kinds.resume': '{kind} hervatten',
  'settings.kinds.stopping': 'Stoppen…',
  'settings.kinds.resuming': 'Hervatten…',
  'settings.kinds.stoppedByYou': 'door u gestopt',
  'settings.kinds.stopped':
    '{kind} is gestopt. Wat al gekopieerd is, blijft staan; hervat het om verder te gaan.',
  'settings.kinds.resumed': '{kind} is hervat. De volgende ronde gaat straks verder.',
  'settings.kinds.stop.consequence':
    'Een gestopt gegevenstype houdt wat al was gekopieerd, maar volgt het oude account niet meer. Hervatten gaat verder waar het stopte.',
  'settings.kinds.stop.consequence.why':
    'Voor een account dat eerder sluit dan de rest: stop de e-mail op de dag dat het oude postvak sluit, terwijl bijvoorbeeld agenda, contacten en bestanden nog worden gekopieerd. Aan geen van beide kanten wordt iets verwijderd. Het laatste gegevenstype dat nog wordt gekopieerd, kan niet worden gestopt: wilt u alles stoppen, beëindig dan de migratie.',
  'settings.kinds.held.lastOne':
    'Het laatste gegevenstype dat nog wordt gekopieerd. Wilt u het stoppen, beëindig dan de migratie.',
  'settings.kinds.held.notRunning': 'Dit kan worden hervat zodra de migratie weer actief is.',
  'settings.kinds.stop.failed': 'Dat is niet gewijzigd:',
  'settings.kinds.refused.afterCutover':
    'Kan niet meer worden toegevoegd nu de overstap is begonnen. Start hiervoor een nieuwe migratie.',
  'settings.kinds.refused.measured':
    'Een van de twee accounts gaf aan dit niet te kunnen bewaren. Is dat veranderd? Druk dan op Testen op de pagina Accounts.',
  'notifications.off': 'E-mailmeldingen staan uit',
  'notifications.offHint':
    'Niemand wordt gemaild als deze migratie een beslissing nodig heeft; stel SMTP in.',
  'notifications.offReason': 'Reden van de server:',
  'sharing.title': 'Deel-checklist',
  'sharing.intro': 'Met wie u deelt wat deze migratie kopieert, één regel per deelrecht.',
  'sharing.intro.more':
    'Werk elke regel af: pas het delen toe in het nieuwe account, vink af als handmatig gedaan, of sla bewust over. Afvinken betekent dat dit deelrecht handmatig opnieuw is ingericht, Overslaan dat het bewust niet meegaat. Van elke beslissing wordt onthouden wie deze wanneer nam.',
  'sharing.progressSettled': 'afgewerkt',
  'sharing.openManualNote.one':
    '1 regel vraagt een stap van u in het nieuwe account; vink die hier daarna af.',
  'sharing.openManualNote.many':
    '{count} regels vragen een stap van u in het nieuwe account; vink ze hier daarna af.',
  'sharing.beforeSwitch':
    'Ownpace kan {what} pas na de overstap voor u delen. Afvinken en overslaan kan nu al.',
  'sharing.beforeSwitch.calendars': "agenda's",
  'sharing.beforeSwitch.files': 'bestanden en mappen',
  'sharing.rescan': 'Opnieuw inlezen uit het oude account…',
  'sharing.reading': 'Het oude account wordt gelezen. Dat kan een paar minuten duren.',
  'sharing.reading.noAnswer': 'Bij het lezen van het oude account kwam geen antwoord. Probeer het later opnieuw.',
  'sharing.notRead.before': 'Niet gelezen. Noteer dit zelf voordat u overstapt:',
  'sharing.notRead.before.end': 'Wie daar toegang had, heeft die na het overstappen niet meer.',
  'sharing.notRead.after': 'Niet gelezen. Kijk dit zelf na in uw oude account:',
  'sharing.notRead.after.end': 'Wie daar toegang had, heeft die in het nieuwe account niet vanzelf.',
  'sharing.empty': 'Hier staat nog niets. Lees opnieuw in uit het oude account om te zien met wie u iets deelde.',
  'sharing.lastRead': 'Laatst ingelezen: {at}',
  'sharing.empty.read': 'Het oude account is gelezen. U deelt niets van wat deze migratie kopieert.',
  'sharing.empty.rest': 'Wat wel is gelezen, deelt u met niemand.',
  'sharing.empty.none': 'Van wat deze migratie kopieert, leest Ownpace niet met wie u het deelde.',
  'sharing.fromOthers':
    'Wat iemand anders met u deelt, staat niet in deze lijst. Wie er nog meer bij kan, gaat niet mee naar het nieuwe account.',
  'sharing.apartInTheirs':
    'In een map van iemand anders is een bestand apart gedeeld, misschien door u. Dat staat niet in deze lijst, dus kijk het na in het oude account.',
  'sharing.apply': 'Delen in het nieuwe account',
  'sharing.applyArmed': 'Druk nogmaals: dit deelt en stuurt een uitnodiging',
  'sharing.applyArmed.calendar': 'Druk nogmaals: dit deelt de hele agenda',
  'sharing.applyArmed.folder': 'Druk nogmaals: dit deelt de hele map en stuurt een uitnodiging',
  'sharing.wholeFolder': 'Dit deelt de hele map in het nieuwe account, met alles wat daar in staat.',
  'sharing.wholeFolder.items':
    'Een item dat zelf een map is, wordt in het nieuwe account gedeeld met alles wat daar in staat.',
  'sharing.done': 'Afvinken',
  'sharing.done.why': 'Dit recht is handmatig opnieuw ingericht in het nieuwe account.',
  'sharing.skip': 'Overslaan',
  'sharing.skip.why': 'Dit recht gaat bewust niet mee.',
  'sharing.linkShare': 'deellink',
  'sharing.role.read': 'mag lezen',
  'sharing.role.write': 'mag wijzigen',
  'sharing.role.part': 'ziet alleen een deel',
  'sharing.role.holder.group': 'als groep',
  'sharing.role.holder.domain': 'iedereen in de organisatie',
  'sharing.role.holder.notAnswered': 'nog niet beantwoord',
  'sharing.role.noAddress': 'geen adres bekend',
  'sharing.role.elsewhere': 'op een andere server',
  'sharing.role.partly': 'niet alles erin',
  'sharing.role.twins': 'twee mappen met deze naam',
  'sharing.manualBadge': 'handmatig',
  'sharing.granteeLabel': 'delen met',
  'sharing.inviteNote': 'De nieuwe aanbieder stuurt dit adres een uitnodiging. Controleer het adres eerst.',
  'sharing.inviteNote.calendar':
    'Deze persoon heeft een account bij de nieuwe aanbieder nodig. Vul de naam of het adres daarvan in. Daarna ziet deze persoon de hele agenda, ook wat er al in stond.',
  'sharing.state.applied': 'gedeeld in het nieuwe account',
  'sharing.state.doneManual': 'handmatig gedaan',
  'sharing.state.skipped': 'overgeslagen',
  'sharing.loadFailed': 'De deel-checklist kon niet worden gelezen.',
  'sharing.group.items.one': '1 item',
  'sharing.group.items.many': '{count} items',
  'sharing.group.unnamedFolder': 'Eén map (zelf niet gedeeld)',
  'sharing.group.holds': 'bevat',
  'sharing.group.sharedWith': 'Gedeeld met',
  'sharing.grant.link': 'iedereen met de link',
  'sharing.group.doneAll': 'Alles afvinken',
  'sharing.group.skipAll': 'Alles overslaan',
  'sharing.group.byHand.one': 'Ownpace kan dit niet voor u delen. Open de map om te zien wat u kunt doen.',
  'sharing.group.byHand.many': 'Ownpace kan deze niet voor u delen. Open de map om te zien wat u kunt doen.',
  'sharing.group.applyFolder': 'Deze map delen in het nieuwe account',
  'sharing.group.applyItems.one': 'Dit item delen in het nieuwe account',
  'sharing.group.applyItems.many': 'Deze items delen in het nieuwe account',
  'sharing.group.applyFolderArmed': 'Bevestig nogmaals om iedereen uit te nodigen',
  'sharing.group.confirmFirst': 'Controleer elk adres voordat u ze allemaal uitnodigt.',
  'sharing.group.confirmFirst.why':
    'De nieuwe aanbieder mailt iedereen een uitnodiging zodra er iets met hen wordt gedeeld. Die mail kunt u niet terughalen. Daarom bevestigt u hier elk adres apart. Ownpace vult het adres in dat bij het oude account bekend was. U beslist of dat nog klopt. Heeft iemand zelf ook een nieuw adres? Pas het dan aan. Een adres dat u bevestigt, onthouden wij voor de andere regels van die persoon in deze migratie.',
  'sharing.group.addressLabel': 'sturen naar',
  'sharing.group.confirmOne': 'Bevestigen',
  'sharing.group.confirmed': 'bevestigd',
  'sharing.group.stillToConfirm.one': 'Nog 1 adres te controleren.',
  'sharing.group.stillToConfirm.many': 'Nog {count} adressen te controleren.',
  'sharing.group.refused.one':
    'Delen in het nieuwe account lukte niet voor 1 deelrecht in deze map. De regel blijft open.',
  'sharing.group.refused.many':
    'Delen in het nieuwe account lukte niet voor {count} deelrechten in deze map. De regels blijven open.',
  'sharing.group.waitingForLimit.one':
    '1 deelrecht in deze map wacht op de limiet die de nieuwe aanbieder stelt aan nieuwe deelrechten. De regel blijft open; het is niet geweigerd.',
  'sharing.group.waitingForLimit.many':
    '{count} deelrechten in deze map wachten op de limiet die de nieuwe aanbieder stelt aan nieuwe deelrechten. De regels blijven open; geen ervan is geweigerd.',
  'sharing.group.waitingForLimit.after': 'Pas het na {time} opnieuw toe.',
  'sharing.group.waitingForLimit.answeredAt': 'De nieuwe aanbieder gaf dit antwoord om {time}.',
  'sharing.alone.unplaced': 'De oude aanbieder gaf niet aan waar dit staat, dus het staat apart.',
  'sharing.alone.vsFolder': 'Anders gedeeld dan de map zelf',
  'sharing.alone.vsSiblings': 'Anders gedeeld dan de andere items hier',
  'sharing.alone.extra': 'extra:',
  'sharing.alone.missing': 'ontbreekt:',
  'sharing.alone.onFolderOnly': 'alleen op de map:',
  'sharing.notPlacedYet':
    'Niet per map gegroepeerd: de oude aanbieder gaf niet aan in welke map elk item staat.',
  'tenants.title': 'Team & organisatie',
  'tenants.intro':
    'Wie zich bij deze organisatie kan aanmelden, en wat ieder mag.',
  'tenants.noTenant': 'Geen organisatie in deze sessie.',
  'tenants.selfDemotionArmed':
    'Hiermee verlaagt u uw eigen rol; u kunt dit mogelijk niet zelf terugdraaien.',
  'tenants.selfDemotionConfirm': 'Bevestig rolwijziging',
  'tenants.org.heading': 'Organisatie',
  'tenants.org.phone': 'Telefoonnummer',
  'tenants.org.phone.hint': 'Optioneel; getoond aan wie u een link stuurt.',
  'tenants.org.phone.save': 'Opslaan',
  'tenants.org.phone.saved': 'Opgeslagen.',
  'tenants.sender.heading': 'Als u iemand een link stuurt',
  'tenants.sender.intro': 'De pagina achter de link noemt u als afzender, met een nummer ter controle.',
  'tenants.sender.name': 'Uw naam, zoals de ontvanger u kent',
  'tenants.sender.name.hint': 'Zonder naam toont de pagina het adres waarmee u inlogt.',
  'tenants.sender.phone': 'Uw eigen telefoonnummer',
  'tenants.sender.phone.hint': 'Zonder nummer toont de pagina het nummer van de organisatie.',
  'tenants.sender.save': 'Naam en nummer opslaan',
  'tenants.sender.saved': 'Opgeslagen. De pagina van een persoon toont het voortaan.',
  'tenants.sender.name.refused':
    "Dat is geen naam die de pagina van een persoon kan tonen. Gebruik alleen letters, spaties en ' - . (hooguit 60 tekens).",
  'tenants.sender.phone.refused':
    'Dat is geen telefoonnummer dat de pagina van een persoon kan tonen. Gebruik alleen cijfers, spaties en + ( ) - . / (6 tot 15 cijfers).',
  'tenants.org.phone.none': 'Niet opgegeven.',
  'tenants.org.readError':
    'De gegevens van de organisatie konden niet worden gelezen.',
  'tenants.org.rename': 'Naam wijzigen',
  'tenants.org.renameHint': 'Schrijf de naam zoals mensen die kennen, geen e-mailadres of webadres.',
  'tenants.org.notAName': 'Uw uitnodigingen laten deze naam weg: geef uw organisatie de naam die mensen kennen.',
  'tenants.org.renameSave': 'Naam opslaan',
  'tenants.org.renameCancel': 'Annuleren',
  'tenants.members.heading': 'Leden',
  'tenants.members.readError': 'De ledenlijst kon niet worden gelezen.',
  'tenants.members.empty': 'Geen leden.',
  'tenants.members.you': 'u',
  'tenants.members.emailHeader': 'E-mailadres',
  'tenants.members.roleHeader': 'Rol',
  'tenants.members.statusHeader': 'Status',
  'tenants.members.invitedHeader': 'Uitgenodigd',
  'tenants.members.joinedHeader': 'Toegetreden',
  'tenants.members.actionsHeader': 'Acties',
  'tenants.members.remove': 'Verwijderen',
  'tenants.members.removeArmed': 'Bevestig verwijderen',
  'tenants.members.removeArmed.links':
    'Met het verwijderen werken ook de links die deze persoon maakte niet meer. Een voortgangspagina die iemand kreeg door toegang te geven, blijft.',
  'tenants.members.resend': 'Opnieuw sturen',
  'tenants.readOnly': 'Uw rol hier is alleen-lezen. Een eigenaar of beheerder beheert de leden.',
  'tenants.invite.heading': 'Iemand uitnodigen',
  'tenants.invite.alpha':
    'Nodig tijdens de Alpha niemand anders uit in uw organisatie. Wil iemand een migratie volgen, stuur die persoon dan de link van degene voor wie de migratie is. Zodra elk account verbonden is, toont die aantallen en statussen, nooit de inhoud.',
  'tenants.invite.hint': 'De genodigde krijgt een mail over aanmelden en staat hierboven als uitgenodigd.',
  'tenants.invite.mail.sent': 'Uitnodiging gemaild naar {email}.',
  'tenants.invite.mail.off':
    'Uitnodiging voor {email} opgeslagen, maar deze installatie verstuurt geen e-mail: vertel het die persoon zelf.',
  'tenants.invite.mail.failed':
    'Uitnodiging voor {email} opgeslagen, maar de e-mail kon niet worden verstuurd. Stuur opnieuw, of vertel het die persoon zelf.',
  'tenants.invite.mail.limited':
    'Uitnodiging voor {email} opgeslagen, maar de uitnodigingsmails van vandaag zijn op. Stuur morgen opnieuw, of vertel het die persoon zelf.',
  'tenants.invite.email': 'E-mailadres',
  'tenants.invite.role': 'Rol',
  'tenants.invite.adminCan':
    'Een beheerder kan alles wat een eigenaar kan, behalve de organisatie sluiten of heropenen, een migratie opnieuw laten beginnen, het automatisch verwijderen van oude kopieën van inmiddels verplaatste bestanden aan- of uitzetten, iemand eigenaar maken en een eigenaar een andere rol geven of verwijderen.',
  'tenants.ownerOrAdminOnly': 'Tijdens de Alpha kan iemand alleen eigenaar of beheerder zijn.',
  'tenants.notify.heading': 'E-mailsamenvattingen',
  'tenants.notify.intro':
    'Hoe vaak u een samenvatting krijgt toegestuurd.',
  'tenants.notify.intro.more': 'Stilte betekent dat er geen beslissingen op u wachten.',
  'tenants.notify.cadence': 'Samenvatting',
  'tenants.notify.daily': 'Dagelijks',
  'tenants.notify.weekly': 'Wekelijks',
  'tenants.notify.off': 'Geen samenvatting',
  'tenants.notify.locale': 'Taal',
  'tenants.notify.recipients':
    'Gaat naar elke eigenaar en beheerder hieronder; dringende gebeurtenissen worden direct gemaild.',
  'tenants.notify.saved': 'Opgeslagen.',
  'tenants.notify.readError':
    'De instelling kon niet worden gelezen, probeer het later opnieuw.',
  'tenants.invite.submit': 'Uitnodigen',
  'tenants.invite.needs': 'Vul eerst een e-mailadres in.',
  'tenants.close.heading': 'Organisatie sluiten',
  'tenants.close.intro': 'Als u sluit, stopt de dienst voor iedereen in deze organisatie.',
  'tenants.close.effect':
    'Er begint geen nieuwe ronde meer. Op de dag die u hieronder kiest, wissen wij wat wij over uw organisatie bewaren. Daarbij horen de toegang tot uw accounts, uw migraties met hun gegevens en uw leden.',
  'tenants.close.longer':
    'Een paar dingen blijven langer staan. De privacyverklaring noemt ze in paragraaf 9.',
  'tenants.close.untouched': 'Wat bij uw oude en uw nieuwe aanbieder staat, blijft daar staan.',
  'tenants.close.keep':
    'Tot dan kunt u nog inloggen, lezen en de rapporten van uw migraties downloaden. Download eerst wat u wilt bewaren.',
  'tenants.close.credit': 'Is er nog tegoed van een vooruitbetaald jaar, dan vervalt dat bij het sluiten.',
  'tenants.close.window': 'Wanneer moeten uw gegevens worden gewist?',
  'tenants.close.window.0': 'Meteen, binnen ongeveer een uur. Dit kunt u niet ongedaan maken.',
  'tenants.close.window.n': 'Na {days} dagen. Tot die tijd kunt u de organisatie heropenen.',
  'tenants.close.arm': 'Organisatie sluiten…',
  'tenants.close.needs': 'Kies eerst wanneer de gegevens moeten worden gewist.',
  'tenants.close.confirm':
    '{name} sluiten? De gegevens worden na {days} dagen gewist, tenzij u de organisatie voor die tijd heropent.',
  'tenants.close.confirm.0':
    '{name} sluiten, en de gegevens binnen ongeveer een uur wissen? Dit kunt u niet ongedaan maken.',
  'tenants.close.typeName': 'Typ de naam van de organisatie om te bevestigen',
  'tenants.close.yes': 'Ja, sluiten',
  'tenants.close.closing': 'Bezig met sluiten…',
  'tenants.close.failed': 'Het sluiten is niet gelukt:',
  'tenants.close.readError':
    'Of deze organisatie gesloten is, kon niet worden gelezen, probeer het later opnieuw.',
  'tenants.closed.heading': 'Deze organisatie is gesloten',
  'tenants.closed.reopen.until':
    'Heropenen kan tot {when}. Uw migraties gaan dan weer verder.',
  'tenants.closed.reopen': 'Heropenen',
  'tenants.closed.reopening': 'Bezig met heropenen…',
  'tenants.closed.reopen.failed': 'Het heropenen is niet gelukt:',
  'tenants.closed.reopened': 'Deze organisatie is weer open. Uw migraties gaan verder.',
  'tenants.closed.final': 'Heropenen kan niet meer: de eerstvolgende opschoning wist de gegevens.',
  'tenants.closed.theirs': 'Toegang die alleen u kunt beëindigen',
  'tenants.closed.toReopen': 'Organisatie heropenen',
};
