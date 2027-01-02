# How a migration copies

Every migration copies in the same order, whatever it reads from: the last 90 days first, then everything older. You can also make a migration of only the last 90 days, to try a new provider with your current data, and copy everything later.

## The last 90 days first {#last-90-days-first}

The first copy of mail, files and calendars comes in two parts:

1. **The last 90 days.** Mail received in the last 90 days, starting with the inbox, then sent mail, then the other folders. Files changed in the last 90 days. Calendar events that end in the last 90 days or later, which includes every upcoming one; a repeating event comes whole, with all its changes, when any of its dates falls in that time.
2. **Everything older.** Then the rest, in the same folders. What the first part copied is recognised and not copied a second time.

**Contacts** and **tasks** are copied whole, at once: they are small, and you need them whole.

This is how every migration copies. It is not a setting, and nothing has to be chosen for it.

On the migration's page, the line under its name says how far it is:

- **Copying your last 90 days first.** The first part is still running.
- **Your last 90 days are in. Older items are still coming.** The first part is done, for mail, files and calendars, and the older items are on their way. A folder that looks half full in the new account is one whose older items have not arrived yet.

Mail arrives in the new mailbox newest first. Each message keeps its own date, so your mail program sorts it as it was.

## Only the last 90 days {#last-90-days-only}

On **What moves?**, under **How much?**, choose **Only the last 90 days**. The migration then copies:

- mail, files and calendars of the last 90 days, as in the first part above;
- every contact and every task.

It is meant for trying new providers with your current data before you decide. Make one such migration for each provider you want to try: each copies the same 90 days to its own new account.

- **Nothing older is deleted or changed**, in the old account or in the new one. An item older than 90 days is left where it is, and never counted as deleted.
- **The 90 days are counted from the day you made the migration.** The window grows from there as new mail and changes arrive; it never moves on. What was copied stays copied.
- **The migration page shows a chip, Last 90 days**, beside its stage. Once the 90 days are in, its stage reads **Kept in step**, and the line under it **Kept in step for the last 90 days.**
- **A deletion in a calendar.** While a migration copies only the last 90 days, an event deleted at a calendar server reaches **Deletions** only when it is in the old account's bin. After **Copy everything**, deletions are reported as for any migration.
- **No switch-over.** A migration of only the last 90 days is not switched over: on its page, **Finish** reads **After Copy everything**. Switching over is for a migration that has copied everything.
- **No mail that the first copy is done.** We send that mail when a migration that copies everything has finished its first copy: here, after **Copy everything**, once the older items are in. Its report says that it holds only the last 90 days.

## Copy everything {#copy-everything}

When you have chosen a provider, open that migration's page and press **Copy everything**. It asks once: **Copy everything older too? What is there stays.** Press **Copy everything** again to go ahead.

- The migration does not start over. Its next pass copies the older items; what is already in the new account stays as it is, and nothing is copied twice. Until they are in, its stage reads **Copying** again.
- A check you made before compared the last 90 days only, so it no longer counts: check the migration again once the older items are in.
- Then it goes on as any migration of everything: kept in step, checked, and switched over under **Finish** when you are ready.
- There is no way back. A migration of everything does not become one of only the last 90 days; for that, start a new migration.

## Calendars somebody shares with you {#shared-calendars}

A calendar that somebody else shares with the account is not copied by itself. If its owner migrates too, it goes along with their own migration, and they can share it again in the new account. A copy would be a separate calendar: nobody else sees it, and its owner's later changes do not reach it.

- **Review and start** lists these calendars under **Calendars shared with this account**, with their owner where the provider names one, and how many events each holds. Tick **Copy anyway, as a separate copy** at each calendar you want. The same list is on the migration's page until you finish.
- **You can change your mind.** A calendar you tick is copied from the next pass on. One without its tick is no longer copied: what is already in the new account stays there, and nothing is deleted.
- **A calendar that is not on the list is copied.** Not every provider tells us whose a calendar is. One it says nothing about is copied with the account's own calendars.
- **A calendar you follow at Google**, such as public holidays, is somebody else's too, so the same goes for it. You can add it again in the new account.
- **A calendar that is shared with the account later** is not copied either. To see it on the list, pause the migration and open **Review and start**, which counts again.
- **An account that its person connected through a link** shows how many such calendars there are, without their names.
- **A migration made before this list existed** goes on as it did: it copies every calendar the account shows.

This is about calendars. Task lists are all copied, shared ones too.

## Calendars you share with others {#calendars-you-share}

