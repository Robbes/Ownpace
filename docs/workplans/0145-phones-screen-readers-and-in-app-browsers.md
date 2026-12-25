# Workplan 0145 — Phones, screen readers and in-app browsers

> **In one line:** The web app on phones, screen readers and in-app browsers: phone menu focus, `CreateMapping` wizard focus, the consent popup opened on the press, grant page language, ARIA state, axe and WebKit tests, an accessibility statement.

## Status — 2026-12-25 (update this block at the end of every session)

**2026-12-25, build: in *Start a migration*, a new account's form stands under the row that asks
for it, for alpha.46.** Seen beside the change to *Accounts* of 2026-12-24 (below), and the same
remark of the owner's taken to this step.
- **What was so.** On *Where does it go?* the forms for new accounts were drawn after all the rows of
  data types. One row and its form fit a phone's first window; with the four rows of an iCloud
  account, the form began under the last of them.
- **What changed.** Each form is drawn inside the list item of the first row that asks for its
  account (`firstToAsk`, `ToStep`), the export's row included. A later row that asks for the same
  new account draws no second form and says *Goes to the account you add above: …*. When the first
  row chooses another, the form stands under the next one that asks.
- **Tested.** Three unit cases on the two rows of the wizard's own flow, and a browser case on a
  phone that walks to the step with every data type of an iCloud account: each form above the row
  after it, the first one beginning in the first window, one form for each new account, and the
  page fits. Five breaks, each failing a case.

**2026-12-24, build: on *Accounts*, the fields come right under the provider that was picked, for
alpha.45.** Two remarks of the owner's, from adding accounts on a phone the evening alpha.44 went
live.

