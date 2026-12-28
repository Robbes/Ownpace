// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT THE MANAGED TEST BUTTON SAYS ABOUT A HOST A TESTER TYPED (workplan 0136
 * T3).
 *
 * The Test button connects to whatever address a tester types, and it used to
 * answer with whatever came back: a DAV source put the response body into its
 * refusal, a socket error named the address it tried, and the refusal's message
 * was the answer. So the button would read aloud an HTML page, a JSON document
 * of some other kind, or the fact that a port inside our network was open, for
 * any address anybody typed.
 *
 * The probe now carries WHAT HAPPENED beside that message (`said`, sorted by
 * `whatHappened` in `@openmig/shared`), only for an address the tester typed,
 * and this is where the managed API answers from it:
 *
 * - a server that answered: its status, and its words only when they came as
 *   an error document of a kind we know (Google's, Sabre's, a WebDAV `error`, a
 *   JMAP problem document, an IMAP `NO` or `BAD` line). Anything else is said as
 *   *"with something that is not a DAV, JMAP or IMAP error"*;
 * - nothing answered: our sentence, with the outcome code `unreachable`, and no
 *   address;
 * - the rule for a host a tenant gives us (0136 T1): our sentence, with the
 *   outcome code `insideOurNetwork`, and no host;
 * - a server that sent more than a Test reads: our sentence;
 * - a certificate that did not verify: our sentence;
 * - anything else: our sentence, and nothing of what came back.
 *
 * THE OPERATOR KEEPS THE FULL TEXT, and hard rule 9 holds: the failure still
 * surfaces, with its category and its status. The full message goes to the
 * log under a reference, the operator's log page (0129 T1) records
 * `probe.refused` under the same reference, and every sentence said from the
 * parts ends with it. One request, one reference, however many of its answers
 * were said this way.
 *
 * A SIGN-IN THE SERVER TURNED DOWN IS SAID PLAINLY FIRST (2026-12-23): the
 * probe marks it (`refusedLogin`), and `REFUSED_LOGIN` comes before the
 * sentence from the parts, on the result and on a data type. Alone, the parts
 * are a status code or a mail server's line to somebody who mistyped a
 * password.
 *
 * THE PARTS STAY ON THE ANSWER, with the reference: on the probe's result and
 * on each face, in the record the connection doors store. The English sentence
 * is said from them, and so a screen can say them in its reader's language
 * (the web's `probe-text.ts`). They hold nothing the sentence does not: a
 * status, a protocol, and an error document's words.
 *
 * A provider's fixed hosts (Graph, Google, Dropbox, Box, Apple's published
 * roots) carry no `said`, and their words render verbatim as before (workplan
 * 0080). The appliance does not come here: its only user is its owner, who
 * reads the full text.
 */

import {
  log,
  newAppEvent,
  recordAppEvent,
  REFUSED_LOGIN,
  type ProbeOutcome,
  type WhatHappened,
  type WhatHappenedAnswer,
} from '@openmig/shared';
import type { ProbeResult } from '@openmig/orchestration/probe-connection';
import type {
  AccountQualification,
  QualifiedDomain,
} from '@openmig/orchestration/account-qualification';

/** The event on the operator's log page for a request answered from the parts. */
export const PROBE_REFUSED_EVENT = 'probe.refused';

/** A sentence ends with a stop, so the reference after it reads as its own. */
function stopped(sentence: string): string {
  return /[.!?…]$/.test(sentence) ? sentence : `${sentence}.`;
}

/** Our sentence for what happened: never the remote's bytes, never an address. */
export function whatHappenedSentence(said: WhatHappened): string {
  switch (said.kind) {
    case 'answered': {
      const who = said.protocol === 'imap' ? 'The mail server' : 'The server';
      const status = said.status === undefined ? '' : ` ${said.status}`;
      return said.providerWords === undefined
        ? `${who} answered${status} with something that is not a DAV, JMAP or IMAP error.`
        : stopped(`${who} answered${status}: ${said.providerWords}`);
    }
    case 'unreachable':
      return (
        'Nothing answered at that address: name did not resolve, connection was refused, ' +
        'or a timeout. Check the host name and the port.'
      );
    case 'certificate':
      return (
        "The server's certificate did not verify for that name, or has expired, so the " +
        'test stopped before signing in.'
      );
    // Says nothing of what is inside this service: the owner, 2026-11-24, on
    // the failure line that said it (*"this tell too much about our
    // internals"*), and of this one: *"yes, follow-up"*.
    case 'insideOurNetwork':
      return 'We did not connect to that address. Enter an internet address of the server.';
    case 'tooLarge':
      return (
        'The server sent far more than a test reads, so the test stopped. Check the address. ' +
        'If it is right, send us this reference.'
      );
    case 'unknown':
      return 'The test failed, and what came back is not shown here. Check the address and the port.';
  }
}

