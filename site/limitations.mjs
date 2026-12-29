// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * KNOWN LIMITATIONS: what a person cannot take along, and what is built and
 * not proven yet, on one page (workplan 0144 T2).
 *
 * A COPY, because `site/` imports no workspace package (`build.mjs`'s header).
 * Two lists in the repository decide WHICH entries there are, and
 * `scripts/a-limitation-the-tester-can-read.unit.test.ts` fails when this file
 * and either of them disagree:
 *
 * - the feature matrix's table *The open gaps, in one place*
 *   (`docs/feature-matrix.md`): every row has an answer here;
 * - the app's verdicts on what has met a real account (`SOURCE_PROOFS` in
 *   `packages/shared/src/front-door.ts`): every source it calls experimental is
 *   named on the page, and none it calls proven.
 *
 * The sentences are written by hand, because the matrix is English and written
 * for developers. Dutch first; the English translates it.
 *
 * WHAT AN ENTRY SAYS. `kind` is one of:
 * - `experimental`: a source the app tags *Experimental* that no *Leaving…*
 *   page speaks for. The sources those pages do speak for are not here: the
 *   page draws them from `sources.mjs`, which has a guard of its own.
 *   `proofs` names the verdicts an entry answers for.
 * - `gap`: a row of the matrix, by its opening words (`matrixRow`). One row can
 *   need more than one entry, where it holds limits of more than one data type.
 * - `always`: worth knowing before starting, and true after the Alpha too.
 *   `manifestRow` names the row of the app's own list (`SCOPE_MANIFEST` in
 *   `packages/shared/src/scope-manifest.ts`) that says the same, where one does.
 *   A `gap` names one too, where the app's list says it as well (workplan 0189
 *   T18, small finding c): what stays behind is said in both places.
 * - `alpha`: true during the Alpha only; such an entry is on the page of an
 *   alpha build alone (`ALPHA` in `build.mjs`), and leaves the file in the
 *   change that lifts the limit.
 *
 * AND HOW IT IS ANSWERED, one of four:
 * - in words of its own: `nl` and `en`, a `title` and a `text` each, and
 *   optionally `guide` (a section of one of the app's guides) or `page` (a page
 *   of this site) to read on;
 * - on a *Leaving…* page: `leaving` names the page and its limit, and the title
 *   here is the link's subject;
 * - in the list of experimental sources: `experimental` names the *Leaving…*
 *   page and the data types whose tags say it;
 * - `notForTesters`: no limit to a person taking part, with the reason. The
 *   page does not show it.
 *
 * `newHome: true` marks a gap about a place to go to. The app's tag is on
 * sources only, so the page says these under the tagged list, by name.
 *
 * Words in `<em>` are the app's own, letter for letter; the guard looks each up
 * in the app's strings. NOTHING HERE LINKS THE TESTER GUIDE: a visitor reaches
 * this page from the home page, and no page a visitor reaches links the Alpha's
 * own pages (`UNLISTED` in `build.mjs`). So the `alpha` entries say it whole.
 */
