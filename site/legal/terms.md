<!-- Copyright 2026 The Ownpace authors (Apache-2.0) -->
<!--
  NUMBERING RESTARTED AT 1.0 (the owner, 2026-10-14: "go on the 1.0 reset"). No tester had
  accepted any number yet, so the first version testers accept is 1.0, with these words.
  The numbers below (1.2 to 1.6) are the drafts' history, kept for the record; git holds the
  texts. A change of words after the first tester accepts takes a new number again: 1.1, 1.2,
  and so on. Until then the words are edited in place under 1.0 (the owner, 2026-10-21: "no-one
  accepted the terms so far, so keep them on version 1.0").

  Still 1.0, edited in place on 2026-10-19, on the owner's approval: §2's first bullet names the
  two deletion switches as the app's Deletions page names them since workplan 0156 T6: *deleting
  by hand* / *handmatig verwijderen* (was *applying deletions* / *het toepassen van
  verwijderingen*) and *the automatic removal of moved files' old copies* / *het automatisch
  verwijderen van oude kopieën van inmiddels verplaatste bestanden* (was *auto-applying
  relocations* / *het automatisch toepassen van verplaatsingen*); workplan 0159 §5 item 24. Same
  switches, both still off by default, the same promise. #1639 numbered these words 1.1, because
  1.0 was final and pinned; on 2026-10-21 the owner put them back under 1.0, as no tester had
  accepted any version, in both languages, LEGAL_VERSIONS and ACCEPTED_WORDS.

  Still 1.0, edited in place on 2026-11-25, on the owner's word (workplan 0173 Q4, verbatim:
  "terms or the privacy policy: no one but me accepted then, so change them and stay on 1.0"):
  §2's first bullet no longer names *deleting by hand* / *handmatig verwijderen* as a switch,
  because alpha.21 removes that switch (ADR-0024 gate 1, workplan 0173 §10, the owner's choice
  (a)). Nothing is deleted at the target unless the customer approves it on the migration's
  *Deletions* page: each deletion, or a list after one confirmation that names how many. *The
  automatic removal of moved files' old copies* stays a switch, off by default. The promise is
  the same: nothing at the source, nothing at the target without the customer's own approval.
  The Last updated line moved to 2026-11-25, in both languages; ACCEPTED_WORDS re-pins both
  files under 1.0. The Dutch now says *bestemming* for the target throughout, where it said
  *doel*: *in uw bestemming* and *in uw nieuwe bestemming* in that bullet, *nieuwe bestemming*
  and *bestemmingsaccount* (paired with *bronaccount*) in the rest of §2, in §7 and in §10. That
  is the owner's read of the Dutch, 2026-11-25 ("All 8: yes"). The English is unchanged there.
