// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Per-locale copy for the parts of the site that are STRUCTURE rather than
 * prose — navigation, the footer, and the landing page's cards.
 *
 * Long prose lives in `site/pages/<locale>/*.md` and `site/legal/`, because a
 * paragraph is easier to translate and review as a document than as a string
 * in an object. This file holds the bits that have a shape.
 *
 * ADR-0013 makes the end-user surface bilingual EN+NL, and the public site is
 * the most end-user surface there is: it is where somebody who has never heard
 * of this lands. `site/site.unit.test.ts` fails if a key exists in one locale
 * and not the other — a half-translated page is worse than an untranslated
 * one, because the reader cannot tell which half they are missing.
 *
 * The prose boundary from ADR-0013 applies here too: **translate the frame,
 * never the finding.** Nothing on this site quotes a server refusal, so the
 * rule costs nothing today.
 */

export const LOCALES = ['en', 'nl'];
export const DEFAULT_LOCALE = 'en';

/** Where each locale's pages are served from. English is at the root. */
export const localeRoot = (locale) => (locale === DEFAULT_LOCALE ? '' : `/${locale}`);

export const COPY = {
  en: {
    htmlLang: 'en',
    langName: 'English',
    otherLangName: 'Nederlands',
    nav: {
      home: 'Home',
      how: 'How it works',
      pricing: 'Pricing',
      privacy: 'Privacy',
      terms: 'Terms',
      accessibility: 'Accessibility',
      about: 'About Ownpace',
      signIn: 'Sign in',
    },
    // The header's name for screen readers, and the button that opens it on a
    // phone (workplan 0152 T2).
    navName: 'Main',
    menu: 'Menu',
    files: { home: 'index.html', how: 'how-it-works.html', pricing: 'pricing.html', privacy: 'privacy.html', terms: 'terms.html', alpha: 'alpha.html', guide: 'alpha-guide.html', gift: 'gift.html', about: 'about.html', accessibility: 'accessibility.html', limitations: 'known-limitations.html', 'leaving-google': 'leaving-google.html', 'leaving-microsoft': 'leaving-microsoft-365.html', 'leaving-apple': 'leaving-icloud.html', 'leaving-dropbox': 'leaving-dropbox.html', 'leaving-box': 'leaving-box.html', 'leaving-mail': 'leaving-another-mail-provider.html' },
    skip: 'Skip to content',
    // The Alpha, said to a visitor who was not invited (workplan 0152 T1 (a);
    // the owner, 2026-10-05: "Do suggestions for non alpha viewers"): one line
    // under the header of every page while the build is for the Alpha, then
    // `ctaOrder` as its link. The app's own words, `alpha.visitor.line` and
    // `alpha.nothingCharged`, copied because the site imports nothing;
    // `scripts/the-alpha-said-to-a-visitor.unit.test.ts` holds them equal.
    // The app's welcome is not said here: it is written for the people invited.
    alphaVisitor: {
      line: 'Ownpace is in its Alpha, by invitation.',
      nothingCharged: 'Nothing is charged during the Alpha.',
    },
    footerTag: 'move your own data, at your own pace.',
    // Each claim links what holds it (workplan 0152 T8): proof.mjs names the files.
    footerOss: (p) =>
      `<a href="${p.repository}">Open source</a> under the Apache License 2.0. <a href="${p.selfHost}">Run it yourself</a>, or let us run it.`,
    footerStatus: 'Status',
    // The mark is registered (ADR-0040, 2026-12-23); the owner: "leave out the Benelux mention".
    footerMark: 'Ownpace® is a registered trademark of Archico B.V.',
    // A 404 on a site about moving data should reassure before it jokes: the
    // first thing a visitor wonders is whether something of theirs went
    // missing. It did not — nothing here is their data.
    notFound: {
      title: 'Page not found',
      // The number is not decoration: a visitor who has been redirected, or
      // served the wrong page, cannot tell a real 404 from a site that simply
      // lost its way. Saying it removes the doubt.
      heading: '404 \u2014 Nothing here. Not even a copy!',
      lede:
        'We move data at your own pace, but this page never made the trip. It may have been renamed, or it may never have existed \u2014 either way, nothing of yours was lost.',
      back: 'Back to the home page',
      status: 'Checking whether something is broken?',
    },
    heroTitle: 'Move off Google or Microsoft. At your own pace.',
    heroLede:
      'Ownpace copies your mail, contacts, calendar, tasks and files to a European provider you choose. After that it keeps the copy up to date until <em>you</em> decide to switch over. You can take weeks over it and do one thing at a time. Your old account stays as it is for as long as you keep it.',
    ctaOrder: 'Request access',
    ctaPricing: 'See what it costs',
    ctaAllTiers: 'All four plans, in full',
    // The first tier is free (ADR-0014, 2026-09-24): "From €0" would read as a
    // price that could be billed, so the line says what free covers instead,
    // and whom: plans are counted in people (the owner, 2026-12-06).
    heroFree: (name, data, paths, people) =>
      `${name}: for ${people === 1 ? 'one person' : `${people} people`}, ${paths} migrations at the same time and up to ${data}, at one pass a day. Every price is on the pricing page. You need no quote and no sales call.`,
    // The hero's picture (workplan 0152 T3 (a)): hero.mjs draws it, and these
    // are its words; the data types in it are dataTypes', as the app names them.
    hero: {
      title: 'Your data moves from your old account to your new home',
      desc: 'Email, calendar, contacts, tasks, files and photos go from the old account through Ownpace to the new home. Ownpace copies them, then keeps them in step until you switch.',
      old: 'Your old account',
      new: 'Your new home',
      copies: 'copies',
      keeps: ['then keeps in step,', 'until you switch'],
    },
    // Three facts under the hero (T3 (a)). None says "read-only": that word is
    // 0144 T3's to keep within what the scopes allow. The first is a claim, and
    // links the guard that holds it (T8, proof.mjs): from its body, saying it
    // is code, never from its title (the owner, 2026-10-18).
    facts: [
      [
        'Nothing is deleted at the source.',
        (p) => `Your old account stays whole: it is your way back. <a href="${p.readsOnly}">The test that checks this</a> (code, on GitHub).`,
      ],
      ['Kept in step until you switch.', 'New mail and changed files keep arriving.'],
      ['A list of what arrived, item by item.', 'And what could not come, with the reason.'],
    ],
    // How it works on the home page: its page's five steps (three until
    // 2026-11-19, which read as another list than the page's five). Each is
    // its step's heading on the page, or the heading's words before its dash,
    // under the picture the heading carries (steps.mjs), and links to that
    // step (`anchor`, the headings' ids). The lede is the page's first
    // sentence. scripts/the-hero-is-the-drawing.unit.test.ts holds the home
    // page and the page in step.
    strip: {
      lede: 'Five steps, and you decide when each one happens.',
      anchor: 'step',
      steps: [
        ['See what it costs, before you connect anything', 'Every price is published, counted in people. No account needed.'],
        ['Connect your old account and your new home', 'Your new home is an account at a European provider you choose. Ownpace changes nothing in the old one.'],
        ['We copy, and then we keep copying', 'Every change arrives in your new home, until you switch.'],
        ['Check everything at your own pace', 'Both accounts keep working. What could not come is clearly reported, with the reason.'],
        ['Switch when you are ready', 'No deadline. Your old account stays as it is.'],
      ],
      more: 'The whole of How it works',
    },
    // The app itself, after How it works (workplan 0152 T3, "app screen
    // later"): a person's page, photographed by
    // scripts/shoot-the-app-screen.mjs. The names in `alt` are the picture's
    // own, and scripts/the-home-page-shows-the-app.unit.test.ts holds them so.
    appScreen: {
      title: 'What you see in the app',
      lede: 'One page for each person you migrate for: every account they are leaving, each kind of data, how far it has come and when Ownpace last copied it.',
      alt: 'The app’s page for Anna Jansen: three migrations, from Gmail, Google and Dropbox to Soverin and Nextcloud. Email and contacts are kept in step; the calendar and the files are being copied.',
      caption: 'A real screen of the app, with an example person.',
    },
    // Migrating for a family member (workplan 0176 D17 (b); the owner,
    // 2026-11-26): who does what, after the app's page for a person. It says
    // only what a person's two pages do once step A is merged: not one link
    // (step C), not the member by name (step B), and it shows no screen. What
    // the family member does is said with their pages' own word, copying.
    // site.unit.test.ts holds all of it.
    forFamily: {
      title: 'Migrating for a family member',
      lede: 'Is one of the people you migrate for a family member? You arrange it. They give permission themselves, and they can stop it themselves.',
      cards: [
        ['You tell them first',
         'Call, or say it when you see each other: a link is coming from you, and what it is for. The page they open asks whether you did.'],
        ['You send the link',
         'In the app you make a link for that person. Send it yourself, the way you always reach them. We never send it.'],
        ['They give permission themselves',
         'They sign in themselves, or type their own password, on their own page. You do not ask for it, and you never see it. You can be there while they do it: on the phone, or at the table.'],
        ['They can follow it, and stop it',
         'After that, the same link is their own page. It shows how far the copying is, and nothing from their account. They can also stop the copying there.'],
      ],
    },
    // Where to (workplan 0152 T4): what the app moves data into, from the
    // guarded copy in destinations.mjs. The data types are named as the app
    // names them (its 'domain.*' strings), and a guard holds them equal.
    whereTitle: 'Where to',
    whereLede:
      'Your new home is an account you open with a European provider, paid to them. Ownpace moves your data into it and keeps it in step.',
    // A destination that is somebody else's own account (workplan 0174, alpha.21).
    whereByLink:
      'Is the new home somebody else’s own account, such as a family member’s Soverin or Nextcloud? They connect it themselves with your link: they type its password on their own page, and it never passes through you.',
    destinations: {
      soverin: { name: 'Soverin', sub: '' },
      nextcloud: { name: 'Nextcloud', sub: '' },
      cirrux: { name: 'Cirrux', sub: '' },
      infomaniak: { name: 'Infomaniak', sub: '' },
      jmap: { name: 'A JMAP server', sub: 'such as Stalwart, if you or your provider runs one' },
      protocols: { name: 'Any other provider', sub: 'that uses the usual open standards, named beside each kind of data' },
    },
    dataTypes: { email: 'Email', calendar: 'Calendar', contact: 'Contacts', file: 'Files', task: 'Tasks' },
    // Leaving… (workplan 0152 T5): a page per provider a person leaves. What
    // each row may say is sources.mjs's, held to the app by
    // scripts/leaving-pages-say-what-the-app-says.unit.test.ts; these are only
    // the words.
    leaving: {
      menu: 'Leaving…',
      names: {
        google: 'Google',
        microsoft: 'Microsoft 365',
        apple: 'Apple iCloud',
        dropbox: 'Dropbox',
        box: 'Box',
        mail: 'Another mail provider',
      },
      title: { mail: 'Leaving another mail provider' },
      titleOf: (name) => `Leaving ${name}`,
      lede: { mail: 'What Ownpace moves from a mail provider that has no page of its own here, and what you do yourself.' },
      ledeOf: (name) => `What Ownpace moves from ${name}, the limits that come with it, and what you do yourself.`,
      photos: 'Photos',
      whatMoves: 'What moves',
      verdict: { moves: 'Moves', limit: 'Moves, with a limit', no: 'Does not move' },
      goesTo: 'Goes to',
      destShort: { soverin: 'Soverin', nextcloud: 'Nextcloud', cirrux: 'Cirrux', infomaniak: 'Infomaniak', jmap: 'a JMAP server' },
      anyProvider: (protocol) => `any ${protocol} provider`,
      or: 'or',
      experimental: 'Experimental',
      experimentalWhy: 'Built, but not yet used with a real account of this kind. Keep your old account and check what arrives.',
      staysBehind: 'Stays behind:',
      staysBehindItems: {
        'Trash and Spam': 'mail in Trash and Spam (move a message to another folder and it comes along)',
        // What *Known limitations* names, and the app's list with it (workplan 0189 T18, c).
        'Mailbox settings': 'your mailbox’s filter rules, signatures and out-of-office replies',
        'Calendar colours and notifications': 'your calendar’s colours and default notifications',
        'Earlier versions and comments': 'a file’s earlier versions, comments and stars',
        'Google Keep': 'Google Keep',
        'Google Sites, Forms': 'Google Sites and Forms',
        'Single files shared with you in Drive':
          'single files somebody shares with you in Google Drive (put a copy in your own Drive first)',
        'Two files with the same name in one folder':
          'one of two files with the same name in one folder (rename one of them first)',
        'Team folders in a business Dropbox':
          'team folders in a business Dropbox (put a copy of what you need in your own folder first)',
        'SharePoint and Teams files': 'files in SharePoint sites and Teams, by a detour (copy them into OneDrive first)',
        'SharePoint extras': 'SharePoint’s version history, permissions, metadata, lists and pages',
        'Online archive': 'the online archive, by a detour (move its folders into the mailbox first)',
        'Teams chat & calls': 'Teams chats and calls',
        Planner: 'Planner',
        'Power Automate': 'Power Automate',
        InfoPath: 'InfoPath',
        OneNote: 'OneNote, unless set up separately',
        'Retention holds': 'retention holds',
        'Other O365 apps': 'the other Office 365 apps',
      },
      limitsTitle: 'Limits you should know',
      // The app's guides open without an account (0152; the owner,
      // 2026-10-04: "Guide links on the Leaving pages: yes, make public"), so
      // the link says only where it goes. It points at the site's own help
      // section once there is one (0152 T5 (d), 0151).
      guideLink: 'In the guide',
      limits: {
        gmailDaily: (gb) =>
          `Google lets a Gmail mailbox be read at up to ${gb} GB a day, so a large mailbox takes days. Ownpace keeps copying until all of it is in, and your old account works as usual meanwhile.`,
        googleNative:
          'Google Docs, Sheets, Slides and Drawings have no file to copy. They arrive in the format you choose: OpenDocument, Microsoft Office or PDF. Forms, Sites and My Maps have no export at all.',
        takeout:
          'Google lets no app read a whole photo library. Photos come only through a Google Takeout export, which you ask Google for and put in your new home’s files.',
        otherMailboxes:
          '<em>Connect with Microsoft</em> reads the mailbox of the person who signs in. To move other people’s mailboxes as an administrator, your organisation registers an app of its own. A shared mailbox needs one too, and no real shared mailbox has been copied that way yet.',
        reminders:
          'Most reminders cannot be read: since iOS 13 and macOS Catalina, Apple keeps an upgraded list where only its own apps can read it. A list that was never upgraded arrives as tasks, so your new home must keep task lists, as Soverin and Nextcloud do. A CalDAV server that keeps only calendars refuses them, task by task.',
        icloudDrive:
          'Apple offers no way into iCloud Drive for anyone outside Apple, so its files cannot be read from the account. They come through Apple’s own export, which you ask Apple for and put in your new home’s files. Turn Advanced Data Protection off first, or Apple leaves them out.',
        appleExport:
          'Ownpace cannot reach iCloud Photos from the account either. They come through Apple’s own export too, in the same request.',
        paper:
          'Dropbox Paper docs have no file to copy. They arrive exported, as Markdown or HTML, whichever you choose. Sharing, file requests and version history stay behind.',
        boxTrash:
          'Ownpace reads your Box trash to tell a file you deleted from one that only went missing. If your organisation turned the trash off, deletions are only listed for you to do by hand. Sharing, collaborations, comments, tasks, version history and web links stay behind.',
        ownAddresses:
          'A mail provider keeps your calendars and contacts apart from your mail, at addresses of their own (CalDAV and CardDAV). Ownpace reads them there, where your provider offers that: ask it for those addresses. You add each as an account beside your mail.',
      },
      stepsTitle: 'What you will do',
      stepKind: {
        button: 'A button',
        password: 'A password',
        app: 'An app of your own',
        export: 'An export you ask for',
      },
      steps: {
        google:
          'Sign in with Google and allow Ownpace to read your calendars, contacts and tasks. For calendars and contacts, Google describes a broader permission than Ownpace uses; Ownpace only reads.',
        gmail:
          'Sign in with Google again for your mail, which Google asks about on its own. For mail too, Google describes a broader permission than Ownpace uses. On a personal account an app password can stand in, though Google advises against it.',
        'google-drive': 'And once more for your Drive, which Google lets Ownpace read and never change.',
        // Where the stack declared Google's restricted scopes, one sign-in
        // covers all five (`GOOGLE_ONE_CONSENT` in sources.mjs; the owner, 2026-10-18).
        googleAll:
          'Sign in with Google once and allow Ownpace to read what you tick: mail, calendars, contacts, Drive and tasks. For mail, calendars and contacts, Google describes a broader permission than Ownpace uses; Ownpace only reads. On a personal account an app password can stand in for mail, though Google advises against it.',
        archive:
          'For photos, ask Google for a Takeout export of Google Photos, and put it in a folder called Takeout at the top of your new home’s files.',
        appleArchive:
          'For iCloud Drive and photos, ask Apple for a copy of your data at privacy.apple.com, and put its parts, unopened, in the folder Ownpace names in your new home’s files.',
        microsoft:
          'Sign in with Microsoft and allow Ownpace to read what you tick: mail, calendars, contacts, OneDrive and To Do.',
        graph: 'Are you an administrator moving other people’s mailboxes? Then, instead of the button, your organisation registers an app of its own in Microsoft Entra, once.',
        apple:
          'Create an app-specific password in your Apple Account, and enter it with your Apple Account’s address. Apple offers no sign-in button for this.',
        dropbox: 'Sign in with Dropbox and allow Ownpace to read your files.',
        box: 'Someone creates an app in Box’s developer console, a Box administrator authorises it once, and you enter its client id and secret with the numeric id of the account you leave.',
        imap: 'Enter your mail server’s address and your password, or an app password if your provider uses those.',
        caldav: 'For your calendars, enter the CalDAV address your provider gives you, with your user name and that password.',
        carddav: 'For your contacts, do the same with its CardDAV address.',
      },
      // Below the steps, on every page a grant link can serve (workplan 0174, alpha.21).
      byLink:
        'Moving somebody else’s account? Send them a link instead of asking for their password: they sign in, or type their own password, on their own page, and it never passes through you.',
      costTitle: 'A typical cost',
      // One person is the plan for one person (the owner, 2026-12-06), whatever
      // they move, up to its data.
      costFree: (what, tier, data) => `One person moving their ${what}: ${tier}, up to ${data}, nothing a month and no invoice.`,
      and: 'and',
      nextTitle: 'The next step',
    },
    // Known limitations (workplan 0144 T2): the frame of the page. Its entries
    // are limitations.mjs's, in both languages, and the sources with a tag are
    // drawn from sources.mjs in the words of `leaving` above.
    limitations: {
      title: 'Known limitations',
      lede: 'What Ownpace does not bring along, and what has not been proven with a real account yet. So you know before you start.',
      tagIsOn: (tag) => `In the app, the tag ${tag} is on:`,
      viaExport: (types) => `Through an export, ${types} too.`,
      newHomeTitle: 'At your new home',
      newHomeLede: 'The tag is about the account you leave. At two of the providers you can go to, not everything has been tried with a real account yet either:',
      cannotTitle: 'What cannot come along (yet)',
      elsewhere: 'Explained on the page about the provider:',
      elsewhereMore: 'Each of those pages also says what else stays behind.',
      goodTitle: 'Good to know',
      alphaTitle: 'During the Alpha',
      missingTitle: 'Is something missing here?',
      missing: (mail) => `Did you run into something this page does not say? Mail us at ${mail}.`,
      // The claim of the home page's card, with what holds it (workplan 0152 T8, proof.mjs).
      listed: (p) =>
        `For your own migration, the app says what does not come along before you start, and item by item after that. <a href="${p.cannotMove}">The list the app uses for that</a> (code, on GitHub).`,
    },
    diffTitle: 'What makes this different',
    diff: [
      ['It keeps copying until you switch',
       'Most migration tools copy once and hand you the result. Ownpace goes on copying. Every change in your old account arrives in the new one, for as long as you want.'],
      ['Nothing is deleted at the source',
       (p) => `Ever. Your old account is your fallback, and Ownpace leaves it as it is: <a href="${p.readsOnly}">the software has no code that changes or deletes anything at a source</a>. Some permissions allow more than Ownpace uses; How it works says which.`],
      ['European, all the way down',
       // Where it runs is the stack's OWNPACE_COUNTRY, in this language (`site/country.mjs`,
       // workplan 0176 D16 (a)); a stack that sets none names none.
       (p, where) => `Migrating off US cloud through a US service defeats the point. ${where ? `Ownpace runs in ${where.name}${where.eu ? ', in the EU' : ''}, and the software is` : 'The software is'} <a href="${p.repository}">open source</a>, so you can check that rather than trust it.`],
      ['Or run it yourself',
       'The whole thing is free, open-source software (Apache-2.0). Run it on your own machine and we never see your data, receive no usage data, and have nothing to be trusted with.'],
    ],
    // About Ownpace (the owner, 2026-12-30): the page's text is in
    // pages/en/about.md; these are its two cards, the "or" of the providers it
    // asks for people with, and the home page's line that leads to it.
    about: {
      or: 'or',
      maker: 'Rob Berentsen',
      fromHome: (p) => `Who makes this, and why? <a href="${p.about}">About Ownpace</a>`,
      twoWays: (alpha) => [
        ['Run it yourself',
         (p) => `On a mini PC, a Raspberry Pi, a Windows laptop, whatever you have to spare. It costs nothing, but you look after the updates and the backups yourself. <a href="${p.selfHost}">How to set it up</a>`],
        ['We run it for you',
         (p) => `You install nothing. ${alpha ? 'During the Alpha it costs nothing. After that it is still free' : 'It is free'}, unless your use is somewhat higher. <a href="${p.pricing}">The prices</a>`],
      ],
    },
    wontTitle: 'What it will not do',
    wont: [
      ['It does not sync backwards',
       'Data flows old → new. Ownpace never writes to your old account, which is what keeps it a safe place to fall back to.'],
      ['It cannot move everything perfectly',
       (p) => `Providers differ, and not everything can come along. <a href="${p.limitations}">Whatever cannot be moved</a> is listed for you, with the reason.`],
      ['It is not a backup service',
       'Once you switch, the migration is finished. Keeping a copy in step afterwards is a new migration you set up, and it is priced as one.'],
    ],
    costTitle: 'What it costs',
    // Plans are counted in people (the owner, 2026-12-06).
    costLede:
      'Plans are counted in people: one person, two people, a family of up to five, or up to ten. Each person counts for a number of migrations <strong>at the same time</strong>, and the data you have moved in total counts too. Finishing a migration lowers your bill by itself.',
    costPick: (name, monthly, annual, paths, data, people) =>
      `<strong>${name}</strong>, for ${people === 2 ? 'two' : people} people moving everything at full pace: ${monthly} a month, or ${annual} for a year, for ${paths} migrations at once and ${data}. There is no setup fee.`,
    tierMonth: 'a month',
    // How you pay (workplan 0152 T6 (e), D3, D10): the switch and each card's two answers.
    payLabel: 'How you pay',
    payYear: 'Yearly',
    payMonth: 'Monthly',
    payRule: 'Done within six months? Pay monthly. Longer, or not sure? A year costs the same as six months.',
    payYearTotal: (m) => `${m} a year`,
    payYearHow: 'paid yearly, in advance',
    payHalf: 'half the monthly price',
    payMonthHow: 'No minimum term: stop whenever you like',
    // The pricing page's rules as questions (workplan 0152 T6 (b)): under this
    // heading, each bold-led paragraph answers its question, [lead, question],
    // in the page's order. build.mjs refuses a rule that is not the next lead.
    pricingRules: {
      heading: 'The parts worth knowing before you pay',
      questions: [
        ['Free is free.', 'Is there a free way?'],
        ['You may choose a higher plan.', 'Can I choose a higher plan?'],
        ['Finishing lowers your bill, automatically.', 'Does the bill go down when I finish?'],
        ['Pausing does not lower it.', 'Does pausing lower it?'],
        ['Unless you ask us to keep copying.', 'What if I keep copying after I switch?'],
        ['Stopping one kind of data works like a pause, until you have moved.', 'What if I stop one kind of data?'],
        ['There is no setup fee.', 'Is there a setup fee?'],
        ['A year costs six months.', 'What does a year cost?'],
        ['The data figure only counts the first copy of anything.', 'What counts as data moved?'],
        ['Running out of room does not have to mean moving to a larger plan.', 'What if I run out of room?'],
        ['We do not take money from inattention.', 'What if a migration has nothing left to do?'],
        ['Cancel whenever.', 'Can I stop whenever I like?'],
      ],
    },
    // Toward consumers a displayed price IS the final price (workplan 0111
    // T8): this says so out loud, with no rate in the copy — which country's
    // VAT sits inside it is the seller's problem, decided per invoice by the
    // treatment machinery, and a number here would drift the day OSS lands.
    vatIncluded: 'All prices include VAT.',
    tierPaths: (n) => `<strong>${n}</strong> migration${n === 1 ? '' : 's'} at the same time`,
    tierData: (s) => `<strong>${s}</strong> of data moved`,
    tierNoSetup: 'No setup fee',
    tierThree: (m) => `${m} for a three-month migration, paying monthly`,
    tierStart: (name) => `Start with ${name}`,
    // Each plan's name in the page's language, by its id (the owner decided on
    // 2026-11-24: Dutch names in Dutch copy; the ids and the English names
    // stay). The English ones are prices.mjs's, and site.unit.test.ts holds
    // them equal; a request link carries the English name whatever the page.
    tierName: { free: 'Free', small: 'Small', medium: 'Medium', large: 'Large' },
    // Each tier's subtitle, in the page's language (workplan 0152 T1
    // (b)): they lived in prices.mjs in English only, so the Dutch pricing page
    // printed them in English. No tier says "most people" any more: nothing
    // counts who picks what, so it is said as a fact about the tier. Each
    // leads with its people (the owner, 2026-12-06): one person, two people,
    // a family of up to five, up to ten (`people` in prices.mjs).
    tierText: {
      free: {
        who: 'One person, at a pass a day',
      },
      small: {
        who: 'Two people, at full pace',
      },
      medium: {
        who: 'A family of up to five',
      },
      large: {
        who: 'Up to ten people',
      },
    },
    tierFree: 'Free',
    tierFreeFor: 'for as long as it runs',
    tierNoInvoice: 'No invoice',
    tierNoInvoiceWhy: 'no card, no billing details',
    // The next plan runs more of both (the owner, 2026-12-06: Small is two
    // people), so more migrations or more data move a Free organisation to it.
    tierFreeEdge: (next, paths) =>
      `More than ${paths} migrations at the same time, or more data, moves you to ${next} — and we ask you first.`,
    // The link's words are each language's own: an English "Talk to us" was
    // once lower-cased into the Dutch sentence.
    beyond: (people, paths, data) =>
      `More than ${people} people, ${paths} migrations at once or ${data}? <a href="{MAILTO}">Talk to us</a> — that is the one thing not published, because past the end of the scale we have to look at the actual case.`,
    draftBanner:
      'This is a draft. Passages marked like «THIS» are not filled in yet.',
    translationNote: null,
    // A legal page's list of its sections (build()), above the first.
    tocTitle: 'On this page',
  },

  nl: {
    htmlLang: 'nl',
    langName: 'Nederlands',
    otherLangName: 'English',
    nav: {
      home: 'Home',
      how: 'Hoe het werkt',
      pricing: 'Prijzen',
      privacy: 'Privacy',
      terms: 'Voorwaarden',
      accessibility: 'Toegankelijkheid',
      about: 'Over Ownpace',
      // The app's own word on its sign-in page.
      signIn: 'Aanmelden',
    },
    navName: 'Hoofdmenu',
    menu: 'Menu',
    files: { home: 'index.html', how: 'hoe-het-werkt.html', pricing: 'prijzen.html', privacy: 'privacy.html', terms: 'voorwaarden.html', alpha: 'alpha.html', guide: 'alpha-handleiding.html', gift: 'cadeau.html', about: 'over-ownpace.html', accessibility: 'toegankelijkheid.html', limitations: 'bekende-beperkingen.html', 'leaving-google': 'weg-bij-google.html', 'leaving-microsoft': 'weg-bij-microsoft-365.html', 'leaving-apple': 'weg-bij-icloud.html', 'leaving-dropbox': 'weg-bij-dropbox.html', 'leaving-box': 'weg-bij-box.html', 'leaving-mail': 'weg-bij-een-andere-mailaanbieder.html' },
    skip: 'Naar de inhoud',
    alphaVisitor: {
      line: 'Ownpace is in de Alpha. Meedoen kan alleen op uitnodiging.',
      nothingCharged: 'Tijdens de Alpha wordt niets in rekening gebracht.',
    },
    footerTag: 'neem uw gegevens mee, in uw eigen tempo.',
    footerOss:
      (p) =>
        `<a href="${p.repository}">Open source</a> onder de Apache License 2.0. <a href="${p.selfHost}">Draai het zelf</a>, of laat ons het draaien.`,
    footerStatus: 'Status',
    footerMark: 'Ownpace® is een geregistreerd merk van Archico B.V.',
    notFound: {
      title: 'Pagina niet gevonden',
      heading: '404 \u2014 Hier staat niets. Zelfs geen kopie!',
      lede:
        'Wij migreren gegevens in uw eigen tempo, maar deze pagina is nooit meegegaan. Misschien is hij hernoemd, misschien heeft hij nooit bestaan \u2014 hoe dan ook, er is niets van u verloren gegaan.',
      back: 'Terug naar de startpagina',
      status: 'Wilt u weten of er iets stuk is?',
    },
    heroTitle: 'Weg bij Google of Microsoft. In uw eigen tempo.',
    heroLede:
      'Ownpace kopieert uw e-mail, contacten, agenda, taken en bestanden naar een Europese aanbieder die u zelf kiest. Daarna houdt Ownpace die kopie bij, tot <em>u</em> besluit over te stappen. U kunt er weken over doen, stap voor stap. Uw oude account blijft zoals het is, zolang u het aanhoudt.',
    ctaOrder: 'Toegang aanvragen',
    ctaPricing: 'Bekijk wat het kost',
    ctaAllTiers: 'Alle vier de pakketten, volledig',
    heroFree: (name, data, paths, people) =>
      `${name}: voor ${people === 1 ? 'één persoon' : `${people} personen`}, ${paths} migraties tegelijk en tot ${data}, met één ronde per dag. Alle prijzen staan op de prijzenpagina. U hebt geen offerte of verkoopgesprek nodig.`,
    hero: {
      title: 'Uw gegevens gaan van uw oude account naar uw nieuwe thuis',
      desc: 'E-mail, agenda, contacten, taken, bestanden en foto’s gaan van het oude account via Ownpace naar het nieuwe thuis. Ownpace kopieert ze, en houdt ze daarna bij tot u overstapt.',
      old: 'Uw oude account',
      new: 'Uw nieuwe thuis',
      copies: 'kopieert',
      keeps: ['houdt daarna bij,', 'tot u overstapt'],
    },
    facts: [
      [
        'Bij de bron wordt niets verwijderd.',
        (p) => `Uw oude account blijft heel: het is uw weg terug. <a href="${p.readsOnly}">De test die dit controleert</a> (code, op GitHub).`,
      ],
      ['Bijgehouden tot u overstapt.', 'Nieuwe e-mail en gewijzigde bestanden blijven binnenkomen.'],
      ['Een lijst van wat er aankwam, item voor item.', 'En van wat niet mee kon, met de reden.'],
    ],
    strip: {
      lede: 'Vijf stappen, en u bepaalt zelf wanneer elke stap gebeurt.',
      anchor: 'stap',
      steps: [
        ['Zie wat het kost, voordat u iets koppelt', 'Alle prijzen staan op de prijzenpagina, geteld in personen. Geen account nodig.'],
        ['Koppel uw oude account en uw nieuwe thuis', 'Uw nieuwe thuis is een account bij een Europese aanbieder naar keuze. In het oude account wijzigt Ownpace niets.'],
        ['Wij kopiëren, en blijven kopiëren', 'Elke wijziging komt aan in uw nieuwe thuis, tot u overstapt.'],
        ['Controleer alles in uw eigen tempo', 'Beide accounts blijven werken. Wat niet mee kon, krijgt u duidelijk gerapporteerd, met de reden.'],
        ['Stap over wanneer u er klaar voor bent', 'Geen deadline. Uw oude account blijft zoals het is.'],
      ],
      more: 'Alles over hoe het werkt',
    },
    appScreen: {
      title: 'Wat u in de app ziet',
      lede: 'Eén pagina voor elke persoon voor wie u migreert: elk account dat die persoon verlaat, elk soort gegevens, hoe ver het is en wanneer Ownpace het laatst kopieerde.',
      alt: 'De pagina van Anna Jansen in de app: drie migraties, van Gmail, Google en Dropbox naar Soverin en Nextcloud. E-mail en contacten worden bijgehouden; de agenda en de bestanden worden gekopieerd.',
      caption: 'Een echt scherm van de app, met een voorbeeldpersoon.',
    },
    // Migreren voor een familielid (workplan 0176 D17 (b)) — zie het Engelse blok.
    forFamily: {
      title: 'Migreren voor een familielid',
      lede: 'Is een van de mensen voor wie u migreert een familielid? U regelt het. Uw familielid geeft zelf toestemming, en kan het zelf weer stoppen.',
      cards: [
        ['U vertelt het eerst zelf',
         'Bel, of zeg het als u elkaar ziet: er komt een link van u, en waarvoor die is. De pagina die uw familielid opent, vraagt of u dat hebt gedaan.'],
        ['U stuurt de link',
         'In de app maakt u een link voor die persoon. Stuur de link zelf, zoals u die persoon altijd bereikt. Wij sturen hem nooit.'],
        ['Uw familielid geeft zelf toestemming',
         'Uw familielid meldt zich zelf aan, of typt zelf het wachtwoord, op de eigen pagina. U vraagt er niet om, en u ziet het nooit. U mag erbij zijn: aan de telefoon, of aan tafel.'],
        ['Uw familielid kan het volgen, en stoppen',
         'Daarna is dezelfde link de eigen pagina van uw familielid. Daar staat hoe ver het kopiëren is, en niets uit het account. Daar kan uw familielid het kopiëren ook stoppen.'],
      ],
    },
    whereTitle: 'Waar naartoe',
    whereLede:
      'Uw nieuwe thuis is een account dat u opent bij een Europese aanbieder, en dat u aan hen betaalt. Ownpace migreert uw gegevens daarheen en houdt ze bij.',
    // Een bestemming die het eigen account van iemand anders is (workplan 0174, alpha.21).
    whereByLink:
      'Is het nieuwe thuis het eigen account van iemand anders, zoals de Soverin of Nextcloud van een familielid? Dan verbindt die persoon het zelf met uw link: die typt het wachtwoord op de eigen pagina, en het komt nooit bij u terecht.',
    destinations: {
      soverin: { name: 'Soverin', sub: '' },
      nextcloud: { name: 'Nextcloud', sub: '' },
      cirrux: { name: 'Cirrux', sub: '' },
      infomaniak: { name: 'Infomaniak', sub: '' },
      jmap: { name: 'Een JMAP-server', sub: 'zoals Stalwart, als u of uw aanbieder er een beheert' },
      protocols: { name: 'Elke andere aanbieder', sub: 'die de gangbare open standaarden gebruikt, hieronder per soort gegevens genoemd' },
    },
    dataTypes: { email: 'E-mail', calendar: 'Agenda', contact: 'Contacten', file: 'Bestanden', task: 'Taken' },
    leaving: {
      menu: 'Weg bij…',
      names: {
        google: 'Google',
        microsoft: 'Microsoft 365',
        apple: 'Apple iCloud',
        dropbox: 'Dropbox',
        box: 'Box',
        mail: 'Een andere mailaanbieder',
      },
      title: { mail: 'Weg bij een andere mailaanbieder' },
      titleOf: (name) => `Weg bij ${name}`,
      lede: { mail: 'Wat Ownpace migreert uit een mailaanbieder die hier geen eigen pagina heeft, en wat u zelf doet.' },
      ledeOf: (name) => `Wat Ownpace uit ${name} migreert, de beperkingen die daarbij horen, en wat u zelf doet.`,
      photos: 'Foto’s',
      whatMoves: 'Wat er meegaat',
      verdict: { moves: 'Gaat mee', limit: 'Gaat mee, met een beperking', no: 'Gaat niet mee' },
      goesTo: 'Gaat naar',
      destShort: { soverin: 'Soverin', nextcloud: 'Nextcloud', cirrux: 'Cirrux', infomaniak: 'Infomaniak', jmap: 'een JMAP-server' },
      anyProvider: (protocol) => `elke ${protocol}-aanbieder`,
      or: 'of',
      experimental: 'Experimenteel',
      experimentalWhy:
        'Gebouwd, maar nog niet gebruikt met een echt account van deze soort. Houd uw oude account aan en controleer wat er aankomt.',
      staysBehind: 'Blijft achter:',
      staysBehindItems: {
        'Trash and Spam': 'mail in de prullenbak en in spam (een bericht in een andere map komt wel mee)',
        'Mailbox settings': 'de filterregels, handtekeningen en afwezigheidsberichten van uw mailbox',
        'Calendar colours and notifications': 'de kleuren en standaardmeldingen van uw agenda',
        'Earlier versions and comments': 'eerdere versies, opmerkingen en sterren van een bestand',
        'Google Keep': 'Google Keep',
        'Google Sites, Forms': 'Google Sites en Formulieren',
        'Single files shared with you in Drive':
          'losse bestanden die iemand in Google Drive met u deelt (zet eerst een kopie in uw eigen Drive)',
        'Two files with the same name in one folder':
          'één van twee bestanden met dezelfde naam in één map (geef er eerst een een andere naam)',
        'Team folders in a business Dropbox':
          'teammappen in een zakelijke Dropbox (zet eerst een kopie van wat u nodig hebt in uw eigen map)',
        'SharePoint and Teams files': 'bestanden in SharePoint-sites en Teams, via omleiding (kopieer ze eerst naar OneDrive)',
        'SharePoint extras': 'de versiegeschiedenis, rechten, metagegevens, lijsten en pagina’s van SharePoint',
        'Online archive': 'het onlinearchief, via omleiding (zet de mappen eerst terug in het postvak)',
        'Teams chat & calls': 'Teams-chats en -gesprekken',
        Planner: 'Planner',
        'Power Automate': 'Power Automate',
        InfoPath: 'InfoPath',
        OneNote: 'OneNote, tenzij apart ingesteld',
        'Retention holds': 'bewaarblokkeringen',
        'Other O365 apps': 'de andere Office 365-apps',
      },
      limitsTitle: 'Beperkingen die u moet kennen',
      guideLink: 'In de handleiding',
      limits: {
        gmailDaily: (gb) =>
          `Google laat een Gmail-mailbox lezen tot ${gb} GB per dag, dus een grote mailbox kost dagen. Ownpace blijft migreren tot alles binnen is, en uw oude account werkt intussen gewoon.`,
        googleNative:
          'Google Documenten, Spreadsheets, Presentaties en Tekeningen hebben geen bestand om te kopiëren. Ze komen aan in het formaat dat u kiest: OpenDocument, Microsoft Office of pdf. Formulieren, Sites en Mijn kaarten zijn helemaal niet te exporteren.',
        takeout:
          'Google laat geen enkele app een hele fotobibliotheek lezen. Foto’s komen alleen via een Google Takeout-export, die u bij Google aanvraagt en in de bestanden van uw nieuwe thuis zet.',
        otherMailboxes:
          '<em>Verbinden met Microsoft</em> leest het postvak van wie zich aanmeldt. Om als beheerder de postvakken van anderen te migreren, registreert uw organisatie een eigen oauth-app. Een gedeelde mailbox heeft die ook nodig, en op die manier is nog geen echte gedeelde mailbox gekopieerd.',
        reminders:
          'De meeste herinneringen zijn niet te lezen: sinds iOS 13 en macOS Catalina bewaart Apple een bijgewerkte lijst waar alleen de eigen apps van Apple bij kunnen. Een lijst die nooit is bijgewerkt, komt aan als taken, dus uw nieuwe thuis moet takenlijsten bewaren, zoals Soverin en Nextcloud doen. Een CalDAV-server die alleen agenda’s bewaart, weigert ze, taak voor taak.',
        icloudDrive:
          'Apple biedt niemand buiten Apple toegang tot iCloud Drive, dus de bestanden zijn niet vanuit het account te lezen. Ze komen via Apples eigen export, die u bij Apple aanvraagt en in de bestanden van uw nieuwe thuis zet. Zet eerst geavanceerde gegevensbescherming uit, anders laat Apple ze weg.',
        appleExport:
          'Ook iCloud-foto’s kan Ownpace niet vanuit het account bereiken. Ze komen ook via Apples eigen export, in dezelfde aanvraag.',
        paper:
          'Dropbox Paper-documenten hebben geen bestand om te kopiëren. Ze komen geëxporteerd aan, als Markdown of HTML, wat u kiest. Delen, bestandsverzoeken en eerdere versies blijven achter.',
        boxTrash:
          'Ownpace leest uw Box-prullenbak om een bestand dat u verwijderde te onderscheiden van een dat alleen ontbreekt. Heeft uw organisatie de prullenbak uitgezet, dan worden verwijderingen alleen opgesomd, om zelf te doen. Delen, samenwerkingen, opmerkingen, taken, eerdere versies en weblinks blijven achter.',
        ownAddresses:
          'Een mailaanbieder bewaart uw agenda’s en contacten los van uw mail, op eigen adressen (CalDAV en CardDAV). Ownpace leest ze daar, als uw aanbieder dat biedt: vraag die adressen bij uw aanbieder op. U voegt elk toe als een account naast uw mail.',
      },
      stepsTitle: 'Wat u zelf doet',
      stepKind: {
        button: 'Een knop',
        password: 'Een wachtwoord',
        app: 'Een eigen oauth-app',
        export: 'Een export die u aanvraagt',
      },
      steps: {
        google:
          'Meld u aan bij Google en geef Ownpace toegang om uw agenda’s, contacten en taken te lezen. Voor agenda’s en contacten beschrijft Google een ruimere toestemming dan Ownpace gebruikt; Ownpace leest alleen.',
        gmail:
          'Meld u opnieuw aan bij Google voor uw e-mail, waar Google apart om vraagt. Ook voor e-mail beschrijft Google een ruimere toestemming dan Ownpace gebruikt. Bij een persoonlijk account kan een app-wachtwoord dat vervangen, al raadt Google het af.',
        'google-drive': 'En nog één keer voor uw Drive, die Ownpace van Google mag lezen en nooit mag wijzigen.',
        googleAll:
          'Meld u één keer aan bij Google en geef Ownpace toegang om te lezen wat u aanvinkt: e-mail, agenda’s, contacten, Drive en taken. Voor e-mail, agenda’s en contacten beschrijft Google een ruimere toestemming dan Ownpace gebruikt; Ownpace leest alleen. Bij een persoonlijk account kan voor e-mail een app-wachtwoord dat vervangen, al raadt Google het af.',
        archive:
          'Vraag voor foto’s bij Google een Takeout-export van Google Foto’s aan, en zet die in een map Takeout bovenaan in de bestanden van uw nieuwe thuis.',
        appleArchive:
          'Vraag voor iCloud Drive en foto’s bij Apple een kopie van uw gegevens aan op privacy.apple.com, en zet de delen ongeopend in de map die Ownpace noemt in de bestanden van uw nieuwe thuis.',
        microsoft:
          'Meld u aan bij Microsoft en geef Ownpace toegang om te lezen wat u aanvinkt: e-mail, agenda’s, contacten, OneDrive en To Do.',
        graph: 'Bent u beheerder en migreert u de postvakken van anderen? Registreer dan in plaats van de knop één keer de eigen oauth-app van uw organisatie in Microsoft Entra.',
        apple:
          'Maak een app-specifiek wachtwoord aan in uw Apple-account, en vul het in met het adres van uw Apple-account. Apple biedt hier geen aanmeldknop voor.',
        dropbox: 'Meld u aan bij Dropbox en geef Ownpace toegang om uw bestanden te lezen.',
        box: 'Iemand maakt een eigen oauth-app aan in de ontwikkelaarsconsole van Box, een Box-beheerder geeft die één keer toestemming, en u vult de client-id en het geheim ervan in, met het numerieke id van het account dat u verlaat.',
        imap: 'Vul het adres van uw mailserver en uw wachtwoord in, of een app-wachtwoord als uw aanbieder die gebruikt.',
        caldav: 'Vul voor uw agenda’s het CalDAV-adres in dat uw aanbieder u geeft, met uw gebruikersnaam en dat wachtwoord.',
        carddav: 'Doe voor uw contacten hetzelfde met het CardDAV-adres.',
      },
      // Onder de stappen, op elke pagina die een toegangslink kan dienen (workplan 0174, alpha.21).
      byLink:
        'Migreert u het account van iemand anders? Stuur die persoon een link in plaats van om het wachtwoord te vragen: die meldt zich aan, of typt het eigen wachtwoord, op de eigen pagina, en het komt nooit bij u terecht.',
      costTitle: 'Wat het meestal kost',
      costFree: (what, tier, data) => `Eén persoon die ${what} migreert: ${tier}, tot ${data}, niets per maand en geen factuur.`,
      and: 'en',
      nextTitle: 'De volgende stap',
    },
    limitations: {
      title: 'Bekende beperkingen',
      lede: 'Wat Ownpace niet meeneemt, en wat nog niet is bewezen met een echt account. Zo weet u het voordat u begint.',
      tagIsOn: (tag) => `In de app staat het label ${tag} bij:`,
      viaExport: (types) => `Via een export ook ${types}.`,
      newHomeTitle: 'Bij uw nieuwe thuis',
      newHomeLede: 'Het label gaat over het account dat u verlaat. Ook bij twee aanbieders waar u heen kunt, is nog niet alles met een echt account geprobeerd:',
      cannotTitle: 'Wat (nog) niet mee kan',
      elsewhere: 'Uitgelegd op de pagina over de aanbieder:',
      elsewhereMore: 'Elk van die pagina’s noemt ook wat er verder achterblijft.',
      goodTitle: 'Goed om te weten',
      alphaTitle: 'Tijdens de Alpha',
      missingTitle: 'Mist u hier iets?',
      missing: (mail) => `Loopt u tegen iets aan dat hier niet staat? Mail ons op ${mail}.`,
      listed: (p) =>
        `Bij uw eigen migratie zegt de app wat niet mee kan voordat u begint, en daarna item voor item. <a href="${p.cannotMove}">De lijst die de app daarvoor gebruikt</a> (code, op GitHub).`,
    },
    diffTitle: 'Wat dit anders maakt',
    diff: [
      ['Het blijft kopiëren tot u overstapt',
       'De meeste migratietools kopiëren één keer en geven u het resultaat. Ownpace gaat door met kopiëren. Elke wijziging in uw oude account komt ook in het nieuwe aan, zolang u wilt.'],
      ['Bij de bron wordt niets verwijderd',
       (p) => `Nooit. Uw oude account is uw vangnet, en Ownpace laat het zoals het is: <a href="${p.readsOnly}">de software heeft geen code die bij een bron iets wijzigt of verwijdert</a>. Sommige toestemmingen staan meer toe dan Ownpace gebruikt; Hoe het werkt zegt welke.`],
      ['Europees, tot op de bodem',
       (p, where) => `Weggaan bij een Amerikaanse cloud via een Amerikaanse dienst schiet zijn doel voorbij. ${where ? `Ownpace draait in ${where.name}${where.eu ? ', in de EU' : ''}, en de software is` : 'De software is'} <a href="${p.repository}">open source</a>, dus u kunt het nakijken in plaats van ons te geloven.`],
      ['Of draai het zelf',
       'Alles is vrije, open-source software (Apache-2.0). Draai het op uw eigen machine en wij zien uw gegevens nooit, ontvangen geen gebruiksgegevens en hebben niets waarin u ons hoeft te vertrouwen.'],
    ],
    // Over Ownpace: de tekst van de pagina staat in pages/nl/over-ownpace.md.
    about: {
      or: 'of',
      maker: 'Rob Berentsen',
      fromHome: (p) => `Wie maakt dit, en waarom? <a href="${p.about}">Over Ownpace</a>`,
      twoWays: (alpha) => [
        ['Zelf draaien',
         (p) => `Op een mini-pc, een Raspberry Pi, een Windows-laptop, wat u maar over hebt. Het kost niets, maar de updates en de back-ups regelt u zelf. <a href="${p.selfHost}">Zo zet u het op</a> (in het Engels)`],
        ['Wij draaien het voor u',
         (p) => `U installeert niets. ${alpha ? 'Tijdens de Alpha kost het niets. Daarna is het nog steeds gratis' : 'Het is gratis'}, tenzij uw gebruik wat hoger ligt. <a href="${p.pricing}">De prijzen</a>`],
      ],
    },
    wontTitle: 'Wat het niet doet',
    wont: [
      ['Het synchroniseert niet terug',
       'Gegevens gaan van oud naar nieuw. Ownpace schrijft nooit naar uw oude account, en juist daarom blijft het een veilige plek om op terug te vallen.'],
      ['Het kan niet alles perfect migreren',
       (p) => `Aanbieders verschillen, en niet alles kan mee. <a href="${p.limitations}">Wat niet mee kan</a>, ziet u in een lijst, met de reden erbij.`],
      ['Het is geen back-updienst',
       'Zodra u overstapt, is de migratie klaar. Daarna een kopie bijhouden is een nieuwe migratie die u zelf instelt, en die wordt ook zo geprijsd.'],
    ],
    costTitle: 'Wat het kost',
    costLede:
      'Pakketten tellen in personen: één persoon, twee personen, een gezin van maximaal vijf personen, of tot tien personen. Elke persoon telt voor een aantal migraties <strong>tegelijk</strong>, en de gegevens die u in totaal hebt gemigreerd tellen ook mee. Een migratie afronden verlaagt uw rekening vanzelf.',
    costPick: (name, monthly, annual, paths, data, people) =>
      `<strong>${name}</strong>, voor ${people === 2 ? 'twee' : people} personen die alles op volle snelheid migreren: ${monthly} per maand, of ${annual} voor een jaar, voor ${paths} migraties tegelijk en ${data}. Er zijn geen inrichtingskosten.`,
    tierMonth: 'per maand',
    payLabel: 'Hoe u betaalt',
    payYear: 'Per jaar',
    payMonth: 'Per maand',
    payRule: 'Klaar binnen zes maanden? Betaal per maand. Langer, of weet u het nog niet? Een jaar kost evenveel als zes maanden.',
    payYearTotal: (m) => `${m} per jaar`,
    payYearHow: 'per jaar vooruitbetaald',
    payHalf: 'de helft van de maandprijs',
    payMonthHow: 'Geen minimumduur: stop wanneer u wilt',
    pricingRules: {
      heading: 'Wat u wilt weten voordat u betaalt',
      questions: [
        ['Gratis is gratis.', 'Kan het gratis?'],
        ['U mag een hoger pakket kiezen.', 'Mag ik een hoger pakket kiezen?'],
        ['Afronden verlaagt uw rekening, automatisch.', 'Gaat de rekening omlaag als ik klaar ben?'],
        ['Pauzeren verlaagt hem niet.', 'Verlaagt pauzeren de rekening?'],
        ['Tenzij u ons vraagt te blijven kopiëren.', 'En als ik na de overstap blijf kopiëren?'],
        ['Eén soort gegevens stoppen werkt als pauzeren, tot u bent overgestapt.', 'En als ik één soort gegevens stop?'],
        ['Er zijn geen inrichtingskosten.', 'Zijn er inrichtingskosten?'],
        ['Een jaar kost zes maanden.', 'Wat kost een jaar?'],
        ['De gegevenshoeveelheid telt alleen de eerste kopie van iets.', 'Wat telt als gemigreerde gegevens?'],
        ['Ruimte tekort komen hoeft niet te betekenen dat u omhoog moet.', 'En als ik ruimte tekortkom?'],
        ['We verdienen niet aan onoplettendheid.', 'En als een migratie niets meer te doen heeft?'],
        ['Opzeggen wanneer u wilt.', 'Kan ik opzeggen wanneer ik wil?'],
      ],
    },
    vatIncluded: 'Alle prijzen zijn inclusief btw.',
    tierPaths: (n) => `<strong>${n}</strong> migratie${n === 1 ? '' : 's'} tegelijk`,
    tierData: (s) => `<strong>${s}</strong> aan gemigreerde gegevens`,
    tierNoSetup: 'Geen inrichtingskosten',
    tierThree: (m) => `${m} voor een migratie van drie maanden, per maand betaald`,
    tierStart: (name) => `Begin met ${name}`,
    tierName: { free: 'Gratis', small: 'Klein', medium: 'Middel', large: 'Groot' },
    tierText: {
      free: {
        who: 'Eén persoon, één ronde per dag',
      },
      small: {
        who: 'Twee personen, op volle snelheid',
      },
      medium: {
        who: 'Een gezin van maximaal vijf personen',
      },
      large: {
        who: 'Tot tien personen',
      },
    },
    tierFree: 'Gratis',
    tierFreeFor: 'zolang het loopt',
    tierNoInvoice: 'Geen factuur',
    tierNoInvoiceWhy: 'geen kaart, geen factuurgegevens',
    tierFreeEdge: (next, paths) =>
      `Meer dan ${paths} migraties tegelijk, of meer gegevens, brengt u naar ${next} — en we vragen het u eerst.`,
    beyond: (people, paths, data) =>
      `Meer dan ${people} personen, ${paths} migraties tegelijk of ${data}? <a href="{MAILTO}">Neem contact met ons op</a>. Dat is het enige dat niet gepubliceerd staat, omdat we voorbij het einde van de schaal echt naar uw situatie moeten kijken.`,
    draftBanner:
      'Dit is een concept. Stukken die er zo «UITZIEN» zijn nog niet ingevuld.',
    // The terms' §13 rule, with its exception (the owner, 2026-10-05: "English governs, with the
    // exception"; terms briefing, question 15). Printed above the Dutch privacy and terms pages.
    translationNote:
      'Deze vertaling is er voor uw gemak. Bij verschillen is de Engelse versie de tekst die geldt, behalve waar dwingend consumentenrecht anders bepaalt.',
    tocTitle: 'Op deze pagina',
  },
};