export const LIMITATIONS = [
  // ------------------------------------------------------- experimental --
  {
    id: 'webdav-source',
    kind: 'experimental',
    proofs: ['webdav'],
    tile: '+',
    guide: 'dav#webdav-source',
    nl: { title: 'Bestandsserver (WebDAV)', text: 'Bestanden, bijvoorbeeld uit een Nextcloud die u verlaat.' },
    en: { title: 'File server (WebDAV)', text: 'Files, for example from a Nextcloud you are leaving.' },
  },
  {
    kind: 'experimental',
    proofs: ['soverin', 'cirrux', 'infomaniak'],
    notForTesters:
      'The account table serves both ends, so each has a verdict as a source; no screen offers one as the account a person leaves.',
  },

  // --------------------------------------------- gaps: places to go to --
  {
    id: 'infomaniak',
    kind: 'gap',
    matrixRow: 'Infomaniak against a real account',
    newHome: true,
    guide: 'infomaniak#what-moves',
    nl: {
      title: 'Infomaniak',
      text: 'E-mail, agenda, contacten en taken zijn er nog niet mee geprobeerd. Ownpace vraagt de server om de gasten van uw afspraken niets te sturen. Of Infomaniak zich daaraan houdt, is nog niet gezien.',
    },
    en: {
      title: 'Infomaniak',
      text: 'Email, calendar, contacts and tasks have not been tried with it yet. Ownpace asks the server to send the guests of your events nothing. Whether Infomaniak keeps to that has not been seen yet.',
    },
  },
  {
    id: 'cirrux-mail-tasks',
    kind: 'gap',
    matrixRow: 'Cirrux as a destination for mail and for tasks',
    newHome: true,
    guide: 'cirrux#what-moves',
    nl: { title: 'Cirrux', text: 'E-mail en taken zijn er nog niet mee geprobeerd. Agenda, contacten en bestanden wel.' },
    en: { title: 'Cirrux', text: 'Email and tasks have not been tried with it yet. Calendar, contacts and files have.' },
  },

  // -------------------------------------------- gaps: what stays behind --
  {
    id: 'mail-settings',
    manifestRow: 'Mailbox settings',
    kind: 'gap',
    matrixRow: 'Sieve rules, signatures, OOF, ACLs, invitation state, version history',
    nl: {
      title: 'De instellingen van uw mailbox',
      text: 'Filterregels, handtekeningen, afwezigheidsberichten, tags en kleurcategorieën gaan niet mee, en ook niet wie er verder bij uw mailbox mag. U stelt dat bij uw nieuwe aanbieder opnieuw in.',
    },
    en: {
      title: 'Your mailbox’s settings',
      text: 'Filter rules, signatures, out-of-office replies, tags and colour categories do not come along, and neither does who else may open your mailbox. You set these up again at your new provider.',
    },
  },
  {
    id: 'calendar-settings',
    manifestRow: 'Calendar colours and notifications',
    kind: 'gap',
    matrixRow: 'Sieve rules, signatures, OOF, ACLs, invitation state, version history',
    nl: {
      title: 'De instellingen van uw agenda',
      text: 'Afspraken gaan mee, met hun deelnemers. De kleuren en de standaardmeldingen gaan niet mee. Met wie u een agenda deelt, gaat niet vanzelf mee: de <em>Deel-checklist</em> in de app noemt het, als Ownpace het kon lezen. Ownpace nodigt niemand opnieuw uit.',
    },
    en: {
      title: 'Your calendar’s settings',
      text: 'Events come along, with the people in them. The colours and the default notifications do not. Who you share a calendar with does not come along by itself: the <em>Sharing checklist</em> in the app lists it, where Ownpace could read it. Ownpace invites nobody again.',
    },
  },
  {
    id: 'file-history',
    manifestRow: 'Earlier versions and comments',
    kind: 'gap',
    matrixRow: 'Sieve rules, signatures, OOF, ACLs, invitation state, version history',
    nl: {
      title: 'Eerdere versies en opmerkingen',
      text: 'Een bestand komt aan zoals het nu is. Eerdere versies, opmerkingen en sterren blijven achter.',
    },
    en: {
      title: 'Earlier versions and comments',
      text: 'A file arrives as it is now. Its earlier versions, comments and stars stay behind.',
    },
  },
  {
    id: 'sharing',
    kind: 'gap',
    matrixRow: 'Sharing checklist: live Nextcloud OCS proof',
    nl: {
      title: 'Wat u met anderen deelt',
      text: 'Ownpace deelt niets vanzelf opnieuw. De <em>Deel-checklist</em> in de app noemt wat Ownpace daarvan kon lezen, zoals de bestanden die u in Google Drive deelt en met wie u een agenda deelt. Is uw nieuwe thuis een Nextcloud? Dan kan de app een bestand, een map of een agenda daar na de overstap voor u delen, als u op <em>Delen in het nieuwe account</em> drukt. Een agenda kan alleen gedeeld worden met iemand die daar een account heeft. In onze eigen proef met een Nextcloud werkt dat; bij een aanbieder is het nog niet geprobeerd. Al het andere deelt u zelf opnieuw, ook een link.',
    },
    en: {
      title: 'What you share with others',
      text: 'Ownpace shares nothing again by itself. The <em>Sharing checklist</em> in the app lists what Ownpace could read of it, such as the files you share in Google Drive and who you share a calendar with. Is your new home a Nextcloud? Then the app can share a file, a folder or a calendar there for you after you switch, when you press <em>Share in the new account</em>. A calendar can only be shared with somebody who has an account there. In our own trial with a Nextcloud that works; it has not been tried at a provider yet. Everything else you share again yourself, a link too.',
    },
  },
  {
    id: 'drive-loose-files',
    manifestRow: 'Single files shared with you in Drive',
    kind: 'gap',
    matrixRow: 'Drive loose shared *files*',
    guide: 'google#google-drive',
    nl: {
      title: 'Losse bestanden die iemand in Google Drive met u deelt',
      text: 'Die ziet Ownpace niet. Zet een kopie in uw eigen Drive, dan gaat die mee. Een gedeelde map of een gedeelde drive kan wel, als een migratie op zich: kies bij <em>Welke bestanden</em> voor <em>Alleen één map</em>.',
    },
    en: {
      title: 'Single files somebody shares with you in Google Drive',
      text: 'Ownpace does not see those. Put a copy in your own Drive, and it comes along. A shared folder or a shared drive can be migrated on its own: at <em>Which files</em>, choose <em>Only one folder</em>.',
    },
  },
  {
    // The rest of this row is on Leaving Dropbox (below). These documents the
    // app cannot even name, because Dropbox does not list them (0150 T7).
    id: 'older-paper',
    kind: 'gap',
    matrixRow: 'Dropbox native formats',
    guide: 'dropbox#what-moves',
    nl: {
      title: 'Paper-documenten van een ouder Paper-account',
      text: 'Staan die niet tussen uw Dropbox-bestanden? Dan ziet Ownpace ze niet, en de app kan ze dus ook niet noemen. Exporteer ze zelf vanuit Dropbox.',
    },
    en: {
      title: 'Paper docs of an older Paper account',
      text: 'Are they not among your Dropbox files? Then Ownpace does not see them, so the app cannot name them either. Export them from Dropbox yourself.',
    },
  },
  {
    id: 'jmap-calendar',
    kind: 'gap',
    matrixRow: 'JMAP calendar target',
    guide: 'jmap#what-moves',
    nl: {
      title: 'Agenda en taken naar een JMAP-server',
      text: 'E-mail, contacten en bestanden kunnen daarheen; agenda en taken niet, want een afspraak die zich herhaalt zou er als losse afspraken aankomen. Biedt uw aanbieder ook CalDAV? Gebruik dat dan voor agenda en taken.',
    },
    en: {
      title: 'Calendar and tasks to a JMAP server',
      text: 'Email, contacts and files can go there; calendar and tasks cannot, because an event that repeats would arrive as loose events. Does your provider offer CalDAV too? Then use that for calendar and tasks.',
    },
  },
  {
    id: 'cirrux-removal',
    kind: 'gap',
    matrixRow: "Cirrux's calendar server and `SCHEDULE-AGENT=CLIENT` at a removal",
    nl: {
      title: 'Een afspraak met gasten verwijderen bij Cirrux',
      text: 'In onze proef mailde Cirrux de gasten niet toen afspraken werden gekopieerd of gewijzigd. Of Cirrux hun een afzegging stuurt als u de kopie laat verwijderen, op <em>Verwijderingen</em>, is nog niet geprobeerd.',
    },
    en: {
      title: 'Removing an event with guests at Cirrux',
      text: 'In our trial, Cirrux did not mail the guests when events were copied or changed. Whether Cirrux sends them a cancellation when you have the copy removed, on <em>Deletions</em>, has not been tried yet.',
    },
  },

  // ---------------------------------------- gaps: said on a Leaving… page --
  {
    kind: 'gap',
    matrixRow: 'Google-native file export',
    leaving: { page: 'google', limit: 'googleNative' },
    nl: { title: 'Google Documenten, Spreadsheets en Presentaties' },
    en: { title: 'Google Docs, Sheets and Slides' },
  },
  {
    kind: 'gap',
    matrixRow: 'A shared mailbox (Pattern S)',
    proofs: ['sharedMailbox'],
    leaving: { page: 'microsoft', limit: 'otherMailboxes' },
    nl: { title: 'De postvakken van anderen in Microsoft 365' },
    en: { title: 'Other people’s mailboxes in Microsoft 365' },
  },
  {
    kind: 'gap',
    matrixRow: 'iCloud Drive as a live source',
    leaving: { page: 'apple', limit: 'icloudDrive' },
    nl: { title: 'iCloud Drive' },
    en: { title: 'iCloud Drive' },
  },
  {
    kind: 'gap',
    matrixRow: 'Dropbox native formats',
    leaving: { page: 'dropbox', limit: 'paper' },
    nl: { title: 'Dropbox Paper' },
    en: { title: 'Dropbox Paper' },
  },

  // ----------------------------- gaps: said by the list of tagged sources --
  {
    kind: 'gap',
    matrixRow: 'M365 calendar / contacts / OneDrive / To Do',
    experimental: { page: 'microsoft', types: ['calendar', 'contact', 'file', 'task'] },
  },
  { kind: 'gap', matrixRow: 'Microsoft To Do as a task source', experimental: { page: 'microsoft', types: ['task'] } },
  { kind: 'gap', matrixRow: 'Google Tasks as a task source', experimental: { page: 'google', types: ['task'] } },
  {
    kind: 'gap',
    matrixRow: 'Apple (iCloud) against a real Apple Account',
    experimental: { page: 'apple', types: ['email', 'calendar', 'contact', 'task'] },
  },
  { kind: 'gap', matrixRow: 'Dropbox against a real account', experimental: { page: 'dropbox', types: ['file'] } },
  { kind: 'gap', matrixRow: 'Box against a real account', experimental: { page: 'box', types: ['file'] } },

  // ------------------------------------- gaps: no limit to a person taking part --
  {
    kind: 'gap',
    matrixRow: 'Gmail / Google Calendar / Google Contacts against a SECOND real Google account',
    notForTesters:
      'A proof still to be made and not a limit: nothing is known to work differently for another account, and a refusal by Google is shown with its reason.',
  },
  {
    kind: 'gap',
    matrixRow: 'Cirrux Drive refusing a replace',
    notForTesters:
      'Built against a stand-in: the copy is left alone and named if Cirrux ever answers so, and nothing a person does in its own app brings it about.',
  },
  {
    kind: 'gap',
    matrixRow: 'Whole-tenant Google migration',
    proofs: ['wholeDomain'],
    notForTesters: 'For an administrator of a company’s Google Workspace; the Alpha is for private persons.',
  },
  {
    kind: 'gap',
    matrixRow: 'Drive incremental delta',
    notForTesters: 'Each pass lists every folder, which costs time and copies nothing twice.',
  },
  {
    kind: 'gap',
    matrixRow: 'Per-domain throttle limiters',
    notForTesters: 'How fast a migration may ask a provider is one limit per migration; only its speed is affected.',
  },

  // ------------------------------------------------- good to know, always --
  {
    id: 'gmail-daily',
    kind: 'always',
    leaving: { page: 'google', limit: 'gmailDaily' },
    nl: { title: 'Een grote Gmail-mailbox', text: 'Die kost dagen: Google laat per dag maar een deel lezen.' },
    en: { title: 'A large Gmail mailbox', text: 'It takes days: Google lets only a part be read each day.' },
  },
  {
    id: 'gmail-labels',
    kind: 'always',
    guide: 'google#what-moves',
    nl: {
      title: 'Labels in Gmail',
      text: 'Elk label wordt een map. Een e-mail met meer labels komt één keer aan, in één van die mappen.',
    },
    en: {
      title: 'Labels in Gmail',
      text: 'Each label becomes a folder. An email with more than one label arrives once, in one of those folders.',
    },
  },
  {
    id: 'trash-and-spam',
    kind: 'always',
    manifestRow: 'Trash and Spam',
    nl: {
      title: 'Prullenbak en spam',
      text: 'E-mail in de prullenbak en in spam wordt niet gekopieerd. Verplaats een bericht dat u wilt houden eerst naar een andere map.',
    },
    en: {
      title: 'Trash and spam',
      text: 'Mail in Trash and Spam is not copied. Move a message you want to keep to another folder first.',
    },
  },
  {
    id: 'shared-calendars',
    kind: 'always',
    manifestRow: 'Shared calendars',
    nl: {
      title: 'Een agenda die iemand met u deelt',
      text: 'Die komt niet vanzelf mee: migreert de eigenaar ook, dan gaat de agenda mee met diens eigen migratie. Voordat u begint, toont de app zulke agenda\'s onder <em>Agenda\'s die met dit account gedeeld zijn</em>. Vink er een aan om die toch te kopiëren, als losse kopie waar latere wijzigingen van de eigenaar niet in komen. Staat een gedeelde agenda niet in die lijst? Dan wordt die gekopieerd: niet elke aanbieder vertelt ons van wie een agenda is.',
    },
    en: {
      title: 'A calendar somebody shares with you',
      text: 'It does not come along by itself: if its owner migrates too, it goes along with their own migration. Before you start, the app lists such calendars under <em>Calendars shared with this account</em>. Tick one to copy it anyway, as a separate copy that its owner’s later changes do not reach. Is a shared calendar not on that list? Then it is copied: not every provider tells us whose a calendar is.',
    },
  },
  {
    id: 'largest-file',
    kind: 'always',
    nl: {
      title: 'Heel grote bestanden',
      text: 'Een bestand dat te groot is, of waarvan het kopiëren langer dan een uur duurt, wordt niet gekopieerd. U vindt het bij <em>Mislukkingen</em> en kopieert het met de hand. Hoe groot een bestand mag zijn, en hoeveel migraties u tegelijk kunt hebben, leest u voordat u begint, bij <em>Controleren, dan starten</em>.',
    },
    en: {
      title: 'Very large files',
      text: 'A file that is too large, or one that takes longer than an hour to copy, is not copied. You find it under <em>Failures</em>, and copy it by hand. How large a file may be, and how many migrations you can have at once, is on the last screen before you start, <em>Check, then start</em>.',
    },
  },
  {
    id: 'target-not-empty',
    kind: 'always',
    nl: {
      title: 'Een nieuw thuis dat niet leeg is',
      text: 'Staat daar al iets dat ook in uw oude account staat? Dan laat Ownpace dat met rust, en neemt het latere wijzigingen daarin niet mee. Een e-mail die daar al in een andere map staat, kan dubbel binnenkomen. Een leeg account is het makkelijkst.',
    },
    en: {
      title: 'A new home that is not empty',
      text: 'Is something already there that is also in your old account? Then Ownpace leaves it alone, and does not carry over later changes to it. An email that is already there in another folder may arrive twice. An empty account is the easiest.',
    },
  },
  {
    id: 'same-name',
    manifestRow: 'Two files with the same name in one folder',
    kind: 'always',
    guide: 'google#drive-not-yet',
    nl: {
      title: 'Twee bestanden met dezelfde naam in één map',
      text: 'Google Drive laat dat toe, maar ze kunnen niet allebei mee. Geef er in uw oude account een van een andere naam.',
    },
    en: {
      title: 'Two files with the same name in one folder',
      text: 'Google Drive allows that, but they cannot both come along. Rename one of them in your old account.',
    },
  },
  {
    id: 'dropbox-team-folders',
    manifestRow: 'Team folders in a business Dropbox',
    kind: 'always',
    nl: {
      title: 'Teammappen in een zakelijke Dropbox',
      text: 'Ownpace is niet gemaakt om die te lezen, en het is niet geprobeerd. Zet eerst een kopie van wat u nodig hebt in uw eigen map.',
    },
    en: {
      title: 'Team folders in a business Dropbox',
      text: 'Ownpace was not built to read those, and it has not been tried. First put a copy of what you need in your own folder.',
    },
  },
  {
    id: 'broader-permission',
    kind: 'always',
    page: 'how',
    nl: {
      title: 'Een toestemming die ruimer is dan nodig',
      text: 'Bij sommige accounts staat de toestemming die u geeft ook wijzigingen toe. Ownpace leest alleen.',
    },
    en: {
      title: 'A permission that is broader than needed',
      text: 'For some accounts, the permission you give also allows changes. Ownpace only reads.',
    },
  },
  {
    id: 'ending',
    kind: 'always',
    nl: {
      title: 'Beëindigen, na uw overstap',
      text: 'Vanaf dan wordt wat nieuw of gewijzigd is in uw oude account niet meer gekopieerd. U kunt dat niet ongedaan maken. U kunt later nog wel kiezen om te blijven kopiëren. Dan komen alleen nieuwe items mee.',
    },
    en: {
      title: 'Ending a migration, after you switch',
      text: 'From then on, what is new or changed in your old account is no longer copied. You cannot undo that. You can still choose later to keep copying. Then only new items come along.',
    },
  },

  // ----------------------------------------- good to know, in the Alpha --
  {
    id: 'no-backups',
    kind: 'alpha',
    nl: {
      title: 'Geen back-ups',
      text: 'Gaan de gegevens van de dienst verloren? Dan koppelt u uw accounts opnieuw en zet u uw migraties opnieuw op. Wat al in uw nieuwe thuis staat, blijft daar.',
    },
    en: {
      title: 'No backups',
      text: 'If the service’s records are lost, you connect your accounts again and set up your migrations again. What is already in your new home stays there.',
    },
  },
  {
    id: 'google-asks-first',
    kind: 'alpha',
    nl: {
      title: 'Een Google-account koppelen',
      text: 'Google laat alleen adressen toe die wij vooraf op een lijst zetten. Mail ons dus eerst elk Google-adres dat u wilt koppelen, en wacht op ons antwoord.',
    },
    en: {
      title: 'Connecting a Google account',
      text: 'Google only lets in addresses that we put on a list beforehand. So first mail us every Google address you want to connect, and wait for our answer.',
    },
  },
  {
    id: 'google-asks-again',
    kind: 'alpha',
    nl: {
      title: 'Google vraagt het opnieuw',
      text: 'Een koppeling met Google stopt na ongeveer zeven dagen. U krijgt dan een e-mail. Kies in de app <em>Opnieuw verbinden</em>, en de migratie gaat verder waar ze stopte. Er gaat niets verloren.',
    },
    en: {
      title: 'Google asks again',
      text: 'A connection with Google stops after about seven days. You then get an email. Choose <em>Reconnect</em> in the app, and the migration carries on where it stopped. Nothing is lost.',
    },
  },
  {
    id: 'links-in-a-browser',
    kind: 'alpha',
    nl: {
      title: 'Links in een chat- of mailapp',
      text: 'Open een link van ons in een browser, zoals Firefox, Safari of Chrome. Opent hij toch in zo’n app? Kies daar dan ‘Openen in browser’.',
    },
    en: {
      title: 'Links in a chat or mail app',
      text: 'Open a link from us in a browser, such as Firefox, Safari or Chrome. If it opens in such an app anyway, choose ‘Open in browser’ there.',
    },
  },
];

/** What a build shows: every entry with words, less the Alpha's own where the build is not for it. */
export const limitationsFor = ({ alpha }) =>
  LIMITATIONS.filter((l) => l.nl !== undefined && (l.kind !== 'alpha' || alpha));