-->
<!--
  FINAL — v1.3, 2026-10-05 (the date on the Last updated line moves to the
  day the owner's final-text pull request merges). Drafted 2026-09-28 for the
  owner's review first (this briefing began with v1.1, 2026-08-30). This
  comment never renders (the site generator strips HTML comments); it is the
  briefing for the reviewing lawyer. terms.nl.md mirrors this file section
  for section.

  The owner's final-text pull request (0139 Status, 2026-10-05) took the
  draft words off the Version line, set LEGAL_DRAFTS to false, and pinned
  the words in ACCEPTED_WORDS (scripts/a-version-the-tester-accepted.unit.test.ts).
  From then on every change gets a new number. It also changed, under 1.3:
  §11's closing sentence, said as the code does it (precondition B, below;
  the owner: "Reword to match the code"). §13 is unchanged; the note above
  the Dutch page now carries its exception (question 15; the owner:
  "English governs, with the exception"). The lawyer: "Lawyer is fine, we
  move forward. Finalize what is left." (the owner, 2026-10-05), read as the
  Alpha on the owner's own approval, with the lawyer's pass before the first
  paid tier; the questions below stay the lawyer's brief.

  v1.4, 2026-10-10: the owner's own text review, made in the Dutch and
  conformed into this file. Plainer words throughout, tasks named among what
  is migrated, and these changes in substance, each the owner's: §1 someone
  accepting for an organisation accepts for everyone in it (no longer "you
  confirm you may bind it"); §4 "we do not sell your data" in place of the
  general AI-training sentence (privacy keeps the narrower one Google requires, for
  Google user data); §5 the exception to
  telling first is "the law or the situation"; §6 Free keeps its numbers and
  may change, as a change under §12; §8 the twelve-month confirmation and
  "a year never renews as another year" kept (the owner's answers of that
  day); §11 said as the code does it, in the owner's words; §15 addressed to
  "Ownpace (Archico B.V.)", the signature line kept. 1.3 had been final since
  2026-10-07, so the words take a new number.

  v1.5, 2026-10-11: §7 only (workplan 0111, slice 7e). The express request
  to begin within the 14 days is no longer a confirmation step before the
  first migration but one sentence beside the order button, wherever a paid
  tier is ordered (the data ceiling, Start, a tier picked above the agreed
  one): by ordering, the consumer asks us to begin at once, and a withdrawal
  then costs the part already provided, in proportion to the agreed price,
  and no more. The order's confirming email repeats it (article 8(7) of the
  Consumer Rights Directive). The owner: "i do not want the tickbox, everyone
  who agrees with the terms would normally start within 14 days". The
  withdrawal function's name is now the app's own words, *Withdraw from
  contract here* (article 11a; the owner, 2026-10-05). For the lawyer:
  whether one sentence beside an order button labelled "Order with
  obligation to pay" is an express request under articles 7(3) and 8(8);
  and the proportionate amount, read pro rata temporis after CJEU C-641/19
  (PE Digital), as slice 7b bills it. The lawyer agreed (the owner,
  2026-10-11: "Lawyer agreed"). Precondition C below is built with this
  version.

  v1.6, 2026-10-12: §8 only (workplan 0111 T11; ADR-0014, Amendment
  2026-10-12). Closing the account while credit is left ends what is left
  of it; until 1.5 the credit kept paying for the months used after a
  cancellation. The owner, choosing between that and a credit that lapses
  after the twelve months: "(i) with A", the credit kept while the account
  stays, ended by closing it. And a year's credit in plain words: each month
  pays half the monthly price of the tier it used, a month on Free nothing
  (the owner: "Credit with plain words"). For the lawyer: question 27, now
  whether credit may end when a consumer closes the account.

  Where things stand on 2026-09-28:

  - The lawyer's pass (workplan 0139 T1) is deferred by the owner: "legal:
    keep as is for now" (2026-09-27). The owner took the Alpha conditions
    (alpha.md) as version 1.0 without it. They stay 1.0 while they are edited,
    until the first tester accepts them (alpha-version-number (a)).
  - The Alpha conditions are an addendum to these terms. Their §2 sets aside
    §6, §7, §8, §15, and the notice periods in §11's second paragraph, during
    the Alpha, and says the conditions prevail where they differ. It keeps
    §11's export. For the new conditions after the Alpha, their 7 days
    replace §12's 30 days, and their §2 says so (alpha-s11-notice (a)). Their
    §4 says that §10 still applies (alpha-s4-liability (a)). They cite §6 to
    §12 and §15 by number, and "§11, second paragraph". So no section and no
    paragraph of §11 moves.
  - The Alpha is free, invite-only, and for households only: "tester:
    households only for now." (0139 open question 6, 2026-09-28). Every tester
    takes part as a consumer, and the Alpha is in Dutch (0139 D2); where
    testers live is not recorded, and questions 14 and 15 turn on it. The
    data-processing agreement is part of no Alpha contract.
  - On 2026-09-28 the owner answered all 71 questions on the answer page. This
    revision applies every answer that names the terms. Each question below
    says which answer settled it: its id on the answer page and the option
    chosen, for example rec-address (c). Final or the lawyer: "park them in
    PR that i will review." So these terms stay a draft, in the pull request,
    for the owner's own review; the lawyer's pass stays deferred, and the
    Version line changes only when the owner approves the text. Nothing was
    published, so the version stays 1.3, edited in place.

  Before the draft marker comes off the Version line, these must be true, or
  the sentence that relies on them must change:

  A. §1: when a tester creates their account, the app shows these texts with
     their version numbers and asks them to accept. It records which version
     of each text they accepted, and when. The texts can be saved or printed
     from this site. The owner chose this route (terms-acceptance-route (b)):
     "People that are accepted in the Alpha do need to create a login for the
     app, accepting fits in there and should record what time/version the
     accepted of what document." The screen is 0139 T3, built 2026-09-28:
     while live's OWNPACE_STAGE=alpha, the app shows the three texts with
     their versions after sign-in, records the version of each, the language
     and the time, and refuses to store any access (adding a connection,
     giving one a new key, creating a migration) until the current versions
     are accepted. The site build renders the Alpha conditions since then.
     Served since 2026-10-28: live runs alpha.2 with WWW_LIVE=true, and the six texts on
     www.ownpace.eu read 1.0, dated 2026-10-19, on 2026-10-29 (0139 Status, 2026-10-29).
     (Was: still to do: the texts must be served, live's WWW_LIVE being false.)
  B. DONE BY REWORDING (2026-10-05; the owner, asked to reword it or build the rest first: "Reword
     to match the code"). §11, the Alpha conditions §10 and privacy §9 now say what the code does:
     no new work starts, work already running finishes what it is doing and stops, a pass can carry
     on for about fifteen seconds and then finishes what it began, and a daily check already under
     way can read, once, a whole Microsoft 365 organisation's list of mailboxes, and the list of its
     distribution lists and groups with their members' addresses (said so in review the same day;
     the first wording named only the lists, not the members). Since the same review the app's own
     refusal for a closed organisation, and the API's answer to DELETE /api/tenants/:id, say that
     no new work starts too, where they said that nothing uses the access. The comment beside §11
     has the code, with file and line. The DPA's Annex A, unpublished,
     still says the old sentence and is corrected with the DPA's one pass before the first business
     customer. What it said before, kept for the record: Not fully done: §11's "From the moment your
     account is closed, nothing uses the access you gave us.", which the Alpha conditions §10,
     privacy §9 and the DPA's Annex A promise too. Since #1320 (d7868276, 0085 T2, 2026-09-28),
     merged into this branch in c1413b53, nothing new starts: the sync tick starts no pass for a
     closed organisation, a pass already queued halts before it builds any credentials, the
     credential builders refuse, and every door that would start work or use the access answers 409
     account_closed. Work already running when the account closes is not all stopped. The close asks
     the orchestrator to cancel only the runs whose row names the orchestrator's run, which only a
     sync pass records, and a request that fails is only logged (apps/api/src/close-account.ts). A
     sync pass stops starting new items within about fifteen seconds and finishes the ones it has
     begun (2026-09-29: it hears the close from inside a data type too); a discovery stops at the
     latest before its next data type, so it reads to the end of the one it is on. A verification or
     a confirmation already running reads the accounts to its end, with the readers it built before
     the close (run-verification.ts, run-confirmation-pass.ts). To make the sentence true: the close
     stops those too (their runs record the orchestrator's reference and the close cancels them, or
     they check the close between steps), or the owner rewords the sentence to what the code does.
     The comment beside §11 says so in both languages.
  C. BUILT (2026-10-11, workplan 0111 T7: slices 7c and 7e). §6's order
     button says "Order with obligation to pay" at every yes; §7's request to
     begin is one sentence beside it (1.5), recorded with the yes; the
     confirming email goes after each order; "Withdraw from contract here" is
     on the Billing page. What it said before: Settled
     (terms-unbuilt-paid-steps (a)): §6 and §7 keep the order button, the
     confirmation before the first migration, the confirming email and
     "Withdraw from contract" in the app, though none of them is built. They
     are built before the first paid tier. Both sections are set aside during
     the Alpha, but they are rendered, so a tester can read of steps that are
     not there. This is a condition for the first paid tier, no longer for
     the draft marker.
  D, E, F. Done: §13's language rule is v1.2's again (question 15 keeps the
     alternatives); privacy 1.2 §4.5 states the three reading exceptions for
     every provider; the README's "What must stay true" names both switches.

  What changed in v1.3 (2026-09-28), in both languages. The owner's answers
  of 2026-09-28 are folded in, each named by its id:

  1. §1: the first paragraph names Archico B.V., trading as Ownpace
     (fact-trademark (b)), its KvK number and its VAT number (fact-vat (a)).
     It gives no address during the Alpha (rec-address (c)), and says we
     correspond by email; a comment beside it says the address returns. The
     second paragraph was "By creating an account or using the service you
     accept these terms". It now says the contract is these terms, the
     commitments the privacy policy makes (terms-s4-privacy-part-of-contract
     (b)) and any additional conditions shown with them; that during the
     Alpha the Alpha conditions also apply and prevail; that the app shows
     the texts, with their versions, when the account is created, asks for
     acceptance, and records the version of each text and the time
     (terms-acceptance-route (b); precondition A); and that a person who only
     follows a progress link, or grants access through a link a customer
     sent, does not become a party. Why: our reviewer reads standard terms as
     binding a consumer only if they could read them before or when the
     contract was made; "using the service" also reached people who never
     contract with us.
  2. §2, first bullet: names both switches, applying deletions (per item) and
     auto-applying relocations (ADR-0031: opt-in, off by default, unattended,
     files only, deletions never). It said deletion at the target happens only
     "item by item". Last bullet: copying is meant to end; a migration that
     keeps copying after the switch-over (the continuous lane, ADR-0014's
     amendment of 2026-09-10) still counts as a running migration. It said
     keeping a copy in step afterwards "is a new migration you configure".
     The English says "switch over" throughout, as the Dutch "overstappen".
  3. §3: the customer answers for what they do under the account, and for
     sign-in details they shared or did not protect with reasonable care;
     what goes wrong on our side, including the sign-in service we run
     ourselves, is ours (kept: terms-s3-responsibility (a)). It said the
     customer is responsible "for what happens under your account". New: 18
     or older (terms-s3-minimum-age (b)).
  4. §4: the privacy policy "explains how; the commitments it makes to you
     are part of this contract" (terms-s4-privacy-part-of-contract (b)). It
     said the policy "forms part of these terms". The reading exceptions
     point at privacy §4.5 and §6, and name a screenshot or text sent with a
     problem report.
  5. §6: a price change for an existing subscription is a §12 change, with
     the right to cancel before it applies; a paid tier only after a button
     that says the order carries an obligation to pay (precondition C). "No
     quote-gating" is now plain words.
  6. §7: the express request is a confirmation in the app, confirmed by
     email, not something creating a migration counts as; the app gets a
     withdrawal function beside the email route (precondition C). "Setup work
     already done counts as part of what was provided" is removed until
     question 17 is answered. Dutch "direct" is now "onverwijld".
  7. §8: the Dutch restores "periodically" ("geregeld") and puts the click
     with the customer. The English is only rewrapped.
  8. §9: the maintenance promise is for planned maintenance that interrupts
     migrations; the lack of an uptime guarantee does not limit statutory
     rights when the service does not conform.
  9. §10: split into consumers and business customers. Consumers: liable as
     the law provides, no cap. Business customers: the twelve-month cap and
     no indirect loss, as before; the cap also covers claims about data
     protection between us and the business customer (dpa-q6-liability-cap
     (a)). No limit covers intent or deliberate recklessness by us or our
     management, death or personal injury, the rights the GDPR gives the
     people whose personal data it is, or anything else the law does not let
     us limit. That clause said "your right to compensation under the GDPR",
     which left a business customer's data-protection claims without a cap.
     The last sentence now says the source account is the way never to need
     §10.
  10. §11, first paragraph: was "On closure we delete your credentials and
      your migration ledger". That contradicted the owner's decision, "stored
      access after finished migration: keep until deleted or closes." (0139
      open question 3 (a), 2026-09-28), the Alpha conditions §10 and the code,
      which erases at the end of the window the customer chose. It now says:
      close by writing to support@; choose erasure at once or after 7, 30 or
      90 days (the code's windows); we confirm the closing and the erasure
      date; nothing uses the access from closing (precondition B); at
      erasure, credentials destroyed, access revoked where the provider
      allows it, ledger deleted, as privacy §9 describes. Second paragraph:
      its notice periods and export stay where the Alpha conditions §2 cite
      them; added that we say why before ending for a serious breach, as §5
      does, and refund a prepaid part if we end the terms (kept:
      terms-s11-ending-reasons-refund (a)). The export is of the migration
      records (what was copied, what could not be, and why), made on request
      (terms-s11-export (a)). It was "everything the service holds about your
      migrations".
  11. §12: changes only for a stated kind of reason, and "a change to the
      service or its prices" is now "a new feature, a change in our costs"
      (terms-s12-reasons (b)); the customer may end the contract at no cost
      before a change takes effect; a consumer may also end it within 30 days
      after a change that makes the service clearly worse; where we ask for
      explicit acceptance, carrying on is not acceptance, as the Alpha
      conditions §11 ask for the new conditions (kept: terms-s12-consumer-exit
      (a)).
  12. §13: consumers go to the court the law makes competent; only business
      customers go to the court in Overijssel (kept: terms-s13-forum (a)).
      Complaints: if we cannot solve it together, we say by email which
      dispute body could deal with it and whether we take part (kept:
      terms-s13-dispute-body (a)); ConsuWijzer is named for Dutch consumers.
      Language: unchanged from v1.2 (question 15).
  13. §14: a transfer to a successor does not reduce the customer's rights,
      is told in advance, and a consumer may end the contract at no cost
      before it takes effect (kept: terms-s14-transfer (a)).
  14. Dutch only: the header box ("niet onder deze voorwaarden"), §6's word
      choices ("afgeleid van", "voor het hoogste pakket"), "via" in §3 and
      §10, and §15 "onze overeenkomst", as the statutory Dutch model form
      reads (please confirm).
  15. The Version line keeps its draft marker and drops the repository path
      public readers could see.
  16. §15: the model form is addressed to Archico B.V. by email only during
      the Alpha (rec-address (c)); a comment says the address returns there.

  The v1.3 changes that widen the owner's exposure rest on our reviewer's
  reading of consumer law, which nobody has verified here. On 2026-09-28 the
  owner kept each of them; the lawyer confirms. The old wording is beside
  each:

  - §3 (terms-s3-responsibility (a)). Was: "You are responsible for your
    credentials and for what happens under your account."
  - §10. Consumers: no cap (the owner's "yes", question 13). Business
    customers: one cap, data-protection claims between us included
    (dpa-q6-liability-cap (a)). Was: one cap for everyone, "the amount you
    paid us in the twelve months before the claim", with the consumer
    carve-out of v1.1.
  - §11, second paragraph (terms-s11-ending-reasons-refund (a)). Was: no
    reasons before ending for a serious breach, and no refund.
  - §12 (terms-s12-consumer-exit (a)). Was: notice, and carrying on is
    acceptance (question 16).
  - §13 (terms-s13-forum (a); terms-s13-dispute-body (a)). Was: Overijssel
    for everyone, with the consumer's own courts kept (questions 14 and 24).
  - §14 (terms-s14-transfer (a)). Was: "We may transfer them to a successor
    of the business." (question 21).

  Questions for the lawyer (and the owner where marked), new in v1.3. Where
  our reviewer cited a rule, it is given as their reading, not verified here.
  ANSWERED marks the owner's answer of 2026-09-28. What follows "Left for the
  lawyer" is still open:

  12. OWNER: how is acceptance recorded for the Alpha? ANSWERED:
      terms-acceptance-route (b), a screen in the app when the account is
      created (precondition A). Whether these terms are final without the
      lawyer's pass: "park them in PR that i will review." Left for the
      lawyer: is a screen in the app that shows each text, with the texts
      saved or printed from this site, the reasonable opportunity to read
      them that standard terms need (art. 6:233(b) and 6:234 BW)?
  13. §10: is the consumer clause right with no cap at all? The reviewer's
      alternative is a consumer cap with a floor (the greater of what was paid
      in twelve months and a fixed sum, which would be a new placeholder; not
      added here, because it needs an owner's number and a README row).
      Does a free trial of a few weeks justify any cap for ordinary negligence
      towards a consumer? The reviewer reads a zero cap as a total exclusion,
      on the grey list, and a rescue clause ("to the extent the law allows")
      as not saving it. ANSWERED: asked whether §10 keeps no cap towards
      consumers, as drafted, and whether the English governs or both
      languages count, the owner answered "yes". We read that as keeping §10
      as drafted: towards consumers no cap, liable as the law provides. This
      is our reading of a one-word answer to a two-part question; the owner
      may correct it in the pull request. The Alpha conditions §4 now say
      that §10 still applies (alpha-s4-liability (a)). A business customer's
      data-protection claims fall under their cap (dpa-q6-liability-cap (a)).
      Left for the lawyer: the questions above; and whether "the rights the
      GDPR gives the people whose personal data it is" keeps a data subject's
      own claim (GDPR art. 82(1)) free of any cap, while the cap covers a
      business customer's claims against us, a recourse claim under art.
      82(5) included.
  14. §13: the forum. ANSWERED: v1.3 kept (terms-s13-forum (a)). Left for the
      lawyer: the reviewer reads the old clause as void against consumers
      (black list, forum clauses); confirm that, and the wording for business
      customers (was question 9).
  15. §13: language. ANSWERED 2026-10-05: "English governs, with the
      exception". §13 is unchanged, and translationNote in site/copy.mjs now
      ends ", behalve waar dwingend consumentenrecht anders bepaalt", so the
      note says what §13 says. Left for the lawyer: whether that can stand
      for a Dutch-first Alpha, below. What the question said: The text keeps
      v1.2's rule: the English governs, except
      where mandatory consumer law provides otherwise. The note above the
      Dutch privacy and terms pages says the first half only (the mismatch at
      the end of this question). Can that stand for a Dutch-first Alpha
      whose testers read Dutch? The alternatives: the Dutch
      governs for Dutch consumers, or for the Alpha; or, as the first draft of
      1.3 proposed, "These terms are published in Dutch and English, and both
      texts count. If they differ, the reading more favourable to you applies.
      For business customers, the English text governs." / "Deze voorwaarden
      verschijnen in het Nederlands en het Engels, en beide teksten gelden.
      Verschillen ze, dan geldt de uitleg die voor u het gunstigst is. Voor
      zakelijke klanten is de Engelse tekst beslissend." Any of these changes
      translationNote in site/copy.mjs in the same change: the note is shared
      by the privacy and terms pages, so it becomes a note per page, or
      neutral words. The Alpha conditions have no language clause of their
      own. The owner's "yes" (question 13) is read as keeping §13 as drafted:
      the English governs, except where mandatory consumer law provides
      otherwise. It is our reading, which the owner may correct in the pull
      request; whether the rule can stand for a Dutch-first Alpha is still
      this question. One mismatch to fix whichever way it goes: the note
      above the Dutch privacy and terms pages says only "Bij verschillen is
      de Engelse versie de tekst die geldt." It does not carry §13's
      exception; adding ", behalve waar dwingend consumentenrecht anders
      bepaalt" to translationNote in site/copy.mjs would make the two agree.
  16. §12: are the reasons and the right to end enough? ANSWERED: the list is
      narrower (terms-s12-reasons (b)). "A change to the service or its
      prices", the change itself rather than a reason for it, is now "a new
      feature, a change in our costs". The consumer's extra right to end, and
      "carrying on is not acceptance" where we ask for acceptance, stay
      (terms-s12-consumer-exit (a)). For the new conditions after the Alpha,
      the Alpha conditions §2 now say that their 7 days replace §12's 30
      (alpha-s11-notice (a)). Left for the lawyer: as we read the
      unfair-terms rules (Directive 93/13/EEC, annex point 1(j)), a
      unilateral change needs a valid reason specified in the contract. Is
      the list now specific enough, and can deemed acceptance by carrying on
      rest on it? Is 7 days' notice valid for the step to the new conditions,
      given that it needs explicit acceptance and non-acceptance ends in
      closure, not in a paid continuation (the Alpha briefing asks the same)?
  17. §7, before any paid tier: is the confirmation step strong enough as the
      express request? The reviewer reports that since 19 June 2026 a distance
      contract made online needs a withdrawal function on the interface
      (Directive (EU) 2023/2673); confirm. How does a one-off setup fee sit
      inside "proportionate" (the reviewer cites CJEU C-641/19)? When a Tiny
      customer moves to a paid tier, do the 14 days start when they agree to
      pay? The consumer-safe sentence would be "If you move from Tiny to a
      paid tier, the 14 days start when you agree to it"; not added. ANSWERED:
      left for the lawyer's pass before the first paid tier
      (terms-paid-tier-lawyer-checks (a)).
  18. §6, before any paid tier: the route for a price change, and the order
      button. Right as written? ANSWERED: left for the lawyer's pass before
      the first paid tier (terms-paid-tier-lawyer-checks (a)).
  19. §9: is "does not limit your statutory rights" enough? After the Alpha,
      must connecting an Experimental source (Alpha conditions §7) carry a
      separate confirmation, if the service is paid? ANSWERED: left for the
      lawyer's pass before the first paid tier (terms-paid-tier-lawyer-checks
      (a)).
  20. §3: the minimum age. ANSWERED: 18 or older (terms-s3-minimum-age (b)).
      The permission route for 16 and 17 is gone, and with it the question of
      a contract with a minor (art. 1:234 BW). A younger family member takes
      part through a parent's account and a grant link; privacy §12 stays as
      it is. Left for the lawyer: confirm.
  21. §14: may a consumer contract say in advance that we may transfer it to
      a successor? The owner kept v1.3's protections (terms-s14-transfer
      (a)); the question stands.
  22. §1: the entity line.
      - The name. ANSWERED: fact-trademark (b), "Add it now; the KvK already
        shows it". §1 says "Archico B.V., trading as Ownpace" / "Archico
        B.V., handelend onder de naam Ownpace". No KvK extract was seen here.
        TRADEMARK.md records the registration (filed 2026-08-30 as application
        1556706), so since 2026-12-23 the texts may use ® and "registered
        trademark"; the site's footer says it.
      - The VAT number. ANSWERED: fact-vat (a). §1 prints it as the owner
        wrote it. The owner: "VIES might validate it only without dots/spaces,
        but in legal document that doesnt mater."
      - The address. ANSWERED: rec-address (c), "Leave the address out during
        the Alpha". §1 names Archico B.V., its KvK number, its VAT number and
        support@ownpace.eu, and says we correspond by email; §15's form names
        Archico B.V. and the email address. The address returns in §1 and in
        the §15 form before the first paid tier, or sooner if the lawyer's
        pass asks for it. Left for the lawyer (our reading, not verified
        here): BW 3:15d (the e-Commerce Directive's art. 5) asks a provider of
        an information society service for its geographic address of
        establishment, and a free service offered as part of an economic
        activity is one (CJEU C-291/13 Papasavvas, C-484/14 Mc Fadden). So
        leaving it out probably breaks 3:15d, even for an invite-only Alpha,
        and it hides nothing: the KvK register publishes a B.V.'s
        vestigingsadres. For paid consumer tiers, BW 6:230m asks for the
        geographic address, a telephone number and an email address before
        the contract, and §15's model form asks for the trader's geographic
        address. A postbus alone is probably not a geographic address. Does
        "We correspond by email" read as making email the only valid channel
        for a consumer's notices, which may be an unreasonably onerous term
        (BW 6:233, 6:236-237)? A letter that arrives still counts.
      - The telephone number. ANSWERED: terms-s1-telephone (a), email only
        for now. Left for the lawyer, before the first paid tier: must a
        number be given (BW 6:230m)? A number would need a new placeholder
        and a README row.
  23. §4: the privacy policy in the contract. ANSWERED: only its commitments
      (terms-s4-privacy-part-of-contract (b)). §4 takes the reviewer's
      sentence, and §1 names "the commitments the privacy policy makes to
      you". Left for the lawyer: confirm. The policy does not mark which of
      its sentences are commitments, so an update under privacy §13 alone
      may still change one.
  24. §13: complaints. ANSWERED: a dispute body is named case by case, and
      the owner joins none now (terms-s13-dispute-body (a)). Left for the
      lawyer: does the duty to name one reach a free contract? And old
      question 5.
  25. ANSWERED: updates during the Alpha are not announced one by one, and
      the Alpha conditions §5 say so (alpha-s5-updates (a)). §9 is unchanged.
  26. ANSWERED: §11's export is of the migration records (what was copied,
      what could not be, and why), made on request (terms-s11-export (a)).
      The Alpha conditions §2 keep it. The owner: "draft the export function
      in a workplan". Workplan 0155 builds it; until then the export is
      made by hand.
  27. §8: a year paid ahead (2026-10-04; ADR-0014, Amendment 2026-10-04).
      The owner chose "no refund, and month to month after the year", and,
      for what is left at the year's end, that "it keeps paying for later
      months until it runs out, also after the first year, and is never
      refunded" (the options as put; ADR-0014 quotes both answers). So §8
      now says: a year is billed at its start, at six months' price, as credit
      that each month of the year draws at half its tier's monthly price; it
      is not refunded, in whole or in part; what is left when the year ends
      pays the months after it, at their monthly price, until it runs out;
      a customer who cancels while credit is left keeps using it until it
      runs out, and nothing is billed after it; and a year never renews as
      a year. §8's twelve-month bullet: a year is the confirmation for its
      own twelve months only. The pricing page says the same in both
      languages. Left for the lawyer, before the first paid tier
      (terms-paid-tier-lawyer-checks (a)), with old questions 3 and 8: may
      prepaid credit be kept from a consumer who cancels, beyond §7's
      withdrawal (art. 6:236 and 6:237 BW; Directive 93/13/EEC)? What is
      §7's proportionate amount for a year bought as credit: what its
      months drew, or a share of the year's price? The app bills the days
      used as a share of the year's price (0111 T11), as art. 14(3) of the
      Directive reads to us ("on the basis of the total price agreed"). The
      owner asked, 2026-10-12, whether a year withdrawn from should pay at
      least the monthly price for the days it was used, and chose the year's
      rate. Since 1.6, closing the account ends the credit left (the owner,
      2026-10-12: "(i) with A"): may it, for a consumer? And may the credit run
      with no end date, or must it have one; is what is left lost when the
      customer closes the account (§11)?
  28. §6: the tiers of 2026-10-04 (ADR-0014, Amendment 2026-10-04, evening).
      Free runs six migrations at the same time, up to 150 GB, at one pass
      a day; and a customer may choose a higher tier than their use needs,
      which is then the least they pay. Was: one migration at a time, up to
      250 GB; and the tier "not chosen from a menu". ANSWERED, 2026-10-05:
      the owner, "Question 28: ok": §6 stands as written. Left for the
      lawyer, before the first paid tier (terms-paid-tier-lawyer-checks (a)):
      does a chosen tier need its own order button (precondition C), and may
      a month that used less still bill the chosen tier?
      2026-12-06 (ADR-0014, Amendment 2026-12-06): plans are counted in
      people, and each person counts for 12 migrations at the same time. §6's
      Free bullet says "for one person, 12 migrations at the same time and up
      to 150 GB", where it said six; the rest of §6 is unchanged. Free gives
      more than before, so nothing a customer relied on is taken away.
  29. §7 and §8: billing in advance (2026-10-05; workplan 0111, decision
      6). The owner: "no, please invoice in advance of the month". What a
      month costs does not change; when it is invoiced does. §8 said
      "monthly in arrears", and now says: a month is invoiced on its first
      day, at the tier it starts on, and if it moves up to a higher tier,
      the difference for that month is invoiced when it does. §7 said "if
      nothing has been paid yet — billing is in arrears — we invoice the
      proportionate amount and nothing else", and now says the customer
      pays only the proportionate amount: what was invoiced above it is
      credited, what was paid above it refunded within 14 days. Left for
      the lawyer, before the first paid tier (terms-paid-tier-lawyer-checks
      (a)): may a month that moves up on its last day bill the higher tier's
      whole difference, and does invoicing in advance change what §7's
      proportionate amount is measured against?

  The questions of v1.1 and v1.2, with where each stands now:

  1. §6: prices VAT-inclusive; invoices to business customers state their own
     VAT treatment (Dutch VAT, intra-EU reverse charge on a validated VAT
     number, or supply outside the EU). ANSWERED: terms-s6-reverse-charge
     (a), a reverse-charge customer pays the published price minus the Dutch
     VAT in it, so every customer pays the same price before tax. §6 says so
     in one sentence when business customers are admitted, not before; the
     Alpha admits none. A sentence for then: "A business in another EU
     country with a validated VAT number pays the price without the Dutch VAT
     in it, and accounts for the VAT itself." / "Een bedrijf in een ander
     EU-land met een gevalideerd btw-nummer betaalt de prijs zonder de
     Nederlandse btw erin, en draagt de btw zelf af." §6's "What you see is
     what you pay" then needs the same care. The pricing page's last
     paragraph, which said VAT is added where it applies, now matches §6
     and the price table in both languages: "All prices include VAT." /
     "Alle prijzen zijn inclusief btw." (site/pages/en/pricing.md,
     site/pages/nl/prijzen.md). Left for the lawyer: does one sentence cover
     both audiences?
  2. §7: the consumer right of withdrawal (Directive 2011/83/EU; art. 6:230o
     BW ff.), with the proportionate amount on withdrawal (art. 6:230s lid 4
     BW). QUESTIONS: is the express request strong enough; how does the setup
     fee sit inside "proportionate"; and §15 adapts Annex I(B)'s (*)-markers
     into I/we-slashes for rendering reasons — acceptable? NOW: set aside
     during the Alpha; v1.3 rewrote the express request (question 17). Left
     for the lawyer's pass before the first paid tier
     (terms-paid-tier-lawyer-checks (a)). Whether the Alpha may set §7 and
     §15 aside for a service that costs nothing is also left for the lawyer
     (alpha-withdrawal-right (a)).
  3. §8: renewal for the Wet Van Dam: after an initial term, month to month,
     cancellable at any time, effective at the end of the month, for every
     customer. QUESTION: confirm the wording, and whether a discounted prepaid
     term fits it, §7 and art. 6:236/6:237 BW. NOW: set aside during the
     Alpha; left for the lawyer's pass before the first paid tier
     (terms-paid-tier-lawyer-checks (a)). Since 2026-10-04 the prepaid term
     is a year of credit, never refunded: question 27.
  4. §10: the twelve-month cap with a consumer carve-out. NOW: replaced by
     v1.3's split; see question 13.
  5. §13: the EU ODR platform. The text does not name it. Our reviewer
     reports (web research, 2026-09-28; not verified here) that Regulation
     (EU) 2024/3228 repealed the ODR Regulation with effect from 20 July 2025,
     so that traders must no longer link to it. Please confirm. The remaining
     part, whether a dispute body must be named, is question 24.
  6. §13: English prevailing over the Dutch. NOW: kept, as v1.2 worded it;
     the alternatives are question 15.
  7. §4: the data-processing agreement "available on request" until
     published. NOW: answered for the Alpha, which admits households only.
     The agreement stays an unpublished draft until the first business
     customer (dpa-unpublished-until-business (a)); §4's sentence speaks for
     that time.
  8. §8: a prepaid term counts as the twelve-month reconfirmation for the
     period it covers. NOW: set aside during the Alpha; left for the lawyer's
     pass before the first paid tier (terms-paid-tier-lawyer-checks (a)).
     Since 2026-10-04 a year counts for its own twelve months, not for the
     credit left after them: question 27.
  9. Entity facts: Archico B.V. (KvK 73922706, seat Wijhe), court in
     Overijssel. NOW: the name, the VAT number and the address are question
     22; the forum wording is question 14.
  10. The privacy policy's own revision into processor and controller roles.
      NOW: done, in privacy v1.1 (2026-08-30).
  11. v1.2 (2026-09-24): Tiny is free, with no billing at all (ADR-0014).
      QUESTIONS: does a zero cap under §10 survive towards consumers, and does
      §7's proportionate amount need a word for a service that costs nothing?
      NOW: v1.3's §10 has no cap for consumers (question 13); §7's amount is
      moot while nothing is charged.

  Still 1.0, edited in place on 2026-11-25, on the owner's word (workplan 0174 D8, verbatim:
  "terms or the privacy policy: no one but me accepted then, so change them and stay on 1.0"): §5 gains one sentence, in both languages. From alpha.21 a grant link can ask
  somebody for a password, typed on their own page and tried against the server the link names
  (workplan 0174 §5.8); a customer who names a server they run, to receive that password, attacks
  the person, and §5 says we close the account. §1's sentence (a person who grants through a link
  is not a party) stands. The Last updated line moved to 2026-11-25, in both languages;
  ACCEPTED_WORDS re-pins both files under 1.0.

  Still 1.0, edited in place on 2026-12-06, on the owner's word (verbatim: "We have no users
  yet, so text versioning stayes 1.0"): plans are counted in people since ADR-0014's amendment of
  2026-12-06, each person counting for 12 migrations at the same time, so §6's Free bullet says
  "for one person, 12 migrations at the same time and up to 150 GB" / "voor één persoon, 12
  migraties tegelijk en tot 150 GB", in the pricing page's words, where it said six / zes. The
  rest of §6 stands: the tier is still derived from use, and a year paid ahead still costs six
  months' price. The Last updated line moved to 2026-12-06, in both languages; ACCEPTED_WORDS
  re-pins both files under 1.0. Question 28 has a line for it.

  Still 1.0, edited in place on 2026-12-19, on the owner's word that day. Asked whether four parked
  wording changes go in now or after the lawyer, the owner answered: "D: yes and now". Nobody had
  accepted any version. One is this text's, in Dutch only: §6 and §8 of terms.nl.md name the free
  plan Gratis, where they said Free, as the Dutch site, app and mails do since the owner's decision
  of 2026-11-24 (workplan 0180 L2). §6's bullet opens "Gratis is gratis", as the pricing page does.
  The English is unchanged but for its Last updated line, which moved to 2026-12-19 with the
  Dutch; ACCEPTED_WORDS re-pins both files under 1.0.

  Still 1.0, edited in place on 2026-12-28, on the owner's word that day (workplan 0189 T8).
  English had three words for what the Dutch calls a pakket: tier here, on Billing and in the
  mails, package on the request form, and plan on the pricing page. The owner chose plan
  (verbatim: "Pick English word for 'pakket': plan"). Asked whether the site and the conditions
  say it too, the owner answered: "Yes, site and conditions as well. Keep all on 1.0 though."
  So §5, §6, §7 and §8 say plan where they said tier, eleven times, and no sentence says another
  thing than it did. The comments keep the word they were written with. The Dutch said pakket
  all along and is unchanged but for its Last updated line, which moved to 2026-12-28 with the
  English; ACCEPTED_WORDS re-pins both files under 1.0.

  Still 1.0, edited in place on 2026-12-29, on the owner's word that day (workplan 0189 T18,
  small finding o). The words of these terms changed under 1.0 on two days after the launch of
  2026-12-22, and the page said so nowhere.
  Put to the owner as three small findings of the review that needed a yes, the third being a
  dated line of what changed under the Last updated line of the legal texts, the owner answered:
  "18: yes to each" (18 was the number the three were asked under).
  So a list stands under the header now: §11's sentence of 2026-12-24, the word of 2026-12-28,
  and a line for the list's own day. No section changed. The Last updated line moved to
  2026-12-29, in both languages; ACCEPTED_WORDS re-pins both files under 1.0. The first comment
  of privacy.md says what holds the list to the legal README.

  Still 1.0, edited in place on 2026-12-29 once more, on the owner's word that day (workplan
  0176 T10, §22.4). A member makes one link for a person since that day, and the app calls it
  a link. Asked "Change the three legal texts as proposed at the foot of #2657?", the owner
  answered: "Yes". So §5 says "A link that asks somebody for a password must name their own
  provider's server", where it said "A grant link", and the Dutch "Een link die iemand om een
  wachtwoord vraagt". The rule is the same rule. §1's "a progress link" stays: a link sent
  before is still that. The list's line for that day says so; ACCEPTED_WORDS re-pins both
  files under 1.0. The first comment of privacy.md has the owner's second answer.

  Still 1.0, edited in place on 2026-12-30, on the owner's word that day (workplan 0189 T21;
  ADR-0014, Amendment 2026-12-29, a chosen plan). A plan somebody picks by the month costs
  nothing in a month in which no migration runs. One picked for a year paid ahead goes on for
  its twelve months, a migration or none, until they lower it. §8 said that a month pays for the
  plan it used and that a month on Free pays nothing, and did not name that year. The owner had
  it explained, asked which rules do right by the room that is kept for somebody who does not
  use it, and was shown a sentence for §8 in Dutch. The first answer: "Ja, laat de regels staan
  en voeg de zin toe". Told that a plan can be lowered during the year too, and asked about four
  words for that, the second: "Ja, voeg "tot u het verlaagt" toe. Blijf op versie 1.0 van
  voorwaarden en dergelijke. De wijzigingen hoeven nu nog niet vermeld te worden. Die is
  waarschijnlijk de laatste keer dat dit kan/ we dit zo doen."
  So §8 gains "If you chose a higher plan yourself for that year, that plan applies in every
  month of the year, also in a month in which no migration runs, until you lower it." The Dutch
  is the sentence the owner read. The Last updated line moved to 2026-12-30, in both languages.
  ACCEPTED_WORDS re-pins both files under 1.0. By the owner's own words this is probably the
  last change made like this: ask about the number before the next. For the lawyer: it is about
  the same credit as question 27.

  Still 1.0, edited in place on 2026-12-30 once more, on the owner's word that day (workplan
  0189 T18, small finding o): "Haal ook het noemen van de oudere wijzigingen weg, zodat die er
  alleen bij komen bij versie wijzigingen." So the list of what changed since the launch, which
  stood under the Last updated line since 2026-12-29, is out of all three texts, in both
  languages, and no section changed. What changed is said on the page again when the number
  does, one line for each number. The first comment of privacy.md has what holds that.

  Still 1.0, edited in place on 2027-01-02, on the owner's word that day (workplan 0058 T31;
  workplan 0139). §2's first bullet says where a customer approves a deletion at their target: on
  the migration's *Deletions* page. The *Moves* page has had such a press too since 2026-08-16,
  *Remove the old copy*, for the copy of a file that moved at the source, and since this day one
  for all of them. The terms never named that page. Asked whether to add "of Verplaatsingen" here,
  in both languages, and "or one approval for a list of them" to the data-processing agreement,
  with both staying at 1.0, the owner answered: "Yes, add the verplaatsingen and stick with
  version 1.0". The promise is the same one: nothing goes at the target without the customer's
  own approval. The Last updated line moved to 2027-01-02, in both languages. ACCEPTED_WORDS
  re-pins both files under 1.0.

  Still 1.0, edited in place on 2027-01-02 once more, on the owner's word that day (workplan
  0190; workplan 0139). An owner can have a migration start over from 0.2.0-alpha.63 on: *Start
  over* / *Begin opnieuw*, on the migration's own page, takes out of the new account what that
  migration put there, after one confirmation that names how many. That is a third place where
  something is removed at the target, and §2's first bullet named two. So it says "on the
  migration's *Deletions* or *Moves* page, or with *Start over*", and a sentence of its own says
  how it is approved. Two other sentences were put to the owner with it: privacy §4.2, what is
  kept of a migration, and §8 of the Alpha conditions, what an admin cannot do. Asked "May I
  change these three sentences in the terms, the privacy policy and the Alpha conditions, in Dutch
  and English, and keep version 1.0?", the owner answered: "Yes". The promise is the same
  one: nothing goes at the target without the customer's own approval. ACCEPTED_WORDS re-pins
  both files under 1.0.
