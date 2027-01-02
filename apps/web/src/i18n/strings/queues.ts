// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The queues a person works through: deletions, moves and failures.
 *
 * One area of the dictionary (`../strings.ts`), English and Dutch in one
 * file, the Dutch in the English order. `nl` is typed against `en`, so a
 * key missing from either is a typecheck failure here.
 */

export const en = {
  'queue.itemId': 'ID',
  'queue.loadFailed': 'Could not load this list.',
  'queue.noMappings': 'No migrations configured.',
  // `REPORTING_CLOSED` in shared, word for word, and its Dutch below.
  'queue.reportingClosed':
    'This migration is finished, so nothing here is still being watched. Anything listed was outstanding when it ended and is kept as a record.',
  'failures.withheld':
    "Item names and the provider's messages are not shown: the person connected this account themselves, and they can name their files. Each failure still says what kind it is and what to do.",
  'queue.waitingOnYou': 'Waiting on you',
  'queue.alreadyDecided': 'Already decided',
  // A data type past its cutover offers no remove button (2026-10-05; the
  // owner's "Refuse after cutover (Recommended)"): the server refuses it, and
  // this says why once, above the rows, naming the data types whose rows lost
  // it. It said that undoing the cutover brings the button back: nobody who
  // reads this can undo one (`docs/rollback-mechanisms.md`), and a data type
  // that was ended is never rolled back (2026-12-23).
  'queue.afterCutover':
    'You have switched over for {dataTypes}. From then on, what happens in the old account removes nothing in the new one, so these rows have no remove button. To remove one anyway, delete it in the new account yourself.',
  // One press that leaves every row as it is (workplan 0164 T6), on Deletions
  // and on Moves, where it did not get to the end. The reason follows: the
  // server's own, or that nothing answered. Said once, above the rows.
  'queue.keepAll.failed': 'This did not go through. Press again to try once more. The reason:',
  'queue.keepAll.stopped':
    'Recorded for {done} of {count}. Then it stopped. Press again for the rest. The reason:',
  'moves.title': 'Moved in the old account',
  // What is so, and not who did it: an earlier version of ours copied some
  // files into a folder whose name had other capitals (0055 T4), and nobody
  // moved those. "than our copy" is the comparator that 0035 T5 restored
  // (i18n.unit.test.tsx).
  'moves.intro': 'These have another place or name than our copy. We changed nothing on either side.',
  'moves.intro.more': 'The new account still has them where we put them. You decide what happens there.',
  'moves.empty.open': 'Nothing has moved.',
  'moves.empty.acknowledged': 'Nothing has been decided yet.',
  'moves.keep': 'Leave it where it is',
  // One press for all of them (workplan 0164 T6), with one line before it. A
  // file that got another place has two copies by then. Mail and appointments
  // have one, where we put it, so with no file among the rows it says less.
  'moves.keepAll': 'Leave them all where they are ({count})',
  'moves.safe.files': 'Leaving one where it is removes nothing. The old copy and the new one both stay.',
  'moves.safe': 'Leaving one where it is changes nothing.',
  // Where the two places of a file differ in nothing but capitals (0058 T31):
  // both are on the row, and a reader looks for what was moved.
  'moves.capitals.one':
    'In 1 of these only capitals differ, or how an accent is written. Nobody need have moved it. Until the end of December 2026 Ownpace could take over the name of a folder with other capitals.',
  'moves.capitals.many':
    'In {count} of these only capitals differ, or how an accent is written. Nobody need have moved them. Until the end of December 2026 Ownpace could take over the name of a folder with other capitals.',
  // ONE PRESS FOR THE OLD COPIES OF ALL FILES THAT MOVED (0058 T31), for those
  // of which the old account's own number says that it is the same file. An
  // order that the passes carry out, so the page says how far it is. Nothing
  // is promised of a bin: a plain WebDAV server has none.
  'moves.removeAll': 'Remove all old copies ({count})',
  'moves.removeAll.question': 'Remove these {count} old copies in the new account?',
  'moves.removeAll.lead.both': 'Each of these files is in its new place in the new account too.',
  'moves.removeAll.lead.only':
    'An old copy goes only if it is certain that it is the same file. The old account gives each file a number. That number and the content must be the same for both copies, and nobody may have changed either of them.',
  'moves.removeAll.lead.stays': 'What is not certain stays, and you read why. Folders that are empty afterwards stay too.',
  'moves.removeAll.lead.bin':
    'A Nextcloud keeps what is removed in its bin for a while. At another provider it can be gone for good.',
  'moves.removeAll.yes': 'Remove {count}',
  'moves.removeAll.no': 'Cancel',
  'moves.removeAll.going': 'Ownpace is removing the old copies in the new account.',
  'moves.removeAll.going.byItself': 'It goes on by itself, so you can close this page.',
  'moves.removeAll.going.waits': 'This migration does not copy files at the moment. It goes on once it does again.',
  'moves.removeAll.notYet': 'It begins at the end of the next pass.',
  'moves.removeAll.soFar': '{removed} of {count} so far.',
  'moves.removeAll.stop': 'Stop',
  'moves.removeAll.stopping': 'Stopping: nothing more is removed after the one under way.',
  'moves.removeAll.unread': 'How far it is could not be read, {count} times in a row. Still asking. The reason:',
  'moves.removeAll.removed.none': 'No old copy was removed.',
  'moves.removeAll.removed.one': '1 old copy was removed in the new account.',
  'moves.removeAll.removed.many': '{count} old copies were removed in the new account.',
  'moves.removeAll.stoppedByHand': 'It was stopped by hand, so the rest is as it was.',
  'moves.removeAll.stopped': 'It stopped before the end. The reason:',
  'moves.removeAll.stopped.noAnswer':
    'The new account gave no answer, several times in a row. Press again later for the rest.',
  'moves.removeAll.stopped.finished': 'This migration is finished.',
  'moves.removeAll.left.one': '1 old copy was left where it is:',
  'moves.removeAll.left.many': '{count} old copies were left where they are:',
  'moves.apply': 'Remove the old copy',
  'moves.applyArmed': 'Confirm removal',
  'moves.renamedTo': 'renamed',
  // What a row under *Already decided* says was decided (0159 §6 item 6),
  // from the server's `decided`: the ledger closes a move the same way for
  // both buttons, so the heading cannot say which and stays *Already decided*.
  'moves.decided.kept': 'Left where it is in the new account',
  'moves.decided.applied': 'Old copy removed in the new account',
  // Why an old copy was not removed (2026-12-24), keyed on the refusal's
  // stable code, as the deletions' below: a Dutch reader read the gate's
  // English. Said of the old copy, never *deleted*: the item is still there.
  // An English reader reads the gate's own sentence (`refusedRemovalWords`).
  'moves.refused.targetCannotRemove':
    'The new provider did not remove the old copy for Ownpace, so nothing changed there.',
  'moves.refused.targetCannotConfirm':
    'Ownpace cannot ask this provider whether the new copy is there, so it did not remove the old one.',
  'moves.refused.notFound':
    'Ownpace found no record of this item among the kinds this migration copies, so it did not remove anything.',
  'moves.refused.notRelocated': 'No new copy is recorded for this item, so this copy was not removed.',
  // One code for every way the new copy could not be vouched for: not there,
  // changed since, or one of several with the same contents.
  'moves.refused.relocationUnconfirmed':
    'Ownpace could not establish that the new account holds another, equal copy of this item, so the old copy was not removed. Look there for the new copy before you remove the old one yourself.',
  // Also said when there is no old copy on the new system at all.
  'moves.refused.notOurs':
    'Ownpace did not remove anything: the new account has no old copy of this item that Ownpace made.',
  'moves.refused.alreadyApplied': 'The old copy in the new account had already been removed.',
  'moves.refused.alreadyKept':
    'Somebody chose to leave the old copy where it is, so it was not removed. If that was a mistake, remove it in the new account yourself.',
  'moves.refused.afterCutover':
    'You have switched over for this data type, so the old account is no longer followed. The old copy was not removed.',
  'moves.refused.editedOnTarget':
    'Somebody changed the old copy in the new account after Ownpace made it, so it is theirs now and was not removed.',
  'moves.refused.versionUnknown':
    'Ownpace kept no version of the old copy, so it cannot tell whether somebody changed it, and did not remove it.',
  'moves.refused.keptForGuests':
    'The event still lists guests, and the new provider would email each of them a cancellation, so the old copy was not removed.',
  'moves.refused.anotherMigrationsToo':
    'This item is in another of your old accounts too, which goes to the same new account. The old copy is there for both, so it was not removed.',
  // Too many deletions stop the moves of that kind too.
  'moves.refused.massDeletionSuspected':
    'So much of this kind is waiting to be deleted at once that it looks like a problem at the old provider. While that many are waiting, the safeguard against mass deletion also refuses to remove old copies of this kind in this migration.',
  'moves.refused.massRelocationSuspected':
    'So much of this kind is reported as moved or renamed at once that it looks like a mistake in how the old account was read. While that many are waiting, Ownpace does not remove them one at a time. Remove all old copies is for the files that have a number in the old account. If that button is not there and they really were moved, press Leave them all where they are, and remove the old copies in the new account yourself.',
  // Nothing said what became of it (0058 T31): a time-out, or a fault over there.
  'moves.refused.noAnswer':
    'The new account gave no answer, so it is not known whether the old copy is still there. Look there, or press again later.',
  'moves.refused.removedNotRecorded':
    'The old copy was removed in the new account, but this removal could not be recorded: the item changed while it ran. If another removal recorded it first, nothing more is needed; if not, Check reports it as missing until that is put right by hand.',
  'moves.refused.removedRecordPending':
    'The old copy was removed in the new account. Something on our side failed right after that, so it is not written down yet. Remove the old copy here once more later: that only writes it down, and removes nothing more.',
  'failures.title': 'Could not be copied',
  // The frame for the provider's own message, which stays word for word.
  'failures.technical': 'Technical message:',
  'failures.intro': 'Items that did not make it across, what went wrong, and how often we tried.',
  'failures.empty.needsDecision': 'Nothing is waiting on a decision.',
  'failures.acceptedLeave':
    'When you choose Migrate without it, the item leaves this list. The migration goes on without it, and it no longer counts as failed.',
  'failures.seeRuns': "See every pass under Run history, on the migration's page",
  'failures.stillTrying': 'Still trying',
  'failures.empty.retrying': 'Nothing is being retried.',
  'failures.retry': 'Try again',
  'failures.retryCost':
    'Retrying re-lists everything to reach this item again, so the next pass takes longer.',
  'failures.retryCost.why':
    'To reach this item, the next pass looks through everything in the old account again; nothing already copied is copied twice.',
  'failures.accept': 'Migrate without it',
  'failures.acceptAll': 'Migrate without all of these ({count})',
  // The answer for every row asks a second press and says beside it that it
  // is final, and each row says where its item is (workplan 0189 T14, F17).
  'failures.acceptAllArmed': 'Confirm for all {count}',
  'failures.acceptAll.final': 'This cannot be undone.',
  'failures.stillThere': 'It is still in your old account.',
  'failures.group.title': 'Decide a whole group at once',
  'failures.group.hint': 'These wait for your decision, even after we fix the cause.',
  'failures.group.hint.why':
    'We count the attempts on each item, and a fix on our side does not reset that count, so the items stay here while the migration says it is complete. Pick a kind, or type part of the error the items share, to decide on all of them at once. Trying them again makes the next pass look through everything once more, which is how it reaches them. What you type is matched exactly as you type it.',
  // THE GROUPS, READ OFF THE ROWS (the owner, 2026-09-17: *"why now detail
  // groups that share sumilarities and offer those to pick from to do bulk
  // actions?"*). Typing a substring describes a group somebody has already
  // worked out; these are the ones the queue announces about itself.
  'failures.group.found': 'Groups in this list',
  'failures.group.items.one': '1 item',
  'failures.group.items.many': '{count} items',
  'failures.group.stillTrying.one': '1 still trying',
  'failures.group.stillTrying.many': '{count} still trying',
  'failures.group.noCategory': 'No kind of failure recorded',
  'failures.group.noCategory.why':
    'These items failed before Ownpace supported this type of failure. The next attempt on them records it, and makes them join a group. Until then they can be decided one at a time, or by the error text below.',
  'failures.group.manual': 'Match on the error text instead',
  'failures.group.domain': 'Kind',
  'failures.group.domain.any': 'Any kind',
  'failures.group.error': 'Error contains',
  'failures.group.error.placeholder': 'a word from the error',
  'failures.group.matches': 'Matches {count} of the {total} here.',
  'failures.group.needsNarrowing': 'Pick a kind, or type part of the error, first.',
  'failures.group.retry': 'Try all of these again',
  'failures.group.accept': 'Migrate without all of these',
  'failures.try.one': 'try',
  'failures.try.many': 'tries',
  // A parked item was tried ONCE and then set aside for a person, so printing
  // its attempt count as a try total claims attempts that never happened —
  // which is what an owner read on 2026-09-14 as "5 tries" against their
  // Google account for a setting they had chosen. Said instead of the count,
  // never beside it: two numbers where one is meaningless is worse.
  'failures.parked': 'waiting on you',
  'deletions.title': 'Deleted in the old account',
  'deletions.intro': 'Someone deleted these after we copied them. The new account still has its copy.',
  // What the chips say (`evidence.*`), said where a phone can read it, above
  // the rows (the UX sweep, 2026-10-17). Each line only above a list with a
  // row it is about. The chips said the server's tokens until the owner chose
  // these words (2026-10-18); the token stays in the chip's title.
  'deletions.evidence.lead':
    "Reported by the old provider: that provider said the item was deleted. In the old account's bin: the item was found in the bin there.",
  'deletions.evidence.lead.inferred':
    'Assumed: it is missing from full scans, but the old provider never said it was deleted. Ownpace does not delete it in the new account.',
  'deletions.watching.lead':
    'These are missing from the old account, but the old provider never said they were deleted. Ownpace does not delete them in the new account.',
  'deletions.empty.confirmed': 'Nothing is waiting on a decision.',
  'deletions.watching': 'Watching',
  'deletions.empty.watching': 'Nothing is being watched.',
  'deletions.empty.acknowledged': 'Nothing has been decided yet.',
  'deletions.keep': 'Keep our copy',
  // Keeping is the safe answer, and the cheap one (workplan 0189 T14, F17):
  // said above the rows, with one press that keeps every copy. And what a
  // delete does, as the name of the fold the long text went into.
  'deletions.safe': 'Doing nothing is safe. The copy stays.',
  'deletions.keepAll': 'Keep all copies ({count})',
  'deletions.whatADeleteDoes': 'What a delete does',
  'deletions.apply': 'Delete it here too',
  'deletions.applyArmed': 'Confirm delete',
  // ONE PRESS FOR THE ROWS WITH A DELETE BUTTON (workplan 0164 T3; ADR-0024,
  // amended 2026-11-21). Each row is still decided by itself, by the same
  // checks as its own button, the next only once the one before has
  // answered. Needs no switch (alpha.21; ADR-0024, 2026-11-25), and never for a row
  // without a delete button of its own. Its confirmation is a control of its
  // own, which names how many, over the rows as they were when it opened.
  'deletions.all': 'Delete all of these here too',
  'deletions.all.lead':
    'This deletes the copy of each of these {count} in the new account, one at a time. Each one is checked first, the same way as a single delete, and the next starts only when the one before has answered. One that is refused stays here, with the reason. If a refusal applies to all of them, or a delete gets no answer, the rest are left alone.',
  'deletions.all.confirm.question': 'Delete these {count} in the new account?',
  'deletions.all.confirm.yes': 'Delete {count}',
  'deletions.all.confirm.no': 'Cancel',
  // Only when some of them came from the bin, counted from the rows the
  // press acts on, in the words of the rows' own chips.
  'deletions.all.confirm.split': "Reported by the old provider: {reported}. In the old account's bin: {bin}.",
  'deletions.all.confirm.bin':
    'A message can be in the bin and in a live folder at once, so a copy here may be one still in use, and once deleted it is never copied again.',
  'deletions.all.waiting': 'Waiting its turn',
  'deletions.all.reading': 'Reading the list again before anything is deleted…',
  // Said when the list moved while the confirmation was open, and when the
  // list read again at the press was not the one confirmed.
  'deletions.all.changed':
    'The list has changed: {count} can be deleted now. Nothing was deleted. Look at the list again, then confirm once more.',
  // A list with one row or none offers no press for all of them.
  'deletions.all.changed.few': 'The list has changed. Nothing was deleted. Look at the list again.',
  'deletions.all.unreadable': 'The list could not be read again, so nothing was deleted:',
  'deletions.all.running': 'Deleting in the new account, one at a time: {done} of {count} done.',
  'deletions.all.pollTrouble': 'Its answer could not be read, {count} times in a row: {error}. Still asking.',
  'deletions.all.stop': 'Stop',
  'deletions.all.stopping': 'Stopping: nothing more is deleted after the one under way.',
  'deletions.all.stoppingBeforeStart': 'Stopping: nothing will be deleted.',
  'deletions.all.done':
    'Done: {deleted} deleted in the new account, {alreadyRemoved} already removed there, {notDeleted} not deleted, {unknown} not known.',
  'deletions.all.stoppedBy.breaker':
    'Stopped: the safeguard against mass deletion refused one, so nothing after it was asked.',
  'deletions.all.stoppedBy.failure': 'Stopped: one did not answer, so nothing after it was asked.',
  'deletions.all.stoppedBy.notRecorded':
    'Stopped: one was deleted, but Ownpace could not record it, because the list changed while it was being deleted. So nothing after it was asked.',
  // Our own side failed right after a removal (2026-12-24): the next press on
  // that row only writes it down.
  'deletions.all.stoppedBy.recordPending':
    'Stopped: one was deleted, but something on our side failed before that was written down. So nothing after it was asked.',
  'deletions.all.stoppedBy.notStarted': 'Stopped: nothing could be started for one, so nothing after it was asked.',
  'deletions.all.stoppedBy.evidenceWithdrawn':
    'Stopped: the old provider no longer says one of them was deleted, so the list changed during the run. Nothing after it was asked.',
  'deletions.all.stoppedBy.stop': 'Stopped: you pressed Stop.',
  'deletions.all.removed': 'Deleted in the new account',
  // A copy an earlier removal took, a move's included: never counted as deleted.
  'deletions.all.alreadyRemoved': 'Copy already removed in the new account',
  'deletions.all.notRemoved': 'Not deleted',
  'deletions.all.unknown': 'Not known',
  // The server's own words and code, verbatim, folded under each line that
  // says it in the reader's language (docs/i18n-prose-boundary.md, class 2).
  'deletions.all.technical': 'Technical details',
  'deletions.all.notTried.breaker': 'Not tried: the safeguard against mass deletion refused an earlier one in this run.',
  'deletions.all.notTried.failure': 'Not tried: an earlier one did not answer.',
  'deletions.all.notTried.notRecorded': 'Not tried: the list changed while an earlier one was being deleted.',
  'deletions.all.notTried.recordPending': 'Not tried: something on our side failed after an earlier one was deleted.',
  'deletions.all.notTried.notStarted': 'Not tried: nothing could be started for an earlier one.',
  'deletions.all.notTried.evidenceWithdrawn':
    'Not tried: the old provider stopped saying an earlier one was deleted, so the list changed during the run.',
  'deletions.all.notTried.stop': 'Not tried: you pressed Stop before its turn.',
  'deletions.all.failed':
    'This did not answer, so whether it was deleted is not known. Look at it in the new account before you press again.',
  'deletions.all.late':
    'No answer came within {minutes} minutes. It may still be deleted: look at it in the new account before you press again.',
  'deletions.all.unknownRow': 'Not known whether it was deleted:',
  // Why one was not deleted, keyed on the refusal's stable code: the
  // server's sentence stays beside it, under Technical details.
  'deletions.refused.targetCannotRemove':
    'The new provider did not delete it for Ownpace, so nothing changed there.',
  // Also said when none of the kinds this migration copies holds the item.
  'deletions.refused.notFound':
    'Ownpace found no record of this item among the kinds this migration copies, so it did not delete anything.',
  'deletions.refused.notConfirmed':
    'Nothing says any more that it was deleted in the old account, so it was not deleted.',
  // True of a single press and of a run, where the old system did say so
  // when the list was read again, and no longer does.
  'deletions.refused.weakEvidence':
    'The old provider does not say it was deleted, so it is only assumed to be. Ownpace does not delete it in the new account.',
  // Also said when there is no copy on the new system at all.
  'deletions.refused.notOurs':
    'Ownpace did not delete it: there is no copy in the new account that Ownpace made.',
  // Also the answer after a move removed the old copy (`applyRelocation`):
  // said of the copy, never *deleted*, which would say the item is gone.
  'deletions.refused.alreadyApplied': 'The copy in the new account had already been removed.',
  'deletions.refused.alreadyKept':
    'Somebody chose to keep this copy, so it was not deleted. If that was a mistake, delete it in the new account yourself.',
  'deletions.refused.afterCutover':
    'You have switched over for this data type, so the old account is no longer followed. It was not deleted.',
  'deletions.refused.editedOnTarget':
    'Somebody changed it in the new account after Ownpace copied it, so it is theirs now and was not deleted.',
  'deletions.refused.versionUnknown':
    'Ownpace kept no version of this copy, so it cannot tell whether somebody changed it, and did not delete it.',
  'deletions.refused.keptForGuests':
    'The event still lists guests, and the new provider would email each of them a cancellation, so it was not deleted.',
  'deletions.refused.anotherMigrationsToo':
    'This item is in another of your old accounts too, which goes to the same new account. The new account holds one copy for both, so it was not deleted. If it may go for both, delete it there yourself.',
  'deletions.refused.massDeletionSuspected':
    'So much of this kind is waiting to be deleted at once that it looks like a problem at the old provider. The safeguard against mass deletion refuses every deletion of this kind in this migration while that many are waiting.',
  // Two causes: a pass saw the item back while it was deleted, or another
  // delete recorded it first, in which case nothing is missing.
  'deletions.refused.removedNotRecorded':
    'It was deleted in the new account, but this delete could not be recorded: the item changed while it ran. If another delete recorded it first, nothing more is needed; if not, Check reports it as missing until that is put right by hand.',
  'deletions.refused.removedRecordPending':
    'It was deleted in the new account. Something on our side failed right after that, so it is not written down yet. Delete it here once more later: that only writes it down, and deletes nothing more.',
  'deletions.refused.other': 'It was refused, for the reason under Technical details.',
  // A press the server started nothing for (a hold, a closed account, a
  // removal that could not be queued): not deleted, and the run stops.
  'deletions.refused.held': 'Ownpace has paused copying for an update, so nothing was started for it and it was not deleted.',
  'deletions.refused.organisationHeld': 'We have paused copying for your organisation, so nothing was started for it and it was not deleted.',
  'deletions.refused.accountClosed': 'This account is closed, so nothing was started for it and it was not deleted.',
  'deletions.refused.notQueued': 'The removal could not be queued, so nothing was started for it and it was not deleted.',
  // What a row under *Already decided* says was decided (0159 §6 item 6), as
  // the moves' pair above. *Moved* is a renamed item's old copy, removed from
  // the new system: never *deleted*, as the item is still there.
  'deletions.decided.kept': 'Kept in the new account',
  'deletions.decided.applied': 'Deleted in the new account too',
  'deletions.decided.relocated': 'Moved: the old copy was removed in the new account',
  // Copies an earlier export policy left (workplan 0042 T8 (b), second half):
  // on this screen, and never called a deletion.
  'deletions.earlierExports': 'Earlier exports',
  'deletions.earlierExports.intro':
    'Copies an earlier export format left behind. The documents were not deleted in Google.',
  // What the badge on such a row means, folded under the intro (0145 T7 (b)):
  // it was the badge's hover text.
  'deletions.earlierExports.why': 'Each was exported again under its new name; an earlier export is the old copy.',
  'deletions.earlierExport.badge': 'earlier export',
} as const;