/** That sentence, after the plain one where what the server refused was the sign-in. */
function sentenceFor(said: WhatHappened, refusedLogin: true | undefined): string {
  return refusedLogin ? `${REFUSED_LOGIN.en} ${whatHappenedSentence(said)}` : whatHappenedSentence(said);
}

/**
 * The outcome codes of our own for what happened, so a screen can say them in
 * its reader's language: `unreachable` (0136 T3) and the rule's refusal (T1).
 * Every other answer keeps the probe's code.
 */
function outcomeFor(said: WhatHappened): ProbeOutcome | undefined {
  if (said.kind === 'unreachable') return { code: 'unreachable' };
  if (said.kind === 'insideOurNetwork') return { code: 'insideOurNetwork' };
  return undefined;
}

/** The parts as they are answered: what happened, and the reference the full text is under. */
function answered(said: WhatHappened, reference: string): WhatHappenedAnswer {
  return { ...said, reference };
}

/** The answers to one request, said from the parts under one reference. */
export interface ProbeAnswers {
  /** The probe's result as the tester is answered. */
  result(result: ProbeResult): ProbeResult;
  /** The qualification as it is stored and answered: every face said from its parts. */
  qualification(qualification: AccountQualification): AccountQualification;
}

/**
 * Answers for one request. `doing` completes the log line (*"testing a
 * connection"*); `tenantId` goes on the recorded event. The reference and the
 * event are made at the first answer said from the parts, and not at all when
 * none is.
 */
export function probeAnswers(doing: string, tenantId?: string): ProbeAnswers {
  let reference: string | undefined;
  const logged = new Set<string>();

  /** The request's reference, and the full text under it once. */
  const keep = (fullText: string): string => {
    if (reference === undefined) {
      const event = newAppEvent({
        level: 'warn',
        event: PROBE_REFUSED_EVENT,
        ...(tenantId ? { tenantId } : {}),
      });
      reference = event.reference;
      // Not awaited: `recordAppEvent` never throws, and the answer must not
      // wait on the log.
      void recordAppEvent(event);
    }
    if (!logged.has(fullText)) {
      logged.add(fullText);
      log.warn(`[probe] ${doing}: answered from its parts [ref ${reference}]: ${fullText}`);
    }
    return reference;
  };

  const face = (domain: QualifiedDomain): QualifiedDomain => {
    const { said, ...whole } = domain;
    if (said === undefined) return whole;
    const ref = keep(domain.detail);
    // Neither sentence goes out as the probe wrote it: the Dutch one holds the
    // remote's bytes as the English one does (2026-12-24). A screen says this
    // face in Dutch from its parts.
    const { detailNl: _withTheRemotesBytes, ...rest } = whole;
    const sentence = sentenceFor(said, rest.refusedLogin);
    return {
      ...rest,
      detail: `Not measured: ${sentence.charAt(0).toLowerCase()}${sentence.slice(1)} Reference ${ref}.`,
      said: answered(said, ref),
    };
  };

  return {
    result(result) {
      if (result.ok) return result;
      const { said, ...rest } = result;
      if (said === undefined) return rest;
      const ref = keep(result.reason);
      return {
        ...rest,
        reason: `${sentenceFor(said, rest.refusedLogin)} Reference ${ref}.`,
        outcome: outcomeFor(said) ?? rest.outcome,
        said: answered(said, ref),
      };
    },
    qualification(qualification) {
      const { mail, calendar, contact, file, task } = qualification.domains;
      return {
        ...qualification,
        domains: {
          mail: face(mail),
          calendar: face(calendar),
          contact: face(contact),
          file: face(file),
          task: face(task),
        },
      };
    },
  };
}