-->

# Terms of service

**Applies to:** the Ownpace **managed service** at `ownpace.eu`.
**Version:** 1.0
**Last updated:** 2027-01-02

> **These terms do not govern the software.** Ownpace is open source under the Apache
> License 2.0, and running it yourself is governed by that licence, not by these terms. These
> terms govern the *service* we operate for you. The two differ: the licence gives you
> the right to run, modify and distribute the software; these terms are a contract about a
> service we run. Neither one limits the other.

---

## 1. Who you are contracting with

<!-- No address during the Alpha: the owner, 2026-09-28 (rec-address (c)). The address of
     establishment returns here, and in the §15 form, before the first paid tier, or sooner if
     the lawyer's pass asks for it (briefing, question 22). -->

Archico B.V., trading as Ownpace, registered under KvK number 73922706, VAT number
NL8597.110.06.B01. We correspond by email: **support@ownpace.eu**.

These terms, together with the commitments the privacy policy makes to you and any additional
conditions we show you with them, are the contract between you and us. During the Alpha phase,
the Alpha conditions also apply. Where those conditions differ from these terms, those
conditions prevail.

When you create your account, the app shows you these terms, each with its version number, and
asks you to accept them. The app records which version of each text you accepted, and when. You
can save or print them from this site at any time.

Someone who only follows a progress link, or who grants access through a link a customer sent
them, does not become a party to these terms. If you accept on behalf of an organisation, you
thereby accept the terms for everyone in your organisation.