- **The fields stood at the far end** (*"it is weird to select a provider, and find the fields to
  fill in way at the bottom"*). *Add an account* drew its form under the whole chooser. At 390
  pixels the cards stand one under the other, fifteen on the source side: photographed in Chromium,
  the page was 3,769 pixels long before a pick and 4,549 after one, in a window of 844, and the one
  thing a pick changed on the screen was the card's border. A pick now folds the list away
  (`FrontDoorChooser`): the picked card stands alone, a button under it opens the list again, and
  the form follows. The page goes to that card, with focus on it. With the last card picked the page
  is 1,484 pixels, and the first box is in the first window.
- **T2's half of it.** The picked card said so with `aria-pressed`. Alone, it is no button: the group
  it stands in is named *Chosen: …*, and the check mark beside its name stays.
- **The name of the account before** (*"when adding Microsoft, then Cirrux, and still seeing that
  Microsoft name"*). The page kept *Name for this account* across a pick, the other side and the next
  opening. Each of the three now starts with nothing typed; a Cancel still keeps what was typed for
  the same card. The box carried no asterisk and *Add and test* waited for it all the same, which
  nobody met while it held the earlier name. Left empty, the account is named after its address, or
  after its provider where it has none, which is how a sign-in that lands already named it; the box
  shows that name in grey.
- **Tested.** `a-state-said-in-words` for the chooser and `Connections.unit.test.tsx` for the page;
  each rule was broken once to see a test fail for it, eleven breaks. In the browser, on a phone in
  Dutch (`managed-ui.ui.test.ts`), the card farthest down is the one pressed: the picked card must
  be at the top of the window and clear of the header, the name's box in the same window, and the
  page less than half as long as with the list.
- **Seen beside it, not changed.** In *Start a migration*, *Where does it go?* draws a new account's
  form under all the rows of data types and not under the row that asked for it, since one form can
  serve several rows. With one row it stands right under it, as photographed; with more rows it has
  not been looked at on a phone.

**2026-12-24, build: a new screen's heading keeps focus once its data is read, for alpha.43.** The
browser cases written that day found three things that the unit tests could not:

- **Focus went with *Loading…*** (T3 (b)). A screen that draws its title over *Loading…*, and again
  once its data is read, draws two elements, and the first took focus with it when it went: seen in
  Chromium on Accounts, Billing and a first visit to Migrations, and read in the source of a
  person's page. `useNewPageTakesFocus` now gives it to the heading that takes that one's place, for
  as long as the reader has pressed nothing. It is one rule for every screen, so
  `managed-ui.ui.test.ts` opens every entry of the menu by keyboard, with answers that take a
  moment, and asks for focus on its one heading once all is drawn: the next such screen is in it.
- **Two page headings on the appliance's Accounts and log.** Both draw their own `<h1>` and the bar
  kept its own beside it, as 0159 §6 item 1 had found of two others. `appliance-ui.ui.test.ts` now
  asks for one on each of the appliance's screens, with no exception left.
- **A card that a link names, pushed down again.** `useBroughtIntoView` scrolled once the last answer
  was counted as read, which is before it is drawn, so a card above could still push the named one
  down. Chromium holds the place by itself, and a browser need not: with that held off, *Invoice
  details* stood more than 400 pixels too low on a phone. It now waits until the last answer is drawn,
  and leaves somebody who scrolled or pressed something meanwhile where they are.

**2026-12-23, build: a tab left open across a deploy says so, and a first visit is 0.6 MB, for
alpha.42.** The reload prompt of 2026-09-29 (below) offers a reload when the site serves a newer
build. A tab that had not reloaded went blank all the same: the Billing screen and the two notes at
*Start* are files of their own, a deploy replaces them under other names, the web image's nginx
answered a name that is gone with the page (`try_files … /index.html`), and nothing in the app
caught the import that failed. Seen in Chromium on `a8e799ab`'s build, with that answer and with a
404 alike: an empty `#root`.

- **The serving** (`apps/web/nginx.conf.template`). `location /assets/` answers 404 for a name that
  is gone. A file that is there is kept for a year (`immutable`), on a line without `always`, so
  the 404 is not kept. The page is `no-cache`, as `version.json` was. Each carries 0158's five
  headers. The appliance has answered so since 2026-09-29; its other rule, that any address with an
  extension is a file, stays off managed, where a grant link is `<id>.<secret>`.
- **Compressed.** The app's own files, over 1 kB, for a browser that asks, with `Vary`; `/api/`
  says `gzip off` (BREACH). The first load, page, script and stylesheet: 2,087,179 bytes before,
  581,102 after (level 5). In Chromium at 1.6 Mbit/s, something is on the screen after 3.6 s, where
  it took 10.6.
- **The app.** `FaultBoundary` stands around the app (`App.tsx`) and, through `lazyPart`, around
  each part loaded on its own; `React.lazy` is called nowhere else. It says one of three things and
  offers *Reload the page*: Ownpace has been updated, only when `version.json` names another build;
  this part could not be loaded, when nobody can say why; something went wrong, for any other
  fault, never in the error's own words. Two notes gone side by side say it once. A part that did
  not load is asked for again when it is opened again, so a line that came back brings it.
- **It reloads by itself once in a tab**, remembered in the tab's own storage, and only where all of
  these hold: the site serves another build, the part is the whole page (Billing), and nothing on
  the screen can be typed into. Everywhere else the moment is the person's, as with the prompt.
- **While a part loads slowly.** Billing already drew its heading and a spinner (0159 §6 item 2).
  The notes at *Start* drew nothing; after a second they show the *Loading…* line other pages show.
- **The words, for the owner's reading.** EN: *"Ownpace has been updated. This part of the page
  needs the new version."*, *"This part of the page could not be loaded. Check your connection
  first."*, *"Something went wrong on this page."*, each followed by *"Reload the page; anything you
  have not saved yet is lost."* NL: *"Ownpace is bijgewerkt. Voor dit deel van de pagina is de
  nieuwe versie nodig."*, *"Dit deel van de pagina kon niet worden geladen. Controleer eerst de
  verbinding."*, *"Er ging iets mis op deze pagina."*, *"Laad de pagina opnieuw; wat nog niet was
  opgeslagen, gaat daarbij verloren."* No *u*: the app's own boundary stands around a person's pages
  too, which may say *je*.

The guards, each seen red first and then against mutations, every one of which turned one red:
`scripts/a-tab-left-open-across-a-deploy.unit.test.ts` (the template's reading, the appliance's
answers beside it, and a run on the real nginx where there is one; twelve mutations of the
template), `apps/web/src/components/a-part-that-did-not-load.unit.test.tsx` and
`apps/web/src/a-fault-that-left-a-blank-page.unit.test.tsx` (twenty-one of the app's), and
`test/ui/managed-ui.ui.test.ts`, *a tab left open across a deploy*, in Chromium over the built
bundle (three).

**2026-12-23, build: T8 (b) and (c), for alpha.42: axe reads the screens people meet first, and
two pages open as an Android phone and as an iPhone.** The owner said yes to open question 4 the
same day and added the Android run (quoted there). Both are in `test/ui/managed-ui.ui.test.ts`,
on the bundle that ships, under the policy nginx serves it with:

- **axe (b).** `axe-core` 4.14.1, a root dev dependency that is in no bundle and no image. It
  reads eighteen screens in Dutch, each at 1280 and at 390 pixels, and the open menu, which only
  a phone has: the sign-in and request-access pages, the Microsoft guide, *Migrations*, the seven
  screens of *Start a migration*, a migration's grant link, the four steps of a person's, and both
  progress links. Its rules are WCAG 2.0, 2.1 and 2.2's, levels A and AA. A violation it calls
  serious or critical fails the case, and the failure names the rule, the screen, the width, the
  element and axe's help. A screen is read from its top, with every fold open, once what it asked
  for has come and nothing on it moves. A reading that did not look at the text and the targets,
  or could not finish a rule, fails too.
- **What axe found.** On the pages §3 names, no violation of any impact. On the guides two, both
  serious and both fixed here, so the list of known violations is empty:
  - The Microsoft guide's command lines scroll inside their own block, and Safari, says axe, does
    not let a keyboard into such a block by itself (`scrollable-region-focusable`; Chromium does,
    tried). A guide's code block now takes the focus, as its tables do
    (`apps/web/src/pages/Docs.tsx`; guard `Docs.unit.test.tsx`).
  - In the Alpha's build, the line above every guide told its link, *Request access*, apart by
    colour alone (`link-in-text-block`). It is underlined now, as 0159 D5 has it
    (`apps/web/src/components/AlphaNote.tsx`; guard
    `a-guide-you-can-read-before-you-sign-in.unit.test.tsx`).

  Neither of §3's guesses came true: the step labels went with the wizard (0153 D5), and the
  actions on *Migrations* are 24 pixels high. What axe left undecided is the contrast of arrows
  hidden from screen readers. The Alpha's build was read once by hand, on all these screens, the
  fourteen guides and their list; the suite's axe cases read the build without the Alpha's notes.
- **Android and iPhone (c).** The sign-in page and a person's grant link, each opened as a Pixel 10
  (360 pixels wide) in the suite's Chromium, on every run, and as an iPhone SE (375) in WebKit.
  Each shows its heading, has its stylesheet, fits the width and logs no error. The first is
  Chromium with a Pixel's screen, touch and user agent; the second is WebKit for Linux with an
  iPhone's. Neither is the phone itself, so T0 and T10 stay.
- **CI.** On GitHub's runner `ui-tests` installs WebKit with its system packages and sets
  `UI_WEBKIT=required`, so a WebKit that is missing fails the suite. The self-hosted runner gets
  none (D3); there the suite skips the two iPhone cases and says so in its output. The key of the
  browsers' cache names them, and the job may take 20 minutes (*was* 15). Guard:
  `scripts/an-iphone-check-that-skipped-itself.unit.test.ts`. The packages come from Ubuntu's
  archive, usually within a minute. On the evening of 2026-12-23 they took eleven minutes on one
  run, and on another they were not there after fifteen, with no test begun. So apt asks the next
  server after 20 silent seconds, and each of three tries has four minutes.

Where the build differs from §3:

- **axe is not added with `page.addScriptTag`.** That puts an inline script in the page, which the
  policy refuses (`script-src 'self'`, 0158) and reports, and the suite's last case would then
  fail on a violation of the test's own making. The source is evaluated in the page instead, so
  the policy the app is tested under stays as it ships.
- **More is read than §3 lists**: a person's links (0174), the menu, *Your new address* (0168's
  screen of *Start a migration*), and one guide, which 0148 T6 proposed for this scan.
- **On the phones the grant link is a person's** (0174), not a migration's: somebody without an
  account here opens it, on a phone of their own.
- **WebKit runs on a push too.** §3 skips it there, because a push ran on the self-hosted runner.
  Since 2026-11-08 a push runs on GitHub's arm64 runner while a switch (`CI_PUSH_ON_SELF_HOSTED`)
  is off, and that run on `main` is the one a release reads. So the job asks which runner it has,
  not which event started it. The first version asked for a pull request, and no commit a release
  is cut from would have opened an iPhone.

**Proved by breaking**, each defect taken out again. For axe: a defect on each of the eighteen
screens failed its case at both widths (pale text, a label taken away, an ARIA attribute that is
invalid or not allowed, two targets of 16 pixels side by side, a list item that is none, a pale
line in a closed fold, the guide's block without its focus), and one in the menu alone failed at
390 pixels only. So did an entry in the list with no violation left, WCAG 2.2 AA's tag dropped, a
heading that keeps pulsing, and `page.addScriptTag` after all. For the phones: a line 500 pixels
wide, an error in the log, no stylesheet, and `UI_WEBKIT=required` with no WebKit. The guard
refused each of thirteen mutations of `ci.yml`, `e2e.yml` and the suite. A first version read
*Check, then start* before its warning about the data limit had come, and missed a pale line under
the bar at the top; that is why a screen is read when it is, and from its top.

**WebKit itself was proved in CI**, since it was not installed where this was built and the iPhone
cases were run with Chromium in its place there. On the hosted runner (2026-12-23, 19:32 UTC) it
starts, and both pages pass in it. The job took 5 min 16 s, where `main`'s last three took about
3 min 50 s: 41 seconds to install WebKit and its system packages, and the rest for the readings and
the phones.

The statement (`site/pages/en/accessibility.md`, `site/pages/nl/toegankelijkheid.md`) now says
what axe reads, and under *What we have not checked yet* what it does not, and that two pages open
in WebKit, which is not Safari on an iPhone; its new Dutch lines are the owner's to read. Stage 9
of the runbook, `docs/testing.md` and 0131's row say the same.

**2026-12-23, build: T7 (b), for alpha.41: help a finger can reach.** T3 (b)'s focus half is
merged (#2476, `bdc96af5`); this was the statement's other, and last, known gap, *"some help only
appears when you hover with a mouse"*. All three parts of §3 (b):

- **Verify.** What each result means is in a fold under the report's table, *What the results
  mean* (`verify.meanings`): the verdicts the report has, in `STATUS_STYLE`'s order, the evidence
  word, and *not measured* where a size was not compared. Each is the word in its colour, then its
  help. The row's and the overall verdict's `title` is now the server's token, as elsewhere in the
  app; the help is in no `title` any more. `docs/i18n-prose-boundary.md` says so.
- **The Mappings row actions** needed nothing: each already says its word beside its icon, at every
  width, and `ACTION`'s `min-h-6` is WCAG 2.5.8's 24 px. Their `title` repeats the word.
- **The other `title` uses**, read through once: 90 in the app, of which 66 repeat what is on the
  screen (44 of them a component's `title` prop, drawn as its heading), 11 show a token (an id, a
  hash, a server code) and 13 held information shown nowhere else. Eight were on a customer's
  screens: *left as they are* on the progress strip (`LiveProgress`, now a *Why?* fold), *name
  not recorded* (*Confirmed*'s legend), the qualification evidence on *Accounts* (in the server's
  English: dropped, the refused one is said on the card and *Test* says them fresh), the earlier
  export badge (*Deletions*, a *Why?* fold under its intro, also where the only ones are kept),
  *Pause* (a line and a fold under the bar while it is offered, `mappings.action.pause.hint`),
  and the day and time beside an age on *Moves*, *Set up* and *Sharing* (a `<time>`, with who
  decided). Five were on the operator's console: the last pass's time, why an address is not a
  link, where a link opens (now the link's description, with an icon), and two times on *Money to
  give back*; two more of its times and the test badge's marker went the same way, so the
  console has none either. The evidence chips on *Deletions* keep their `title`: the list's lead
  says what each means.

Where the build differs from §3: Verify's help is in the screen's own fold, as *Technical
details* is, not `Hint`: it is a list, one line per result word, as *Confirmed*'s legend. The
guard is not `a-reason-a-finger-can-read.unit.test.tsx`: each screen's own test file holds its
case (`Verify.unit.test.tsx`, *says what each result means in a fold a finger opens, no help left
in a title*, in EN and NL; and `LiveProgress`, `Confirmed`, `Connections`, `Deletions`,
`MappingDetail`, `Moves`, `Setup`, `Sharing`, `Support`, `money-to-give-back`,
`an-organisation-the-operator-can-close` and `a-test-organisation-marked-from-support`). Each of
seven mutations of Verify's fold made its guard fail (the help back in the row's `title`, no fold,
every verdict listed, the evidence's help in a `title`, no *not measured*, a term not
capitalised, the fold open), and each of eleven of the other screens' (no *Why?* fold on the
progress strip, no legend line on *Confirmed*, the evidence back in a `title` on *Accounts*, the
earlier-export intro only while one waits, no *Why?* fold under it, no line under *Pause*, the
line in every state, no day on *Moves*, on *Set up* and on *Sharing*, no one named on *Sharing*).
The statement moves the line from *Known gaps* to *What we have done*, and *Known gaps* now says
we know of none; the new Dutch lines (the statement's, `verify.meanings`, `verify.notMeasured.help`,
`verify.help.SKIPPED`, `confirmed.noKey.help`, `deletions.earlierExports.why`,
`mappings.action.pause.hint` and the shortened `mappings.action.pause.why`) are the owner's to read.

**2026-12-23, build: T3 (b)'s focus half, for alpha.41; T1's skip link and T3 (b)'s titles read
as done.** The alpha is launched (0131's Status, 2026-12-22), so §4's *after the first invitation*
is now, and the accessibility statement's first known gap, *"a new screen is not announced"*, was
this half. `useNewPageTakesFocus` (`apps/web/src/components/NewPageAtTheTop.tsx`), called by
`Layout` and by `PublicDocs`, gives a new page's heading focus:

- **the heading** is the frame's `<h1>`, the bar's or the page's own (`OWN_H1_PREFIXES`); a page
  that draws it once its data is read is waited for, until it comes or focus moves. An address
  that names a section of the new page (`/docs/<guide>#<section>`) gives focus to that section,
  where the guide has scrolled;
- **when**, as T3 (a)'s scroll: a new path by a link or by the app; not the first load and not
  Back or Forward (`POP`), and not a new query or `#section` on the same path;
- **not over the page's own choice**: only focus left on the frame (the sidebar, the bar, the skip
  link) or on nothing moves. A field the page focuses itself, and a dialog outside the frame,
  keep it;
- **no jump**: `preventScroll`, `tabindex="-1"` set on the heading, and `data-new-page-heading`,
  for which `apps/web/src/index.css` draws no ring, as for `<main>` after the skip link.

Where the build differs from §3: §3 says *"focus goes to the page's `h1`"*; a guide's section
link gives it to the section instead, and a page's own focus wins. A link in the phone menu
gives it to the new page, as T1's notes foresaw; to the page already shown, still to the menu
button. **Guard**: `apps/web/src/pages/a-step-that-starts-at-the-top.unit.test.tsx`, as §3 says,
with thirteen cases in *a new page's heading takes focus*, and
`a-guide-you-can-read-before-you-sign-in.unit.test.tsx`'s link between guides. Each of seven
mutations made the guard fail: the hook not called (8 cases), focus on `POP` too (3), no
`preventScroll` (2), focus over the page's own (2), no wait for a late heading (1), a late
heading taken after focus moved (1), and no section (1). The statement (`site/pages/en/
accessibility.md`, `site/pages/nl/toegankelijkheid.md`) moves the line from *Known gaps* to
*What we have done*, reviewed 2026-12-23; the new Dutch line is the owner's to read.

T1's skip link and T3 (b)'s titles were done before, and their rows said otherwise: the skip
link is `nav.skipToContent` (0159 T1, #1613), and each screen's title is `Layout`'s
(`document.title`, 0159 T1, #1613), as the entry of 2026-11-23 below found. Both rows say so now.

**2026-12-18, index pass (0147 T3): T2 is built.** Docs only. T2 still read *Proposed*. Read on the
screens on 2026-12-18, each part of §3's T2 is built, or went with the screen it named:

- the chooser's cards carry `aria-pressed`, and the picked one a check mark
  (`apps/web/src/components/FrontDoorChooser.tsx`:80; guard `a-state-said-in-words.unit.test.tsx`),
  merged in #1617 (2026-10-17);
- each Finish step says its state in words beside its icon, *done*, *needs attention* or *not yet*,
  in both languages (`apps/web/src/pages/Finish.tsx`:116-118; guard
  `a-finish-state-said-in-words.unit.test.tsx`), merged in #1624 (2026-10-17);
- the two labels are translated, and a literal word in an `aria-label` is refused
  (`apps/web/src/i18n/hardcoded-text.unit.test.ts`, 0153 T6 (c), #1347); the scope manifest's is
  `scope.title` (`apps/web/src/components/confirm/ScopeManifestPanel.tsx`:100);
- the experimental tag is part of its card's accessible name
  (`a-card-that-says-it-is-unproven.unit.test.tsx`, 0131 T2 (a));
- the wizard's progress strip went with the wizard (#1463, 2026-10-04). *Start a migration* says the
  step as a sentence, *Step n of total* (`apps/web/src/pages/StartMigration.tsx`:1094), so there is
  no strip left to mark `aria-current` on.

**2026-11-23, build: T9 (b), the statement, on branch
`claude/ownpace-public-readiness-y7orc6-accessibility-statement`; merged as #2076 on 2026-11-23 at
about 14:27 UTC (`62d015fa`).** An outside,
read-only check of this repository (at `5b51a82b`) reported the statement missing. Built ahead of
the order in §4, which put T9 (b) after 0139's legal pass; the Act question (open question 5)
stays with that pass, and the statement says nothing about the Act.

- **The pages.** `site/pages/en/accessibility.md` and `site/pages/nl/toegankelijkheid.md`, page key
  `accessibility` in `site/build.mjs` (`PAGE_KEYS`, `SOURCE`, `META`) and `site/copy.mjs` (`files`,
  `nav`), written to `accessibility.html` and `nl/toegankelijkheid.html`. From `site/pages/`, not
  `site/legal/`: it is not a legal text (§2, D4), nobody accepts it, and it has no *Version* line.
  The site's footer links it on every page, beside Privacy and Terms; the layout's language switch
  links each to the other.
- **What it says.** WCAG 2.2 level AA, *aimed for*, not met in full, with no independent audit
  (0011's is still open). The scope: the site, the app at app.ownpace.eu with the grant and
  progress pages a link opens, and the appliance, which shows the same screens; the identity
  provider's sign-in page and Google's, Microsoft's and Dropbox's consent screens are named as
  not ours. What was done: T1, T3 (a), T4, T7 (a), T8 (a) and 0159's sweep, with its axe numbers
  (§3 there). **The known gaps**, read against the code on 2026-11-23, each from an open row:
  - *a new screen is not announced*: T3 (b)'s focus half. Each screen's title is 0159 T1's
    (#1613); focus on a route change is still left where it was (`NewPageAtTheTop.tsx`'s header);
  - *some help only appears on hover*: T7 (b). `Verify.tsx` still gives the verdict and evidence
    help, and *not measured*, only as `title`; the other `title={t(…)}` uses (61 in shipped
    files) have not been read through.

  **Not checked yet**: T10's walk with VoiceOver and TalkBack and its 200% step (⏳ owner), the
  in-app browsers (T10, 0140 T3), and T8 (b) and (c), axe and WebKit in CI (open question 4)
  *(2026-12-23: T8 (b) and (c) are built, the entry at the top)*.
  **Not listed as gaps**, because the code shows them done: T1's skip link (0159 T1, #1613,
  `nav.skipToContent`), and T2 as far as it still applies: the chooser cards carry `aria-pressed`
  (`FrontDoorChooser.tsx`), Finish's states are in words (`a-finish-state-said-in-words`), and
  the wizard whose step labels T2 named retired (0153 D5); *Start a migration* says *Step n of
  m* in text. T2's and T1's rows are left as they were for whoever closes them.
  The contact is `SUPPORT_EMAIL` (`site/prices.mjs`), the address 0144 T6 and the privacy policy
  use; the five working days are privacy §1's own words. *Last reviewed: 2026-11-23*.
- **The app links it** through `apps/web/src/services/accessibility-link.ts` (a table per
  language on `legalSiteFrom`'s origin, as `tester-guide-link.ts` does it) and
  `components/AccessibilityLink.tsx`: under the sign-in page beside *Service status*, in the
  menu above *Sign out* (both editions), and on a line of its own at the foot of both grant
  pages, below the privacy policy and the terms (not in their line, which lists what a person
  accepts). Words: *Accessibility* / *Toegankelijkheid*. And at the foot of the progress page a
  link opens (`View.tsx`), where the managed service links its privacy policy beside it (the
  owner, 2026-11-23, asked whether a person with only that link should reach the policy too:
  *"Yes, add it"*). An appliance links no policy of ours there: it is its owner's service, under
  their policy (the share mail's rule, `packages/shared/src/privacy-policy-link.ts`).
  `View.unit.test.tsx` holds both, each test failing with its half of the rule taken out.
- **The guards.** `site/an-accessibility-statement.unit.test.ts`: the statement in every
  language the site builds, each the other's switch, every page's footer linking its own
  language's, a WCAG version and level, a `mailto:` link to `SUPPORT_EMAIL` inside `<main>`, and
  a *Last reviewed* / *Laatst nagekeken* date, the same in both, no more than twelve months old.
  On `main` at `db37bf4`: 6 of 6 failed (*renders no accessibility statement in "en"*); on the
  branch: 6 of 6 passed. `scripts/a-policy-link-that-answers.unit.test.ts` gains point 8: every
  address the app's module gives is the file the build writes, on the legal pages' origin, and
  no other shipped file names it.
- **The owner read both texts**, as 0139 does for public texts, and chose, 2026-11-23: *"Yes,
  publish as it is"*.

**2026-11-08, records: T8 (a)'s last part merged.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-a7-records-cleanup`, merged as #1844 (`200185fd`), read from
GitHub on 2026-11-08. The entry below, and T8's row, put the Alpha's build on a phone on a branch:
it merged as #1814 on 2026-11-05 at 11:35 UTC (`1b203759`), so it is in alpha.5 and alpha.6, and the
row says so.

**2026-11-05, later, build: T8 (a)'s last part, the Alpha's build on a phone.** On branch
`claude/ownpace-public-readiness-y7orc6-alpha-phone`. Live serves the bundle built with
`VITE_OWNPACE_STAGE=alpha`, and the suite opened only the one CI and the OTA stack build, which
has neither the Alpha note nor `AlphaGoogleLine`. `test/ui/managed-ui.ui.test.ts` now builds
the Alpha's too (vite alone, into a temporary folder removed after), serves it with the same
fixture server, and opens three places in it in Dutch on a phone: Migrations, under the note
and its link to the guide; *Start a migration*'s accounts screen for a Google source, under the
line and its link; and a migration's grant link, under the line above its button. Each fits 390
px. A `minWidth: 500` on the note and on the line failed all three, on their width; the other
build's eight phone cases passed with it, as they never meet either. The suite passed 51 of 51
twice after, in about 97 s. T8 (a) is complete with it; (b) and (c) are unchanged.

**2026-11-05, build: T8 (a) for the app's own pages.** On branch
`claude/ownpace-public-readiness-y7orc6-phone-width`. `test/ui/managed-ui.ui.test.ts` opens four
more pages in Dutch on a phone (390 × 844, `isMobile`, `hasTouch`) and holds each to the phone's
width with the grant and view links' check, now one function, `expectItFitsAPhone`: the
sign-in page, the request-access page, Migrations, and every screen of *Start a migration*
(`/start?person=…`; the wizard retired, 0153 D5). On Migrations the menu button opens the drawer
with focus on its close button, and Escape closes it with focus back on the menu button (T1). In
the flow each Next and *Klaarzetten* is pressed from below the top, and the next screen opens at
the top with focus on its heading (T3 (a)). None of the pages scrolls sideways at 390 px. Each
check failed once against a broken app (a `minWidth: 500` on three pages, each focus move and
the scroll to the top removed), and the suite passed 48 of 48 twice afterwards. Still open in
(a): the Alpha bundle's `AlphaGoogleLine`, which this suite does not build. (b) and (c) are
unchanged: the dependency and the CI minutes are the maintainer's (open question 4).

**2026-10-21: the grant and view fixtures exist** (0141 T12 (b), merged as #1646 on 2026-10-21,
`fb7962c5`). `open()` in `test/ui/managed-ui.ui.test.ts` has a `phone` option (390 × 844,
`isMobile`, `hasTouch`). The grant and progress links, a migration's and a person's, are opened
with it in Dutch, in the non-Alpha bundle, with every fold open, and checked for sideways
scrolling. Two lessons for the rest of T8 (a):

- With `isMobile`, a page that is too wide does not scroll: the browser zooms out and
  `innerWidth` grows. So the check must hold `innerWidth` to 390, not only `scrollWidth` to
  `innerWidth`.
- A closed `<details>` is not laid out, so the folds must be opened before measuring.

Still open in T8 (a): the other four pages (`/login` in Dutch, `/request-access?locale=nl`,
`/mappings`, `/mappings/new`), the menu-focus and wizard-top checks, and the Alpha bundle's
`AlphaGoogleLine` at phone width. T8 (b) and (c) are unchanged.

**2026-09-29, build: the deploy check and the reload prompt (the owner: *"build the deploy check
and the reload prompt in this session"*), on branch `claude/affectionate-mayer-xqkjdh`, after the
fix below merged.** Both answer the owner's question of the same day, whether a deploy could
prevent a page and an API from two builds. A deploy can for the images; only the page can for a
tab left open across one.

- **The web build writes its own build beside the page.** `vite.config.ts` emits `version.json`,
  `{ version, commit }`, from the same two constants it stamps into the bundle, so the file and
  the page cannot disagree. The web image's nginx serves it with `Cache-Control: no-cache` and a
  404 when it is missing, never the page in its place. The appliance serves it under `/ui/`, and
  now caches hard only what Vite fingerprints (`assets/`), where it cached every file but the
  page for a year.
- **`deploy-live.sh` refuses a web app that is not the release's.** Step 7 asked `/api/version`,
  which the web image's nginx hands to the API, so a web image that did not move beside the API
  passed. It now also asks `/version.json` at the app's address: another commit, another
  version, no file or the page in its place is a deploy that did not take (exit 3, the hold
  stays). A tag cut before this has no `/version.json` and cannot pass, as a tag cut before
  #1271 cannot pass the exposure check. `stand-up-live.sh`, the first bring-up, is unchanged: it
  builds both images at once from one checkout.
- **An open page offers a reload when the site serves a newer build.** `NewVersionPrompt`, in the
  layout of both editions, asks `version.json` (`services/served-build.ts`) when the page opens,
  when the person comes back to the tab, every five minutes while it is in front, and at once
  after an answer the page could not read. When the site serves another build than the page's
  own, on a part both know, it shows one sentence and one button. It never reloads by itself.
  It compares with the site's build, not the API's: after a deploy that moved only the API, a
  reload would load the same page again, and the prompt would never go away.
  EN: *"A newer version of this page is available. Reload the page to use it; anything you have
  not saved yet is lost."* / *Reload the page*. NL: *"Er is een nieuwere versie van deze pagina.
  Laad de pagina opnieuw om die te gebruiken; wat u nog niet hebt opgeslagen, gaat daarbij
  verloren."* / *Pagina opnieuw laden*. For the owner's reading.

  The guards, each run against a mutation:

  - `scripts/a-deploy-from-a-named-tag.unit.test.ts`: every deploy that takes now asks
    `/version.json` after `/api/version`, and four more ways a deploy did not take: the web
    image names another commit, another version, answers 404, or answers the page in the
    file's place. Mutations: no web check (36 failed); a web commit ignored (2).
  - `scripts/ui-build-output.unit.test.ts`: the appliance's build, handed a `GIT_SHA`, writes
    `version.json` with the root `package.json`'s version and that commit, the one the page is
    stamped with (the plugin reads the stamp's own `define`, so `a-release-that-names-itself`
    still finds the stamp read from `GIT_SHA`). Mutations: the plugin left out (1); the file
    reading another key than the stamp (1).
  - `apps/selfhost/src/static-ui.unit.test.ts`: `/ui/version.json` is served as JSON with
    `no-cache`. Mutation: the old rule (1).
  - `apps/web/src/services/served-build.unit.test.ts` (eight) and
    `apps/web/src/components/NewVersionPrompt.unit.test.tsx` (eight): nothing while the site
    serves the page's build; the sentence and button in `en` and `nl` when it serves another;
    a reload only when pressed; asked again on return to the tab, every five minutes, at once
    after an unreadable answer, and once more when told to while a question is still out (a
    race the screenshots found: the return was dropped while the first question was out);
    nothing when the site cannot say. `api.unit.test.ts`: an unreadable answer asks once.
    Mutations: never compares (7); not asked on return (1); an unreadable answer does not ask
    (1). The race test failed before the fix.
  - Screens from the branch's build at phone width, the fixture server answering
    `/version.json` with another build after the page opened: no prompt before, the prompt
    after the tab comes back, in both languages.
  - Gates: `pnpm exec vitest run --project unit-browser --maxWorkers=3` 137 files, 2612 tests;
    `pnpm exec vitest run --project unit scripts apps/selfhost` 251 files, 4494 tests;
    `pnpm test:ui` 2 files, 31 tests (every page now asks `version.json`, and the smoke refuses
    any failed request); `pnpm typecheck` and `pnpm lint` exit 0.

**2026-09-29, fix: T6's unreadable answer, on the signed-in pages too, and kept in the log, on
branch `claude/affectionate-mayer-xqkjdh`, not merged.** T6 made the grant and view pages say
`link.unreadable` where they showed zod's JSON. The signed-in pages still showed it. A service
that checks an answer with `Schema.parse(response.data)` throws a zod error when the API answers
a shape the schema refuses, and `serverMessage` returned that error's message, which in zod 4 is
the pretty-printed JSON of its issues. Seen on Migrations while taking screenshots with a fixture
that sent `"contacts"` for `"contact"`. In production it is what somebody sees when the API and
the web app disagree after a partial deploy, or when a tab stays open across a deploy.

- **`serverMessage` words it, in the reader's language, with a reference.** `unreadableAnswer`
  (beside it in `apps/web/src/services/api.ts`) recognises any zod error (`z.core.$ZodError`,
  classic or mini) and returns the first issue's code and where it sat, as the log keeps it
  (`issuePathForLog`). `serverMessage` says `answer.unreadable`, in the owner's words (below).
  EN: *"The server answered in a form this page does not know. Reload the page; if it stays like
  this, report it to support, and mention: reference 2df02918."* NL: *"De server antwoordde in
  een vorm die deze pagina niet kent. Laad de pagina opnieuw; blijft het zo, meld het en geef
  daarbij het volgende door: referentie 2df02918."* The failure is still shown as one (hard rule
  9): which words, not whether.
- **The page tells its server, once (the owner's "Log it").** `apps/web/src/services/unreadable-answer.ts`
  numbers the failure (`getRandomValues`, since `randomUUID` needs HTTPS and the appliance is
  often opened over plain HTTP), keeps one number per failure (same code, place and page) for as
  long as it is shown and five minutes after, so a polling screen neither reports again nor
  changes its number, and sends the report by `fetch` after the render, never through
  `apiClient`'s interceptors: a report that fails changes nothing on screen. The number also
  joins the faults a problem report carries (`recent-errors.ts`, code `answer_unreadable`), and
  signing in or out forgets them, as it forgets the faults. The report holds the code, where in
  the answer (positions and field names from code, `*` for a key taken from data), the page with
  every id as `:id`, and the page's build.
- **Both editions keep it as they keep a fault of their own** (`serverFault`, 0129): managed at
  `POST /api/unreadable-answers` (`apps/api/src/routes/unreadable-answers.ts`; signed in, thirty
  an hour per person, documented in `openapi.yaml`), the appliance at `POST /unreadable-answers`
  (behind its cross-site refusal). Each records `web.answer_unreadable` under the page's
  reference, in the person's organisation on managed, for the log page, and writes one line in
  its output: *"[web] a page could not read an answer [ref 1a2b3c4d]: invalid_value at
  2.domains.2, on /mappings; page build 0.3.1 abc1234, server build 0.3.2 def5678 (they
  differ)"*. What a body may say is `parseUnreadableAnswer` in `@openmig/shared`: each field in
  its own shape, anything else dropped, only the reference required. The operator's steps are in
  `docs/incident-runbook.md`; the log page's description (`managed-bring-up.md`) and the
  appliance's (`selfhost-quickstart.md`) name the event. The managed gate does not send one
  (`scripts/gate-coverage.unit.test.ts` says why: a nightly false error in the owner's log).
- **How the words reach the language.** `serverMessage` has some sixty callers and no `t`.
  `LocaleProvider` publishes its locale to `apps/web/src/i18n/active-locale.ts` as it renders,
  and `tActive` reads it. Outside a provider it is English, as `useLocale` is. `fill` moved to
  `i18n/fill.ts` so both substitute placeholders the same way.
- **Sixteen renders in nine files that bypassed `serverMessage` now use it**: Finish (four), the
  queue screen (two), the apply-deletions panel (two), a failure group, the pause on a
  migration's page, the completion report download, Sharing (three), Moves and Deletions. Each
  showed a zod error's `message` raw. For a non-request error `serverMessage` still returns the
  message, and for a request it prefers the server's own sentence, as everywhere else.
- **Not changed**: Team (`Tenants.tsx`) and Needs you (`Decisions.tsx`) word their failed reads
  from the dictionary and never showed the JSON. The sign-in pages read nothing through zod.

The guards, each run against a mutation:

- `apps/web/src/pages/an-answer-the-page-could-not-read.unit.test.tsx`, seven cases: the
  reported list through the real `MappingListItemSchema`, on Migrations and on a queue, in `en`
  and `nl`: the sentence and a reference show, no `"code":` or `invalid_value` does, the lead
  still says the list was not read with no empty state, and one report goes to
  `/api/unreadable-answers` under the number on screen. The same failure met again keeps its
  number and sends nothing more; a report that cannot be sent changes nothing on screen.
- `apps/web/src/services/api.unit.test.ts`, nine cases: English, Dutch, the report's body, one
  number per failure, another failure's own number and the forgetting, the problem report's
  recent errors, a failed send, a zod-mini error, and an Axios refusal that keeps the server's
  words and sends nothing.
- `packages/shared/src/unreadable-answer.unit.test.ts`, fourteen: the path and page as the log
  keeps them, fields of another shape dropped (an address, a link's token, a line break that
  would forge a log line), and the line, including a hand-built server's `unknown` commit not
  read as a different build.
- `apps/api/src/routes/an-answer-a-page-could-not-read.unit.test.ts`, five: kept under the
  reference in the person's organisation with its line, nothing dropped reaches the line, a
  report without a reference refused, signed in only, thirty an hour per person.
- `apps/selfhost/src/a-log-the-appliance-serves.unit.test.ts`, three more, on a real appliance
  over PGlite: a report sent is found on its `/log` by the reference; one without a reference is
  refused; a cross-site one is refused. `a-button-only-one-edition-answers` holds the route.
- Mutations: no zod branch (8 failed); the locale ignored (3); the queue screen's raw message
  back (2); the report never sent (8); a new number on every render (2); the route without
  sign-in (3) or without its limit (1); any path taken by the parse (3); the appliance without
  its route (3).
- Gates: `pnpm exec vitest run --project unit-browser --maxWorkers=4` 133 files, 2541 tests;
  `pnpm exec vitest run --project unit packages/shared apps/api apps/selfhost scripts` 466
  files, 7317 tests; `pnpm typecheck` and `pnpm lint` exit 0.

**The owner's reading, 2026-09-29**, of screens from the branch's build at phone width, served
with example answers (the reported `"contacts"` list; a proxy's page answered with a 200; an
older API that does not send the `continuous` count), in two rounds:

- **The wording.** NL: *"blijft het zo, meld het dan. Voor de ondersteuning:"* became *"blijft
  het zo, meld het en geef daarbij het volgende door:"*. EN: *"report it"* became *"report it to
  support, and mention:"*.
- **The three lines that said a failed read is not an empty list are removed**, from the screens
  and the dictionary: `mappings.loadFailedNotEmpty` (*"Niet hetzelfde als geen migraties; …"*),
  `queue.loadFailedNotEmpty` (*"Dit is niet hetzelfde als een lege wachtrij; …"*) and
  `billing.loadFailedNotEmpty` (*"Niet hetzelfde als geen gegevens; …"*). Each red box keeps its
  lead and its reason, and no page shows an empty state under a failed read.
- **"1. Log it."** Built as above. The screen shows the reference in place of the code and
  place, which the log line carries.
- **"The alerting is for later."** Open: nothing alerts on `web.answer_unreadable`; alerts
  (0142) still come only from the status page's rows.
- **The owner's question**, whether the release could catch a web app and an API from two builds
  at deployment and prevent this altogether: `deploy-live.sh` step 7 asked `/api/version`, which
  the web image's nginx hands to the API, so it proved the API's build and never the web app's.
  No deploy check reaches a tab left open across a deploy. The owner: *"build the deploy check
  and the reload prompt in this session"*; both are built, in the entry above.

**2026-09-28, build: T5 with T7 (a), on branch
`claude/ownpace-public-readiness-y7orc6-a-consent-window-opened-by-the-press`, not merged.** This
is 0131 §6's R4 step 3.

**T0, the first press, 2026-09-28.** The owner pressed *Connect with Google* on the OTA stack,
before T5, on the owner's iPhone with iOS 26.5.2, in Safari:

- with Safari's *Block Pop-ups* on, which is the default, the button did nothing;
- with pop-ups allowed, a tab with Google's page opened and the round trip completed.

In the owner's words: *"popups where blocked. The button is working now, and i did the
roundtrip."* ("where" is read as "were"), and *"will retest after T5"*. So the review's claim
holds: Safari blocked the window, and T5 is the fix. Whether the tab closed itself is not in the
record. Two parts of T0 are still open, both the owner's:

- the press again with *Block Pop-ups* on, once T5 is on the OTA stack, which the nightly gate
  rebuilds from `main`;
- the repeat from inside the mail app's browser (§3), which has not been done yet. It may run
  before or after T5 reaches the OTA stack, and its record says which.

**What the branch does.**

- **The window opens in the press.** `apps/web/src/services/consent-window.ts` opens a blank
  window under the consent's name before anything is awaited. It sends that window to the
  provider once the server answers, and closes it when the server refuses. `ProviderConsent.tsx`'s
  `start` and `CreateMapping.tsx`'s `startConsent` both use it; each keeps its own state. The
  opener survives as before: the callback page keeps `Cross-Origin-Opener-Policy: unsafe-none`
  (`callbackPageHeaders`), and the web app's nginx sets no opener policy.
- **A window that did not open says so.** The door shows §3's sentence and a link. EN: *"Your
  browser did not open Google’s page. Open it with this link:"*. NL: *"Uw browser heeft de pagina
  van Google niet geopend. Open die met deze link:"*. The link is `<a href={url}
  target="ownpace-<provider>-consent" rel="opener">`. One component, `ConsentWindowLink`, serves
  both doors, under the in-app browser line. It goes when the consent lands, and when the door
  asks again or is shown again.
- **The link lives as long as its consent.** The server forgets a consent's state ten minutes
  after it began, and a tap after that ends on the callback's English *"expired"* refusal. So
  `ConsentWindowLink` counts from the press, which comes before the server begins it, and at ten
  minutes the link gives way to a sentence in the same status. EN: *"The link to Google’s page has
  expired. Press Connect with Google again."* NL: *"De link naar de pagina van Google is
  verlopen. Druk opnieuw op Verbinden met Google."* A timer does it on screen. A tap reads the
  clock as well, because a phone that slept may run the timer late. The ten minutes are one
  number, `CONSENT_STATE_TTL_MS`, which moved from `google-consent.ts` into
  `packages/shared/src/consent-state.ts`. The API reads it from there and still exports it, so
  its behaviour does not change.
- **Why a Connect button is greyed out** is now text straight under it, with `role="status"`. One
  component, `ConnectReason`, serves both doors, and the `title` is gone. Each door decides one
  reason and derives `disabled` from it, so a grey button always says why.

**Guards.** Both fail on `main` and pass on the branch.

- `apps/web/src/components/a-consent-window-opened-by-the-press.unit.test.tsx`: 44 cases. The first
  build's 32 all failed on `main`. The 12 added for the link's age failed against the branch's
  commit, which does not expire the link. `window.open` is spied and `begin` is held pending. Both
  doors call it before `begin` resolves, with no address, and send the window afterwards. A refusal
  closes the blank window. With `window.open` answering `null`, the sentence and a link to the
  consent address are shown, in EN and NL. The link goes when the door is shown again without a new
  press, as T4's note does: Cancel and *Add a connection*, the *Reconnect* fold closed and opened,
  the wizard's card switched away (to Dropbox, then IMAP) and back, and Next and Back. Under a fake
  clock that runs with real time, the link is still there a second before ten minutes and gone at
  ten, with the expired sentence as a status in its place, and a new press brings a new link. With
  the server answering five seconds after the press, the ten minutes still count from the press:
  the link is there a second before and gone at ten. With the clock moved on and the timer not
  run, a tap on the link is cancelled and the sentence shows. A scan reads every `.ts` and `.tsx` under `apps/web/src` except test files (`*.test.ts`,
  `*.test.tsx`), which spy on the call. It finds `window.open(`, `globalThis.open(` or `self.open(`
  in `consent-window.ts` and in no other file.
- `apps/web/src/components/a-reason-a-finger-can-read.unit.test.tsx`: 8 cases, 8 failing before.
  With nothing ticked, and again with no client pair, the disabled button has no `title`, and the
  reason is visible text in a status straight under it, in both doors, in EN and NL.
- Ten mutations, each caught: the panel opening after the `await`, the wizard leaving the blank
  window open, the link without `rel="opener"`, a closed window sent anyway, the panel's reason
  back in a `title`, the wizard with no reason line, a third `window.open(` in `Setup.tsx`, the
  link kept after the consent landed, the panel's `reset` keeping the link, and the wizard's
  `forgetConsent` keeping it (the card switch then offers Google's address under Dropbox's name).
- Six more for the link's age, each caught: no timer (4 cases failed), no check of the clock on
  the tap (4), the expiry kept for the next press (4), the timer 5 seconds late (4) or at half
  the ten minutes (4), and the expired sentence without its status (8). And two more, one per
  door: the clock read after the server's answer instead of in the press, in the panel's `start`
  and then in the wizard's `startConsent` (2 cases each, that door's EN and NL).

**Departures from §3.**

- A blank window closed before the address arrived counts as not opened, and gets the same
  sentence and link. Sending a closed window does nothing, which is the silent button again.
- §3 names no words for the link. They are the host it goes to, such as `accounts.google.com`:
  short enough for a phone, and it says whose page it is.
- §3 names no role for the sentence. It is a status, not an alert: nothing was refused.
- `GRANT_PROVIDER_NAMES` moved from `Setup.tsx` into the helper, so the sentence and the setup
  checklist read one table.
- The English sentence has the dictionary's typographic apostrophe, *Google’s*, where §3 writes a
  straight one. The guard's table of §3's sentences follows the dictionary and says so.
- §3 does not say that the link expires. It does, with the consent's state, and asks for a new
  press in its place.
- §3's scan finds `window.open(` nowhere in `apps/web/src` outside `consent-window.ts`. The built
  one leaves out test files (`*.test.ts`, `*.test.tsx`), which spy on the call, and counts
  `globalThis.open(` and `self.open(` as well.
- Tests that read the reason from `title`, or the address from `window.open`'s first argument,
  now read the line under the button and the window's location (`Connections.unit.test.tsx`,
  `CreateMapping.unit.test.tsx`). `CreateMapping.reachability.unit.test.tsx` now tells Next's
  reason from a Connect button's.

**Open, and whose.** T0's retest with T5 on the OTA stack, and its repeat from the mail app's
browser, are the owner's. The owner reads the two new Dutch sentences (0144 D1). Whether Safari
keeps the opener through `rel="opener"` is T8 (c)'s and T10's to confirm. A tap shortly before the
ten minutes can still end on the English *"expired"* refusal, if Google's page takes longer than
what is left; that refusal is still English only, as T6's note of 2026-09-26 says. Live is not
stood up, and nothing here ran there.

**2026-09-27, build review: Stage 9's fixes, on the same branch
(`claude/ownpace-public-readiness-y7orc6-the-runbook-stages-for-the-walks`), not merged.** Still
text only. Step 6 now issues a fresh grant link for each app on each phone, because a link that
has been accepted is spent (*"Deze link is verbruikt."*). The in-app browser table gains the
*Language seen* column T10 asks for. T1's row is marked merged: #1169 (`41c77a01`, `144c6f69`),
on `main` since 2026-09-25, all but the skip link. Stage 9's table of the minimum names it. No
guard: the facts were read at `origin/main` (`eba2d10`). 0141's Status has the rest of the review.

**2026-09-27, build: T10's runbook stage, on branch
`claude/ownpace-public-readiness-y7orc6-the-runbook-stages-for-the-walks`, not merged.** This is 0131 §6's R5 step 3. It is
text only: the walk has not happened, and nothing here records one.

- **The stage.** `docs/owner-test-runbook.md` gains *"Stage 9 — the same walk on two phones"*,
  after 0141 T12's Stage 8. It has T10's phones, both set to Dutch, the two screen-reader passes
  over steps 3 to 5, and T10's eight steps, each with what to expect. It has the in-app browser
  table, with the columns T10 names.
- **What to record, and where.** For each step, phone and pass: pass, fail or *not in this
  release*, the date, live's release from the build stamp, the phone and its OS version, the
  browser and the language, never an address. The rows and the table go in this block. The grant
  link's in-app rows also go to 0140 T3. A browser where neither the window nor the link comes back
  goes to T5, whose same-tab fallback waits for one. A sign-in page that does not fit goes to 0135.
- **How each fact was checked.** Every label and route the stage quotes was read at `origin/main`
  (`eba2d10`). *Toegang aanvragen* is `ctaOrder` in `site/copy.mjs`, and `orderHref` in
  `site/build.mjs` adds `?locale=nl`. *Menu*, *Sluiten*, *Verbinden met Google* and *Volgende* are
  in `strings.ts`. The four step names, *Bron*, *Doel*, *Migratie* and *Controleren*, are
  `CreateMapping.tsx`'s. The build stamp shows in `Layout.tsx` and on the pages outside it
  (`Login.tsx`, `RequestAccess.tsx`, `Invitations.tsx`, `Grant.tsx`, `View.tsx`).
- **Which of the minimum is on `main`.** T1 is, T3 (a) is since #1206, and T6 since #1208. T5
  with T7 (a) is not. So the stage has a table of which task each step waits for, and a step whose
  task is not in live's release is recorded as *not in this release*, not as a failure.

**No guard.** T10 is the owner's walk, and the stage is documentation. Each fact was checked
against the code instead.

**Departures from §3.**

- The heading *"Stap 2 van 4: Doel"* is T3 (a)'s proposal. The step names in it are the wizard's
  own.
- Step 3 closes the menu with its close button and with its backdrop, because a phone has no
  Escape key.
- Step 8 asks for 200% page zoom in Safari, without naming Safari's control for it.

**Open, and whose.** The walk is the owner's, after 0141's Stage 8, once live runs a release that
carries the minimum. T9 (a) is written from it after.

**2026-09-27, review fixes: T6's branch, not merged.** The owner's reading of all the Dutch is
still owed before it merges (0144 D1), and two answers are still the owner's: the grant half is
built ahead of 0140's open question 2, and the switch follows this plan's open question 2 as
recommended. What the review found, and what changed:

- **A failure with no sentence from the server is the page's own.** `linkRefusal` now takes the
  page's translator. A connection that dropped or timed out shows `link.unreachable`, and a
  subject or answer the page cannot read (zod's refusal of a data type it has no words for, a
  proxy's HTML) shows `link.unreadable`, in the page's language. Until then the alert showed
  zod's JSON dump of its issues, axios's *Network Error* or *Request failed with status code
  502*. The server's own sentences are shown as before. Both keys are new Dutch for the owner's
  reading.
- **The owner's three consent buttons are tested in Dutch.** Every earlier case ran in English,
  which is also the page's language when nothing chose one, so a literal `locale: 'en'` at either
  call site would have passed them all.
- **The spec follows the wire.** `apps/api/docs/openapi.yaml` documents `domains` in place of
  `reads`, `locale` on the four authorize bodies, and the Dutch half each link refusal carries.
- **Three bilingual answers are held by a route test**: View's `not_found`, and the grant
  authorize's `raw_ip_callback` and `unreachable_callback`.
- **Two docs said more than the code does.** `docs/i18n-prose-boundary.md` class 4 and
  `docs/grant-links.md` now name what is paired and what still answers in English (withdrawing
  access, reporting a link, an unknown or expired consent state).
- A comment in `google-oauth-routes.ts` said the owner's ending was exactly as 0089 T1 shipped it.

The guards, each run first against the unfixed branch and each mutation turning it red:

- `apps/web/src/pages/a-grant-page-in-one-language.unit.test.tsx`, five new cases, 19 in all: a
  subject the page cannot read (a real `ZodError`), no connection, a timeout after the button, a
  502 with an HTML body, and no connection on View. All five failed on the branch, showing zod's
  JSON, *Network Error*, *timeout of 30000ms exceeded* and *Request failed with status code 502*.
  Mutations: no connection read as unreadable (3 failed); a non-request error shown as its own
  message (1).
- `apps/web/src/pages/Connections.unit.test.tsx` and `CreateMapping.unit.test.tsx`, three cases
  each: *Verbinden met Google*, *Dropbox* and *Microsoft* under `nl` send `locale: 'nl'`. They
  pass on the branch, which was right; a literal `'en'` in `ProviderConsent.tsx`, and in
  `CreateMapping.tsx`, turned all three red in each file.
- `apps/api/src/openapi-spec.unit.test.ts`, 15 new cases: the subject documents `domains` with
  `DISCOVERY_DOMAINS` and no `reads`; each route that reads `locale` off the body documents it;
  each 401, 409 and 503 on the grant and view pages names its Dutch half. 14 failed against the
  branch's spec. The fifteenth finds the routes that read `locale` by the line that reads it, so
  a fifth cannot arrive unlisted; it reads the code, not the spec, and passed there too.
- `apps/api/src/routes/grant.unit.test.ts`, two cases: a raw-IP callback and a loopback callback
  behind a public app answer their code, a Dutch frame, and the operator's sentence verbatim in
  both halves. Mutation: the English in both fields, and no `reasonNl` (both failed).
- `Grant.unit.test.tsx` and `View.unit.test.tsx` refused with a bare `Error` and a mocked
  `serverMessage`, a shape the server never sends. They now refuse with the server's body. One of
  them still passed with the fix in place, only because `link.unreadable` also says *tell the
  person who sent you the link*, which is what it searched for.
- `apps/api/src/routes/view-routes.unit.test.ts`, one case: a migration gone between the link
  check and the read answers `MIGRATION_GONE` in both languages. The cascade from
  `mailbox_mapping` makes that branch a race, so the case drops it while it runs, as the case
  before it drops a CHECK. Mutation: the English in both fields (failed).

For the owner's reading, beside the rest of the Dutch:

- **What will be read, when it names mail and something else.** §3's phrases joined by
  `Intl.ListFormat` read *"U staat op het punt toegang te geven tot uw e-mail: berichten, mappen
  en labels en uw agenda’s en de afspraken erin."*, where everything after the colon reads as
  what the e-mail contains. The English has the same fault after its dash. The alternative is to
  close the inner list: *"uw e-mail (berichten, mappen en labels)"* and *"your email (messages,
  folders and labels)"*. The branch keeps §3's words until the owner chooses. If the owner takes
  the alternative, both `grant.reads.email` entries in `strings.ts` change, with the three
  expected sentences in `a-grant-page-in-one-language.unit.test.tsx`.
- `link.unreachable` and `link.unreadable`, new with this round.

**2026-09-26, build: T6 built on branch
`claude/ownpace-public-readiness-y7orc6-one-language-through-the-grant`, not merged, both halves.
The owner's reading of all the Dutch is owed before it merges (0144 D1).** The link refusal's
Dutch, the five *reads* phrases and the keep-this-link sentence are §3's proposals; the rest of
the Dutch is this build's. The grant half is built ahead of 0140's open question 2, and the
switch follows this plan's open question 2 as recommended; both answers are still the owner's.

- **What will be read comes from the dictionary.** `GET /api/grant/:link` answers `domains` in
  place of `reads`, and `READS` and `listed` are gone from `grant.ts`. `Grant.tsx` words each
  code from `grant.reads.email` … `grant.reads.task` and joins them with `Intl.ListFormat`
  (`useFormatters().list`). The web client refuses a subject with no data type, or with one it
  has no words for, rather than name less than will be read.
- **Refusals come in pairs.** `packages/shared/src/link-holder-refusals.ts` holds each sentence
  written for a link holder in EN and NL (class 4 of `docs/i18n-prose-boundary.md`):
  `LINK_REFUSAL`, whose English half the ledger's `MAPPING_LINK_REFUSAL` now is; the link check
  that could not run; the migration that is gone; the *"not ready"* frame and its seven reasons;
  the two sign-in wrappers; the five exchange refusals; Google's own stop; nothing sent back;
  the grant that was not kept; the spent link; and the three signed-in-account refusals. The JSON
  answers carry `reason` and `reasonNl`, or `message` and `messageNl` from the link check.
  `apps/web/src/services/link-refusal.ts` shows the Dutch half of the sentence the English
  would show, and the English as served when there is no Dutch half. The word Google sent back,
  the addresses and the operator's refusal of a callback address stay verbatim in both halves.
- **The endings are in the page's language.** The grant page's authorize call and the owner's
  three (Google, Dropbox, Microsoft, from the wizard and from the Connections panel) send
  `locale`. The server records it on `PendingConsent` beside `link` and never puts it in the
  redirect. The callback reads it from there, not from the query. `grantResultPage`,
  `consentResultPage` and `shell()` take it, and anything but `nl`, or nothing, is English.
  *"Bookmark it"* is §3's new sentence, in both languages.
- **Grant and View have a switch.** `apps/web/src/components/LanguageSwitch.tsx` is `Layout`'s
  two text buttons with `aria-pressed`, in a group named *Language* / *Taal*, in the top corner.
  The page keeps a refusal rather than its sentence, so switching after it arrived shows its
  other half.
- **T4's Grant and View lines.** The refusal and the failure after the button on Grant, and the
  refusal on View, are `role="alert"`. Both waiting lines are `role="status"`.
- #1195's in-app browser line (`grant.inAppBrowser`) stays as it is.

The guards, each run first against a scratch worktree of `origin/main` at `d1922cf2` with only
the guard files copied in:

- `packages/shared/src/a-refusal-the-link-holder-can-read.unit.test.ts`, 15 cases. It finds
  every `{ en, nl }` the module exports rather than listing them. Each has both halves, they
  differ, and the Dutch half has none of the English frame's words. Every exported function is
  called, and a finding passed in comes through verbatim in both halves. `LINK_REFUSAL` keeps
  the ledger's English and §3's Dutch, and `localeOf` is `nl` only for exactly `nl`. On `main`
  the file fails to load, because the module does not exist. Each mutation made it fail: the
  link refusal's Dutch set to its English (3 cases), `cannotSignInYet` dropping the detail from
  its Dutch (1), one not-ready reason left in English (3), an exported function nobody checks
  (1), and `localeOf` taking `nl-NL` (1).
- `apps/api/src/routes/migrations/a-consent-ending-in-the-readers-language.unit.test.ts`, 33
  cases. Both endings with `nl` are Dutch and carry `<html lang="nl">`, with the new
  keep-the-link sentence in both languages, and each provider's no-opener sentence names its
  own button. The callbacks of all three providers, and of a grant link, render the language
  the authorize call recorded. The language is not in the redirect, the query cannot choose it,
  and an unknown language or none renders English. 23 cases failed on `main`. The 10 that
  passed are the English fallbacks and *"not in the redirect"*, which `main` already met. Each
  mutation made it fail: `lang="en"` back in `shell()` (22), *Bookmark it.* back in the Dutch
  (3), the no-opener sentence left in English (3), Google's owner authorize not recording the
  language (2), Dropbox's callback reading it from the query (2), Google's callback preferring
  the query (1), a grant link's refusal always in English (5), and `localeOf` defaulting to
  Dutch (7).
- `apps/web/src/pages/a-grant-page-in-one-language.unit.test.tsx`, 14 cases. Under `nl`, with
  `domains: ['email', 'calendar']`, the sentence is all Dutch and has none of the old `READS`
  phrases, and under `en` the list is joined as English joins one. A refused link and a
  failure after the button show their Dutch half as an alert, a refusal with no Dutch half
  shows its English, and the Dutch shown belongs to the sentence the English would show. The
  waiting lines are statuses. Both pages have the switch with `aria-pressed`, and it changes
  the sentence and the refusal. The button asks for the ending in the page's language. All 14
  failed on `main`. Each mutation made it fail: the list joined with `' and '` (4), the refusal
  ignoring the page's language (4), no alert on the link refusal (4) or on the failure after
  the button (1), the button sending `en` (1), no `aria-pressed` (3), no switch on View (1), no
  status on either waiting line (1 each), the Dutch taken from whichever field has one (1), and
  one Dutch *reads* phrase left in English (2).

`grant.unit.test.ts` has six new route cases, five of which failed on `main`; the sixth, an
unknown language ending in English, passed there too. `mapping-link-auth.unit.test.ts` checks
`messageNl`.

Where the build differs from §3:

- **The view page's refusals are paired too**: a migration that is gone (`MIGRATION_GONE`) and
  the link check that could not run. The view page gets the switch, so its refusals come with
  it.
- **The owner's ending names each provider's own button** (*Verbinden met Dropbox*). The English
  said *Connect with Google* for all three.
- **English lists take the serial comma** (*a, b, and c*): that is what `Intl.ListFormat` does
  in English. The server's `listed` did not.
- **`ES2021.Intl` is added to `apps/web/tsconfig.json`**, for `Intl.ListFormat`. Safari has had
  it since 14.1, below the README's floor.

What stays open:

- the owner's reading of the Dutch, before merge;
- the owner's exchange refusals (`exchangeCode` and its Dropbox and Microsoft siblings) and
  Microsoft's consent sentences (`microsoft-consent.ts`) render in English inside the Dutch
  frame. They name the client and quote the provider, for the owner to act on;
- a consent state that is unknown or expired ends in English, since nothing recorded a
  language for it;
- the withdrawal refusals (`withdraw-grant.ts`) and the report-a-link refusals
  (`link-reports.ts`) are still English only. Both files were written after §1 was checked, and
  they are the next pairs. Their lines on View and in `ReportThisLink` are T4's;
- Grant and View still start from the browser's language, with no `?locale=`;
- walking it on a phone is T10's.

**2026-09-27, review fixes to T4 on the same branch, not merged.** The review found that an old
answer could be announced as a new one. The line under *Connect with …* is drawn from the door's
state, and that state outlives the block that draws the line. When a door was shown again, the
line came back as a new element with its text already in it. A screen reader announces such an
element as if it had just happened. So a refusal was heard again although nothing had been
pressed, and so was *"Consent received — saving and testing this connection."* The review found
four ways in: *Cancel* and then *Add a connection* again, a row's *Reconnect* fold closed and
opened, the wizard's card switched away and back, and the wizard's step changed. The build found
a fifth. In the wizard, a landed consent saves the connection and picks it. Picking *a new
connection* then drew the block again, with the old line in it.

Now each door clears the line when it is shown again or asks something else:

- the add form, when it opens (`consent.reset()`). *Cancel* and *Close* both lead there;
- a row's *Reconnect* fold, when it closes or opens (`rotateConsent.reset()`);
- the wizard, on another card, on the connection picker, and on Next and Back (`forgetConsent`
  in `CreateMapping.tsx`).

Opening the add form again also clears the ticked faces of a Google or Microsoft account, as
picking a card already did. What was typed stays.

Two more changes to the guard. It now renders the Connections page itself, not the panel alone.
So it looks for a live region around the line where the page draws it: in the add form and in a
row's *Reconnect* fold. It also presses the wizard's Connect twice. Before, only the panel was
pressed twice, and the wizard could have kept its old line on the page without the guard
noticing.

One citation is corrected. `Login.tsx`:73 is about two alert elements for one failure. It says
nothing about a line inside another live region. That reason now stands in its own words, in
`ConsentNote`, in the guard and below: a live region inside another one can be announced by both,
so the line would be heard twice.

The guard, `apps/web/src/pages/an-error-that-is-announced.unit.test.tsx`, has 22 cases, 11 in
English and 11 in Dutch:

- a refused create, pressed twice, with the second refusal a new alert;
- a duplicate;
- the wizard's refused consent and then a landed one;
- the wizard refused twice (new);
- the wizard's card switched away and back, after a refusal and after a landed consent (new);
- the wizard's landed consent saved, and then *a new connection* picked (new);
- the wizard's Next and Back after a refusal (new);
- *Add a connection*: a refused consent and then a landed one, now on the page;
- *Add a connection* refused twice, now on the page;
- *Add a connection* closed and opened, after a refusal and after a landed consent (new);
- *Reconnect*: a refused consent, the fold closed and opened, then a landed consent, and the fold
  closed and opened again (new).

The five new reopening cases failed on the unchanged code, in both languages: 10 of the 22. Four
failed with *"the old refusal came back as a new alert, with nothing pressed"*. The picker case
failed with *"the old received line came back as a new status"*. The wizard pressed twice and the
page's own placements passed on the unchanged code, which is right: nothing there was broken. The
mutations below turn them red. Each mutation made the guard fail:

| Mutation | Cases that failed |
|---|---|
| The create failure without `role="alert"` | 4 |
| `ConsentNote` without its keys | 4 |
| The landed consent as an alert | 10 |
| The refusal as a status | 16 |
| The wizard's note inside an `aria-live` wrapper | 8 |
| The wizard's root as a live region | 12 |
| The wizard back on its own plain note | 8 |
| The panel not clearing its note before it asks again | 2 |
| The create failure kept on screen while the next attempt is pending | 2 |
| The add form not clearing the line when it opens | 2 |
| *Reconnect* not clearing the line when the fold closes or opens | 2 |
| The wizard not clearing the line on another card | 2 |
| The wizard not clearing the line on the connection picker | 2 |
| The wizard clearing the line on neither Next nor Back | 2 |
| The wizard not clearing its note before it asks again | 2 |
| The add form's panel inside an `aria-live` wrapper | 6 |
| The *Reconnect* fold's panel inside an `aria-live` wrapper | 2 |
| The Connections page's clearing keeping a received line | 4 |
| The wizard's clearing keeping a received line | 4 |

Next alone or Back alone is enough for the round trip, so the guard fails only when both are
removed.

Where this differs from §3:

- **A door shown again starts without a line.** §3 does not say so. It follows from "one alert
  per failure" once the line is an alert.

What stays open is as in the note below.

**2026-09-26, build: T4 outside the grant flow built on branch
`claude/ownpace-public-readiness-y7orc6-errors-said-out-loud`, not merged.** These are §3's lines
that are not on the Grant and View pages. Those pages' refusals and waiting lines go in with T6,
which rewrites them. Two things changed:

- **The wizard's create failure is an alert.** Both kinds are covered: the server's refusal, and
  the duplicate with its link to the migration that already exists. The alert leaves the page
  while the next attempt is pending, so a second refusal is heard again.
- **The consent line under *Connect with …* speaks in both doors.** A refusal is an alert. A
  consent that landed is a status. The line is now one component, `ConsentNote` in
  `apps/web/src/components/ProviderConsent.tsx`, which the wizard's source step and the
  Connections page's panel both draw. Before, each door had its own copy. Each outcome has its own
  `key`. So when a consent lands after a refusal, a new element takes the refusal's place. Changing
  the role of an element already on the page is not reliably announced.

No copy changed, in either language. Each failure is one alert element (`Login.tsx`:73). Neither
line sits inside another live region, which could announce it a second time.

The guard is `apps/web/src/pages/an-error-that-is-announced.unit.test.tsx`. It has 10 cases, five
in English and five in Dutch:

- a refused create, pressed twice, with the second refusal a new alert;
- a duplicate;
- the wizard's refused consent and then a landed one;
- the panel's refused consent and then a landed one;
- the panel refused twice.

All 10 failed on the unchanged code, each with *"Unable to find an accessible element with the
role "alert""*. Nine mutations each made it fail. The 2026-09-27 note above lists them, with the
counts for the guard as it is now. The panel's cases now render the Connections page.

Where the build differs from §3:

- **One component for both doors.** §3 asks for roles only. The wizard's copy of the line would
  have needed the same roles and keys a second time, so it now draws the panel's component.
- **A new element for each outcome**, by `key`, as above. §3 does not ask for it.
- **The wizard's walk is local to the guard.** T3 (a) moves `walkToReview` out of
  `CreateMapping.unit.test.tsx` into a shared file. Once both have landed, the guard should use
  that file.

What stays open:

- **Grant and View go in with T6.** Their cases join this guard then.
- **The wizard's landed consent may be cut short.** A landed consent saves and tests the
  connection at once. A saved connection takes the consent block off the step, and the status with
  it. So a screen reader may hear the line for only as long as the save takes. The Test result
  that follows has no role.
- **Other lines outside §3 have no role either.** A search of `apps/web/src` found these. They
  appear after a press and have no role:
  - the wizard's Test result and its shared-drive and Dropbox-folder browse errors;
  - the result of a Connections row's Test or replace;
  - `MappingDetail`'s pause failure;
  - `Tenants`' rename, phone, notification and invite errors;
  - `MappingLinksPanel`'s issue error;
  - `Billing`'s VAT check and save failures;
  - `Decisions`' preset error;
  - the `Refused` lines in `Sharing` and `ApplyDeletionsPanel`;
  - `PermissionsHandover`'s error;
  - `CompletionReportDownload`'s failure;
  - the shared-addresses runbook's failure.

  The waiting lines outside the grant flow have no `role="status"` either, for example Login's
  *checking* line and the pages' *loading* lines. §3 names none of these lines, so none was
  changed. Whether they belong to T4 is a question for the next pass of this plan.

**2026-09-26, build, with review fixes on 2026-09-27: T3 (a) built on branch
`claude/ownpace-public-readiness-y7orc6-each-step-starts-at-the-top`, not merged. T1 is merged, in
#1169 on 2026-09-25.** In `apps/web/src/pages/CreateMapping.tsx`, every step card now opens with
the same heading, an `h2`: *"Step 2 of 4: Target"* / *"Stap 2 van 4: Doel"*. The key is
`wizard.stepHeading`, and the step names are the existing ones. Next and Back scroll the page to
the top and put focus on that heading, which has `tabIndex={-1}`. The first render moves nothing.
The scroll is smooth only when the browser says the reader has no preference about motion. In
`apps/web/src/components/Layout.tsx`, a new path scrolls to the top at once, except on Back and
Forward (`POP`). Focus on a new page is still T3 (b). The phone menu's focus (T1) is unchanged. A
step changes only from the page, and the page is `inert` while the drawer is open. Neither new
effect runs when the drawer opens or closes.

The guard is `apps/web/src/pages/a-step-that-starts-at-the-top.unit.test.tsx`. Of its 15 cases, 14
failed on the unchanged code. The one that passed says what must not happen, and it did not happen
before either: a new query or a new `#section` on the same page does not scroll. Each mutation made
the guard fail: no focus on the heading (6 cases), no scroll on a step change (7), the effect on
the first render too (6), always smooth (2), asking for `reduce` with smooth as the default (1),
focus without `preventScroll` (1), a heading without `tabIndex` (5), an `h3` for the heading (5),
the layout scrolling on Back and Forward (7), the layout's scroll keyed on the query too (1) or on
the hash too (1), skipping the top when the address names a section (2), the layout's scroll in a
passive `useEffect` (1), no scroll on a new page (6), a smooth scroll on a new page (1), the
heading focused after every render (1), the Dutch heading half English (1), and the layout's
scroll keyed on the drawer too (1). The wizard's own effect is a layout effect as well, and
switching it to `useEffect` leaves the guard green: jsdom paints nothing, so no case can see a
step drawn once at the old offset.

The review of 2026-09-27 found that the first build skipped the top when the address named a
section, for a reason that was false: that the top would undo `GuideArticle`'s scroll to the
section. It would not, because that scroll comes after the top (below). All the skip did was leave
a new page at the old page's offset when the section was missing. It is gone, and the guard's two
section cases route to the real guide page and ask for the order of the scrolls. The wizard's
guide links were named as a reason too, but they open in a new tab, which is a first load.

Where the build differs from §3:

- **The scroll is smooth only when the browser says `no-preference`.** §3 asks for an instant
  scroll when the reader prefers reduced motion. Asking for `no-preference` also gives the instant
  scroll to a browser that cannot say.
- **The heading is focused with `preventScroll`.** Without it the browser jumps the heading into
  view first, and the page then glides the rest of the way.
- **A new query or a new `#section` on the same path is not a new page**, as T1's `followLink`
  treats it, so the effect is keyed on the path alone, as §3 has it.
- **A new page's scroll is instant and runs before paint** (`useLayoutEffect`), so the new page is
  not drawn once at the old offset. It is also what lets a link to `/docs/<guide>#<section>`, from
  the checklist or from another guide, land on the section: `GuideArticle` scrolls to it in a
  passive effect, and React runs every layout effect of a commit before its passive ones. Where the
  guide has no such section, the reader lands at the top. As a passive effect the order flips, and
  the reader would land at the top every time.
- **The walk lives in `apps/web/src/pages/wizard-walk.tsx`.** It is a `.tsx` with no JSX, because
  a `.ts` in an app's `src` is also in the root program, which has no DOM lib. It finds Next by the
  dictionary's words, so it walks in Dutch too, and `passSourceStep` is its first step on its own.
  The copies of `nextButton` in `CreateMapping.reachability.unit.test.tsx`,
  `a-card-that-says-it-is-unproven.unit.test.tsx` and
  `an-export-in-the-destinations-files.unit.test.tsx` are left as they are, and so are the
  `walkToDataTypes` helpers in `CreateMapping.unit.test.tsx` and
  `a-card-that-says-it-is-unproven.unit.test.tsx`. Those still step through the wizard on their own.
- **`apps/web/src/test-setup.ts` makes `window.scrollTo` do nothing.** jsdom only prints "Not
  implemented" for it, 83 times for the wizard's three test files. The guard spies on it.
- **The guard has 15 cases, not §3's four.** The additions are the first render, the wizard's
  Back, the walk to the review step, two cases on motion, `preventScroll`, a new query or section
  on the same page, a guide's section found and missing, and two cases with the phone menu (T1).

Still open: T3 (b). The routes outside `Layout` (`/login`, `/auth/callback`, `/request-access`,
`/grant/:link`, `/view/:link` and `/invitations`) are not sent to the top. They are opened by a
full load, and the links between them lead to short pages. Whether the page really lands at the
top on a phone is T8 (a) and T10.

**2026-09-24, build: T1 built on branch
`claude/ownpace-public-readiness-y7orc6-a-menu-that-gives-focus-back`, not merged, except the skip
link, which §3 puts after.** Everything is in `apps/web/src/components/Layout.tsx`. Below `lg`, a
closed drawer is `inert`. Opening it moves focus to its close button and makes the page behind it
`inert`. Escape, the close button and the backdrop close it and give focus back to the menu
button. Following a link closes it as before, and where focus goes on the new page is still
T3 (b). A link to the page already shown is not a route change, so T3 (b) will never move focus
for it: that link closes the drawer the way Escape does and gives focus back to the menu button.
Without that, the focused link went `inert` with its drawer and focus fell to the body. The menu
button now carries `aria-controls`, naming the drawer, and `aria-expanded` says whether the drawer
is open on this screen. From `lg` up nothing is `inert`. The guard is
`apps/web/src/components/a-menu-that-gives-focus-back.unit.test.tsx`. Of its 13 cases, 11 failed
on the unchanged code. The two that passed are wide-screen cases: nothing is `inert`, and a
sidebar link to the page already shown leaves no focus owed for later. Each mutation made the
guard fail: removing the focus move (3 cases), removing the return of focus (3), closing on any
key (1), asking `(min-width: 1024px)` (1), `inert` at every width (2), not closing the drawer when
the window widens (1), giving focus back after a same-page link on a wide screen too (1), and a
`--breakpoint-lg` set in `apps/web/src/index.css` (1). The Tailwind case compiles the app's own
stylesheet, not a bare `@import "tailwindcss"`, so a breakpoint moved there moves the answer.
Where the build differs from §3:

- **The media condition is `(width >= 64rem)`, not `(min-width: 1024px)`.** It is the condition
  Tailwind 4 puts `lg:` behind, word for word. In a media query a rem follows the browser's font
  size, so for a reader whose default font is larger than 16 px, 1024 px and the stylesheet
  disagree on a band of widths. That reader is who this task is for. The guard asks the
  installed Tailwind for the condition. Safari 16.4, the iPhone floor in the README, reads this
  syntax, and the stylesheet already depends on it.
- **`aria-controls` is not in §3.** The build brief asked for it. It names the drawer through
  React's `useId`.
- **Without `matchMedia` the layout counts as wide.** That is how it behaved before, with the
  drawer never `inert`. Every supported browser has `matchMedia`, and jsdom does not. So the
  menu case in `Layout.unit.test.tsx` now stubs a narrow screen, because without one the drawer
  never opens.
- **Escape is heard on the document, not only in the drawer.** A tap on the drawer's own text
  leaves focus on the body, and Escape has to work from there too.
- **Widening the window with the drawer open closes the drawer.** Otherwise it would come back
  over the page, and take focus, when the window was narrowed again.
- **A link to the page already shown gives focus back to the menu button.** §3 says focus goes
  to the new page (T3 (b)), and here there is none. The query string is ignored, as a route
  change ignores it.
- **The guard has 13 cases, not §3's four.** The additions are `aria-controls`, the close
  button and the backdrop giving focus back, a key other than Escape doing nothing, a followed
  link closing the drawer, a link to the page already shown (narrow and wide), the window
  crossing the breakpoint both ways, and the Tailwind condition.

**2026-09-24: opened from the owner's answers.** The readiness review of 2026-09-23 went through
the managed edition the way a tester would meet it on a phone: with and without a screen reader,
and inside the browser another app opens. Six of its findings were mechanical, and #1137, merged
on 2026-09-24, fixed them:

- the page's language follows the EN/NL switch;
- the consent and grant endings are whole documents that a phone lays out at its own width;
- the phone menu, its close button and a migration's open link have names;
- the menu's backdrop is grey at 75%;
- four form fields draw the focus ring they name a colour for;
- the web app's README gives the iPhone floor the build actually produces.

This plan is the rest. The alpha is Dutch and small, and the owner supports each tester in person
(§2). So the plan asks what a Dutch tester on a phone needs before the first invitation, and
leaves the full audit for after. The owner chose to write it: *"W11 write, W12 write, W13 write,
W14 write, W15 explaoin, W16 write, W17 write, W18 explain, W19 write"*. 0131 §5 calls this work
W16.

Later the same day the owner put testers on a stack of their own, `ownpace-live`, at the
production names, beside the OTA stack on the same machine (0131 D3; 0132 D7 carries it). For
this plan that moves one thing: T10, the walk that checks what testers will meet, is walked on
live. T0 asks only how today's code behaves, so it stays on the OTA stack, which the nightly gate
rebuilds from `main` (D3).

Nothing in this plan is built. One thing it relies on was reported by the review and has not been
verified: that Safari blocks the consent window the wizard opens after it has waited for the API.
Nothing in this repository runs WebKit, so T0 checks it on the owner's iPhone before anything is
built. Two further problems came up while writing this plan; the review does not list them:

- the Connect buttons say why they are greyed out only in a tooltip (T7);
- a same-tab fallback for the owner's consent cannot work with the code as it is, because the
  result is handed back to the window that opened the consent (T5).

**Before the first invitation.** This is the minimum, and it is kept small:

- T0, one press of *Connect with Google* on an iPhone, on today's code;
- T1, the phone menu takes focus and gives it back;
- T3 (a), each wizard step and each new page starts at the top, and the step says which one it is;
- T5, the consent window opens on the press itself and says so when it cannot, with T7 (a), the
  reason a Connect button is greyed out, in the same change;
- T6, the consent endings in Dutch; the grant page and its ending too, if testers send grant links
  during the alpha (0140 open question 2);
- T9 (a), one paragraph in the tester guide: which phones, what has not been checked, and whom to
  tell;
- T10, the walk on two phones, which is the phone half of 0141 T12.

**After the first invitation**, during or after the alpha: T2, T3 (b), T4, T7 (b), T8 and T9 (b).
None of them stops a sighted tester on a phone. Several stop a tester who uses a screen reader or
only a keyboard, and T9 (a) says so before anyone starts.

| Task | Status | Notes |
|---|---|---|
| T0 One press of *Connect with Google* on an iPhone, today | ⏳ **Owner**: the press again with *Block Pop-ups* on once T5 is on the OTA stack, and the repeat from the mail app's browser; the first press ✅ **done** 2026-09-28, in Safari on iOS 26.5.2: with *Block Pop-ups* on the button did nothing, with pop-ups allowed the round trip completed — *was:* ⏳ **Owner** | §3. Settled the review's popup claim on the code as it was: the claim holds, and T5 is the fix. **Before the first invitation.** |
| T1 The phone menu takes focus and gives it back | ✅ **done** in #1169, merged 2026-09-25 (`41c77a01`, `144c6f69`), all but the skip link; the skip link ✅ **done** in #1613 (0159 T1), read 2026-12-23 (Status) — *was:* the skip link 📋 **Proposed**, after; *was:* 🔨 **Built on branch `claude/ownpace-public-readiness-y7orc6-a-menu-that-gives-focus-back`, not merged** (2026-09-24), all but the skip link | §3. Closed below 1024 px, the menu is `inert`. When it opens, focus goes into it and the page behind is `inert`. Escape closes it, and focus returns to the menu button. A skip link comes **after**. **Before the first invitation.** |
| T2 State said in words, not only in colour | ✅ **Corrected 2026-12-18 (0147 T3): built, in #1347, #1617 and #1624; the wizard's progress strip went with the wizard (#1463)**; the chooser's half changed on 2026-12-24 (Status): a picked card stands alone, in a group named *Chosen: …*, and carries no `aria-pressed` — *was:* 📋 **Proposed** (D5) | §3. `aria-pressed` on the chooser cards, `aria-current` on the wizard step, step labels that can be read, the Finish states in text, and two labels translated. **After.** |
| T3 A new step or page starts at the top and says where you are | (a) ✅ **done** in #1206, merged 2026-09-27; (b) the titles ✅ **done** in #1613 (0159 T1), the focus ✅ **done** in #2476, merged 2026-12-23 (`bdc96af5`), for alpha.41 (Status) — *was:* (b) 📋 **Proposed**, after; *was:* 📋 **Proposed** | §3. (a) Each wizard step and each route change starts at the top, and the new step's heading takes focus. **Before.** (b) A title for each screen, and focus on the page heading. **After.** |
| T4 Errors are announced | ✅ **done** in #1207, merged 2026-09-27, all but the Grant and View lines; those ✅ **done** in #1208, merged 2026-09-27, with T6 — *was:* 📋 **Proposed** | §3. `role="alert"` on the refusals and failures that have none, and `role="status"` on the waiting lines. **After**; the Grant and View lines go in with T6, which rewrites them. |
| T5 The consent window opens on the press itself | ✅ **done** in #1308, merged 2026-09-28 (`7e7d89ca`), with T7 (a); T0 found Safari blocking the window it replaces (2026-09-28), and T0's retest after it is the owner's — *was:* 🔨 **Built on branch `claude/ownpace-public-readiness-y7orc6-a-consent-window-opened-by-the-press`, not merged** (2026-09-28); 📋 **Proposed** | §3. The window opens in the click and is pointed at the provider afterwards. A blocked window says so and offers a link. One shared helper serves both call sites. A same-tab fallback is 🅿️ **Parked (trigger: a phone or browser in T0 or T10 where neither the window nor the link comes back)**. **Before.** |
| T6 The grant flow and the consent endings in one language | ✅ **done** in #1208, merged 2026-09-27, both halves; the Dutch wording ⏳ **Owner**, before merge — *was:* 📋 **Proposed**; the Dutch wording ⏳ **Owner** | §3. The "reads" phrase comes from the dictionary. The link-holder refusals come in pairs, as `credential-refusals.ts` does it. The endings are rendered in the language the page was in, and the public pages get a language switch. **Before**, the grant half only if grant links are used in the alpha. The grant half is built ahead of 0140's open question 2, and the switch follows open question 2 below as recommended; both answers are still the owner's. |
| T7 Help a finger can reach | (a) ✅ **done** in #1308, merged 2026-09-28 (`7e7d89ca`), with T5; (b) ✅ **done** in #2477, merged 2026-12-23 (`13a19d5e`), for alpha.41 (Status) — *was:* (b) 🔨 **built 2026-12-23, for alpha.41**; (b) 📋 **Proposed**, after; (a) 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-a-consent-window-opened-by-the-press`, not merged (2026-09-28); 📋 **Proposed** | §3. (a) The reason a Connect button is greyed out, as text under it, in T5's change: **before**. (b) Verify's help moves into the Hint fold, and the Mappings row actions get names and targets a thumb can hit: **after**. |
| T8 Checks that run: phone width, axe, WebKit | (a) ✅ **Done**: the grant and progress links at 390 px in #1646, merged 2026-10-21, with 0141 T12 (b); the app's own pages (the sign-in and request-access pages, Migrations with T1's menu focus, every screen of *Start a migration* with T3 (a)'s top and focus) in #1813, merged 2026-11-05; the Alpha's build (its note above Migrations, `AlphaGoogleLine` on *Start a migration* and on a grant link) in #1814, merged 2026-11-05 (`1b203759`; *was:* on branch `claude/ownpace-public-readiness-y7orc6-alpha-phone`, 2026-11-05). (b) and (c) ✅ **merged 2026-12-23** in #2487 (`b25c814f`), for alpha.42 (Status) — *was:* (b) and (c) 📋 **Proposed**; 📋 **Proposed**, all but the grant and progress links | §3. A 390 px case, an axe scan of the key pages and a WebKit run, all in `test/ui`, and an Android run the owner added. The dev dependency and the CI minutes: the owner said yes on 2026-12-23 (open question 4). **After.** |
| T9 An accessibility statement in Dutch and English | (a) 📋 **Proposed**, **before**; (b) ✅ **Merged** as #2076 on 2026-11-23 at about 14:27 UTC (`62d015fa`), built 2026-11-23 on `claude/ownpace-public-readiness-y7orc6-accessibility-statement`, its texts ⏳ **Owner** before publication — *was:* 📋 **Proposed**, **after**; whether the European Accessibility Act applies ⏳ **Owner**, with 0139's legal pass (D4) | §3. (a) One paragraph in 0144 T1's guide. (b) A page on the site: the target, what has been checked, what has not, known limitations, a contact and a date. |
| T10 The walk on two phones | ✅ **done** in #1215, merged 2026-09-27 (the runbook's Stage 9); ⏳ **Owner** (the walk) — *was:* ⏳ **Owner** (the walk); 📋 **Proposed** (the runbook stage) | §3. An iPhone with Safari and an Android phone with Chrome, both in Dutch, with one pass under VoiceOver and one under TalkBack. It also produces the list of in-app browsers. **Before the first invitation**, on `ownpace-live`, once a release that carries the minimum runs there. |

## 1. What there is today

Every fact below was checked on 2026-09-24 at `987cb06`, which is `origin/main` after #1137 was
merged, and the line numbers are that commit's. Where a fact comes from the review and was not
checked again here, the text says so.

The review's findings this plan carries:

- `a11ym-no-a11y-or-phone-test-coverage`
- `a11ym-mobile-drawer-focus`
- `a11ym-state-visual-only`
- `a11ym-wizard-focus-scroll-status`
- `a11ym-popup-consent-webkit`
- `a11ym-grant-mixed-language`
- `a11ym-grant-inapp-webview`, which 0140 T3 carries; this plan carries its device list
- `a11ym-title-only-help`
- `a11ym-eaa-no-accessibility-statement`

`a11ym-html-lang-static`, `a11ym-grant-result-page-no-viewport`, `a11ym-unnamed-icon-controls`,
`a11ym-backdrop-bg-opacity-v4`, `a11ym-focus-ring-without-width` and
`a11ym-readme-browser-support-claim` are fixed by #1137. Two findings were only partly confirmed
by the review's own verifier: the in-app browser finding and the statement finding. Their limits
are stated where they come up below.

### What #1137 fixed, merged 2026-09-24

- **The document's language.** `LocaleProvider` sets `document.documentElement.lang` from the
  locale (`apps/web/src/i18n/index.tsx`:83). The UI smoke asserts `lang="nl"` for a Dutch browser
  (`test/ui/managed-ui.ui.test.ts`:541). `index.html` still says `lang="en"`, and the effect
  overrides it. The page title is still the static English
  `Ownpace - Sovereign Data Migration` (`index.html`:16), and no screen sets `document.title`
  (T3 (b)).
- **The endings a phone lands on.** `shell()` in `apps/api/src/routes/migrations/google-consent.ts`
  (:522-527) wraps both the owner's consent ending and the grant ending in a document with a
  doctype, a viewport and a title. It says `lang="en"`, which is true for as long as both endings
  are English only (T6).
- **Names.** The menu button has `aria-label={t('nav.menu')}` and `aria-expanded`
  (`apps/web/src/components/Layout.tsx`:349-350). The close button has `common.close` (:241). A
  migration's open link has `mappings.action.open` (`apps/web/src/pages/Mappings.tsx`:325). The
  guards are in `Layout.unit.test.tsx` and `Mappings.unit.test.tsx`.
- **Two classes that drew nothing.** The backdrop is `bg-gray-600/75` (`Layout.tsx`:221). The
  sign-in, request, report and support fields draw `focus:ring-2`. The guard
  `apps/web/src/a-class-tailwind-draws-nothing-for.unit.test.ts` compiles every such class with the
  installed Tailwind.
- **The iPhone floor.** `apps/web/README.md`:248 says *"Mobile Safari (iOS 16.4+ …)"*, the floor of
  both Vite 8's default build target and Tailwind v4's output.
- **The request page's language.** `?locale=` from the site now sets the form's language
  (`apps/web/src/pages/RequestAccess.tsx`:47-60).

### A tester on a phone

- **The menu.** Below 1024 px the navigation is a drawer that is only moved off screen when closed:
  `<aside … ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}>` (`Layout.tsx`:227-231), with
  no `inert`, `hidden` or `aria-hidden`. The drawer comes before the page in the document (`<div
  className="lg:pl-64">` at :344, `<main>` at :415). So its links and buttons stay in the tab
  order, and in a screen reader's swipe order, while nobody can see them. Opening the drawer does
  not move focus into it. `apps/web/src` has no `onKeyDown`, `tabIndex`, `.focus()`, `autoFocus` or
  `inert` outside tests: the only hit is the word "inert" in a comment in `MappingHubLink.tsx`:7.
  Escape therefore does nothing, and closing the drawer does not return focus. The app has no skip
  link either.
- **The wizard's Next.** `handleNext` only calls `setCurrentStep(currentStep + 1)`
  (`apps/web/src/pages/CreateMapping.tsx`:723-726). The Next button sits at the bottom of the step
  (:2640-2656). On a phone the next step therefore opens scrolled to where the last one ended,
  and a screen reader stays on "Next" and hears nothing. The four steps (:211-219) have no heading
  in common: the source and target steps open with an `h3` (:2114, :2264), the migration step opens
  with a name field (:2345), and the review step's `h3` sits inside a green box (:2463).
- **A new page.** The router is the declarative `<BrowserRouter>` (`apps/web/src/App.tsx`:27),
  which neither resets nor restores scroll, and nothing in `apps/web/src` calls `scrollTo` or
  `scrollIntoView`. A page opened from further down a list therefore opens part of the way down.
- **The consent window.** Both places that start a consent wait for the API and only then open the
  window: `await begin()` and then `window.open(url, …, 'popup,width=520,height=640')`, in
  `apps/web/src/components/ProviderConsent.tsx`:208 and :212 (the Connections page) and in
  `CreateMapping.tsx`:1117 and :1136 (the wizard's own copy). The window `window.open` returns is
  thrown away, so a blocked window leaves a button that seems to do nothing. `Grant.tsx`:107-109
  names this failure itself: *"a popup blocked by the browser would look exactly like a button that
  does nothing"*. The review says Safari's blocker is *"widely reported"* to refuse
  `window.open` after an `await`, and adds: *"That is not verified here because nothing runs
  WebKit."* This plan has not verified it either (T0).
- **Why a same-tab fallback is not small.** The owner's consent result travels back in the browser:
  the ending posts it to `window.opener` and closes itself (`google-consent.ts`:565). The API
  serves that page with `Cross-Origin-Opener-Policy: unsafe-none` so that the opener survives the
  trip to Google (`callbackPageHeaders`, :707-722). If there is no opener, the ending says *"This
  window was not opened by Ownpace, so the result could not be handed back"* (:571). The wizard
  keeps only its non-secret half in `sessionStorage` (`CreateMapping.tsx`:347-410, 0069), so a
  same-tab trip would lose the form's credentials and would bring back a token with nowhere to go.
  The grant page can navigate in the same tab (`Grant.tsx`:110) only because the server stores a
  grant link's result itself.
- **A greyed-out Connect.** When the account address is empty, no data type is ticked, or a client
  ID and secret the button needs are missing or half typed, the Connect button is disabled, and it
  gives its reason only in `title`:
  `ProviderConsent.tsx`:285-296 and `CreateMapping.tsx`:2223-2233. A title never shows on touch.
  The wizard's Next already says its reason in text beside it (`role="status"`, :2625), so the
  pattern exists.
- **Help that lives in a tooltip.** Verify's explanations of PASS, WARN and FAIL, and of each kind
  of evidence, are only in `title` (`apps/web/src/pages/Verify.tsx`:99, :128, :151). The repository
  already records the lesson: *"a hover fails on touch, keyboard and screen reader"*
  (`docs/workplans/0090-the-cap-we-do-not-count.md`:10). The Hint fold (`components/Hint.tsx`,
  0118) is the pattern that replaced it. On the Mappings list, *sync now*, *start* and *delete* are
  named only by `title` (`Mappings.tsx`:287, :318, :338). A screen reader can use that name; a
  finger cannot see it. Their icons are 20 px with no padding (:283-290). Across `apps/web/src`,
  58 non-test `title={t(…)}` remain. Many of them are a component's `title` prop that is rendered
  as a visible heading, such as Support's sections and Finish's steps; the others have not been
  sorted one by one here.

### A tester with a screen reader

- **Selection shown by colour alone.** A chooser card's selected state only changes its class
  (`apps/web/src/components/FrontDoorChooser.tsx`:60-68). It has no `aria-pressed` or
  `aria-checked`, and both wizard steps that choose a source or a target use it
  (`CreateMapping.tsx`:2115, :2265).
- **The step you are on.** The progress list is `<nav aria-label="Progress">` (:2543). The label is
  an English literal, and the list has no `aria-current`. Nothing but colour marks the current
  step: its circle's border and its label turn blue (:2549, :2553-2558). Steps still to come are
  `text-gray-400`
  (:2549). By the review's compile of Tailwind 4.3.3 that is about `#99a1af`, roughly 2.6:1 on
  white, where normal text needs 4.5:1 (WCAG 1.4.3). The arithmetic from that colour agrees; the
  compile was not repeated here.
- **Done or not done.** A Finish step's state is only an icon: a check, a warning triangle or a
  circle (`apps/web/src/pages/Finish.tsx`:81-103). lucide marks an icon with no accessibility prop
  `aria-hidden` (`buildLucideIconNode.mjs`:48 in lucide-react 1.47.0, the version the lockfile
  resolves), so the state is not read out.
- **A machine label.** `aria-label="scope-manifest"`
  (`apps/web/src/components/confirm/ScopeManifestPanel.tsx`:70) is read aloud as it is written.
- **Errors that are not announced.** None of these has `role="alert"` or `role="status"`:
  - the grant page's refusal (`apps/web/src/pages/Grant.tsx`:123-128), its failure after the
    button (:215) and its waiting line (:121);
  - the view page's refusal (`apps/web/src/pages/View.tsx`:159-164) and its waiting line (:157);
  - the wizard's create failure (`CreateMapping.tsx`:2592);
  - the consent notes (`ProviderConsent.tsx`:300-303, `CreateMapping.tsx`:2239-2246).

  Other screens already use `role="alert"`: `Login.tsx`, `RequestAccess.tsx`, `ReportProblem.tsx`,
  `Invitations.tsx`, `AuthCallback.tsx`, `AccessRequests.tsx`, `Confirm.tsx` and
  `ConfirmMigration.tsx`. `Login.tsx`:73 records why one failure gets one alert and not two.

### A Dutch reader of the grant flow

The grant page is for somebody a tester asks to grant access: a family member or a colleague with
a Google account. Grant links cover Google only (`docs/grant-links.md`:47).

- **Half a sentence in English.** The server builds the phrase for what will be read in English
  only (`READS`, `apps/api/src/routes/grant.ts`:109-115) and joins the items with English "and"
  (`listed`, :118-121, used at :201). The Dutch frame is
  `'U staat op het punt toegang te geven tot {reads}.'` (`apps/web/src/i18n/strings.ts`:3033), so
  a Dutch reader sees *"U staat op het punt toegang te geven tot your email — messages, folders and
  labels."* (`Grant.tsx`:183).
- **Refusals in English.** The page renders the server's refusal verbatim (`Grant.tsx`:123-128,
  `View.tsx`:159-164). Those refusals are sentences written for this reader:
  - `MAPPING_LINK_REFUSAL` (`packages/ledger/src/mapping-link-store.ts`:96-99);
  - the *"not ready"* frame and its seven reasons (`grant.ts`:139-171);
  - the two *"cannot use a Google sign-in yet"* wrappers (`grant.ts`:291, :304);
  - the callback's own endings (`google-oauth-routes.ts`:270-341, with `EXCHANGE_FOR_THE_LINK_HOLDER`
    at :194).

  All of them are English only. `docs/i18n-prose-boundary.md` already names the sanctioned way to
  make server prose bilingual: the Dutch goes beside the English in `@openmig/shared`, as
  `APPLY_FLAG_WARNING_NL` and `credential-refusals.ts` do it (its class 4, :38-54). A provider's
  own words are a different case: *"Google reported: …"* stays verbatim.
- **The endings are English.** `grantResultPage` and `consentResultPage` (`google-consent.ts`:620,
  :538) have no locale parameter. The grant ending tells a person to *"Bookmark it"* (:661), which
  an app's embedded browser often cannot do (the review; not checked here).
- **No way to switch.** The only language switch is in `Layout` (`Layout.tsx`:303), and
  `/request-access`, `/grant/:link` and `/view/:link` are routed outside it
  (`apps/web/src/AppRoutes.tsx`:160, :174, :187). A Dutch person whose phone is set to English
  therefore reads English and cannot change it. #1137 gave the request page `?locale=`; the grant
  and view pages still read only the browser (`detectLocale`, `i18n/index.tsx`:32-42).

### In-app browsers

0140 §1 records what is known, and 0140 T3 adds the line *"open it in Safari or Chrome"* on the
grant page and in the consent panel. According to the review, Google refuses consent inside an
embedded web view and allows the in-app tabs of Safari and Chrome. That is outside knowledge,
confirmed only in part, and which apps fall on which side has to be tried on phones. Two points
touch this plan:

- **Windows in an app's browser.** A web view that an app embeds may open no window for
  `window.open` at all. What each app does is not known (T10). T5's blocked-window sentence is also
  the answer for an in-app browser that refuses windows.
- **Safari clears stored data.** The review adds, from outside knowledge, that Safari clears
  storage a script wrote once a week has passed without a visit. The sign-in token lives in
  `localStorage` (`apps/web/src/services/api.ts`:75), so a Safari tester who stays away for a week
  signs in again. This was not verified here. Sign-in is 0135's, and this plan does not change it.

### What is checked automatically

- **One browser, desktop size.** The UI smoke imports only `chromium`
  (`test/ui/managed-ui.ui.test.ts`:59) and launches it at :365. `open()` sets a locale and no
  viewport (:312-314), so Playwright's desktop default applies. CI installs only Chromium
  (`.github/workflows/ci.yml`:601, job `ui-tests` at :550, `pnpm test:ui` at :605). The routes
  the suite opens are `/login`, `/mappings` and `/access-requests`. It never opens `/grant`,
  `/view`, `/request-access` or the wizard.
- **Only the site at phone width.** Only the marketing site is checked at 390 px: *"does not
  scroll sideways on a phone"*, for `/`, `/pricing.html` and `/privacy.html`
  (`test/ui/site.ui.test.ts`:134-138).
- **No accessibility tooling.** No `package.json` names `axe-core`, `jsx-a11y`, `pa11y` or
  `lighthouse`. `eslint.config.js` applies the two recommended sets and two promise rules, and it
  says why it keeps the list short: *"a rule everybody suppresses is not a rule"* (:35).
- **The guards that exist.** `apps/web/src/a-label-that-labels-nothing.unit.test.ts` checks that
  labels are tied to their controls. #1137 added the Tailwind class guard, the `lang` assertion and
  the name assertions above.

### What the product promises

- **The target.** `docs/architecture/solution-architecture.md` §23 (:381): *"**Accessibility:**
  target **WCAG 2.2 AA** — keyboard navigation, screen-reader labels, sufficient contrast, clear
  focus"*.
- **An audit that has not happened.** `docs/workplans/0011-managed-edition-hardening.md`:302 left
  *"EN/NL i18n completion and WCAG audit (§23) — a later web-polish slice."* Nothing records that
  audit since.
- **No statement.** `site/legal/` holds `README.md`, `dpa.md`, `privacy.md`, `privacy.nl.md`,
  `subprocessors.md`, `terms.md` and `terms.nl.md`. None of them is an accessibility statement, and
  neither `site/` nor `docs/` mentions the European Accessibility Act, this plan apart.

### What already holds

The review spot-checked these, and this plan checked the first four again. Nobody needs to spend
test time on them:

- `index.html`:15 allows pinch zoom;
- the tables sit inside `overflow-x-auto` (for example `Mappings.tsx`:206 and `Verify.tsx`:169);
- `main` keeps `pb-24` on small screens, so that the Android keyboard's overlay does not hide the
  wizard's Next (`Layout.tsx`:412-415);
- the language buttons already use `aria-pressed` (`Layout.tsx`:304);
- no sign-in or consent flow depends on third-party cookies.

The owner has tested the wizard on a phone before. 0075 T5 fixed about thirty unlabelled inputs
that the owner raised *"after testing on a phone"*. 0069 keeps the wizard's non-secret half, which
the owner asked for *"after losing a half-finished wizard on a phone"*
(`apps/web/src/pages/wizard-draft.unit.test.tsx`:5-6).

## 2. The owner's decisions (2026-09-24)

No question to the owner was about accessibility itself. The answers below set how much of it
the alpha needs. Each decision gives the question in plain words and then the answer as given,
typos included. Where an answer needed a reading, the reading is 0131's.

**D1 — a small, Dutch, free alpha.** *Is the test free or paid, for how many people, and in which
language?* — *"Free and invite only. 10 to 20 people max. Dutch."* On the posture of the test:
*"Free. A few weeks. No obligations both sides."*

So what a tester reads is Dutch first (0144 D1), and a half-English grant page is a defect, not a
detail (T6). The group is at most 20 known people for a few weeks, so the minimum is what those
people meet on a phone. The full audit comes after.

**D2 — the owner lets people in and supports them.** *What may a member and a viewer do, and
should only owners and admins invite?* — *"I am the gate for letting people in the test."* *A
tester stack separate from CI and the nightly gate, reachable from the internet?* — *"Yes, but
its a controlled rest. I Let people in and support them. Max 10/20 people"* ("rest" is read as
"test").

So the owner can hear from each tester, before they start, which phone and which apps they use
(T10). A tester who uses a screen reader, magnification or a keyboard alone can say so and be
helped in person. T9 (a) invites them to, and nothing about it is recorded in the product.

**D3 — where the alpha runs, and where the checks run.** *Where do testers run, and under which
host names?* — *"This machine, ci states. The OTA address. It's all controlled by me and invite
only."* ("ci states" is read as "CI stays".) On who gets onto the machine: *"Who would need/het
credentials? I aupporrthe test. No one will be added to NetBird network. Devs need to setup own
private test/dev environments. GitHub PRs and git is the bridge."* ("het" is read as "get", and
"aupporrthe" as "support the".)

So the alpha runs on the reference machine, and CI stays on it. The first answer placed testers at
the OTA address. Later the same day the owner chose a second stack for testers, `ownpace-live`,
beside the OTA stack on the same machine, at the production names `app.ownpace.eu` and
`id.ownpace.eu`. The OTA stack stays the nightly gate's target and the demo. 0131 D3 and 0132 D7
quote the owner's words.

For this plan, T0, which asks only how today's code behaves, is pressed on the OTA stack at
`app.ota.ownpace.eu`: the nightly gate rebuilds it from `main`, and it exists now. T10, which
checks what testers will meet, is walked on `ownpace-live`, like 0141 T12's walk. The automated
checks (T8) run on pull requests, on GitHub's hosted runners. The WebKit run in particular runs
there, so nothing new is installed on the reference machine that carries both stacks (0132).

**D4 — the legal texts first, and the word "alpha".** *A lawyer's pass before the first
invitation, or a labelled test notice? And can you supply the facts the drafts leave open?* —
*"Yes before, Alpha, and i can supply."*

So whether the European Accessibility Act applies goes to that pass as a question (0139). This
plan does not answer it. The statement (T9) is not a legal text, but it has to agree with the
texts that are.

**D5 — unproven sources are labelled.** *For sources nobody has run against a real account: prove
them first, hide them, or label them experimental?* — *"Label"*.

0131 T2's tag is a word inside the card, so a screen reader reads it as part of the card's name.
T2's guard makes sure it stays that way.

## 3. What each task does

### T0 — one press on an iPhone, today (owner; before the first invitation)

This check runs on the OTA stack, which the nightly gate rebuilds from `main` (D3). The first
press ran there before T5 reached it. The press again with *Block Pop-ups* on runs with T5 on the
stack. The repeat from the mail app's browser may run on either code, and its record says which.
On the owner's iPhone in Safari, the owner opens the wizard or the Connections page, chooses a
Google account and presses *Connect with Google*. The owner records:

- whether a tab with Google's page opened;
- whether the result came back and the tab closed;
- the iOS version.

The owner repeats it once from inside the mail app's browser, by opening the sign-in link from
the access-granted mail. The results go in this block as a date, an outcome and a version, with
no address.

If Safari blocked the window, T5 is urgent, and the review's claim holds. If it did not, T5 still
goes in, because the blocked-window sentence serves every browser with a strict blocker and every
in-app browser that refuses windows. The record then corrects the review.

The first press was on 2026-09-28, with T5 built on its branch and not on the stack. Safari
blocked the window, so the review's claim holds (the Status block has the record). The owner
presses once more with *Block Pop-ups* on after T5 reaches the OTA stack. The repeat from the mail
app's browser is still to do.

### T1 — the phone menu takes focus and gives it back (before the first invitation)

In `apps/web/src/components/Layout.tsx`:

- **Closed, below 1024 px** (a `matchMedia('(min-width: 1024px)')` hook, since `lg` is 1024): the
  `aside` is `inert`. Its links leave the tab order and the screen reader's swipe order. From 1024
  px up, the drawer is the sidebar and nothing changes.
- **Opening** moves focus to the close button (:239-245). While the drawer is open, the page behind
  it (`<div className="lg:pl-64">`, :344) is `inert`, so focus cannot wander behind the backdrop.
  React 19 takes `inert` as a boolean attribute.
- **Escape** closes the drawer. **Closing** by Escape, by the close button or by the backdrop
  returns focus to the menu button (:347-354). Following a link closes the drawer as it does today,
  and focus goes to the new page (T3 (b)).
- **After:** a *"Naar de inhoud"* / *"Skip to content"* link as the first thing in the page, shown
  when focused, pointing at `<main>` (WCAG 2.4.1).

**Guard:** `apps/web/src/components/a-menu-that-gives-focus-back.unit.test.tsx`. It mocks a narrow
`matchMedia` and checks four things:

- while closed, the `aside` has `inert`;
- after the menu button is pressed, `document.activeElement` is the close button and the page
  behind has `inert`;
- after Escape, the drawer is closed and focus is on the menu button;
- with a wide `matchMedia`, the `aside` never has `inert`.

It fails today, because nothing sets `inert` or moves focus. T8 (a) checks the same thing in a real
browser.

### T2 — state said in words, not only in colour (after)

- **Chooser cards** (`FrontDoorChooser.tsx`:60-68): `aria-pressed={selected}` and a small check mark
  on the selected card, so that the selection is not shown by colour alone (WCAG 1.4.1, 4.1.2).
- **The wizard's progress** (`CreateMapping.tsx`:2543-2580):
  - `aria-label={t('wizard.progress')}`, *"Progress"* / *"Voortgang"*;
  - `aria-current="step"` on the current item;
  - labels no lighter than `text-gray-500`;
  - a visually hidden *"(done)"* / *"(klaar)"* after each completed step.
- **Finish** (`Finish.tsx`:81-103): the step's state as visually hidden text beside its icon.
  EN: *"done"*, *"needs attention"*, *"not yet"*. NL: *"klaar"*, *"vraagt aandacht"*, *"nog niet"*.
- **The scope manifest** (`ScopeManifestPanel.tsx`:70): a translated name in place of
  `"scope-manifest"`. The panel has no heading of its own: `Confirm.tsx` puts one above it (:326),
  and `ConfirmMigration.tsx` renders it with none (:170). So it takes `aria-labelledby` where a
  heading exists, and a label from the dictionary where none does.
- **The experimental tag** (0131 T2, D5): it stays text inside the card's button, never an icon
  alone. 0131 T2 also gives the tag a Hint *why*. A fold inside the card's `<button>` could not
  be opened on its own, so the fold sits beside the card, not inside it.

**Guard:** `apps/web/src/components/a-state-said-in-words.unit.test.tsx`, in both languages. It
checks that:

- the selected card is `aria-pressed="true"` and the others `"false"`;
- the current step has `aria-current="step"`;
- each Finish step's state is in its accessible text;
- a card with 0131 T2's tag has that word in its accessible name, once 0131 T2 exists;
- no `aria-label` in `apps/web/src` is a lowercase hyphenated identifier (a scan).

It fails today on every one of these.

### T3 — a new step or page starts at the top and says where you are

**(a) Before the first invitation.**

- **The wizard.** `CreateMapping.tsx` gets one heading at the top of the step card that is the same
  on every step: *"Step 2 of 4: Target"* / *"Stap 2 van 4: Doel"*, from the existing step names
  (:543-573 and :2716-2742 in `strings.ts`). It is visible, because on a phone the progress row is
  small. When `currentStep` changes, and never on first render, the page scrolls to the top and the
  heading, with `tabIndex={-1}`, takes focus. A screen reader then reads the new step without a
  live region. Scrolling is instant when the reader prefers reduced motion.
- **A new page.** In `Layout`, an effect on `location.pathname` scrolls to the top. It is skipped
  when the navigation is Back or Forward (`useNavigationType() === 'POP'`), where the browser's own
  restoration is what a person expects.

**Guard:** `apps/web/src/pages/a-step-that-starts-at-the-top.unit.test.tsx`. It reuses
`walkToReview`, the step-through helper in `CreateMapping.unit.test.tsx`:118, which moves to a
shared test file because it is not exported. Pressing Next calls `window.scrollTo` with the top
and leaves focus on a heading that names step 2 of 4, in EN and NL. A route change calls
`scrollTo`, and Back does not. It fails today.

**(b) After.** Each screen sets `document.title` to *"<screen> — Ownpace"* in the reader's
language (WCAG 2.4.2), from the `SCREEN_TITLE_KEY` and navigation names `Layout` already has. On a
route change, focus goes to the page's `h1`. `index.html`'s static English title stays only as
the title before the bundle loads. The guard is the same file, with the title and the focus case
added.

### T4 — errors are announced (after; Grant and View with T6)

- `role="alert"` on:
  - `Grant.tsx`:123-128 and :215;
  - `View.tsx`:159-164;
  - the create failure at `CreateMapping.tsx`:2592;
  - the consent notes (`ProviderConsent.tsx`:300-303, `CreateMapping.tsx`:2239-2246) when the note
    is a refusal. When a note says the result was received, it gets `role="status"`.
- `role="status"` on the waiting lines, `Grant.tsx`:121 and `View.tsx`:157.
- One alert per failure, as `Login.tsx`:73 explains.

**Guard:** `apps/web/src/pages/an-error-that-is-announced.unit.test.tsx`. It renders each screen
with a refusal and finds the refusal with `getByRole('alert')`. It fails today.

### T5 — the consent window opens on the press itself (before the first invitation)

**One helper, two call sites.** `apps/web/src/services/consent-window.ts` exports
`openConsentWindow(name)`, which must be called inside the click handler before anything is
awaited. It calls `window.open('', name, 'popup,width=520,height=640')` and returns the window,
or `null` if one was not opened. After `await begin()`:

- with a window, it sets `w.location.href = url`. Navigating a window we opened is allowed across
  origins, and the opener survives as it does today (`callbackPageHeaders`);
- when `begin()` fails, the blank window is closed, and the refusal shows as it does now;
- when `w` is `null`, the panel shows one sentence and a link. EN: *"Your browser did not open
  {provider}'s page. Open it with this link:"*. NL: *"Uw browser heeft de pagina van {provider}
  niet geopend. Open die met deze link:"*. The link is `<a href={url} target={name}
  rel="opener">`. Tapping it is a fresh press, so no blocker stops it. It opens a named window,
  not `_blank`, and keeps its opener, so the ending can still hand the result back. That
  `rel="opener"` behaves like this in Safari has to be confirmed in T8 (c) and T10.

`ProviderConsent.tsx`'s `start` (:172-216) and `CreateMapping.tsx`'s `startConsent` (:1078-1140)
both use the helper. The wizard's copy keeps its own state, which is its business; only the
opening is shared. 0140 T3's line (*"open it in Safari or Chrome"*) sits under the same button, and
the two sentences are written so that together they read as one instruction.

**The same-tab fallback is parked.** The consent result goes back to the opener and is not kept by
the server (§1). A same-tab trip would therefore need two builds. The owner's consent result would
have to be stored server-side under the state, as the grant path does, and saved as a connection
as a test does (0069). The wizard would then have to reopen with its draft and that connection.
That is a small feature of its own. It waits until T0 or T10 finds a browser where neither the
window nor the link comes back. 🅿️ **Parked (trigger: that browser, recorded here).**

**T7 (a) goes in the same change** (below), because it is the same button.

**Guards:**

- `apps/web/src/components/a-consent-window-opened-by-the-press.unit.test.tsx`. `window.open` is
  spied, and `begin` is held pending. A click on the Connections panel's button and a click on
  the wizard's button each call `window.open` before `begin` resolves. With `window.open`
  returning `null`, the sentence and a link to the consent URL are shown, in EN and NL. It fails
  today, because the call comes after the `await`.
- A scan in the same file: `window.open(` appears nowhere in `apps/web/src` outside
  `consent-window.ts`, so a third copy cannot come back.

### T6 — the grant flow and the consent endings in one language

**Before the first invitation.** The consent endings always, because every tester who connects a
Google, Microsoft or Dropbox account sees one. The
grant half only if testers send grant links during the alpha, which is 0140's open question 2.
If they migrate only their own accounts, the grant half moves to after. The owner reads all of the
Dutch before it ships (0144 D1: Dutch first). The wording below is a proposal.

- **"What will be read" from the dictionary.** `GET /api/grant/:link` also answers `domains`, the
  codes it already decides at `grant.ts`:201. `Grant.tsx` builds the sentence from new keys
  `grant.reads.email` … `grant.reads.task` and joins them with `Intl.ListFormat(locale, { type:
  'conjunction' })`. NL: *"uw e-mail: berichten, mappen en labels"*, *"uw agenda's en de
  afspraken erin"*, *"uw contactpersonen"*, *"uw bestanden in Google Drive"*, *"uw taken"*.
  This is copy the page authors, not a finding, so it belongs in the dictionary. `READS` and
  `reads` go.
- **Refusals in pairs.** Each sentence written for the link holder gets its Dutch beside it in
  `@openmig/shared`, class 4 of `docs/i18n-prose-boundary.md`:
  - `MAPPING_LINK_REFUSAL`, which moves or is re-exported so that the ledger and the page read one
    pair;
  - the *"not ready"* frame and `FOR_THE_LINK_HOLDER`;
  - the two sign-in wrappers;
  - the callback's `EXCHANGE_FOR_THE_LINK_HOLDER` and its own sentences.

  The JSON answers carry `reason` as today and `reasonNl` beside it, and the page shows the one in
  its language. What Google says (*"Google reported: {said}"*) keeps `{said}` verbatim inside a
  translated frame. Example NL for the refusal of a link: *"Deze link kan niet worden gebruikt.
  Misschien is hij al gebruikt, verlopen of ingetrokken door wie hem stuurde. Vraag om een nieuwe
  link; die is zo gemaakt."*
- **Endings in the page's language.** `POST /api/grant/:link/google/authorize`, and the owner's
  three authorize calls, take `locale` (`en` or `nl`). It is recorded on `PendingConsent`
  (`google-consent.ts`:85) beside `link`, server-side, and never round-tripped through the
  redirect. `grantResultPage` and `consentResultPage` take the locale, and `shell()` takes its
  `lang`. Anything else, or nothing, means `en`. The *"Bookmark it"* sentence becomes, in EN: *"Keep
  this link: bookmark it or copy it somewhere safe. If this page opened inside another app, that
  app may not keep it for you."* In NL: *"Bewaar deze link: zet hem bij uw favorieten of kopieer
  hem naar een veilige plek. Is deze pagina in een andere app geopend, dan bewaart die app hem
  misschien niet."*
- **A switch on the public pages.** `Grant` and `View` get the same two text buttons `Layout` has,
  with `aria-pressed`, in their top corner. The request page has `?locale=` since #1137.

**Guards:**

- `apps/web/src/pages/a-grant-page-in-one-language.unit.test.tsx`. Under `nl`, with a fixture that
  answers `domains: ['email', 'calendar']`, the sentence is all Dutch and contains none of the
  English `READS` phrases. A refused link shows its Dutch half. The switch changes both.
- `apps/api/src/routes/migrations/a-consent-ending-in-the-readers-language.unit.test.ts`. Both
  endings with `nl` are Dutch and carry `<html lang="nl">`. The callback renders the locale that
  the authorize call recorded, and an unknown locale renders English.
- In shared: every pair has a non-empty `en` and `nl`, and they differ.

All three fail today.

### T7 — help a finger can reach

**(a) Before the first invitation, in T5's change.** When a Connect button is disabled, its reason
is shown under it as text with `role="status"`, and the `title` goes. This is the pattern of
Next's reason (`CreateMapping.tsx`:2625), in `ProviderConsent.tsx`:285-296 and
`CreateMapping.tsx`:2223-2233. **Guard:**
`apps/web/src/components/a-reason-a-finger-can-read.unit.test.tsx`. With no data type ticked, the
reason is visible (`toBeVisible`) in both places, in EN and NL. It fails today.

**(b) After.**

- **Verify.** The help moves out of `title` and into the Hint fold (`Verify.tsx`:99, :128, :151).
  `docs/i18n-prose-boundary.md`:31, which still says *"hover help on verdict words"*, is updated in
  the same change.
- **The Mappings row actions** (`Mappings.tsx`:283-341):
  - `aria-label` beside each `title`;
  - a target of at least 24 px (WCAG 2.5.8), measured by T8 (b);
  - below `sm`, the action's word next to its icon.
- **The other `title={t(…)}` uses.** They are read through once. Any that carries information shown
  nowhere else moves into text or a fold.

**Guard:** the same file, extended with Verify's help being reachable without hovering.

### T8 — checks that run: phone width, axe, WebKit (after)

All three live in `test/ui/managed-ui.ui.test.ts`. That suite serves the shipped bundle with
fixtures and no API (its header), and its project runs one browser and one build at a time
(`vitest.config.ts`, project `ui`). The grant and view fixtures are 0141 T12 (b)'s. Whichever plan
lands first adds them.

- **(a) A phone.** `open()` gets a device option: 390 × 844, `isMobile`, `hasTouch`. The pages
  are:
  - `/login` in Dutch;
  - `/request-access?locale=nl`;
  - `/mappings`;
  - `/mappings/new`;
  - a grant link;
  - a view link.

  Each asserts that the page does not scroll sideways, with the expression from
  `site.ui.test.ts`:137-139. On `/mappings`, the menu opens, focus lands on its close button, and
  Escape brings focus back to the menu button (T1). In the wizard, Next leaves the page at the top
  (T3). Whether the progress row fits at 390 px is not known today. This case finds out.

  *(2026-11-05: built on branch `claude/ownpace-public-readiness-y7orc6-phone-width`, in
  `test/ui/managed-ui.ui.test.ts`'s *the app's own pages on a phone, in Dutch*, with the grant
  and view links' check made one function, `expectItFitsAPhone`. The wizard retired (0153 D5),
  so `/mappings/new` is `/start?person=…`, walked through all six screens with the flow's own
  fixtures. Each Next is pressed from below the top, with room made below the app so that a
  screen that fits the phone's height can still be scrolled, and the next screen must open at
  the top with focus on its heading. None of the pages scrolls sideways at 390 px. Proved by
  breaking: a `minWidth: 500` on the sign-in page, the request-access page and a step of the
  flow each failed its case; so did the drawer's focus to its close button removed, the focus
  back to the menu button removed, the flow's scroll to the top removed, and its focus on the
  heading removed. The Alpha bundle's `AlphaGoogleLine` is not in this suite, which builds the
  bundle without the Alpha stage, and stays open.)* *(Later the same day, on branch
  `claude/ownpace-public-readiness-y7orc6-alpha-phone`: it is. *The Alpha's build on a phone*
  builds the bundle a second time with `VITE_OWNPACE_STAGE=alpha`, into a folder of its own,
  serves it the same way, and opens Migrations with the Alpha note, *Start a migration*'s
  accounts screen with a Google source and `AlphaGoogleLine` above its card, and a grant link
  with the line above its button, each held to 390 px. A `minWidth: 500` on the note and on the
  line failed all three, and the eight phone cases of the other build passed, which never met
  either.)* *(2026-12-23: a page can fit while a card on it does not. On the second screen of
  *Start a migration* two cards had their tick box over their own edge, by 10 pixels and by 2,
  inside the page's margin, and a third card's stood past its padding. `expectItFitsAPhone` now also
  names every control and line of text that reaches over the edge of the card it is in, on every
  page it is asked about. It found those two and nothing else.)*
- **(b) axe.** `axe-core` becomes a root dev dependency. It is injected with `page.addScriptTag`
  from the installed package and run on the same pages at both widths, with the WCAG 2.0, 2.1 and
  2.2 A and AA tags. A `serious` or `critical` violation fails the case. A violation this plan
  already has a task for is listed with that task's number, and an entry whose violation no longer
  occurs fails too, so the list can only shrink. The review's compile suggests that the wizard's
  step labels will be the first entry, as a contrast violation (T2), and the Mappings icons may
  meet `target-size`. Neither has been run.

  *(2026-12-23: built, with the source evaluated in the page, because the app's own policy refuses
  the script tag. The list is empty: neither guess came true, and the two violations found, both
  on the guides, are fixed. The Status entry of that day says what is read.)*
- **(c) WebKit.** `webkit` from `playwright-core` opens `/login` and a grant link once each, on the
  pull-request leg only. That is GitHub's hosted runner, which installs WebKit with its system
  dependencies there. On a push to `main` the job runs on the self-hosted runner (`ci.yml`:552),
  and the case says it was skipped and why (D3). The browser cache key gains the browser's name.
  Linux WebKit is not iPhone Safari. It catches a bundle that current WebKit will not parse, and
  WebKit's own layout. It does not catch what an older iPhone will not parse, iOS's popup rules or
  an app's embedded browser, which is why T0 and T10 stay.

  *(2026-12-23: built, and the same two pages open as an Android phone too, which is Chromium with
  a Pixel's screen, touch and user agent, not Chrome on a phone. A push now runs on GitHub's arm64
  runner while its switch is off, and opens the iPhone there too; only the self-hosted runner goes
  without.)*
- **Considered, not proposed:** `eslint-plugin-jsx-a11y`. It reads source, not the rendered page,
  and many of its rules would have to be switched off. axe in a browser sees the names and the
  contrast that are actually there.

**Proved by breaking.** Each case is shown to fail once before it counts: T1's focus move removed,
a card's `aria-pressed` removed, and a fixed `width: 500px` added to the wizard. The dependency and
the CI minutes are the maintainer's decision (open question 4).

### T9 — an accessibility statement in Dutch and English

**(a) Before the first invitation: one paragraph in the tester guide (0144 T1).** It is written
after T10 and says only what T10 found. Dutch first:

> Ownpace werkt op telefoon en computer. Voor de Alpha is het geprobeerd op een iPhone (iOS 16.4
> of nieuwer, met Safari) en een Android-telefoon met Chrome. Op een oudere iPhone kan de pagina
> leeg blijven. Met een schermlezer, alleen met een toetsenbord of met sterke vergroting is het nog
> niet volledig nagelopen. Gebruikt u een van die hulpmiddelen, laat het ons weten via [het adres
> uit 0144 T0]; dan kijken we samen of het werkt.

> Ownpace works on phones and computers. For the Alpha it has been tried on an iPhone (iOS 16.4 or
> later, with Safari) and an Android phone with Chrome. On an older iPhone the page may stay blank.
> It has not yet been checked in full with a screen reader, with a keyboard alone or at high
> magnification. If you use one of these, tell us at [the address from 0144 T0], and we will see
> with you whether it works.

**(b) After: the statement.** `site/pages/en/accessibility.md` and
`site/pages/nl/toegankelijkheid.md` are a new page key in `site/build.mjs` (`SOURCE` :859-862,
`META`, `PAGE_KEYS` :428) and in `site/copy.mjs` (`files`, :42 and :192). The footer links them
beside the privacy policy and the terms (:509-519). The statement says:

- the target, as the architecture document puts it: WCAG 2.2 AA (§23). It says "target", not
  "conforms";
- what has been checked, and how: the guards in §1, T8's pages once they run, and T10's phones,
  with their dates;
- what has not: a full audit (0011's, still open), screen readers beyond T10, and the pages that
  are not ours. Those are the identity provider's sign-in and Google's, Microsoft's and Dropbox's
  consent screens;
- the known limitations, one line for each open task here, linked to 0144 T2's list;
- how to report a problem, which is the address from 0144 T0 or the report form (0130), and the
  date of the statement.

**The Act.** Directive (EU) 2019/882 has applied since 28 June 2025, and by the review's account
it is implemented in Dutch law. It exempts microenterprises that provide services. Whether it
applies to the managed service, during a free alpha and once the service is sold, is a question of
fact and law. It goes to 0139's legal pass (D4) as a question, and nothing here answers it.

**Guard:** `site/site.unit.test.ts`. The statement exists in both languages, each links the
other, it names WCAG 2.2 and carries a date, and the footer links it. `test/ui/site.ui.test.ts`'s
390 px list gains the two pages. It fails today, because the page does not exist.

### T10 — the walk on two phones (owner; before the first invitation)

This is 0141 T12's walk, on phones. It becomes `docs/owner-test-runbook.md` *"Stage 9 — the same
walk on two phones"*, after 0141 T12's Stage 8, with an expected outcome for each step. It is
walked on `ownpace-live` (D3), once a release that carries the minimum runs there (0146 T5):

- **The phones.** An iPhone on iOS 16.4 or later, with Safari, and an Android phone with Chrome.
  Both are set to Dutch.
- **The screen readers.** Steps 3 to 5 are walked once with VoiceOver on the iPhone and once with
  TalkBack on the Android phone.

The steps:

1. The Dutch site's *Toegang aanvragen* link (`ctaOrder`, `site/copy.mjs`:209) opens the request
   form in Dutch, and it does not scroll sideways.
2. The identity provider's sign-in page lays out at phone width. If it does not, the finding goes
   to 0135.
3. The menu opens, and the screen reader is on its close button. The menu closes, and the reader
   is back on the menu button (T1).
4. *Connect with Google* opens Google's page, the result arrives, and the tab closes (T5). A
   greyed-out Connect says why (T7 (a)).
5. Each Next starts at the top of the step, and the screen reader says *"Stap 2 van 4: Doel"*
   (T3).
6. A grant link is opened from WhatsApp and from the owner's mail app. The in-app browser half is
   0140 T3's check and is recorded there. On the phone, the grant page, Google's return and the
   ending are all Dutch, and the ending fits the screen (T6, #1137).
7. The view link can be read on the phone and does not scroll sideways.
8. At 200% page zoom in Safari, the wizard's text and buttons can still be reached (WCAG 1.4.4).

**The in-app browsers.** For the grant link and for the sign-in link in the access-granted mail,
the owner records, for each app:

- which browser opened: the system browser, an in-app tab or an embedded view;
- whether Google's page and our ending worked.

The list starts with the apps the first testers say they use. The owner asks them when granting
their request (D2). Each row records pass or fail, the date, the release live runs (the build
stamp at the foot of the menu, or of a page outside it, shows it; 0146 names it), the kind of
phone, the OS version, the browser and the language. It never records an address.

## 4. Order

1. **T0 now**, because it is one press, and it decides how urgent T5 is.
2. **T5 with T7 (a)**, as one PR. **T1** and **T3 (a)** are one PR each. They are independent.
3. **T6**, once 0140's open question 2 is answered: the consent endings in any case, and the grant
   half if grant links are used. T4's Grant and View lines go in with it.
4. **T10**, after 0141 T12's desktop walk, then **T9 (a)**, written from what T10 found, into
   0144 T1's guide.
5. After the first invitation: **T2**, **T3 (b)**, **T4**, **T7 (b)**, then **T8**, which is
   proved against them, and **T9 (b)**, once 0139's pass has answered the Act question.

## Not in this plan

- The *"open it in Safari or Chrome"* line on the grant page and in the consent panel, and the
  first check of a grant link opened from a chat app: 0140 T3.
- The identity provider's sign-in page and its providers: 0135.
- The "read-only" wording on the grant page: 0144 T3. The tester guide and the known-limitations
  page this plan's paragraph and statement live in: 0144 T1 and T2.
- The alpha note and the experimental tag: 0131 T1 and T2.
- The desktop walk and the fixture-backed grant, view and wizard cases: 0141 T12.
- A build name a tester can quote: 0146.
- The in-app guides (`Docs.tsx` serves the English `docs/*-setup.md`), and whether they become
  Dutch and written for customers: W15, now 0148, which the owner answered with Dutch customer
  guides for each source and target (0148 D1, D4).

## Open questions

1. **The minimum.** Is it T0, T1, T3 (a), T5 with T7 (a), T6 (the grant half only if grant links
   are used), T9 (a) and T10, with everything else after? The recommendation is yes. T2 and T4
   matter to a tester who uses a screen reader. If the owner learns that one of the first testers
   does (D2), T2 and T4 move before that tester's invitation. T1 matters to the same testers, and
   to somebody on a keyboard alone; a sighted tester who taps does not meet it. If none of the
   first testers uses a screen reader or a keyboard alone, T1 could move after too, and T10's
   screen-reader passes would then skip step 3.
2. **The grant reader's language (T6).** Adding a language switch to the grant and view pages is
   recommended over carrying the issuer's language in the link. The reader of a grant link is not
   the person who made it, and that person's language says nothing about the reader's. The Dutch
   wording on this page asks people to trust it, so the owner reads it first. (Built as
   recommended on T6's branch, 2026-09-26; the owner's answer is still owed.)
3. **The same-tab fallback (T5).** Park it as proposed, until T0 or T10 finds a browser where
   neither the window nor the link comes back? Or build the server-held result for the owner's
   consent now? Parking is recommended: nothing so far shows the window and the link both failing.
4. **T8's cost.** Adding `axe-core` as a dev dependency, a WebKit download on the pull-request
   leg, and roughly a minute more of `ui-tests`. Is that acceptable, and is it right to keep WebKit
   off the self-hosted runner (D3)? *Answered 2026-12-23: yes.* The owner: *"Automated
   accessibility checks and an iPhone (and android) browser test run (0145 T8): yes, also add
   this."* So all three are accepted, WebKit stays off the self-hosted runner as D3 has it, and an
   Android run is added.
5. **The European Accessibility Act (T9).** Add it to the questions for 0139's legal pass: does it
   apply to the managed service, during the alpha and once the service is sold?
6. **The phones for T10.** Which iPhone and which Android phone does the owner have to hand, and
   which apps do the first testers read their mail and chats in? The list in T10 starts from those
   answers.