Who you share your own calendars with does not come along by itself. The migration's **Sharing checklist** lists it: press **Refresh from the old account** there, and each person on each calendar the migration copies is a row. Get the list before you switch, because it is read from the old account. Share again right after the switch.

- **Where it can be read.** At Google, and at a calendar server that keeps a list of who a calendar is shared with, as Nextcloud does. Where it was not read, the checklist says so, and why. That is not the same as sharing nothing: then note it yourself before you switch over. For a Microsoft account connected with your own sign-in it is not read.
- **Is your new account a Nextcloud?** Then press **Share in the new account** at the row, once your calendars have switched. Before that the button is not there. Ownpace shares the calendar there, reads back that it worked, and leaves a share that is there already as it is.
- **The other person needs an account there.** Enter the name of their account, or the address it has. A calendar cannot be shared by mail.
- **They see the whole calendar there**, also what was in it before; only events marked as private stay hidden at a Nextcloud. Somebody who could only see when you are busy is therefore not shared with by Ownpace: that row says so, and you decide.
- **Yours to do yourself**: a group, a whole organisation, a public calendar, an invitation nobody had answered, and every calendar in a new account that is no Nextcloud. Share it there, then press **Mark done**.

## Starting over {#start-over}

Not happy with the new account, or did you choose the wrong folder? At the bottom of the migration's page is **Start over**. Ownpace then takes out what this migration copied to the new account. Nothing changes in your old account. After that the migration is back at the beginning. Only an owner of the organisation can do this.

1. **Choose which kinds of data should go.** All of them are ticked. Ownpace pauses the migration.
2. **Ownpace counts.** It reads the whole old account for this, which can take long. You can close the page. Nothing goes yet.
3. **Look at the number.** You see for each kind how many can go, and whether they go to the bin or are gone for good. You also read what stays, and why.
4. **Confirm the number.** Ownpace reads the old account once more, and then removes the copies one by one.
5. **Go on.** You can start the migration, change it or delete it.

- **This goes:** what Ownpace copied, if nobody changed it in the new account. Emails go too if you read or answered them there. Empty folders, calendars, address books and task lists that Ownpace made there go too.
- **This stays:** what was there already, and what you changed there. What the old account no longer has stays too, for that can be the only copy. An appointment with other people stays if the new provider can mail those people a cancellation. And what Ownpace could not check stays. With some providers an email stays too if you moved it to another folder there. You read that when you choose the kinds.
- **What stays, Ownpace cannot remove later.** If there is something that Ownpace could not check and you want it gone too, press **Stop** and try again later.
- **To the bin or gone for good** differs by provider and by kind. What lies in the new account's bin you can take back out of it until it is emptied.
- **Do not close the old account yet.** After that only the old account has what Ownpace removed. Once you start the migration again, Ownpace copies it again.
- **You can always stop it**, and everybody in the organisation can. What is gone by then is copied again once you start the migration again.
- **If you share something there**, the others can no longer reach it once it is gone. With the number you see how many people that is. Ownpace only counts what was shared or marked done on the **Sharing checklist**.
- **Does another migration go to the same new account?** It waits while Ownpace removes the copies, and then goes on by itself. What belongs to that migration too stays.
- **Empty folders of which Ownpace does not know who made them** are listed at the end. You tick which may go.
- **After the switch it is no longer possible.** Then the new account is in use.

## On a self-hosted appliance {#self-hosted}

On a self-hosted appliance, a migration of only the last 90 days is set in its mapping file:

```json
{ "recentOnly": { "days": 90 } }
```

The 90 days are counted from when the migration is first recorded, and stay put across restarts. To copy everything, remove `recentOnly` from the mapping file and restart: the next pass copies the older items. Adding `recentOnly` to a migration that already runs is refused at the next start: start a new migration instead.

A migration leaves the calendars somebody else shares to their owner when its mapping file says so:

```json
{ "calendars": { "copyNotOwned": [] } }
```

The page **Review & confirm your migration** then lists them, each with its path. To copy one anyway, put its path in the list and restart: `{ "calendars": { "copyNotOwned": ["/path/of/the/calendar/"] } }`. With `"all"` instead of a list, every one of them is copied. Taking a path out of the list, and restarting, stops copying that calendar and deletes nothing. A mapping file without `calendars` copies every calendar the account shows, and asks no server whose a calendar is.

While a migration is starting over, leave its mapping file as it is. Once its page says that it is back at the beginning, anything in that file may change, the new account too. Restart the appliance after that. A kind of data that is switched off in the mapping file does not go. Switch it on again first, and restart.