## 2. What the service does

Ownpace can migrate your mail, contacts, calendars, tasks and files from a source account under
your control to a target account, also under your control. It keeps track of what has been
migrated until you decide to switch over. It also gives you insight into, and an overview of,
what has been migrated.

**What it will not do:**

- **It never deletes anything at your source.** At your target, nothing is deleted either, unless you
  approve it yourself: on the migration's *Deletions* or *Moves* page, or with *Start over*. You
  approve each deletion, or a list of them after one confirmation that names how many. If you switch on *the automatic removal of moved files'
  old copies*, the old copy of a file that moved at your source is removed at your target after
  strict checks, without asking you each time. That one is off by default, until you explicitly
  turn it on.
- **It does not sync back.** Data flows from source to target, never the other way. Your source
  remains your fallback for as long as you keep it.
- **It cannot promise a perfect copy of everything.** File formats differ between providers, and
  some data cannot be migrated, for any of a number of reasons. What we cannot migrate is
  **reported to you, item by item, with the reason** — we keep you informed!
- **It is not a backup service.** Migrating is meant to end some day, but it need not be a
  one-off migration: you can carry on working in your source and switch over to your target
  account at a moment you choose. Once you have switched over, you finish the migration, and we
  stop migrating. But if you let a migration carry on after the switch-over, we keep syncing,
  and it counts as an active migration.

