# How a sentence sounds (workplan 0189 T9)

The glossary beside this file says which word the product uses for a thing.
This note says how a sentence is built around those words. It holds for every
sentence a person reads, in Dutch and in English: on a screen, in a mail, on
the site and in a guide.

The owner read it line by line on 2026-12-27 and said yes, with one change to
line 10.

## Why it is here

A review on 2026-12-27 found that what the words say is good, and that in
places their shape gives them away. The screens held 102 texts with a long
dash and 294 with a semicolon. The Dutch had been translated mark for mark:
every Dutch text with a long dash had one in its English twin. People know
that sound by now. When they hear it they stop believing that somebody means
what is written. That costs the most where a screen asks for trust: a
password, a permission, the stop.

There is a plain reading reason too. A semicolon, or an aside between dashes,
puts two thoughts in one sentence. On a phone a reader takes one at a time.

## The eleven lines

1. One thought, then a full stop.
2. No long dash and no semicolon.
3. A colon only before a list or an example.
4. Say what happens. Say what does not happen once, and only where the reader
   would worry.
5. No aside between dashes or brackets. Give it a sentence of its own, or
   leave it out.
6. Twenty-five words at most in a sentence on a screen.
7. One word for one thing. The glossary says which word.
8. A number or a name where there is one: *7 dagen*, *Anna*, *Google*. No
   *enkele*, *men*, *het systeem*.
9. Write to one person, with *u* and *wij* and a verb that does something.
10. Write Dutch as Dutch and English as English. This is about the shape of a
    sentence: a translation carries the facts across and leaves the shape
    behind. It is not about single words. An English word that Dutch people
    use every day stays English in Dutch, such as *account*, *e-mail*, *link*,
    *app*, *update*, *back-up* and *tool*.
11. Read it aloud. If you would not say it across the table, write it again.

## What that looks like

Each pair below is a sentence as it stood on 2026-12-27 and as it reads now.

| Line | Before | Now |
|---|---|---|
| 1, 2 | *Dit account heeft de limiet bereikt die de aanbieder per dag toestaat. Het hervat morgen vanzelf — u hoeft niets te doen.* | *Dit account heeft bereikt wat de aanbieder op één dag toestaat. Morgen gaat het kopiëren verder. U hoeft niets te doen.* |
| 4 | *Er is niets mis en er gaat niets verloren. Het kopiëren gaat vanzelf weer verder zodra de update klaar is.* | *Het kopiëren gaat vanzelf verder als de update klaar is. Wat al gekopieerd is, staat er nog.* |
| 5 | *…and nobody — not the organisation, not Ownpace — ever sees your credentials.* | *Nobody else sees your password. The organisation does not, and Ownpace does not either.* |
| 8, 9 | *Hier heeft men zicht op enkel aantallen en status — nooit gevoelige of inhoudelijke informatie…* | *De pagina toont aantallen en voortgang. Namen van mappen, namen van bestanden en onderwerpen van mails staan er niet op.* |
| 10 | *…sommige dingen overleven de oversteek niet.* | *…niet alles kan mee.* |

Three Dutch shapes come from English and are not Dutch:

- **A sentence that opens with *Kon*.** *Kon deze persoon niet laden.* Dutch
  says who, or what happened: *Het is niet gelukt om deze persoon te laden.*
  A label does without a verb: *Niet gelezen*.
- ***u heeft*.** The house form is *u hebt*, and *Hebt u al een account?*
- **A word in capitals for stress.** *De controle is NIET geslaagd.* A person
  stresses with the order of the words: *De controle is niet geslaagd.*

## What a rewrite keeps

- **Every fact.** A consent, safety or remedy sentence is never made shorter
  by leaving something out (workplan 0118 T5). A rewrite may make two
  sentences of one. It may not drop what the one said.
- **The glossary's words.** *Read-only.* / *Alleen lezen.* still opens the box
  on a person's page, and only where the provider enforces it.
- **The budgets of workplan 0118.** A hint is one sentence of at most twelve
  words, an intro fifteen, a title eight.
- **The legal texts.** They are version 1.0 and the owner's, and a legal text
  may sound like one.
- **The server's own tokens**, such as `PASS` and `FAIL` (the glossary's prose
  boundary).
- **The dash in a mail's subject.** *Ownpace — een migratie wacht op u.* It
  parts the sender's name from what the mail is about, and joins no two
  thoughts. The owner keeps it (2026-12-28).

## The owner's own words

Some sentences are the owner's own, or the owner chose them, and a test holds
them (`the-owners-words-at-the-door.unit.test.ts`). Since 2026-12-27 they
follow this note like every other sentence: *"Change them, list them"*. The
pull request that changes one lists it, the old words beside the new, so that
the owner can put it back.

## What holds this

`scripts/one-thought-then-a-full-stop.unit.test.ts` counts, for every file a
person reads sentences from: the texts with a long dash, with a semicolon,
with a colon that joins two sentences and with a sentence of more than
twenty-five words, the Dutch sentences that open with *Kon* or say *u heeft*,
and the words in capitals. A file's number only goes down. A new file starts
at nothing.

No count can hold whether a sentence sounds like a person. For that there is
line 11. Before a release, one tester reads five new sentences out loud.
