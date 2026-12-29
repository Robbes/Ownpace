// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Signing in, asking for access, accepting the conditions, and an invitation.
 *
 * One area of the dictionary (`../strings.ts`), English and Dutch in one
 * file, the Dutch in the English order. `nl` is typed against `en`, so a
 * key missing from either is a typecheck failure here.
 */

export const en = {
  'login.title': 'Sign in to Ownpace',
  // The owner's own words (2026-10-18), in place of 'Sovereign data
  // migrations for families and SMBs', which the site never says.
  'login.tagline': 'Your mail, calendars, tasks, contacts and files back to Europe.',
  'login.tokenLabel': 'Access token',
  'login.invalidToken':
    'That does not look like a valid access token (need sub, email, tenantId, role).',
  'login.expiredToken':
    'This token has expired; mint a fresh one from the seed script or identity provider.',
  // Not 'Sign in': when an issuer is configured this button sits on the same
  // screen as the one that starts the real flow, and two buttons reading
  // "Sign in" that do different things is a coin toss, not a choice.
  'login.submit': 'Use this token',
  'login.help.pre': 'Paste the access token from the seed script',
  // WAS 'or your identity provider.' — which stopped being true when the box
  // started appearing only where the API accepts a seed token (0102 T1). In
  // that state a provider token is not what this API verifies against either,
  // so the old sentence offered a second way in that does not exist.
  'login.help.post': 'This deployment has no identity provider configured.',
  // ---- Signing in with the configured issuer (ADR-0042) ----
  'login.withProvider': 'Sign in',
  // Under the button (workplan 0189 T18, small finding h): the sign-in is on
  // another address, and the person comes back. *Sign-in service*, as every
  // other line of this page calls it: *the sign-in page* is this page itself.
  'login.withProvider.leaves': 'You sign in at our sign-in service and come back here.',
  'login.redirecting': 'Taking you to sign in…',
  // Above the button, after a request was refused because the sign-in was over
  // (`services/sign-in-ended.ts`). It says no more than that: who signs in
  // next, and whether they come back to their page, is not known here.
  // The second sentence since the page comes back without what was typed on it
  // (2026-12-23): only its address is kept (`sign-in-ended.ts`).
  'login.ended':
    'Your sign-in has ended: please sign in again. Anything you had not saved yet has to be filled in again.',
  // Signed out because the account belongs to no organisation here
  // (2026-12-24): somebody was removed, the organisation was erased, or they
  // never were in one. The app cannot tell which, so it says no more than that.
  'login.nowhere':
    'You were signed out, because this account does not belong to an organisation here, or no longer does. Sign in with another account, or ask whoever manages your organisation to invite you again.',
  // Somebody opened a page of the app while nobody was signed in, a mail's
  // link on a phone say (workplan 0189, F32). The page is kept, and whoever
  // signs in next in that tab goes to it.
  'login.asked': 'Sign in to open the page you asked for.',
  'login.verifying': 'Checking token…',
  'login.pasteToggle': 'Sign in with a token instead',
  // Not "you should not need this", which was true and too gentle. Once an
  // issuer is configured the API is in managed mode and verifies against the
  // provider's keys ONLY — never falling back to the secret the seed signs
  // with. A seed token here is not discouraged, it is refused.
  // The disclosure now appears ONLY where the API will accept a seed token
  // (0102 T1), which makes the old sentence — "a seed token will be refused
  // here" — the exact opposite of the case it labels. The odd state it labels
  // now: this build carries a provider's address while the API is not using
  // one.
  'login.pasteFallback':
    'This deployment’s API uses no identity provider; it accepts a token from the seed script.',
  // What goes wrong between this page and the sign-in service (`oidc.ts`),
  // said here and on the page the service sends the browser back to. Which
  // address it was, and what was answered there, is in the browser's console,
  // and so are the service's own words for a refusal.
  'login.oidcFailed': 'We could not reach the sign-in service. Try again in a few minutes.',
  'login.oidc.misconfigured':
    'The sign-in service is not set up correctly, so we do not send you there. Please contact us.',
  'login.oidc.otherTab': 'This sign-in did not start in this browser tab. Start again from the sign-in page.',
  'login.oidc.notCompleted': 'The sign-in service did not complete your sign-in. Try again.',
  'login.oidc.nothingKept':
    'Your browser keeps nothing for this site, and signing in needs that. Allow cookies and site data for this site, then try again.',
  // Under the sign-in button (workplan 0144 T7): the way to the request page
  // for somebody who has no account yet. The mirror of `access.backToSignIn`.
  'login.requestAccess': 'No account yet? Request access.',
  // ---- The grant mail's link: registration with the address filled in (0095 T6) ----
  // Drawn only when the page was opened from that link. The words claim no
  // grant: anybody can type such a link, with any address in it.
  'login.createAccount': 'Create your account',
  'login.createAccount.as':
    'With {email}. The sign-in service mails a code to that address to confirm it is yours.',
  'login.createAccount.redirecting': 'Taking you to the sign-in service…',
  'login.haveAccount': 'Already have an account?',
  // ---- Asking the API what it accepts, before offering it (workplan 0102 T1) ----
  'login.checking': 'Checking how to sign in…',
  // Not a fallback to the paste box: on a managed stack that box is refused
  // anyway, so offering it after a failed check would be inventing a way in
  // that does not exist.
  //
  // Followed by `serverMessage`'s sentence, which says why in the reader's
  // language when nothing answered (`answer.unreachable`).
  'login.modeUnavailable': 'Signing in is not possible right now.',
  // The state #562 left behind: the stack has an issuer and this build was
  // never told its address. Named exactly, because only an operator can fix it
  // and they need the two words to search for.
  'login.providerNotBuilt':
    'Identity provider sign-in, but this web build lacks its address: rebuild with VITE_OIDC_ISSUER and VITE_OIDC_CLIENT_ID.',
  'login.callback.working': 'Signing you in…',
  'login.callback.failed': 'That sign-in did not complete.',
  'login.callback.again': 'Try again',
  // ---- The dead end at the end of a sign-in that WORKED (2026-09-01). ----
  //
  // The token verified, the issuer is fine, and there is no membership. That
  // is not an error, and the old single sentence drew it as one — under the
  // heading "That sign-in did not complete", which was false.
  //
  // It also ASSERTED something nothing here had checked: *"If you asked for
  // access, we will email you when it is ready."* Nothing on this side can
  // know whether a request exists. `access_request` has no SELECT policy for
  // the person who made it (managed 0002/0005 — knocking is allowed, reading
  // the queue is not), and the public POST answers every caller identically on
  // purpose, because a different answer for an address that has already asked
  // is how somebody finds out which addresses have. So the app cannot tell,
  // and must not imply, that anything is in motion.
  //
  // Say what is true; NAME THE ADDRESS THAT ARRIVED, because a social button
  // can sign somebody in as an identity they did not mean to use; and offer
  // the one action that changes anything.
  'login.noOrganisation': 'Your account is not part of an organisation (family, team, etc.) yet.',
  'login.noOrganisation.signedInAs': 'You signed in as {email}.',
  'login.noOrganisation.ask': 'Ask for access',
  'login.noOrganisation.already':
    'Already asked? Then wait until we, or an owner of your organisation, give you access.',
  'login.noOrganisation.already.why':
    'Asking again doesn\'t help: a second request while the first is open is not recorded twice.',
  // ---- Answering an invitation (workplan 0099). ----
  'invite.title': 'You have been invited',
  'invite.subtitle': 'Join if you want to migrate.',
  'invite.none': 'Nothing is waiting for you.',
  'invite.asRole': 'as {role}',
  // Who invited (workplan 0189 T18, small finding i): the address the
  // sign-in service checked, and the name before it where the member gave one.
  'invite.invitedBy': 'Invited by {email}',
  'invite.invitedBy.named': 'Invited by {name} ({email})',
  // Before the press, to somebody whose own organisation holds nothing and
  // gives way (the owner, 2026-12-24; `own-organisation-gives-way.ts`).
  'invite.leavesOwn':
    'You have an organisation of your own, with nothing in it yet. An account can belong to only one: if you join this one, you leave your own, and you can no longer open it.',
  'invite.accept': 'Join',
  'invite.joining': 'Joining…',
  'invite.decline': 'Decline',
  'invite.skip': 'Not now',
  'invite.skipHelp': 'Not now changes nothing; we ask again next time you sign in.',
  'invite.skipHelp.why':
    "Declining is recorded, and only the organisation's owners and admins can invite you again.",
  'invite.confirmDecline':
    'Decline the invitation from {name}? Only they can invite you again.',
  // In the place of a page one person left open, once somebody else has signed
  // in in another tab of the browser (0099, 2026-12-24).
  'somebodyElse.title': 'Somebody else has signed in',
  'somebodyElse.now':
    'You were signed in as {you}. This browser is signed in as {other} now, so this page has stopped.',
  'somebodyElse.somebody': 'somebody else',
  'somebodyElse.goOn': 'Go on as {other}',
  'somebodyElse.signIn': 'Sign in as {you}',
  'somebodyElse.signInHelp': 'That signs {other} out in this browser.',
  // The texts, accepted before anything else (workplan 0139 T3): the Alpha
  // conditions, the privacy policy and the terms, with their versions.
  'acceptance.title': 'Before you start',
  // When a text got a new version since this person last accepted (0139 T3,
  // review of 2026-09-29): the heading says so, and the text is marked.
  'acceptance.changedTitle': 'The texts have changed',
  'acceptance.lead': 'Read these three texts. They say what we do with your accounts and your data.',
  // THE ALPHA'S FACTS AT THE GATE (workplan 0189 T6, F5; the owner, 2026-12-27:
  // *"Yes, right away"*): five lines above the texts, each held to the Alpha
  // conditions' own sentence by `the-alphas-facts-at-the-gate.unit.test.tsx`.
  // A number that changes there changes here.
  'acceptance.short.title': 'In short',
  'acceptance.short.free': 'It is free. Nothing is charged.',
  'acceptance.short.backups':
    'We make no backups of our own records. So keep your old account until you have checked what arrived.',
  'acceptance.short.weeks':
    'The Alpha lasts a few weeks. We mail you at least 7 days before it ends or starts over.',
  'acceptance.short.after':
    'After the Alpha there are new conditions. If you do not accept them, we close your account and erase what we keep 7 days later.',
  'acceptance.short.stays': 'What was copied to your new provider stays there.',
  'acceptance.list': 'The texts to accept',
  'acceptance.doc.alpha': 'Alpha conditions',
  'acceptance.doc.privacy': 'Privacy policy',
  'acceptance.doc.terms': 'Terms of service',
  'acceptance.version': 'version {version}',
  'acceptance.newVersion': 'new version',
  'acceptance.changed': 'One or more texts have changed since you last accepted them.',
  'acceptance.record': 'We record which version of each text you accepted, in which language, and when.',
  // The page behind *Privacy and conditions* in the menu (workplan 0189 T6,
  // F5): the record above, read back to the person it is about.
  'acceptance.kept.intro': 'What you accepted in this organisation, and when.',
  'acceptance.kept.on': 'You accepted version {version} on {day}.',
  'acceptance.kept.version': 'You accepted version {version}.',
  'acceptance.accept': 'Accept all three to proceed',
  'acceptance.accepting': 'Recording…',
  'acceptance.notNow': 'Not now, sign out',
  // Under the two buttons: what the second one does, before it is pressed.
  'acceptance.notNow.says': 'Not now signs you out. Nothing is recorded, and we ask again next time.',
  'acceptance.notCurrent':
    'These texts changed while this page was open. Read the current versions, then accept those.',
  'acceptance.checking': 'Checking your account…',
  'acceptance.readFailed': 'Your account could not be read.',
  'acceptance.retry': 'Try again',
  // The failures this screen can meet, in the reader's language; the
  // reference a fault carries is kept ('failure.reference').
  'acceptance.fault.read': 'Something went wrong on our side. Try again later, or write to us.',
  'acceptance.fault.record': 'Your acceptance was not recorded, please try again.',
  'acceptance.unreachable': 'The service could not be reached. Check your connection and try again.',
  'acceptance.forbidden':
    'This account has no access to this organisation. Sign out, and sign in with the account you were invited with.',
  // A door that stores access, refused because the texts were not accepted
  // yet (409 conditions_not_accepted). Read after accepting as well as before.
  'acceptance.refused':
    'Nothing was stored: the conditions, privacy policy and terms had not been accepted yet. Try again after you accepted them.',
  // ---- Asking for access (workplan 0093) ----
  'access.title': 'Request access',
  'access.intro': 'Invite-only for now.',
  'access.email': 'Email address',
  'access.emailHint': 'We send our answer to this address.',
  'access.name': 'Your name',
  'access.organisation': 'Organisation',
  'access.optional': 'optional',
  'access.note': 'What are you moving?',
  'access.noteHint': 'Roughly how many mailboxes, file accounts, GB/TB, and from where; one sentence is plenty.',
  // The site's estimate and Leaving… pages hand their answers along (workplan
  // 0152 T7 (a)): the note arrives as one sentence built from them, which the
  // person reads and edits like anything else they type here.
  'access.answers.from': 'Moving away from {name}',
  'access.answers.noFrom': 'Moving',
  'access.answers.provider.google': 'Google',
  'access.answers.provider.microsoft': 'Microsoft 365',
  'access.answers.provider.apple': 'Apple iCloud',
  'access.answers.provider.dropbox': 'Dropbox',
  'access.answers.provider.box': 'Box',
  'access.answers.provider.other': 'another provider',
  'access.answers.photos': 'Photos',
  'access.answers.who.individual': 'for one person',
  'access.answers.who.family': 'for a household',
  'access.answers.who.sme': 'for a business',
  'access.tier': 'Which plan looks right?',
  'access.tierHint': 'A guess is fine, because your plan follows what you actually copy.',
  'access.tierUnsure': 'Not sure yet',
  // Each package by its name in the page's language (the owner's decisions of
  // 2026-11-26); the form still sends ADR-0014's English name.
  'access.tier.free': 'Free',
  'access.tier.small': 'Small',
  'access.tier.medium': 'Medium',
  'access.tier.large': 'Large',
  'access.submit': 'Send request',
  'access.submitNeeds': 'Fill in your email address first.',
  // The address, shown back above the button once one is typed (workplan 0189
  // T7, F4), as the code door shows it: a typing mistake is caught while it
  // can still be mended. The page after the press repeats no address.
  'access.shownBack': 'Our answer goes to {email}. Check that it is right.',
  'access.sending': 'Sending…',
  // AFTER THE PRESS (workplan 0189 T7, F4): where the answer goes, the way
  // back to the form, how long it can take and what a yes brings. The yes
  // mail's first step is the link to the sign-in page, where the account is
  // made (`grantedStep1`, `grantedStep2` in notifications.ts).
  //
  // How long it takes is the owner's sentence of 2026-12-28. The page said *A
  // person reads every request, so it can take a few days.* The owner: *"We
  // can just say: uw aanvraag wordt beoordeeld, veelal binnen een dag."* The
  // Dutch is that sentence, and the English says the same.
  'access.sent': 'Thank you. We have your request.',
  'access.sent.answer': 'We send our answer to the address you filled in.',
  'access.sent.wrong': 'Was the address wrong?',
  'access.sent.again': 'Send the form again',
  'access.sent.when':
    'Your request is reviewed, usually within a day. If the answer is yes, the mail has a link to make your account.',
  // During the Alpha, in place of the welcome: nobody is in yet.
  'access.sent.meanwhile': 'To read while you wait:',
  'access.failed': 'We could not send that:',
  // Instead of a check's own words, which are the schema's English.
  'access.checkFields': 'Check what you filled in, starting with the email address.',
  // Privacy §4.4's two purposes, decided and answered (0139 T4,
  // ops-app-sentences (a); it said "only to answer you" until then), and
  // since 2026-10-03 privacy §9's period for a request, in short sentences:
  // open, declined, granted. The links to the policy and, during the alpha,
  // the conditions follow it under the form.
  'access.privacy':
    'We keep what you fill in to decide on your request and to answer you; asking creates no account. ' +
    'We keep it while your request is open. If we decline it, we delete it 30 days after our decision. ' +
    'If we grant it, it stays with your account and is erased with it.',
  'access.backToSignIn': 'Already have an account? Sign in',
  // The label of the form's hidden trap field (workplan 0093 T2d). A person
  // never meets it; this is for the rare reader that does.
  'access.trap': 'Leave this field empty',
} as const;