## 3. Your account

Keep your sign-in details to yourself. You are responsible for what you do under your account,
and for what someone else does with sign-in details you shared or did not protect with
reasonable care. Tell us at support@ownpace.eu if you think someone else has gained access to
your account. What goes wrong on our side, including in the sign-in service we run, is our
responsibility.

You must have the right to access the accounts you connect. **Do not connect an account that
is not yours or that you are not authorised to migrate.** For an organisation's accounts, that
means authorisation from the organisation. For another person's private account — a family
member's, for example — it means that person's permission.

You must be 18 or older to open an account and use Ownpace.

## 4. Your data, and what we do with it

Your data stays yours. We process it only to run the migrations you configure. The
[privacy policy](./privacy.html) explains how; the commitments in it are part of this
contract. Business customers are additionally covered by our data-processing agreement — until
it is published here, it is **available on request** at support@ownpace.eu.

**We do not read your mail, files, contacts, tasks or calendars**, other than in the narrow
cases §4.5 and §6 of the privacy policy describe: your own request for specific items (for
example a screenshot or text you send us when you report a problem), what security or the law
requires, and aggregated figures that cannot be traced to a person. We do not sell your data.

## 5. Acceptable use

Do not use the service to infringe anyone's rights, to break the law, to migrate data you have
no right to, or to attack the service or the providers it connects to. Do not resell the
service as your own without a written agreement — an MSP plan exists for that and we would
rather talk. A link that asks somebody for a password must name their own provider's
server: sending one that names a server you run, to receive somebody's password, is an attack on
them and we will close the account.

