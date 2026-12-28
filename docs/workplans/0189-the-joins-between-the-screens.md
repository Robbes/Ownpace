# Workplan 0189 — The joins between the screens: what a review of the site and the app found

> **In one line:** A review of the public site and the managed app as a family tester meets them, in Dutch and English on a phone, held against the privacy and other statements: 40 findings, most of them where one screen hands over to the next, and the sentences that sound translated or made by a machine.

## Status — 2026-12-28 (update this block at the end of every session)

**2026-12-28, about eight in the morning: the fourth batch of T8 is merged as #2582, and the fifth is built in a pull request of its own: the guides say the screens' words. That one is not merged.** The app shows the guides beside its screens, and they still said *bron*, *doel* and *bestemming*, in English *source*, *target* and *destination*, and *gemigreerd* for a copied file. They say *het oude account* and *het nieuwe account* now, *gekopieerd* for what happens to mail and files, and in Dutch *verbinden* for connecting an account. The part of a guide that was *IMAP als bron* is *IMAP voor het oude account*, and its link keeps working because the anchor is the same. Thirteen Dutch guides have a part *Verbinden* where it said *Koppelen*. 204 lines changed in 29 guides, 139 places in Dutch and 92 in English. **Kept:** the Accounts page's own names for its two lists, which a guide quotes when it sends a reader there. What a person does and an account that is migrated keep the verb: *het account dat u migreert*. *Loskoppelen* is another act. What was proved: a new guard, `scripts/the-guides-say-one-word-for-one-thing.unit.test.ts`, failed in all five cases on the guides as they were and passes on these. The eighteen tests that read the guides pass, and the style guard's numbers for the guides did not move. **Still to build in T8:** one English word for *pakket*, which waits for the owner.

**2026-12-28, about half past seven in the morning: the third batch of T8 is merged as #2580, and the fourth is built in a pull request of its own: the Dutch that followed the English (F38's shapes). That one is not merged.** No sentence of the screens opens with *Kon* now. There were nineteen. A sentence says *Het is niet gelukt om …*, and a label does without a verb: *Niet gelezen*, *Niet gekopieerd*, *Niet meegekomen*, *Niet te verifiëren*. One person is no longer *zij*, *hun* or *hen*. Where the screen knows the name it says the name: *Het adres van Anna bij Google*. Elsewhere it says *die persoon*, *de ontvanger*, *deze afzender* or *de genodigde*. What somebody did stands in the perfect: *U hebt Ownpace om toegang gevraagd.* A migration is *nog niet aan de beurt*. *De persoon van wie het account is* stands where it said *degene die gemigreerd wordt*, and that is the privacy policy's phrase. 52 Dutch sentences of the screens changed, and no English one. Thirteen sentences of the server follow, in seven files: the two mails that answer a request for access, the order mail, and the refusals that name the person or a sign-in as somebody else. What was proved: five cases of `one-word-for-one-thing.unit.test.ts` failed on the third batch's words and all nineteen pass on these. One test of the page that starts a migration failed first and passes: in Dutch the address field names the person. The style guard holds no *Kon* for any file now, so the next one fails it. **Not built here:** *5 in nieuwe poging* needs a plural in code (T10), and the site's *aan hen betaalt* is the site's batch (T24). **Still to build:** the guides' own prose. One English word for *pakket* waits for the owner.

**2026-12-28, about a quarter past six in the morning: the second batch of T8 is merged as #2578, and the third is built in a pull request of its own: *kopiëren* for what happens to mail and files (Q3). That one is not merged.** One screen said *er wordt niets gemigreerd vóór Starten* beside *3,2 GB te kopiëren*. What happens to an item is *kopiëren* now on a member's screens too, as on a person's own since plan 0176: *Wordt gekopieerd*, *{n} gekopieerd*, *Kon niet worden gekopieerd*, *Het kopiëren is gepauzeerd*. *De migratie* stays the name of the thing. 100 sentences of the screens changed, 92 in Dutch and 43 in English, which already said *copied* in most places. The server's sentences with a Dutch half follow: what is copied and what is not, the refusals to end a data type or to change an account, the hold, the digest. Two sentences that still said *your old server* and *your new server* say *account*, and the guard holds that too. The home page's picture of the app is taken again, because it shows the stage. It reads *Wordt gekopieerd*, as the page's own text beside it already did. What was proved: six cases of `one-word-for-one-thing.unit.test.ts` failed on the second batch's words and all fourteen pass on these. 33 test files that quoted the old verb quote the new one. The last two were found by the run of every unit test, and not by the searches before it. **The verb *migreren* stays in four kinds of place**, and §4 says why under F38: what a person does as a whole, an account or a person that is migrated, the button *Migreer zonder dit item*, and Billing's own numbers, which say the conditions' word. What only an old link's page says is left as the owner read it, by a rule on record. **Still to build, each a batch:** the guides' own prose, and the Dutch shapes F38 names. One English word for *pakket* waits for the owner: the conditions say *tier*, the glossary *package* and the pricing page also *plan*.

**2026-12-28, about five at night: the first batch of T8 is merged as #2577, and the second is built in a pull request of its own: the old and the new account (Q10). That one is not merged.** The two places a migration is between had six words in each language: *system*, *source*, *destination*, *target*, *new home* and *provider*, and in Dutch *systeem*, *bron*, *bestemming*, *doel*, *doelsysteem* and *aanbieder*. The place is *the old account* or *the new account* now, *het oude account* or *het nieuwe account*, with *in*. What acts there is *the provider*, *de aanbieder*: it refuses, answers, lists, keeps a bin and sets a limit. 163 sentences of the screens changed, in twelve areas of the dictionary, almost all in both languages. So did the server's sentences that a screen shows as its own: every one that has a Dutch half, and the English half beside it. The chips on Deletions read *Reported by the old provider* and *In the old account's bin*. The Accounts page keeps its two lists, *Sources* and *Destinations*, and the question that sorts a new account into them. The glossary has a row for the two places, and its rows that quoted the old words quote the new ones. Twenty guides quote the app's labels as they now read. What was proved: five new cases of `one-word-for-one-thing.unit.test.ts` failed on the old words and pass on the new, and they hold both languages. 63 test files that quoted the old words quote the new ones, five of them in the integration tier, which passed against a real database, and the browser suite. Many of these sentences are the owner's own, by the record: the words of 2026-10-18 on Check, on Deletions and on a migration's page, the question about a new mailbox, and the queue lines read on 2026-11-08. The pull request lists them first. Four things were built other than proposed, and §4 says why under F38: a member's screens say *the* old account and not *your*, what acts is the provider, the server's English-only text keeps *source* and *target*, and the guides' own prose is not done. **Still to build, each a batch:** the guides' prose, *kopiëren* for what happens to mail on a member's screens (Q3), one English word for *pakket*, and the Dutch shapes F38 names.

**2026-12-28, about a quarter past four at night: T7 is merged as #2576, and the first batch of T8 is built in a pull request of its own. That one is not merged.** T8 is some four hundred sentences in two languages, so it is built in batches, each a pull request that stands alone. This one holds what needed no sweep. The choice *Zij zelf, met een link* names the person, *Anna zelf, met een link*, and says *Die persoon zelf* until a name is typed. The line under it follows. Nine Dutch setup guides named the choice and name it as it now reads. An account is *verbonden* on every screen, where five sentences said *gekoppeld* and two said *koppeling*. The test phase is *de Alpha* in the app, on the site's top line and in both mails, where two lines and the mails' welcome said *de Alpha-fase*. The welcome says *in uw eigen tempo*. The server's Dutch refusal for texts not accepted names the first text by its own title. The glossary has a row for connecting an account and one for the choice, and its row for the Alpha says what changed. What was proved: a new guard, `one-word-for-one-thing.unit.test.ts`, failed in 3 of its 4 cases on the old words and passes on the new. 3 cases of the choice and 2 of the owner's words failed first, and a fourth case holds that English keeps its words. The browser suite reads *Anna zelf, met een link* on a phone, in the walk through *Start a migration*. Its first whole run failed in 7 cases, each a test that looked for the radio *Anna* and now found two. Those ask for the exact name. Six of these sentences are the owner's own, and the pull request lists them first. **Still to build, each a batch:** the old and the new account on every screen (Q10, about two hundred sentences), *kopiëren* for what happens to mail on a member's screens (Q3), one English word for *pakket*, and the Dutch shapes F38 names.

**2026-12-28, about half past three at night: T6 is merged whole, its second half as #2575, and T7 is built in a pull request of its own. T7 is not merged.** The request page shows the address back above the button, says what is kept above the button too, and after the press says where the answer goes, how long it can take and what a yes brings. It is still there after a reload, and the Alpha's welcome has left that one state. The fold beside *Experimenteel* says what the conditions say. The code door says in its own words that Ja or Nee is still to choose, and what a yes does. A relative's progress page names what is copied and says that Ownpace reads the account, for whoever asked. Five pale buttons say why under them. A calendar's right on the sharing checklist is said in words. Two Dutch sentences say what their English says: the lead of *Een probleem melden* and the last sentence of the Alpha paragraph in both mails. What was proved, each failing before its part was built: 8 cases on the request page, 2 on the fold, 2 on the code door, 2 on the progress page, 6 on the sharing checklist, 5 on the pale buttons, 1 on the report's lead and 2 on the mail. The browser suite sends a request on a phone, reloads and goes back to the form. Three things were built other than proposed, and §4 says why under F4 and under the small findings: the address is shown back before the press and not after it, a file's right keeps the old system's word, and the progress page keeps the owner's three kinds while nothing has started. One part is not built and is put to the owner: leaving *business* out during the Alpha.

**2026-12-28, about three at night: Billing and Finish during the Alpha (F29) are built in a pull request of its own, the second of T6. Not merged. The first, the gate and the closing form, is merged as #2574.** Under Billing's title the second sentence says what the page is: *"Deze pagina laat zien wat u gebruikt. Het is geen rekening."* A paid tier's name stands without a price beside it, and one sentence under it says what this use would cost after the Alpha, by the month and by the year. The invoice form sits in a fold under its own *"Niet nodig"*, shut until somebody gave details. On Finish, keeping a data type copying says its two facts and that it costs nothing during the Alpha, and its button reads *Blijven kopiëren*. Outside the Alpha every one of these is as it was. **This takes back one choice of the owner's:** on 2026-09-24 the owner chose the free tier's sentence for the second sentence under the title, over a sentence much like the new one. The card keeps the owner's sentence, where its form is. The pull request says so first, and plan 0131 has a dated note. What was proved, each failing before its part was built: 18 cases, 16 on Billing in both languages and 2 on Finish. The browser suite opens Billing in the Alpha's build on a phone, with what the Alpha's API answers. It reads the line and the sentence under the tier, finds the form shut, and opens it.

**2026-12-28, about half past two at night: T5 is merged as #2573, and the gate and the closing form of T6 are built (F5, F28) in a pull request of its own. That one is not merged.** The screen that asks for the yes says the Alpha's facts in five lines under *In het kort*, above the three texts: free, no backups so keep the old account, a few weeks and a mail at least 7 days before the end, what happens to somebody who does not accept the conditions that follow, and that what was copied stays. Under the buttons it says what *Nu niet* does. The lines show where the Alpha's conditions are among the texts the server asks for. The closing form names what goes on the day chosen, says that a few things stay longer and that section 9 of the privacy policy lists them, and has the policy beside it. The answer to the press says that too, under the sentence about when the erasure completes. What was proved, each failing before its part was built: 11 cases at the gate, five of them holding a line to the conditions' own sentence in both languages. 5 cases holding the closing form to the rows of section 9, and one on the Team page for the sentence and its link, before the press and after it. The browser suite reads the five lines in English and in Dutch on a phone. Three parts of F5 and F28 are not built, and §4 says why under each: the menu entry that shows what somebody accepted, the mail on closing, and the day written in words. Billing and Finish during the Alpha (F29) are the next pull request, because they take back a choice the owner made on 2026-09-24.

**2026-12-28, about two at night: T4 is merged as #2572, and T5 is built in a pull request of its own. T5 is not merged.** A relative's first screen says in three short sentences what Ownpace does, and no longer says *leest*. The second day's link has a heading that says what it is, and tells somebody who already gave permission that nothing is wrong. A progress page that no longer opens says that the access can be ended without it. The screen before the provider's button says that there are ten minutes, with the server's own number. The page after the sign-in lets the address break, and a button opens the person's own page. Each new sentence on a person's page that says *u* has its *je* twin, in the dictionary's order. Reading the same page for this task found a fault in T4, mended there before it merged (#2572's second commit): a sign-in that was used already was told that nothing was saved. What was proved: 11 cases of what a relative reads first, 2 on the link page and 1 on the progress page for the second day, 4 of the ending's address and button, each failing first. The browser suite's walk through a person's link reads the new first sentence and the ten minutes. Not built here, and T15's: the redirect to the person's own page once a sign-in is stored, and asking the name and the number on the form that makes the link.

**2026-12-28, about half past one at night: T3 is merged as #2571, and T4 is built in a pull request of its own. T4 is not merged.** Under a plain password box the form says which password many providers want, and its fold says what an app password is. After a refused sign-in on such a card it says what to do if that was the normal one. Where a member types a password, on Accounts, in *Start a migration* and in *Replace credentials*, the form says what becomes of it, held to the privacy policy sentence by sentence, with the policy beside it. The sign-in window's last page says *Signed in* and where Ownpace carries on, and after a no what happened, that nothing was saved, and the button to press. One part was built and taken back the same hour: telling the page behind the window of every no. That put a script on a refusal's page, which two security tests hold to be free of one. The page behind still says nothing after a no or a closed window, and that is T11's to build another way. What was proved, each failing before its part was built: 11 cases of the password box and one of a relative's card, which must not gain the member's sentence. 13 of the notice at the form's doors and one in *Replace credentials*. One in the form's own flow, for the sentence after a refusal. And the window's words, in both languages. The browser suite opens the card on a phone in Dutch and reads the sentence, the fold, the notice and its link.

**2026-12-28, in the small hours: T2 is merged as #2570, and T3 is built in a pull request of its own. T3 is not merged.** Above *Start*, on the last screen of *Start a migration* and on *Review and start*, a block says what a start does: what is copied, that the page may be closed, that nothing is deleted in the old account and that it keeps working, and that a pause is possible. Where mail is copied it says that new mail keeps arriving there. The page a start lands on says once that it started. A paused migration that copied before says under its lines what paused means. What was proved: 5 cases of the block, 4 of the word after a start, 3 on *Review and start*, 5 on a paused migration's lines and one on each landing page, each failing before its part was built. The browser suite's walk through *Start a migration* reads the block above the button and the word on the page it lands on. Three things were built other than proposed, each for a reason §4 gives under F12 and F18: the block gives no time, the sentence about mail stands only where mail is copied, and the old account is said in the Finish page's words.

**2026-12-28, past midnight: T2 is built, in a pull request of its own. Not merged. The Check page's sentences and the place of a step page merged as #2569.** A data type whose sign-in ended says *Wacht op u* in amber where it said *Mislukt* in red: on its line, on the person's card, on the person's page and on the migration's own page. *Mislukt* stays the chip of what did fail. Only the chip changed. The stage the server works out is still `failed`, so what counts as waiting on a person, the steps before a switch and a relative's own page read what they read before. Under the migration, once, the card says what happened, that nothing is lost and where it is mended. The page reads the accounts list for it, and only where a sign-in ended. That list already says at which account a pass failed, so no door changed. Three things were built other than proposed, each for a reason §4 gives under F15: the sentence names Google only where the list says the account it ended at is Google's, the link for an account a relative signed in to goes to the page where a new link is made, and the Accounts row of such an account no longer names a button it does not have. A line still copying says when a pass last touched it (F16). What was proved: 5 cases of the stage rules, 9 of whose press mends it, 10 on a migration's lines, and cases on the Migrations page, the person's page, the migration's own page and Accounts, each failing before its part was built. Every unit test of the web app passes. The browser suite opens the card on a phone in Dutch, reads the chip, the sentence and the copying line, presses *Opnieuw verbinden* and finds the button of that name on Accounts.

**2026-12-27, late night: the Check page's four sentences (F23) and the part of F22 that needs no decision are built, in a pull request of their own. Not merged. The Finish page merged as #2568.** Four findings the check writes had no sentence of the client's and were shown in the server's English: items in the new account that are not in the old, content that could not be compared for want of a fingerprint, nothing sampled, and a sample the new account answered nothing for. Each has a sentence now in both languages, and a test reads the check's own source, so a finding it writes that has no sentence fails. Where nothing found is an error the heading says *Wat de verificatie vond* and not *Problemen*. The sample says *50 van 50 gelijk*, as the report of a migration does, and a size has its unit. Of F22: every step page says where it is, *Stap 5 van 7*, beside its way on, Finish says that it is the last and links back to the list, and the Dutch lead says *Werk ze van boven naar beneden af.* Two parts of F22 are not built, because each changes a rule on record and the two rules disagree: §6 puts them to the owner. What was proved: 5 new cases on the Check page and 7 on the step pages, all failing first, and every unit test of the web app passing after.

**2026-12-27, late night: T9 is merged, and the Finish page of T1 is built (F19, F20, F21) in a pull request of its own. That one is not merged.** The owner merged T9 as #2567 once its checks were green. Its first run had failed on one test, because the rewrite had dropped *yourself* from *"You sign in to Google yourself"*. The sentence went back as it was. The page says what switching over means before its first step. Each press names what it does to the copying: *End copying email* and *Keep copying email*, in Dutch *Kopiëren van e-mail beëindigen* and *E-mail blijven kopiëren*. Where the page knows that the check did not pass, is not enough to finish, runs or never ran, the question opens with that, and its yes is *End copying email anyway*, outlined and not filled. The press still goes through (Q6: say it, no block). A check the page could not read says nothing there. After the press, a data type says under its row that its copying has ended, that what was copied stays and that nothing was deleted in the old account. A migration that is finished says what is left to do for mail, links the guide *Your address changes*, and says not to close the old account yet. Every sentence of the page's own area was brought to the style note and to Q3 and Q10 in the same change, so `strings/finish.ts` carries none of the guard's marks any more: 7 texts with a long dash, 30 with a semicolon, 17 with a colon that joins two sentences, 3 with a long sentence and 1 that opened with *Kon*, all to nothing. The sentences elsewhere that name *Keep migrating* by its words follow the button: on Check, on the address pages, in the report, in the check's own messages and in the door's refusal. What was proved: 21 new cases in `apps/web/src/pages/Finish.unit.test.tsx`, of which 20 failed before the page changed, and all 98 of that file pass. Every unit test of the web app passes, 263 files. The browser suite opens Finish for the first time: one case on a phone in Dutch walks from the box to the question, presses, and reads the page afterwards. Five things were built other than proposed, each for a reason that §4 now gives under its finding: the word is *End copying* and not *Stop copying*, the yes is *toch beëindigen* and not *Toch stoppen*, the accounts are *the old account* and *the new account* on this member's screen, the ending carries no time, and a finished migration is not told that it has switched over. F22 and F23's sentences are the rest of T1 and are not built.

**2026-12-27, night: the plan is merged, and T9 is built in a pull request of its own. T9 is not merged.** The owner tagged alpha.51 and merged the plan as #2565 within minutes of its pull request. The style note stands beside the glossary as `apps/web/src/i18n/VOICE.md`, with the owner's eleven lines and line 10 as the owner changed it. A guard holds what can be counted of it, `scripts/one-thought-then-a-full-stop.unit.test.ts`: for each of 62 files a person reads sentences from, a number that only goes down, and nothing at all for a file it does not name. The ten sentences of F39 are written again in both languages, with their *je* twins. So are the promise's two other forms, for Microsoft and for Dropbox, and its form for a permission that allows more. Three marks are gone from the screens and are refused from now on: a word in capitals for stress (5 texts), *u heeft* (3, and 1 in the invitation mail), and the long dash on a relative's link page in Dutch. What was proved: with nothing held the guard failed for 59 of the 62 files, and with the numbers of that day it passed. A long dash put into a sentence of `strings/gifts.ts` by hand made it fail and name the sentence. After the rewrites it failed for ten files until their numbers were lowered: on the screens the texts with a long dash went from 102 to 86, in the mails from 43 to 41, in the site's copy from 13 to 7. The dictionary's own tests, the mail tests, the site's tests and 37 guards that read these words pass. The browser suite passes with the new words, 212 tests, and now asks a grant link for the rewritten promise in both languages. The one integration test whose words changed passes against a real database. One sentence of the owner's own changed, the home page's first paragraph, and the pull request lists it with the old words. One thing was built other than proposed: the guard counts a sentence of more than twenty-five words, the note's sixth line, and no text of more than sixty. §8 says why.

**2026-12-27, night: the owner said to build, and answered four last questions.** The owner: *"No, you continue autonomously with everything now. You have the style guide, so I guess you can continue?"* Four questions followed on one card. How far the work goes: *"Build and open PRs"*. So step A is built on a branch with its tests and opened as pull requests against `main`, for the owner to merge once alpha.51 is tagged. What happens to a sentence the owner wrote or chose: *"Change them, list them"*. So those are brought to the style note too, and each pull request lists every one of them it changes, the old words beside the new. Whether a relative's page gets the sentence *"Bij Ownpace leest geen mens uw mail."* (F26): *"Leave it out"*. Whether Google Docs, Sheets and Slides come along as files that can be edited unless a person chooses otherwise (F14): *"Yes, editable by default"*. With the first two answers nothing waits for a reading sentence by sentence any more. §6 and §7 say what follows from each.

**2026-12-27, later that evening: the order is approved, the style note has the owner's yes with one change, and three more decisions are answered. Nothing is built.** On the order of §5 the owner said: *"Yes, the order is fine."* On Q11: *"Ill le you know feedback from testers later, when i have it. You do t wait for it."* So Q11 stays open and holds nothing up. On what is the owner's to read: *"Anything I need to review, like texts/style notes, then show me / ask me."* The style note of F39 was then shown line by line. The owner answered *"Yes, with changes"* and gave one change, to line 10: *"sounds great, but some words in Dutch are actually English and that's just fine. So be careful to 'overly translate' words towards Dutch that are normal to use the English terms within Dutch."* Line 10 now says so, and two proposals that had done it were mended: a Dutch row of §11 says *tools* again where it had said *hulpmiddelen*, and the list no longer calls *live* and *in sync* a fault. Three decisions that §7 had listed as not asked were asked on a card. The pricing page: *"Yearly, nothing pre-chosen"*. A start after a pause: *"Yes, at once"*. A typed password after *not reachable*: *"Yes, keep it then"*. The ten sentences of F39 are not read yet: the first card that showed four of them was closed without an answer.

**2026-12-27, evening: the owner answered ten of the eleven questions (T0). Nothing is built.** The questions were put on cards, each with the review's advice, and the owner picked an answer for each. Q1 *"Ask once"*. Q2 *"Wacht op u"*. Q3 *"Yes, kopiëren"*. Q4 *"Yes, right away"*. Q5 *"The decision's rule"*. Q6 *"Say it, no block"*. Q7 *"Yes, before more testers"*. Q8 *"Yes, after the note"*. Q9 *"Use the name"*. Q10 *"Account everywhere"*. To Q11, what testers have said so far, the owner answered *"I will tell you here"*, so it is open until then. Nine answers follow the advice. Q4 does not: the advice was to let the lawyer read the five lines first, and the owner chose to put them on the screen right away. §6 has each question with its answer and what follows from it. §7 says which decisions on record change.

**2026-12-27: drafted.** The owner asked for a review of the user experience on the day alpha.50 went live: *"Review the UX and propose improvements."* and *"Also take into account what is mentioned on the website and app, in relation to the privacy and other statements."* Later that day: *"Also make sure text do not have the default AI LLM pitfalls, but sound normal human."* The review read and opened the commit of `v0.2.0-alpha.51` (`bc8418d`) over the browser suite's own fixtures. Nothing of the live service or the test environment was opened. Its report is the owner's own file and is not in the repository. This plan carries what a builder needs from it.

**What this file is.** Written while `main` was frozen for the release of alpha.51. The owner tagged that release on 2026-12-27 and merged the plan the same night, as #2565. Each task of step A is built in a pull request of its own against `main`.

**The owner's four answers before the review began**, on 2026-12-27. Who the testers are: *"Family, not technical"*. Which journeys worry most: *"Connecting accounts"* and *"Switching over"*. Dutch or English: *"Both equally"*. Which provider people leave: *"A mix"*. These set the severities in §4.

**What is still open in T0.** Q11 comes when the owner has it and is not waited for. A row that names a question's answer is decided and not built. Every other row is a proposal. The standing rule is that a new or changed sentence is the owner's to read before it merges, in both languages (0176 §6, 0159 D2). Since the owner's word that night no sentence is put to the owner one by one. The pull request that builds a sentence lists it in both languages. It lists apart every sentence the owner wrote or chose that it changes, the old words beside the new. The owner's merge is the yes.

**What was proved, and how.** Every finding says SEEN (on the running screen), READ (in the source) or INFERRED. The site and the app were built from the commit. The browser suite ran unchanged while a picture was taken of every state it passes through: 950 states, 161 tests passed and 3 were skipped. One test failed in that run because the picture-taking moved the page, and it passes when run by itself. Helpers walked each journey in Dutch and English at 390 pixels, then at 320 and 1280, with text at 200% and with the keyboard alone. What a helper reported was checked on a screen or in the source before it went in. §10 says what could not be checked.

Markers: ✅ built and merged, ⏳ waits for the owner, 📋 proposed, or decided and not built, 🟡 partly done, or built and not merged.