export const nl: Record<keyof typeof en, string> = {
  'login.title': 'Aanmelden bij Ownpace',
  'login.tagline': 'Uw e-mail, agenda\'s, taken, contacten en bestanden terug naar Europa.',
  'login.tokenLabel': 'Toegangstoken',
  'login.invalidToken':
    'Dit lijkt geen geldig toegangstoken (sub, e-mail, tenantId en rol zijn vereist).',
  'login.expiredToken':
    'Dit token is verlopen; maak een nieuw token (seedscript of identityprovider) en plak dat.',
  'login.submit': 'Dit token gebruiken',
  'login.help.pre': 'Plak het toegangstoken uit het seedscript',
  'login.help.post': 'Deze omgeving heeft geen identiteitsprovider ingesteld.',
  // ---- Signing in with the configured issuer (ADR-0042) ----
  'login.withProvider': 'Aanmelden',
  'login.withProvider.leaves': 'U meldt zich aan bij onze aanmeldservice en komt daarna hier terug.',
  'login.redirecting': 'U wordt doorgestuurd om aan te melden…',
  'login.ended':
    'Uw aanmelding is verlopen: meld u opnieuw aan. Wat u nog niet had opgeslagen, vult u opnieuw in.',
  'login.nowhere':
    'U bent afgemeld, want dit account hoort hier niet (meer) bij een organisatie. Meld u aan met een ander account, of vraag wie uw organisatie beheert om u opnieuw uit te nodigen.',
  'login.asked': 'Meld u aan om de pagina te openen waar u om vroeg.',
  'login.verifying': 'Token wordt gecontroleerd…',
  'login.pasteToggle': 'Aanmelden met een token',
  'login.pasteFallback':
    'Deze API gebruikt geen identiteitsprovider en accepteert dus een token uit het seedscript.',
  'login.oidcFailed': 'Wij konden de aanmeldservice niet bereiken. Probeer het over een paar minuten opnieuw.',
  'login.oidc.misconfigured':
    'De aanmeldservice is niet goed ingesteld. Daarom sturen wij u er niet naartoe. Neem contact met ons op.',
  'login.oidc.otherTab': 'Deze aanmelding is niet in dit browsertabblad begonnen. Begin opnieuw op de aanmeldpagina.',
  'login.oidc.notCompleted': 'De aanmeldservice heeft uw aanmelding niet voltooid. Probeer het opnieuw.',
  'login.oidc.nothingKept':
    'Uw browser bewaart niets voor deze site. Voor het aanmelden is dat wel nodig. Sta cookies en sitegegevens toe voor deze site en probeer het opnieuw.',
  'login.requestAccess': 'Nog geen account? Vraag toegang aan.',
  // ---- De link in de toegangsmail (0095 T6) — zie het Engelse blok. ----
  'login.createAccount': 'Maak uw account aan',
  'login.createAccount.as':
    'Met {email}. De aanmeldservice mailt een code naar dat adres om te bevestigen dat het van u is.',
  'login.createAccount.redirecting': 'U wordt doorgestuurd naar de aanmeldservice…',
  'login.haveAccount': 'Hebt u al een account?',
  // ---- De API vragen wat zij accepteert (workplan 0102 T1) — zie het Engelse blok. ----
  'login.checking': 'Bezig met controleren hoe u zich aanmeldt…',
  'login.modeUnavailable': 'Aanmelden is nu niet mogelijk.',
  'login.providerNotBuilt':
    'Aanmelden via identiteitsprovider, maar deze webbuild mist het adres: bouw opnieuw met VITE_OIDC_ISSUER en VITE_OIDC_CLIENT_ID.',
  'login.callback.working': 'U wordt aangemeld…',
  'login.callback.failed': 'Die aanmelding is niet voltooid.',
  'login.callback.again': 'Opnieuw proberen',
  // ---- Het doodlopende eind van een GESLAAGDE aanmelding — zie het Engelse blok. ----
  'login.noOrganisation': 'Uw account hoort nog niet bij een organisatie (gezin/team/etc.).',
  // *U hebt zich*, and not *u bent*: on the invitation's page this stands beside
  // *Deze browser is nu aangemeld als …*, which can name somebody else.
  'login.noOrganisation.signedInAs': 'U hebt zich aangemeld als {email}.',
  'login.noOrganisation.ask': 'Toegang aanvragen',
  'login.noOrganisation.already':
    'Al aangevraagd? Dan wacht u tot wij, of een eigenaar van uw organisatie, u toegang geven.',
  'login.noOrganisation.already.why':
    'Nogmaals aanvragen helpt niet: een tweede aanvraag terwijl de eerste openstaat, wordt niet dubbel vastgelegd.',
  // ---- Een uitnodiging beantwoorden (workplan 0099) — zie het Engelse blok. ----
  'invite.title': 'U bent uitgenodigd',
  'invite.subtitle': 'Wilt u migreren?',
  'invite.none': 'Er wacht niets op u.',
  'invite.asRole': 'als {role}',
  'invite.invitedBy': 'Uitgenodigd door {email}',
  'invite.invitedBy.named': 'Uitgenodigd door {name} ({email})',
  'invite.leavesOwn':
    'U hebt een eigen organisatie, waar nog niets in staat. Een account kan maar bij één organisatie horen: als u hier meedoet, verlaat u uw eigen organisatie en kunt u die niet meer openen.',
  'invite.accept': 'Meedoen',
  'invite.joining': 'Bezig toe te treden…',
  'invite.decline': 'Afwijzen',
  'invite.skip': 'Nu niet',
  'invite.skipHelp': 'Kiest u nu niet, dan vragen wij het opnieuw bij uw volgende aanmelding.',
  'invite.skipHelp.why':
    'Afwijzen wordt vastgelegd, en alleen eigenaren en beheerders van de organisatie kunnen u opnieuw uitnodigen.',
  'invite.confirmDecline': 'De uitnodiging van {name} afwijzen? Alleen {name} kan u opnieuw uitnodigen.',
  'somebodyElse.title': 'Iemand anders heeft zich aangemeld',
  'somebodyElse.now':
    'U was aangemeld als {you}. Deze browser is nu aangemeld als {other}, dus deze pagina is gestopt.',
  'somebodyElse.somebody': 'iemand anders',
  'somebodyElse.goOn': 'Verder als {other}',
  'somebodyElse.signIn': 'Aanmelden als {you}',
  'somebodyElse.signInHelp': 'Daarmee meldt u {other} af in deze browser.',
  // "Aanvaarden", the texts' own word (terms §1, Alpha §2 and §11, privacy
  // §4.4), and "afmelden", the nav's: the pair of "aanmelden" (the owner,
  // 2026-10-18; "uitloggen" from the review of 2026-09-29 until then).
  'acceptance.title': 'Voordat u begint',
  'acceptance.changedTitle': 'De teksten zijn gewijzigd',
  'acceptance.lead': 'Lees deze teksten. Ze zeggen wat we met uw accounts en uw gegevens doen.',
  'acceptance.short.title': 'In het kort',
  'acceptance.short.free': 'Het is gratis. Er wordt niets in rekening gebracht.',
  'acceptance.short.backups':
    'Wij maken geen back-ups van onze eigen gegevens. Houd uw oude account dus aan tot u hebt gecontroleerd wat er is aangekomen.',
  'acceptance.short.weeks':
    'De Alpha duurt een paar weken. Wij mailen u minstens 7 dagen voordat de Alpha eindigt of opnieuw begint.',
  'acceptance.short.after':
    'Na de Alpha gelden nieuwe voorwaarden. Aanvaardt u die niet, dan sluiten wij uw account en wissen wij 7 dagen later wat wij bewaren.',
  'acceptance.short.stays': 'Wat naar uw nieuwe aanbieder is gekopieerd, blijft daar staan.',
  'acceptance.list': 'De teksten om te aanvaarden',
  'acceptance.doc.alpha': 'Voorwaarden voor de Alpha',
  'acceptance.doc.privacy': 'Privacyverklaring',
  'acceptance.doc.terms': 'Servicevoorwaarden',
  'acceptance.version': 'versie {version}',
  'acceptance.newVersion': 'nieuwe versie',
  'acceptance.changed': 'Een of meer teksten zijn gewijzigd sinds u ze voor het laatst aanvaardde.',
  'acceptance.record': 'We leggen vast welke versie van elke tekst u hebt aanvaard, in welke taal, en wanneer.',
  'acceptance.kept.intro': 'Wat u in deze organisatie hebt aanvaard, en wanneer.',
  'acceptance.kept.on': 'U hebt versie {version} aanvaard op {day}.',
  'acceptance.kept.version': 'U hebt versie {version} aanvaard.',
  'acceptance.accept': 'Allemaal aanvaarden',
  'acceptance.accepting': 'Bezig met vastleggen…',
  'acceptance.notNow': 'Nu niet, afmelden',
  'acceptance.notNow.says':
    'Met Nu niet wordt u afgemeld. Er wordt niets vastgelegd en wij vragen het de volgende keer opnieuw.',
  'acceptance.notCurrent':
    'Deze teksten zijn gewijzigd terwijl deze pagina openstond. Lees de huidige versies en aanvaard die.',
  'acceptance.checking': 'Uw account wordt gecontroleerd…',
  'acceptance.readFailed': 'Uw account kon niet worden gelezen.',
  'acceptance.retry': 'Opnieuw proberen',
  'acceptance.fault.read': 'Er ging bij ons iets mis. Probeer het later opnieuw, of schrijf ons.',
  'acceptance.fault.record': 'Uw aanvaarding is niet vastgelegd: iets ging fout bij ons, probeer het opnieuw.',
  'acceptance.unreachable': 'De dienst was niet bereikbaar. Controleer uw verbinding en probeer het opnieuw.',
  'acceptance.forbidden':
    'Dit account heeft geen toegang tot deze organisatie. Meld u af en meld u opnieuw aan met het account waarmee u bent uitgenodigd.',
  'acceptance.refused':
    'Er is niets opgeslagen: de voorwaarden waren nog niet aanvaard. Probeer het opnieuw zodra u ze hebt aanvaard.',
  // ---- Asking for access (workplan 0093) ----
  'access.title': 'Toegang aanvragen',
  'access.intro':
    'Voorlopig op uitnodiging.',
  'access.email': 'E-mailadres',
  'access.emailHint': 'Wij sturen ons antwoord naar dit adres.',
  'access.name': 'Uw naam',
  'access.organisation': 'Organisatie',
  'access.optional': 'optioneel',
  'access.note': 'Wat wilt u migreren?',
  'access.noteHint': 'Ongeveer hoeveel postvakken en bestanden, hoe groot, en waarvandaan; één zin is genoeg.',
  'access.answers.from': 'Weg bij {name}',
  'access.answers.noFrom': 'Migreren',
  'access.answers.provider.google': 'Google',
  'access.answers.provider.microsoft': 'Microsoft 365',
  'access.answers.provider.apple': 'Apple iCloud',
  'access.answers.provider.dropbox': 'Dropbox',
  'access.answers.provider.box': 'Box',
  'access.answers.provider.other': 'een andere aanbieder',
  'access.answers.photos': 'Foto’s',
  'access.answers.who.individual': 'voor één persoon',
  'access.answers.who.family': 'voor een huishouden',
  'access.answers.who.sme': 'voor een bedrijf',
  'access.tier': 'Welk pakket zou passen?',
  'access.tierHint': 'Een inschatting volstaat, want het pakket volgt wat u werkelijk kopieert.',
  'access.tierUnsure': 'Nog niet zeker',
  'access.tier.free': 'Gratis',
  'access.tier.small': 'Klein',
  'access.tier.medium': 'Middel',
  'access.tier.large': 'Groot',
  'access.submit': 'Aanvraag versturen',
  'access.submitNeeds': 'Vul eerst uw e-mailadres in.',
  'access.shownBack': 'Ons antwoord gaat naar {email}. Controleer of dat klopt.',
  'access.sending': 'Versturen…',
  'access.sent': 'Dank u. Wij hebben uw aanvraag ontvangen.',
  'access.sent.answer': 'Wij sturen ons antwoord naar het adres dat u invulde.',
  'access.sent.wrong': 'Klopte het adres niet?',
  'access.sent.again': 'Verstuur het formulier opnieuw',
  'access.sent.when':
    'Uw aanvraag wordt beoordeeld, veelal binnen een dag. Is het antwoord ja, dan staat in de mail een link om uw account aan te maken.',
  'access.sent.meanwhile': 'Om te lezen terwijl u wacht:',
  'access.failed': 'Versturen is niet gelukt:',
  'access.checkFields': 'Controleer wat u invulde, te beginnen met het e-mailadres.',
  'access.privacy':
    'Wij bewaren wat u hier invult om uw aanvraag te beoordelen en u te antwoorden. Met een aanvraag maakt u nog geen account aan. Wij bewaren dit zolang uw aanvraag openstaat. Wijzen wij uw aanvraag af, dan verwijderen wij uw gegevens 30 dagen na ons besluit. Laten wij u toe, dan horen de gegevens bij uw account en worden ze samen met dat account gewist.',
  'access.backToSignIn': 'Hebt u al een account? Aanmelden',
  'access.trap': 'Laat dit veld leeg',
};