export const nl: Record<keyof typeof en, string> = {
  'queue.itemId': 'ID',
  'queue.loadFailed': 'Deze lijst kon niet worden geladen.',
  'queue.noMappings': 'Geen migraties geconfigureerd.',
  'queue.reportingClosed':
    'Deze migratie is afgerond, dus hier wordt niets meer bijgehouden. Wat er staat, was nog open toen ze eindigde, en blijft ter informatie staan.',
  'failures.withheld':
    'Namen van items en de meldingen van de aanbieder worden niet getoond. De persoon heeft dit account zelf verbonden, en ze kunnen bestanden van die persoon vermelden. Elke fout zegt nog steeds welke fout het is en wat u zelf kunt doen.',
  'queue.waitingOnYou': 'Wacht op u',
  'queue.alreadyDecided': 'Al besloten',
  'queue.afterCutover':
    'U bent overgestapt voor {dataTypes}. Wat daarna in het oude account gebeurt, verwijdert niets in het nieuwe. Daarom hebben deze regels geen verwijderknop. Wilt u er toch een verwijderen, doe dat dan zelf in het nieuwe account.',
  'queue.keepAll.failed': 'Dit is niet gelukt. Druk nog een keer om het opnieuw te proberen. De reden:',
  'queue.keepAll.stopped':
    'Vastgelegd voor {done} van de {count}. Daarna stopte het. Druk nog een keer voor de rest. De reden:',
  'moves.title': 'Verplaatst in het oude account',
  'moves.intro': 'Deze hebben een andere plek of naam dan onze kopie. Wij hebben nergens iets veranderd.',
  'moves.intro.more':
    'Het nieuwe account heeft deze nog, waar wij ze hadden geplaatst. U beslist wat daar gebeurt.',
  'moves.empty.open': 'Er is niets verplaatst.',
  'moves.empty.acknowledged': 'Er is nog niets besloten.',
  'moves.keep': 'Laat staan',
  'moves.keepAll': 'Laat alles staan ({count})',
  'moves.safe.files': 'Laat u er een staan, dan verdwijnt er niets. De oude en de nieuwe kopie blijven allebei.',
  'moves.safe': 'Laat u er een staan, dan verandert er niets.',
  'moves.capitals.one':
    'Bij 1 hiervan verschillen alleen hoofdletters, of hoe een accent is geschreven. Die hoeft niemand verplaatst te hebben. Tot eind december 2026 kon Ownpace de naam van een map met andere hoofdletters overnemen.',
  'moves.capitals.many':
    'Bij {count} hiervan verschillen alleen hoofdletters, of hoe een accent is geschreven. Die hoeft niemand verplaatst te hebben. Tot eind december 2026 kon Ownpace de naam van een map met andere hoofdletters overnemen.',
  'moves.removeAll': 'Verwijder alle oude kopieën ({count})',
  'moves.removeAll.question': 'Deze {count} oude kopieën verwijderen in het nieuwe account?',
  'moves.removeAll.lead.both': 'Elk van deze bestanden staat in het nieuwe account ook op zijn nieuwe plek.',
  'moves.removeAll.lead.only':
    'Een oude kopie gaat alleen weg als zeker is dat het hetzelfde bestand is. Het oude account geeft elk bestand een nummer. Dat nummer en de inhoud moeten bij beide kopieën gelijk zijn, en niemand mag er een hebben gewijzigd.',
  'moves.removeAll.lead.stays':
    'Wat niet zeker is, blijft staan, en u leest waarom. Ook mappen die daarna leeg zijn, blijven staan.',
  'moves.removeAll.lead.bin':
    'Een Nextcloud bewaart wat is verwijderd nog een tijd in de prullenbak. Bij een andere aanbieder kan het voorgoed weg zijn.',
  'moves.removeAll.yes': 'Verwijder {count}',
  'moves.removeAll.no': 'Annuleren',
  'moves.removeAll.going': 'Ownpace verwijdert de oude kopieën in het nieuwe account.',
  'moves.removeAll.going.byItself': 'Dat gaat vanzelf door, dus u kunt deze pagina sluiten.',
  'moves.removeAll.going.waits': 'Deze migratie kopieert op dit moment geen bestanden. Het gaat verder zodra dat weer gebeurt.',
  'moves.removeAll.notYet': 'Het begint aan het einde van de volgende ronde.',
  'moves.removeAll.soFar': 'Tot nu toe {removed} van de {count}.',
  'moves.removeAll.stop': 'Stoppen',
  'moves.removeAll.stopping': 'Bezig met stoppen: na de lopende verwijdering wordt er niets meer verwijderd.',
  'moves.removeAll.unread':
    'Hoe ver het is, kon {count} keer achter elkaar niet worden gelezen. Er wordt nog gevraagd. De reden:',
  'moves.removeAll.removed.none': 'Er is geen oude kopie verwijderd.',
  'moves.removeAll.removed.one': '1 oude kopie is verwijderd in het nieuwe account.',
  'moves.removeAll.removed.many': '{count} oude kopieën zijn verwijderd in het nieuwe account.',
  'moves.removeAll.stoppedByHand': 'Het is met de hand gestopt, dus de rest is zoals die was.',
  'moves.removeAll.stopped': 'Het stopte voor het einde. De reden:',
  'moves.removeAll.stopped.noAnswer':
    'Het nieuwe account gaf een paar keer achter elkaar geen antwoord. Druk later nog een keer voor de rest.',
  'moves.removeAll.stopped.finished': 'Deze migratie is afgerond.',
  'moves.removeAll.left.one': '1 oude kopie is blijven staan:',
  'moves.removeAll.left.many': '{count} oude kopieën zijn blijven staan:',
  'moves.apply': 'Verwijder de oude kopie',
  'moves.applyArmed': 'Bevestig verwijdering',
  'moves.renamedTo': 'hernoemd',
  'moves.decided.kept': 'Blijft staan in het nieuwe account',
  'moves.decided.applied': 'Oude kopie verwijderd in het nieuwe account',
  'moves.refused.targetCannotRemove':
    'De nieuwe aanbieder heeft de oude kopie niet voor Ownpace verwijderd, dus daar is niets veranderd.',
  'moves.refused.targetCannotConfirm':
    'Ownpace kan deze aanbieder niet vragen of de nieuwe kopie er staat, dus de oude is niet verwijderd.',
  'moves.refused.notFound':
    'Ownpace vond geen gegevens over dit item bij de soorten die deze migratie kopieert, dus het heeft niets verwijderd.',
  'moves.refused.notRelocated': 'Bij dit item is geen nieuwe kopie vastgelegd, dus deze kopie is niet verwijderd.',
  'moves.refused.relocationUnconfirmed':
    'Ownpace kon niet vaststellen dat in het nieuwe account nog een gelijke kopie van dit item staat, dus de oude kopie is niet verwijderd. Kijk daar of de nieuwe kopie er staat voordat u de oude zelf verwijdert.',
  'moves.refused.notOurs':
    'Ownpace heeft niets verwijderd: in het nieuwe account staat geen oude kopie van dit item die Ownpace heeft gemaakt.',
  'moves.refused.alreadyApplied': 'De oude kopie in het nieuwe account was al verwijderd.',
  'moves.refused.alreadyKept':
    'Iemand heeft ervoor gekozen de oude kopie te laten staan, dus die is niet verwijderd. Was dat een vergissing, verwijder die dan zelf in het nieuwe account.',
  'moves.refused.afterCutover':
    'U bent overgestapt voor dit gegevenstype, dus het oude account wordt niet meer gevolgd. De oude kopie is niet verwijderd.',
  'moves.refused.editedOnTarget':
    'Iemand heeft de oude kopie in het nieuwe account gewijzigd nadat Ownpace die maakte. De kopie is nu van die persoon en is niet verwijderd.',
  'moves.refused.versionUnknown':
    'Ownpace bewaarde geen versie van de oude kopie en kan dus niet zien of iemand die heeft gewijzigd; daarom is die niet verwijderd.',
  'moves.refused.keptForGuests':
    'De afspraak heeft nog gasten, en de nieuwe aanbieder zou elk van hen een annulering mailen, dus de oude kopie is niet verwijderd.',
  'moves.refused.anotherMigrationsToo':
    'Dit item staat ook in een ander oud account van u, dat naar hetzelfde nieuwe account gaat. De oude kopie is daar voor allebei, dus die is niet verwijderd.',
  'moves.refused.massDeletionSuspected':
    'Er wacht zoveel van deze soort tegelijk op verwijderen dat het op een probleem bij de oude aanbieder lijkt. Zolang er zoveel wachten, weigert de beveiliging tegen massaal verwijderen ook om oude kopieën van deze soort in deze migratie te verwijderen.',
  'moves.refused.massRelocationSuspected':
    'Van deze soort zijn zoveel items tegelijk als verplaatst of hernoemd gemeld dat het op een fout bij het lezen van het oude account lijkt. Zolang er zoveel wachten, verwijdert Ownpace ze niet één voor één. Verwijder alle oude kopieën is voor de bestanden die in het oude account een nummer hebben. Staat die knop er niet, en zijn ze echt verplaatst? Druk dan op Laat alles staan en verwijder de oude kopieën zelf in het nieuwe account.',
  'moves.refused.noAnswer':
    'Het nieuwe account gaf geen antwoord, dus het is niet bekend of de oude kopie er nog staat. Kijk daar, of druk later nog een keer.',
  'moves.refused.removedNotRecorded':
    'De oude kopie is in het nieuwe account verwijderd, maar deze verwijdering kon niet worden vastgelegd: het item veranderde terwijl die liep. Heeft een andere verwijdering het al vastgelegd, dan hoeft er niets meer; zo niet, dan meldt de verificatie het als ontbrekend totdat dat met de hand is rechtgezet.',
  'moves.refused.removedRecordPending':
    'De oude kopie is in het nieuwe account verwijderd. Direct daarna ging er bij ons iets mis, dus dat is nog niet vastgelegd. Verwijder de oude kopie hier later nog een keer: dan leggen wij het alleen vast, en verwijderen wij niets meer.',
  'failures.title': 'Niet gekopieerd',
  'failures.technical': 'Technische melding:',
  'failures.intro':
    'Items die niet zijn overgekomen, wat er misging, en hoe vaak is geprobeerd.',
  'failures.empty.needsDecision': 'Er wacht niets op een beslissing.',
  'failures.acceptedLeave':
    'Kiest u Migreer zonder dit item, dan verdwijnt het uit deze lijst. De migratie gaat zonder het item verder, en het telt niet meer als mislukt.',
  'failures.seeRuns': 'Bekijk elke ronde onder Uitvoeringsgeschiedenis, op de pagina van de migratie',
  'failures.stillTrying': 'Wordt nog geprobeerd',
  'failures.empty.retrying': 'Er wordt niets opnieuw geprobeerd.',
  'failures.retry': 'Probeer opnieuw',
  'failures.retryCost':
    'Opnieuw proberen doorloopt alles opnieuw tot dit item, dus de volgende ronde duurt langer.',
  'failures.retryCost.why':
    'Om dit item te bereiken, doorloopt de volgende ronde alles in het oude account opnieuw; wat al gekopieerd is, wordt niet nog eens gekopieerd.',
  'failures.accept': 'Migreer zonder dit item',
  'failures.acceptAll': 'Migreer zonder deze items ({count})',
  'failures.acceptAllArmed': 'Bevestig voor alle {count}',
  'failures.acceptAll.final': 'Dit kunt u niet terugdraaien.',
  'failures.stillThere': 'Staat nog in uw oude account.',
  'failures.group.title': 'Beslis over een hele groep',
  'failures.group.hint': 'Deze wachten op uw beslissing, ook als wij de oorzaak hebben verholpen.',
  'failures.group.hint.why':
    'We tellen de pogingen per item, en een oplossing aan onze kant zet die telling niet terug. Daarom blijven de items hier staan, terwijl de migratie zich voltooid noemt. Kies een soort, of typ een deel van de fout die de items delen, om in één keer over allemaal te beslissen. Opnieuw proberen laat de volgende ronde nog één keer alles doorlopen; zo bereikt die de items weer. Wat u typt, wordt precies zo vergeleken als u het typt.',
  'failures.group.found': 'Groepen in deze lijst',
  'failures.group.items.one': '1 item',
  'failures.group.items.many': '{count} items',
  'failures.group.stillTrying.one': '1 wordt nog geprobeerd',
  'failures.group.stillTrying.many': '{count} worden nog geprobeerd',
  'failures.group.noCategory': 'Geen soort fout vastgelegd',
  'failures.group.noCategory.why':
    'Deze items mislukten voordat Ownpace dit als type fout kon herkennen. De volgende poging kan wat fout ging anders interpreteren en behandelen, zodat ze bij een groep gaan behoren. Tot dan kunt u ze \u00E9\u00E9n voor \u00E9\u00E9n beslissen, of via de fouttekst hieronder.',
  'failures.group.manual': 'Zoek in plaats daarvan op de fouttekst',
  'failures.group.domain': 'Soort',
  'failures.group.domain.any': 'Elke soort',
  'failures.group.error': 'Fout bevat',
  'failures.group.error.placeholder': 'een woord uit de foutmelding',
  'failures.group.matches': 'Past op {count} van de {total} hier.',
  'failures.group.needsNarrowing': 'Kies eerst een soort, of typ een deel van de fout.',
  'failures.group.retry': 'Probeer deze allemaal opnieuw',
  'failures.group.accept': 'Migreer zonder al deze items',
  'failures.try.one': 'poging',
  'failures.try.many': 'pogingen',
  'failures.parked': 'wacht op u',
  'deletions.title': 'Verwijderd in het oude account',
  'deletions.intro': 'Iemand heeft deze verwijderd na het kopiëren. Het nieuwe account heeft de kopie nog.',
  'deletions.evidence.lead':
    'Gemeld door de oude aanbieder: die aanbieder meldde dat het item verwijderd is. In de prullenbak van het oude account: het item is daar in de prullenbak gevonden.',
  'deletions.evidence.lead.inferred':
    'Vermoeden: het ontbreekt in volledige scans, maar de oude aanbieder heeft niet gemeld dat het verwijderd is. Ownpace verwijdert het niet in het nieuwe account.',
  'deletions.watching.lead':
    'Deze ontbreken in het oude account, maar de oude aanbieder heeft niet gemeld dat ze verwijderd zijn. Ownpace verwijdert ze niet in het nieuwe account.',
  'deletions.empty.confirmed': 'Er wacht niets op een beslissing.',
  'deletions.watching': 'Wordt in de gaten gehouden',
  'deletions.empty.watching': 'Er wordt niets in de gaten gehouden.',
  'deletions.empty.acknowledged': 'Er is nog niets besloten.',
  'deletions.keep': 'Behoud de kopie',
  'deletions.safe': 'Niets doen is veilig. De kopie blijft staan.',
  'deletions.keepAll': 'Behoud alle kopieën ({count})',
  'deletions.whatADeleteDoes': 'Wat verwijderen doet',
  'deletions.apply': 'Verwijder het hier ook',
  'deletions.applyArmed': 'Bevestig verwijderen',
  'deletions.all': 'Verwijder deze allemaal hier ook',
  'deletions.all.lead':
    'Dit verwijdert de kopie van elk van deze {count} in het nieuwe account, één voor één. Elk wordt eerst gecontroleerd, net als bij één verwijdering, en de volgende begint pas als de vorige antwoord heeft gegeven. Wat wordt geweigerd, blijft hier staan, met de reden. Geldt een weigering voor allemaal, of geeft een verwijdering geen antwoord, dan blijft de rest staan.',
  'deletions.all.confirm.question': 'Deze {count} verwijderen in het nieuwe account?',
  'deletions.all.confirm.yes': 'Verwijder {count}',
  'deletions.all.confirm.no': 'Annuleren',
  'deletions.all.confirm.split':
    'Gemeld door de oude aanbieder: {reported}. In de prullenbak van het oude account: {bin}.',
  'deletions.all.confirm.bin':
    'Een bericht kan tegelijk in de prullenbak en in een gewone map staan, dus een kopie hier kan er een zijn die nog in gebruik is, en eenmaal verwijderd wordt die nooit meer gekopieerd.',
  'deletions.all.waiting': 'Nog niet aan de beurt',
  'deletions.all.reading': 'De lijst wordt opnieuw gelezen voordat er iets wordt verwijderd…',
  'deletions.all.changed':
    'De lijst is veranderd: nu kunnen er {count} worden verwijderd. Er is niets verwijderd. Bekijk de lijst opnieuw en bevestig dan nog een keer.',
  'deletions.all.changed.few': 'De lijst is veranderd. Er is niets verwijderd. Bekijk de lijst opnieuw.',
  'deletions.all.unreadable': 'De lijst kon niet opnieuw worden gelezen, dus er is niets verwijderd:',
  'deletions.all.running': 'Verwijderen in het nieuwe account, één voor één: {done} van {count} klaar.',
  'deletions.all.pollTrouble': 'Het antwoord kon {count} keer achter elkaar niet worden gelezen: {error}. Er wordt nog gevraagd.',
  'deletions.all.stop': 'Stoppen',
  'deletions.all.stopping': 'Bezig met stoppen: na de lopende verwijdering wordt er niets meer verwijderd.',
  'deletions.all.stoppingBeforeStart': 'Bezig met stoppen: er wordt niets verwijderd.',
  'deletions.all.done':
    'Klaar: {deleted} verwijderd in het nieuwe account, {alreadyRemoved} daar al verwijderd, {notDeleted} niet verwijderd, {unknown} onbekend.',
  'deletions.all.stoppedBy.breaker':
    'Gestopt: de beveiliging tegen massaal verwijderen weigerde er een, dus daarna is er niets meer gevraagd.',
  'deletions.all.stoppedBy.failure': 'Gestopt: er gaf er een geen antwoord, dus daarna is er niets meer gevraagd.',
  'deletions.all.stoppedBy.notRecorded':
    'Gestopt: er is er een verwijderd, maar Ownpace kon dat niet vastleggen, omdat de lijst veranderde terwijl die werd verwijderd. Daarom is er daarna niets meer gevraagd.',
  'deletions.all.stoppedBy.recordPending':
    'Gestopt: er is er een verwijderd, maar daarna ging er bij ons iets mis en is dat nog niet vastgelegd. Daarom is er daarna niets meer gevraagd.',
  'deletions.all.stoppedBy.notStarted':
    'Gestopt: voor een ervan kon niets in gang worden gezet, dus daarna is er niets meer gevraagd.',
  'deletions.all.stoppedBy.evidenceWithdrawn':
    'Gestopt: de oude aanbieder meldt niet meer dat er een is verwijderd, dus de lijst veranderde tijdens de reeks. Daarna is er niets meer gevraagd.',
  'deletions.all.stoppedBy.stop': 'Gestopt: u hebt op Stoppen gedrukt.',
  'deletions.all.removed': 'Verwijderd in het nieuwe account',
  'deletions.all.alreadyRemoved': 'Kopie al verwijderd in het nieuwe account',
  'deletions.all.notRemoved': 'Niet verwijderd',
  'deletions.all.unknown': 'Onbekend',
  'deletions.all.technical': 'Technische details',
  'deletions.all.notTried.breaker':
    'Niet geprobeerd: eerder in deze reeks weigerde de beveiliging tegen massaal verwijderen er een.',
  'deletions.all.notTried.failure': 'Niet geprobeerd: een eerdere gaf geen antwoord.',
  'deletions.all.notTried.notRecorded': 'Niet geprobeerd: de lijst veranderde terwijl een eerdere werd verwijderd.',
  'deletions.all.notTried.recordPending': 'Niet geprobeerd: bij ons ging er iets mis nadat een eerdere was verwijderd.',
  'deletions.all.notTried.notStarted': 'Niet geprobeerd: voor een eerdere kon niets in gang worden gezet.',
  'deletions.all.notTried.evidenceWithdrawn':
    'Niet geprobeerd: de oude aanbieder meldde niet meer dat een eerdere was verwijderd, dus de lijst veranderde tijdens de reeks.',
  'deletions.all.notTried.stop': 'Niet geprobeerd: u drukte op Stoppen voordat het aan de beurt was.',
  'deletions.all.failed':
    'Dit gaf geen antwoord, dus of het is verwijderd, is niet bekend. Kijk in het nieuwe account voordat u nog een keer drukt.',
  'deletions.all.late':
    'Er kwam binnen {minutes} minuten geen antwoord. Het kan alsnog worden verwijderd: kijk in het nieuwe account voordat u nog een keer drukt.',
  'deletions.all.unknownRow': 'Niet bekend of het is verwijderd:',
  'deletions.refused.targetCannotRemove':
    'De nieuwe aanbieder heeft het niet voor Ownpace verwijderd, dus daar is niets veranderd.',
  'deletions.refused.notFound':
    'Ownpace vond geen gegevens over dit item bij de soorten die deze migratie kopieert, dus het heeft niets verwijderd.',
  'deletions.refused.notConfirmed':
    'Niets meldt nog dat het in het oude account is verwijderd, dus het is niet verwijderd.',
  'deletions.refused.weakEvidence':
    'De oude aanbieder meldt niet dat het verwijderd is, dus het is alleen een vermoeden. Ownpace verwijdert het niet in het nieuwe account.',
  'deletions.refused.notOurs':
    'Ownpace heeft het niet verwijderd: in het nieuwe account staat geen kopie die Ownpace heeft gemaakt.',
  'deletions.refused.alreadyApplied': 'De kopie in het nieuwe account was al verwijderd.',
  'deletions.refused.alreadyKept':
    'Iemand heeft ervoor gekozen deze kopie te behouden, dus die is niet verwijderd. Was dat een vergissing, verwijder die dan zelf in het nieuwe account.',
  'deletions.refused.afterCutover':
    'U bent overgestapt voor dit gegevenstype, dus het oude account wordt niet meer gevolgd. Het is niet verwijderd.',
  'deletions.refused.editedOnTarget':
    'Iemand heeft het in het nieuwe account gewijzigd nadat Ownpace het kopieerde. Het is nu van die persoon en is niet verwijderd.',
  'deletions.refused.versionUnknown':
    'Ownpace bewaarde geen versie van deze kopie en kan dus niet zien of iemand die heeft gewijzigd; daarom is die niet verwijderd.',
  'deletions.refused.keptForGuests':
    'De afspraak heeft nog gasten, en de nieuwe aanbieder zou elk van hen een annulering mailen, dus die is niet verwijderd.',
  'deletions.refused.anotherMigrationsToo':
    'Dit item staat ook in een ander oud account van u, dat naar hetzelfde nieuwe account gaat. In het nieuwe account staat één kopie voor allebei, dus die is niet verwijderd. Mag die voor allebei weg, verwijder die dan daar zelf.',
  'deletions.refused.massDeletionSuspected':
    'Er wacht zoveel van deze soort tegelijk op verwijderen dat het op een probleem bij de oude aanbieder lijkt. De beveiliging tegen massaal verwijderen weigert elke verwijdering van deze soort in deze migratie zolang er zoveel wachten.',
  'deletions.refused.removedNotRecorded':
    'Het is in het nieuwe account verwijderd, maar deze verwijdering kon niet worden vastgelegd: het item veranderde terwijl die liep. Heeft een andere verwijdering het al vastgelegd, dan hoeft er niets meer; zo niet, dan meldt de verificatie het als ontbrekend totdat dat met de hand is rechtgezet.',
  'deletions.refused.removedRecordPending':
    'Het is in het nieuwe account verwijderd. Direct daarna ging er bij ons iets mis, dus dat is nog niet vastgelegd. Verwijder het hier later nog een keer: dan leggen wij het alleen vast, en verwijderen wij niets meer.',
  'deletions.refused.other': 'Het is geweigerd, om de reden onder Technische details.',
  'deletions.refused.held':
    'Ownpace heeft het kopiëren gepauzeerd voor een update, dus er is niets in gang gezet en het is niet verwijderd.',
  'deletions.refused.organisationHeld':
    'We hebben het kopiëren voor uw organisatie gepauzeerd, dus er is niets in gang gezet en het is niet verwijderd.',
  'deletions.refused.accountClosed': 'Dit account is gesloten, dus er is niets in gang gezet en het is niet verwijderd.',
  'deletions.refused.notQueued':
    'De verwijdering kon niet in de wachtrij worden gezet, dus er is niets in gang gezet en het is niet verwijderd.',
  'deletions.decided.kept': 'Behouden in het nieuwe account',
  'deletions.decided.applied': 'Ook verwijderd in het nieuwe account',
  'deletions.decided.relocated': 'Verplaatst: de oude kopie is verwijderd in het nieuwe account',
  'deletions.earlierExports': 'Eerdere exports',
  'deletions.earlierExports.intro':
    'Kopieën die een eerder exportformaat achterliet. De documenten zijn niet verwijderd in Google.',
  'deletions.earlierExports.why': 'Elk is opnieuw geëxporteerd onder de nieuwe naam; een eerdere export is de oude kopie.',
  'deletions.earlierExport.badge': 'eerdere export',
};