We may suspend an account that is doing one of those things. Except where the law or the
situation makes it impossible, **we will tell you why first and give you a chance to
respond.**

## 6. Prices, and what you are paying for

Prices are published in full on [the pricing page](./pricing.html).

- Your plan is **derived from what you use** — how many migrations run at the same time, and
  how much data you have migrated. You may choose a higher plan, for example for a higher
  frequency or more data to migrate.
- **Finishing migrations lowers your bill automatically**, without you asking. The amount of
  data you have migrated sets a floor.
- **Free is free**: for one person, 12 migrations at the same time and up to 150 GB, at one pass
  a day, with no monthly charge and no invoice. What you get on Free may change, for example when Free is used
  disproportionately. The frequency and/or the amount of data may then be reduced, as a change
  under §12. You register no payment method for Free. If you grow out of Free, for example
  because you want to migrate more data or run more migrations at the same time, you move to a
  paid plan. You are asked to choose that; nothing is billed for a month you did not agree to
  leave Free.
- There is **no setup fee** on any plan. A year paid ahead costs six months' price.
- **Prices include VAT.** What you see is what you pay. Invoices to business customers state
  the VAT treatment that applies to them — Dutch VAT, intra-EU reverse charge on a validated
  VAT number, or supply outside the EU.

**Costs include our work**: the price pays us for what it takes to run, build and maintain the
service. The servers and hosting, the support, and the time spent building and improving the
software. A change of price for a subscription you already have is a change under §12: we tell
you at least 30 days ahead, and you may cancel before a new price applies. We move you to a paid
plan only after you confirm it, with a button that says plainly that you are ordering with an
obligation to pay.