| Task | What | Findings | Size | Whose | Status |
|---|---|---|---|---|---|
| T0 | The owner's answers to the questions of §6, a yes or a no to the order of §5, and the reading of the words | all | | the owner | 🟡 ten questions answered, the order approved, the style note agreed with one change, and the word to build given with four last answers, all on 2026-12-27. Open: Q11, not waited for |
| T1 | Step A. Finish and the minute after: what switching over means, buttons named for what they do, a failed check said, "it worked" said, the order of the steps made true | F19, F20, F21, F22, F23 (four sentences) | S to M | a builder, the words the owner's | 🟡 F19, F20 and F21 are built and merged on 2026-12-27 (#2568). F23's sentences and the place of a step page in the list are built and merged on 2026-12-28 (#2569). Two parts of F22 wait for the owner (§6): when sharing is carried across, and what *Bevestigd* says before anything was read back |
| T2 | Step A. A sign-in that Google ended: the sentence and the way back where *Mislukt* stands. A sign of life while it copies | F15, F16 | S to M | a builder, the chip's word the owner's | ✅ built and merged on 2026-12-28 (#2570): the chip *Wacht op u* in amber (Q2), the sentence with its way back on the card and the person's page, and when a copying line last moved. The mail and the digest still say *mislukt* for it (T22) |
| T3 | Step A. Before Start, what will not happen. On the Pause card, what paused means | F12, F18 (the sentence) | S | a builder, the words the owner's | ✅ built and merged on 2026-12-28 (#2571): the block above *Start* on both screens, the word on the page a start lands on, and the line under a paused migration. F18's rule, that a migration which copied before starts again at once, is T14's |
| T4 | Step A. App passwords said plainly, a notice where a member types a password, the words after a no at the provider | F8, F9 (the words) | S to M | a builder | ✅ built and merged on 2026-12-28 (#2572): the sentence and fold under a plain password box, the notice with the policy at each door, and the window's last page. After a no the page behind the window still says nothing: that is T11's |
| T5 | Step A. A relative's pages, the words: the ending's two sentences, the wrapped address, the ten minutes, the second day, what Ownpace does and does not do | F24 (words), F25, F26 (sentences) | S | a builder | ✅ built and merged on 2026-12-28 (#2573): a relative's first screen, the second day's link, the ten minutes and the page after the sign-in. One sentence is left out by the owner's answer of 2026-12-27: that no person reads the mail. The redirect and the form's two boxes are T15's |
| T6 | Step A. The yes at the gate, the closing screen, Billing during the Alpha | F5, F28, F29 | S to M | the owner's yes | ✅ built and merged on 2026-12-28: the gate's five lines (F5) and the closing form's sentences (F28) as #2574, Billing and Finish during the Alpha (F29) as #2575. Not built, and still open: the menu entry of F5, and the mail and the days in words of F28 |
| T7 | Step A. The page after *Send request*, the *Experimental* fold, and seven small ones | F4, F3 (the fold), a, b, f, g, j, k, l | S | a builder, three of them the owner's yes | ✅ built and merged on 2026-12-28 (#2576). Not built: *business* left out of the request during the Alpha, which is put to the owner. The link to *Known limitations* in the footer and the label on a destination are T23's and T24's |
| T8 | Step A. One word for one thing, and the Dutch and English that read as translated | F38 | S to M | the owner, the glossary | 🟡 in batches, each a pull request of its own. Merged on 2026-12-28: the choice that names the person (Q9), *verbinden* for an account and *de Alpha* in one spelling (#2577), *the old account* and *the new account* on every screen, with *the provider* for what acts there (Q10, #2578), *kopiëren* for what happens to mail and files on a member's screens (Q3, #2580), and the Dutch shapes (no opening *Kon*, no *zij* or *hun* for one person, the perfect, *nog niet aan de beurt*, #2582). Built on 2026-12-28 and not merged: the guides' own prose, which says the screens' words for the two places and the verb. One English word for *pakket* waits for the owner |
| T9 | Step A. A style note of one page, a guard that counts, and the first ten sentences | F39 | M | the owner's yes on the note | ✅ built and merged on 2026-12-27 (#2567): the note, the guard and the ten sentences. The guard does not yet read the server's sentences outside the mails. Such a file joins it in the change that first mends it (T10) |
| T10 | Step A. The sentences one by one, in batches: 80 Dutch and 83 English | §11 | M | a builder | 📋 proposed, after T9. A sentence the owner wrote or chose is changed too, and listed (the owner, 2026-12-27) |
| T11 | Step B. Connecting a Google account on a phone: the address typed once, the text said once, one sign-in where three are asked, boxes a phone can fill, the answer in view | F6, F7, F9 | M | a builder, one sign-in the owner's | ⏳ one sign-in is decided (Q1) and is the owner's own step on live. The rest 📋 proposed |
| T12 | Step B. Three traps on Accounts, and fifteen cards in an administrator's words | F10, F11 | S to M | a builder, the cards the owner's yes | 📋 proposed |
| T13 | Step B. *Start a migration* remembers: a reload, the phone's Back, and Google Docs on the last screen | F13, F14 | M | a builder | 📋 F14's default is decided (the owner, 2026-12-27: a format that can be edited, unless a person chooses otherwise). It changes a decision on record (§7), so it takes an amendment of ADR-0046. The rest proposed |
| T14 | Step B. Deletions and Failures: the safe answer cheap, the final one guarded. Continuing after a pause without a recount | F17, F18 (the rule) | M | a builder | 📋 F18's rule is decided (a migration that copied before starts again at once). The rest proposed |
| T15 | Step B. A relative's pages, the building: the ending as the person's own page, a name and a number on the link form, the password card and long addresses | F24, F26, F27 | M | a builder | 📋 F27's question is decided (the box keeps what was typed after *not reachable*). The rest proposed |
| T16 | Step B. When something goes wrong: a mail's link survives the sign-in, a migration's page says which cause. The report as a page a person can read and print | F32, F33, F23 | M | a builder | 🟡 F32 is built (2026-12-27): a page asked for while nobody was signed in is kept for that tab, the sign-in page says so, and the sign-in ends on that page, by either door. Held by `apps/web/src/a-page-asked-for-while-nobody-was-signed-in.unit.test.tsx` and by the browser suite's *a link opened where nobody is signed in*. F33 and the report are proposed |
| T17 | Step B. Keyboard and screen reader, seeing, and the statement that describes them | F35, F36, F37 | M | a builder, the statement the owner's | 🟡 the first rule of F35 is built (2026-12-27): what takes focus lands below the bar that stays at the top, in the app and on the site. Held by the browser suite's *going backwards with the keyboard, nothing takes focus under the bar* and by the site suite's case of the same name. The shared button, Finish's questions, the status line, the 5-second timer, F36 and F37 are proposed |
| T18 | Step B. Three gaps against the policy, the list before Start, and five small ones | F31, c, d, e, h, i, o | S each | a builder, the owner's yes where a text changes | 📋 proposed |
| T19 | Step B. The guides: a first screen for the person who connects one account | F40 | L | a builder, then the owner's reading (0148 T0) | 📋 proposed |
| T20 | Step B. Into the browser suite: Finish, the report, a person's report, the relative's ending, and links and addresses of a real shape | §8 | M | a builder | 📋 proposed |
| T21 | Step C. The bill that does not stop, and the two promises of terms §8 | F30, p, q | M to L | the owner | 📋 decided (Q5: the decision's rule. The pricing page stays on yearly, with no package drawn as chosen). Before the first paid month |
| T22 | Step C. The mails: subjects that say who and what, a link where one is wanted, three mails that are missing | F34 | M | the owner's yes | 📋 proposed |
| T23 | Step C. The site's copy: the address that stays, what to have ready, where the limitations are found | F1, F2, F3 (the footer link), m, n | S to M | the owner (0152 T0) | ⏳ waits for the owner's reading of the site |
| T24 | Pointers, built in their own plans: one link for the whole journey (0176 T4), the walk on two phones with a screen reader (0145 T10), the label on destination cards (0131 open question 5) | F24, F25, F3 | | their own plans | 📋 one link is brought forward (Q7), in 0176 T4. The other two are the owner's, in their plans |

## 1. Why, and how the review was done

**The reader the review took.** A family member who is not technical, on a phone, in Dutch or in English, who helps one or two relatives leave Google, Microsoft, iCloud, Dropbox, Box or another mail provider. That is who the owner said the testers are. The two journeys the owner worries about most, connecting accounts and switching over, were walked by the lead and weigh most in the severities.

**What it found, in one paragraph.** The product keeps its two promises on the screens: nothing is deleted at the old account, and the person decides when to switch. The care shows most where it is hardest: the link page for a relative, closing an organisation, the screens that stop something. What lets it down is the joins between those screens. The page that comes back from Google, the week after when Google ends the sign-in, the moment of switching over and the minute after it: there the screen speaks the system's language, or says nothing. Most of what follows is words and order.

**What was looked at.** Ten journeys: finding out on the site, getting in, accounts, starting a migration, while it runs, switching over, other people's links and pages, afterwards (Billing, closing, deleting, reporting a problem, the guides), when something goes wrong, and the mails. Beside them every statement a person is asked to trust: the privacy policy in both languages, the terms, the Alpha conditions, the processing agreement, the list of sub-processors, the known limitations, the accessibility statement, pricing, How it works, `SECURITY.md` and `docs/cryptography.md`. §3 holds each statement against the screen where a person meets it.

**How.** The site was built as live builds it for the Alpha, and the app in its Alpha stage. Both were opened in Chromium over the browser suite's fixture server, with every request to another host refused. Twelve helpers each took one slice: the statements, the site, each journey, the mails and refusals, accessibility, the plans and decisions on record, and the voice of the Dutch and of the English. A helper's report was treated as a claim. The lead checked each one on a screen or in the source before it went into a finding, and threw out what did not hold. One example: English text in the *What migrates* list on a Dutch screen turned out to be the suite's own stub.

**How to read a finding.** Severity: 4 people fail or are misled, 3 people struggle, 2 friction, 1 polish. Sure: SEEN on the running screen, READ in the source, INFERRED. Size: S, M or L by what it touches. Whose: a builder's, or the owner's yes (a legal text, a decision on record, a price, the glossary). A number in brackets, such as (17), is a finding: F17 in §4. A file and its line are those of the commit of `v0.2.0-alpha.51`. `strings/` is short for `apps/web/src/i18n/strings/`, `components/` and `pages/` are under `apps/web/src/`, and a file given by its name alone is found by that name. P1 to P12 are the review's pictures, which are with the report on the owner's private page and not in the repository.

**What it did not report**, because alpha.51 mends it or the owner parked it: a name with a dot that was refused, going back to an address once left, the export format on a Drive migration's page, the switch on Deletions for the owner alone, a folder name ending in a space, the sentence under one-click unsubscribe links in *who writes*, and the Dutch of thirteen sentences there.

## 2. What works and must be kept

- **The relative's link, step by step.** Who asks, a number to check, and *Nee, nog niet* as good an answer as yes. *"Geef die code aan niemand. Ook niet aan {who}."* Keep every word of *Wacht dan even* and *Dat mag*.
- **Stopping, for the person with a link.** A screen of its own, two answers of one size with *No* first, and afterwards what the provider answered. *"Stoppen mag."*
- **Closing an organisation.** Nothing chosen beforehand, the name typed only for "at once", one press to reopen, and a plain list of what an erasure never touches.
- **The password card on a link.** Where the password goes, who cannot see it and who technically can, and how many tries are left, all before the box.
- **The yes for "who writes".** A button and not a tick, the same 90 days as the policy, and deleting the list takes the yes back.
- **Money.** *Order with obligation to pay* at every yes, with the request to begin beside it. The data ceiling card has two equal buttons and says when the dearer way pays back.
- **Refusals.** The reason first, in the reader's language, a reference for a fault of Ownpace's, and the form keeps what was typed.
- **Honesty about limits.** The *Experimental* label, the page of known limitations, *"Google beschrijft het ruimer dan wat Ownpace doet."*
- **Phones.** Nothing scrolls sideways at 390 on any screen the review opened. A new step starts at its top with focus on its heading. The accessibility checker finds nothing serious on 242 states in both languages.
- **The texts agree where it counts.** The Dutch privacy policy mirrors the English number for number, and every period that stands on a screen is the policy's.
- **No tracker, nothing loaded from elsewhere, one cookie.** Links are kept out of the app's logs.
- **Deceptive patterns.** The review looked for pre-ticked boxes, a hidden no, urgency, shaming, late costs, a way in without a way out, on every money and consent screen. None was found that was meant. Four things could be read as one and each has a finding: deleting all in one press while keeping takes one per row (17), money words on the safe choice only (29), a bill that does not stop after the Alpha (30), and the yearly price shown first on the pricing page (small findings).

## 3. The statements, held against the screens

Short on purpose. "None" means the screen says what the text says, at the moment it matters. The first column gives each statement as its own text says it to a customer, shortened.

| # | The statement | Where a person meets it | The gap |
|---|---|---|---|
| 1 | Nothing is deleted at your old account (home, terms §2) | Beside the Google button, on a relative's first screen, after closing | None. But it is silent at the two moments of doubt: before Start (12) and on Finish (19) |
| 2 | Nothing is deleted at the new place without your own press (terms §2) | Deletions: two presses, the count named | None in substance. The page's order works against it (17) |
| 3 | You choose when you switch (home, How it works) | Finish, two presses | The word "switch" is on no button (19) |
| 4 | A check before the switch (How it works. The architecture calls it a "mandatory gate") | The Check page, Finish step 1 | A data type can be stopped with a failed or missing check (20) |
| 5 | What cannot be migrated is reported, item by item (terms §2) | Failures, and *Does not migrate* before Start | Six things the limitations page names are not in the app's own list (small findings) |
| 6 | A Gmail or Outlook address stays with that provider (How it works) | *Start a migration*, the step *Your new address* | Not on the home page, the Leaving pages or known limitations (1) |
| 7 | *Experimental* means built, not yet run against a real account (Alpha §7) | The fold beside the label: "needs more testing" | Says less than the text. Untried destinations carry no label (3) |
| 8 | Nothing is charged during the Alpha (Alpha §3) | Site, request form, Billing | Billing shows a tier with a price right under it, and Finish speaks of billing (29) |
| 9 | The Alpha lasts a few weeks. A reset or the end is mailed 7 days ahead. If you do not accept new conditions, your data is erased 7 days later (Alpha §1, §5, §11) | The conditions and the guide | On no screen and in no mail (5) |
| 10 | No backups during the Alpha, apart from one copy before an update, kept at most 7 days (Alpha §6, privacy §9) | The access mail, and the sentence after closing | Not on the screen that asks for the yes (5). The guide names a second copy, before a key change, that the two texts do not |
| 11 | Private individuals only (Alpha §1) | Nowhere | The request form asks for an organisation and offers "for a business" (small findings) |
| 12 | Invite nobody during the Alpha (Alpha §8) | Nowhere | The invite form on Team is silent (31) |
| 13 | We record which version you accepted, in which language, and when (terms §1, Alpha §2) | The acceptance screen says so | Afterwards nobody can see it, and the terms and the policy are in no menu (5) |
| 14 | A declined request is deleted after 30 days. A granted one is erased with the account (privacy §9) | Under the request form, the same 30 days | Shown under the button in small grey print. Ownpace's own mailbox keeps the request longer than "erased with it" says (small findings) |
| 15 | The app remembers "your language and a few choices" in the browser (privacy §5) | Nowhere | It also keeps the person's name, address and role until they sign out (31) |
| 16 | A password is stored encrypted. Whoever runs the server could technically read it (privacy §4.1, §4.5) | On a relative's password card | Not where the customer types their own password (8) |
| 17 | We keep a person's name and address "until you delete that person" (privacy §4.6, §9) | Nowhere | No screen can delete a person (31) |
| 18 | They can withdraw access at any time, on their progress page (privacy §4.6) | *Stop copying*, two presses | That page's address is shown once, and the sender can switch the page off (25) |
| 19 | When you close, your data is erased at once or after 7, 30 or 90 days (privacy §9, Alpha §10) | Team, *Close this organisation*: the same four choices | "What we keep is erased" is rounder than §9, which keeps six things longer (28) |
| 20 | Privacy §7 is the complete list of who handles data. Our mail runs through Switzerland | No screen names a party the list lacks | The home page says "European, all the way down" |
| 21 | The carrier keeps a 7-day log that includes the secret part of a link (privacy §7) | The policy only | Not on the link pages. Low, named so the owner knows |
| 22 | *Who writes*: only after a yes per mailbox, kept at most 90 days (privacy §4.7) | Five lines, then *Yes, make the list*, the same 90 days | None. A model for the others |
| 23 | Reports are kept until solved and 6 months more (privacy §9). "We promise no speed" (Alpha §4) | "Why we keep your report, and for how long: Privacy policy" | The number is a link away. The Dutch form promises "zo snel mogelijk" |
| 24 | Cancel whenever. Finishing lowers your bill (pricing, terms §8) | Nowhere | No cancel on Billing, and as coded the bill does not fall (30). After the Alpha |
| 25 | We ask you now and then whether to go on. No billing past twelve months without your yes (terms §8) | Nowhere | No screen, mail or record found (30). After the Alpha |
| 26 | You can withdraw within 14 days with the app's own button (terms §7) | Billing: *Withdraw from contract here* | About four and a half phone screens down, under the invoice form (small findings) |
| 27 | Prices include VAT (terms §6, pricing) | The site | Not said at the order button (small findings) |
| 28 | We aim for WCAG 2.2 AA. "We know of no problem that we have not fixed yet" (accessibility statement) | The statement, linked in the menu | Seven kinds of gap found (35, 36). The page says both "not yet in full" and "no known problem" (37) |
| 29 | On link pages sentences are 18 pixels, nothing is under 16, a main button is 60 high (accessibility statement) | True on a person's link | Not on a migration's own grant link (37) |
| 30 | In the Alpha, Google ends a connection after about seven days (Alpha §9, the guide) | The mail. "Asks again about once a week" on a link page | On Migrations it reads "Failed", with no reason (15) |

## 4. The findings, by journey

### Finding out: the public site

#### F1. A Gmail or Outlook address does not come along, and only one page says so

Severity 3 · SEEN in the built pages · M · the owner's yes · task T23
- **Where:** home, *Leaving Google*, *Leaving Microsoft 365*, known limitations, the Alpha guide. Both languages.
- **What a person meets:** *Leaving Google* says "Email: Moves". The text "@gmail" is on one page of the whole site, *How it works*, on the fourth phone screen of five: *"An address that belongs to your old provider, such as one ending in @gmail.com or @outlook.com, stays with them"* (`site/pages/en/how-it-works.md:61-66`).
- **Why it matters:** for somebody leaving Gmail this is the biggest consequence of the move. They learn it after asking for access, in *Start a migration*.
- **Proposal:** a row on the two Leaving pages and a card on the home page.
  - EN: "Your address. An address that ends in @gmail.com belongs to Google and stays there. At your new provider you get a new address. Mail to the old address is still copied until you switch."
  - NL: "Uw adres. Een adres dat eindigt op @gmail.com is van Google en blijft daar. Bij uw nieuwe aanbieder krijgt u een nieuw adres. Mail naar het oude adres wordt nog gekopieerd tot u overstapt."
- **Touches:** How it works, known limitations.
- **Test:** `site/site.unit.test.ts` holds the sentence on the home page and on each mail Leaving page, in both languages.

#### F2. No page says what to have ready, or what happens after "Request access"

Severity 3 · SEEN · M · the owner's yes · task T23
- **What a person meets:** the drawing shows one "new home" that holds mail, calendar, contacts, tasks, files and photos. None of the four providers the page names takes all of them (`site/destinations.mjs:29-55`). That the new account is one the person opens and pays for stands on the sixth phone screen of the home page (`site/copy.mjs:166-167`). That a Google address must be mailed to the owner first stands on the last screen of known limitations. The request button says nothing of who answers, or when.
- **Why it matters:** the helper of a family starts on a phone and is stopped by an account nobody told them to open.
- **Proposal:** on each Leaving page, under the first paragraph, *Have this ready* / *Leg dit klaar*.
  - EN: "An account at your new provider. You open it yourself and you pay that provider. For mail and files together that is often two accounts. During the Alpha: mail us your Google address first, and wait for our answer."
  - NL: "Een account bij uw nieuwe aanbieder. Dat opent u zelf, en u betaalt die aanbieder. Voor mail en bestanden samen zijn dat vaak twee accounts. Tijdens de Alpha: mail ons eerst uw Google-adres en wacht op ons antwoord."
  - Under the request button. EN: "A person reads every request. The answer comes by email and can take a few days." NL: "Een mens leest elke aanvraag. Het antwoord komt per e-mail en kan een paar dagen duren."
- **Touches:** pricing, How it works step 2.
- **Test:** site unit test: each Leaving page has the block, and the Alpha's line only in an Alpha build.

#### F3. What Ownpace cannot do is hard to find, and "Experimental" says less than the conditions

Severity 3 · SEEN and READ · S for links and words, M for labels on destinations · the owner's yes · tasks T7, T23, T24
- **What a person meets:** *Known limitations* is linked from one sentence on the ninth phone screen of the home page, and from the guide. It is not in the footer, the menu or the Leaving pages (counted in the built pages). In the app, the fold beside *Experimental* says *"Built, but needs more testing against a real account of this kind"* (`apps/web/src/i18n/strings/app.ts:53-54`), in Dutch *"Gebouwd, maar moet nog meer vlieguren maken qua tests"* (`:196-197`). The conditions a tester accepted say *"built, but not yet run against a real account of that kind"* (`site/legal/alpha.md:336-337`). Infomaniak for all four kinds and Cirrux for mail and tasks are "not tried yet" on the limitations page (`site/limitations.mjs:74-95`) and carry no label where a person picks them.
- **Why it matters:** "needs more testing" reads as tested somewhat. And where the mail lands weighs as much as where it comes from.
- **Proposal:** *Known limitations* in the footer of every page. The fold:
  - EN: "Built, but not yet used with a real account of this kind. Keep your old account and check what arrives."
  - NL: "Gebouwd, maar nog niet gebruikt met een echt account van deze soort. Houd uw oude account aan en controleer wat er aankomt."
  - The same label on a destination that has not met a real account.
- **Touches:** Alpha §7. Plan 0131, open question 5 (still open).
- **Test:** `scripts/a-limitation-the-tester-can-read.unit.test.ts` extended to destinations. A unit test holds the fold's sentence to the conditions in both languages.
- **The fold's sentence is built on 2026-12-28 (T7). The footer link and the label on a destination are not (T23, T24).** *"Built, but not yet used with a real account of this kind. Keep your old account and check what arrives."* / *"Gebouwd, maar nog niet gebruikt met een echt account van deze soort. Houd uw oude account aan en controleer wat er aankomt."* The site's Leaving pages say the same sentence, and a guard that was there already keeps the two alike. `a-card-that-says-it-is-unproven.unit.test.tsx` reads the conditions in both languages. The Dutch is their own clause. The English says *used with* where they say *run against*, which is the same claim in a plainer verb.

### Getting in

#### F4. After "Send request" the page says thanks, and nothing a waiting person needs

Severity 3 · SEEN (P9) · S · a builder's. "A few days" is a promise, so the owner's · task T7
- **What a person meets:** *"Dank u — wij hebben uw aanvraag ontvangen."* and *"U hoort per e-mail van ons."* Then the welcome note *"Welkom bij de Alpha!"* (`strings/sign-in.ts:381-382`, `pages/RequestAccess.tsx:203-227`). The address is not shown back, so a typing mistake means silence for ever. A reload shows the empty form again. A screen reader is told nothing.
- **Why it matters:** the address is the only way back to this person. And the welcome right under "we have your request" reads as "I am in".
- **Proposal:**
  - EN: "We send our answer to {email}. Is that address wrong? Send the form again. A person reads every request, so it can take a few days. If the answer is yes, the mail has a link to make your account."
  - NL: "Wij sturen ons antwoord naar {email}. Klopt dat adres niet? Verstuur het formulier dan opnieuw. Een mens leest elke aanvraag, dus het kan een paar dagen duren. Is het antwoord ja, dan staat in de mail een link om uw account aan te maken."
  - The heading takes focus and the block is announced. The welcome note leaves this one state. That touches the owner's "Welcome only" of 2026-10-04, for the sent state alone.
- **Test:** `RequestAccess.unit.test.tsx`. Browser suite: send, read the address back, reload, still there.
- **Built on 2026-12-28 (T7), with one difference that matters: the address is shown back before the press, and not after it.** A case on record keeps the thank-you page from repeating an address (`RequestAccess.unit.test.tsx`, *"does NOT say whether the address was already known"*). And a typing mistake is better caught while it can still be mended. So above the button, once an address is typed: *"Ons antwoord gaat naar {email}. Controleer of dat klopt."*, as the code door does it. After the press the page says: *"Wij sturen ons antwoord naar het adres dat u invulde."*, then *"Een mens leest elke aanvraag, dus het kan een paar dagen duren. Is het antwoord ja, dan staat in de mail een link om uw account aan te maken."*, then *"Klopte het adres niet?"* with the button *Verstuur het formulier opnieuw*, which opens the form with what was typed still in it. That it was sent is kept with the address in the browser's history, so a reload still says so, and no address is kept for it. The heading takes the focus and the sentences are a status. **The welcome leaves this one state**, as proposed. During the Alpha one line stays in its place, with the two links the note had: *"Om te lezen terwijl u wacht:"*. **"A few days" is new and is the owner's to weigh:** nothing else promises a speed.

#### F5. The yes to three texts shows none of the Alpha's facts, its end least of all

Severity 3 · SEEN (P8) · M · the owner's yes · task T6
- **What a person meets:** *"Voordat u begint. Lees deze teksten."*, three links, a filled *Allemaal aanvaarden* and a plain *Nu niet, afmelden* (`strings/sign-in.ts:321-334`). Together the three texts are about 13,400 Dutch words. Not on the screen: no backups, keep the old account, the Alpha lasts a few weeks, its end comes by mail 7 days ahead, and what happens to a person who then does not accept the new conditions (`site/legal/alpha.md:253`, `:312`, `:396-397`). The mail that lets a person in has three of these facts and not the end (`packages/shared/src/notifications.ts:1542-1546`). After the yes, the policy and the terms are in no menu, and nobody can see what they accepted.
- **Why it matters:** people press the filled button. The one deadline in a product that says "no deadline" sits inside a text nobody reads at a gate, and the notice of it goes to the mailbox they are leaving.
- **Proposal:** above the links, *In short* / *In het kort*.
  - EN: "Free: nothing is charged. We make no backups of our own records, so keep your old account until you have checked what arrived. The Alpha lasts a few weeks. We mail you at least 7 days before it ends or starts over. After the Alpha there are new conditions. If you do not accept them, we close your account and erase what we keep 7 days later. What was copied to your new provider stays there."
  - NL: "Gratis: er wordt niets in rekening gebracht. Wij maken geen back-ups van onze eigen gegevens. Houd uw oude account dus aan tot u hebt gecontroleerd wat er is aangekomen. De Alpha duurt een paar weken. Wij mailen u minstens 7 dagen voordat de Alpha eindigt of opnieuw begint. Na de Alpha gelden nieuwe voorwaarden. Aanvaardt u die niet, dan sluiten wij uw account en wissen wij 7 dagen later wat wij bewaren. Wat naar uw nieuwe aanbieder is gekopieerd, blijft daar staan."
  - Under the buttons. EN: "Not now signs you out. Nothing is recorded, and we ask again next time." NL: "Met Nu niet wordt u afgemeld. Er wordt niets vastgelegd en wij vragen het de volgende keer opnieuw."
  - In the menu: *Privacy and conditions* / *Privacy en voorwaarden*, with "You accepted version 1.0 on {date}".
- **Touches:** Alpha §1, §5, §6, §11. Plan 0131 T4 (decided, not built). The welcome note stays as the owner decided it.
- **Test:** `an-alpha-said-out-loud.unit.test.tsx` holds each line to the conditions' own numbers. The browser suite's acceptance state reads them in both languages.
- **The five lines and the line under the buttons are built on 2026-12-28 (T6), with three differences. The menu entry is not built.** (1) **Five lines of a list, and no colon.** The proposal was one paragraph that began *"Free: nothing is charged."* The style note keeps a colon from joining two thoughts, and five facts read better as five lines. So the first line is *"It is free. Nothing is charged."* / *"Het is gratis. Er wordt niets in rekening gebracht."*, and the others are the proposal's words. (2) **The server's list of texts decides, not the bundle's setting.** The lines show where the Alpha's conditions are among the texts asked for. The test stack's bundle is built without the Alpha's setting, and its API asks for those conditions all the same. (3) **A test file of its own**, `pages/the-alphas-facts-at-the-gate.unit.test.tsx`: it reads `site/legal/alpha.md` and `alpha.nl.md`, and each line stands beside the conditions' sentence it sums up, so a number that changes there fails here. **Not built: the menu entry.** *"You accepted version 1.0 on {date}"* needs the day of the yes, and `GET /api/me` sends each text's version and whether it was accepted, not when. The table has the time (`legal_acceptance.accepted_at`). So it is a change to that answer first, and then a place in the menu, in a pull request of its own.

### Accounts (the owner's first worry)

#### F6. A Gmail user signs in at Google three times and types the same address three times

Severity 3 · SEEN, the lead's own walk (P1) · S for the address, the owner's decision for one sign-in · task T11
- **Where:** *Start a migration*, step 4, *Uw accounts verbinden*. Dutch and English, 390. This is the build as it stands when the stack does not declare Google's restricted scopes. The review could not see what live declares.
- **What a person meets:** *"Google vraagt op deze dienst apart om e-mail en bestanden, dus dit zijn 3 aanmeldingen."* Three cards follow (Google-account, Gmail, Google Drive). Each has its own *Gebruikersnaam \**, its own *Verbinden met Google*, the same four paragraphs, two folds, the question about a company account and two links. The lead typed the address in the first box and the other two stayed empty. For Google alone the screen is 3,226 pixels and 470 words. With Microsoft, Apple and another mail provider beside it: 5,016 pixels.
- **Why it matters:** each sign-in is Google's warning screen once more, at the step the owner worries about most. People tire and stop at the second card. Asking for the same thing three times is also WCAG 2.2's new criterion 3.3.7.
- **Proposal:** (a) Carry the address from the first Google card to the next two, with *Same address as above* ticked. (b) Say the shared text once above the three cards, and in each card only what differs. (c) The owner's decision: plan 0140 records that test users can grant the restricted scopes while Google stays in Testing, and that with `GOOGLE_ACCOUNT_SCOPE_CLASS=restricted` a Google account asks once. If live can run that way during the Alpha, three warnings become one.
  - Line above the cards. EN: "You sign in at Google three times: for calendar and contacts, for mail, and for files. It is the same account each time." NL: "U meldt zich drie keer aan bij Google: voor agenda en contacten, voor e-mail en voor bestanden. Het is steeds hetzelfde account."
- **Test:** browser suite: type the address in the first card and the other two hold it. A limit on the words of this screen.

#### F7. The account form fights the phone: small boxes, no keyboard hints, passwords marked as new

Severity 3 · SEEN for the attributes, INFERRED for what a phone then does · M · a builder's · task T11
- **What a person meets:** every box is 14 pixels (`apps/web/src/index.css:235`), so an iPhone zooms in when a box takes focus and stays zoomed. An address and a server name go into plain text boxes, which start with a capital and correct words. Password boxes are marked `autocomplete="new-password"` (`packages/shared/src/credential-fields.ts:303`), which invites a phone to make up a password. That also holds on a relative's own password card (`components/GrantPasswordCard.tsx:164`), where a wrong try costs one of five. There is no way to show what was typed. The red star is the only sign that a box is required. The example in the box is *someone@example.com* on the Dutch screen too.
- **Why it matters:** this is where a person types the two things that must be exactly right, on the device most testers use.
- **Proposal:** boxes of 16 pixels on a phone. An e-mail keyboard for addresses, no capitals, no autocorrect. `autocomplete="off"` for every secret. A *Show* / *Toon* button. The Dutch example *naam@voorbeeld.nl*. One component serves both doors.
- **Touches:** the accessibility statement. Plans 0037 T3 and 0174 chose `new-password` so the browser would not fill the member's own login. Look again because here the password already exists somewhere else.
- **Test:** a unit test on the field table. The phone cases ask every box for 16 pixels and for no `new-password`. One try on a real iPhone before it ships.

#### F8. App passwords: the card does not ask for one, the refusal does not explain, and nothing says what happens to a typed password

Severity 3 · SEEN and READ · S · a builder's · task T4
- **What a person meets:** *Wachtwoord \** with nothing under it on the cards for another mail provider, Soverin, Nextcloud and the plain servers (`strings/connect.ts:1107-1109`). A normal password comes back as *"De server accepteerde deze inloggegevens niet. Controleer ze en test opnieuw."* Apple's card does this right. And where the customer types a password there is no line about what becomes of it and no link to the policy. A relative's card has the full notice (`strings/grant.ts:257-258`). The notice lines are drawn only beside the Google, Microsoft and Dropbox buttons (`components/ProviderConsent.tsx:603`).
- **Why it matters:** a frightened person checks the password, types the same one again and is refused again.
- **Proposal:**
  - Under the password box. EN: "Many providers want an app password here, not your normal password." NL: "Veel aanbieders vragen hier een app-wachtwoord, niet uw gewone wachtwoord."
  - In its *Why?* fold. EN: "An app password is a separate password that you make for one app, in your provider's security settings. You can delete it there whenever you like. Your own password stays as it is." NL: "Een app-wachtwoord is een apart wachtwoord dat u voor één app maakt, in de beveiligingsinstellingen van uw aanbieder. U kunt het daar altijd weer verwijderen. Uw eigen wachtwoord blijft zoals het is."
  - What happens to it. EN: "We store it encrypted and no screen shows it again. Whoever runs Ownpace's server could technically read it. Delete the account under Accounts and our copy is gone." NL: "Wij bewaren het versleuteld en geen scherm toont het nog. Wie de server van Ownpace beheert, kan het technisch gezien lezen. Verwijdert u het account onder Accounts, dan is onze kopie weg."
- **Touches:** privacy §4.1, §4.5, §9.
- **Test:** `a-notice-where-data-is-collected.unit.test.tsx` gains a password card for each door. A unit test for the refusal's third sentence.
- **Built on 2026-12-28, with four differences.** (1) **The sentence says *the* normal password and *the* provider,** since a member often types a relative's: *"Many providers want an app password here, not the normal password."* / *"Veel aanbieders vragen hier een app-wachtwoord, niet het gewone wachtwoord."* Its fold: *"An app password is a separate password that you make for one app, in the security settings at the provider. You can delete it there whenever you like. The account's own password stays as it is."* / *"Een app-wachtwoord is een apart wachtwoord dat u voor één app maakt, in de beveiligingsinstellingen bij de aanbieder. U kunt het daar altijd weer verwijderen. Het eigen wachtwoord van het account blijft zoals het is."* On the cards for another mail provider, the three DAV servers, Soverin, Nextcloud and the plain JMAP and IMAP destinations. Apple, Cirrux and Infomaniak keep their own sentence. (2) **Not on a relative's own password card.** That card reads the same table of boxes, and says this in a line of its own, in words the owner read for that page. So the member's sentence is left off it. (3) **The refusal itself is unchanged.** *"The server did not accept these sign-in details. Check them and test again."* names no password, by a rule of 2026-12-23: a token is refused with the same mark. The third sentence stands under it, on the form, and only on a card with a plain password box: *"Was this the account's normal password? Then make an app password at the provider and type that one."* / *"Was dit het gewone wachtwoord van het account? Maak dan bij de aanbieder een app-wachtwoord en typ dat."* (4) **The notice stands in *Replace credentials* too,** where a member types a new password. Its words as proposed, with *we*: *"We store it encrypted, and no screen shows it again. Whoever runs Ownpace's server could technically read it. Delete the account under Accounts and our copy is gone."* / *"Wij bewaren het versleuteld, en geen scherm toont het nog. Wie de server van Ownpace beheert, kan het technisch gezien lezen. Verwijdert u het account onder Accounts, dan is onze kopie weg."* A test holds each sentence to the policy's own: encrypted at rest (§4.1), the person who runs the machine (§4.5), gone with the account (§9). Not on an appliance, whose owner runs the server it speaks of.

#### F9. After the provider's window the answer is off the screen. After a no there is none

Severity 3 · SEEN (a helper's walk, the picture looked at by the lead) · M · a builder's · tasks T4, T11
- **Where:** Accounts, *Add an account*, a Google, Microsoft or Dropbox card, on a phone.
- **What a person meets:** back from Google the phone shows the screen it showed before. *"Toestemming ontvangen — de verbinding wordt opgeslagen en getest."* stands 300 pixels under the button and the result 470 pixels under it. After a no at Google, or a closed window, the page says nothing at all. The window's own last page says *"…het opnieuw proberen vanuit de wizard"* (`apps/api/src/routes/migrations/google-consent.ts:739-743`). No screen has been called a wizard since plan 0153 retired it.
- **Why it matters:** "did it work?" is the question of this step, and the answer is out of sight.
- **Proposal:** the result directly under the button, brought into view when it lands.
  - After a no or a closed window. EN: "The sign-in at {provider} was not finished. Nothing was saved. Press {button} to try again." NL: "De aanmelding bij {provider} is niet afgerond. Er is niets opgeslagen. Druk op {button} om het opnieuw te proberen."
  - The window's last page. EN: "Signed in. You can close this window. Ownpace carries on in the tab you came from." NL: "Aangemeld. U kunt dit venster sluiten. Ownpace gaat verder in het tabblad waar u vandaan kwam."
- **Test:** a browser case beside *two windows of one provider*: after *Allow* the result lies inside the phone's window, and after *Cancel* the page has one alert.
- **The words are built on 2026-12-28 (T4). The page's own answer after a no is not (T11).** The window's last page: *Signed in* / *Aangemeld*, and *"You can close this window. Ownpace carries on in the tab you came from."* / *"U kunt dit venster sluiten. Ownpace gaat verder in het tabblad waar u vandaan kwam."* After a no: *The sign-in was not finished* / *De aanmelding is niet afgerond*, the provider's reason, and *"Nothing was saved. You can close this window. To try again, press Connect with Google in the tab you came from."* / *"Er is niets opgeslagen. U kunt dit venster sluiten. Druk in het tabblad waar u vandaan kwam op Verbinden met Google om het opnieuw te proberen."* No page says *wizard* any more. **Not after a sign-in nobody is waiting for.** The callback answers one sentence for a state that is forged, too old or used already. Somebody who refreshes the page after *it worked* lands there, and their sign-in was stored, so *nothing was saved* would be false. That page says *This sign-in can no longer be finished here* / *Deze aanmelding kan hier niet meer worden afgerond* and *"If you already saw that it worked, it did, and nothing more is needed. If you did not, nothing was saved. Go back to where you started and begin again."* / *"Zag u al dat het gelukt was? Dan is het gelukt, en hoeft u niets meer te doen. Zo niet, dan is er niets opgeslagen. Ga terug naar waar u begon en begin opnieuw."* It names no button, since a relative on a link has none of that name. This is F24's page for a spent state, in words that hold for the member too. The page behind the window says *"Signed in. The account is being saved and tested."* / *"Aangemeld. Het account wordt opgeslagen en getest."* where it said *"Consent received — saving and testing this connection."* **One thing was built and taken back.** Telling the page behind the window of every no, through the script that hands a token back, put a script on a refusal's page. `google-consent.unit.test.ts` holds such a page to none, and to a policy that permits none. So after a no, or a closed window, the page behind still says nothing. T11 builds that from the page's own side: it can see that its window closed without an answer.

#### F10. Three traps on the Accounts page

Severity 3 · SEEN (helper) and READ (the lead) · S each · a builder's · task T12
- A refused test saves the account anyway and turns the button into a greyed *Toegevoegd* (`components/AccountForm.tsx:351-353`). The sentence says "test opnieuw" and nothing on the screen can. Keep the button alive as *Test again* / *Opnieuw testen*, and say first: "Saved, but the sign-in does not work yet." / "Opgeslagen, maar de aanmelding werkt nog niet."
- *Instelstappen* opens in the same tab and throws away the form, the pasted password included (`AccountForm.tsx:729-733`). In *Start a migration* it opens a new tab. Do the same here.
- *Verwijderen* on a saved account acts at once, 8 pixels from *Testen* (`pages/Connections.tsx:360-372`). Ask first, with two answers of one size. EN: "Delete {name}? The saved sign-in is deleted here, and its access at the provider is withdrawn where that is possible." NL: "{name} verwijderen? De opgeslagen aanmelding wordt hier verwijderd, en de toegang bij de aanbieder wordt ingetrokken waar dat kan."
- **Why it matters:** this page holds the sign-ins the helper collected from the whole family. One slip costs a consent somebody else has to give again.
- **Touches:** that a test saves the account is the owner's decision of August (plan 0068) and stays. Only the button and the sentence change.
- **Test:** `Connections.unit.test.tsx` for each. The browser suite's Dutch phone case: refused, corrected, connected, one row in the list.

#### F11. "Add an account" offers fifteen cards in an administrator's words

Severity 2 · SEEN, the lead's own look (P11) · M · the owner's yes · task T12
- **What a person meets:** *"Bron of bestemming?"*, then *Microsoft 365-account*, *Via IMAP*, *Via de Graph-API*, five Google cards, *Dropbox (alleen-lezen OAuth-app)*, *Box (alleen-lezen platform-app)*, and under *"Elke server, via protocol"*: IMAP, CalDAV, CardDAV, WebDAV. The list is 3,010 pixels on a phone. The card for another mail provider is *IMAP* here and *Een andere mailaanbieder* in *Start a migration*.
- **Why it matters:** a person looks for their provider and meets techniques.
- **Proposal:** the seven cards a family needs first, and the rest under *More ways to connect* / *Meer manieren om te verbinden*. The question. EN: "Is this the account you are leaving, or the one you are moving to?" NL: "Is dit het account waar u weggaat, of het account waar u naartoe gaat?"
- **Touches:** plan 0107's two groups. Look again because the groups sort by technique.
- **Test:** `front-door-cards.unit.test.ts` for the order and the fold.

### Starting a move

#### F12. Before Start, the screen says what it holds a person to and nothing of what it promises

Severity 3 · SEEN (read on the running screen) · S · the owner's yes on the words · task T3
- **Where:** the last screen of *Start a migration*, and *Review and start* on a migration.
- **What a person meets:** the counts, *Hoe lang*, three *Limieten*, then *Starten*. Not said anywhere on it: nothing is deleted or changed at the old provider, mail keeps arriving there, the page need not stay open, a pause is possible. After *Starten* the member lands on the person's page without a word.
- **Why it matters:** at this button the question is "what can go wrong, and can I undo it".
- **Proposal:** above the buttons, *What happens when you start* / *Wat er gebeurt als u start*.
  - EN: "Ownpace copies what is listed above to the new account. It starts within a few minutes and you can close this page. Your old provider stays as it is. Nothing is deleted there and your mail keeps arriving. People who mail you notice nothing until you switch over yourself. You can pause whenever you like."
  - NL: "Ownpace kopieert wat hierboven staat naar het nieuwe account. Dat begint binnen een paar minuten en u kunt deze pagina sluiten. Bij uw oude aanbieder blijft alles zoals het is. Er wordt daar niets verwijderd en uw mail blijft er gewoon binnenkomen. Wie u mailt, merkt niets tot u zelf overstapt. U kunt altijd pauzeren."
  - After Start, announced. EN: "Started. Copying begins within a few minutes. This page keeps itself up to date." NL: "Gestart. Het kopiëren begint binnen een paar minuten. Deze pagina werkt zichzelf bij."
- **Touches:** How it works. Each sentence is a promise and must hold for every source.
- **Test:** the suite's flow test reads the block on the last screen. `what-the-app-says.unit.test.tsx` holds it to the site's own words.
- **Built on 2026-12-28, with four differences.** (1) **The block gives no time.** *"It starts within a few minutes"* does not hold for a migration that waits for its person's link, which begins when they connect, and the screen says that beside it. The time is on the page a start lands on, where something did start: *"Started. Copying begins by itself, usually within a few minutes. This page keeps itself up to date."* / *"Gestart. Het kopiëren begint vanzelf, meestal binnen een paar minuten. Deze pagina werkt zichzelf bij."* *Usually*, because a pass can still wait its turn. (2) **The sentence about mail stands only where mail is copied.** Said of a Dropbox folder it would be true and mean nothing. It reads *"New mail keeps arriving there. Whoever writes to that address notices nothing until you switch over yourself."* / *"Nieuwe mail blijft daar binnenkomen. Wie naar dat adres schrijft, merkt niets tot u zelf overstapt."* It speaks of who writes to that address, and not of *who mails you*, because a member often starts a relative's migration. (3) **The old account is said as the Finish page says it:** *"Nothing is deleted in the old account, and it keeps working until you close it yourself."* / *"In het oude account wordt niets verwijderd, en het blijft werken tot u het zelf opzegt."* One promise, the same words before the first press and before the last. *Account* and not *provider*, by Q10. (4) **Not where only exports were set up.** That screen ends in *Done* and starts nothing. The whole block: *"Ownpace copies what is listed above to the new account. You can close this page. The copying carries on."* / *"Ownpace kopieert wat hierboven staat naar het nieuwe account. U kunt deze pagina sluiten. Het kopiëren gaat gewoon door."*, then the old account, the mail, and *"You can pause whenever you like."* / *"U kunt altijd pauzeren."* The word after a start is handed over with the navigation and taken out of the address once read, so a page reloaded later does not say *Started* again. `what-the-app-says.unit.test.tsx` was not needed: the block quotes no sentence of the site.

#### F13. Start a migration forgets everything on a reload or the phone's Back

Severity 3 · SEEN (helper) and READ (the lead) · M · a builder's · task T13
- **What a person meets:** the step and every answer live in the page's memory (`pages/StartMigration.tsx:453-493`). A reload on screen 3 shows step 1 again. The phone's own Back goes to Migrations without a question. After *Klaarzetten* there is no way back, so the screen called *Check* cannot be corrected from.
- **Why it matters:** on a phone the system's Back is the way back, and here it throws away up to five screens.
- **Proposal:** each screen an entry in the browser's history. Answers, never a password, kept for the tab. Until Back works after *Set up*, say it. EN: "After this you cannot come back to these screens. You can still change the kinds of data later, on the migration's page." NL: "Hierna kunt u niet meer terug naar deze schermen. De soorten gegevens kunt u later nog aanpassen, op de pagina van de migratie."
- **Touches:** plan 0068 decided for the old wizard that what is not a secret survives, and a secret never does. Its last open row says the wizard still loses everything. This asks the same of the flow that replaced it.
- **Test:** browser suite: a reload on screen 3 stays on screen 3, and `goBack` goes to screen 2.

#### F14. Google Docs, Sheets and Slides stay behind unless the person finds four boxes, and the last screen cannot change it

Severity 3 · SEEN (step 3 by the lead, the last screen by a helper) · M · the owner's yes for the default · task T13
- **What a person meets:** on step 3, under *Bestanden*, four boxes that each say *Laten staan, en elk bestand melden*, and the sentence *"Hiervan is geen bestand te migreren, alleen een weergave van Google."* The last screen then says *"412 Google Documenten … worden niet gemigreerd met dit exportformaat. Kies er een die wel zou passen, of laat ze achter."* It has nothing to choose with, and no Back.
- **Why it matters:** the owner's rule for the kinds of data is "tick all". Inside *Files* the default does the opposite for what many families keep in Drive. The decision on record is that the export policy starts on "leave behind" (`docs/adr/OPERATIVE.md:588-591`). Look again because the two rules now meet on one screen.
- **Proposal:** the chooser on the last screen too. On step 3. EN: "Google Docs, Sheets and Slides are not files. We can save each one as a document you can open elsewhere. Choose how." NL: "Google Documenten, Spreadsheets en Presentaties zijn geen bestanden. Wij kunnen elk ervan opslaan als een document dat u ergens anders kunt openen. Kies hoe." The default is answered (the owner, 2026-12-27): start on a format that can be edited.
- **Test:** a fixture with such files. The last screen has a control that changes the format, and after a choice the tick is no longer asked.

### While it runs

#### F15. When Google ends the sign-in after a week, the card says "Failed"

Severity 3 · SEEN (P4) · M, the sentence alone is S · a builder's. The chip's word is the owner's · task T2
- **What a person meets:** on the landing page *"Anna · Mislukt · Wacht op u: 1 →"* and *"E-mail · Mislukt · 12.450 van ~18.734"*. No reason. The person's page says it again. Only *Details* has the remedy, in 12-pixel red under the title row and the Pause hint: *"De verbinding met dit account is verlopen. Druk op de pagina Accounts op Opnieuw verbinden … er gaat niets verloren."* (`strings/migrations.ts:885`). The Alpha guide says Google does this after about seven days.
- **Why it matters:** every tester who moves from Google for more than a week comes back to the worst word on the first screen. The sentence that takes the fear away is three presses down in the smallest print.
- **Proposal:** under the chip, on the card and on the person's page.
  - EN: "Google ended the sign-in, so copying has stopped for now. Nothing is lost. Connect again and it carries on where it was." Link: *Connect again*.
  - NL: "Google heeft de aanmelding beëindigd, dus het kopiëren staat nu stil. Er is niets verloren. Verbind opnieuw, dan gaat het verder waar het was." Link: *Opnieuw verbinden*.
  - For the owner: the chip. A relative's page already says *Ligt stil* for this state, by the owner's decision of 2026-12-23. For the member the review would use *Wacht op u* in amber.
- **Touches:** Alpha §9, the guide's *When Google asks again*.
- **Test:** a progress fixture with an ended sign-in. The card on Migrations and on the person's page holds the sentence and a link to Accounts.
- **Built on 2026-12-28, with four differences.** The chip says *Needs you* / *Wacht op u* in amber for this one cause, on the line, the person, and the migration's own page. The server's stage stays `failed`, so nothing else that reads it changed. (1) **Google is named only where the page knows.** The accounts list says at which account a pass failed (`standingFailures`, 0094 T5). Where that is one Google account, the card says the proposed sentence. Otherwise it says *"The sign-in to an account of this migration no longer works, so copying has stopped for now."* / *"De aanmelding bij een account van deze migratie werkt niet meer, dus het kopiëren staat nu stil."*, and *"Accounts shows which account it is and how to connect it again."* / *"Op de pagina Accounts staat welk account het is en hoe u het opnieuw verbindt."* with the link *Open Accounts* / *Naar Accounts*. A pass that could not tell the side is never put down to Google. (2) **The English link says *Reconnect***, the word on the account's own button, and not *Connect again*. The sentence follows: *"Reconnect and it carries on where it was."* (3) **A relative's own sign-in is mended with a new link.** The row of an account its person signed in to through their link has no *Reconnect*, so the card says *"{name} signed in to this account themselves, with a grant link. Make {name} a new link. After they sign in, it carries on where it was."* / *"{name} heeft zich bij dit account zelf aangemeld, met een toegangslink. Maak een nieuwe link voor {name}. Na het aanmelden gaat het verder waar het was."* Its link, *A new grant link for {name}* / *Een nieuwe toegangslink voor {name}*, opens that person's page at the card that makes one. That is what the Alpha guide's *When Google asks again* already tells a tester to do. (4) **Accounts said to press a button that such a row does not have.** Its line now says the new link too. Nothing is drawn until the accounts list is read, so the sentence does not change under the reader, and a list that could not be read says the general sentence. A self-hosted install has no Accounts page: it says what happened and names no page. Not changed: the sentence on the migration's own page, which is one of §11's, and the mail and the digest, which still say *failed* / *mislukt* for this (T22).

#### F16. "Copying" shows no sign of life

Severity 3 · READ (the rule) and SEEN (helper) · S · a builder's · task T2
- **What a person meets:** the line under *Wordt gemigreerd* is the count alone (`apps/web/src/services/stage-line.ts:136-151`). A card that was last touched 26 hours ago reads the same as one touched 4 minutes ago. *Last active*, the next pass and the time left are on *Details* only.
- **Why it matters:** a number that has not moved since yesterday, under a word in the present tense, reads as stuck.
- **Proposal:** *"12.450 van ~18.734 · laatst actief 4 minuten geleden"* / *"12,450 of ~18,734 · last active 4 minutes ago"*. The page already has both values and both wordings.
- **Test:** `stage-line.unit.test.ts`: a copying row with a last-active time says it.
- **Built on 2026-12-28.** Only while a data type is in its first copy. Once a pass completed, *last pass* is the stronger claim and stays the only time. A relative's own page already says when a pass last worked, in a line of its own with the date, so its sentence does not say it a second time.

#### F17. Deletions and Failures: the safe answer costs a press per row, the final one a press for all

Severity 3 · SEEN (P6) · M · a builder's. The mail's words are the owner's · task T14
- **What a person meets:** on a phone *Deletions* opens with a red-edged *Automatisch verwijderen inschakelen*, about 120 words in amber, and a red-edged *Verwijder deze allemaal hier ook*, all before the first row. There is no *keep all*. That keeping is usually the right answer stands in a closed fold at the foot (`packages/shared/src/queue-guidance.ts:88-90`). The count says *"3 verwijderingen om te bevestigen"* in one place and *"om te beslissen"* in another. On *Failures*, *Migreer zonder deze items (3)* stands above the rows and is final in one press. *"Dit kunt u niet terugdraaien"* is in a closed fold.
- **Why it matters:** people delete mail every day during a move of weeks, so this list grows. The cheapest way to empty it is the only destructive act in the product. Nobody meant that. Effort steers anyway.
- **Proposal:** rows first. A first button *Keep all copies (3)* / *Behoud alle kopieën (3)*. Under the heading. EN: "Doing nothing is safe. The copy stays." NL: "Niets doen is veilig. De kopie blijft staan." The long warning goes into a fold, *What a delete does* / *Wat verwijderen doet*, opened by the first press on a delete. One wording for the count: *"3 deletions to look at"* / *"3 verwijderingen om te bekijken"*. On *Failures*: two presses for the bulk answer, placed after the rows, and under each row "It is still in your old account." / "Staat nog in uw oude account."
- **Touches:** terms §2, which this serves. The bulk delete itself is the owner's decision and stays.
- **Test:** `Deletions.unit.test.tsx`: *Keep all* never calls the delete. Browser suite: the first row starts within the first phone screen.

#### F18. Pause is one press. Coming back is a review, a recount and up to fifteen minutes

Severity 3 · SEEN (helper, the page's words read by the lead) · M · the owner's yes for the rule · tasks T3, T14
- **What a person meets:** *Pauzeren* on the list is a small text button and acts at once (`pages/Mappings.tsx:152-164`). The way back is *Controleer en start*, a page headed *"Controleer en bevestig uw migratie"*, with *Start migratie* greyed: *"U kunt starten zodra de inventarisatie binnen is, of uiterlijk na 15 minuten."* (`strings/confirm.ts:415`).
- **Why it matters:** what one press does, about one press should undo. Pause is also what the app recommends in place of deleting.
- **Proposal:** on the card. EN: "Paused. Nothing is copied until you start again. What is there stays." NL: "Gepauzeerd. Er wordt niets gekopieerd tot u weer start. Wat er al staat, blijft staan." For a migration that copied before, the heading is *Continue this migration* / *Verder gaan met deze migratie* and Start does not wait for the count.
- **Touches:** the owner's rule "a start follows a count" (2026-10-03). It guards the first start. On a continue it only makes Pause dear.
- **Test:** browser suite: a paused migration that copied before has Start enabled at once.
- **The sentence is built on 2026-12-28 (T3), the rule is not (T14).** Under the lines of a paused migration that copied before: *"Nothing is copied until you start again. What was copied stays."* / *"Er wordt niets gekopieerd tot u weer start. Wat al gekopieerd is, blijft staan."* Without *Paused.* in front, which its chip says already, and with *what was copied* where *what is there* was proposed, as the Finish page says it. Not under a migration that never started, which holds nothing yet, and not under a running migration with one data type stopped.

### Switching over (the owner's second worry)

#### F19. On Finish the buttons are named after the machinery, and nothing says what switching over means

Severity 3 · SEEN · M · a builder's, the words the owner's · task T1
- **What a person meets:** for weeks the card says *Klaar om over te stappen*. On the page where it happens that word is on no button. *"Rond een migratie af. Afronden stopt het migreren en het rapporteren; doorloop de stappen in volgorde."* Step 5: *"Beëindig of blijf migreren per gegevenstype"*, with the buttons *E-mail beëindigen* and *E-mail blijven migreren* (`strings/finish.ts:274`, `:295`, `:299`, in English *End email* and *Keep migrating email*). The question says *"U kunt dit niet ongedaan maken"* and then what can still be done. Under the greyed mail buttons: *"wie afrondt voordat de bezorging is omgezet, verliest alles wat daarna nog op het oude systeem binnenkomt"* (`:288-289`). Nothing is lost. It stays in the old mailbox.
- **Why it matters:** "End email" reads as ending the mail, to somebody afraid of losing mail. The public site explains switching over in four plain sentences. The app does not.
- **Proposal:** a box at the top of Finish that stays there.
  - EN: "What switching over means. You start using your new account: your mail app, calendar and contacts point at the new provider. Nothing is deleted in your old account, and it keeps working until you close it yourself. Take as long as you like between the steps."
  - NL: "Wat overstappen betekent. U gaat uw nieuwe account gebruiken: uw mail-app, agenda en contacten wijzen dan naar de nieuwe aanbieder. In uw oude account wordt niets verwijderd, en het blijft werken tot u het zelf opzegt. Neem tussen de stappen zo veel tijd als u wilt."
  - The buttons: *Stop copying email* / *Kopiëren van e-mail stoppen* and *Keep copying email* / *E-mail blijven kopiëren*.
  - The question. EN: "This stops copying email from your old account. Nothing is deleted, there or here. What still arrives in the old account stays there. You can turn copying on again later. New items then come across, changes to items already copied do not." NL: "Hiermee stopt het kopiëren van e-mail uit uw oude account. Er wordt niets verwijderd, daar niet en hier niet. Wat nog in het oude account binnenkomt, blijft daar staan. U kunt het kopiëren later weer aanzetten. Nieuwe items komen dan mee, wijzigingen in wat al gekopieerd is niet."
  - Under the greyed buttons. EN: "Tick step 4 first. If you stop before new mail arrives at the new address, what still arrives at the old one stays there and is no longer copied." NL: "Vink eerst stap 4 aan. Stopt u voordat nieuwe mail op het nieuwe adres aankomt, dan blijft wat nog op het oude binnenkomt daar staan en wordt het niet meer gekopieerd."
- **Built on 2026-12-27, with three differences.** The buttons say *End copying email* / *Kopiëren van e-mail beëindigen* and *Keep copying email* / *E-mail blijven kopiëren*. *Stop* was proposed and is already the word for two other things: a data type its owner stopped and can resume, and a person's own *Stop copying* on their progress page. *End* stays the word for the press nobody takes back, and the glossary has a row for it now. The question keeps *"You cannot undo this."*, which the page has said since 2026-12-23 on purpose. What follows it now says what can still be done and what that no longer brings. And the accounts are *the old account* and *the new account*, without *your*: a member often switches a relative over. The box says *the apps on the phone and the computer*, so that it holds for a migration without mail too.
- **Touches:** How it works step 5, whose words these reuse. Plan 0128 T3: the two presses stay. The glossary: *migreren* on a member's screens is the owner's choice (see 38).
- **Test:** `Finish.unit.test.tsx`. A new browser group, *the last step, on a phone, in Dutch*: the suite never opens Finish, the Report or a person's report today.

#### F20. A data type can be stopped while the check failed or never ran, and the question does not mention it

Severity 3 · SEEN (P5) and READ · S · a builder's. A hard stop would be the owner's decision · task T1
- **What a person meets:** step 1 says *"De verificatie is niet geslaagd."* in amber. Step 5's buttons work as they do after a pass, the question is the same sentence, and the yes is the filled button. The rule behind it refuses only open failures, a pause, a stop and the 90-day window (`packages/ledger/src/an-ending-per-data-type.ts:141-160`). The architecture calls the check a *"mandatory gate before cutover"* (`docs/architecture/solution-architecture.md:336`).
- **Why it matters:** nothing is lost, because the mail is still in the old account. But the person believes the move is complete, and may empty the old account on that belief.
- **Proposal:** the question says it, and the yes changes.
  - Never ran. EN: "No check has run yet, so nobody has compared the two accounts. Run the check first (step 1)." NL: "Er is nog geen verificatie uitgevoerd. Niemand heeft de twee accounts dus vergeleken. Voer eerst de verificatie uit (stap 1)."
  - Did not pass. EN: "The last check did not pass. Look at what it found first (step 1). If you stop now, what is missing stays only in your old account." NL: "De laatste verificatie is niet geslaagd. Bekijk eerst wat er is gevonden (stap 1). Stopt u nu, dan staat wat ontbreekt alleen nog in uw oude account."
  - The yes becomes *Stop anyway* / *Toch stoppen*, outlined in amber.
- **Built on 2026-12-27.** The yes is *End copying email anyway* / *Kopiëren van e-mail toch beëindigen*, for the reason under F19: *stoppen* is another press. Two sentences were added to the two proposed. A check that runs now: *"A check is running now, so nobody has compared the two accounts yet. Wait for its result (step 1)."* And a verdict other than a fail that still holds finishing back, such as *Passed, with warnings* under the score: *"The result of the last check is not enough to finish yet."*, because *"did not pass"* would contradict it. A check that could not be read, and a test migration, say nothing in the question.
- **Test:** `Finish.unit.test.tsx` with a failed and a never-run check.

#### F21. After the press, one grey word changes

Severity 3 · SEEN (the pages' words read by the lead) · M · a builder's, the words the owner's · task T1
- **What a person meets:** *"Migreert; nog niet overgestapt"* becomes *"Beëindigd"*. When every kind has ended, the page still says *"doorloop de stappen in volgorde"* and shows in amber *"Zet de rechten over voordat u de e-mailbezorging omzet"*. The migration's own page still says *"Voordat u overstapt"*. Nothing about the old account, what is left to do, or when it may be closed. The managed service sends no mail when a migration finishes.
- **Why it matters:** this is the moment of greatest doubt, and the product's own promise is silent exactly here.
- **Proposal:** once a kind has stopped.
  - EN: "Email is no longer copied (stopped 27 December, 15:10). Your old account is as it was. Ownpace deleted nothing there. Still yours to do: tell people your new address, set up the mail app on your phone, and leave forwarding on for a while. Do not close the old account yet. Ownpace can still read it until you take that access back. The report says how."
  - NL: "E-mail wordt niet meer gekopieerd (gestopt op 27 december, 15:10). Uw oude account is zoals het was. Ownpace heeft daar niets verwijderd. Wat u zelf nog doet: geef uw nieuwe adres door, stel de mail-app op uw telefoon in en laat het doorsturen nog een tijd aanstaan. Zeg het oude account nog niet op. Ownpace kan het nog lezen tot u die toegang intrekt. In het rapport staat hoe."
  - The title when all is done: *You have switched over* / *U bent overgestapt*. Links to the guide *Your address changes* and to the Report page.
- **Built on 2026-12-27, with two differences.** The sentence carries no time, because the server does not send when a data type ended. And a finished migration keeps its word *Afgerond*: it is not told *U bent overgestapt*, since a migration can be ended by somebody who gave up, and Ownpace cannot know which. Under a data type whose copying has ended: *"Het kopiëren van e-mail is beëindigd. Wat gekopieerd is, blijft staan, en in het oude account is niets verwijderd."* On a finished migration: what stays, three things still to do for mail with the guide, and *"Zeg het oude account nog niet op. Wacht tot u zeker weet dat er niets ontbreekt. Ownpace kan het nog lezen tot u die toegang intrekt. In het rapport staat hoe."* The managed service still sends no mail when a migration finishes (F34, T22).
- **Touches:** Alpha §10.
- **Test:** `Finish.unit.test.tsx`, `MappingDetail.unit.test.tsx`. Browser suite: stop a kind on a phone and read the block.

#### F22. The order of the steps contradicts itself

Severity 3 · SEEN · M · the owner's yes, the order is on record · task T1
- **What a person meets:** *"Voordat u overstapt. Vul stap voor stap in."* (`strings/migrations.ts:678`, in English *"Work them from the top, in this order."*). Step 4 of that list: *"Delen … een checklist voor na het afronden"* (`:696-697`). Finish's amber panel says the opposite: *"Zet de rechten over voordat u de e-mailbezorging omzet"*. Step 6, *Bevestigd*, shows *Klaar* in green as soon as the check passed, though nothing was read back, and its button starts a job of hours. No step page says where in the list it is, and Finish has no next.
- **Why it matters:** people leave and come back over days. A list that says "in this order" has to be true.
- **Proposal:** Sharing's line. EN: "Who could reach what you shared. Note it before you switch. Share it again at the new provider afterwards." NL: "Wie bij uw gedeelde mappen en agenda's kon. Noteer het voordat u overstapt. Deel het daarna opnieuw bij de nieuwe aanbieder." *Confirmed*, until it has run: *Optional* / *Kan, hoeft niet*, with "Not needed to switch. Takes hours." / "Niet nodig om over te stappen. Duurt uren." Every step page says *Step 5 of 7* / *Stap 5 van 7*. The Dutch lead: "Werk ze van boven naar beneden af."
- **Built on 2026-12-27, in part.** Each step page says *Step 5 of 7* / *Stap 5 van 7* beside its way on. Finish says that it is the last and links back to the list. The Dutch lead says *Werk ze van boven naar beneden af.* Two parts are not built. Sharing's line: the step list says the checklist is worked after finishing, and holds the step at *Not yet* until then (0154 T4). The panel on Finish says to carry the rights across before delivery moves (0029 T4). Both are rules on record and they disagree, so a new line would choose one of them. And *Bevestigd*: it shows *Klaar* once the check passed, which 0154 T4 means as "a list ready to read". Calling it *Kan, hoeft niet* changes what a state means. Both are in §6 for the owner.
- **Test:** `a-step-list-that-says-what-is-true.unit.test.tsx`, `cutover-steps.unit.test.ts`.

#### F23. The proof is harder to read than it needs to be

Severity 3 · SEEN (P7) and READ · S for the sentences, M for the report · a builder's · tasks T1, T16
- **What a person meets:** a Dutch Check that passed lists under *Problemen (2)*: *"2 calendar item(s) exist on target but not source"* and *"20 of 20 sampled contacts item(s) could not be content-verified: the target does not expose a content hash. Count parity still applies."* Four findings have no sentence of their own (`apps/web/src/i18n/verdict-words.ts:55-102` against `packages/core/src/verification.ts:1017`, `:1052`, `:1065`, `:1098`). The first is what any new account that was not empty gives. On the same page: *"50/50 overeenkomend"*, *"Grootte … 2.400.000.000"* with no unit, a score nobody explains, and blocks for kinds the migration does not carry. *Download het rapport* saves an English Markdown file with ids and raw bytes (`packages/shared/src/completion-report.ts:440-470`).
- **Why it matters:** this is the page people trust because they can check it. A reader told to judge the warnings cannot read them.
- **Proposal:** sentences for the four. For the first. EN: "{n} items are at the new provider and not at the old one. They were there already, or were added there. This does not mean the copy is wrong." NL: "{n} items staan bij de nieuwe aanbieder en niet bij de oude. Ze stonden er al, of zijn er daar bijgekomen. Met de kopie is daardoor niets mis." The heading over warnings alone: *What the check found* / *Wat de verificatie vond*. *"50 van 50 gelijk"*, as the Report page already says. Sizes in GB. The Report page gets *Print or save as PDF* / *Printen of bewaren als pdf*, as the gift card has, and the Markdown becomes a second, quieter link that says it is in English.
- **Built on 2026-12-27: the sentences.** The four findings have a sentence in both languages. The first names a third cause the proposal left out: items deleted in the old account after they were copied are also in the new account and not in the old. Nothing sampled has two sentences, because it holds the switch back where the new account can be asked for content and only warns where it cannot. The heading over warnings alone, *50 van 50 gelijk* and a size with its unit are built. The score nobody explains, the blocks for kinds a migration does not carry, and the report as a page that can be printed are not: the last is T16.
- **Test:** `Verify.unit.test.tsx` fails on a finding with no sentence. The browser suite prints the Report page.

### Other people: the link a relative opens

#### F24. The page that says "it worked" can be shown once, is wider than the phone, and has ten minutes nobody mentions

Severity 4 · SEEN as the API's own pages, drawn locally (P2, P3). READ that a reload reaches the second one · S for words and wrapping, M for the redirect · a builder's · tasks T5, T15, T24
- **Where:** the page a relative lands on after signing in at Google, Microsoft, Dropbox or Cirrux.
- **What a person meets:** first *"Dank u, het is gelukt … Hier is uw eigen pagina. Bewaar deze."* With a link of a real link's shape, the address runs off the right edge: the page lays out 576 pixels wide on a 390 phone. The suite's fake links have hyphens, so it never sees this. Pull to refresh, or come back to a tab the phone dropped, and the same address answers *"Toestemming niet afgerond … U kunt dit venster sluiten en het opnieuw proberen vanuit de wizard."* The state is used once (`apps/api/src/routes/migrations/google-consent.ts:232-246`) and the route does not redirect. The same page meets anybody who took longer than ten minutes at Google (`packages/shared/src/consent-state.ts:12`). That is two screens after *"Er is geen haast"* (`strings/grant.ts:443`) and *"Doe dit het liefst samen met {who}: aan de telefoon"*.
- **Why it matters:** the person did everything right and is told it failed, in words written for the member who set the migration up, just after being told to keep an address that is now gone. A time limit has to be said (WCAG 2.2.1).
- **Proposal:** once a link's sign-in is stored, redirect to an address that can be asked again: the person's own page, with the thanks on top. Until then, wrap the address and add a button *Open your own page* / *Uw eigen pagina openen*.
  - The page for a state that is spent. EN: "This sign-in can no longer be finished here. If you already saw 'Thank you, that is done', your permission arrived and all is well. If you did not, nothing was stored. Open your link again and start again." NL: "Deze aanmelding kan hier niet meer worden afgerond. Zag u al 'Dank u, het is gelukt'? Dan is uw toestemming aangekomen en is alles in orde. Zo niet, dan is er niets opgeslagen. Open uw link opnieuw en begin opnieuw."
  - Above the provider's button. EN: "After you press the button you have ten minutes to sign in at {provider}." NL: "Na de knop hebt u tien minuten om bij {provider} in te loggen."
- **Touches:** the accessibility statement's sentence about 320 pixels, and its known gaps.
- **Test:** a route test asks a link's callback twice with one state. The ending joins the browser suite with a secret of real shape (43 characters, no hyphen) and has to fit a phone at 390 and 320.
- **The words and the wrapping are built on 2026-12-28 (T5). The redirect is not (T15).** The address may break anywhere, and above it stands a main button, *Open your own page* / *Uw eigen pagina openen* / *Je eigen pagina openen*. A test draws the ending with a secret of a real link's shape. Before the provider's button, with the server's own number: *"After you press the button you have 10 minutes to sign in at Google."* / *"Na de knop hebt u 10 minuten om bij Google in te loggen."* **The page for a spent state is built other than proposed.** The callback cannot tell whose sign-in it was, a relative's or the member's, nor whether it had worked. So the page speaks to both and quotes no other page: *This sign-in can no longer be finished here*, and *"If you already saw that it worked, it did, and nothing more is needed. If you did not, nothing was saved. Go back to where you started and begin again."* / *"Zag u al dat het gelukt was? Dan is het gelukt, en hoeft u niets meer te doen. Zo niet, dan is er niets opgeslagen. Ga terug naar waar u begon en begin opnieuw."* It went in with T4, whose words for a no had made that page say that nothing was saved. The ending is not in the browser suite yet (T20): its HTML is held by the API's own tests.

#### F25. The second day: the link in the message says "cannot be used", and taking back lives at an address shown once

Severity 3 · SEEN (helper) and READ (the lead) · S · a builder's. One question for the owner · tasks T5, T24
- **What a person meets:** the relative taps the only link they have, to see how it is going. Heading *"Verbind uw account"*, then *"Deze link kan niet worden gebruikt. Misschien is hij al gebruikt, verlopen of ingetrokken … Vraag om een nieuwe link"* (`packages/shared/src/link-holder-refusals.ts:112-120`). The stop button is on the progress page only. That page's address was shown once, on the page of finding 24, and the sender can switch the page off.
- **Why it matters:** to the person who gave permission yesterday this reads as "it went wrong, ask again". And "as easy to take back as to give" holds for the taps but not for finding the place.
- **Proposal:** heading *This link no longer works* / *Deze link werkt niet meer*, and one sentence more. EN: "If you already gave permission through this link, nothing is wrong. Your own page is at the address you got afterwards." NL: "Hebt u via deze link al toestemming gegeven? Dan is er niets mis. Uw eigen pagina staat op het adres dat u daarna kreeg." On a progress page that no longer opens. EN: "You do not need this page to end the access. At your own provider, remove Ownpace from the apps that have access." NL: "Om de toegang te stoppen hebt u deze pagina niet nodig. Verwijder Ownpace bij uw eigen aanbieder uit de lijst met apps die toegang hebben."
- **Touches:** privacy §4.6. The real mend is one link for the whole journey (plan 0176 T4, decided, not built). This is a reason to bring it forward.
- **Test:** `a-refusal-the-link-holder-can-read.unit.test.ts`.
- **Built on 2026-12-28, on the pages and not in the server's sentence.** The server answers a link that is unknown, expired, withdrawn or used with one sentence, and a progress link gets the same one. *Your own page is at the address you got afterwards* would be wrong on a progress page, which is that address. So the server's sentence stays as it is, and each page adds its own. The link page: heading *This link no longer works* / *Deze link werkt niet meer*, and after the server's sentence *"If you already gave permission through this link, nothing is wrong. Your own page is at the address you got afterwards."* / *"Hebt u via deze link al toestemming gegeven? Dan is er niets mis. Uw eigen pagina staat op het adres dat u daarna kreeg."* The progress page: *"You do not need this page to end the access. At your own provider, remove Ownpace from the apps that have access, or change the password you gave."* / *"Om de toegang te stoppen hebt u deze pagina niet nodig. Verwijder Ownpace bij uw eigen aanbieder uit de lijst met apps die toegang hebben, of wijzig het wachtwoord dat u hebt gegeven."* The last words are added for an account that signs in with a password, which has no list of apps.

#### F26. Without a name and a number, the first screen is an e-mail address asking for permission

Severity 3 · SEEN (helper) · S to M · a builder's. The sentence about who reads is the owner's · tasks T5, T15
- **What a person meets:** where the link is made the name is optional, and the number is asked on Team only (`components/MappingLinksPanel.tsx:630-641`). The relative then reads *"{sign-in address} vraagt uw toestemming"*. The first screen also leaves two questions open: for how long, and does a person read the mail. *"Ownpace leest daar alleen"* (`strings/grant.ts:442`) can frighten: *leest* is the scary word, and *alleen* can be heard as "alone".
- **Why it matters:** the whole answer to phishing here is "something to check". The form that makes the link asks for one half of it, optionally.
- **Proposal:** ask the name and the number on the form that makes the link, with what they are for. EN: "Shown on {name}'s page, so {name} can check it is you." NL: "Staat op de pagina van {name}, zodat {name} kan nagaan dat u het bent." On the first screen. EN: "Ownpace only makes a copy. It does not delete or change anything. You can stop it whenever you like." NL: "Ownpace maakt alleen een kopie. Het verwijdert en wijzigt niets. Stoppen kan altijd." A fourth sentence was proposed and is left out by the owner's answer of 2026-12-27: "At Ownpace no person reads your mail." / "Bij Ownpace leest geen mens uw mail."
- **Touches:** the glossary's row for *leest alleen*, privacy §4.6 and §6.
- **Test:** `a-link-made-after-telling-them`, `your-name-and-number-on-a-link`.
- **The sentences are built on 2026-12-28 (T5). The form's two boxes are not (T15).** The first screen: *"Ownpace only makes a copy. It does not delete or change anything there. You can stop it whenever you like."* / *"Ownpace maakt alleen een kopie. Het verwijdert en wijzigt daar niets. Stoppen kan altijd."* With *there* kept, since Ownpace does write the copy into the new account. Under the member's own name, where the link is made: *"Shown on {name}'s page, so {name} can check it is you."* / *"Staat op de pagina van {name}, zodat {name} u herkent."* The Dutch is shorter than proposed, to stay within a hint's twelve words.

#### F27. A relative's password card, and long addresses on a small phone

Severity 3 · SEEN (helper) · S · a builder's · task T15
- **What a person meets:** the password box is marked as a new password (see 7) while there are five tries. After a refusal the focus is nowhere, and the box is emptied even when the server could not be reached. Addresses of ordinary length push three steps wider than the phone: from 29 characters at 320 pixels, from 36 at 390. The suite's address has 16. *Verbergen* spills out of its button.
- **Proposal:** `autocomplete="off"` on a person's card. Focus back in the box, with the sentence tied to it. Long addresses wrap, as the sender's card already does. For the owner: keep what was typed after "not reachable", which changes plan 0174.
- **Test:** the walk gains an address of 45 characters, and one run at twice the text size.

### Afterwards and around

#### F28. Closing an organisation promises more than the privacy policy keeps, and leaves nothing to keep

Severity 3 · SEEN and READ · S for the words, M for the mail · a builder's. The mail is the owner's yes · task T6
- **What a person meets:** before the press, *"… wat wij bewaren wordt gewist op het moment dat u hieronder kiest."* (`strings/organisation.ts:575-576`). After it, *"De verwijdering is dus uiterlijk op {date} voltooid."* (`packages/shared/src/erasure-timeline.ts:208-212`). Privacy §9 keeps longer: the sign-in service's history, support mail for 6 months more, the notice of a granted request until 6 months after the Alpha, viewing records for 12 months, task records and logs (`site/legal/privacy.md:1663-1672`). That the sign-in account and the entry on Google's list are removed by hand is on no screen. The organisation's owner gets no mail. After "at once", the page that holds the promise is gone within the hour.
- **Why it matters:** on this screen the retention table is the decision. A careful reader finds the screen and the policy apart.
- **Proposal:** on the form. EN: "On the day you choose, we erase what we keep about your organisation: the access to your accounts, your migrations and their records, and your members. A few things stay longer. The privacy policy lists them in section 9." NL: "Op de dag die u kiest, wissen wij wat wij over uw organisatie bewaren: de toegang tot uw accounts, uw migraties met hun gegevens, en uw leden. Een paar dingen blijven langer staan. De privacyverklaring noemt ze in paragraaf 9." A mail to the organisation's owner on closing and on reopening, made of the page's own sentences. Dates written as *26 januari 2027*, where the sentences now say *2027-01-26*.
- **Touches:** privacy §9, Alpha §10, terms §11 ("We confirm the closing").
- **Test:** a unit test holds the sentence to §9's rows. The mail goes into `what-the-mails-say.unit.test.ts`.
- **The form's sentences are built on 2026-12-28 (T6), with one difference. The mail and the days in words are not.** The form says: *"No new pass starts. On the day you choose below, we erase what we keep about your organisation. That includes the access to your accounts, your migrations with their records, and your members."* Then: *"A few things stay longer. The privacy policy lists them in section 9."*, with the policy beside it, opened in a new tab. The same sentence and link stand in the answer to the press, under the sentence about when the erasure completes. `a-close-that-says-what-the-policy-keeps.unit.test.ts` reads section 9 in both languages: the rows the form names must end with the erasure, and three rows must stay longer. **The difference:** the form's sentence about the providers now reads *"What is at your old and your new provider stays where it is."* It said *"Your data at your old and your new provider"*, two lines above the question *"When should your data be erased?"*, and the two read as one thing. **Not built: the mail.** A mail to the organisation's owner on closing and on reopening is the owner's yes, and nobody has asked it yet. **Not built: the days in words.** The answer to the press writes *2027-01-26*. That is a rule three of the server's sentence files share (`erasure-timeline.ts`, `organisation-closed.ts`, `grant-withdrawal.ts`): a day is its UTC calendar date, the same in both languages. Writing it as *26 januari 2027* changes all three and their tests, so it is a pull request of its own. **Still on no screen:** that the sign-in account and the entry on Google's list are removed by hand. The policy's row says it, and the form now links the policy.

#### F29. Money words during a free Alpha

Severity 3 · SEEN (P10) · S · the owner's yes · task T6
- **What a person meets:** Billing opens with *"Tijdens de Alpha-fase wordt niets in rekening gebracht. Niet nodig zolang uw pakket gratis is: er wordt niets gefactureerd."* and under it *"Waar u hiermee op uitkomt · Klein · € 5,00 per maand · € 30,00 voor een jaar"*. The second sentence is the invoice card's, moved to the top by the owner's decision of 2026-09-24. Up there it has lost what it refers to. The whole invoice-address form is still drawn under "not needed". On Finish, *Keep migrating* answers with *"Uw pakket daalt niet zolang dit loopt: het pad houdt zijn plek … We factureren niet langer dan twaalf maanden zonder het u opnieuw te vragen."* and the button *"Blijven synchroniseren, uw pakket blijft gelijk"* (`strings/migrations.ts:942-946`).
- **Why it matters:** a person afraid of a charge reads a price under the word Billing. On Finish only the safe choice comes with money words, and that pushes towards the final one.
- **Proposal:** Billing's first line. EN: "Nothing is charged during the Alpha. This page shows what you use. It is not a bill." NL: "Tijdens de Alpha wordt niets in rekening gebracht. Deze pagina laat zien wat u gebruikt. Het is geen rekening." Under the tier. EN: "After the Alpha this use would be {tier}: {price} a month." NL: "Na de Alpha zou dit gebruik {tier} zijn: {price} per maand." The invoice form folded shut. On Finish during the Alpha. EN: "During the Alpha this costs nothing." NL: "Tijdens de Alpha kost dit niets." The button: *Keep copying* / *Blijven kopiëren*.
- **Touches:** Alpha §3. Plan 0131, open question 7.
- **Test:** `a-bill-nobody-will-send.unit.test.tsx`. `the-lane-from-the-finish-page.unit.test.tsx` with the Alpha's stage.
- **Built on 2026-12-28 (T6), in a pull request of its own, with four differences.** (1) **The first sentence keeps *Alpha-fase* in Dutch.** It is one key, `alpha.nothingCharged`, that the request form and both Alpha mails' test read too. The word is T8's, which changes it everywhere at once. (2) **The sentence under the tier names no tier and has no colon:** *"After the Alpha this use would cost {monthly} a month, or {annual} for a year."* / *"Na de Alpha zou dit gebruik {monthly} per maand kosten, of {annual} voor een jaar."* The tier's name stands right above it, alone. It gives the year's price too, as the panel did, because the measurement is one of the things worth trying (0121 T4). (3) **The fold is the Alpha's only.** There the boxes sit in one `details` element, shut while nobody gave details and open once somebody did. Outside the Alpha the form stands open, as it did, also on a free tier: a yes that is refused for want of invoice details links to that card. (4) **Finish says the two facts in the glossary's words:** *"What you delete in the old account stays in the new account. What you change in the old account no longer overwrites the copy in the new account. This keeps running until you end it. During the Alpha this costs nothing."* The button: *Keep copying* / *Blijven kopiëren*. Outside the Alpha the owner's words of 2026-09-10 stay, with the tier and the twelve months. **One thing F29 did not see, and this does not change:** the card *Kies een pakket* still lists *Klein · € 5,00 per maand* during the Alpha, under its own sentence that every tier is free now and nothing can be picked.

#### F30. After the Alpha: nothing but closing stops a bill once the data counted passes Free

Severity 4 from the first paid month, nothing today · READ, and two rules run · M to L · the owner's · task T21
- **What a person is promised:** *"Cancel whenever."* and *"Finishing lowers your bill, automatically."* (`site/pages/en/pricing.md:73`, `:28`). Terms §8: *"You can cancel a monthly subscription at any time"*.
- **What is there:** Billing has no cancel. The review ran the two rules as they stand: no migration running, 200 GB counted, *Small* once agreed. The month bills *Small*. The decision on record says the data floor is *"ended when the last path ends"* (`docs/adr/0014-cost-recovery-billing.md:228-231`). The review found no rule that does that. The invoice job itself was not run. Terms §8 also promises a question now and then (keep or finish) and no billing past twelve months without a yes. For those the review found no screen, mail or record. That is a search, not a proof.
- **Why it matters:** a family that moved 200 GB and finished would be invoiced every month until somebody thought of closing the organisation, on a page that says the bill falls by itself.
- **Proposal:** settle the rule before the stage is emptied. Then say it on Billing. EN: "How paying stops: finish your migrations. A month in which none is running costs nothing." NL: "Zo stopt het betalen: rond uw migraties af. Een maand waarin er geen meer loopt, kost niets." Add both points to `docs/ending-the-alpha.md`.
- **Test:** a unit case beside `billed-tier.unit.test.ts`: everything finished and more than Free's data counted makes no invoice.

#### F31. Three small gaps between the policy and the screens

Severity 2 · READ (the storage SEEN by a helper) · S each · a builder's, or the owner's yes if the text changes · task T18
- *"We keep all three until you delete that person"* (privacy §4.6, §9). The API can (`apps/api/src/routes/people.ts:240`). No screen does. Add *Delete {name}* on a person's page.
- The app *"remembers your language and a few choices"* (privacy §5). The browser's storage also keeps who is signed in, with name, address and role, until sign-out (`apps/web/src/stores/auth-store.ts:125-131`). On a family's shared computer that outlives the sign-in. Keep less, or say it.
- Alpha §8 asks a tester to invite nobody. The invite form on Team is silent. Put the conditions' own sentence above the form during the Alpha.

### When something goes wrong

#### F32. A link in a mail loses its page when the person is not signed in on that device

Severity 3 · SEEN (helper) and READ (the lead) · S to M · a builder's · task T16
- **What a person meets:** the mail *a migration needs you* links Accounts, a person's page or a migration's page. Opened on a phone with no session: the sign-in page, no word why, and afterwards the Migrations list (`apps/web/src/AppRoutes.tsx:118-131` keeps nothing).
- **Why it matters:** the mail's one next step breaks at the moment it is taken. A sign-in lasts a day, and these mails come days apart.
- **Proposal:** keep the page that was asked for and go back to it. One line on the sign-in page. EN: "Sign in to open the page you asked for." NL: "Meld u aan om de pagina te openen die u vroeg."
- **Test:** browser suite: open `/connections` signed out, sign in, land on `/connections`.
- **Built 2026-12-27**, outside step A and beside it, because it touches no sentence of step A. The Dutch line is *"Meld u aan om de pagina te openen waar u om vroeg."*: *vragen om* is how Dutch asks for something. The page is kept in the tab's own storage until somebody signs in or the tab closes, as the page of a sign-in that ended is. Nothing is kept for `/` or the bare list of migrations, where a sign-in lands anyway, or after somebody signed out. What privacy §5 says of the browser's storage is F31's, and stays with T18.

#### F33. A migration's page that cannot be read says one sentence for every cause

Severity 3 · SEEN (helper) and READ (the lead) · M · a builder's · task T16
- **What a person meets:** *"De details van deze migratie konden niet worden gelezen. Opnieuw proberen"*, whether the migration is not there, the fault is Ownpace's, or there is no network (`pages/MappingDetail.tsx:557-570`). The server's own sentence and its reference are dropped. For a migration that does not exist the page still offers the report and *Save*.
- **Proposal:** for a migration that is not there, only this. EN: "This migration is not here. It may have been deleted, or it belongs to another organisation. Nothing was changed." NL: "Deze migratie staat hier niet. Misschien is ze verwijderd, of hoort ze bij een andere organisatie. Er is niets veranderd." With a link back to Migrations. In every other case, the server's own sentence with its reference.
- **Test:** browser suite, with the API's own answers for "not found" and for a fault.

### The mails

#### F34. Subjects that name nobody, no link where one is wanted, and silence at three moments

Severity 2 to 3 · READ · M · the owner's yes · task T22
- **What a person meets:** *"Ownpace — u bent uitgenodigd deel te nemen"* names neither who invites nor the organisation (`packages/shared/src/notifications.ts:1375`). *"Ownpace — een migratie wacht op u"* is one subject for every migration, and during the Alpha it comes weekly for each Google account. The first-copy mail and the weekly summary carry no link. The customer gets no mail when the grace period is about to end (72 hours, then copying stops), when a migration finishes, or when they close their organisation. A link to the app pasted in a chat shows *"Ownpace - Sovereign Data Migration"* and *"…for families and SMBs…"* (`apps/web/index.html:25-26`).
- **Why it matters:** a move of weeks runs on mail. In a list of mails the subject is all a person reads.
- **Proposal:** subjects that say who and what. *"{name} invites you to {organisation} on Ownpace"* / *"{name} nodigt u uit bij {organisation} op Ownpace"*. *"Anna's Gmail: sign in at Google again"* / *"Gmail van Anna: opnieuw aanmelden bij Google"*. A link in the first-copy mail and in the summary. Three new mails: the grace period ends tomorrow, a migration is finished, the organisation is closed. The app's own description in plain words. EN: "Move your mail, calendar, contacts and files to a European provider, at your own pace." NL: "Kopieer uw mail, agenda, contacten en bestanden naar een Europese aanbieder, in uw eigen tempo."
- **Touches:** privacy §9 (a new mail is a new sending). Decision 0128 D7.
- **Test:** `packages/shared/src/what-the-mails-say.unit.test.ts`.

### Across the journeys: accessibility

#### F35. Keyboard and screen reader: focus goes under the bar, is lost after a press, and results are not said

Severity 3, and 4 on Finish for a screen-reader user · SEEN and measured by a helper, the sources READ by the lead · S to M · a builder's · task T17
- **What a person meets:** going backwards with Shift+Tab, 84 stops on 22 screens sit wholly under the bar that stays at the top (`components/Layout.tsx:660`, and no `scroll-padding-top` anywhere). The site has the same, and its phone menu does not close on Escape. After a press the button often removes or disables itself, and focus falls to the top of the page: on Finish's two questions (`components/finish/EachDataTypeEnds.tsx:155-225`), after every answer on Deletions, Moves and Failures, after *Sync now*, *Pause*, *Add an account* and *Send request*. The result is plain text, so a screen reader says nothing. On Finish a screen-reader user reaches *Yes, end email* without having heard *"You cannot undo this."* The buttons that take two presses disarm after 5 seconds (`components/queues/primitives.tsx:277`), which WCAG 2.2.1 does not allow without a way to take longer.
- **Proposal:** one CSS rule, `scroll-padding-top`, in the app and on the site. One shared button for "working" that keeps focus. Finish's questions built as the question on *Close this organisation* already is. A status line for results. No 5-second timer: disarm on leaving the button and on Escape.
- **Touches:** the accessibility statement, *"Errors and waiting messages are announced."*
- **Test:** the suite's group *a new screen's heading takes focus* gains these presses. Shift+Tab from the foot of Billing asks at each stop whether the control can be seen.
- **Built 2026-12-27, the first rule only**, outside step A and beside it. The app's bar says how high it is drawn (`--bar-height`, measured, because it grows with a long name and with larger text), and whatever is scrolled to inside the page keeps that distance from the top. It is a distance on the thing and not a padding on the page: a card that a link names already keeps one of its own (`scroll-mt-20`), and a padding added itself to that, which the suite's *a card a link names is brought to the top of the screen* noticed. On the site every link keeps 5rem, as its headings already did. The walk is on a migration's page, at a desk and on a phone with a keyboard, in a window lower than the page: before the rule three stops and six were under the bar, and nine on the site's home page. Billing is not walked: with the suite's answers it draws too few controls. The site's phone menu still does not close on Escape. It opens without a script (0152 T2), and closing it on a key takes one, so that is the owner's to decide.

#### F36. Seeing: pale field edges, large text on a phone, Windows high contrast

Severity 3 · SEEN and measured by a helper, the colour READ by the lead · S to M · a builder's, with the owner's eye on the look · task T17
- **What a person meets:** a text field's edge is `#d3cdbf` on white, between 1.3 and 1.75 to 1 on 236 of 288 fields (`apps/web/src/index.css:91`). WCAG 1.4.11 asks 3 to 1. A relative's pages do this right. With text at 200% on a phone, *Klaarzetten* covers *Terug*, the Report's numbers run into each other, and the bar takes up to 297 of 844 pixels. On the site the body text is set in pixels, so the sentences do not grow at all. In Windows' forced colours the first two forms draw no focus ring.
- **Proposal:** one rule for field edges, in the darker grey the palette already has. The step's button row wraps. The bar stays in place only on a tall enough window. Sizes in rem on the site. An outline in forced colours.
- **Test:** the suite's phone cases once more at twice the text size.

#### F37. The accessibility statement says "no known problem"

Severity 2 · SEEN · S · the owner's yes · task T17
- **What a person meets:** *"the site and the app do not yet meet it in full (see Known gaps)"*, and under that heading *"We know of no problem that we have not fixed yet."* (`site/pages/en/accessibility.md:24-26`, `:70`). Its numbers for link pages hold on a person's link and not on a migration's own grant link. Three screens keep the English tab title *"Ownpace - Sovereign Data Migration"* in Dutch: the acceptance screen, an invitation, page not found. Every screen of *Start a migration* is titled *Migraties*.
- **Why it matters:** the statement's worth is that it can be checked. Its frankness elsewhere is a strength.
- **Proposal:** list the gaps of 35 and 36 until they are mended. A title for each screen.
- **Test:** `site/an-accessibility-statement.unit.test.ts`: "none" only while the suite's list of known violations is empty.

### Across the journeys: the words

#### F38. One thing, several words

Severity 2 · SEEN, each on a screen · S to M · the owner's yes, the glossary is the owner's · task T8
- One act, three words on one screen: *"Koppelt u Google…"*, *"Uw accounts verbinden"*, *"3 aanmeldingen"* (step 4 of *Start a migration*). The review would keep *verbinden* for the account and *aanmelden* for what a person does at Google, and drop *koppelen*. A relative's pages add *toestemming*, *toegang* and *koppeling* for the same thing.
- The new place: *het nieuwe systeem*, *bestemming*, *doelsysteem*, *nieuwe aanbieder*, *nieuwe account*, and in English also *new home* and *target*. In the screens' Dutch sentences the review counts *het nieuwe systeem* 89 times, *bestemming* 31, *nieuwe account* 13 and *nieuwe aanbieder* 9. The glossary's pair for a member's screens is *het oude systeem* / *het nieuwe systeem*, and the owner read those words again on 2026-11-08 (plan 0159, follow-up 18). A relative's pages say *uw oude account* / *uw nieuwe account* (plan 0176). So the first step needs no decision: outside the heading *Bestemmingen*, the words *bestemming*, *doelsysteem*, *target* and *new home* go. The second step is question 10. The review would use the relative's pair on every screen, because *systeem* is the machine's word. That goes against the glossary's row, so it is the owner's.
- *de Alpha* and *de Alpha-fase* on one page (Billing, the site's top line, the access mail).
- English: *tier*, *plan* and *package* for what Dutch calls *pakket* throughout.
- *kopiëren* and *migreren* on one screen: *"er wordt niets gemigreerd vóór Starten"* beside *"3,2 GB te kopiëren"*. The owner chose *migreren* for members on 2026-10-10 and *kopiëren* for a relative, because *migreren* sounds as if the mail goes away. The member who signs up is as easily frightened. The review would say *de migratie* for the thing and *kopiëren* for what happens to the mail, everywhere.
- *Verificatie* on the screen, *de controle* in the mail's subject.
- *u heeft* four times where the house form is *u hebt*: *"Heeft u al een account?"* on the sign-in and the request page, once on Billing and once in the invitation mail (`strings/sign-in.ts:276`, `387`, `strings/billing.ts:317`, `notifications.ts:1765`). And *op uw eigen tempo* in the Alpha's welcome and the access mail, where the site says *in uw eigen tempo*. The welcome is the owner's own sentence, so that one is the owner's to keep.

Dutch that reads as translated, with how a Dutch reader would say it:

| On the screen | Better |
|---|---|
| *Vul stap voor stap in.* | Werk ze van boven naar beneden af. |
| *Uw bron wordt gescand (alleen-lezen)…* | Wij tellen wat er op het oude systeem staat. Er verandert niets. |
| *Hiervan is geen bestand te migreren, alleen een weergave van Google.* | see finding 14 |
| *5 in nieuwe poging* | 5 worden opnieuw geprobeerd |
| *Migreren gaat verder zodra die reset.* | Het gaat verder zodra de limiet weer vrij is. |
| *Verwijdert enkel instellingen en registratie van uw migratie in Ownpace, niets bij uw bron of bestemming.* | Dit verwijdert alleen de migratie uit Ownpace. Uw mail en bestanden blijven staan, op het oude en op het nieuwe systeem. |
| *Ownpace is gedurende de Alpha-fase enkel op uitnodiging.* | Ownpace is in de Alpha. Meedoen kan alleen op uitnodiging. |
| *Wacht op haar beurt* | Is nog niet aan de beurt |
| *Degene die gemigreerd wordt, heeft … de toegang ingetrokken* | Anna heeft de toegang ingetrokken (the person's name) |

Five shapes give the Dutch away as English in Dutch words. A Dutch reader hears them at once:

- **A thing or a verb that acts.** *"Afronden stopt het migreren en het rapporteren"*, *"niets meldt het"*, *"Geen link bereikt {provider}: meld u samen met {person} aan."* (`strings/finish.ts:175`, `272`, `strings/start.ts:320`). Dutch says who does it: "Bij {provider} werkt een link niet. Meld u daar samen met {person} aan."
- **One person called *zij* and *hun*.** *"Typ eerst hun adres."*, *"Hun pagina werkt niet meer. Maak een nieuwe als zij hem nog nodig hebben."* (`strings/start.ts:325`, `strings/people.ts:249`). Dutch has no *they* for one person, so this reads as a woman or as several people. Better: "Typ eerst het adres van {person}." *"Zij zelf, met een link"* on the same screen is the owner's own wording, so that one is question 9.
- **The past tense where Dutch uses the perfect.** *"U vroeg Ownpace om toegang."* opens the yes mail (`notifications.ts:1742`). Better: "U hebt Ownpace om toegang gevraagd."
- ***Kon* with nobody in front of it**, 17 times. *"Kon deze persoon niet laden."* (`strings/people.ts:312`). Better: "Het is niet gelukt om deze persoon te laden."
- **A saying carried over word for word.** *"Het oude account blijft het nieuwe voeden"* (`strings/migrations.ts:942`), *"sommige dingen overleven de oversteek niet"* (`site/copy.mjs:671`). Better: "Nieuwe items uit het oude account komen ook in het nieuwe." and "niet alles kan mee".

English that follows the Dutch word for word, or keeps the software's own words:

| On the screen | Better |
|---|---|
| *Is your destination not empty? Then choose a target folder.* (the Alpha guide, `site/pages/en/alpha-guide.md:54`) | If your destination is not empty, choose a target folder. |
| *With it you confirm that the address is yours.* (the yes mail, the invitation, the card) | Type that code to confirm the address is yours. |
| *Stopping is allowed.* (a relative's page, after they stopped) | It is fine to stop. |
| *Whoever has the code is let in.* | Anyone who has the code can get in. |
| *What this month bills* | What you pay this month |
| After a press on Deletions: *Removed from the target with no recovery path from here.* | Deleted on the new system. Ownpace cannot bring it back. |
| After a press on Failures: *Attempts reset and cursors cleared; the next scheduled pass will try again.* | The next pass tries this item again. |
| *Left behind for good: no further retries, and excluded from the verification gate.* | This item stays behind for good. It is not tried again, and the check no longer counts it. |

The question followed by *Then* stands 31 times in the English, 13 of them in the Alpha guide, which says of itself that it is a translation (`site/pages/en/alpha-guide.md:2-6`). The last three rows come after the one press that deletes something. Their Dutch was rewritten for the reader, and the owner read it on 2026-11-08, so the Dutch stays. The English was kept *"word for word what they sent before"* (`packages/shared/src/operating-contract.ts:744-746`, `766`, `803`, `809`).

- **Test:** the guard `a-word-nobody-says.unit.test.ts` gains the words a member's Dutch should not hold (*doelsysteem*, *doelserver*, *bron* in a sentence, *koppeling*).
- **The first batch is built on 2026-12-28 (T8), with three differences.** (1) **A guard of its own.** `a-word-nobody-says` finds keys no screen says, which is another question. The words that went are held by `apps/web/src/i18n/one-word-for-one-thing.unit.test.ts`, which reads the Dutch of the dictionary and the informal twins and names, for each rule, the keys it leaves alone and why. It grows with each batch. (2) ***Koppelen* stays in three places.** *Cirrux Drive loskoppelen* is another act and natural Dutch. The Alpha's line above a Google card names the tester guide's part by its own title, *Als u Google koppelt*, and that title is the site's (T24). And the legal texts call a connection *een koppeling* twenty-four times, which is not a builder's to change. (3) **The Dutch refusal of the server** for texts not accepted said *"de voorwaarden gedurende de Alpha-fase"* and *accepteren*. It names the text by its title and says *aanvaarden*, as the screen does. **Built:** *"{person} zelf, met een link"* with *"Die persoon zelf, met een link"* until there is a name, and the line under it. *"de persoon heeft dit account zelf verbonden"* in five sentences, which also lost *hun* and *zij* for one person. *"de verbinding"* in two, with the twin of a person's page and the yes mail. *de Alpha* in the visitor's line, the line that nothing is charged, the mails' welcome and the site's copy of the two lines. *"in uw eigen tempo"* in the welcome and the mails.
- **The second batch is built on 2026-12-28 (T8): the old and the new account, with four differences.** (1) ***The* old account on a member's screens, and not *your*.** Q10's answer was written down here as *uw oude account* on every screen. A member often starts a relative's migration, and then the account is not theirs. So a member's screens say *the old account* / *het oude account*, as the Finish page has since T1, and a person's own pages keep *your* / *uw*. Two sentences that already said *your old account* keep it, and their twin for the new place follows them: *"It happened at your new account."* (2) **What acts is the provider.** *"In het nieuwe account weigerde dit delen"* is not a sentence. Where something refuses, answers, lists, keeps a bin or sets a limit, the sentence says *the new provider* / *de nieuwe aanbieder*, which the screens already said in nine places. The place stays the account. The glossary's row says which is which. (3) **The server's sentences follow where a screen shows them as its own.** Every server sentence that has a Dutch half changed, with the English beside it: the refusals on the sharing checklist, the lines a press leaves on Deletions and Moves, what a queue's fold explains, the scope of what is copied, the permission report and the mails. Text the server writes in English only was swept for *system* and keeps *source* and *target*: the migration report, the runbook for distribution lists, the operating contract for agents, the fold *Technical details* and the logs. Those are the API's own terms, and an agent reads them. One stored reason, why a shared address could not be told apart, keeps *the source* too, because a decision's row holds it. (4) **The guides' own prose is not done.** Twenty guides quote the app's labels and sentences as they now read. What the guides say in their own words still says *destination* some seventy times and *source* some thirty. That is a batch of its own. **Kept on purpose:** the Accounts page's two lists and its question, *Source or destination?* · *Sources* · *Destinations*, as F38 proposed for the heading. The sentence that names the appliance's mapping file by its fields. The messages about a mapping file's missing credentials, which name its `source`. And the site's *your new home*, which is the site's word and T24's. **Built, some of the sentences:** *"Counting what is in the old account. Nothing changes there."* / *"Wij tellen wat er in het oude account staat. Daar verandert niets."*, where it said *Scanning your source (read-only)…*. *"This removes only the migration’s settings and record from Ownpace. Nothing in the old account or the new account is touched."* / *"Dit verwijdert alleen de instellingen en de registratie van de migratie uit Ownpace. In het oude en het nieuwe account verandert niets."* *"What can the new provider confirm?"* / *"Wat kan de nieuwe aanbieder bevestigen?"* *"Refresh from the old account…"* / *"Opnieuw inlezen uit het oude account…"* **The test** is `one-word-for-one-thing.unit.test.ts`, as for the first batch: it holds both languages, and names the keys it leaves alone.
- **The third batch is built on 2026-12-28 (T8): *kopiëren* for what happens to mail and files, with four things kept and one found.** The rule is the review's: *de migratie* for the thing, *kopiëren* for what happens to an item. So the stage reads *Wordt gekopieerd*, the count *{n} gekopieerd*, the page of failures *Kon niet worden gekopieerd*, the hold *Het kopiëren is gepauzeerd*, and the line before Start *er wordt niets gekopieerd vóór Starten*. English said *copied* in most places and says it in all: *What is copied, and what is not*, *Not copied yet*. **Kept, each for a reason the guard records with the key.** (1) **What a person does as a whole stays *migreren*:** *Wilt u migreren?*, *Wat wilt u migreren?*, *Welk account verlaat of migreert u?* That is the product's own name for the act, and nobody hears in it that mail goes away. (2) **An account or a person that is migrated:** *het account dat u migreert*, *degene die gemigreerd wordt*. The second is on F38's list of Dutch shapes and needs the person's name, which is the next batch. (3) **The button *Migreer zonder dit item*** and the sentence that names it. There the migration goes on, without one item. (4) **Billing's own numbers.** The conditions count a package in *gemigreerde gegevens*, in English *data moved*, and they are version 1.0. Billing says the conditions' word for what it counts, so that a bill and the text that explains it read alike. What happens to an item on that page is still *kopiëren*. **Found, and left as it was:** `a-persons-pages-say-kopieren.unit.test.ts` holds that the sentences only an old link's page says keep *migreren*, *as the owner read it*. Three of them were changed here for an hour and put back. **Also in this batch:** two sentences said *your old server* and *your new server* for the two places, on a screen that says *your old account* beside them. They say account. Sharing rights *gaan niet mee*, where it said *worden niet gemigreerd*: nothing copies them, so *gekopieerd* would be wrong. One line about who else could read a Gmail address says in Dutch what its English says, that this stops working *zodra u bent overgestapt*. It said *zodra de mailbox is gemigreerd*. **The home page's picture of the app** is taken again by its own script, because the stage chip is in it. It was taken with the font the old pictures had. It also shows the button *Dit ben ik* and its line, which the app has had for a while and the old picture was taken before. That is put to the owner in the pull request.
- **The fourth batch is built on 2026-12-28 (T8): the Dutch shapes, with four differences.** (1) **Not the person's name in three sentences.** The table above gives *Anna heeft de toegang ingetrokken* for *Degene die gemigreerd wordt, heeft … de toegang ingetrokken*. The hub's line, the line on Confirmed and the line about grant links are given no name by their pages. They say *De persoon van wie het account is*, which the privacy policy says of the same person, and the server's refusals say it too where two said *degene van wie het account is*. A name there is a change to what each page passes, so it is T10's. Where the page had the name it is used: *Het adres van {person} bij {provider}*, *Typ eerst het adres van {person}.*, *De accounts van {name} verbindt u op de pagina Accounts.*, *Alleen {name} kan u opnieuw uitnodigen.* (2) **A label says *Niet …*, as the style note has it.** *Niet gelezen*, *Niet gekopieerd*, *Niet meegekomen*, *Niet te verifiëren*, and *Uitvoeren mislukt {when}* for a check that could not run. *Niet geverifieerd* is the chip for a check that was off, so the one that could not run is *Niet te verifiëren*. Each is a word on a screen the owner has read, so the pull request lists them first. (3) ***Zij*, *hun* and *hen* stay for more than one.** Thirteen sentences mean owners and administrators, the guests of an appointment, everybody a file is shared with, the copies or the kinds of data. The guard names each. A rule for the three words in general could not be precise, so the guard reads every sentence that says one and holds the list. (4) **Found on the way.** *U koos {tier}: deze maand …* joined two sentences with a colon that the style guard had not counted, because its first half was three words. The rewrite in the perfect was four, and the guard refused it. It is two sentences now. And *zodra die reset* stood on a person's own page after the third batch took it from the member's: both say *zodra de limiet weer vrij is*. **Not built:** *5 in nieuwe poging* (a plural in code, T10), the site's *en dat u aan hen betaalt* for one provider (T24), and the legal texts.
- **The fifth batch is built on 2026-12-28 (T8): the guides' own prose.** The labels a guide quotes in bold followed their screens in the earlier batches. This is the prose around them. (1) **A card is for the old account or for the new one.** The guides spoke of a card *als bron* and *als doel*, and of *een CalDAV-doel*. They say *voor het oude account*, *voor het nieuwe account* and *een CalDAV-account*, in English *for the old account* and *a CalDAV account*. A heading's anchor stays, so every link to it holds. (2) **The Accounts page keeps its two lists,** as it does on the screen: a guide that sends a reader there says *kies bij **Bron of bestemming?** **Bestemmingen***. (3) **The verb follows the screens' rule.** A file *wordt gekopieerd* and a round *kopieert*. A person *migreert*, and an account is migrated. *De persoon die u migreert* is *de persoon van wie het account is*, as the fourth batch has it. (4) **Trying a provider.** *Bestemmingen uitproberen* is *een nieuwe aanbieder uitproberen*: what a person tries is the provider, and what a migration writes to is the new account. A guard reads the prose of every guide in both languages and holds these rules. The site's own tester guide is the site's batch (T24).

#### F39. In places the words sound written by a machine

Severity 2, and 3 where a screen asks for trust · SEEN and counted · M · the owner's yes on the style note, the rewriting is a builder's · tasks T9, T10
- **Where:** everywhere there are words, in both languages. Counted on the screens (`apps/web/src/i18n/strings/*.ts`), the site (`site/copy.mjs`, `site/pages`) and the mails (`packages/shared/src/notifications.ts`).
- **What a person meets:** what the words say is good. They are concrete and honest, and there is no sales talk: the review looked for *seamless*, *effortless* and *robust* and found none. The machine sound is in the shape of the sentences.
  - **The long dash.** The screens hold about 3,400 pieces of text: a hint, a message, a line under a button. 100 of them carry one. So does the first sentence of the site in both languages (`site/copy.mjs:82`, `465`), and so does every mail subject: *"Ownpace — een migratie wacht op u"* (`packages/shared/src/notifications.ts:1396`, and the thirteen subjects around it). On a relative's page the same aside comes four times in each language: *"niemand — niet de organisatie, niet Ownpace — ziet uw wachtwoord"* (`strings/grant.ts:354`, `356`, `388`, `414`).
  - **The semicolon.** 294 of those texts. On Finish it is one in five: *"Afronden stopt het migreren en het rapporteren; doorloop de stappen in volgorde."* (`strings/finish.ts:175`). Nobody talks in semicolons.
  - **The Dutch marks are the English ones.** The review compared the two languages text by text. All 49 Dutch texts with a long dash have one in their English twin, and so do 123 of the 151 with a semicolon. The Dutch was translated mark for mark. Dutch screens hardly use either.
  - **The colon that joins two sentences.** About 220 times. *"Gaat er mail mee, laat Mailserver dan ingevuld: een account dat zonder Mailserver is bewaard, omvat geen mail."* (`strings/connect.ts:1444`).
  - **Comfort by saying no twice.** *"Er is niets mis en er gaat niets verloren."*, *"Er is niets misgegaan en er gaat niets verloren"* and *"Er gaat niets verloren."* stand within ten lines of each other on a relative's progress page (`strings/migrations.ts:839`, `833`, `834`). The mail that a migration waits for the person does it three times in two sentences: *"dat is normaal, er is niets stuk"* and then *"Er gaat niets verloren, en in geen van beide accounts is hierdoor iets veranderd."* (`notifications.ts:1797`, `1801`). The site opens with *"Geen weekend waarin alles af moet. Niet alles in één keer."* and adds *"geen offerte, geen verkoopgesprek"*.
  - **Mottos where a plain sentence is wanted.** On the site: *"U bepaalt wanneer."*, *"Gratis is gratis."*, *"Europees, tot op de bodem"*, and in English *"We do not take money from inattention."* (`site/pages/nl/hoe-het-werkt.md:56`, `site/copy.mjs:692`, `661`, `369`).
  - **Capitals for stress.** *"dit SOORT bestand"*, *"De controle is NIET geslaagd."*, *"onze REGISTRATIE van de migratie"* (`strings/migrations.ts:910`, `notifications.ts:1725`, `packages/shared/src/erasure-scope.ts:95`). A person stresses with the order of the words.
  - **A footer nobody would say.** The summary mail ends on *"U ontvangt dit omdat u ingesteld hebt staan een samenvatting te willen ontvangen. Open de app om actie te ondernemen."*, in English *"You are receiving this because you configured to receive a summary."* (`notifications.ts:473`, `454`). Better: "U krijgt deze samenvatting omdat die voor uw organisatie aanstaat. Wilt u dat anders? Open Team in de app." / "You get this summary because it is turned on for your organisation. To change that, open Team in the app."
  - **Hints that run on.** A single sentence is seldom long: 125 of about 4,900 pass twenty-five words. The blocks are long. 170 hints hold more than forty words, and 62 of those are in the words for connecting an account (`strings/connect.ts`). Six run past a hundred. One of them stands under a single field on the sharing screen (`strings/organisation.ts:184`, `473`).
  - **The guides.** The English guides carry 135 long dashes, 35 of them in the Google guide (`docs/guides/en/google.md`). The Dutch guides carry 31: one in nearly every title, and 16 in the Microsoft guide.
  - **One file has none of it.** `strings/gifts.ts` holds 135 sentences without a dash or a semicolon, and it reads as if someone is talking to the reader. The house can do it.
- **Why it matters:** people know this sound by now. When they hear it they stop believing that somebody means what is written, and that costs most where a screen asks for trust: a password, a permission, the stop. There is a plain reading reason too. A semicolon or an aside between dashes puts two thoughts in one sentence, and on a phone a reader takes one at a time. And a denial names the fear. Three times "nothing is lost" makes a calm reader wonder what could be.
- **Proposal:** three things, in this order.
  1. **A style note of one page, with the owner's yes once.** Eleven lines would do:
     - One thought, then a full stop.
     - No long dash and no semicolon.
     - A colon only before a list or an example.
     - Say what happens. Say what does not happen once, and only where the reader would worry.
     - No aside between dashes or brackets. Give it a sentence of its own, or leave it out.
     - Twenty-five words at most in a sentence on a screen.
     - One word for one thing (finding 38).
     - A number or a name where there is one: *7 dagen*, *Anna*, *Google*. No *enkele*, *men*, *het systeem*.
     - Write to one person, with *u* and *wij* and a verb that does something.
     - Write Dutch as Dutch and English as English. This is about the shape of a sentence: a translation carries the facts across and leaves the shape behind. It is not about single words. An English word that Dutch people use every day stays English in Dutch, such as *account*, *e-mail*, *link*, *app*, *update*, *back-up* and *tool*.
     - Read it aloud. If you would not say it across the table, write it again.
  2. **A guard that counts.** No long dash in a sentence on a screen, on the site or in a mail. No sentence that begins with *Kon*, no *u heeft*, no word in capitals for stress. Semicolons, colons that join two sentences, and hints over sixty words each get a number that may only go down, the way the word budgets of 0118 work. Then the next text cannot bring the habit back. Built on 2026-12-27 with one difference, which §8 explains: a sentence of more than twenty-five words is counted, and a text of more than sixty is not.
  3. **Rewrite first where trust is asked.** These ten are the ones the review would start with. The numbers are the English and the Dutch line. §11 has the rest, sentence by sentence: 80 in Dutch and 83 in English.
     - A card on the home page, *"Het is een migratie, geen kopie"* / *"It is a move, not a copy"* (`site/copy.mjs:317`, `657`). This one is more than sound. The first sentence of the same page says that Ownpace copies, and a relative's pages say *kopiëren* on purpose, because *migreren* sounds as if the mail goes away. A visitor who fears losing mail now reads that it is no copy.
       - EN: "It keeps copying until you switch. Most migration tools copy once and hand you the result. Ownpace goes on copying. Every change in your old account arrives in the new one, for as long as you want."
       - NL: "Het blijft kopiëren tot u overstapt. De meeste migratietools kopiëren één keer en geven u het resultaat. Ownpace gaat door met kopiëren. Elke wijziging in uw oude account komt ook in het nieuwe aan, zolang u wilt."
     - The site's first sentence (`site/copy.mjs:82`, `465`).
       - EN: "Ownpace copies your mail, contacts, calendar, tasks and files to a European provider you choose. After that it keeps the copy up to date until you decide to switch over. You can take weeks over it and do one thing at a time. Your old account stays as it is for as long as you keep it."
       - NL: "Ownpace kopieert uw e-mail, contacten, agenda, taken en bestanden naar een Europese aanbieder die u zelf kiest. Daarna houdt Ownpace die kopie bij, tot u besluit over te stappen. U kunt er weken over doen, stap voor stap. Uw oude account blijft zoals het is, zolang u het aanhoudt."
     - The promise on a relative's page, here for Google (`strings/grant.ts:70`, `354`, and the two like it for Microsoft and Dropbox). *Read-only.* / *Alleen lezen.* stays as the opener, as the glossary asks.
       - EN: "Read-only. Ownpace cannot delete or change anything in your account. You sign in on Google's own page. Nobody else sees your password. The organisation does not, and Ownpace does not either." Built with *"You sign in to Google yourself, on Google's own page"* kept as it stood: that the person signs in themselves is a fact of the box, and a test holds it.
       - NL: "Alleen lezen. Ownpace kan in uw account niets verwijderen of wijzigen. U logt zelf in bij Google, op de pagina van Google zelf. Niemand ziet uw wachtwoord. De organisatie niet, en Ownpace ook niet."
     - Under *"Het kopiëren ligt stil terwijl we de dienst bijwerken"*, on a relative's progress page (`strings/migrations.ts:330`, `839`).
       - EN: "Copying carries on by itself when the update is done. What was copied is still there."
       - NL: "Het kopiëren gaat vanzelf verder als de update klaar is. Wat al gekopieerd is, staat er nog."
     - The daily limit, same page (`strings/migrations.ts:323`, `833`). The first sentence is pinned as the owner's own words and stays. Only the pair of denials goes.
       - EN: "The limit belongs to your old provider, not ours. Going past it can lock you out of your own mailbox for about a day, so copying stops before that happens. The next round carries on where this one stopped."
       - NL: "Deze limiet is van uw oude aanbieder, niet van ons. Gaan wij eroverheen, dan kunt u ongeveer een dag niet in uw eigen mailbox. Daarom stopt het kopiëren al eerder. De volgende keer gaat het verder waar het was gebleven."
     - The same limit for a member (`strings/migrations.ts:402`, `892`).
       - EN: "This account has reached what its provider allows in one day. Copying carries on tomorrow. You do not need to do anything."
       - NL: "Dit account heeft bereikt wat de aanbieder op één dag toestaat. Morgen gaat het kopiëren verder. U hoeft niets te doen."
     - Why a progress link may last longer (`strings/people.ts:55`, `245`). The Dutch here says something else than the English: *"nooit gevoelige of inhoudelijke informatie"* where the English names folder names, file names and subjects.
       - EN: "The page shows numbers and progress. It shows no folder names, no file names and no subjects. That is why this link may last longer. You send it yourself and you can take it back whenever you like. An account that is not Google's can have one too. It shows progress and asks for no password."
       - NL: "De pagina toont aantallen en voortgang. Namen van mappen, namen van bestanden en onderwerpen van mails staan er niet op. Daarom mag deze link langer geldig zijn. U stuurt hem zelf, en u kunt hem altijd weer intrekken. Zo'n link kan er ook zijn voor een account dat niet van Google is. De pagina toont dan alleen de voortgang."
     - Invitations that go out when something is shared (`strings/organisation.ts:184`, `473`).
       - EN: "Your new provider mails an invitation to each person as soon as something is shared with them. You cannot take that mail back. So you confirm each address here, one at a time. Ownpace fills in the address the old account had. You decide whether it is still right. If someone has moved to a new address too, change it. An address you confirm is remembered for that person's other rows in this migration."
       - NL: "Uw nieuwe aanbieder mailt iedereen een uitnodiging zodra er iets met hen wordt gedeeld. Die mail kunt u niet terughalen. Daarom bevestigt u hier elk adres apart. Ownpace vult het adres in dat bij het oude account bekend was. U beslist of dat nog klopt. Heeft iemand zelf ook een nieuw adres? Pas het dan aan. Een adres dat u bevestigt, onthouden wij voor de andere regels van die persoon in deze migratie."
     - What cannot come along, on the site (`site/copy.mjs:333`, `671`).
       - EN: "Providers differ, and not everything can come along. Whatever cannot be moved is listed for you, with the reason."
       - NL: "Aanbieders verschillen, en niet alles kan mee. Wat niet mee kan, ziet u in een lijst, met de reden erbij."
     - The prices, in the line under the site's first sentence (`site/copy.mjs:90`, `470`).
       - EN: "Every price is on the pricing page. You need no quote and no sales call."
       - NL: "Alle prijzen staan op de prijzenpagina. U hebt geen offerte of verkoopgesprek nodig."
- **Touches:** no statement changes. The legal texts carry the dash as well (35 in each privacy text). They are version 1.0 and the owner's, and a legal text may sound like one. The review would leave them.
- **Test:** the guard beside `a-word-nobody-says.unit.test.ts` fails on a long dash in any sentence and holds the three counts. Reading aloud stays a person's job: before a release, one tester reads five new sentences out loud.

#### F40. The guide a stuck person opens is thirty phone screens, written for an administrator

Severity 3 · SEEN (the Google guide on a phone, in both languages) and READ · L · a builder's, then the owner's reading (plan 0148 T0) · task T19
- **Where:** *Hulp*, then *Handleidingen*, and *Lees de volledige handleiding* under the steps of an account card (`strings/connect.ts:1275`). Fifteen guides in each language (`docs/guides/nl`, `docs/guides/en`).
- **What a person meets:** on a phone the Dutch Google guide is about 5,000 words and thirty screens long, with 47 fragments of code. Its first line is *"De Microsoft-tegenhanger van deze handleiding is de Microsoft-handleiding."* The second paragraph is about *"een eigen oauth-app"*. Under *Koppelen* it says *"Elke kaart vraagt het adres van het account, onder Gebruikersnaam, en een Refresh-token"*, and that *"de test leest het één keer, via precies wat een ronde zou opbouwen"* (`docs/guides/nl/google.md:3`, `5`, `15`). The English one also argues like an essay: *"and — the one that actually hurts — expires every refresh token after seven days"* (`docs/guides/en/google.md:204`), *"The good news is that revoking one is surgical."* (`docs/guides/en/apple.md:136`).
  - One guide shows how it can sound. *Uw adres verandert* is eight screens, has no code, and says *"Niemand weet uit het hoofd bij wie het eigen adres bekend is. Op deze vier plekken ziet u het."* (`docs/guides/nl/new-address.md:30`).
- **Why it matters:** a family tester opens a guide at the moment they are stuck on connecting, which is the owner's first worry. They need to know what to have ready, what to press, what they will see at Google, what to do when it fails and how to stop. All of that is in there, between the scopes and the delegation that a Workspace administrator needs. Somebody in trouble scans a page. They do not read thirty screens.
- **Proposal:** do not polish these guides sentence by sentence. Give each one a first screen for the person who connects a single account, with the same five headings everywhere: *Wat u nodig hebt*, *Wat u aanklikt*, *Wat u bij {provider} ziet*, *Als het niet lukt*, *Stoppen*. In English: *What you need*, *What you press*, *What you will see at {provider}*, *If it does not work*, *Stopping*. Write that screen in the voice of *Uw adres verandert*. Put all that is for an administrator (an own app, scopes, delegation, server addresses) under one fold at the end, *Voor beheerders* / *For administrators*. Start with Google, Microsoft and Apple.
- **Touches:** plan 0148 set this aim on 2026-10-17, "a guide written for the person using it". Its T0, the owner's reading of the Dutch card guides, is still open. This is what that reading would meet.
- **Test:** `apps/web/src/pages/a-guide-for-every-card.unit.test.tsx` gains two checks: each guide begins with the five headings, and its first part holds no code and stays under 400 words. The guard of finding 39 also runs over the guides, with a number for each guide.

### Smaller findings

Letters, so that they are not taken for the forty. Tasks: a, b, f, g, j, k and l are in T7. c, d, e, h, i and o are in T18. m and n are in T23. p and q are in T21.

| # | Where | What a person meets | What to do | Sev · size · whose |
|---|---|---|---|---|
| a | The door of a code, step 3 | A missing Yes or No is said only by the browser's own bubble, at a box one pixel wide (`pages/CodeDoor.tsx:330-333`). What a yes does (the address goes on Google's list) is explained after the code is used | The page's own sentence: "Choose Yes or No." / "Kies Ja of Nee." Under the question: "If you say yes, we put this address on a list that Google keeps for Ownpace's test phase." / "Zegt u ja, dan zetten wij dit adres op een lijst die Google bijhoudt voor de testfase van Ownpace." | 3 · S · builder |
| b | Request form | The notice about what is kept stands under the button in 12-pixel grey (`pages/RequestAccess.tsx:410`, `:424`). English says "Nothing else is sent here", Dutch does not (`strings/sign-in.ts:187`, `:352`). The form asks for an organisation and offers "for a business" while the Alpha takes private persons only | Notice above the button. One sentence in both languages: "We send our answer to this address." / "Wij sturen ons antwoord naar dit adres." Leave "business" out during the Alpha | 2 · S · builder, the owner's yes |
| c | Before Start | Six things the limitations page says stay behind are not in the app's own list: mail filters, signatures and out-of-office replies, calendar colours, comments and earlier versions, single files others share in Drive, two files of one name, Dropbox team folders (`packages/shared/src/scope-manifest.ts` names none) | Rows under *Does not migrate*, in the site's own sentences | 2 · M · builder |
| d | Migrations, the menu | *Wacht op u: 6* adds deletions and moves, which need nothing, to failures, which block (`apps/web/src/services/needs-you.ts:31-37`). A count that grows whenever somebody tidies their mailbox gets ignored | Count what stops or blocks. Say the rest beside it, quieter | 2 · M · the owner's yes |
| e | Cards and lines | *"412 van ~412"*: "about" beside two equal numbers | Once a first full pass is in: "Alle 412 gekopieerd" / "All 412 copied" | 2 · S · the owner's yes (the tilde is the owner's) |
| f | Progress page of a relative | *"{who} kopieert uw e-mail, agenda en bestanden"* whatever was asked (`strings/migrations.ts:801`). *"{organisation} leest dit account"* brings in a name the person never met (`:814`) | Name what was asked. Say "Ownpace reads this account … because you allowed it when {who} asked" | 2 · S · builder |
| g | Five greyed buttons | *Add person*, *Create grant link*, *Save this schedule*, *Invite*, *Close the organisation…* give no reason | A line under each: "Type a name first." / "Typ eerst een naam." and so on | 2 · S · builder |
| h | Signing in | Plain *Aanmelden* does not pass the chosen language to the sign-in service (`apps/web/src/services/oidc.ts:252`). The button does not say that the person leaves for another address and comes back | Pass the language. One line: "You sign in on our sign-in page and come back here." / "U meldt zich aan op onze aanmeldpagina en komt daarna hier terug." | 2 · S · builder |
| i | An invitation | The page names the organisation and the role, not who invited. Dutch asks *"Wilt u migreren?"* where English says *"Join if you want to migrate."* (`strings/sign-in.ts:297`, `:124`) | "Invited by {name}" / "Uitgenodigd door {name}" | 2 · M · builder |
| j | Sharing checklist | Rows show `read-write` and `read (group)` on a Dutch page | "mag wijzigen", "mag lezen" | 2 · S · builder |
| k | Report a problem | Dutch promises *"zo snel mogelijk"* (`strings/report.ts:163`). English does not, and the conditions promise no speed | "Wij lezen elke melding en antwoorden per e-mail." | 2 · S · builder |
| l | The access mail | The Dutch Alpha paragraph says *"voordat u iets verwijdert uit uw oude systeem"*. The English says to keep the old account (`packages/shared/src/notifications.ts:1734-1739`, `:1542-1546`) | "Houd uw oude account aan tot u hebt gecontroleerd wat er is aangekomen." | 2 · S · the owner's text |
| m | Home page | *"European, all the way down"* while the mail runs through Switzerland (privacy §7). The card *"It is not a backup service … a new migration you set up"* while Finish offers to keep copying on the same migration (`site/copy.mjs:334-335`). *"It is a move, not a copy"* beside a first line that says "copies" (`:317`) | One true sentence each. For the first: "Our mail goes through a provider in Switzerland. The privacy policy names everyone who touches your data." / "Onze mail loopt via een aanbieder in Zwitserland. De privacyverklaring noemt iedereen die bij uw gegevens komt." | 2 · S · the owner's yes |
| n | Privacy and terms on the site | Both say the Alpha conditions prevail. Neither links them | Make those words a link | 2 · S · the owner's yes |
| o | The legal texts | Words changed under version 1.0 on 24 and 26 December, after the launch of 22 December, with no note for somebody who accepted before (`site/legal/README.md:364-368`) | Keep 1.0, as the owner decided. Add a dated line of what changed under *Last updated* | 2 · S · the owner's yes |
| p | Pricing page and Start | The page opens on *Yearly* (the owner's D10) and draws *Small* as the chosen one. At Start the paid way is the only filled button (`components/PathsAtStart.tsx:160`, `:179`). The page itself says "We do not steer you either way" | Buttons of one shape. Look at D10 again: since then a year became credit that is not refunded | 2 · S · the owner's yes |
| q | After the Alpha: Billing | The withdrawal card starts about four and a half phone screens down, under the invoice form. The order button does not say that VAT is included. After the Alpha one Dutch screen says both *Small* and *Klein*, and shows two kinds of GB (3.2 and 3.4 for one mailbox) | Card under *What this month bills* while the 14 days run. "incl. btw" at the yes. One name, one unit | 2 to 3 · S · the owner's and a builder's |

**Built on 2026-12-28 (T7): a, b but for one part, f, g, j for calendars, k and l.**

- **a.** A question left open is the page's to say: *"Kies Ja of Nee."*, at the question, announced, with the focus on the first answer. Under the question, before the press: *"Zegt u ja, dan zetten wij dit adres op een lijst die Google bijhoudt voor de testfase van Ownpace."*
- **b.** What is kept stands above the button, in the page's own text size, with the policy's link. The line under the address box says the same in both languages: *"Wij sturen ons antwoord naar dit adres."* The English lost *"Nothing else is sent here"*, which stops being true once somebody is let in. **Not built: leaving *business* out.** The form itself offers no business. The site's estimate hands *"voor een bedrijf"* along in the note, and the owner reads that note to decide. Taking the words out would hide from the owner that a business asks. §6 puts it to the owner, with advice.
- **f.** A person's progress page names what their migrations copy: *"{who} kopieert uw e-mail en agenda naar een nieuwe aanbieder."* While nothing has started the page does not know what was asked, and keeps the owner's sentence of 2026-11-26 with its three kinds. Under an account: *"Ownpace leest dit {provider}-account voor het kopiëren hierboven. Dat stond u toe toen {who} het vroeg."* The organisation's name is no longer in it.
- **g.** *Persoon toevoegen*, *Toegangslink maken*, *Dit schema opslaan*, *Uitnodigen* and *Organisatie sluiten…* each say under them why they are pale, tied to the button, until the reason is gone: *"Typ eerst een naam."*, *"Zet eerst het vinkje hierboven."*, *"Kies eerst een ander schema."*, *"Vul eerst een e-mailadres in."*, *"Kies eerst wanneer de gegevens moeten worden gewist."* One small component draws the line, `PaleBecause.tsx`.
- **j.** A calendar's right is said in words, with the old system's own word after it: *"mag wijzigen (read-write)"*, *"mag lezen, als groep (reader)"*. The words are the reading that already judges the row (`calendarShareIn`), so nothing new is claimed. **A file's right keeps the old system's word alone.** Nothing in the app reads those apart, and a word of ours there would say more than the app knows.
- **k.** *"Wat is er aan de hand? Wij lezen elke melding en antwoorden per e-mail."* The owner chose *zo snel mogelijk* on 2026-10-18. It is changed under the owner's answer of 2026-12-27, and the pull request lists it.
- **l.** The Alpha paragraph of both mails ends: *"Houd uw oude account dus aan tot u hebt gecontroleerd wat er is aangekomen."* That is the sentence of the screen that asks for the yes. It is the owner's text of 2026-10-10, and the pull request lists it.

## 5. The work, in three steps

The order follows what a tester meets first and what the owner worries about most. Step A is words and small presses, small enough for the next alpha. Step B needs building. Step C is for after the Alpha, or before the first paid month. Inside a step the order is the order of the list. Each task names its findings in §4, and a finding carries its words, its files and its test.

### Step A: words, for the next alpha

Most of step A needs the owner's yes on the sentences and nothing else. No migration, no new door, no new table.

- **T1. Finish, and the minute after (F19 to F23).** Done when the Finish page says what switching over means before its first button, the two buttons of step 5 say what they do, a check that failed or never ran is said in the question itself, the screen after the press says that it worked with what stays and what is left to do, and the order of the seven steps is the same on the migration's page and on Finish. F23's four sentences on the Check page and in the report go with it. Q6 is answered: the question says that the check failed or never ran, the yes becomes *Toch stoppen*, and the person can still stop.
- **T2. A sign-in that Google ended, and a sign of life (F15, F16).** Done when a migration whose Google sign-in ended says so on the landing page and on the person's page, with the button that mends it, and when a migration that is copying shows that it is alive. Q2 is answered: for a sign-in that ended, the chip says *Wacht op u* in amber. *Mislukt* stays for what did fail. Built on 2026-12-28 (F15 and F16 say how).
- **T3. Before Start, and Pause (F12, F18).** Done when the last screen before *Starten* says what will happen and what will not, and the card of a paused migration says what paused means. Built on 2026-12-28 (F12 and F18 say how).
- **T4. Passwords (F8, F9).** Done when the account form says what an app password is before the box, a member who types a password is told where it goes and who could read it, and the words after a no at the provider say what happened and what to press. Built on 2026-12-28 (F8 and F9 say how).
- **T5. A relative's pages, the words (F24, F25, F26).** Done when the page after the provider's screen wraps the address a person must keep, says that there are ten minutes, and has a sentence for somebody who comes back to it. Also when the second day's link says where the person's own page is, and the first screen says in three short sentences what Ownpace does and does not do. The sentence that no person reads the mail is left out, by the owner's answer of 2026-12-27. The redirect itself is T15. Built on 2026-12-28 (F24, F25 and F26 say how).
- **T6. The yes at the gate, closing, Billing (F5, F28, F29).** Done when the screen that asks for the yes carries the Alpha's own facts in five lines, the end of the Alpha among them, when the closing screen says what §9 of the privacy policy says, and when Billing in a free Alpha reads as a measurement and shows no price as if it were owed. Q4 is answered: the five lines go on the screen right away, held to the conditions' own numbers by a test, with no lawyer's read first. The lawyer's pass that 0139 holds for the time before the first paid tier reads them with the rest.
- **T7. The request page, *Experimental*, and seven small ones (F4, F3, a, b, f, g, j, k, l).** Each is a sentence or a line under a button.
- **T8. One word for one thing (F38).** Done when the glossary has one word for each of the five things F38 lists and the strings follow it, and when the Dutch and the English shapes F38 names are gone from the screens a tester meets first. Q3, Q9 and Q10 are answered. So the glossary changes first, in three rows: *kopiëren* for what happens to mail and files on a member's screens too, *uw oude account* and *uw nieuwe account* on every screen, and *{person} zelf, met een link* where *Zij zelf* stands. The strings, the server's sentences and the tests that hold the old words follow in the same change.
- **T9. A style note, a guard, ten sentences (F39).** Done when the note of F39 stands beside the glossary with the owner's yes, a guard refuses a long dash in any sentence a person reads and holds the three counts so that they can only go down, and the ten sentences of F39 are mended in both languages. Q8 is answered with a yes that starts after the owner has read the note and those ten sentences once. The note is read and agreed, with one change to line 10: an English word that Dutch people use stays English. The ten sentences were not read one by one. On 2026-12-27 the owner said to build without that reading, so they go into a pull request that lists them.
- **T10. The sentences one by one (§11).** In batches, by the groups of §11, a relative's pages first. Each batch lowers the guard's numbers in the same change. The site's rows wait for T23.

### Step B: what needs building

- **T11. Connecting a Google account on a phone (F6, F7, F9).** Done when the address is typed once and carried to every card that needs it, the explaining text stands once, the boxes are 16 pixels and of the right kind for a phone's keyboard, and the answer after the provider's window is in view. Q1 is answered: a Google account asks once during the Alpha. That is live's own setting, `GOOGLE_ACCOUNT_SCOPE_CLASS=restricted` in its `.env` (`docs/managed-bring-up.md` §8e), and 0140 allows it only where live's own Google application carries the restricted scopes. It is the owner's step and no builder's. The screen that asks three times stays for a stack that does not declare it, so its address and its text are still mended.
- **T12. The Accounts page (F10, F11).** Done when a refused test leaves a button that can test again, the setup steps open beside the form and not in its place, *Verwijderen* asks first, and the chooser shows a family what a family picks before what an administrator picks.
- **T13. *Start a migration* remembers (F13, F14).** Done when a reload stays on its screen, the phone's Back goes one screen back, what is not a secret is kept for the tab, and the last screen can still choose how Google Docs come along. The default is decided: a format that can be edited.
- **T14. Deletions, Failures and Pause (F17, F18).** Done when keeping every copy is one press, the rows stand before the warning, the answer for all rows on Failures takes two presses, and a migration that copied before starts again without waiting for a count. That last one is decided: the owner's rule of 2026-10-03 keeps guarding the first start, and a continue after a pause starts at once.
- **T15. A relative's pages, the building (F24, F26, F27).** Done when the provider's screen ends on the person's own page, with the thanks on top, the link form asks for a name and a number, and the password card fits a long address at 320 pixels. One part is decided: after *not reachable* the box keeps what was typed, in the page's memory only, and it is emptied after every other answer as 0174 says.
- **T16. When something goes wrong, and the report (F32, F33, F23).** Done when a link in a mail opens its page after the sign-in, a migration's page tells a missing migration from a fault of Ownpace's and from no network, and the report is a page in the reader's language that can be printed.
- **T17. Accessibility (F35, F36, F37).** One CSS rule first, for focus under the bar that stays at the top. Then the shared button that keeps focus after a press and says its result. Then field edges, 200% and forced colours. The statement is brought to what is true in the same change.
- **T18. Policy gaps and small ones (F31, c, d, e, h, i, o).** Each is small. Three of them change what a text promises or what a screen can do about it, so those are the owner's yes.
- **T19. The guides (F40).** Google, Microsoft and Apple first. The owner's reading of the Dutch guides (0148 T0) comes after the first screen of each is written, not before.
- **T20. Into the browser suite (§8).** In the same change as the task that touches the screen, never after it.

### Step C: after the Alpha, or before the first paid month

- **T21. The bill (F30, p, q).** Nothing is charged during the Alpha, so nobody is harmed today. Before the first paid month the rule, the pricing page and terms §8 must say one thing. Q5 is answered: the decision's rule holds, so a month in which no migration runs costs nothing, and the code is brought to ADR-0014. Small finding p is answered too: the pricing page keeps opening on yearly, as D10 says, and no package is drawn as the chosen one.
- **T22. The mails (F34).** Subjects that name who and what, a link in the first-copy mail and in the summary, and three mails a customer does not get today.
- **T23. The site's copy (F1, F2, F3, m, n).** Words only. They wait for the owner's reading of the site (0152 T0), not for a builder.
- **T24. Pointers.** One link for the whole journey is decided in 0176 T4 and not built. It ends F24 and F25 at the root. Q7 is answered: it is built before more testers come in, right after the redirect of T15, in 0176's own plan. The walk on two phones with a screen reader is 0145 T10 and stays there. The label on destination cards is 0131's open question 5, and F3 is an argument for a yes.

## 6. The owner's questions

Eleven questions, each with the review's advice. T0 is their answers. A question names the finding it decides. The owner answered ten of them on 2026-12-27, on cards that gave each question two or three answers and room for other words. The answer is quoted as the owner picked it.

1. **Does live ask Google once or three times?** The review could not see live's setting. Plan 0140 records that in Testing a listed tester can grant the restricted scopes. Advice: let a Google account ask once during the Alpha. Three warning screens become one (F6).
   **Answered 2026-12-27:** *"Ask once"*. Live declares the restricted class, which is the owner's own step (§5, T11).
2. **The chip for a sign-in that ended: *Mislukt* or *Wacht op u*?** Advice: *Wacht op u* in amber, with the sentence of F15. The owner chose *Ligt stil* over *Mislukt* for a relative on 2026-12-23, for the same reason.
   **Answered 2026-12-27:** *"Wacht op u"*. For a sign-in that ended. The question asked about nothing else, so *Mislukt* stays for every other cause.
3. **May *kopiëren* be the word for what happens to mail on a member's screens too?** Advice: yes. *De migratie* stays the name of the thing (F38).
   **Answered 2026-12-27:** *"Yes, kopiëren"*. The glossary's row of 2026-10-10 changes.
4. **May the acceptance screen sum up the conditions in five lines, the end of the Alpha among them?** Advice: yes, and let the lawyer read those five lines once (F5).
   **Answered 2026-12-27:** *"Yes, right away"*. The five lines go in with the next alpha, held to the conditions' own numbers by a test, with no lawyer's read first.
5. **The data floor after the last migration ends: the decision's rule or the code's?** Advice: the decision's. It is what the pricing page and the terms already promise (F30).
   **Answered 2026-12-27:** *"The decision's rule"*. A month in which no migration runs costs nothing.
6. **A failed check: say it, or block the stop?** Advice: say it and make the yes *Toch stoppen*. No hard block, because the mail is still in the old account (F20).
   **Answered 2026-12-27:** *"Say it, no block"*.
7. **One link for the whole journey (0176 T4): before more testers come in?** Advice: yes, right after the redirect of F24. It ends F24 and F25 at the root.
   **Answered 2026-12-27:** *"Yes, before more testers"*.
8. **May builders bring existing sentences to the style note of F39 without asking sentence by sentence?** The standing rule is that the words are the owner's (0159 D2). Advice: the owner reads the style note and the ten sentences of F39 once, says yes to the note, and a guard holds the rest. The rows of §11 that a test holds as the owner's own words stay questions.
   **Answered 2026-12-27:** *"Yes, after the note"*. The yes starts once the owner has read the note and the ten sentences.
9. **May *"Zij zelf, met een link"* get the person's name?** It is the owner's own wording of 2026-11-26, held by a test. Dutch has no *they* for one person, so on a screen that has just asked for one name it reads as "she herself" or as several people. Advice: *"{person} zelf, met een link"*, which becomes *"Anna zelf, met een link"*. The line under it then starts *"{person} verbindt de eigen accounts zelf"* (F38).
   **Answered 2026-12-27:** *"Use the name"*. The choice becomes *"{person} zelf, met een link"*, and the line under it *"{person} verbindt de eigen accounts zelf, zodat u de wachtwoorden nooit in handen krijgt. Waar geen link werkt, meldt u zich samen aan."* The rest of the owner's sentence stays as it is. The question stands on the screen where the name is typed, so until there is a name the choice reads *"Die persoon zelf, met een link"*. That fallback is new Dutch for the owner to read. The English keeps *"They do, with a link"*, because English has a *they* for one person. `apps/web/src/i18n/the-owners-words-at-the-door.unit.test.ts` holds the old wording and changes with it.
10. **One pair of words for the old and the new place?** The glossary has *het oude systeem* / *het nieuwe systeem* for a member and *uw oude account* / *uw nieuwe account* for a relative. Advice: the relative's pair everywhere. A family tester has an account and has never seen a system (F38).
   **Answered 2026-12-27:** *"Account everywhere"*. The glossary's rows change, and so do the queue lines the owner read on 2026-11-08.
11. **What have testers said so far?** The plans hold no tester's own words. Advice: ask each of them three things by mail. Where did you stop? What did you not understand? What frightened you?
    **Not answered yet.** The owner on 2026-12-27: *"I will tell you here"*, and later: *"Ill le you know feedback from testers later, when i have it. You do t wait for it."* What the owner tells goes into this plan as the testers' own words. Nothing waits for it.

**Asked later on 2026-12-27**, after the owner said: *"Anything I need to review, like texts/style notes, then show me / ask me."*

- **The order of §5.** *"Yes, the order is fine."*
- **The style note of F39, shown line by line.** *"Yes, with changes"*, and one change, to line 10: *"sounds great, but some words in Dutch are actually English and that's just fine. So be careful to 'overly translate' words towards Dutch that are normal to use the English terms within Dutch."* Line 10 in F39 now says that it is about the shape of a sentence and not about single words.
- **Should the pricing page still open on yearly (small finding p)?** Advice: open on monthly, because the page says it does not steer and a year is not refunded. **Answered:** *"Yearly, nothing pre-chosen"*. D10 stands. No package is drawn as the chosen one.
- **May a migration that copied before start again at once after a pause (F18)?** Advice: yes. **Answered:** *"Yes, at once"*. The rule of 2026-10-03 keeps guarding the first start.
- **May a relative's password box keep what was typed after *not reachable* (F27)?** Advice: yes, in the page's memory only. **Answered:** *"Yes, keep it then"*.
- **The ten sentences of F39.** Not read one by one. The first card that showed four of them was closed without an answer, and the owner then said to go on without it.

**Asked that night**, after the owner said: *"No, you continue autonomously with everything now. You have the style guide, so I guess you can continue? Any other questions?"*

- **How far does the work go?** Advice: build step A on a branch and wait there. **Answered:** *"Build and open PRs"*. Step A is built with its tests and opened as pull requests against `main`. The owner merges them once alpha.51 is tagged.
- **What happens to a sentence the owner wrote or chose, where the style note asks for another shape?** Advice: leave those alone and list them as questions. **Answered:** *"Change them, list them"*. They are changed with the rest. Each pull request has one list of them, the old words beside the new, so that the owner can put any of them back.
- **Does a relative's page get the sentence *"Bij Ownpace leest geen mens uw mail."* (F26)?** Advice: leave it out. It is a promise about what people at Ownpace do, and privacy §6 does not say it in those words for every provider. **Answered:** *"Leave it out"*.
- **Do Google Docs, Sheets and Slides come along as files that can be edited, unless a person chooses otherwise (F14)?** Advice: yes. **Answered:** *"Yes, editable by default"*. The decision on record is that they stay behind unless a person chooses (`docs/adr/OPERATIVE.md`, under ADR-0046). So T13 amends that decision in the same change that builds it.

**Met while building, on 2026-12-27, and not asked yet.** Two parts of F22 are a decision, and each has a rule on record against the other.

- **When is sharing carried across: before the switch, or after it?** The step list says after: *"een checklist voor na het afronden"*, and the step stays *Nog niet* until every migration has switched (0154 T4). The panel on Finish says before: *"Zet de rechten over voordat u de e-mailbezorging omzet"*, because rights added afterwards were missing for however long that took (0029 T4). A person reads both on the way to one press. Advice: before. The copy is already in the new account, so sharing it there breaks nothing, and the assistant who cannot open the shared calendar on Monday morning is the harm the panel names. Then the step's line says *"Wie bij de gedeelde mappen en agenda's kon. Deel ze opnieuw in het nieuwe account voordat u overstapt."*, and the step needs the person from the first copy on.
- **What does *Bevestigd* say before anything was read back?** It shows *Klaar* in green once the check passed, though nothing was read back and its button starts a job of hours. 0154 T4 means *Klaar* as "a list ready to read". Advice: *Kan, hoeft niet* in grey until a read-back has run, with *"Niet nodig om over te stappen. Duurt uren."* That needs the step list to know whether a read-back ran, which the progress read does not carry today.

**Met while building, on 2026-12-28, and not asked yet.** Three more, each on something only the owner can weigh.

- **A request that says *"voor een bedrijf"* during the Alpha (small finding b).** The Alpha is for private persons (Alpha §1). The request form itself offers no business. The site's estimate does, and hands its answer along in the note the owner reads. The plan proposed to leave those words out during the Alpha. That would hide from the owner that a business asks. Advice: keep the words, and say under the note, during the Alpha and only when the answers say business: *"Tijdens de Alpha kunnen alleen particulieren meedoen."* Or leave the choice off the site's estimate while the Alpha runs.
- **A mail on closing an organisation, and on reopening it (F28).** The terms say *"We confirm the closing"* (§11). Today the screen confirms it, and for somebody who chose *at once* that screen is gone within the hour. Advice: yes, one mail to the organisation's owner, made of the page's own sentences.
- **"A few days" on the page after *Send request* (F4).** *"Een mens leest elke aanvraag, dus het kan een paar dagen duren."* Nothing else promises a speed for a request. It is on the page now. Advice: keep it if a few days is what the owner can keep to. Otherwise the sentence stops after *aanvraag*.


## 7. Decisions and plans this touches

A finding against a decision says which, and why. This table is the whole list. "Stays" means nothing here asks to change it.

**The owner's standing decisions**

| On record | Where | What this plan does with it |
|---|---|---|
| Every kind of data is ticked by default: *"So tick all by default."* | 0153, 2026-12-22 | Stays. F14 works inside it: with everything ticked, Google Docs, Sheets and Slides still stay behind unless a person finds four boxes. The default format is answered in the next table |
| The legal texts stay version 1.0, edited in place, only on the owner's yes | 0159, 2026-10-21, and again on 2026-12-23 and 2026-12-26 | Stays. F5 adds five lines to a screen and changes no legal text. F28 changes a screen's sentence to what §9 already says. Small finding o adds a dated line under *Last updated* |
| The licence stays | ADR-0001 | Untouched |
| *Who writes* sends nothing itself | 0188, ADR-0056 | Untouched. Its yes per mailbox is held up as the model (statement 22 in §3) |
| The Alpha's note is the welcome and two links: *"Welcome only"* | 0131 D4, 2026-10-04 | Stays. F5 puts the Alpha's facts on the screen that asks for the yes, which is another place. F4's sentence stands on the request page |
| A new or changed sentence is read by the owner before it merges, and the owner's words stay the owner's | 0176 §6, 0159 D2 | Stays, in another form since the owner's word of 2026-12-27: no sentence is asked one by one. The pull request lists its sentences, and lists apart the owner's own that it changes. The merge is the yes. §11 marks the rows a test holds as the owner's own words |
| Dutch first for what a tester reads, and the guide is translated from the Dutch, never the other way round | 0144 | Stays. F38's English list asks only that the translation is written as English |
| A feature somebody can meet is tested where it runs | AGENTS.md, 2026-12-24 | T20, and the test named in each finding |

**Decisions a finding asked the owner to look at again, and the answers of 2026-12-27**

| On record | Where | The finding, and why | The answer |
|---|---|---|---|
| A member's failed data type reads *Mislukt* in red. A relative's own page reads *Ligt stil* | 0154, 2026-12-23, and the glossary's stage row | F15, Q2. When the only cause is Google ending a sign-in after seven days, nothing failed. A tester reads *Mislukt* about once a week | Q2: *Wacht op u* for a sign-in that ended. *Mislukt* stays for what did fail |
| The stage and the count say *gemigreerd* on a member's screens. A relative's pages say *gekopieerd* | The glossary, the owner's Dutch of 2026-10-10, and 0176 D1 | F38, Q3. The reason given for a relative, that *migreren* sounds as if the mail goes away, holds for the member who signs up too | Q3: *kopiëren* on a member's screens too. The glossary's row changes. **Built on 2026-12-28 (T8).** F38 says what keeps *migreren* |
| *het oude systeem* / *het nieuwe systeem* on a member's screens. The owner read the queue lines that say so on 2026-11-08 | The glossary, 0159 follow-up 18 | F38, Q10. *Systeem* is the machine's word, and beside it the screens hold *bestemming*, *doelsysteem*, *nieuwe account* and *nieuwe aanbieder* | Q10: *uw oude account* / *uw nieuwe account* on every screen. The glossary's rows and the queue lines change. **Built on 2026-12-28 (T8):** *the old account* / *the new account* on a member's screens and *your* on a person's own, with *the provider* for what acts. F38 says why |
| *"Zij zelf, met een link"* and the line under it are the owner's wording fixes of 2026-11-26, held by `apps/web/src/i18n/the-owners-words-at-the-door.unit.test.ts` | That test | F38, Q9. Dutch has no *they* for one person | Q9: *{person} zelf, met een link*. The test changes with the words |
| The pricing page opens on yearly | 0152 D10 | Small finding p. Since D10 a year became credit that is not refunded, and the page says "We do not steer you either way" | Asked later on 2026-12-27: yearly stays, and no package is drawn as chosen |
| *"a start follows a count"* | The owner, 2026-10-03, as recorded at `apps/web/src/pages/StartMigration.tsx:3327` | F18. The rule guards the first start. On a continue after a pause it only makes Pause dear | Asked later on 2026-12-27: a migration that copied before starts again at once |
| On a link's password card the box is emptied after each answer | 0174 §5.7 | F27. Keep what was typed after *not reachable* only, when the server was at fault and the password was never judged | Asked later on 2026-12-27: the box keeps what was typed then, in the page's memory only |
| A Google Doc, Sheet or Slide stays behind unless a person chooses a format: *"`nativeFilePolicy` defaults to `refuse`"* | ADR-0046, and its rule in `docs/adr/OPERATIVE.md` | F14. The owner's rule for the kinds of data is "tick all". Inside *Files* the default does the opposite for what many families keep in Drive | Asked that night: a format that can be edited is the default, and a person can still choose to leave them. ADR-0046 is amended in the change that builds it (T13) |
| The sign-in tagline, the invitation's subtitle and its *Nu niet* line, the first sentence of the daily limit, the yes mail and the no mail are the owner's own words or the owner's choice, and tests hold them | `apps/web/src/i18n/the-owners-words-at-the-door.unit.test.ts`, 0177 D11 and D12 | F39, Q8. The style note asks the same of every sentence | Asked that night: *"Change them, list them"*. Where the note asks for another shape they change, and the pull request lists the old words beside the new |

**Decided earlier, and served or kept by this plan**

| On record | Where | What this plan does with it |
|---|---|---|
| All grants in one go: *"should we not ask for all the needed grants in one go, like how we do now?"* | 0153 | F6 serves it. One Google account asks up to three times today |
| The field stays *Username*, with a grey example | 0153 | Stays. F7 changes the size of the boxes and the keyboard a phone shows |
| A test saves the account | 0068 | Stays. F10 keeps the button alive and says what was saved |
| What is not a secret survives navigation, and a secret never does | 0068, decided for the old wizard. Its last open row says the wizard still loses everything | F13 asks the same of the flow that replaced it |
| Google stays in Testing for the first testers | 0140 T1, 2026-11-15 | Stays. F15 and F6 are what a tester meets because of it. Q1 is answered inside it: a Google account asks once, which 0140 allows a listed tester |
| Billing says that nothing is charged during the Alpha, its invoice card says the free tier's "not needed" text, and usage shows what has moved, by kind | 0131, 2026-09-24 and 2026-10-05 | F29 keeps all three. It moves a price that looks owed out from under the sentence that nothing is charged. Built on 2026-12-28: the second sentence under the title, which the owner chose on 2026-09-24, gives way to *"This page shows what you use. It is not a bill."* The card keeps the owner's sentence |
| One owner action may delete many, with one confirmation that names the count | `docs/adr/OPERATIVE.md`, 2026-11-21 | Stays. F17 makes keeping as cheap as deleting |
| A hint is one sentence of at most twelve words, an intro fifteen, a title eight | 0118 | Stays. Nine of the sentences in §11 sit on such a line, and each fits |
| Consent, safety and remedy sentences are never shortened | 0118 T5 | Stays. A rewrite in §4 or §11 keeps every fact of its sentence |
| *Read-only* is said only where the provider enforces it, and *only reads* is the software's promise | The glossary | Stays. F39's rewrite of the box on a relative's page keeps *Alleen lezen.* as its opener |
| The first sentence of the daily limit, *"Deze limiet is van uw oude aanbieder, niet van ons."*, the invitation's subtitle and its *Nu niet* line, and the sign-in tagline are the owner's own | `the-owners-words-at-the-door.unit.test.ts` | Stay where the style note has nothing against them. F39 keeps the first, and small finding i leaves the Dutch subtitle as it is. Where one changes, the row in the table above holds |
| The yes mail and the no mail are as the owner chose them, and tests hold their words | 0177 D11 and D12 | §11 lists the past tense of their opening lines. Since the owner's answer in the table above it is a change that is listed, and no question |

**Open in other plans, and not taken over here**

| Plan and row | What is open there | What this plan adds |
|---|---|---|
| 0176 T4 | One link that asks and afterwards is the person's page: decided, not built | F24 and F25 are what its absence costs. Q7 is answered: it is built before more testers come in |
| 0176 T5, second half | Ten minutes to take a stop back: decided, not built | F25 describes the same gap from the page's side |
| 0131 T4 | What the end of the Alpha does on screen: decided, not built | F5 puts the end on the screen that asks for the yes |
| 0131 open question 5 | The *Experimental* label on destination cards | F3 is an argument for a yes: two destinations the limitations page calls "not tried yet" carry no label where a person picks them |
| 0148 T0 | The owner's reading of the Dutch card guides | F40 is what that reading would meet. T19 comes first |
| 0152 T0 | The owner's reading of the site's copy. Every site task's words wait for it | T23 is a list for that reading |
| 0145 T10 | The walk on two phones, with VoiceOver and TalkBack | Not redone. §10 says which findings are INFERRED for want of it |
| 0159 follow-up 4 | Words for an expired sign-in whose side is not known | Stays there. F15's sentence is for the case where the side is known: Google ended it |
| 0182 | Every refusal says why in one field | F33 builds on it: a page that cannot be read shows the server's own sentence |

## 8. How it is proved, and done means

**Each finding names its test.** The line *Test* under a finding says which unit test pins the words and which run asks the screen. The owner's rule of 2026-12-24 holds for every task: a change somebody can meet is in the browser suite or an integration test in the same pull request, and what no test can reach is said by name.

**What the browser suite does not open today** (T20). The review found these by running the suite and reading its states:

- Finish, in any state. Not before the press, not after it, not with a check that failed.
- The report of what arrived (`mappings/:mappingId/report`), and a person's report (`people/:personId/report`). The `/report` the suite does open is *Report a problem*.
- The page the provider's screen ends on, for a relative. Not the first time and not when it is asked for again.
- A link or an address of a real shape. The suite's links have hyphens, where a browser can break a line, and its address has 16 characters. A real link's secret is 43 characters with no hyphen, and an address of 29 characters already pushes three steps wider than a phone of 320 pixels (F24, F27).

So T20 is: one Dutch phone case that walks Finish from the question to the screen after the press, one that opens the report, one that reloads a relative's ending, and fixtures with a link and an address of a real length.

**The words.** A sentence a finding introduces is pinned where its neighbours are pinned: `apps/web/src/pages/what-the-app-says.unit.test.tsx`, `packages/shared/src/what-the-mails-say.unit.test.ts`, `site/site.unit.test.ts`, and the page's own unit test. A sentence that replaces one of the owner's is listed in the pull request, the old words beside the new.

**The voice** (T9). The guard is `scripts/one-thought-then-a-full-stop.unit.test.ts`. It stands with the cross-cutting guards and not beside the dictionary, because it reads more than the dictionary, and so `docs/LESSONS.md` names it under every file it holds. It pins each of its detectors on examples first. Then it reads each area of the dictionary in both languages, the informal layer, the mails (`packages/shared/src/notifications.ts`), the site's copy and pages, and the guides. For each file it holds a number for each mark: a long dash, a semicolon, a colon that joins two sentences, a sentence of more than twenty-five words, a Dutch sentence that opens with *Kon*, *u heeft*, and a word in capitals. A number only goes down. A file that is not named is held to nothing, so a new file starts clean and a new long dash is refused wherever it is written. The test fails on less than it holds too, so the number is lowered in the change that mends the sentence. On 2026-12-27 the screens' dictionary held 102 texts with a long dash and 294 with a semicolon.

Two things differ from what F39 proposed. The guard does not count the texts of more than sixty words. Of the 39 the screens had, 33 open under a word, and such a text has no budget by the owner's rule of 0118. It counts the sentence, which is line 6 of the note. And it does not yet read the server's sentences outside the mails, such as the operating contract and the refusals on a person's pages. Such a file joins the guard in the change that first mends it (T10). What no count can hold is whether a sentence sounds like a person. For that the note's last line stands: read it aloud.

**What no test can reach.** Google's, Microsoft's and Dropbox's own screens. A real phone's keyboard and password manager. What a screen reader says. Each pull request that touches F6, F7, F24, F27 or F35 names what it could not try, and the owner's walk of 0145 T10 is where those are settled.

**Done means**, for a task: its findings' tests are green and were red first, the gates are green, the words are listed in the pull request for the owner, the glossary and the guides say what the screen says, this Status block says what was proved, and the index was regenerated.

## 9. Not in this plan

- **The self-hosted appliance.** Second in priority, by the owner's brief. Its screens share most components, so most findings hold there too, but none was opened on an appliance.
- **The operator's screens and mails.** English only, and not a tester's.
- **The wording of the legal texts.** They stay version 1.0. Where a screen says more or less than a text, §3 names the gap and the owner decides which of the two moves.
- **The providers' own screens**, and the sign-in service's own pages.
- **What other plans hold**: the rows of §7's last table.
- **What alpha.51 mended**, and what the owner parked in 0188: the list at the end of §1.
- **A new design.** The look of the site and the app is decided (0152: paper and teal, light only). F36 changes one grey and the edges of fields, with the owner's eye on it.

## 10. What the review could not check

- **A real phone.** What an iPhone or an Android phone does with a small box, with a box marked as a new password, with large text set in the phone itself, or with a page opened inside a mail or chat app. Those findings say INFERRED.
- **A screen reader.** What is announced was read from the page's roles and focus, not heard.
- **The providers' own screens.** Google's warning, Microsoft's and Dropbox's consent pages were not opened.
- **The sign-in service's own pages**, and the mails as they arrive in a mail app. The mails were rendered by the repository's own code and read.
- **The live service and the test environment**, by the owner's rules for the review. So live's settings are not known: whether Google is asked once or three times, whether the support address is set.
- **Anything that runs with money**: an invoice, a payment, a refund. F30 rests on the rules as read and on two of them run by hand.
- **Fixtures are kinder than life.** Where a helper had to shape a state by hand (a failed sign-in, a queue with rows, Billing in the Alpha), the numbers are the review's and the words and the logic are the product's.
- **The guides, line by line.** Five of the fifteen were read in full and two were opened on a phone. The other ten were only counted.
- **Whether a sentence sounds like a person.** The counts of F39 find candidates. Whether a sentence sounds right is a reading, the lead's and two helpers'. A tester who reads five sentences aloud settles it better.
- **Who wrote which sentence.** Where a test holds words as the owner's, the plan says so. For the rest, a sentence with a hand's own habits may be the owner's and is then the owner's to keep.
- **What testers have said.** The plans hold no tester's own words (Q11).

## 11. The sentences, one by one

This is the worklist of T10. Two helpers read every sentence a person can meet, one in Dutch and one in English, and wrote a better sentence beside the ones that sound translated or made by a machine. The lead read their lists and left out what a finding in §4 already rewrites. Each current sentence was looked up in the source by a script. Of the 234 the helpers quoted, 218 stand there word for word. The other 16 are put together by the code from several pieces.

**How to read it.** The sentence in italics is what stands now, with its file and line at the commit of `v0.2.0-alpha.51`. `strings/` is `apps/web/src/i18n/strings/`. The line under it is the proposal, and it keeps the facts of the sentence it replaces. Where a finding says the facts themselves are wrong, the row is left out here and the finding decides. The two lists are not each other's translation. Each language was read by itself, because the owner counts both the same. Where one text is in both lists, mend the two in one change.

**Whose.** All of it is words, so all of it waits for the owner's reading. A few rows are words the owner wrote or chose, held by a test. The list says so at those rows.

**Budgets.** Nine of these sentences sit on a line with a word budget (0118), and each fits its budget.

**Since the owner's answers of 2026-12-27.** Q3 and Q10 change two words on a member's screens: *kopiëren* for what happens to mail and files, and *uw oude account* / *uw nieuwe account* for the two places. The rows below were written before those answers. Some still say *gemigreerd*, *het oude systeem* and *het nieuwe systeem*, or in English *the old system* and *the new system*. A batch of T10 brings its rows to the new words when it is built, after T8 has changed the glossary.

### Dutch, 80 sentences

**A relative's link, and asking for access**

- *"Log in als {account}. Google deelt uw adres ter controle; andere accounts worden geweigerd."* (`strings/grant.ts:371`)
  - "Log in als {account}. Google laat ons uw adres zien, zodat wij kunnen controleren of het klopt. Met een ander account lukt het niet."
- *"Log in als {account}. Microsoft bevestigt met welk account u zich aanmeldt; andere accounts worden geweigerd."* (`strings/grant.ts:399`)
  - "Log in als {account}. Microsoft laat ons weten met welk account u inlogt. Met een ander account lukt het niet."
- *"Het wordt versleuteld bewaard, en geen scherm toont het nog: niet aan {askedBy}, niet aan {organisation}, niet aan de medewerkers van Ownpace. Wie de server van Ownpace beheert, heeft de sleutel en kan het technisch gezien lezen."* (`strings/grant.ts:491`)
  - "Het wordt versleuteld bewaard. Daarna is het op geen enkel scherm meer te zien. {askedBy}, {organisation} en de medewerkers van Ownpace zien het dus niet. Wie de server van Ownpace beheert, heeft de sleutel en zou het technisch kunnen lezen."
- *"Hier is uw eigen pagina. Bewaar deze. Die laat zien hoe ver het kopiëren is, en niets uit uw account:"* (`strings/grant.ts:403`)
  - "Bewaar het adres van uw eigen pagina. U ziet daar hoe ver het kopiëren is, en er staat niets uit uw account op. Dit is het adres:"
- *"Deze pagina toont alleen aantallen; er staat niets uit uw account op."* (`strings/migrations.ts:771`)
  - "Deze pagina toont alleen aantallen. Er staat niets uit uw account op."
- *"Meegestuurd, uit onze gegevens: welke link dit is; de organisatie en het kopiëren waar hij bij hoort, en hoe ver dat is; het adres van wie de link heeft gemaakt; het account waaruit wordt gekopieerd en het account waarnaar; en of u toegang hebt gegeven."* (`strings/grant.ts:521`)
  - "Met uw melding sturen wij uit onze eigen gegevens mee: welke link dit is, bij welke organisatie hij hoort en hoe ver het kopiëren is. Ook het adres van wie de link heeft gemaakt, de twee accounts waartussen wordt gekopieerd, en of u toestemming hebt gegeven."
- *"U kunt dat vanaf hier niet oplossen; laat het de persoon weten die u de link stuurde."* (`packages/shared/src/link-holder-refusals.ts:98`)
  - "U kunt hier zelf niets aan doen. Laat het weten aan degene die u de link heeft gestuurd."
- *"Deze link kan niet worden gebruikt. Misschien is hij al gebruikt, verlopen of ingetrokken door wie hem stuurde. Vraag om een nieuwe link; die is zo gemaakt."* (`packages/shared/src/link-holder-refusals.ts:118`)
  - "Deze link werkt niet meer. Misschien is hij al gebruikt of verlopen, of heeft de afzender hem ingetrokken. Vraag om een nieuwe link. Die is zo gemaakt."
- *"U meldde zich aan als {signedInAs}; deze link is voor {named}. Er is niets opgeslagen."* (`packages/shared/src/link-holder-refusals.ts:445`)
  - "U bent ingelogd als {signedInAs}, maar deze link is voor {named}. Er is niets opgeslagen."
- *"Degene die gemigreerd wordt geeft zelf toegang, zonder een wachtwoord met u te delen."* (`strings/grant.ts:305`)
  - "De persoon geeft zelf toestemming. U krijgt het wachtwoord niet te zien."
- *"Stel deze link veilig, omdat hij maar één keer wordt getoond."* (`strings/grant.ts:316`)
  - "Bewaar deze link goed. U ziet hem maar één keer."
- *"Stuur hem zelf; niet opnieuw te tonen, dus bij verlies intrekken en opnieuw maken."* (`strings/grant.ts:320`)
  - "Stuur de link zelf. Bent u hem kwijt? Trek hem dan in en maak een nieuwe."
- This one is the notice where data is collected, so it needs the owner's yes.
- *"Wij bewaren wat u opstuurt om uw aanvraag te beoordelen en u te antwoorden; een aanvraag maakt geen account aan. Wij bewaren dit zolang uw aanvraag openstaat. Wijzen wij die af, dan verwijderen wij uw gegevens 30 dagen na ons besluit. Kennen wij die toe, dan blijft het bij uw account en wordt het daarmee gewist."* (`strings/sign-in.ts:386`)
  - "Wij bewaren wat u hier invult om uw aanvraag te beoordelen en u te antwoorden. Met een aanvraag maakt u nog geen account aan. Wij bewaren dit zolang uw aanvraag openstaat. Wijzen wij uw aanvraag af, dan verwijderen wij uw gegevens 30 dagen na ons besluit. Laten wij u toe, dan horen de gegevens bij uw account en worden ze samen met dat account gewist."

**Connecting accounts and starting**

- *"Hun adres bij {provider}"* (`strings/start.ts:323`)
  - "Adres van {person} bij {provider}"
- *"Typ eerst hun adres."* (`strings/start.ts:325`)
  - "Typ eerst het adres van {person}."
- *"De verbinding met dit account is verlopen. Druk op de pagina Accounts op Opnieuw verbinden of Inloggegevens vervangen, welke van de twee er bij dit account staat; daarna wordt verdergegaan waar gestopt was — er gaat niets verloren."* (`strings/migrations.ts:885`)
  - "De verbinding met dit account is verlopen. Ga naar de pagina Accounts en druk daar op Opnieuw verbinden of Inloggegevens vervangen, welke van de twee er bij dit account staat. Daarna gaat de migratie verder waar die was gebleven. Er gaat niets verloren."
- *"De verbinding met dit account is verlopen. Druk hier op {button}: de migratie gaat dan verder waar die stopte, en er gaat niets verloren."* (`strings/connect.ts:1183`)
  - "De verbinding met dit account is verlopen. Druk hier op {button}. De migratie gaat dan verder waar die was gebleven. Er gaat niets verloren."
- *"De accounts waarmee uw migraties inloggen. Test controleert met alleen-lezen."* (`strings/connect.ts:1163`)
  - "Hier staan de accounts die Ownpace voor uw migraties gebruikt. Test controleert met alleen-lezen."
- *"Nog geen accounts. Bij het starten van uw eerste migratie worden ze toegevoegd."* (`strings/connect.ts:1164`)
  - "Er zijn nog geen accounts. U voegt ze toe als u uw eerste migratie start."
- *"Eén account — e-mail, agenda’s en contacten"* (`strings/connect.ts:1070`)
  - "Eén account voor e-mail, agenda’s en contacten"
- *"Vink eerst aan wat u wilt migreren; de toestemming vraagt alleen daarom."* (`strings/connect.ts:876`)
  - "Vink eerst aan wat u wilt migreren. Google vraagt dan alleen daarvoor toestemming."
- *"Geen antwoord binnen {seconds} seconden; toch bewaard, dus test later opnieuw."* (`strings/connect.ts:1190`)
  - "Er kwam binnen {seconds} seconden geen antwoord. Het account is wel bewaard. Test het later opnieuw."
- *"Er wordt nog gemeten wat dit account kan omvatten — ververs over een minuut."* (`strings/connect.ts:1219`)
  - "Er wordt nog gemeten wat dit account omvat. Ververs de pagina over een minuut."
- *"Geen link bereikt {provider}: meld u samen met {person} aan."* (`strings/start.ts:320`)
  - "Bij {provider} werkt een link niet. Meld u daar samen met {person} aan."
- *"Tijdens de Alpha wacht er niets op een akkoord en kost het niets: alles start gewoon."* (`strings/start.ts:454`)
  - "Tijdens de Alpha hoeft u hier niets voor te kiezen en kost het niets. Alles start gewoon."
- *"Kon niet lezen voor wie deze migratie is."* (`strings/people.ts:259`)
  - "Het is niet gelukt om te lezen voor wie deze migratie is."
- *"Kon niet bepalen wat op u wacht."* (`strings/people.ts:271`)
  - "Het is niet gelukt om te bepalen wat op u wacht."
- *"Kon deze niet bereiken."* (`strings/connect.ts:1255`)
  - "Dit account was niet bereikbaar."

**While it runs, and when something fails**

- *"Verwijderd op het oude systeem, nog op het nieuwe; beslis per item."* (`strings/migrations.ts:688`)
  - "Wat op het oude systeem is verwijderd en nog op het nieuwe staat. U beslist per item."
- *"Items die het oude systeem heeft herschikt sinds de migratie. Een bestand in het nieuwe systeem dat had moeten meeverplaatsen, kunt u handmatig verwijderen, of automatisch als u dat hebt aangezet."* (`strings/migrations.ts:691`)
  - "Wat op het oude systeem is verplaatst nadat het was gemigreerd. De oude kopie op het nieuwe systeem verwijdert u zelf, of dat gaat automatisch als u dat hebt aangezet."
- *"Items die niet gemigreerd konden worden en op uw beslissing wachten; ze blokkeren het afronden."* (`strings/migrations.ts:694`)
  - "Items die niet gemigreerd konden worden. U beslist erover voordat u kunt afronden."
- *"De checklist voor de overstap; beëindigt de migratie in enkele stappen."* (`strings/migrations.ts:707`)
  - "De stappen voor de overstap. Daarmee beëindigt u de migratie."
- *"Bij pauzeren gaat niets verloren; Controleer en start gaat verder."* (`strings/migrations.ts:650`)
  - "Alles blijft staan, en met Controleer en start gaat u later verder."
- *"Er worden geen nieuwe rondes gestart. Een ronde die nog loopt gaat niets nieuws aanvangen en rondt af wat nog liep; een heel groot bestand dat al onderweg was, kan nog even duren."* (`strings/migrations.ts:652`)
  - "Er starten geen nieuwe rondes. Een ronde die nog loopt, begint aan niets nieuws en maakt af waar die mee bezig was. Een heel groot bestand kan daardoor nog even duren."
- *"Niet gemigreerd: het oude account wilde dit niet laten lezen, dus er is niets naar het nieuwe gestuurd — daar valt niets te controleren. …"* (`strings/migrations.ts:904`)
  - "Niet gemigreerd. Het oude account liet dit niet lezen. Er is daarom niets naar het nieuwe gegaan, en daar hoeft u niets te controleren. Probeer het opnieuw als dat is veranderd, of laat deze items achter."
- *"De bestemming accepteert dit SOORT bestand niet. Met het account zelf is niets mis — het is de indeling of de naam van dit bestand die daar niet is toegestaan. Geef het in het oude account een andere naam, wijzig het exportformaat op de koppeling, of laat deze items achter."* (`strings/migrations.ts:910`)
  - "Het nieuwe systeem accepteert dit soort bestand niet. Met het account zelf is niets mis. Het ligt aan het formaat of de naam van dit bestand. Geef het in het oude account een andere naam, kies op de pagina van de migratie een ander exportformaat, of laat deze items achter."
- *"We konden dit niet classificeren. De melding van de aanbieder zelf staat hieronder — biedt dat geen duidelijkheid, stuur hem ons dan en we kijken mee."* (`strings/migrations.ts:916`)
  - "Wij weten niet wat hier misging. De melding van de aanbieder staat hieronder. Wordt u daar niet wijzer van? Stuur die dan naar ons, dan kijken wij mee."
- *"Uw oude account gaf sommige items niet vrij. Deze gingen niet naar uw nieuwe account."* (`strings/migrations.ts:760`)
  - "Sommige items mochten wij niet lezen uit uw oude account. Die zijn dus niet gekopieerd."
- *"Uw nieuwe account kon sommige items niet in ontvangst nemen."* (`strings/migrations.ts:763`)
  - "Uw nieuwe account heeft sommige items niet aangenomen."
- *"Iemand verwijderde deze nadat wij ze migreerden. Het nieuwe systeem heeft de kopie nog."* (`strings/queues.ts:372`)
  - "Iemand heeft deze verwijderd na het migreren. Het nieuwe systeem heeft de kopie nog."
- *"Iemand verplaatste deze nadat wij ze migreerden. Wij veranderden aan geen van beide kanten iets."* (`strings/queues.ts:288`)
  - "Iemand heeft deze verplaatst na het migreren. Wij hebben nergens iets veranderd."
- *"Gestopt: u drukte op Stoppen."* (`strings/queues.ts:419`)
  - "Gestopt: u hebt op Stoppen gedrukt."
- The owner read the next three on 2026-11-08 (0159, follow-up 18), and *doorloopt alles opnieuw* is the owner's own. Only the semicolon goes.
- *"Terzijde gelegd; er is niets mee gedaan. Blijft de situatie zo, dan kan de vraag terugkomen."* (`packages/shared/src/operating-contract.ts:732`)
  - "Terzijde gelegd. Er is niets mee gedaan. Blijft de situatie zo, dan kan de vraag terugkomen."
- *"… Het staat daar nog in de prullenbak, zolang dat systeem het bewaart; Ownpace kan het niet terughalen, maar het nieuwe systeem misschien nog wel."* (`packages/shared/src/operating-contract.ts:775`)
  - "… Het staat daar nog in de prullenbak, zolang dat systeem het bewaart. Ownpace kan het niet terughalen, maar het nieuwe systeem misschien nog wel."
- *"De telling van de pogingen is teruggezet; de volgende geplande ronde doorloopt alles opnieuw en probeert het nog eens."* (`packages/shared/src/operating-contract.ts:805`)
  - "De telling van de pogingen is teruggezet. De volgende geplande ronde doorloopt alles opnieuw en probeert het nog eens."
- *"Elke stap omhoog is uw keuze: niets verhoogt uw pakket of uw datalimiet zonder uw ja. …"* (`strings/migrations.ts:932`)
  - "U kiest zelf of u omhoog gaat. Uw pakket en uw datalimiet gaan nooit omhoog zonder dat u ja zegt. Kiest u op de pagina Facturering voor een stap omhoog, dan gaat het migreren verder waar het was gebleven."
- *"Er is niets mis met uw migratie, niets gaat verloren. …"* (`strings/migrations.ts:937`)
  - "Met uw migratie is niets mis. Wat al gekopieerd is, blijft staan."

**Switching over, and closing**

- *"Als u afrondt voordat dit is gedaan, stopt de migratie: wat daarna nog op het oude systeem binnenkomt, zet Ownpace niet meer over naar het nieuwe, en niets meldt het — Ownpace kijkt niet meer mee."* (`strings/finish.ts:270`)
  - "Als u afrondt voordat dit is gedaan, stopt de migratie. Wat daarna nog op het oude systeem binnenkomt, zet Ownpace niet meer over naar het nieuwe. U krijgt daar ook geen melding van, want Ownpace kijkt dan niet meer mee."
- *"Er wordt aan geen van beide systemen iets toegevoegd of verwijderd. Wat op het nieuwe systeem staat, blijft precies zoals het is — dit stopt alleen het meekijken met het oude."* (`strings/finish.ts:276`)
  - "Er wordt aan geen van beide systemen iets toegevoegd of verwijderd. Wat op het nieuwe systeem staat, blijft zoals het is. Alleen kijkt Ownpace daarna niet meer mee met het oude systeem."
- *"Het oude account blijft het nieuwe voeden en er wordt niets verwijderd."* (`strings/migrations.ts:942`)
  - "Nieuwe items uit het oude account komen ook in het nieuwe. Er wordt niets verwijderd."
- *"Sluiten beëindigt de dienst voor iedereen in deze organisatie."* (`strings/organisation.ts:574`)
  - "Als u sluit, stopt de dienst voor iedereen in deze organisatie."
- *"“Verwijder mijn gegevens” betekent hier onze gegevens over u — niet uw eigen gegevens. Twee dingen raken wij nooit aan:"* (`packages/shared/src/erasure-scope.ts:117`)
  - "Met “Verwijder mijn gegevens” bedoelen wij hier de gegevens die wij over u bewaren. Uw eigen gegevens vallen daar niet onder. Aan twee dingen komen wij nooit:"
- *"Wij hebben daar nooit iets verwijderd. Niet tijdens de migratie, niet aan het eind ervan en niet wanneer u uw account sluit — het enige wat dit product ooit met een bron doet, is die lezen. Wat daar staat, blijft precies zoals het is, en het is niet aan ons om het weg te halen."* (`packages/shared/src/erasure-scope.ts:70`)
  - "Daar hebben wij nooit iets verwijderd, ook niet nu u uw account sluit. Ownpace leest een oud account alleen. Wat daar staat, blijft staan. Het is niet aan ons om het weg te halen."
- *"… Wat wij wissen is onze REGISTRATIE van de migratie — de lijst van wat waarheen is gekopieerd, en alles wat wij hebben opgeslagen om te kunnen kopiëren — niet de kopieën zelf."* (`packages/shared/src/erasure-scope.ts:94`)
  - "De e-mail, agenda’s, contacten en bestanden die wij hebben gekopieerd, staan in uw eigen account, op uw eigen systeem. Daar blijven ze. Als u uw account bij ons sluit, verandert er niets in uw nieuwe postvak. Er wordt daar geen bericht verwijderd. Wij wissen alleen wat wij zelf over de migratie bewaren: de lijst van wat waarheen is gekopieerd, en wat wij hebben opgeslagen om te kunnen kopiëren."

**The mails**

- *"Ownpace — uw toegang staat klaar"*, and every other subject (`packages/shared/src/notifications.ts:1386-1399`)
  - "Ownpace: uw toegang staat klaar". A colon is what a Dutch sender writes after a name. Or no name at all, since the sender already says Ownpace (F34).
- *"Daardoor gestopt: e-mail, agenda en contacten."* (`packages/shared/src/notifications.ts:1795`)
  - "Daardoor staat nu stil: e-mail, agenda en contacten."
- *"Tijdens de Alpha beëindigt Google een verbinding na ongeveer zeven dagen: dat is normaal, er is niets stuk."* (`packages/shared/src/notifications.ts:1797`)
  - "Tijdens de Alpha stopt Google een verbinding na ongeveer zeven dagen. Dat is normaal. Er is niets stuk."
- *"Er gaat niets verloren, en in geen van beide accounts is hierdoor iets veranderd."* (`packages/shared/src/notifications.ts:1801`)
  - "Er gaat niets verloren. In uw oude en uw nieuwe account is hierdoor niets veranderd."
- *"Kies in de app op de pagina Accounts bij dit account '{button}'. De migratie gaat dan verder waar die stopte."* (`packages/shared/src/notifications.ts:1803`)
  - "Ga in de app naar Accounts en kies bij dit account '{button}'. De migratie gaat dan verder waar die was gebleven."
- The next three open the yes mail and the no mail. The owner chose those mails as proposed (0177 D11 and D12) and a test holds the words, so these are questions to the owner.
- *"U vroeg Ownpace om toegang. Het antwoord is ja."* (`packages/shared/src/notifications.ts:1742`)
  - "U hebt Ownpace om toegang gevraagd. Het antwoord is ja."
- *"U gebruikte een code van {giver}. U bent toegelaten."* (`packages/shared/src/notifications.ts:1744`)
  - "U hebt een code van {giver} gebruikt. U bent toegelaten."
- *"U vroeg Ownpace om toegang. Wij kunnen u nu niet toelaten."* (`packages/shared/src/notifications.ts:1756`)
  - "U hebt Ownpace om toegang gevraagd. Wij kunnen u nu niet toelaten."
- *"Denkt u dat wij u verkeerd begrepen? …"* (`packages/shared/src/notifications.ts:1759`)
  - "Denkt u dat wij u verkeerd hebben begrepen? Beantwoord dan deze e-mail. Een mens leest uw antwoord."
- *"Open de app om actie te ondernemen."* (`packages/shared/src/notifications.ts:1774`)
  - "Open de app om te zien wat u kunt doen."

**The site**

- *"Nooit. Uw oude account is uw vangnet, en Ownpace laat het zoals het is: de software heeft geen code die bij een bron iets wijzigt of verwijdert. Sommige toestemmingen staan meer toe dan Ownpace gebruikt; Hoe het werkt zegt welke."* (`site/copy.mjs:660`)
  - "Uw oude account is uw vangnet, en Ownpace laat het zoals het is. De software heeft geen code die in een oud account iets wijzigt of verwijdert. Sommige toestemmingen staan meer toe dan Ownpace gebruikt. Welke dat zijn, staat bij Hoe het werkt."
- *"Bel, of zeg het als u elkaar ziet: er komt een link van u, en waarvoor die is."* (`site/pages/nl/alpha-handleiding.md:169`)
  - "Bel, of zeg het als u elkaar ziet. Vertel dat er een link van u komt, en waar die voor is."
- *"Daar staat hoe ver het kopiëren is, en niets uit het account."* (`site/pages/nl/alpha-handleiding.md:187`)
  - "Daar staat hoe ver het kopiëren is. Er staat niets uit het account zelf op."
- *"Gratis is gratis."* (`site/pages/nl/prijzen.md:18`)
  - "Ja, voor één persoon is het gratis."
- *"Afronden verlaagt uw rekening, automatisch."* (`site/pages/nl/prijzen.md:29`)
  - "Is een migratie klaar, dan gaat uw rekening vanzelf omlaag."
- *"Pauzeren verlaagt hem niet."* (`site/pages/nl/prijzen.md:34`)
  - "Pauzeren verlaagt de rekening niet."
- *"Tenzij u ons vraagt te blijven kopiëren."* (`site/pages/nl/prijzen.md:37`)
  - "Blijft u na de overstap kopiëren, dan telt die migratie nog mee."
- *"Een jaar kost zes maanden."* (`site/pages/nl/prijzen.md:55`)
  - "Een jaar vooruitbetalen kost evenveel als zes maanden."
- *"De gegevenshoeveelheid telt alleen de eerste kopie van iets."* (`site/pages/nl/prijzen.md:63`)
  - "Alleen de eerste kopie van iets telt mee voor de hoeveelheid gegevens."
- *"Ruimte tekort komen hoeft niet te betekenen dat u omhoog moet."* (`site/pages/nl/prijzen.md:68`)
  - "Komt u ruimte tekort, dan hoeft u niet altijd naar een hoger pakket."
- *"We verdienen niet aan onoplettendheid."* (`site/pages/nl/prijzen.md:73`)
  - "Heeft een migratie niets meer te doen, dan vragen wij u wat u wilt."
- *"Dit is het deel dat de meeste tools niet doen. Een eenmalige kopie begint te verouderen op het moment dat hij klaar is, en daarom gebeuren eenmalige migraties in een weekend en voelen ze als een deadline. Ownpace heeft geen deadline, omdat de kopie nooit veroudert."* (`site/pages/nl/hoe-het-werkt.md:37`)
  - "De meeste tools kopiëren één keer. Zo'n kopie is al verouderd op het moment dat hij klaar is. Daarom moet zo'n migratie vaak in één weekend. Ownpace blijft de kopie bijhouden, dus u hebt geen deadline."
- *"Onderbreek het, start het opnieuw, laat het een maand liggen — het gaat verder waar het was."* (`site/pages/nl/hoe-het-werkt.md:42`)
  - "Ook na een onderbreking of een maand stilstand gaat het verder waar het was gebleven."

**Names and titles**

- *"Prijzen — Ownpace"* in the browser tab, *"Afronden — {migratie}"* at the top of the screen (`site/build.mjs:1587`, `apps/web/src/components/Layout.tsx:453`, `472`)
  - "Prijzen · Ownpace", "Afronden · {migratie}". The dot is what the product already puts between two things.
- *"{person} — {provider} naar {destination}"*, the name every new migration gets (`strings/start.ts:371`)
  - "{person}: {provider} naar {destination}"

**Small things in the Dutch**

- Doubt written in brackets or with a slash: *"(nog) niet"*, *"blok(ken)"*, *"dag(en)"*, *"opschonen/verwijderen"* (`strings/start.ts:288`, `strings/billing.ts:289`, `strings/migrations.ts:948`). Choose one and write it out.
- *haar* for a thing: *"Wacht op haar beurt"*, *"Lees haar voordat u begint."* It is correct and it sounds like a book. "Lees deze pagina voordat u begint."
- *e-mailadres* in most places and *mailadres* in ten.
- *"Allemaal aanvaarden"* on the acceptance screen, *"geaccepteerd"* on the card and the gift page, for one act.

### English, 83 sentences

**A relative's pages, and a link that does not work**

- *"Sign in as {account}. Google shares your address to confirm it; other accounts are refused."* (`strings/grant.ts:97`)
  - "Sign in as {account}. Google tells Ownpace which address signed in. Only that account will work."
- *"Do you not know {who}? Then close this page. You can also report this link."* (`strings/grant.ts:210`)
  - "If you do not know {who}, close this page. You can also report this link."
- *"Do you not know the password? Then stop here, and do this together with {who}."* (`strings/grant.ts:220`)
  - "If you do not know the password, stop here and do this together with {who}."
- *"Does Google not allow the connection? Then this address is not on Google’s list yet. Close the page and tell {who}. You did nothing wrong."* (`strings/grant.ts:234`)
  - "If Google does not allow the connection, this address is not on Google’s list yet. Close the page and tell {who}. You did nothing wrong."
- *"Not right? Then leave it: it changes nothing until it is confirmed. {who} sees that it waits."* (`strings/addresses.ts:178`)
  - "If it is not right, leave it. Nothing changes until it is confirmed, and {who} sees that it is waiting."
- *"Nothing you can do from here will fix that; please tell the person who sent you the link."* (`packages/shared/src/link-holder-refusals.ts:209`)
  - "You cannot fix this yourself. Please tell the person who sent you the link."
- *"This link cannot be used. It may have been used already, it may have expired, or the person who sent it may have withdrawn it. Ask them for a fresh link — issuing one takes them a moment."* (`packages/shared/src/link-holder-refusals.ts:114`)
  - "This link no longer works. It may have been used already, it may have expired, or the person who sent it may have turned it off. Ask them for a new link. Making one takes them a moment."
- *"We could not check this link just now. Nothing is wrong with it as far as we know — please try again in a moment."* (`packages/shared/src/link-holder-refusals.ts:125`)
  - "We could not check this link just now. As far as we know the link is fine. Please try again in a moment."
- *"Your permission was given, but something on our side went wrong storing it, so it was not kept. Nothing is connected yet. Please tell the person who sent you the link — this one is ours to fix, not yours."* (`packages/shared/src/link-holder-refusals.ts:307`)
  - "You gave your permission, but something went wrong on our side and it was not saved. Nothing is connected yet. Please tell the person who sent you the link. This is ours to fix, and you did nothing wrong."
- *"This account is not ready to be connected — {reason}. Nothing you can do from here will fix that; …"* (`packages/shared/src/link-holder-refusals.ts:539`)
  - "This account cannot be connected, because {reason}. You cannot fix this yourself. Please tell the person who sent you the link."
- *"This is the link I told you about. It opens a page of Ownpace. There you give permission to copy your {what} to {destination}. There is no hurry: the link works until {date}. Shall we do it together? Call me when you want to start."* (`strings/people.ts:42`)
  - "This is the link I told you about. It opens a page from Ownpace, where you give permission to copy your {what} to {destination}. There is no hurry. The link works until {date}. Shall we do it together? Call me when you want to start."

**Connecting an account**

- *"You signed in as {account}. Nothing is saved yet. Is this the right account? Then press {button}. If not, press {connect} again and sign in with the right one."* (`strings/connect.ts:33`)
  - "You signed in as {account}. Nothing is saved yet. If this is the right account, press {button}. If it is not, press {connect} again and sign in with the right one."
- *"This account is saved as {named}, but it is signed in as {account}. What is copied from it can be {account}’s. Is {named} right? Then press {button} and sign in as {named}. Is {account} right? Then press {button} and fill that in as the username first."* (`strings/connect.ts:621`)
  - "This account is saved as {named}, but it is signed in as {account}. So what is copied from it may be {account}’s. If {named} is right, press {button} and sign in as {named}. If {account} is right, press {button} and first fill that in as the username."
- *"The connection to this account has expired. On the Accounts page, press Reconnect or Replace credentials, whichever its row shows, and this will carry on from where it stopped — nothing is lost."* (`strings/migrations.ts:391`)
  - "The connection to this account has expired. On the Accounts page, press the button on this account's row. It says Reconnect or Replace credentials. The migration then carries on from where it stopped, and nothing is lost."
- *"Waiting for {person}: they have not signed in yet with the grant link, so there is nothing to test. Nothing is wrong with this account."* (`strings/connect.ts:529`)
  - "{person} has not signed in with the grant link yet, so there is nothing to test. The account itself is fine."
- *"They connect their own accounts themselves, so you never hold those credentials. Where no link can reach, you sign in together."* (`strings/start.ts:29`)
  - "They connect their own accounts, so their passwords never reach you. Where a link cannot be used, you sign in together." This brings the English to the Dutch, which is the owner's own sentence.

**While it runs, and when something fails**

- *"Set up and paused: nothing is copied before Start."* (`strings/start.ts:151`)
  - "Everything is set up. Nothing is copied until you press Start."
- *"Pausing loses nothing: Review and start continues from where it stopped."* (`strings/migrations.ts:76`)
  - "After a pause, Review and start carries on where it stopped."
- *"Migration has not started, so there is nothing to count here yet. That is normal for the first day or two: a migration begins once everything it needs is connected, and this page fills in on its own. Nothing is missing and nothing has gone wrong."* (`strings/migrations.ts:209`)
  - "Copying has not started, so there is nothing to count yet. That can take a day or two. It starts once everything it needs is connected, and this page then fills in on its own."
- *"Nothing is wrong with your migration and nothing is lost. Migrations already running finish normally, and scheduled copying picks up again by itself once the update is done. Any migrations you tried to start during the pause did not start: start them again after the update."* (`strings/migrations.ts:537`)
  - "Your migration is fine, and nothing is lost. Migrations that were running finish as usual. Scheduled copying starts again on its own once the update is done. A migration you tried to start during the pause did not start, so start it again after the update."
- *"The provider asked us to slow down. Nothing is wrong: this pauses and resumes on its own."* (`strings/migrations.ts:400`)
  - "The provider asked us to slow down. Copying pauses and starts again on its own."
- *"The destination will not accept this KIND of file. The account itself is fine — it is this file’s format or name that is not allowed there. Rename it in the old account, change the export format on the mapping, or leave these items behind."* (`strings/migrations.ts:491`)
  - "The destination does not accept this kind of file. The account is fine. The file’s format or name is not allowed there. Rename it in the old account, change the export format on the migration’s page, or leave these items behind."
- *"Not migrated: the old account would not hand this over, so nothing was migrated to the new one — there is nothing to check there. Try again if that has changed, or leave these items behind."* (`strings/migrations.ts:462`)
  - "Not migrated. The old account would not hand this over, so nothing reached the new one. Try again if that has changed, or leave these items behind."
- *"We could not classify this one. The provider’s own message is below — if it does not help, send it to us and we will look."* (`strings/migrations.ts:502`)
  - "We do not know what went wrong here. The provider’s own message is below. If it does not help, send it to us and we will look."
- *"Deleted on the old system, still on the new; your call, per item."* (`strings/migrations.ts:132`)
  - "Deleted on the old system and still on the new one. You decide for each item."
- *"Items the old system reorganised since they were copied. An old copy goes only when you remove it, or by automatic removal (if you turned that on)."* (`strings/migrations.ts:135`)
  - "Items that were moved on the old system after they were copied. An old copy is removed only when you remove it, or by automatic removal if you turned that on."
- *"Who could reach shared content on the old system; a checklist worked after finishing."* (`strings/migrations.ts:141`)
  - "Who you shared things with on the old system. A checklist to go through after you finish."

**Switching over, and what the screen says after a press**

- *"So the new system reflects the old one as of right now."* (`strings/finish.ts:67`)
  - "This brings the new system up to date with the old one."
- *"In cutover. If it was running, it migrates until the grace period ends."* (`strings/finish.ts:27`)
  - "Switching over. If it was running, it keeps copying until the grace period ends."
- *"Continuous. It keeps syncing after cutover. Ending each data type stops it; copies already made stay."* (`strings/finish.ts:31`)
  - "Still copying after the switch. It stops when you end each data type. The copies already made stay."
- *"If you finish before this is done, anything that arrives on the old system afterwards will not be migrated, and nothing will report it — Ownpace stopped watching."* (`strings/finish.ts:122`)
  - "If you finish before this is done, what arrives on the old system afterwards is not copied, and nobody is told. Ownpace no longer looks there."
- *"Nothing is added to or removed from either system. What is on the new system stays exactly as it is — this only stops Ownpace watching the old one."* (`strings/finish.ts:127`)
  - "Nothing is added to or removed from either system. What is on the new system stays as it is. Ownpace only stops looking at the old one."
- *"Your tier will not fall while this runs: the path keeps its slot until you end it, the same as a migration that has not finished. Deletions at the old provider stop being mirrored — anything you remove there stays in your new home. Changes you make there no longer overwrite the copies in your new home. We will not bill past twelve months without asking you again."* (`strings/migrations.ts:556`)
  - "Your tier does not go down while this runs. It counts like a migration that has not finished, until you end it. What you delete at your old provider is no longer deleted in your new home. What you change there no longer changes the copies. We will not bill past twelve months without asking you again."
- *"Keep syncing, and keep the tier"* (`strings/migrations.ts:561`)
  - "Keep copying, at the same tier"
- *"Past the cutover of {dataTypes}, the old system no longer decides what exists, so nothing is removed from the new system because of what happened there. Those rows have no remove button. To remove one after all, delete it on the new system yourself."* (`strings/queues.ts:25`)
  - "You have switched over for {dataTypes}. From then on, what happens on the old system removes nothing on the new one, so these rows have no remove button. To remove one anyway, delete it on the new system yourself."
- *"Past the cutover of this kind, the old system no longer decides what exists, so the old copy was not removed."* (`strings/queues.ts:65`)
  - "You have switched over for this data type, so the old system is no longer followed. The old copy was not removed."
- *"Deletes the copy of each of these {count} on the new system, one after another. Each is checked by itself first, as a single delete is, and the next is pressed only once it has answered. One that is refused stays here, with the reason. A refusal that speaks for all of them, or a delete that did not answer, stops the rest."* (`strings/queues.ts:158`)
  - "This deletes the copy of each of these {count} on the new system, one at a time. Each one is checked first, the same way as a single delete. One that is refused stays here, with the reason. If a refusal applies to all of them, or a delete gets no answer, the rest are left alone."
- *"Acknowledged. The target keeps its copy and this stops being reported unless the item reappears on the source and vanishes again."* (`packages/shared/src/operating-contract.ts:759`)
  - "Your choice is saved. The copy stays on the new system. This item is not reported again, unless it comes back on the old system and then disappears again."
- *"Removed from the target. The target's own bin still has it for whatever retention window that server keeps — this tool cannot restore it, but the server might still be able to."* (`packages/shared/src/operating-contract.ts:771`)
  - "Deleted on the new system. It is still in that system's bin for as long as it keeps things there. Ownpace cannot bring it back, but the new system may still be able to."
- *"The old copy has been removed from the target. The file itself is still there, under the name and folder the source moved it to — that copy was made before this removal and was checked again just now."* (`packages/shared/src/operating-contract.ts:789`)
  - "The old copy is removed from the new system. The file itself is still there, under its new name and folder. That copy was made earlier and was checked again just now."
- *"Nothing matched, so nothing changed. Check the domain and the wording — the substring is matched literally, not as a pattern."* (`packages/shared/src/operating-contract.ts:816`)
  - "Nothing matched, so nothing changed. Check the kind and the words you typed. They are compared letter for letter."
- *"Answer recorded — the migration acts on it from here on."* (`packages/shared/src/operating-contract.ts:723`)
  - "Answer saved. The migration follows it from now on."
- *"Closed without acting; the detector may raise it again if the situation persists."* (`packages/shared/src/operating-contract.ts:731`)
  - "Set aside. Nothing was done with it. If things stay as they are, the question may come back."
- *"Removed — gone, with no recovery path from here."* (`strings/confirmed.ts:15`)
  - "Removed for good. Ownpace cannot bring it back."
- *"Removed — moved to the target's own bin; a copy may still be recoverable there."* (`strings/confirmed.ts:14`)
  - "Removed. It is in the new system's bin, and you may still be able to get it back there."
- *"The source keeps changing afterwards and these numbers do not update; live progress above is the ledger speaking."* (`strings/confirm.ts:210`)
  - "The old system keeps changing after that, and these numbers do not. Live progress above shows where things stand now."
- *"Removes the migration’s settings and record; nothing at your source or destination is touched."* (`strings/migrations.ts:99`)
  - "This removes the migration’s settings and records. Nothing on the old or the new system is changed."

**Getting in, Billing, a recommendation**

- *"Where we reply. Nothing else is sent here."* (`strings/sign-in.ts:187`)
  - "We only use it to answer you."
- *"A guess is fine. The package follows what actually runs, so this is not binding."* (`strings/sign-in.ts:210`)
  - "A guess is fine. Your package is worked out later from what you move."
- *"A newer version of this page is available: reload the page to continue; anything you have not saved yet is lost."* (`strings/app.ts:77`)
  - "There is a newer version of this page. Reload the page to go on. Anything you have not saved yet will be lost."
- *"Manage your subscription, usage, and payments"* (`strings/billing.ts:12`)
  - "What you use and what you pay"
- *"Picked by you: each month bills at least {tier}."* (`strings/billing.ts:86`)
  - "You picked {tier}, so each month you pay at least the {tier} price."
- *"Done: {tier}'s pace and data room are yours now, and each month bills at least {tier}."* (`strings/billing.ts:114`)
  - "Done. You now have {tier}'s pace and data room, and each month you pay at least the {tier} price."
- *"You tell us that you know this person. That is enough: they are let in at once."* (`strings/gifts.ts:30`)
  - "You tell us that you know this person. That is enough for them to get in at once."
- *"With this code you are let in at once."* (`strings/gifts.ts:108`)
  - "This code gets you in at once."

**Closing**

- *""Delete my data" here means our data about you — not your own data. There are two things we never touch:"* (`packages/shared/src/erasure-scope.ts:119`)
  - "Erasing means the data Ownpace keeps about you. Your own mail and files are not part of it. Two things are never touched:"
- *"We have never deleted anything from it. Not during the migration, not at the end of it, and not when you close your account — the only thing this product has ever done to a source is read it. Whatever is in there stays exactly as it is, and it is not ours to remove."* (`packages/shared/src/erasure-scope.ts:62`)
  - "Ownpace has only ever read it. It deleted nothing there during the migration, and closing your account deletes nothing there either."
- *"The mail, calendars, contacts and files we copied are in your own system, in your own account, and they stay there. Closing your account does not reach into your new mailbox and does not remove a single message from it. What we erase is our RECORD of the move — the list of what was copied where, and everything we stored to do the copying — not the copies themselves."* (`packages/shared/src/erasure-scope.ts:83`)
  - "The mail, calendars, contacts and files we copied are in your own account, and they stay there. Closing removes no message from your new mailbox. We erase our own records, which are the list of what was copied where and what we stored to do the copying."

**The mails**

- *"During the Alpha, Google ends a connection after about seven days: that is normal, and nothing is broken."* (`packages/shared/src/notifications.ts:1653`)
  - "During the Alpha, Google ends a connection after about seven days. That is expected."
- *"Nothing is lost, and nothing was changed in either account because of this."* (`packages/shared/src/notifications.ts:1657`)
  - "Nothing is lost. Your accounts are as they were before this happened."
- *"grace period ended without a decision, so migration ended (on the Finish page: end each or keep it active):"* (`packages/shared/src/notifications.ts:450`)
  - "The grace period ended and nobody chose, so copying stopped. Choose on the Finish page:"
- *"The old system is authoritative again and syncing has resumed. If the MX mail record was changed, revert it by hand — this system does not change DNS."* (`packages/shared/src/notifications.ts:1528`)
  - "The old system is the one that counts again, and copying has started again. If you changed the MX record for your mail, change it back yourself. Ownpace does not change DNS."
- *"Nothing needs your attention urgently."* (`packages/shared/src/notifications.ts:1625`)
  - "Nothing needs you right now."

**The site and the Alpha guide**

- *"Five steps, and you decide when each one happens. Nothing is on a clock but you."* (`site/pages/en/how-it-works.md:3`)
  - "Five steps, and you decide when each one happens. Nothing has a deadline."
- *"You say when. At that point the migration finishes, and your old account is still sitting there, untouched, for as long as you keep it."* (`site/pages/en/how-it-works.md:53`)
  - "You choose the moment. The migration then finishes, and your old account stays as it is for as long as you keep it."
- *"No account, no email address, no sales call. If the price is wrong for you, that is the end of it and you have lost nothing."* (`site/pages/en/how-it-works.md:8`)
  - "You can see the prices without an account, an email address or a sales call. If the price does not suit you, you stop there and it has cost you nothing."
- *"Interrupt it, restart it, leave it for a month — it picks up where it left off."* (`site/pages/en/how-it-works.md:39`)
  - "You can stop it, start it again, or leave it for a month. It carries on where it stopped."
- *"Formats differ between providers and some things genuinely do not survive the crossing — the difference is whether it is clearly reported to you."* (`site/pages/en/how-it-works.md:47`)
  - "Providers store things differently, so some things cannot be copied. Ownpace tells you which ones, and why."
- *"Nothing is deleted at the source." "Your old account stays whole: it is your way back."* (`site/copy.mjs:107`)
  - "Nothing is deleted in your old account." "It stays as it is, so you can always go back."
- *"Ever. Your old account is your fallback, and Ownpace leaves it as it is: the software has no code that changes or deletes anything at a source. Some permissions allow more than Ownpace uses; How it works says which."* (`site/copy.mjs:320`)
  - "Your old account is your way back, and Ownpace leaves it as it is. The software has no code that changes or deletes anything there. Some permissions allow more than Ownpace uses. How it works says which."
- *"European, all the way down"* (`site/copy.mjs:321`)
  - "Run in Europe"
- *"Migrating off US cloud through a US service defeats the point. Ownpace runs in the Netherlands, in the EU, and the software is open source, so you can check that rather than trust it."* (`site/copy.mjs:324`)
  - "Leaving a US cloud through a US service would make little sense. Ownpace runs in the Netherlands, in the EU. The software is open source, so you can check what it does."
- *"Run it on your own machine and we never see your data, receive no usage data, and have nothing to be trusted with."* (`site/copy.mjs:326`)
  - "Run it on your own machine, and we never see your data or how you use it."
- *"Data flows old → new. Ownpace never writes to your old account, which is what keeps it a safe place to fall back to."* (`site/copy.mjs:331`)
  - "Data goes one way, from old to new. Ownpace never writes to your old account, so you can always go back to it."
- *"A paused migration is holding its place and can resume in a second, which is the point of it. Finishing is what frees the space."* (`site/pages/en/pricing.md:32`)
  - "A paused migration keeps its place, so it can start again at once. Only finishing frees the place."
- *"Tiers buy capacity; top-ups buy room."* (`site/pages/en/pricing.md:65`)
  - "A higher tier lets more migrations run at once and holds more data. A top-up only adds room for data."
- *"We do not take money from inattention."* (`site/copy.mjs:369`)
  - "You do not pay for a migration you forgot."
- *"we ask you — in one click — whether to keep it or finish it"* (`site/pages/en/pricing.md:70`)
  - "we ask you whether to keep it or finish it. One click is enough to answer."
- *"Do you delete something in your old account? Then the copy at your new provider stays. Do you want that copy to go too? Then open the migration's Deletions page"* (`site/pages/en/alpha-guide.md:62`)
  - "If you delete something in your old account, the copy at your new provider stays. To delete that copy too, open the migration's Deletions page"
- *"Has everything been copied once? Then choose Check on the migration"* (`site/pages/en/alpha-guide.md:87`)
  - "Once everything has been copied, choose Check on the migration"
- *"The service may falter."* (`site/pages/en/alpha-guide.md:32`)
  - "The service may stop working now and then."
- *"Which ones those are, what cannot come along (yet), and what else is good to know, is on the page Known limitations."* (`site/pages/en/alpha-guide.md:144`)
  - "The page Known limitations says which ones those are, what cannot come along yet, and what else is good to know."
- *"With that code you are let in to the Alpha at once."* (`site/pages/en/gift.md:14`)
  - "That code gets you into the Alpha at once."
