# Accessibility statement

Ownpace should work for everyone who uses it, also with a screen reader, with a keyboard alone,
at high magnification or on a phone. This page says how far we are, what we know does not work
well yet, and how to tell us when something stands in your way.

**Last reviewed:** 2026-12-29

## What this statement covers {#scope}

- This website, www.ownpace.eu, in English and in Dutch.
- The Ownpace app at app.ownpace.eu. It includes the two pages you open with a link, without
  signing in. On the first you give your permission. On the second you see how far the copying
  is.
- The self-hosted Ownpace appliance shows the same app screens on your own computer. What this
  page says about the app holds for those screens too.

Some pages you pass through are not ours: the sign-in page of our sign-in service, and the
consent screens of Google, Microsoft and Dropbox. We cannot change them. If one of them stops
you, tell us anyway, and we will look for another way with you.

## The standard we aim for {#standard}

We aim for the Web Content Accessibility Guidelines, **WCAG 2.2, level AA**. We say *aim for* on
purpose: the site and the app do not yet meet it in full (see *Known gaps*), and no independent
audit has been done. Everything below is what we checked ourselves.

## What we have done {#done}

Between September and December 2026 we worked through the app with phones and screen readers in
mind. This is how it works now:

- The phone menu takes the keyboard's focus, and gives it back.
- Each step of *Start a migration* opens at its top, with focus on its heading. So does each step
  of the page where you give your permission.
- Errors and waiting messages are announced.
- A greyed-out button says in words why it cannot be pressed.
- A *Skip to content* link comes first on every page.
- A link to another screen moves the keyboard's focus to that screen's heading. So a screen reader
  says which screen opened.
- Help that was only a hover text is now on the screen, or in a fold you open with a finger. On
  the *Check* screen, *What the results mean* sits under the table.

The two pages of a link are larger and plainer than the rest of the app:

- Sentences are 18 pixels. No text is smaller than 16 pixels.
- A main button is at least 60 pixels high, and as wide as the column. Every other button or link
  that stands alone is at least 44 by 44 pixels.
- Sentences have a contrast of at least 7 to 1.
- The keyboard's focus can be seen, also on a coloured button.

That is more than WCAG 2.2 asks at level AA.

Our automated tests open the app at a phone's width. They open the sign-in pages, the migrations
list, every step of *Start a migration* and the links you receive. They fail when one of them
scrolls sideways. They open the two pages of a link at 320 pixels wide too. That is how narrow a
screen of 1280 pixels is at 400% zoom.

The tests also run an accessibility checker (axe) on all of these pages, in Dutch, at the width
of a phone and of a desktop. They fail when it finds a serious or critical problem.

In October 2026 we looked at every screen of the app and every page of this site, in English and
in Dutch, on a phone and on a desktop, and ran an automated accessibility checker (axe) on the
app in English and on every page of the site. It found text with too little contrast, links told
apart by colour alone and link names that did not match their words. We fixed those, and when
we checked again it found no serious or critical problems on the pages it read.

## Known gaps {#gaps}

These are the problems we know of and have not fixed yet.

- **The menu of this website on a phone does not close with the Escape key.** Press *Menu* again
  to close it.
- **A link made for one migration opens a page with smaller text.** Most links are made for a
  person, and open the larger pages described above. A link made for a single migration opens
  an older page. Its sentences are 14 pixels, one line is 12, and its button is 40 pixels high.
- **A report in Dutch has one line in English.** A report names the screen at Google where you
  remove our access. It uses the name Google gives that screen in English, *Third-party apps
  with account access*. A screen reader reads it in a Dutch voice.
- **On a narrow phone, one table in a person's report is wider than the screen.** At 320 pixels
  wide the table of the check is 24 pixels too wide, and scrolls sideways inside its box. From
  344 pixels it fits.
- **With the text at twice its size on a phone, some screens of the app scroll sideways.** The
  pages our tests open fit a width of 320 pixels, which is what WCAG asks. A phone with its text
  at 200% has room for a page about 195 pixels wide. The app does not fit that.

If you run into another, please [tell us](#contact).

## What we have not checked yet {#not-checked}

- We have not yet used the app from start to finish with VoiceOver on an iPhone. Nor with
  TalkBack on an Android phone, or at 200% zoom.
- We have not yet tried every app that opens links in its own browser, such as a mail or chat
  app. Some of them may block the window in which you sign in to Google.
- Our automated tests run the accessibility checker on the pages named above and on one of our
  guides, not on every page. In WebKit, which Safari is built on, they open two pages only: the
  sign-in page and the page where you give your permission. That is not Safari on an iPhone. On
  other pages, a problem we fixed can come back without a test noticing.

## Tell us about a barrier {#contact}

If something on this site or in the app stops you, or you need it in another form, write to
**support@ownpace.eu**. Say which page you were on and what you were trying to do; please never
send a password. We aim to answer within five working days.