## 7. Your right of withdrawal

If you are a **consumer**, you may withdraw from this contract within **14 days** of
concluding it, without giving a reason.

When you order a paid plan, the app says beside the order button that by ordering you ask us
to begin at once, within the 14 days, and that if you then withdraw, you pay for the part of the
service already provided, **in proportion to the agreed price**, and no more. We confirm your
order, with that request, to you by email. Withdrawing does not touch your data at your source
or your target; the promises of §2 hold throughout.

To withdraw, use *Withdraw from contract here* in the app, or send an unambiguous statement to
**support@ownpace.eu**, within the 14 days. You may use the model form in §15, but you do not
have to. We confirm receipt by email without delay. You pay only the proportionate amount:
whatever was invoiced above it we credit, and whatever you paid above it we refund within 14
days, by the means of payment you used.

If you are a business customer, this section does not apply to you.

## 8. Billing, renewal, and not billing you for forgetting

Billing is **monthly in advance**: on the first day, for your plan, by the payment method you
registered, carried out by our payment provider Mollie. If the month
moves up to a higher plan, the difference for that month is invoiced when it does. On Free
nothing is billed, so there is nothing to register. If you choose to **pay a year ahead**, it is
billed at its start, at six months' price, and it is credit: each month of the year pays half
the monthly price of the plan it used, and a month on Free pays nothing. If you chose a higher
plan yourself for that year, that plan applies in every month of the year, also in a month in
which no migration runs, until you lower it.

**You can cancel a monthly subscription at any time**, effective at the end of the current
month. There is no minimum term, no notice period and no cancellation fee.

**A year paid ahead is not refunded**, in whole or in part, because the discount was the price
of paying ahead; your right of withdrawal (§7) is not affected. What is left of it when the
year ends **pays for the months after it**, each at its plan's full monthly price, until it
runs out; then a subscription **continues month to month**, and you cancel it like any monthly
subscription: at any time, effective at the end of the current month. **If you close your
account (§11) while credit is left, what is left ends with it.** A year never renews as another
year without you choosing it again.

Two commitments:

- **We do not bill you for inattention.** If a migration is running with nothing to do, we ask
  you periodically whether you want to keep this migration or finish it; you answer in one
  click.
- **We do not bill beyond twelve months without your explicit confirmation.** When a migration
  has been running a year, we ask you to confirm it again. A year paid ahead counts as that
  confirmation for its own twelve months, not for the credit left after them.

If a payment fails we will tell you and try again before anything is suspended. We will not
delete your migration data because of a failed payment without warning you first.

## 9. Availability

We aim to keep the service running, and we tell you in advance about planned maintenance that
interrupts your migrations. **We do not, however, offer a contractual uptime guarantee.** This
does not limit your statutory rights if the service does not conform to the contract.

A migration is designed to survive interruption: it resumes rather than restarting, and a
second pass neatly straightens out whatever got out of step. Outage costs you time, not
correctness.

**How fast a migration runs is largely beyond our control.** The providers on either side set
the pace — their rate limits and throttling are a ceiling we work under — so we promise to keep
migrating, step by step, but no speed or completion date. Duration is a choice you make when you
switch over and end our service.

## 10. If we get it wrong

We will fix it. Tell us at support@ownpace.eu.

**If you are a consumer**, we are liable to you as the law provides. If the service does not do
what these terms and the law say it should, you have the remedies the law gives you: to have it
put right and, where the law allows, a lower price, ending the contract, or compensation for
loss we caused. We are not liable for loss of data at your source or target that we did not
cause.

**If you are a business customer**, our total liability to you for any claim is limited to
**the amount you paid us in the twelve months before the claim**. This limit also applies to
claims about data protection between you and us. We are not liable for indirect or
consequential loss, or for loss of data at your source or target that we did not cause.

**No limit in this section applies** to loss caused by intent or deliberate recklessness on our
part or our management's, to death or personal injury, to the rights the GDPR gives the people
whose personal data it is, or to any other liability the law does not allow us to limit.

**Keep your source account until you have checked your target.** The product is designed so
that you decide when you switch over from source to target — and it is the best way to make
sure you never need this section.

## 11. Ending it

<!-- "From the moment your account is closed, no new passes start with the access you gave us."
     and the three sentences after it: SAID AS THE CODE DOES IT (the owner, 2026-10-05,
     asked about this sentence: "Reword to match the code"; briefing, precondition B). Read
     in the code on main c25534b4, after #1320, #1377 and #1405:
     - Nothing new starts. The sync tick starts no pass for a closed organisation
       (AN_OPEN_ORGANISATION_WHERE, apps/worker/src/jobs/managed-sync-tick.ts:415); a pass
       already queued, or a retry, halts before any credential is built
       (apps/worker/src/jobs/stopping-a-pass.ts:96, :114); the credential builders refuse
       (refuseAClosedOrganisation, packages/orchestration/src/build-deps-from-mapping.ts:300,
       :574); every door that would start work or use the access answers 409 account_closed
       (apps/api/src/closed-organisation.ts).
     - Work already running finishes what it is doing, and then stops. The close asks the
       orchestrator to cancel the runs whose row names one (a sync pass), best effort
       (apps/api/src/close-account.ts:147-162). A verification asks before each listing of a
       target and each sample (packages/core/src/verification.ts:190-215), a confirmation
       before each item it reads (packages/core/src/confirmation-run.ts:302), a discovery
       before each collection (packages/core/src/discovery.ts:157): the listing, sample or
       item in flight finishes, with all its pages, and no other begins. A discovery of a
       file source walks its whole folder tree first, a request per folder
       (packages/connectors/src/google-drive-source.ts:405-416), and asks only after it, so
       a walk in flight runs to its end (discovery.ts:68-73). A request a member made in the
       app just before the close (a sharing rescan, the permission report, a connection
       test) asked once, when it began, and is answered in full
       (apps/api/src/routes/migrations/operating-routes.ts:613-614).
     - A pass the cancel did not stop asks at most once every 15 seconds (PASS_REREAD_EVERY_MS,
       packages/shared/src/pass-deadline.ts:138), at its gates before the folder list, before each
       folder and before each item (packages/core/src/domain-sync.ts:1505, :1517, :1688). So for
       about fifteen seconds after the close it can begin further items or a further folder's
       listing, and then it finishes what it began: the items in flight (up to its concurrency), and
       a folder listing or a folder walk with all its pages. The one read of the account after the
       last item's gate, the mail pass's listing of the owner's bin (Deleted Items), asks once more
       right before it, whatever the clock says, and is skipped on a stop (toldToStopBeforeTheBin,
       packages/core/src/domain-sync.ts; review of 2026-10-05: until then it asked nothing, and
       could begin after the close, later than fifteen seconds when the last item took long).
     - The daily shared-address discovery (06:30 UTC) and drift check (07:00 UTC) read the
       list of open organisations once, when they start (activeOrganisations,
       apps/worker/src/jobs/task-pools.ts:212, :249; managed-group-discovery.ts:218, :230,
       managed-drift-detect.ts:234, :246), and do not ask again. An organisation closed while one
       runs is still visited in that run. Only an o365 source, a whole Microsoft 365
       organisation connected with application permissions, is read there
       (packages/connectors/src/directory-availability.ts:72-75). The discovery reads its
       mail-enabled groups (distribution lists, Microsoft 365 groups and mail-enabled security
       groups) and, for each, its members' addresses (listMailEnabledGroups and listGroupMembers,
       packages/connectors/src/graph-groups.ts:89, :144, :174). The drift check reads its list
       of mailboxes (/users, packages/connectors/src/graph-directory.ts:76). Any other source is
       answered without a request.
     - No background task runs longer than an hour (maxDuration: 3600,
       apps/worker/trigger.config.ts:65). The text promises no period.
     Changed under 1.3 in the owner's final-text pull request (2026-10-05), before anybody
     could accept 1.3: the API asked nobody while 1.3 was a draft (LEGAL_DRAFTS). Reworded in
     1.4 (2026-10-10) in the owner's own style, still as the code does it: no new pass starts
     (the sync tick, the queued pass and the retry above), and a pass already running finishes
     what it is busy with. -->

**You** may close your account at any time: write to support@ownpace.eu. You can also close it
yourself, in the app on the *Team* page. You choose when its
data is erased: at once, or after 7, 30 or 90 days. We confirm the closing, and the date on
which your data will be erased. From the moment your account is closed, no new migration passes
start with the access you gave us. A pass that was already running finishes what it is busy
with, and then stops. A pass of a migration can carry on for about fifteen seconds after the
close, and then finishes what it began. If you connected a whole Microsoft 365 organisation, a daily
check that had already started can still read, once, the list of its mailboxes, and the list of
its distribution lists and groups with their members' addresses. When your data is erased, we
destroy your credentials, revoke the access where the provider allows it, and delete your
migration ledger, as §9 of the privacy policy describes. Invoices are kept as long as the law
requires.

**We** may end these terms with 30 days' notice, or immediately for a serious breach of §5,
after telling you why as §5 describes. If we end them during a period you have already paid
for, we refund the part you have not had. If we discontinue the service, **you get at least 90
days' notice and, if you ask for it, an export of your migration records**: what was copied,
what could not be, and why. The software is Apache-2.0, so you can keep running it yourself.

## 12. Changes to these terms

We change these terms only for a good reason: a change in the law or in what a provider
requires of us, new features, a change in our costs, security, or to make the terms clearer. We
tell you by email at least **30 days** before a material change takes effect. With it, we say
what changes and why.

If you do not accept the change, you may end the contract before it takes effect, without
paying anything for ending it; your data is then erased as the privacy policy describes. If you
are a consumer and a change makes the service clearly worse for you, you may also end the
contract free of charge within 30 days after the change. Where we ask you to accept a change
explicitly, continuing to use the service does not count as acceptance. Otherwise, continuing to
use the service after the change takes effect is acceptance.

A change that is only to your benefit, or that the law requires at shorter notice, may take
effect sooner.

## 13. Law and disputes

These terms are governed by **Dutch law**. If you are a consumer, this does not deprive you of
the protection of the mandatory law of your country of residence. Disputes then go to the court
the law makes competent, and you keep your right to bring proceedings before the courts of your
own country. If you are a business customer, disputes go to the competent court in Overijssel,
the Netherlands.

**A complaint? Let us know.** Tell us what went wrong at support@ownpace.eu — we respond within 14
days. If we cannot resolve it together, we tell you by email which dispute-resolution body could
deal with it, and whether we will take part. If you are a consumer, ConsuWijzer
(consuwijzer.nl) explains your options in the Netherlands, and the **European Consumer Centres
network (ECC-Net)** advises and mediates free of charge in cross-border disputes. You can always
go to court (see above).

**Language.** The Dutch text of these terms is a courtesy translation. Where the two versions
differ, the **English version** governs, except where mandatory consumer law provides
otherwise.

## 14. The validity of these terms

If a provision is unenforceable, the rest stands. Not enforcing something once does not mean it
is waived. You may not transfer these terms without our consent. We may transfer them to a
successor of the business. A transfer does not reduce your rights under these terms, and we tell
you in advance if it happens. If you are a consumer, you may end the contract free of charge
before it takes effect.

## 15. Annex — model withdrawal form

Complete and return this form only if you wish to withdraw from the contract.

<!-- No address during the Alpha (rec-address (c); §1's comment). The model form asks for the
     trader's geographic address, and it returns here before the first paid tier. During the
     Alpha this section does not apply (Alpha conditions §2). -->

- To: Ownpace (Archico B.V.), email: support@ownpace.eu
- I/we hereby give notice that I/we withdraw from my/our contract for the provision of the
  following service: the Ownpace service, for the account on this email address: …
- Ordered on: …
- Name of consumer(s): …
- Address of consumer(s): …
- Signature of consumer(s) (only if this form is notified on paper): …
- Date: …
