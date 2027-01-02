// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * What the appliance tells an absent owner (SAD §11.2 #4, workplan 0030 T1).
 *
 * The product reason this exists: an SMB owner mid-shadow-sync checks the UI
 * weekly at best. The decision queues (0028) and the item queues only work if
 * "something is waiting on you" REACHES someone — which is an email, not a
 * bell icon. Owner decision 2026-08-02: email only, ad hoc events plus daily
 * and weekly "what needs attention" digests. No in-app notification centre.
 *
 * This file is the part with the rules in it — what goes in a message, in
 * which language, and above all WHEN NOT TO SEND. It is deliberately pure:
 * every function here is a total function of its arguments, so the decisions
 * can be tested exhaustively without an SMTP server in the loop. The
 * transport and the schedule are the next slice (see the workplan); nothing
 * calls this yet, and the workplan says so rather than implying otherwise.
 *
 * TWO RULES DO THE WORK:
 *
 *  1. **An empty digest sends nothing.** A weekly mail that says "all clear"
 *     52 times trains its reader to delete it unopened, and the one that says
 *     something goes with it. Silence is the signal that nothing is waiting.
 *
 *  2. **A blind spot is never silence.** If a queue could not be READ, the
 *     digest must say so and must send — because "I found nothing" and "I
 *     could not look" are the same email otherwise, and hard rule 9 exists to
 *     stop exactly that. `blindSpots` outranks every zero count below.
 *
 * Bilingual from birth (ADR-0013 / workplan 0024's transferred requirement):
 * EN and NL live beside each other in this file, as `DELETE_BY_HAND_WARNING` and
 * its NL twin already do, so a language cannot silently fall behind. The
 * PROSE BOUNDARY applies (docs/i18n-prose-boundary.md): the frame is
 * translated, the server's own findings — a decision's summary, a run's
 * `lastError` — are carried verbatim in whatever language the server said
 * them.
 */

import type { DiscoveryDomain } from './discovery.ts';
import type { FirstCopyCount } from './first-copy.ts';
import type { KeepOrFinishQuestion, NothingLeft } from './keep-or-finish.ts';
import { organisationNameForMail } from './organisation-name.ts';
import { registrationLink } from './registration-link.ts';
import { shortened } from './whole-characters.ts';

/** The two languages the UI speaks; the same pair, deliberately. */
export type NotificationLocale = 'en' | 'nl';

/** A rendered message, ready for any transport. */
export interface NotificationMessage {
  readonly subject: string;
  readonly body: string;
}

/**
 * The channel itself. One method, because a notifier that can only be asked
 * to send a finished message cannot accidentally grow policy of its own —
 * the policy is all in this file, where it is testable.
 */
export interface Notifier {
  notify(message: NotificationMessage): Promise<void>;
}

/** How often the digest goes out. Ad hoc events are not a cadence. */
export type DigestCadence = 'daily' | 'weekly';

/**
 * Pushing the bytes — the ONE thing that needs a protocol library, kept as a
 * function so this package does not grow an SMTP dependency (it is imported
 * by the browser bundle; `@openmig/connectors` owns the nodemailer binding).
 */
export type MailTransport = (message: {
  readonly from: string;
  readonly to: readonly string[];
  readonly subject: string;
  readonly body: string;
  /**
   * Where a reply goes, when that is not `from`. Only a problem report sets it
   * (workplan 0130): the reporter, so the owner's reply reaches them.
   */
  readonly replyTo?: string;
  /** Files sent with the message. Only a problem report's screenshot, today. */
  readonly attachments?: readonly MailAttachment[];
}) => Promise<void>;

/** A file sent with a message, its bytes already base64 as the report carried them. */
export interface MailAttachment {
  readonly filename: string;
  readonly contentType: string;
  readonly base64: string;
}

/** Everything the channel needs to send. Secrets arrive already resolved. */
export interface NotifierSettings {
  readonly from: string;
  readonly to: readonly string[];
  /** The recipient's language. Defaults to English, the dictionary's source. */
  readonly locale?: NotificationLocale;
}

/**
 * A notifier that sends, and one that honestly does not.
 *
 * The disabled case is not an oversight to be silent about: an appliance with
 * no SMTP configured is the DEFAULT state, and an owner who believes they
 * will be emailed when they will not be is worse off than one who knows the
 * channel is off. So `disabledNotifier` says so — once, with the reason —
 * rather than swallowing the call (hard rule 9), and `notificationsEnabled`
 * lets `/status` show the same fact without sending anything.
 */
export function disabledNotifier(reason: string, log: (msg: string) => void): Notifier {
  let said = false;
  return {
    notify(): Promise<void> {
      if (!said) {
        said = true;
        // Once, not per message: a channel that is off is one fact, and
        // repeating it per event would bury the run's real output.
        log(`[notify] not sending — ${reason}`);
      }
      return Promise.resolve();
    },
  };
}

/**
 * The sending notifier.
 *
 * A send failure PROPAGATES. It is tempting to swallow it — the migration
 * itself is fine, after all — but a notification that silently failed to
 * send is indistinguishable from one that was never worth sending, and the
 * whole point of this channel is reaching someone who is not watching. The
 * caller decides what a failure means; this seam refuses to decide for them.
 */
export function createNotifier(transport: MailTransport, settings: NotifierSettings): Notifier {
  return {
    async notify(message: NotificationMessage): Promise<void> {
      await transport({
        from: settings.from,
        to: settings.to,
        subject: message.subject,
        body: message.body,
      });
    },
  };
}

/**
 * One mapping's outstanding work, as the digest sees it.
 *
 * Counts come from the same envelopes the screens read — never a parallel
 * query — so the number in the email and the number on the page cannot
 * disagree.
 */
export interface MappingAttention {
  readonly mappingId: string;
  /**
   * What the owner called this migration, when they called it anything.
   *
   * OPTIONAL because `mailbox_mapping.name` is nullable: the create route
   * requires one (`z.string().min(1)`), but rows the appliance wrote and rows
   * predating that do not have one. The digest prints the name when there is
   * one and the id when there is not — never an empty label, and never a bare
   * UUID to somebody who has only ever seen the migration by its name.
   */
  readonly name?: string;
  /** Drift decisions awaiting an answer (0028). */
  readonly pendingDecisions: number;
  /** Confirmed deletions not yet decided about. */
  readonly deletionsWaiting: number;
  /** Moves reported and not yet acknowledged. */
  readonly movesWaiting: number;
  /** Failures that have exhausted their retries and now want a person. */
  readonly failuresWaiting: number;
  /** Verified and waiting for the owner to finish the migration. */
  readonly readyForCutover: boolean;
  /**
   * Old copies of relocated items removed UNATTENDED since the last digest
   * (ADR-0031, workplan 0048). Not a queue — nothing is waiting — but the one
   * thing that feature must never be is silent, and the digest is where an
   * owner who opted in reads what happened overnight.
   */
  readonly autoApplied: number;
  /**
   * Sharing-checklist rows still waiting on a decision (ADR-0032, workplan
   * 0052 T6a). The checklist is worked AFTER finishing, so these do not block
   * anything — but a list with open rows the owner forgot is exactly what the
   * digest exists to prevent.
   */
  readonly sharingOpen: number;
  /**
   * Somebody still has to ask for the sharing checklist: it has no row, settled
   * ones included (workplan 0189 T1, F22), and no reading is kept after which a
   * next one brings no more (`SharingReading`, workplan 0052 T8). It is read only
   * when somebody asks for it, so this is no word that nothing was shared: a
   * screen must not call such a list done. Absent once it was read, whatever was
   * found, when that could not be asked (`blindSpots`), and on a finished
   * migration, which is asked for no list any more.
   */
  readonly sharingNotRead?: true;
  /**
   * The data types whose grace period ended while nobody chose (workplan 0128
   * D7, T5 slice 7c): still in their cutover, no longer copying, and waiting
   * on their owner's End or Keep copying on the Finish page. Absent when none.
   */
  readonly graceEnded?: readonly DiscoveryDomain[];
  /**
   * The data types whose last pass failed for a cause only a person can end
   * (2026-12-23; `onlyAPersonEnds`): a sign-in that ended, a destination that
   * refuses. Nothing is in any queue, and the migration does not go on without
   * its owner. One thing that waits, however many data types it names. Absent
   * when none.
   */
  readonly failing?: readonly DiscoveryDomain[];
  /**
   * Nothing is left to do in it, and its owner is asked whether to keep it or
   * finish it (terms §8; workplan 0189 T21). For the screens alone, and absent
   * when no question stands: the summary leaves it out, because it has a mail
   * of its own, once a month until it is answered, and a line a week on top of
   * that would be a nag (`wantsAttention`).
   */
  readonly keepOrFinish?: KeepOrFinishQuestion;
  /**
   * It is starting over, and the count of what goes from the new account is in
   * (workplan 0190): an owner confirms it, or somebody stops it. Until then it
   * copies nothing, and every other press on it is refused. For the screens
   * alone, and absent otherwise: the summary leaves it out, for who pressed that
   * button reads on its page that they decide once they see the number.
   */
  readonly startOverWaits?: true;
  /**
   * Anything this summary could NOT read, in the server's own words.
   *
   * Present means the digest is INCOMPLETE, and rule 2 above makes that
   * enough on its own to send. Never summarise these away.
   */
  readonly blindSpots?: readonly string[];
  /**
   * The migration is finished, and this is its sharing checklist alone
   * (`finishedAttention`): the other counts are zero because nobody read
   * them, and a screen must not show them as counted.
   */
  readonly finished?: true;
}

/**
 * ---------------------------------------------------------------------------
 * Counting the queues (workplan 0030 T3/T4)
 * ---------------------------------------------------------------------------
 *
 * Both editions collect the digest their own way — the appliance reads its
 * PGlite ledger in-process, the managed digest task enumerates tenants — but
 * they must COUNT the same, and they must count what the screens count. A
 * summary that says four things are waiting, pointing at a queue that shows
 * three, sends the owner hunting for an item that does not exist; the next
 * digest they get goes unread. So the filters live here, once, where a test
 * can hold them to the same expressions `/api/deletions`, `/api/moves` and
 * `/api/failures` apply.
 *
 * Pure on purpose: the reading is I/O each edition does differently, the
 * counting is a rule neither may have its own version of.
 */

/** Just enough of a deletion row to count it — structural on purpose. */
export interface DeletionRow {
  readonly confirmed: boolean;
  readonly acknowledgedAt?: string | undefined;
}

/** Just enough of a move row. */
export interface MoveRow {
  readonly acknowledgedAt?: string | undefined;
}

/** Just enough of a failure row. */
export interface FailureRow {
  readonly needsDecision: boolean;
}

/** What a screen says of a sharing checklist: the rows still open, and whether nobody ever read it in. */
export interface SharingCount {
  readonly open: number;
  readonly notRead: boolean;
}

/**
 * Count a sharing checklist, from its rows as the Sharing page reads them, and
 * from when it was last read in. One rule, for both editions. A row says by
 * itself that it was read; without one, only the record can.
 */
export function countSharing(rows: ReadonlyArray<{ readonly state: string }>, readAt: string | undefined): SharingCount {
  return { open: rows.filter((r) => r.state === 'open').length, notRead: rows.length === 0 && readAt === undefined };
}

/** What one mapping's four reads came back with. */
export interface QueueReads {
  readonly deletions: readonly DeletionRow[];
  readonly moves: readonly MoveRow[];
  readonly failures: readonly FailureRow[];
  /** Tenant-level, counted once per tenant by the caller — zero elsewhere. */
  readonly pendingDecisions: number;
  /** The mapping's own status, or undefined when even that could not be read. */
  readonly status: string | undefined;
  /** Relocations auto-applied in the digest window; absent = zero. */
  readonly autoApplied?: number;
  /** Open sharing-checklist rows; absent = zero. */
  readonly sharingOpen?: number;
  /** The checklist was never read in, for the screens that say so; absent = it was, or nobody asked. */
  readonly sharingNotRead?: boolean;
  /** The data types whose grace period ended while nobody chose (0128 D7); absent = none. */
  readonly graceEnded?: readonly DiscoveryDomain[];
  /** The data types that failed until somebody acts (2026-12-23); absent = none. */
  readonly failing?: readonly DiscoveryDomain[];
  /** The question whether to keep it, for the screens (0189 T21); absent = none, or nobody asked. */
  readonly keepOrFinish?: KeepOrFinishQuestion | undefined;
  /** A count of what goes waits for a yes, for the screens (0190); absent = none, or nobody asked. */
  readonly startOverWaits?: boolean;
  /** Whatever could not be read, in the server's own words. */
  readonly blindSpots: readonly string[];
}

/**
 * Should this mapping appear in the digest at all?
 *
 * A finished migration keeps its history but stops nagging — the same rule
 * `reportingClosed` applies to the queue endpoints. Without it every appliance
 * that ever completed a migration would email its owner about it forever.
 */
export function reportsToDigest(status: string | undefined): boolean {
  return status !== 'done';
}

/**
 * One mapping, as much as naming it in an email needs: which one, and what
 * its owner calls it. An object rather than two positional arguments so a
 * caller that has the name cannot pass it in the wrong slot, and so the next
 * thing the digest needs to say about a mapping arrives without another one.
 */
export interface MappingRef {
  readonly id: string;
  /** `mailbox_mapping.name`, straight through — nullable there, optional here. */
  readonly name?: string | null;
}

/**
 * What to call this migration in an email.
 *
 * An owner knows their migration as "Gmail to Nextcloud". The UUID is OUR
 * handle for it — it appears in no screen they read, and a mail whose only
 * identifier is one tells them a migration needs them without telling them
 * which (owner report, 2026-09-14).
 *
 * Trimmed, then `||` rather than `??`: a name of spaces is not a name, and
 * `??` would let it through to produce a `Migration: ` line with nothing after
 * the colon — worse than the UUID, because it looks like a value went missing.
 *
 * ONE rule, used by the digest and by every event mail, so the same migration
 * cannot be called two different things by two different emails.
 */
export function mappingLabel(mapping: MappingRef): string {
  return mapping.name?.trim() || mapping.id;
}

/** Count one mapping's queues the way the screens count them. */
export function summariseQueues(mapping: MappingRef, reads: QueueReads): MappingAttention {
  // Trimmed, then `||`: a name of spaces is not a name, and `??` would let it
  // through to produce a `Migration: ` line with nothing after the colon.
  const named = mapping.name?.trim();
  return {
    mappingId: mapping.id,
    ...(named ? { name: named } : {}),
    pendingDecisions: reads.pendingDecisions,
    // Confirmed but unacknowledged: a deletion still being watched has not
    // been established as real yet, so it is not waiting on anybody.
    deletionsWaiting: reads.deletions.filter((d) => d.confirmed && !d.acknowledgedAt).length,
    movesWaiting: reads.moves.filter((mv) => !mv.acknowledgedAt).length,
    // Only the ones that gave up retrying. A failure still inside its retry
    // budget is the machine's problem, not the owner's.
    failuresWaiting: reads.failures.filter((f) => f.needsDecision).length,
    readyForCutover: reads.status === 'cutover',
    autoApplied: reads.autoApplied ?? 0,
    sharingOpen: reads.sharingOpen ?? 0,
    ...(reads.sharingNotRead === true ? { sharingNotRead: true as const } : {}),
    ...(reads.graceEnded !== undefined && reads.graceEnded.length > 0 ? { graceEnded: reads.graceEnded } : {}),
    ...(reads.failing !== undefined && reads.failing.length > 0 ? { failing: reads.failing } : {}),
    ...(reads.keepOrFinish !== undefined ? { keepOrFinish: reads.keepOrFinish } : {}),
    ...(reads.startOverWaits === true ? { startOverWaits: true as const } : {}),
    ...(reads.blindSpots.length > 0 ? { blindSpots: reads.blindSpots } : {}),
  };
}

/**
 * A finished migration, as the screens report it (2026-12-23): its open
 * sharing rows, and nothing else, since its queues stopped reporting
 * (`reportsToDigest`). The checklist is worked after finishing (ADR-0032), so
 * leaving such a migration out whole left out the one list that waits then.
 * Never in the digest, which a finished migration no longer sends.
 */
export function finishedAttention(
  mapping: MappingRef,
  sharingOpen: number,
  blindSpots: readonly string[] = [],
): MappingAttention {
  const nothingRead = { deletions: [], moves: [], failures: [], pendingDecisions: 0, status: 'done' };
  return { ...summariseQueues(mapping, { ...nothingRead, sharingOpen, blindSpots }), finished: true };
}

/** Does this mapping want a person? */
export function wantsAttention(m: MappingAttention): boolean {
  return (
    m.pendingDecisions > 0 ||
    m.deletionsWaiting > 0 ||
    m.movesWaiting > 0 ||
    m.failuresWaiting > 0 ||
    m.readyForCutover ||
    // Auto-applied removals keep the email alive on their own: an owner whose
    // only news is "3 old copies removed automatically" must receive it.
    m.autoApplied > 0 ||
    m.sharingOpen > 0 ||
    // D7: a grace period that ended while nobody chose is said, by itself.
    (m.graceEnded?.length ?? 0) > 0 ||
    // A migration that stopped until its owner acts is in none of the queues
    // above, and is the one that most needs saying (2026-12-23).
    (m.failing?.length ?? 0) > 0 ||
    (m.blindSpots?.length ?? 0) > 0
  );
}

/**
 * Is it on the list of *Needs you*? What the summary has, and what stands on the
 * screens alone. One rule for the two editions, whose lists leave the rest out
 * unless they are asked for all of it.
 */
export function standsUnderNeedsYou(m: MappingAttention): boolean {
  return wantsAttention(m) || m.keepOrFinish !== undefined || m.startOverWaits === true;
}

const DIGEST_SUBJECT: Record<NotificationLocale, Record<DigestCadence, string>> = {
  en: {
    daily: 'Ownpace — what needs your attention today?',
    weekly: 'Ownpace — what needs your attention this week?',
  },
  nl: {
    daily: 'Ownpace — wat vraagt uw aandacht vandaag?',
    weekly: 'Ownpace — wat vraagt uw aandacht deze week?',
  },
};

const DIGEST_INTRO: Record<NotificationLocale, string> = {
  en: 'These items are waiting for your decision.',
  nl: 'Deze zaken wachten op uw beslissing.',
};

/**
 * Named keys rather than `Record<string, string>`, so a line missing from one
 * language is a TYPE ERROR — the compile-time parity the UI dictionary has
 * (workplan 0024 T1), for the same reason: a language cannot fall behind
 * silently if it cannot compile behind.
 */
interface DigestLines {
  readonly migration: string;
  /**
   * Heading for what belongs to the TENANT rather than to any one migration.
   *
   * A pending decision belongs to the organisation — a newly-discovered mailbox
   * is not a fact about a mapping. Until 0043 T4 the digest was a list of
   * mappings and had nowhere to put one, so a tenant whose migrations were all
   * `done` had its decisions announced to the operator's log and to nobody
   * else. Rather than invent a row with a mapping id nobody can open (which is
   * what 0030 T4 rightly refused), the digest grew a section that is not a
   * mapping.
   */
  readonly organisation: string;
  readonly decisions: string;
  readonly deletions: string;
  readonly moves: string;
  readonly failures: string;
  readonly readyForCutover: string;
  readonly autoApplied: string;
  readonly sharingOpen: string;
  readonly graceEnded: string;
  /** *Failed*, the word on the data type's own card (`confirm.state.failed`). */
  readonly failing: string;
  readonly couldNotRead: string;
  readonly footer: string;
}

/**
 * Each data type in words, as the UI names it (the web's `domain.*`).
 * Total over the data types, so one added is a compile error here rather
 * than a digest line with a code in it.
 */
const DATA_TYPE_WORD: Record<NotificationLocale, Record<DiscoveryDomain, string>> = {
  en: { email: 'Email', calendar: 'Calendar', contact: 'Contacts', file: 'Files', task: 'Tasks' },
  nl: { email: 'E-mail', calendar: 'Agenda', contact: 'Contacten', file: 'Bestanden', task: 'Taken' },
};

const LINE: Record<NotificationLocale, DigestLines> = {
  en: {
    migration: 'Migration',
    organisation: 'Your organisation',
    decisions: 'changes needing a decision',
    // *To look at*, as the screens count them (workplan 0189 T14, F17).
    deletions: 'deletions to look at',
    moves: 'moves to acknowledge',
    failures: 'items that could not be copied',
    readyForCutover: 'checked and ready to finish',
    autoApplied:
      'old copies of moved or renamed files removed automatically (auto-apply)',
    sharingOpen: 'rows open on the sharing checklist',
    graceEnded:
      'grace period ended and nobody chose, so copying stopped (choose on the Finish page):',
    failing: 'failed, and does not go on without you (its page says what you can do):',
    couldNotRead: 'this summary is incomplete, because this could not be read:',
    footer:
      'You are receiving this because you configured to receive a summary. ' +
      'Open the app to act on any of the above.',
  },
  nl: {
    migration: 'Migratie',
    organisation: 'Uw organisatie',
    decisions: 'wijzigingen die een beslissing vragen',
    deletions: 'verwijderingen om te bekijken',
    moves: 'verplaatsingen om te bevestigen',
    failures: 'items die niet gekopieerd konden worden',
    readyForCutover: 'gecontroleerd en klaar om af te ronden',
    autoApplied:
      'oude kopieën van verplaatste of hernoemde bestanden automatisch verwijderd (automatisch toepassen)',
    sharingOpen: 'regels open op de Delen-checklist',
    graceEnded:
      'overgangsperiode voorbij en geen keuze gemaakt, dus het kopiëren staat uit (Op de afrondingspagina: beëindig alles, of laat de migratie actief):',
    failing: 'mislukt, en gaat niet verder zonder u (op de pagina van de migratie staat wat u kunt doen):',
    couldNotRead: 'deze samenvatting is onvolledig, want dit is niet gelezen:',
    footer:
      'U ontvangt dit omdat u ingesteld hebt staan een samenvatting te willen ontvangen. ' +
      'Open de app om te zien wat u kunt doen.',
  },
};

/**
 * The digest — or NOTHING when nothing is waiting.
 *
 * `undefined` is the whole point of the return type: it is the difference
 * between a channel an owner keeps reading and one they filter away. Callers
 * must treat it as "do not send", never as "send an empty one".
 */
/**
 * What is waiting on the TENANT rather than on any one migration (0043 T4).
 *
 * A pending decision belongs to the organisation: a newly-discovered mailbox is
 * not a fact about a mapping, which is why the count was always taken once per
 * tenant. The digest had no way to say so, so a tenant whose every migration was
 * `done` — precisely the tenant nobody is watching — had its decisions written
 * to the operator's log and to no one else.
 */
export interface TenantAttention {
  readonly pendingDecisions?: number;
  /** Queues that could not be READ. Verbatim, for the same reason as a mapping's. */
  readonly blindSpots?: readonly string[];
}

export function renderDigest(
  mappings: readonly MappingAttention[],
  locale: NotificationLocale,
  cadence: DigestCadence,
  tenant?: TenantAttention,
  /**
   * Where the app is (workplan 0189 T22, F34): the footer says to open it, and
   * did not say where. On a line of its own under that sentence. Absent where
   * the sender knows no address, as on the appliance.
   */
  appUrl?: string,
): NotificationMessage | undefined {
  const waiting = mappings.filter(wantsAttention);
  const tenantDecisions = tenant?.pendingDecisions ?? 0;
  const tenantBlindSpots = tenant?.blindSpots ?? [];
  const tenantWants = tenantDecisions > 0 || tenantBlindSpots.length > 0;

  // Silence stays the signal — an empty digest still sends nothing. What
  // changed is what counts as empty: tenant-level attention now keeps the
  // email alive on its own, so a decision no longer needs a live mapping to
  // ride along with.
  if (waiting.length === 0 && !tenantWants) return undefined;

  const t = LINE[locale];
  const lines: string[] = [DIGEST_INTRO[locale], ''];

  if (tenantWants) {
    lines.push(t.organisation);
    if (tenantDecisions > 0) lines.push(`  - ${tenantDecisions} ${t.decisions}`);
    for (const blind of tenantBlindSpots) {
      lines.push(`  - ${t.couldNotRead} ${blind}`);
    }
    lines.push('');
  }

  for (const m of waiting) {
    lines.push(`${t.migration}: ${mappingLabel({ id: m.mappingId, name: m.name })}`);
    // First: the rest waits in a queue while the migration goes on, and this one does not.
    if (m.failing !== undefined && m.failing.length > 0) {
      lines.push(`  - ${t.failing} ${m.failing.map((d) => DATA_TYPE_WORD[locale][d]).join(', ')}`);
    }
    if (m.pendingDecisions > 0) lines.push(`  - ${m.pendingDecisions} ${t.decisions}`);
    if (m.deletionsWaiting > 0) lines.push(`  - ${m.deletionsWaiting} ${t.deletions}`);
    if (m.movesWaiting > 0) lines.push(`  - ${m.movesWaiting} ${t.moves}`);
    if (m.failuresWaiting > 0) lines.push(`  - ${m.failuresWaiting} ${t.failures}`);
    if (m.readyForCutover) lines.push(`  - ${t.readyForCutover}`);
    if (m.autoApplied > 0) lines.push(`  - ${m.autoApplied} ${t.autoApplied}`);
    if (m.sharingOpen > 0) lines.push(`  - ${m.sharingOpen} ${t.sharingOpen}`);
    if (m.graceEnded !== undefined && m.graceEnded.length > 0) {
      lines.push(`  - ${t.graceEnded} ${m.graceEnded.map((d) => DATA_TYPE_WORD[locale][d]).join(', ')}`);
    }
    for (const blind of m.blindSpots ?? []) {
      // Verbatim: this is the server's own reason, and paraphrasing the one
      // line that says "I could not look" would defeat its purpose.
      lines.push(`  - ${t.couldNotRead} ${blind}`);
    }
    lines.push('');
  }

  lines.push(t.footer);
  if (appUrl !== undefined) lines.push(appUrl);
  return { subject: DIGEST_SUBJECT[locale][cadence], body: lines.join('\n') };
}

/** What an SMTP transport needs. The password arrives resolved, never a ref. */
export interface SmtpSettings {
  readonly host: string;
  readonly port: number;
  /** Implicit TLS (465). False means STARTTLS on 587, the common default. */
  readonly secure: boolean;
  readonly user?: string;
  readonly password?: string;
  /**
   * Accept a certificate the system would otherwise reject — a self-signed one.
   *
   * EXISTS FOR ONE REASON (0043 T1): the integration harness publishes its
   * Stalwart's SMTP only as SMTPS on 465, with a self-signed certificate, so
   * without this there is no way to prove — against anything — that this
   * product can send an email at all. Before it, `smtp-transport.ts` was
   * referenced by no test and nodemailer was never even constructed by the
   * suite.
   *
   * REFUSED IN PRODUCTION. `readNotifierConfig` turns the whole channel OFF, with
   * the reason named, when this is set and `NODE_ENV === 'production'`. A
   * migration tool that mails an owner about their data must not be talked into
   * trusting any certificate presented to it, and an escape hatch that exists for
   * tests is an escape hatch that exists — unless something stops it. Losing
   * notifications is the safer failure, and since 0043 T3 it is a visible one:
   * `/status` reports the channel as off, with this as the reason.
   */
  readonly allowSelfSignedCertificate?: boolean;
}

/** Configured and ready, or off — with the reason, always. */
export type NotifierConfig =
  | {
      readonly enabled: true;
      readonly smtp: SmtpSettings;
      readonly settings: NotifierSettings;
      /**
       * Which digests to send. Empty means ad hoc events only — a legitimate
       * choice for someone who wants the interruptions and not the summary.
       */
      readonly digests: readonly DigestCadence[];
    }
  | { readonly enabled: false; readonly reason: string };

/** `NOTIFY_DIGEST`: daily | weekly | both | off. Defaults to daily. */
function parseDigests(raw: string | undefined): readonly DigestCadence[] {
  switch ((raw ?? 'daily').trim().toLowerCase()) {
    case 'off':
    case 'none':
      return [];
    case 'weekly':
      return ['weekly'];
    case 'both':
    case 'daily,weekly':
    case 'weekly,daily':
      return ['daily', 'weekly'];
    default:
      // Daily by default, and for anything unrecognised: a typo should not
      // silently turn the summary off, which is the failure nobody notices.
      return ['daily'];
  }
}

/**
 * When each digest goes out (workplan 0030 T3).
 *
 * Morning local time on purpose: a summary that lands at 03:00 is read twelve
 * hours late, and the whole point is reaching somebody BEFORE their day
 * starts. Weekly goes out on Monday for the same reason — a summary of last
 * week that arrives on Friday afternoon is history, not a to-do list.
 */
export const DIGEST_CRON: Record<DigestCadence, string> = {
  daily: '0 8 * * *',
  weekly: '0 8 * * 1',
};

/**
 * Which digest jobs an edition should actually register.
 *
 * A pure function rather than an `if` buried in the appliance's startup, so
 * the two properties that matter can be pinned without booting anything:
 * a channel that is OFF schedules nothing (a job that wakes every morning to
 * discover there is no SMTP server is a job that will one day log an error
 * nobody asked for), and `NOTIFY_DIGEST=off` schedules nothing while leaving
 * the ad hoc events alone.
 */
export function digestSchedule(
  config: NotifierConfig,
): readonly { readonly cadence: DigestCadence; readonly cron: string }[] {
  if (!config.enabled) return [];
  return config.digests.map((cadence) => ({ cadence, cron: DIGEST_CRON[cadence] }));
}

/**
 * ---------------------------------------------------------------------------
 * Per-tenant preferences (workplan 0030 T4)
 * ---------------------------------------------------------------------------
 *
 * The appliance is one tenant and one `.env`, so `NOTIFY_DIGEST` IS its
 * preference. Managed is not: one operator's SMTP serves many tenants, and
 * how often a customer wants to hear from us is theirs to say, not ours.
 *
 * Stored in the existing `tenant.settings` JSON rather than a new column,
 * because that is what it is for and a migration for one enum would be a
 * schema change to undo later. Read defensively: this is JSON somebody could
 * have written by hand, and an unreadable preference must fall back to the
 * default rather than take the digest down.
 */
export interface TenantNotificationPrefs {
  /** How often the summary goes out. `off` keeps the ad hoc events. */
  readonly digest: DigestCadence | 'off';
  /** The language the tenant reads. */
  readonly locale: NotificationLocale;
}

export const DEFAULT_TENANT_NOTIFICATION_PREFS: TenantNotificationPrefs = {
  // On by default, and weekly rather than daily: a managed customer is not
  // watching the appliance's log, and one summary a week is the cadence
  // somebody keeps reading. They can ask for daily.
  digest: 'weekly',
  locale: 'en',
};

/** Read a tenant's preferences out of its settings JSON, whatever is in it. */
export function readTenantNotificationPrefs(settings: unknown): TenantNotificationPrefs {
  const box = (settings as { notifications?: unknown } | null | undefined)?.notifications;
  if (!box || typeof box !== 'object') return DEFAULT_TENANT_NOTIFICATION_PREFS;
  const raw = box as { digest?: unknown; locale?: unknown };
  const digest =
    raw.digest === 'daily' || raw.digest === 'weekly' || raw.digest === 'off'
      ? raw.digest
      : // Anything else — a typo, an older shape, a hand-edited row — takes
        // the default. Never silence: a value we cannot read must not be the
        // reason somebody stops hearing about their own migration.
        DEFAULT_TENANT_NOTIFICATION_PREFS.digest;
  const locale = raw.locale === 'nl' ? 'nl' : 'en';
  return { digest, locale };
}

/** Merge a preference change into a tenant's settings, touching nothing else. */
export function withTenantNotificationPrefs(
  settings: unknown,
  prefs: TenantNotificationPrefs,
): Record<string, unknown> {
  const base =
    settings && typeof settings === 'object' ? (settings as Record<string, unknown>) : {};
  // Spread rather than replace: `settings` is shared with everything else
  // that keeps tenant configuration there, and a preference edit that dropped
  // a neighbouring key would be a silent data loss.
  return { ...base, notifications: { digest: prefs.digest, locale: prefs.locale } };
}

/**
 * Is today this tenant's digest day?
 *
 * Managed runs ONE daily task and asks this per tenant, rather than a task per
 * cadence: cadences are a per-tenant preference there, and a job that had to
 * be rescheduled whenever a customer changed a dropdown would be a scheduler
 * built out of settings rows.
 *
 * `weekday` is `Date.getDay()` — 0 is Sunday. Monday for the weekly digest,
 * so a week's queue lands at the start of a working week rather than at the
 * end of one.
 */
export function digestDueToday(
  prefs: TenantNotificationPrefs,
  weekday: number,
): DigestCadence | undefined {
  if (prefs.digest === 'off') return undefined;
  if (prefs.digest === 'daily') return 'daily';
  return weekday === 1 ? 'weekly' : undefined;
}

/**
 * Read the channel's configuration from the environment.
 *
 * Environment rather than the mapping file on purpose: notifications are an
 * APPLIANCE-wide concern (who gets told), not a per-migration one, and the
 * appliance already takes its secrets this way — `.env`, gitignored, 600
 * (hard rule 3: never inline, never in the repo).
 *
 * THE HALF-CONFIGURED CASE IS THE INTERESTING ONE. Nothing set at all is the
 * normal, expected default and says so plainly. But an operator who set
 * `SMTP_HOST` and stopped has plainly TRIED to turn this on, and silently
 * treating that as "off" would leave them believing they are covered. So a
 * partial configuration reports exactly which variables are missing —
 * still off, but never quietly (hard rule 9).
 */
export function readNotifierConfig(env: {
  readonly [key: string]: string | undefined;
}): NotifierConfig {
  const host = env.SMTP_HOST?.trim();
  const from = env.NOTIFY_FROM?.trim();
  const to = (env.NOTIFY_TO ?? '')
    .split(',')
    .map((address) => address.trim())
    .filter(Boolean);

  const touched = Boolean(host || from || to.length > 0 || env.SMTP_USER || env.SMTP_PASSWORD);
  if (!touched) {
    return { enabled: false, reason: 'no SMTP settings configured (SMTP_HOST, NOTIFY_FROM, NOTIFY_TO)' };
  }

  const missing: string[] = [];
  if (!host) missing.push('SMTP_HOST');
  if (!from) missing.push('NOTIFY_FROM');
  if (to.length === 0) missing.push('NOTIFY_TO');
  if (missing.length > 0) {
    return {
      enabled: false,
      reason:
        `SMTP is partly configured and therefore OFF — missing: ${missing.join(', ')}. ` +
        'Set them all, or unset the rest to silence this.',
    };
  }

  // Deliberately an exact string match, and deliberately not defaulted from
  // anything else: nothing should switch certificate checking off by accident.
  const allowSelfSigned = env.SMTP_ALLOW_SELF_SIGNED === 'true';
  if (allowSelfSigned && env.NODE_ENV === 'production') {
    return {
      enabled: false,
      reason:
        'SMTP_ALLOW_SELF_SIGNED is set and NODE_ENV is production. That switch exists so ' +
        'tests can reach a self-signed mail server, and accepting any certificate in ' +
        'production would let anything that can answer on the SMTP port read what is sent ' +
        'to it. Notifications are OFF until it is unset — unsetting it is the fix.',
    };
  }

  const secure = env.SMTP_SECURE === 'true';
  const parsedPort = Number.parseInt(env.SMTP_PORT ?? '', 10);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : secure ? 465 : 587;
  const locale: NotificationLocale = env.NOTIFY_LOCALE === 'nl' ? 'nl' : 'en';

  return {
    enabled: true,
    smtp: {
      host: host!,
      port,
      secure,
      ...(env.SMTP_USER ? { user: env.SMTP_USER } : {}),
      ...(env.SMTP_PASSWORD ? { password: env.SMTP_PASSWORD } : {}),
      ...(allowSelfSigned ? { allowSelfSignedCertificate: true } : {}),
    },
    settings: { from: from!, to, locale },
    digests: parseDigests(env.NOTIFY_DIGEST),
  };
}

/**
 * The immediate events — the ones worth interrupting someone for.
 *
 * Deliberately few. Every event that is not worth an interruption belongs in
 * the digest instead, and the fastest way to make this channel worthless is
 * to send from it often.
 */
export type NotificationEvent =
  | {
      readonly kind: 'decision_raised';
      readonly mapping?: MappingRef;
      /** The server's own sentence, rendered verbatim (prose boundary). */
      readonly summary: string;
    }
  | {
      readonly kind: 'runs_failing';
      readonly mapping: MappingRef;
      readonly consecutiveFailures: number;
      /** The server's own diagnostic, verbatim (hard rule 9). */
      readonly lastError: string;
    }
  | {
      readonly kind: 'verification_finished';
      readonly mapping: MappingRef;
      readonly passed: boolean;
    }
  | {
      /**
       * A migration is finished: the copying of every data type in it was ended.
       *
       * The appliance has sent it since workplan 0030, and the managed service
       * since 0189 T22 (the owner, 2026-12-29), from the request of the press
       * that ended the last data type (`finish-mail.ts`, the API), to the
       * organisation's active owners and admins. It says what somebody asks at
       * that moment: whose it is, whether anything is missing, and what they
       * may do with the old account now. An appliance knows neither the person
       * nor an address, and its mail says the rest.
       */
      readonly kind: 'migration_finished';
      readonly mapping: MappingRef;
      /** Whose migration, by the name the owner gave them; absent when it is nobody's, and on the appliance. */
      readonly person?: string;
      /** How many other migrations of that person are not finished: the subject then says one of theirs. */
      readonly othersOpen?: number;
      /** What was not copied, as its report counts it (`readFirstCopyCounts`, ledger); absent or 0 where everything was. */
      readonly notCopied?: number;
      /**
       * The person connected the account themselves, so the report says why and
       * not which (ADR-0035 decision 5), and the mail promises no more than that.
       */
      readonly namesWithheld?: boolean;
      /** The migration's Finish page, where the report is and what is left to do. Absent when the sender knows no address. */
      readonly url?: string;
    }
  | {
      /**
       * A grace period ends today or tomorrow, and nobody chose yet (workplan
       * 0189 T22; the owner, 2026-12-29).
       *
       * After a switch a migration goes on copying until its grace period ends
       * (0128 T2), and then it stops by itself. Sent by the morning job
       * (`the-grace-that-ends-email.ts`, the worker), once for each such
       * period, to the organisation's active owners and admins, in its
       * language. The summary says afterwards that one ended
       * (`graceEndedWithoutAChoice`); this comes while there is time.
       */
      readonly kind: 'grace_ends_soon';
      readonly mapping: MappingRef;
      /** Whose migration, by the name the owner gave them; absent when it is nobody's. */
      readonly person?: string;
      /** When the first of them ends, by its day in UTC. */
      readonly when: 'today' | 'tomorrow';
      /** Another data type of it goes on copying after this. */
      readonly partly?: boolean;
      /** Each data type whose copying stops, and when, in words: `31 December 2026 at 10:04 UTC`. */
      readonly ends: readonly { readonly domain: DiscoveryDomain; readonly at: string }[];
      /** The migration's Finish page, where one ends the copying or keeps it. Absent when the sender knows no address. */
      readonly url?: string;
    }
  | {
      readonly kind: 'rollback_finished';
      readonly mapping: MappingRef;
      /** Why the operator rolled back, in their own words — never reworded. */
      readonly reason: string;
    }
  | {
      /**
       * Somebody's access request was granted (workplan 0095).
       *
       * The only event addressed to a person who is NOT a member yet — the
       * organisation exists and their `tenant_member` row is an invitation
       * waiting for a subject (0093 T6b). So it is also the only one that has
       * to tell somebody what to DO, rather than what happened.
       */
      readonly kind: 'access_granted';
      /** What the organisation is called, so they recognise it as theirs. */
      readonly organisation: string;
      /**
       * Where to sign in. AN ADDRESS, NEVER A TOKEN.
       *
       * The issuer owns identity (ADR-0042), so this mail authorises nothing —
       * which is the property that makes forwarding or intercepting it
       * harmless, and the reason not to "improve" this into a one-click link.
       *
       * Since 2026-10-29 (0095 T6) the link ends in `#register=` and `email`
       * below, so the sign-in page can open registration with the address
       * filled in. Still no token: the fragment is the address this mail
       * prints anyway, and it binds nothing until the issuer verifies it with
       * a code (`registration-link.ts`).
       */
      readonly appUrl: string;
      /**
       * The address the invitation is bound to.
       *
       * They must register with THIS one: the binding matches on an address
       * the issuer says it verified (migration 0006), so a different address
       * signs in successfully and belongs to nothing.
       */
      readonly email: string;
      /**
       * The deployment runs the alpha (workplan 0131 T1), so the mail says so.
       * It opens with the note's welcome and then says what the Alpha means
       * (the owner, 2026-10-04).
       *
       * Set by the API from `OWNPACE_STAGE` (`accessGrantedEvent` in
       * `apps/api/src/access-notify.ts`); absent or false everywhere else, and
       * the mail then says nothing about an alpha. The conditions' line and
       * the tester guide's line (0131 T1 (b), 0144 T1) end the same paragraph.
       */
      readonly alpha?: boolean;
      /**
       * Where the Alpha conditions are, per language (0139 T4, with 0131 T1).
       * The last line of the alpha paragraph, in the mail's own language, and
       * only with `alpha`: outside the alpha there are no conditions to read.
       *
       * Both languages, not one, so the address cannot disagree with the
       * language the mail is written in: `renderEvent` picks it with the same
       * locale it writes every other line in. The API makes them from
       * `LEGAL_SITE_URL` (`alphaConditionsUrl` in `privacy-policy-link.ts`).
       */
      readonly alphaConditions?: Readonly<Record<NotificationLocale, string>>;
      /**
       * Where the tester guide is, per language (0131 T1 (b), 0144 T1): the
       * line after the conditions', the paragraph's last, and only with
       * `alpha`. Picked by the same locale, for the same reason. The API makes
       * them from `LEGAL_SITE_URL` (`testerGuideUrl` in
       * `privacy-policy-link.ts`). The guide's own page, never a section of
       * it: the mail's one fragment is the sign-in link's `#register=`
       * (0095 T6), and the guide's top is where a tester starts.
       */
      readonly testerGuide?: Readonly<Record<NotificationLocale, string>>;
      /**
       * The person used a code from somebody they know, and is in (workplan
       * 0177 §8, D6): the mail went out at once, from the door, and says so in
       * its first line. Absent or false: the owner granted a request, and the
       * mail says the person asked and the answer is yes. The door passes it;
       * since 0177's T9 the mail names the giver (`giver`).
       */
      readonly withCode?: boolean;
      /**
       * Who sent the code (0177 §12, T9): the name its giver gave, as the door
       * shows it under *Sender*, read before the code was spent. Only with
       * `withCode`. Absent, empty or blank: the first line says *someone you
       * know*, as before; never an address.
       */
      readonly giver?: string;
      /**
       * They said at the door that this address is a Google account they want
       * to move (0177 D14 (a)), so the mail carries the last screen's sentence:
       * the owner adds the address to Google's list by hand and writes when
       * that is done. Only with a code.
       */
      readonly google?: boolean;
    }
  | {
      /**
       * Somebody knocked (workplan 0093 T3).
       *
       * THE ONLY EVENT IN THIS UNION ADDRESSED TO THE OPERATOR ABOUT A PERSON
       * WHO IS NOT A MEMBER. `access_granted` and `access_declined` are the
       * two halves of the reply; this is the arrival, and until it existed
       * `POST /api/access-requests` inserted a row, wrote one log line and told
       * nobody. The queue was the intended channel, which works exactly as well
       * as somebody's habit of opening it.
       *
       * IT CARRIES NO `note`. The applicant's own words about what they are
       * moving are the most useful field on the row and they stay in the
       * database, behind authentication, where the queue shows them. An email
       * is forwarded, archived and searched far more casually than a table is
       * — the same reasoning that keeps the name and the note out of the log
       * line (§17). Address, organisation and tier are enough to decide
       * whether to open the queue, which is all this needs to do.
       */
      readonly kind: 'access_requested';
      /** Who asked. The operator replies to a person, so this is the point. */
      readonly email: string;
      /** As they typed it. Absent when they left the optional field empty. */
      readonly organisation?: string;
      /** Their own guess at a package — triage, never a commitment. */
      readonly tier?: string;
      /**
       * Not a knock but a let-in: a code let this person in at the door
       * (workplan 0177 §8, D6). The mail says so in new words, and that
       * nothing waits for the operator. Whose code it was the queue shows: the
       * door that sends this is anonymous and cannot read who a giver is, and
       * the mail needs only the fact.
       */
      readonly withCode?: true;
      /**
       * With a code: they said this address is a Google account they want to
       * move (0177 D14 (a)), so the operator is told to add it to Google's list
       * of test users, and then to write to them.
       */
      readonly google?: true;
    }
  | {
      /**
       * Somebody's access request was declined (workplan 0095 T5).
       *
       * CARRIES NOTHING. Not the organisation they named, not what they asked
       * for, and above all not the operator's note — the queue labels that
       * field "Note (for you, not for them)" in both languages, and a promise
       * made on a screen is a promise. There is also frequently no reason that
       * would help: "not right now" is the honest one, and inventing a better
       * one is worse than saying little.
       *
       * What it does carry is that a person read it and that they can reply,
       * because a refusal nobody can answer is the kind that gets forwarded to
       * a regulator rather than to us.
       */
      readonly kind: 'access_declined';
    }
  | {
      /**
       * Somebody was invited into an organisation (workplan 0156 T3).
       *
       * Until 2026-10-03 an invitation wrote a `tenant_member` row and mailed
       * nobody: the form said "No email yet; tell them yourself". The owner
       * tested it, asked why nobody heard, and chose that the invited person
       * is mailed. Like `access_granted` it is read by somebody who is not a
       * member yet, so it says what to DO, and it carries an ADDRESS, never a
       * token: the issuer owns identity (ADR-0042), the invitation binds to
       * the address the issuer says it verified (migration 0006), and a mail
       * that authorises nothing is harmless to forward or intercept.
       *
       * Unlike `access_granted`, the reader never asked us for anything. So
       * it says who invited them, and it closes with what we keep about them
       * and where the privacy policy is (privacy §4.6; GDPR Art. 14(3)(b) asks
       * for that at the first communication), as the share mail does.
       */
      readonly kind: 'member_invited';
      /** What the organisation is called, so they recognise it. */
      readonly organisation: string;
      /**
       * Who invited them, by the address that person signs in with. Absent
       * when the inviter's token carried no address; the mail then says only
       * that they are invited, in its own language, rather than a stand-in.
       */
      readonly invitedBy?: string;
      /** Where to sign in. An address, never a token (see `access_granted`). */
      readonly appUrl: string;
      /** The address the invitation is bound to, which they must sign in with. */
      readonly email: string;
      /** The privacy policy's address, in the mail's language (`privacyPolicyUrl`). */
      readonly privacyPolicy: string;
      /** The deployment runs the alpha (workplan 0131 T1), as on `access_granted`. */
      readonly alpha?: boolean;
      /**
       * Where the Alpha conditions are, in the mail's language, as the
       * privacy policy's address is (`alphaConditionsUrl`). Only with `alpha`.
       */
      readonly alphaConditions?: string;
      /** Where the tester guide is, in the mail's language (`testerGuideUrl`). Only with `alpha`. */
      readonly testerGuide?: string;
    }
  | {
      /**
       * A person's first copy is done (workplan 0154 T7; the owner,
       * 2026-09-28: *"One per person"*).
       *
       * Sent when the last of their migrations finishes its first complete
       * pass (`firstCopyOf`), and never again for that person: the moment a
       * family most wants to hear about, in one mail rather than one per
       * migration. It passes this channel's two rules: it is no summary that
       * could arrive empty, and it says only something that happened.
       *
       * Addressed to whoever runs the migrations, as every event here but the
       * three for people without an account, so it names the person. The
       * appliance's one person is its operator, and the mail names nobody.
       *
       * It counts what arrived and what was not copied, and never says
       * *everything* (2026-12-23): the first copy is done with items on the
       * failures list, and the mail in Trash and Spam is never copied. *Not
       * copied*, and not *could not be copied*: one of them may still be tried,
       * and another was left behind by a decision.
       */
      readonly kind: 'first_copy_complete';
      /** The person, by the name the owner gave them; absent for the appliance's one person. */
      readonly person?: string;
      /** What the first copy came to, per data type, in the product's order (`countFirstCopy`). */
      readonly counts: readonly FirstCopyCount[];
      /**
       * One of their migrations stopped until somebody acts
       * (`readFailingUntilSomebodyActs`, ledger): the pass that finished the
       * last first copy says nothing of another's sign-in that ended. The mail
       * then says neither that it is kept in step nor that nothing needs them
       * (2026-12-23), which the summary beside it contradicted.
       */
      readonly stopped?: boolean;
      /**
       * The organisation runs at Free's pace, one pass a day (workplan 0157
       * T5): the mail says what keeping in step means then, and the way to
       * more. Absent on a paid tier, during the alpha, and on the appliance.
       */
      readonly onePassADay?: boolean;
      /**
       * The person's page, where what arrived is seen and checked (workplan
       * 0189 T22, F34): the mail's last sentence says to open the migration in
       * the app, and did not say where the app is. Absent when the sender
       * knows no address, as on the appliance: the sentence then stands alone.
       */
      readonly url?: string;
    }
  | {
      /**
       * Migrations on *Automatic* now look for changes less often, everything
       * in them in step (workplan 0157 T7; the owner, 2026-10-05: *"sync slow
       * down once a migration is in step: yes"*, each step said in the app and
       * by email).
       *
       * Sent by the morning job (`managed-cadence-email.ts`), at most once a
       * day for an organisation, naming each migration that stepped down since
       * it was last told: to every 6 hours after 14 days in step, to once a day
       * after 30. Each step is said once (managed 0043's claim). It passes this
       * channel's two rules: it is never empty, and it says only something
       * that happened. Addressed to whoever runs the migrations, so it names
       * each one, and whose it is.
       */
      readonly kind: 'looking_less_often';
      readonly migrations: readonly {
        readonly mapping: MappingRef;
        /** Whose migration it is, by the name the owner gave them; absent when it is nobody's. */
        readonly person?: string;
        /** How often it looks now: the automatic cadence's two slower steps. */
        readonly step: 'six-hourly' | 'daily';
      }[];
    }
  | {
      /**
       * KEEP IT, OR FINISH IT? (terms §8, *We do not bill you for inattention*;
       * ADR-0014; workplan 0189 T21; the owner, 2026-12-30: *"Ja, bouw de twee
       * beloften uit paragraaf 8"*).
       *
       * Nothing is left to do in these migrations, and they still hold their
       * place. Sent by the morning job, to an organisation at most once in 30
       * days while the question stands on any of its migrations, and naming
       * every one it stands on. To everybody, on Free and during the Alpha too:
       * there it is about being done, and no plan is named.
       *
       * What each answer does is said before the person chooses, and what
       * happens without one: nothing. An answer is given in the app, never by
       * opening an address in a mail, since a mail scanner opens those too.
       */
      readonly kind: 'keep_or_finish';
      readonly migrations: readonly {
        readonly mapping: MappingRef;
        /** Whose migration it is, by the name the owner gave them; absent when it is nobody's. */
        readonly person?: string;
        readonly why: NothingLeft;
        /** The day nothing was left to do, in words: `28 November 2026`. */
        readonly since: string;
        /**
         * It steps down to one look a day this morning (0157 T7). Said here,
         * and then not in a second mail of the same morning.
         */
        readonly nowDaily?: boolean;
      }[];
      /** The plan they count for, by its name in the mail's language; absent where the month costs nothing. */
      readonly plan?: string;
      /** Where it is answered; absent when the sender knows no address. */
      readonly url?: string;
    }
  | {
      /**
       * A MIGRATION STOPS UNLESS SOMEBODY CHOOSES (terms §8, *We do not bill
       * beyond twelve months without your explicit confirmation*; ADR-0014;
       * workplan 0189 T21; the owner, 2026-12-30). Sent by the morning job
       * about a month before that day, and once more in the last week, only
       * while invoices are made and never on Free. It is the question *keep
       * it, or finish it?* with a day on it, and it is answered at the same
       * place.
       */
      readonly kind: 'stops_unless_confirmed';
      readonly migrations: readonly {
        readonly mapping: MappingRef;
        /** Whose migration it is, by the name the owner gave them; absent when it is nobody's. */
        readonly person?: string;
        /** The day of the latest deliberate choice, in words. */
        readonly confirmed: string;
      }[];
      /** The first day it does not run on, in words: `1 March 2028`. */
      readonly stops: string;
      /** The plan it counts for, by its name in the mail's language. */
      readonly plan: string;
      /** Where it is answered; absent when the sender knows no address. */
      readonly url?: string;
    }
  | {
      /**
       * IT STOPPED, SINCE NOBODY CONFIRMED IT (as above). Sent the morning of
       * that day: what was copied stays, and how to go on.
       */
      readonly kind: 'stopped_unconfirmed';
      readonly migrations: readonly {
        readonly mapping: MappingRef;
        readonly person?: string;
        /** It had been kept copying after its switch: the Finish page takes that up again. */
        readonly afterTheSwitch?: boolean;
      }[];
      /** The day it stopped, in words. */
      readonly stopped: string;
      /** Where one goes on; absent when the sender knows no address. */
      readonly url?: string;
    }
  | {
      /**
       * A migration stopped, and only a person can start it again (2026-12-23):
       * the sign-in at one of its accounts ended, or its passes keep failing for
       * another cause that does not clear by itself (`onlyAPersonEnds`).
       *
       * Managed's half of `runs_failing`, which is the appliance's. Sent by the
       * pass that failed (`the-needs-you-email.ts` in the worker), once for each
       * time it starts failing: at once for a sign-in, at the third pass for the
       * rest. Addressed to whoever runs the migrations, so it names the
       * migration and whose it is.
       *
       * It carries no `lastError`, unlike the appliance's. What a provider says
       * can name a person's folders and files, and a migration of an account
       * somebody granted through a link is not its owner's to read (ADR-0035
       * decision 5). The migration's page shows what may be shown.
       */
      readonly kind: 'migration_needs_you';
      readonly mapping: MappingRef;
      /** Whose migration, by the name the owner gave them; absent when it is nobody's. */
      readonly person?: string;
      /** What stopped it. One in almost every mail; two when both its accounts did. */
      readonly stopped: readonly StoppedOn[];
    }
  | {
      /**
       * A withdrawal from the paid contract, received (workplan 0111 T7,
       * decision 15; terms §7). The acknowledgement article 11a of the Consumer
       * Rights Directive asks for, on a durable medium: what the consumer sent
       * (their name, the contract, where this goes), and when it arrived; then
       * what follows from it, in the organisation's language.
       *
       * Sent once, by the request that records the withdrawal
       * (`routes/billing`), to the address the consumer gave.
       */
      readonly kind: 'contract_withdrawn';
      readonly organisation: string;
      /** The name the consumer gave. */
      readonly name: string;
      /** The tier the contract stood at, by its name: `Medium`. */
      readonly tier: string;
      /** When the contract was concluded, in words: `1 October 2026`. */
      readonly since: string;
      /** When the withdrawal arrived, in words: `3 October 2026 at 10:04 UTC`. */
      readonly withdrawnAt: string;
      readonly confirmTo: string;
      /** How many invoices it credits; none when nothing was invoiced. */
      readonly credits: number;
      /** Whether we had been asked to begin before the fourteen days were over: then the days used are billed. */
      readonly beganOnRequest: boolean;
    }
  | {
      /**
       * An order, confirmed (workplan 0111 T7, slice 7e; terms §6 and §7;
       * article 8(7) of the Consumer Rights Directive): what was ordered, at
       * which price, and when; and, while a consumer's fourteen days run, how
       * to withdraw and what that costs, repeating the sentence at the order
       * button when it said it.
       *
       * Sent once, by the request that records the yes (`routes/billing`), to
       * the signed-in address that gave it, in the organisation's language.
       */
      readonly kind: 'order_confirmed';
      readonly organisation: string;
      /**
       * A tier by the month, a band once, or a year paid ahead (0111 T11): names,
       * prices and months in words, `Medium`, `€29.00`, `November 2026`.
       */
      readonly order:
        | { readonly kind: 'tier'; readonly tier: string; readonly monthly: string }
        | { readonly kind: 'top_up'; readonly band: string; readonly price: string }
        | { readonly kind: 'year'; readonly tier: string; readonly price: string; readonly from: string; readonly to: string };
      /** When the yes was given, in words: `11 October 2026 at 10:04 UTC`. */
      readonly orderedAt: string;
      /** The last day to withdraw, in words; null for a business, or once the fourteen days are over. */
      readonly withdrawUntil: string | null;
      /** Whether the order button said that we begin at once, within the fourteen days. */
      readonly beganOnRequest: boolean;
      /** The terms' address, in the mail's language. */
      readonly terms: string;
    }
  | {
      /**
       * A year's credit runs out (workplan 0111 T11, slice Y3; the owner,
       * 2026-10-12: *"Send an email a month before the credit runs out? Yes,
       * one email"*): the month before the first month it does not pay in
       * full, what is left, what that month costs, and how to buy another
       * year.
       *
       * Said once per year bought, by the hourly month task
       * (`managed-month-invoices.ts`, managed 0057's claim), to the
       * organisation's active owners and admins, in its language. It passes
       * this channel's two rules: it is never empty, and it says only
       * something that happened, the credit falling short of a month.
       */
      readonly kind: 'credit_running_out';
      readonly organisation: string;
      /** The first month the credit does not pay in full, in words: `October 2027`. */
      readonly month: string;
      /** The credit left, in words: `€0.00`. */
      readonly left: string;
      /** The tier the month bills, by its name: `Medium`. */
      readonly tier: string;
      /** What that month costs, in words: `€12.00`. */
      readonly cost: string;
      /** Whether that month is one of a year's twelve, at half its monthly price. */
      readonly halfPrice: boolean;
    }
  | {
      /**
       * Money owed back to a customer that the operator gives back by hand,
       * or watches (workplan 0111; the owner, 2026-10-11). Said once by the
       * hourly push for each credit note it writes down: paid, but not
       * through Mollie (`by_hand`); a refund Mollie ended failed or canceled;
       * a refund still going a week after it was made (`refund_late`).
       *
       * ADDRESSED TO THE OPERATOR (`NOTIFY_TO`), in English, like the knock.
       * It carries numbers and never a name: the support screen's *Money to
       * give back* names the organisation, behind sign-in, and is where the
       * operator marks it paid back.
       */
      readonly kind: 'money_to_give_back';
      readonly reason: 'by_hand' | 'refund_failed' | 'refund_canceled' | 'refund_late';
      /** The organisation's id, to find it on the support screen. */
      readonly organisationId: string;
      /** The credit note's number in the books. */
      readonly creditNote: string;
      /** The number of the invoice it credits. */
      readonly invoice: string;
      /** What goes back, in cents. */
      readonly cents: number;
      /** Mollie's refund, but by hand. */
      readonly refundId?: string;
      /** Mollie's word on a late refund: queued, pending or processing. */
      readonly refundStatus?: string;
      /** A failed refund was booked on the credit note in the books, and must come off it. */
      readonly inTheBooks?: boolean;
    }
  | {
      /**
       * An owner closed their organisation from the app (workplan 0144 T8).
       *
       * The close needs nobody, and the hourly purge erases by itself. Two
       * steps of that day are still taken by hand, and promised (Alpha
       * conditions §10, privacy §9): the sign-in accounts at the identity
       * provider, and the Google addresses on Google's list of test users. Until
       * T8 the operator made every close, and so knew of each. The purge deletes
       * the rows that say who was a member, within the hour at a window of 0,
       * so the subjects are in this mail: after it they are read nowhere here.
       *
       * ADDRESSED TO THE OPERATOR (`NOTIFY_TO`), in English, like the knock. It
       * names nobody: the organisation by its id, and each account by its
       * subject, the sign-in service's own number for it, which is what
       * `idp-strays.sh --subject` takes.
       */
      readonly kind: 'organisation_closed';
      readonly organisationId: string;
      /** The window its owner chose, in days; 0 erases at the next purge. */
      readonly windowDays: number;
      /** The day from which the purge erases it, as its owner was told it: `2027-01-22` (UTC). */
      readonly erasedFrom: string;
      /** The sign-in accounts of its members, and of the members removed from it. */
      readonly subjects: readonly string[];
    }
  | {
      /**
       * Your organisation is closed (workplan 0189 T22; the owner, 2026-12-29),
       * as its own people are told: the mail above is the operator's.
       *
       * Sent by the request that closed it (`closure-mail.ts`, the API), its
       * owner's or the operator's, to its active owners and admins, in its
       * language. One of them pressed, and the others have to know, while it can
       * still be undone. And from the erasure on none of them can open the app,
       * so the list of accesses that only they can end goes with the mail.
       *
       * It says what the page says that closes and reopens, in that page's own
       * sentences (`your-organisation-is-closed.unit.test.ts` holds them to it).
       */
      readonly kind: 'your_organisation_closed';
      readonly organisation: string;
      /** Who pressed Close, by the address they sign in with. Absent when the operator closed it. */
      readonly closedBy?: string;
      /** The window chosen, in days; 0 erases at the next purge, within the hour, for good. */
      readonly windowDays: number;
      /** The day the live service erases it, in words: `28 January 2027`. */
      readonly erasedFrom: string;
      /** The close's own sentence on both its days (`erasureTimelineText`), in the mail's language. */
      readonly completes: string;
      /** The privacy policy's address, in the mail's language: its section 9 says what stays longer. */
      readonly privacyPolicy: string;
      /** The access that only they can end (`accessThatOutlivesErasure`), in the mail's language. */
      readonly access: readonly { readonly heading: string; readonly body: string; readonly where: string }[];
      /** The page that reopens it. Absent where the sender knows no address. */
      readonly url?: string;
    };

/** What brings a stopped migration back, by the button or the page that does it. */
export type WayBack =
  /** *Reconnect*, on the row of an account whose provider has a consent. */
  | 'reconnect'
  /** *Replace credentials*, on every other row. */
  | 'replace_credentials'
  /** *Connect Cirrux Drive*, for the files of a Cirrux account. */
  | 'connect_cirrux_drive'
  /** One of the first two, where the pass could not tell which account it was. */
  | 'either_button'
  /** A new grant link for the person who connected the account themselves. */
  | 'new_grant_link'
  /** The migration's own page, which says what went wrong. */
  | 'its_page';

/** One thing a migration stopped on, as `migration_needs_you` says it. */
export interface StoppedOn {
  /** The sign-in at an account ended, or its passes keep failing for another cause. */
  readonly why: 'expired' | 'failing';
  /** The data types that stopped, in the product's order. */
  readonly domains: readonly DiscoveryDomain[];
  /** Which side the pass placed it on; absent when it could not tell. */
  readonly side?: 'source' | 'target';
  /** The provider's name, in the mail's language; both accounts' where the side is not known. */
  readonly accounts: readonly string[];
  readonly wayBack: WayBack;
  /** Who gets the new link (`new_grant_link`), by the name the owner gave them. */
  readonly linkFor?: string;
  /** The page where it is put right. Absent when the sender knows no address: the mail names the page. */
  readonly url?: string;
  /**
   * During the Alpha, for a Google account: Google ends the connection after
   * about seven days, while the service's app there is in Google's test phase.
   * The mail says it is expected.
   */
  readonly googleEndsIt?: boolean;
}

/**
 * One outage, one email (workplan 0030 T2).
 *
 * A sync that fails runs again a minute later and fails again. Notifying per
 * failed pass would send sixty emails an hour about a single unplugged
 * server, and the channel would be filtered inside a day — taking the
 * decision queue's mail with it. So the rule is: say it once when the
 * failures have gone on long enough to be real, then stay quiet until the
 * condition CHANGES.
 *
 * A threshold rather than the first failure, because one failed pass is
 * usually a blip that the next pass fixes; `MAX_ITEM_ATTEMPTS` reasoning
 * applied to whole passes. Recovery resets the streak, so a second outage
 * next week notifies again — the alternative would be a channel that goes
 * quiet permanently after its first bad day.
 */
export interface FailureStreakGate {
  /**
   * Record how a pass ended. Returns the event worth sending, or `undefined`
   * when this pass changes nothing anyone needs to be told about.
   */
  record(
    mapping: MappingRef,
    outcome: 'ok' | 'failed',
    lastError?: string,
  ): NotificationEvent | undefined;
}

export function createFailureStreakGate(threshold = 3): FailureStreakGate {
  const streak = new Map<string, number>();
  return {
    record(mapping, outcome, lastError) {
      // Keyed by the ID, never the label. A migration renamed mid-outage is
      // the same migration, and keying on the name would restart its streak
      // and send a second email about an outage already reported.
      const key = mapping.id;
      if (outcome === 'ok') {
        streak.delete(key);
        return undefined;
      }
      const consecutiveFailures = (streak.get(key) ?? 0) + 1;
      streak.set(key, consecutiveFailures);
      // EXACTLY at the threshold, never above it: the fourth, fifth and
      // hundredth consecutive failure are the same outage, already reported.
      if (consecutiveFailures !== threshold) return undefined;
      return {
        kind: 'runs_failing',
        mapping,
        consecutiveFailures,
        // Verbatim — a diagnostic we reworded is a diagnostic we broke.
        lastError: lastError ?? 'no error message was recorded',
      };
    },
  };
}

/**
 * The events addressed to the platform operator, written in English only
 * whatever `NOTIFY_LOCALE` says (ADR-0013, amended 2026-10-11: the operator's
 * screens and mail are English; the owner, *"for me as operator English would
 * suffice"*). Every other event is a customer's, in both languages.
 */
type OperatorEventKind = 'access_requested' | 'money_to_give_back' | 'organisation_closed';
type CustomerEventKind = Exclude<NotificationEvent['kind'], OperatorEventKind>;

const EVENT: {
  readonly en: Record<NotificationEvent['kind'], string>;
  readonly nl: Record<CustomerEventKind, string>;
} = {
  en: {
    decision_raised: 'Ownpace — a change needs your decision',
    runs_failing: 'Ownpace — a migration keeps failing',
    verification_finished: 'Ownpace — the check has finished',
    migration_finished: 'Ownpace — the migration is finished',
    grace_ends_soon: 'Ownpace — a migration stops copying',
    rollback_finished: 'Ownpace — the migration was rolled back',
    access_requested: 'Ownpace — somebody asked for access',
    access_granted: 'Ownpace — your access is ready',
    access_declined: 'Ownpace — about your request',
    member_invited: 'Ownpace — you are invited to join an organisation',
    first_copy_complete: 'Ownpace — the first copy is done',
    looking_less_often: 'Ownpace — everything is in step, so we look less often',
    keep_or_finish: 'Ownpace — keep a migration, or finish it?',
    stops_unless_confirmed: 'Ownpace — a migration stops soon',
    stopped_unconfirmed: 'Ownpace — a migration has stopped',
    migration_needs_you: 'Ownpace — a migration needs you',
    contract_withdrawn: 'Ownpace — we received your withdrawal',
    order_confirmed: 'Ownpace — your order',
    credit_running_out: 'Ownpace — your credit is running out',
    money_to_give_back: 'Ownpace — money owed back to a customer',
    organisation_closed: 'Ownpace — an organisation was closed by its owner',
    your_organisation_closed: 'Ownpace — your organisation is closed',
  },
  nl: {
    decision_raised: 'Ownpace — een wijziging vraagt uw beslissing',
    runs_failing: 'Ownpace — een migratie blijft mislukken',
    verification_finished: 'Ownpace — de controle is afgerond',
    migration_finished: 'Ownpace — de migratie is afgerond',
    grace_ends_soon: 'Ownpace — een migratie stopt met kopiëren',
    rollback_finished: 'Ownpace — de migratie is teruggedraaid',
    access_granted: 'Ownpace — uw toegang staat klaar',
    access_declined: 'Ownpace — over uw aanvraag',
    member_invited: 'Ownpace — u bent uitgenodigd deel te nemen',
    first_copy_complete: 'Ownpace — de eerste kopie is klaar',
    looking_less_often: 'Ownpace — alles is bijgewerkt, dus we doen het wat rustiger aan',
    keep_or_finish: 'Ownpace — een migratie houden of afronden?',
    stops_unless_confirmed: 'Ownpace — een migratie stopt binnenkort',
    stopped_unconfirmed: 'Ownpace — een migratie is gestopt',
    migration_needs_you: 'Ownpace — een migratie wacht op u',
    contract_withdrawn: 'Ownpace — uw herroeping is ontvangen',
    order_confirmed: 'Ownpace — uw bestelling',
    credit_running_out: 'Ownpace — uw tegoed raakt op',
    your_organisation_closed: 'Ownpace — uw organisatie is gesloten',
  },
};

/** Same compile-time parity as `DigestLines`, for the event bodies. */
interface EventLines {
  readonly migration: string;
  readonly decisionIntro: string;
  readonly failingIntro: string;
  readonly failingTail: string;
  readonly verifyPassed: string;
  readonly verifyFailed: string;
  readonly finished: string;
  readonly finishedNotCopied: { readonly one: string; readonly many: string };
  readonly finishedNotCopiedUnnamed: { readonly one: string; readonly many: string };
  readonly finishedOldAccount: string;
  readonly finishedOthers: { readonly one: string; readonly many: string };
  readonly finishedPage: string;
  /** Its grace period ends today or tomorrow (0189 T22). */
  readonly graceAlmostOver: string;
  readonly graceEndsFor: string;
  readonly graceNobodyChose: string;
  readonly graceChoose: string;
  /** Its organisation is closed (0189 T22): the page's own sentences, `{day}` the day it is erased. */
  readonly closedBy: string;
  readonly closedNow: string;
  readonly closedReopen: string;
  readonly closedAtOnce: string;
  readonly closedLonger: string;
  readonly closedUntouched: string;
  readonly closedTheirs: string;
  readonly rolledBack: string;
  readonly rollbackReason: string;
  readonly act: string;
  readonly grantedOrganisation: string;
  readonly grantedSignIn: string;
  readonly grantedAlpha: string;
  readonly grantedConditions: string;
  readonly grantedGuide: string;
  /** The yes mail (workplan 0177 §8, D11 (a)): what happened, for a request and for a code. */
  readonly grantedAsked: string;
  readonly grantedByCode: string;
  /** The same, naming who sent the code (0177 T9): `{giver}` is the name they gave. */
  readonly grantedByCodeFrom: string;
  /** Its three numbered steps, and the line under the link. */
  readonly grantedStep1: string;
  readonly grantedStep1Why: string;
  readonly grantedStep2: string;
  readonly grantedStep3: string;
  /** After a yes about Google (D14 (a)); `{email}` is the address. */
  readonly grantedGoogle: string;
  /** The guide's address, before the person starts. */
  readonly grantedGuideFirst: string;
  /** What the account is called, as a sentence that explains the word. */
  readonly grantedName: string;
  /** The no mail (0177 §8, D12 (a)): one text, the same in both languages. */
  readonly declinedAsked: string;
  readonly declinedKept: string;
  readonly declinedOpenSource: string;
  readonly declinedReply: string;
  readonly invitedIntro: string;
  readonly invitedFrom: string;
  readonly invitedUseThisAddress: string;
  readonly invitedVerify: string;
  readonly invitedIgnore: string;
  readonly invitedPrivacy: string;
  readonly person: string;
  readonly arrived: string;
  readonly arrivedLeft: { readonly one: string; readonly many: string };
  readonly arrivedNot: { readonly one: string; readonly many: string };
  readonly arrivedNotWhere: string;
  readonly arrivedKept: string;
  readonly arrivedNothingUrgent: string;
  readonly arrivedCheck: string;
  readonly arrivedOnFree: string;
  readonly lessOften: string;
  readonly nowSixHourly: string;
  readonly nowDaily: string;
  readonly moreOften: string;
  /** The question keep or finish (0189 T21); one migration, or several. */
  readonly keepAsk: { readonly one: string; readonly many: string };
  readonly keepWhy: Readonly<Record<NothingLeft, string>>;
  /** What comes before *Finish*, where the Finish page still refuses it. */
  readonly keepFinishFirst: Readonly<Partial<Record<NothingLeft, string>>>;
  readonly keepNowDaily: string;
  readonly keepWhere: { readonly one: string; readonly many: string };
  readonly keepMeans: string;
  readonly finishMeans: string;
  readonly keepCounts: { readonly one: string; readonly many: string };
  readonly keepFree: string;
  readonly keepNoAnswer: string;
  /** A year without a confirmation (0189 T21): before it stops, and once it did. */
  readonly yearStops: { readonly one: string; readonly many: string };
  readonly yearConfirmed: string;
  readonly yearKeepMeans: string;
  readonly yearNoAnswer: { readonly one: string; readonly many: string };
  readonly yearStopped: { readonly one: string; readonly many: string };
  readonly yearGoOn: { readonly start: string; readonly keepCopying: string };
  readonly yearStays: string;
  readonly yearNothingToDo: { readonly one: string; readonly many: string };
  /** A migration that stopped until somebody acts (`migration_needs_you`). */
  readonly needsExpired: string;
  readonly needsOneExpired: string;
  readonly needsStopped: string;
  readonly needsGoogleEndsIt: string;
  readonly needsKeepsFailing: string;
  readonly needsAtSource: string;
  readonly needsAtTarget: string;
  readonly needsNothingLost: string;
  /** `{button}` is the row's own button; `needsEither` names both. */
  readonly needsButton: string;
  readonly needsReconnect: string;
  readonly needsReplace: string;
  readonly needsCirruxDrive: string;
  readonly needsEither: string;
  /** `{person}` is who connected the account. */
  readonly needsNewLink: string;
  readonly needsItsPage: string;
  readonly withdrawnReceived: string;
  readonly withdrawnConfirms: string;
  readonly withdrawnSent: string;
  readonly withdrawnName: string;
  readonly withdrawnContract: string;
  readonly withdrawnConcluded: string;
  readonly withdrawnConfirmTo: string;
  readonly withdrawnFree: string;
  readonly withdrawnCreditedInFull: string;
  readonly withdrawnCreditedRest: string;
  readonly withdrawnRefund: string;
  readonly withdrawnNothingInvoiced: string;
  readonly orderedOn: string;
  readonly orderedConfirms: string;
  readonly orderedMonthly: string;
  readonly orderedOnce: string;
  readonly orderedBilledMonthly: string;
  readonly orderedBilledOnce: string;
  /** A year paid ahead (0111 T11): `a year ahead,`, `to`, and how it is billed. */
  readonly orderedYear: string;
  readonly orderedYearTo: string;
  readonly orderedBilledYear: string;
  readonly orderedWithdrawUntil: string;
  readonly orderedWithdrawHow: string;
  readonly orderedBeganOnRequest: string;
  readonly orderedNotAsked: string;
  readonly orderedTerms: string;
  /** A year's credit running out (0111 T11, slice Y3). */
  readonly creditShort: string;
  readonly creditLeft: string;
  readonly creditAtHalf: string;
  readonly creditInvoiced: string;
  readonly creditAnotherYear: string;
  readonly and: string;
  readonly or: string;
  readonly domain: Readonly<Record<DiscoveryDomain, string>>;
}

const EVENT_BODY: Record<NotificationLocale, EventLines> = {
  en: {
    migration: 'Migration',
    decisionIntro: 'Something changed that only you can decide about:',
    failingIntro: 'This migration has failed',
    failingTail: 'times in a row. The most recent error was:',
    verifyPassed: 'The check passed: the new account matches the old one.',
    verifyFailed: 'The check did not pass. Open the app to see what differs.',
    finished:
      'This migration is finished. Nothing is copied any more. What was copied stays in the new account. ' +
      'Ownpace deleted nothing in the old one.',
    finishedNotCopied: {
      one: '1 item was not copied. The report says which one, and why.',
      many: '{n} items were not copied. The report says which ones, and why.',
    },
    finishedNotCopiedUnnamed: {
      one: '1 item was not copied. The report says why.',
      many: '{n} items were not copied. The report says why.',
    },
    // The Finish page's own two sentences (`finish.done.oldAccount`), held to it by a test.
    finishedOldAccount: 'Do not close the old account yet. Wait until you are sure that nothing is missing.',
    finishedOthers: {
      one: '{person} has 1 other migration that is not finished.',
      many: '{person} has {n} other migrations that are not finished.',
    },
    finishedPage: 'On the Finish page of this migration you find the report, and what is left for you to do.',
    graceAlmostOver:
      'You are switching over, and the grace period is almost over. While it runs, we copy what still ' +
      'arrives in the old account to the new one. After that we do not.',
    graceEndsFor: 'It ends for:',
    graceNobodyChose:
      'If you choose nothing, the copying stops by itself. What was copied stays, and you can still choose afterwards.',
    graceChoose: 'On the Finish page of this migration you can end the copying, or keep copying.',
    closedBy: 'Closed by',
    closedNow: 'This organisation is closed. Nothing is copied any more.',
    closedReopen:
      'You can reopen it until {day}. Your migrations then carry on. Until then you can still sign in, ' +
      'read, and download the reports of your migrations.',
    closedAtOnce: 'Its data is erased within about an hour. You cannot undo this.',
    closedLonger: 'A few things stay longer. The privacy policy lists them in section 9.',
    closedUntouched: 'What is at your old and your new provider stays where it is.',
    closedTheirs: 'Access that only you can end:',
    // Says what is true NOW, because that is the question somebody reading
    // this at 22:00 actually has: where is my mail arriving?
    rolledBack:
      'This migration was rolled back. The old account is the one that counts again, and ' +
      'copying has started again. If you changed the MX record for your mail, change it back ' +
      'yourself. Ownpace does not change DNS.',
    rollbackReason: 'The reason given was:',
    grantedOrganisation: 'Organisation',
    grantedSignIn: 'Sign in here:',
    // The Alpha paragraph (workplan 0131 T1). It opened with the note's
    // welcome, word for word, until the owner's text review of 2026-10-10
    // gave the mails a welcome of their own (it asks the reader to help
    // others); `an-alpha-said-out-loud.unit.test.tsx` holds the paragraph. Then the facts, word for word as the note said them until the
    // owner's welcome replaced it (0131 D4's amendment, 2026-10-04: "Welcome,
    // then the facts"). The copy before an update is the Alpha conditions §6
    // and privacy §9 (0139 T4, ops-app-sentences (a)). One line, so the
    // conditions' and the guide's lines follow it in the same paragraph.
    grantedAlpha:
      'Welcome to the Alpha! Try Ownpace at your own pace, and help others move to European ' +
      'alternatives. Nothing is charged during the Alpha. There are no backups, apart from one copy ' +
      'before each update, kept up to 7 days. So do keep your old account until you have checked ' +
      'what arrived at your new destination.',
    // Under the alpha paragraph, with the conditions' address after it (0139
    // T4, with 0131 T1). The texts' own title, as the acceptance screen and
    // the site name them.
    grantedConditions: 'Read the Alpha conditions:',
    // After it, the tester guide's address (0131 T1 (b), 0144 T1): the guide
    // page's own title, in the conditions line's form, and when to read it.
    // The invitation's; the yes mail has its own line since 0177, below.
    grantedGuide: 'Read the guide before you start:',
    // THE YES MAIL (workplan 0177 §8; the owner chose its text, D11 (a)), for
    // every request. What happened first: that the person asked and the
    // answer is yes, or that they used a code from somebody they know and are
    // in. The owner read the Dutch of the second on 2026-11-26.
    grantedAsked: 'You asked Ownpace for access. The answer is yes.',
    grantedByCode: 'You used a code from someone you know. You are in.',
    // After 0177's T9, the same line with the name the giver gave, as the door
    // shows it under *Sender*. No name: the line above, word for word.
    grantedByCodeFrom: 'You used a code from {giver}. You are in.',
    // Then three numbered steps. The third is §8's until the owner's hand
    // test (T0) gives it the sign-in service's own words.
    grantedStep1: '1. Open the sign-in page with this link:',
    grantedStep1Why: 'The link ends in your own email address. That lets the page fill it in for you.',
    // The instruction that actually matters. The invitation is bound to an
    // ADDRESS, so registering with a different one succeeds and lands the
    // person in an organisation-less account wondering what went wrong.
    grantedStep2: '2. Choose "Create your account". Use this email address:',
    grantedStep3:
      '3. Choose a password. The sign-in service then mails a code to this email address. ' +
      'With it you confirm that it is yours.',
    // The door's last screen says the same (0177 §7, D14 (a)).
    grantedGoogle:
      'You want to move away from Google. We add {email} to a list at Google by hand, ' +
      'and write to you when that is done. Until then Google does not allow the connection.',
    grantedGuideFirst: 'Read the guide before you start:',
    // *Organisation: {name}* became a sentence that explains the word, as the
    // privacy text does (§4.4).
    grantedName: 'In the app your own space is called an organisation. Yours is called:',
    // THE NO MAIL (0177 §8; the owner chose it, D12 (a)): one text, the same in
    // both languages. What they asked for, and that we cannot let them in now,
    // with no reason; that the request is kept 30 days and then deleted, which
    // is the privacy text's rule (`what-the-mails-say.unit.test.ts`); the open
    // source; and that a reply is the way to say we misunderstood. No promise
    // of a later message: nothing is kept to keep it with. Until 2026-12-28
    // the last line also said that a person reads the reply. The owner took
    // that out: *"that is over the top: ofcourse a human reads mail."*
    declinedAsked: 'You asked Ownpace for access. We cannot let you in now.',
    declinedKept: 'We keep your request for 30 days and then delete it.',
    declinedOpenSource: 'Ownpace is open source: you can also run it yourself.',
    declinedReply: 'Do you think we misunderstood you? Reply to this email.',
    // The invitation (0156 T3). Who asked comes first: the reader never
    // asked us for anything, and a mail from a stranger that names nobody
    // they know reads as phishing.
    invitedIntro: 'You are invited to join this organisation on Ownpace.',
    invitedFrom: 'The invitation is from:',
    invitedUseThisAddress:
      'Use this email address:',
    // The grant mail's words for the code, and the two buttons of the page that
    // follows, by their names (2026-12-23; the mail's own test reads them there).
    invitedVerify:
      'If you do not have an account yet, create one there with that address. The sign-in service then ' +
      'mails a code to it. With it you confirm that the address is yours. After that, choose Join or Decline.',
    invitedIgnore:
      'If you did not expect this, you can ignore it: nothing happens unless you sign in and choose Join.',
    // Privacy §4.6's bullet for the people a customer invites, as the share
    // mail closes with its own (`share-announcement.ts`).
    invitedPrivacy:
      'Ownpace, the migration service that sent this message, keeps your address, the role you ' +
      'were invited with and whether you joined; its privacy policy says why, and for how long:',
    act: 'Open the app to act on this.',
    // The first copy (0154 T7). Said without "in the new system": a person's
    // mail can go to one provider and their files to another, and "it has
    // arrived" is true of both. Counts, never *everything* (2026-12-23), and
    // where the rest is read: the report, by the name its link has
    // (`migrationReport.open`; notifications.unit.test.ts reads it there).
    person: 'Person',
    arrived: 'The first copy is done. What arrived:',
    arrivedLeft: { one: 'left as it is', many: 'left as they are' },
    arrivedNot: { one: 'not copied', many: 'not copied' },
    arrivedNotWhere:
      'What was not copied, and why, is in the report: open the migration in the app and choose The report.',
    arrivedKept: 'It is kept in step until you switch.',
    arrivedNothingUrgent: 'Nothing needs you right now.',
    // What to do next, when the reader is ready (the owner, 2026-10-18): the
    // step the tester guide names next, by the name the migration's page
    // gives it (`hub.check.name`; notifications.unit.test.ts reads it there).
    arrivedCheck: 'When you are ready, check what arrived: open the migration in the app and choose Check.',
    // Free's pace (workplan 0157 T5): what keeping in step means on Free.
    arrivedOnFree:
      'On Free that is one pass a day. A higher plan looks for changes as often as every 15 minutes: check plans in the Billing section in the app.',
    // The automatic cadence's slower steps (workplan 0157 T7), in the owner's
    // words of 2026-10-05: *"Everything is in step. We now look every 6 hours;
    // choose more often any time."* Then what a visit does (`visits.ts`).
    lessOften: 'Everything is in step, so we now look for changes less often:',
    nowSixHourly: 'Now every 6 hours',
    nowDaily: 'Now once a day',
    moreOften:
      'Choose more often any time, under \'How often to look for changes\' on each migration in the app. ' +
      'Open a migration and we look every hour again, for 14 days.',
    // Keep it, or finish it? (0189 T21.) The card in the app says the same
    // sentences (`keepOrFinish.*`), held to these by a test.
    keepAsk: {
      one: 'Do you want to keep this migration, or finish it?',
      many: 'Do you want to keep these migrations, or finish them?',
    },
    keepWhy: {
      copied: 'Everything has been copied since {since}.',
      recent_copied:
        'The last 90 days have been copied since {since}. What is older waits until you choose Copy everything.',
      kept_copying: 'You chose Keep copying on {since}.',
      paused: 'Paused since {since}. Nothing is copied, and the migration keeps its place.',
    },
    keepFinishFirst: {
      recent_copied: 'To finish it, choose Copy everything first.',
      paused: 'To finish it, choose Review and start first.',
    },
    keepNowDaily: 'We now look for changes here once a day.',
    keepWhere: {
      one: 'You answer with one click on the migration’s page in the app.',
      many: 'You answer with one click for each, in the app under Needs you.',
    },
    keepMeans: 'With Keep nothing changes. We then ask again in three months.',
    finishMeans:
      'After Finish nothing is copied any more. What was copied stays. The app takes you through it step by step.',
    keepCounts: {
      one: 'Until you finish it, it counts for your plan, {plan} this month. With Keep you confirm that.',
      many: 'Until you finish them, they count for your plan, {plan} this month. With Keep you confirm that.',
    },
    keepFree: 'This costs you nothing. We ask because the last step is yours.',
    keepNoAnswer: 'If you do not answer, nothing changes, and we ask again in a month.',
    yearStops: {
      one: 'This migration stops on {when}, unless you choose Keep. We do not bill longer than twelve months unless you confirm it.',
      many: 'These migrations stop on {when}, unless you choose Keep. We do not bill longer than twelve months unless you confirm it.',
    },
    yearConfirmed: 'Last confirmed on {when}.',
    yearKeepMeans: 'With Keep nothing changes. You confirm that the migration counts for your plan, {plan} this month.',
    yearNoAnswer: {
      one: 'If you do not answer, nothing is copied from {when}, and the migration no longer counts. What was copied stays, and you can go on later.',
      many: 'If you do not answer, nothing is copied from {when}, and they no longer count. What was copied stays, and you can go on later.',
    },
    yearStopped: {
      one: 'This migration stopped on {when}. For twelve months you did not confirm that you want to go on, and we do not bill longer than that.',
      many: 'These migrations stopped on {when}. For twelve months you did not confirm that you want to go on, and we do not bill longer than that.',
    },
    yearGoOn: {
      start: 'To go on: choose Review and start on the migration’s page.',
      keepCopying: 'To go on: choose Keep copying on its Finish page.',
    },
    yearStays: 'What was copied stays. If you go on, what arrived since is copied too.',
    yearNothingToDo: {
      one: 'If you do not want to go on, there is nothing to do. The migration no longer counts for your plan.',
      many: 'If you do not want to go on, there is nothing to do. They no longer count for your plan.',
    },
    // A migration that stopped until somebody acts (2026-12-23), in the words
    // of the card on its page and of the Accounts page's rows: *has expired*,
    // *stopped*, the button by its own name, and *carries on from where it
    // stopped* (`failure.authExpired`, `connections.standing.*`). The Alpha's
    // sentence is one, so that what Google does every seven days does not read
    // as a fault. "Because of this": a pass that could not sign in, or was
    // refused, copied and removed nothing by it; the mail says no more.
    needsExpired: 'The connection to this account has expired:',
    needsOneExpired: 'The connection to one of these accounts has expired:',
    needsStopped: 'Stopped because of it:',
    needsGoogleEndsIt:
      'During the Alpha, Google ends a connection after about seven days. That is normal, and nothing is broken.',
    needsKeepsFailing: 'This migration keeps failing on:',
    needsAtSource: 'It goes wrong at the old account:',
    needsAtTarget: 'It goes wrong at the new account:',
    needsNothingLost: 'Nothing is lost. Nothing in either account was changed because of this.',
    needsButton:
      'On the Accounts page in the app, press {button} on this account. The migration then carries on from where it stopped.',
    needsReconnect: 'Reconnect',
    needsReplace: 'Replace credentials',
    needsCirruxDrive: 'Connect Cirrux Drive',
    needsEither:
      'On the Accounts page in the app, press Reconnect or Replace credentials, whichever its row shows. ' +
      'The migration then carries on from where it stopped.',
    needsNewLink:
      '{person} connected this account themselves. Tell {person} to open their own link and connect it again there. ' +
      'If that does not work, make them a new link on their page in the app. ' +
      'Once they have connected it again, the migration carries on from where it stopped.',
    needsItsPage: 'Open the migration in the app. Its page says what went wrong and what you can do.',
    // The acknowledgement of a withdrawal (0111 T7; terms §7): what was sent
    // and when, then what follows from it, in the terms' own words.
    withdrawnReceived: 'We received your withdrawal from the contract on',
    withdrawnConfirms: 'This email confirms it.',
    withdrawnSent: 'What you sent:',
    withdrawnName: 'Name',
    withdrawnContract: 'The contract',
    withdrawnConcluded: 'concluded on',
    withdrawnConfirmTo: 'Confirmation to',
    withdrawnFree: 'From that moment your organisation is on Free. Your account and your migrations stay, at Free\'s pace.',
    withdrawnCreditedInFull:
      'Nothing is billed for the days before your withdrawal: what was invoiced is credited in full, with a credit note for each invoice.',
    withdrawnCreditedRest:
      'The days you used are billed in proportion to the agreed price. What was invoiced for the days after is credited, with a credit note for each invoice.',
    withdrawnRefund: 'Whatever you paid above what you owe, we pay back within 14 days, by the means of payment you used.',
    withdrawnNothingInvoiced: 'Nothing was invoiced that needs crediting.',
    // The order's confirmation (0111 T7, slice 7e; terms §6, §7): what was
    // ordered and when, then the withdrawal, in the order button's own words.
    orderedOn: 'You ordered, with obligation to pay, on',
    orderedConfirms: 'This email confirms it.',
    orderedMonthly: 'a month',
    orderedOnce: 'more data room, once, for',
    orderedBilledMonthly: 'Each month is billed in advance (terms §8).',
    orderedBilledOnce: 'It is billed once.',
    orderedYear: 'a year ahead,',
    orderedYearTo: 'to',
    orderedBilledYear:
      'It is billed now, as credit: each month of the year pays half the monthly price of the plan it used, and what is left after the year pays the months after it, at the full price. It is not refunded, and what is left ends if you close your account (terms §8).',
    orderedWithdrawUntil: 'As a consumer you may withdraw from this contract without giving a reason, until the end of',
    orderedWithdrawHow:
      'Use Withdraw from contract here on the Billing page in the app, or send an unambiguous statement to support@ownpace.eu. You may use the model form in §15 of the terms.',
    orderedBeganOnRequest:
      'You asked us to begin at once, within those 14 days. If you withdraw, you pay for the part of the service already provided, in proportion to the agreed price, and no more.',
    orderedNotAsked: 'If you withdraw, you pay nothing for the days already used.',
    orderedTerms: 'The terms:',
    // A year's credit running out (0111 T11, slice Y3): what is left, what the
    // month costs, in the words of its invoice line, and what to do. The plan
    // is named in the mail's language (the owner decided on 2026-11-24: Dutch
    // names in Dutch copy); the invoice line keeps its words (workplan 0180).
    creditShort: 'Your credit does not pay for all of',
    creditLeft: 'Credit left',
    creditAtHalf: 'at half the monthly price (a year ahead)',
    creditInvoiced: 'What your credit does not pay is invoiced at the start of each month, month by month (terms §8).',
    creditAnotherYear:
      'To keep paying ahead, buy another year under A year ahead on the Billing page in the app: six months of the monthly price, for twelve months at half price.',
    and: 'and',
    or: 'or',
    domain: { email: 'email', calendar: 'calendar', contact: 'contacts', file: 'files', task: 'tasks' },
  },
  nl: {
    migration: 'Migratie',
    decisionIntro: 'Er is iets veranderd wat uw aandacht vraagt:',
    failingIntro: 'Deze migratie is',
    failingTail: 'keer achter elkaar mislukt. De laatste fout was:',
    verifyPassed: 'De controle is geslaagd: het nieuwe account komt overeen met het oude.',
    verifyFailed: 'De controle is niet geslaagd. Open de app om te zien wat afwijkt.',
    finished:
      'Deze migratie is afgerond. Er wordt niets meer gekopieerd. Wat gekopieerd is, blijft in het nieuwe ' +
      'account staan. Ownpace heeft in het oude account niets verwijderd.',
    finishedNotCopied: {
      one: '1 item is niet gekopieerd. In het rapport staat welk, en waarom.',
      many: '{n} items zijn niet gekopieerd. In het rapport staat welke, en waarom.',
    },
    finishedNotCopiedUnnamed: {
      one: '1 item is niet gekopieerd. In het rapport staat waarom.',
      many: '{n} items zijn niet gekopieerd. In het rapport staat waarom.',
    },
    finishedOldAccount: 'Zeg het oude account nog niet op. Wacht tot u zeker weet dat er niets ontbreekt.',
    finishedOthers: {
      one: '{person} heeft nog 1 migratie die niet is afgerond.',
      many: '{person} heeft nog {n} migraties die niet zijn afgerond.',
    },
    finishedPage: 'Op de pagina Afronden van deze migratie vindt u het rapport, en wat u zelf nog kunt doen.',
    graceAlmostOver:
      'U bent aan het overstappen, en de overgangsperiode is bijna voorbij. Zolang die loopt, kopiëren wij ' +
      'wat nog in het oude account binnenkomt naar het nieuwe. Daarna niet meer.',
    graceEndsFor: 'Die loopt af voor:',
    graceNobodyChose:
      'Kiest u niets, dan stopt het kopiëren vanzelf. Wat gekopieerd is, blijft staan, en u kunt daarna nog kiezen.',
    graceChoose: 'Op de pagina Afronden van deze migratie kunt u het kopiëren beëindigen, of blijven kopiëren.',
    closedBy: 'Gesloten door',
    closedNow: 'Deze organisatie is gesloten. Er wordt niets meer gekopieerd.',
    closedReopen:
      'Heropenen kan tot {day}. Uw migraties gaan dan weer verder. Tot dan kunt u nog inloggen, lezen en ' +
      'de rapporten van uw migraties downloaden.',
    closedAtOnce: 'De gegevens worden binnen ongeveer een uur gewist. Dit kunt u niet ongedaan maken.',
    closedLonger: 'Een paar dingen blijven langer staan. De privacyverklaring noemt ze in paragraaf 9.',
    closedUntouched: 'Wat bij uw oude en uw nieuwe aanbieder staat, blijft daar staan.',
    closedTheirs: 'Toegang die alleen u kunt beëindigen:',
    rolledBack:
      'Deze migratie is teruggedraaid. Het oude account is weer leidend en de ' +
      'synchronisatie loopt weer. Is het MX-record gewijzigd, zet het dan handmatig ' +
      'terug — dit systeem wijzigt geen DNS.',
    rollbackReason: 'Met als reden:',
    grantedOrganisation: 'Organisatie',
    grantedSignIn: 'Meld u hier aan:',
    grantedAlpha:
      'Welkom bij Ownpace in de Alpha! Probeer Ownpace rustig uit in uw eigen tempo, en help anderen makkelijker over te ' +
      'stappen naar Europese alternatieven. Gedurende de Alpha zijn alle pakketten gratis: er wordt niets in rekening gebracht. ' +
      'Er worden geen back-ups gemaakt, op één kopie vlak voor elke update na, die hoogstens 7 dagen ' +
      // The last sentence says to keep the old account, as the English does and
      // as the screen that asks for the yes says it (workplan 0189 T7, small
      // finding l). It said *"voordat u iets verwijdert uit uw oude systeem"*.
      'wordt bewaard. Houd uw oude account dus aan tot u hebt gecontroleerd wat er is aangekomen.',
    grantedConditions: 'Lees de voorwaarden:',
    grantedGuide: 'Lees de handleiding:',
    // The owner's own words, 2026-12-28, on reading the list of sentences that
    // workplan 0189's first step changed: *"U hebt Ownpace om toegang gevraagd,
    // en bent toegelaten."* It said *"… gevraagd. Het antwoord is ja."*, and
    // before 0189 T8 *"U vroeg Ownpace om toegang. Het antwoord is ja."* The
    // English keeps its two sentences.
    grantedAsked: 'U hebt Ownpace om toegang gevraagd, en bent toegelaten.',
    grantedByCode: 'U gebruikte een code van iemand die u kent. U bent toegelaten.',
    grantedByCodeFrom: 'U gebruikte een code van {giver}. U bent toegelaten.',
    grantedStep1: '1. Open de aanmeldpagina met deze link:',
    grantedStep1Why: 'De link eindigt op uw eigen e-mailadres. Zo kan de pagina het voor u invullen.',
    grantedStep2: "2. Kies 'Maak uw account aan'. Gebruik dit e-mailadres:",
    grantedStep3:
      '3. Kies een wachtwoord. De aanmeldservice mailt daarna een code naar dit e-mailadres. ' +
      'Daarmee bevestigt u dat het van u is.',
    grantedGoogle:
      'U wilt weg bij Google. Wij zetten {email} met de hand op een lijst bij Google, ' +
      'en schrijven u als dat is gebeurd. Tot dan laat Google de verbinding niet toe.',
    grantedGuideFirst: 'Lees de handleiding voordat u begint:',
    grantedName: 'In de app heet uw eigen ruimte een organisatie. De uwe heet:',
    declinedAsked: 'U hebt Ownpace om toegang gevraagd. Wij kunnen u nu niet toelaten.',
    declinedKept: 'Wij bewaren uw aanvraag nog 30 dagen en verwijderen die daarna.',
    declinedOpenSource: 'Ownpace is open source: u kunt het ook zelf draaien.',
    declinedReply: 'Denkt u dat wij u verkeerd hebben begrepen? Beantwoord dan deze e-mail.',
    invitedIntro: 'U bent uitgenodigd om deel te nemen in een organisatie bij Ownpace.',
    invitedFrom: 'De uitnodiging komt van:',
    invitedUseThisAddress:
      'Gebruik dit e-mailadres:',
    invitedVerify:
      'Hebt u nog geen account? Maak er daar dan een aan met dit e-mailadres. De aanmeldservice mailt ' +
      'daarna een code naar dit e-mailadres. Daarmee bevestigt u dat het van u is. Kies daarna Meedoen of Afwijzen.',
    invitedIgnore:
      'Verwachtte u deze uitnodiging niet, dan kunt u deze e-mail negeren: er gebeurt niets tenzij u zich ' +
      'aanmeldt en Meedoen kiest.',
    invitedPrivacy:
      'Ownpace, de migratiedienst die dit bericht verstuurde, bewaart uw e-mailadres, de rol waarvoor ' +
      'u bent uitgenodigd en of u bent toegetreden; waarom en hoelang staat in de ' +
      'privacyverklaring:',
    act: 'Open de app om te zien wat u kunt doen.',
    person: 'Persoon',
    arrived: 'De eerste kopie is klaar. Dit is aangekomen:',
    arrivedLeft: { one: 'ongemoeid gelaten', many: 'ongemoeid gelaten' },
    arrivedNot: { one: 'niet gekopieerd', many: 'niet gekopieerd' },
    arrivedNotWhere:
      'Wat niet is gekopieerd, en waarom, staat in het rapport: open de migratie in de app en kies Het rapport.',
    arrivedKept: 'Het wordt bijgehouden tot u overstapt.',
    arrivedNothingUrgent: 'Er is niets dat dringend uw aandacht vraagt.',
    arrivedCheck:
      'Bent u er klaar voor? Controleer dan wat er is aangekomen: open de migratie in de app en kies Verificatie.',
    arrivedOnFree:
      'Op Gratis is dat één ronde per dag. Bij een hoger pakket kijken we tot maximaal iedere 15 minuten naar wijzigingen: pas het pakket aan via Facturering in de app.',
    lessOften: 'Alles is bijgewerkt, dus we doen het nu wat rustiger aan:',
    nowSixHourly: 'Nu elke 6 uur',
    nowDaily: 'Nu eens per dag',
    moreOften:
      'Kies hoe vaak moet worden gecontroleerd op wijzigingen via \'Frequentie om naar wijzigingen te kijken\' per migratie in de app. ' +
      'Opent u een migratie, dan kijken we weer 14 dagen elk uur.',
    keepAsk: {
      one: 'Wilt u deze migratie houden of afronden?',
      many: 'Wilt u deze migraties houden of afronden?',
    },
    keepWhy: {
      copied: 'Alles is gekopieerd sinds {since}.',
      recent_copied:
        'De laatste 90 dagen zijn gekopieerd sinds {since}. Wat ouder is, wacht tot u Alles kopiëren kiest.',
      kept_copying: 'U hebt op {since} gekozen voor Blijven kopiëren.',
      paused: 'Gepauzeerd sinds {since}. Er wordt niets gekopieerd, en de migratie houdt haar plek.',
    },
    keepFinishFirst: {
      recent_copied: 'Voor afronden kiest u eerst Alles kopiëren.',
      paused: 'Voor afronden kiest u eerst Controleer en start.',
    },
    keepNowDaily: 'We kijken hier nu één keer per dag naar wijzigingen.',
    keepWhere: {
      one: 'U antwoordt met één klik op de pagina van de migratie in de app.',
      many: 'U antwoordt per migratie met één klik, in de app onder Wacht op u.',
    },
    keepMeans: 'Met Houden verandert er niets. We vragen het dan over drie maanden opnieuw.',
    finishMeans:
      'Na Afronden wordt er niets meer gekopieerd. Wat gekopieerd is, blijft staan. De app helpt u er stap voor stap bij.',
    keepCounts: {
      one: 'Tot u de migratie afrondt, telt ze mee voor uw pakket, deze maand {plan}. Met Houden bevestigt u dat.',
      many: 'Tot u ze afrondt, tellen ze mee voor uw pakket, deze maand {plan}. Met Houden bevestigt u dat.',
    },
    keepFree: 'Dit kost u niets. We vragen het omdat de laatste stap van u is.',
    keepNoAnswer: 'Antwoordt u niet, dan verandert er niets, en vragen we het over een maand opnieuw.',
    yearStops: {
      one: 'Deze migratie stopt op {when}, tenzij u voor Houden kiest. We rekenen niet langer dan twaalf maanden zonder dat u dat bevestigt.',
      many: 'Deze migraties stoppen op {when}, tenzij u voor Houden kiest. We rekenen niet langer dan twaalf maanden zonder dat u dat bevestigt.',
    },
    yearConfirmed: 'Voor het laatst bevestigd op {when}.',
    yearKeepMeans: 'Met Houden verandert er niets. U bevestigt dat de migratie meetelt voor uw pakket, deze maand {plan}.',
    yearNoAnswer: {
      one: 'Antwoordt u niet, dan wordt er vanaf {when} niets meer gekopieerd, en telt de migratie niet meer mee. Wat gekopieerd is, blijft staan, en u kunt later verdergaan.',
      many: 'Antwoordt u niet, dan wordt er vanaf {when} niets meer gekopieerd, en tellen ze niet meer mee. Wat gekopieerd is, blijft staan, en u kunt later verdergaan.',
    },
    yearStopped: {
      one: 'Deze migratie is gestopt op {when}. U hebt twaalf maanden niet bevestigd dat u door wilt gaan, en langer rekenen we niet.',
      many: 'Deze migraties zijn gestopt op {when}. U hebt twaalf maanden niet bevestigd dat u door wilt gaan, en langer rekenen we niet.',
    },
    yearGoOn: {
      start: 'Verdergaan: kies Controleer en start op de pagina van de migratie.',
      keepCopying: 'Verdergaan: kies Blijven kopiëren op de pagina Afronden.',
    },
    yearStays: 'Wat gekopieerd is, blijft staan. Gaat u verder, dan wordt ook gekopieerd wat er sindsdien bij kwam.',
    yearNothingToDo: {
      one: 'Wilt u niet verder, dan hoeft u niets te doen. De migratie telt niet meer mee voor uw pakket.',
      many: 'Wilt u niet verder, dan hoeft u niets te doen. Ze tellen niet meer mee voor uw pakket.',
    },
    needsExpired: 'De verbinding met dit account is verlopen:',
    needsOneExpired: 'De verbinding met een van deze accounts is verlopen:',
    needsStopped: 'Daardoor staat nu stil:',
    needsGoogleEndsIt:
      'Tijdens de Alpha stopt Google een verbinding na ongeveer zeven dagen. Dat is normaal. Er is niets stuk.',
    needsKeepsFailing: 'Deze migratie blijft mislukken bij:',
    needsAtSource: 'Het gaat mis bij het oude account:',
    needsAtTarget: 'Het gaat mis bij het nieuwe account:',
    needsNothingLost: 'Er gaat niets verloren. In geen van beide accounts is hierdoor iets veranderd.',
    needsButton:
      "Ga in de app naar Accounts en kies bij dit account '{button}'. De migratie gaat dan verder waar die was gebleven.",
    needsReconnect: 'Opnieuw verbinden',
    needsReplace: 'Inloggegevens vervangen',
    needsCirruxDrive: 'Cirrux Drive verbinden',
    needsEither:
      "Ga in de app naar Accounts en kies 'Opnieuw verbinden' of 'Inloggegevens vervangen', welke van de twee er bij het account staat. " +
      'De migratie gaat dan verder waar die was gebleven.',
    needsNewLink:
      '{person} heeft dit account zelf verbonden. Vertel {person} dat de eigen link weer open moet. Daar verbindt {person} het account opnieuw. ' +
      'Lukt dat niet, maak dan in de app op de pagina van {person} een nieuwe link. ' +
      'Zodra {person} het account opnieuw heeft verbonden, gaat de migratie verder waar die was gebleven.',
    needsItsPage: 'Open de migratie in de app. Op die pagina staat wat er misging en wat u kunt doen.',
    withdrawnReceived: 'We hebben uw herroeping van de overeenkomst ontvangen op',
    withdrawnConfirms: 'Met deze e-mail bevestigen we dat.',
    withdrawnSent: 'Wat u stuurde:',
    withdrawnName: 'Naam',
    withdrawnContract: 'De overeenkomst',
    withdrawnConcluded: 'gesloten op',
    withdrawnConfirmTo: 'Bevestiging naar',
    withdrawnFree: 'Vanaf dat moment staat uw organisatie op Gratis. Uw account en uw migraties blijven, in het tempo van Gratis.',
    withdrawnCreditedInFull:
      'Voor de dagen vóór uw herroeping wordt niets in rekening gebracht: wat gefactureerd is, crediteren we volledig, met een creditnota per factuur.',
    withdrawnCreditedRest:
      'De dagen die u gebruikte, worden naar verhouding van de afgesproken prijs in rekening gebracht. Wat voor de dagen erna gefactureerd is, crediteren we, met een creditnota per factuur.',
    withdrawnRefund: 'Wat u meer betaalde dan u verschuldigd bent, betalen we binnen 14 dagen terug, met het betaalmiddel dat u gebruikte.',
    withdrawnNothingInvoiced: 'Er is niets gefactureerd dat gecrediteerd hoeft te worden.',
    orderedOn: 'U bestelde met betalingsverplichting op',
    orderedConfirms: 'Met deze e-mail bevestigen we dat.',
    orderedMonthly: 'per maand',
    orderedOnce: 'extra data, eenmalig, voor',
    orderedBilledMonthly: 'Elke maand wordt vooraf gefactureerd (voorwaarden §8).',
    orderedBilledOnce: 'Het wordt eenmalig gefactureerd.',
    orderedYear: 'een jaar vooruit,',
    orderedYearTo: 'tot en met',
    orderedBilledYear:
      'Het wordt nu gefactureerd, als tegoed: elke maand van het jaar betaalt de helft van de maandprijs van het pakket dat ze gebruikte, en wat na het jaar over is, betaalt de maanden daarna tegen de volle prijs. Het wordt niet terugbetaald, en wat er over is vervalt als u uw account sluit (voorwaarden §8).',
    orderedWithdrawUntil: 'Als consument kunt u deze overeenkomst zonder opgave van redenen herroepen, tot het einde van',
    orderedWithdrawHow:
      'Gebruik Hier de overeenkomst herroepen op de pagina Facturering in de app, of stuur een ondubbelzinnige verklaring aan support@ownpace.eu. U kunt het modelformulier in §15 van de voorwaarden gebruiken.',
    orderedBeganOnRequest:
      'U hebt ons gevraagd direct te beginnen, binnen die 14 dagen. Herroept u, dan betaalt u voor het deel van de dienst dat al geleverd is, naar verhouding van de afgesproken prijs, en niet meer.',
    orderedNotAsked: 'Herroept u, dan betaalt u niets voor de dagen die al gebruikt zijn.',
    orderedTerms: 'De voorwaarden:',
    creditShort: 'Uw tegoed is niet genoeg voor heel',
    creditLeft: 'Tegoed over',
    creditAtHalf: 'voor de helft van de maandprijs (een jaar vooruit)',
    creditInvoiced: 'Wat uw tegoed niet betaalt, wordt aan het begin van elke maand gefactureerd, per maand (voorwaarden §8).',
    creditAnotherYear:
      'Wilt u vooruit blijven betalen, koop dan nog een jaar onder Een jaar vooruit op de pagina Facturering in de app: zes keer de maandprijs, voor twaalf maanden tegen de halve prijs.',
    and: 'en',
    or: 'of',
    domain: { email: 'e-mail', calendar: 'agenda', contact: 'contacten', file: 'bestanden', task: 'taken' },
  },
};

/** The knock's own lines, to the operator: English only (`OperatorEventKind`). */
const ACCESS_REQUESTED = {
  intro: 'Someone has asked for access. Nothing has been granted.',
  from: 'From:',
  organisation: 'Organisation:',
  tier: 'Plan they guessed at:',
  // A code let somebody in at the door (workplan 0177 §8, D6): nothing waits.
  letIn: 'Someone was let in with a recommendation. Nothing is waiting for you. The queue shows whose it was.',
  // After a yes to the door's question about Google (0177 D14 (a)).
  google:
    "They said this address is a Google account they want to move. Add it to Google's list of test users, then write to them.",
  letInSubject: 'Ownpace — somebody was let in with a recommendation',
} as const;

/** Money owed back to a customer, as the hourly push tells the operator of it. */
export type MoneyToGiveBackEvent = Extract<NotificationEvent, { readonly kind: 'money_to_give_back' }>;

/** An organisation its owner closed, as the operator is told of it. */
export type OrganisationClosedEvent = Extract<NotificationEvent, { readonly kind: 'organisation_closed' }>;

/** The operator's kinds, one entry each: a kind added above and missing here does not compile. */
const TO_THE_OPERATOR: Readonly<Record<OperatorEventKind, true>> = {
  access_requested: true,
  money_to_give_back: true,
  organisation_closed: true,
};

/** Whether an event is addressed to the operator, and so in English. */
function isOperatorEvent(
  event: NotificationEvent,
): event is Extract<NotificationEvent, { readonly kind: OperatorEventKind }> {
  return event.kind in TO_THE_OPERATOR;
}

/**
 * A SUBJECT SAYS WHO AND WHAT (workplan 0189 T22, finding F34).
 *
 * In a list of mails the subject is all a person reads. One subject for every
 * invitation named neither who invites nor the organisation, and one subject
 * for every migration that stopped came, during the Alpha, each week for each
 * Google account. So these mails name the person and what happened after the
 * dash, which the owner keeps (2026-12-28), in the words their bodies use.
 * Where a name is not known, or is nothing a mail may carry, the subject is
 * the fixed one of `EVENT`.
 */
const SUBJECT = {
  en: {
    invitedByTo: 'Ownpace — {who} invites you to {organisation}',
    invitedBy: 'Ownpace — {who} invites you',
    invitedTo: 'Ownpace — you are invited to {organisation}',
    expiredOf: "Ownpace — {person}'s connection to {account} has expired",
    expired: 'Ownpace — the connection to {account} has expired',
    oneExpiredOf: 'Ownpace — a connection of {person} has expired',
    oneExpired: 'Ownpace — a connection has expired',
    failingOf: "Ownpace — {person}'s migration keeps failing",
    failing: 'Ownpace — a migration keeps failing',
    needsYouOf: "Ownpace — {person}'s migration needs you",
    firstCopyOf: "Ownpace — {person}'s first copy is done",
    finishedOf: "Ownpace — {person}'s migration is finished",
    oneFinishedOf: "Ownpace — one of {person}'s migrations is finished",
    stopsOf: "Ownpace — {person}'s migration stops copying {when}",
    partStopsOf: "Ownpace — part of {person}'s migration stops copying {when}",
    stops: 'Ownpace — a migration stops copying {when}',
    partStops: 'Ownpace — part of a migration stops copying {when}',
    today: 'today',
    tomorrow: 'tomorrow',
    closedOf: 'Ownpace — {organisation} is closed',
    keepOf: "Ownpace — keep {person}'s migration, or finish it?",
    keepThese: 'Ownpace — keep these migrations, or finish them?',
    yearStops: 'Ownpace — a migration stops on {when}',
    yearStopsOf: "Ownpace — {person}'s migration stops on {when}",
    yearTheseStop: 'Ownpace — these migrations stop on {when}',
    yearStoppedOf: "Ownpace — {person}'s migration has stopped",
    yearTheseStopped: 'Ownpace — these migrations have stopped',
  },
  nl: {
    invitedByTo: 'Ownpace — {who} nodigt u uit bij {organisation}',
    invitedBy: 'Ownpace — {who} nodigt u uit',
    invitedTo: 'Ownpace — u bent uitgenodigd bij {organisation}',
    expiredOf: 'Ownpace — de verbinding van {person} met {account} is verlopen',
    expired: 'Ownpace — de verbinding met {account} is verlopen',
    oneExpiredOf: 'Ownpace — een verbinding van {person} is verlopen',
    oneExpired: 'Ownpace — een verbinding is verlopen',
    failingOf: 'Ownpace — de migratie van {person} blijft mislukken',
    failing: 'Ownpace — een migratie blijft mislukken',
    needsYouOf: 'Ownpace — de migratie van {person} wacht op u',
    firstCopyOf: 'Ownpace — de eerste kopie van {person} is klaar',
    finishedOf: 'Ownpace — de migratie van {person} is afgerond',
    oneFinishedOf: 'Ownpace — een migratie van {person} is afgerond',
    stopsOf: 'Ownpace — de migratie van {person} stopt {when} met kopiëren',
    partStopsOf: 'Ownpace — een deel van de migratie van {person} stopt {when} met kopiëren',
    stops: 'Ownpace — een migratie stopt {when} met kopiëren',
    partStops: 'Ownpace — een deel van een migratie stopt {when} met kopiëren',
    today: 'vandaag',
    tomorrow: 'morgen',
    closedOf: 'Ownpace — {organisation} is gesloten',
    keepOf: 'Ownpace — de migratie van {person} houden of afronden?',
    keepThese: 'Ownpace — deze migraties houden of afronden?',
    yearStops: 'Ownpace — een migratie stopt op {when}',
    yearStopsOf: 'Ownpace — de migratie van {person} stopt op {when}',
    yearTheseStop: 'Ownpace — deze migraties stoppen op {when}',
    yearStoppedOf: 'Ownpace — de migratie van {person} is gestopt',
    yearTheseStopped: 'Ownpace — deze migraties zijn gestopt',
  },
} as const satisfies Record<NotificationLocale, Record<string, string>>;

/** The most of a name a subject carries. An address a person signs in with fits; a sentence does not. */
const NAME_IN_A_SUBJECT = 60;

/**
 * A name as a subject may carry it: on one line, with nothing in it that
 * nobody sees, and no longer than a list of mails shows. Undefined where
 * nothing a person reads is left. A subject is a header, so a line break in a
 * name must never reach it.
 */
function forSubject(name: string | undefined): string | undefined {
  if (name === undefined) return undefined;
  const plain = name
    .replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain === '') return undefined;
  return shortened(plain, NAME_IN_A_SUBJECT);
}

/** A subject's sentence with its names written in. Split and joined, so a name is written as it is. */
function named(sentence: string, names: Readonly<Record<string, string>>): string {
  return Object.entries(names).reduce((said, [key, value]) => said.split(`{${key}}`).join(value), sentence);
}

/** The subject that names who and what, or undefined where the event's fixed one says it. */
function namedSubjectOf(event: NotificationEvent, locale: NotificationLocale): string | undefined {
  const s = SUBJECT[locale];
  switch (event.kind) {
    case 'member_invited': {
      // The organisation's name only where the mail itself carries it (`organisation-name.ts`).
      const organisation = forSubject(organisationNameForMail(event.organisation) ?? undefined);
      const who = forSubject(event.invitedBy);
      if (who !== undefined && organisation !== undefined) return named(s.invitedByTo, { who, organisation });
      if (who !== undefined) return named(s.invitedBy, { who });
      if (organisation !== undefined) return named(s.invitedTo, { organisation });
      return undefined;
    }
    case 'migration_needs_you': {
      const person = forSubject(event.person);
      const [only, ...more] = event.stopped;
      // Two things stopped it: the subject says whose it is, and the mail says both.
      if (only === undefined || more.length > 0) return person === undefined ? undefined : named(s.needsYouOf, { person });
      if (only.why === 'failing') return person === undefined ? s.failing : named(s.failingOf, { person });
      // One account, named by the pass that placed it; else the pass could not tell which of the two it was.
      const account = only.accounts.length === 1 ? forSubject(only.accounts[0]) : undefined;
      if (account === undefined) return person === undefined ? s.oneExpired : named(s.oneExpiredOf, { person });
      return person === undefined ? named(s.expired, { account }) : named(s.expiredOf, { person, account });
    }
    case 'first_copy_complete': {
      const person = forSubject(event.person);
      return person === undefined ? undefined : named(s.firstCopyOf, { person });
    }
    case 'migration_finished': {
      const person = forSubject(event.person);
      if (person === undefined) return undefined;
      // Mail is done and files are not: the first to finish is not the end of a person's move.
      return named((event.othersOpen ?? 0) > 0 ? s.oneFinishedOf : s.finishedOf, { person });
    }
    case 'grace_ends_soon': {
      const person = forSubject(event.person);
      const when = s[event.when];
      if (person === undefined) return named(event.partly ? s.partStops : s.stops, { when });
      return named(event.partly ? s.partStopsOf : s.stopsOf, { when, person });
    }
    case 'keep_or_finish': {
      if (event.migrations.length > 1) return s.keepThese;
      const person = forSubject(event.migrations[0]?.person);
      return person === undefined ? undefined : named(s.keepOf, { person });
    }
    case 'stops_unless_confirmed': {
      const when = event.stops;
      if (event.migrations.length > 1) return named(s.yearTheseStop, { when });
      const person = forSubject(event.migrations[0]?.person);
      return person === undefined ? named(s.yearStops, { when }) : named(s.yearStopsOf, { person, when });
    }
    case 'stopped_unconfirmed': {
      if (event.migrations.length > 1) return s.yearTheseStopped;
      const person = forSubject(event.migrations[0]?.person);
      return person === undefined ? undefined : named(s.yearStoppedOf, { person });
    }
    case 'your_organisation_closed': {
      // An organisation nobody named is called after its owner's address, which no subject carries.
      const organisation = forSubject(organisationNameForMail(event.organisation) ?? undefined);
      return organisation === undefined ? undefined : named(s.closedOf, { organisation });
    }
    default:
      return undefined;
  }
}

/** The subject, in the event's language: an operator's is English. */
function subjectOf(event: NotificationEvent, locale: NotificationLocale): string {
  // A let-in is not a knock, and its subject says what happened (0177 §8).
  if (event.kind === 'access_requested' && event.withCode) return ACCESS_REQUESTED.letInSubject;
  if (isOperatorEvent(event)) return EVENT.en[event.kind];
  // Who and what, where the event knows them (0189 T22).
  const naming = namedSubjectOf(event, locale);
  if (naming !== undefined) return naming;
  if (locale === 'en') return EVENT.en[event.kind];
  return EVENT.nl[event.kind];
}

/** An amount in cents as the books write it: `EUR 4.00`. */
const euros = (cents: number): string => `EUR ${(cents / 100).toFixed(2)}`;

/**
 * An owner's own close, in the operator's English: what happened, from when
 * the data goes, and the two steps that are the operator's once it has gone.
 * Google's list first: the sign-in service still names each account's address
 * until the second step removes the account.
 */
function organisationClosedLines(event: OrganisationClosedEvent): string[] {
  const lines = [
    'An owner closed their organisation from the app. No new work starts for it.',
    '',
    `Organisation: ${event.organisationId}`,
    event.windowDays === 0
      ? 'Its data is erased by the next purge, within the hour. That cannot be undone.'
      : `Its data is erased on ${event.erasedFrom} (they chose ${event.windowDays} days). Until then its owner can reopen it, and then nothing below is needed.`,
    '',
    'Once it is erased, two steps are yours, by hand (Alpha conditions §10, privacy §9):',
    '',
    "1. Google's list of test users: take its members' Google addresses off it, and those of the people they helped.",
  ];
  if (event.subjects.length === 0) {
    lines.push('2. No sign-in account: nobody signed in to it.');
  } else {
    lines.push("2. The sign-in accounts of its members and of those removed from it. From the stack's checkout:", '');
    for (const subject of event.subjects) lines.push(`./deploy/compose/idp-strays.sh --subject ${subject} --remove`);
  }
  lines.push(
    '',
    'The operator runbook says how, under Tenant offboarding, section 4. Keep this mail until both are done: after the purge, nothing here says whose accounts they were.',
  );
  return lines;
}

/** Money owed back, in the operator's English (`OperatorEventKind`). */
function moneyToGiveBackLines(event: MoneyToGiveBackEvent): string[] {
  const amount = euros(event.cents);
  const within = 'within 14 days of the withdrawal (terms §7)';
  const lines: string[] = [];
  if (event.reason === 'by_hand') {
    lines.push(
      `Credit note ${event.creditNote} credits ${amount} on invoice ${event.invoice}, which was paid, but not through Mollie.`,
      '',
      `Pay back what was paid above what is owed now by bank transfer, ${within}, and book it on the credit note in Moneybird.`,
    );
  } else if (event.reason === 'refund_late') {
    lines.push(
      `Mollie's refund ${event.refundId ?? ''} of ${amount} for credit note ${event.creditNote} is still ` +
        `${event.refundStatus ?? 'going'} a week after it was made.`,
      '',
      "A queued refund waits until Mollie's balance covers it; terms §7 promises the money back within 14 days of the withdrawal.",
    );
  } else {
    const ended = event.reason === 'refund_failed' ? 'failed' : 'canceled';
    lines.push(
      `Mollie's refund ${event.refundId ?? ''} of ${amount} for credit note ${event.creditNote} ended ${ended}: the money did not go back.`,
      '',
      `Pay it back by bank transfer, ${within}` +
        (event.inTheBooks
          ? `, and take its payment off the credit note in Moneybird (booked under ${event.refundId ?? 'the refund'}).`
          : '. It was not booked in Moneybird, and will not be.'),
    );
  }
  lines.push('', `Organisation: ${event.organisationId}`);
  lines.push(
    event.reason === 'refund_late'
      ? 'The support screen lists it under Money to give back until Mollie ends it.'
      : 'The support screen lists it under Money to give back; mark it there once it is paid back.',
  );
  return lines;
}

/**
 * The yes mail's first line for a code (0177 §8, T9): with the name its giver
 * gave, else the line the owner read. The name goes in by a function, so a
 * name that looks like a replacement pattern (`$&`) is written as it is.
 */
function byCodeLine(b: { readonly grantedByCode: string; readonly grantedByCodeFrom: string }, giver: string | undefined): string {
  const name = giver?.trim();
  return name ? b.grantedByCodeFrom.replace('{giver}', () => name) : b.grantedByCode;
}

/** Words as a sentence lists them: `email, calendar and files`. */
function listed(words: readonly string[], and: string): string {
  return words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} ${and} ${words[words.length - 1]}`;
}

/** What a migration stopped on: the account or the cause, and the data types (`migration_needs_you`). */
function stoppedLines(b: EventLines, s: StoppedOn): string[] {
  const types = listed(s.domains.map((d) => b.domain[d]), b.and);
  const accounts = s.accounts.join(` ${b.or} `);
  if (s.why === 'failing') {
    const at = s.side === undefined ? undefined : s.side === 'source' ? b.needsAtSource : b.needsAtTarget;
    return [`${b.needsKeepsFailing} ${types}.`, ...(at !== undefined && accounts !== '' ? [`${at} ${accounts}.`] : [])];
  }
  return [
    // An account whose name is not known is still named by the sentence, which then ends there.
    accounts === ''
      ? b.needsExpired.replace(/:$/, '.')
      : `${s.accounts.length > 1 ? b.needsOneExpired : b.needsExpired} ${accounts}.`,
    `${b.needsStopped} ${types}.`,
    ...(s.googleEndsIt ? [b.needsGoogleEndsIt] : []),
  ];
}

/** What brings it back, and the page it is done on, where the sender knows its address. */
function wayBackLines(b: EventLines, s: StoppedOn): string[] {
  const button = (name: string): string => b.needsButton.replace('{button}', () => name);
  const said: Record<WayBack, string> = {
    reconnect: button(b.needsReconnect),
    replace_credentials: button(b.needsReplace),
    connect_cirrux_drive: button(b.needsCirruxDrive),
    either_button: b.needsEither,
    // Split and joined, so a name that looks like a replacement pattern (`$&`) is written as it is.
    new_grant_link: b.needsNewLink.split('{person}').join(s.linkFor ?? ''),
    its_page: b.needsItsPage,
  };
  return [said[s.wayBack], ...(s.url === undefined ? [] : [s.url])];
}

/** One immediate event, rendered. Always sends — these are not summaries. */
export function renderEvent(
  event: NotificationEvent,
  requested: NotificationLocale,
): NotificationMessage {
  // An event addressed to the operator is English, whatever was asked for.
  const locale: NotificationLocale = isOperatorEvent(event) ? 'en' : requested;
  const b = EVENT_BODY[locale];
  const subject = subjectOf(event, locale);
  const lines: string[] = [];

  switch (event.kind) {
    case 'decision_raised':
      if (event.mapping) lines.push(`${b.migration}: ${mappingLabel(event.mapping)}`, '');
      lines.push(b.decisionIntro, '', event.summary);
      break;
    case 'runs_failing':
      lines.push(`${b.migration}: ${mappingLabel(event.mapping)}`, '');
      lines.push(`${b.failingIntro} ${event.consecutiveFailures} ${b.failingTail}`, '');
      // Verbatim, always: a diagnostic we reworded is a diagnostic we broke.
      lines.push(event.lastError);
      break;
    case 'verification_finished':
      lines.push(`${b.migration}: ${mappingLabel(event.mapping)}`, '');
      lines.push(event.passed ? b.verifyPassed : b.verifyFailed);
      break;
    case 'migration_finished': {
      const number = new Intl.NumberFormat(locale === 'nl' ? 'nl-NL' : 'en-GB');
      const counted = (n: number, words: { readonly one: string; readonly many: string }, person = ''): string =>
        named(n === 1 ? words.one : words.many, { n: number.format(n), person });
      lines.push(`${b.migration}: ${mappingLabel(event.mapping)}`);
      if (event.person) lines.push(`${b.person}: ${event.person}`);
      lines.push('', b.finished);
      // Before the old account: it is why not to close it yet.
      if (event.notCopied) {
        lines.push('', counted(event.notCopied, event.namesWithheld ? b.finishedNotCopiedUnnamed : b.finishedNotCopied));
      }
      lines.push('', b.finishedOldAccount);
      if (event.person && event.othersOpen) lines.push('', counted(event.othersOpen, b.finishedOthers, event.person));
      lines.push('', b.finishedPage);
      // The page it means, on a line of its own, where the sender knows it.
      if (event.url !== undefined) lines.push(event.url);
      break;
    }
    case 'access_requested':
      // A let-in, in its own words (0177 §8), the address as a knock names it.
      lines.push(event.withCode ? ACCESS_REQUESTED.letIn : ACCESS_REQUESTED.intro, '');
      lines.push(`${ACCESS_REQUESTED.from} ${event.email}`);
      // Only what they actually filled in. An empty `Organisation:` reads like
      // a value that went missing rather than a field left blank, and the
      // operator would go looking for it.
      if (event.organisation) lines.push(`${ACCESS_REQUESTED.organisation} ${event.organisation}`);
      if (event.tier) lines.push(`${ACCESS_REQUESTED.tier} ${event.tier}`);
      if (event.withCode && event.google) lines.push('', ACCESS_REQUESTED.google);
      break;
    case 'access_granted':
      // In the owner's order (0177 §8, D11 (a)): what happened; three numbered
      // steps; the guide before the person starts; what the account is
      // called; then the Alpha's paragraph and the conditions' address.
      lines.push(event.withCode ? byCodeLine(b, event.giver) : b.grantedAsked, '');
      // The sign-in page with the address after `#`, so "Create your account"
      // there fills it in (0095 T6), on a line of its own, and why under it.
      lines.push(b.grantedStep1, registrationLink(event.appUrl, locale, event.email), b.grantedStep1Why, '');
      lines.push(b.grantedStep2, event.email, '');
      lines.push(b.grantedStep3);
      // The door's last screen says the same (0177 §7): until the owner has
      // added the address at Google, Google refuses the connection.
      if (event.withCode && event.google) lines.push('', b.grantedGoogle.replace('{email}', event.email));
      if (event.alpha && event.testerGuide) lines.push('', `${b.grantedGuideFirst} ${event.testerGuide[locale]}`);
      lines.push('', `${b.grantedName} ${event.organisation}`);
      // Last, as a paragraph of its own: the steps above stay together, and
      // this is about the service rather than about signing in. The link to
      // the conditions ends it, in this mail's language (0139 T4, with 0131 T1).
      if (event.alpha) {
        lines.push('', b.grantedAlpha);
        if (event.alphaConditions) lines.push(`${b.grantedConditions} ${event.alphaConditions[locale]}`);
      }
      break;
    case 'access_declined':
      lines.push(b.declinedAsked, '', b.declinedKept, '', b.declinedOpenSource, '', b.declinedReply);
      break;
    case 'member_invited': {
      // The steps of `access_granted`, with who asked first and what we keep
      // last (0156 T3). This mail goes to an address an owner or admin chose,
      // which may be anybody's: the organisation's name is read again before
      // it is carried there, and left out where it would be refused today
      // (`organisation-name.ts`, 2026-12-25). The mail still says who invited.
      const named = organisationNameForMail(event.organisation);
      if (named !== null) lines.push(`${b.grantedOrganisation}: ${named}`, '');
      lines.push(
        event.invitedBy ? `${b.invitedIntro} ${b.invitedFrom} ${event.invitedBy}` : b.invitedIntro,
        '',
      );
      // The grant mail's link, since 2026-12-23. The bare sign-in page has one
      // line for somebody without an account, *Request access*, which asks for
      // an organisation of their own beside the one they are invited to.
      lines.push(`${b.grantedSignIn} ${registrationLink(event.appUrl, locale, event.email)}`, b.grantedStep1Why, '');
      lines.push(`${b.invitedUseThisAddress} ${event.email}`, '');
      lines.push(b.invitedVerify, '');
      lines.push(b.invitedIgnore);
      // During the alpha, the grant mail's paragraph and its two links, in
      // this mail's language (0131 T1 (b)); the privacy line stays last.
      if (event.alpha) {
        lines.push('', b.grantedAlpha);
        if (event.alphaConditions) lines.push(`${b.grantedConditions} ${event.alphaConditions}`);
        if (event.testerGuide) lines.push(`${b.grantedGuide} ${event.testerGuide}`);
      }
      lines.push('', `${b.invitedPrivacy} ${event.privacyPolicy}`);
      break;
    }
    case 'first_copy_complete': {
      const number = new Intl.NumberFormat(locale === 'nl' ? 'nl-NL' : 'en-GB');
      const counted = (n: number, words: { readonly one: string; readonly many: string }): string[] =>
        n === 0 ? [] : [`${number.format(n)} ${n === 1 ? words.one : words.many}`];
      if (event.person) lines.push(`${b.person}: ${event.person}`, '');
      lines.push(b.arrived);
      for (const c of event.counts) {
        const rest = [...counted(c.leftAsIs, b.arrivedLeft), ...counted(c.notCopied, b.arrivedNot)].join(', ');
        lines.push(`  - ${b.domain[c.domain]}: ${number.format(c.arrived)}${rest ? ` (${rest})` : ''}`);
      }
      lines.push('');
      const notCopied = event.counts.some((c) => c.notCopied > 0);
      if (notCopied) lines.push(b.arrivedNotWhere, '');
      // Neither line where one of theirs stopped until somebody acts: it is
      // not kept in step, and it needs them.
      if (!event.stopped) {
        // Not *nothing urgent* over items that may wait for a decision.
        lines.push(notCopied ? b.arrivedKept : `${b.arrivedKept} ${b.arrivedNothingUrgent}`);
        if (event.onePassADay) lines.push(b.arrivedOnFree);
        // Its own paragraph, after Free's pace: "that is one pass a day" says
        // what keeping in step means, and must follow the sentence it explains.
        lines.push('');
      }
      lines.push(b.arrivedCheck);
      // The page it means, on a line of its own, where the sender knows it (0189 T22).
      if (event.url !== undefined) lines.push(event.url);
      break;
    }
    case 'looking_less_often':
      // As the digest lists migrations: each by its name, what it is now
      // under it (0157 T7).
      lines.push(b.lessOften, '');
      for (const m of event.migrations) {
        lines.push(`${b.migration}: ${mappingLabel(m.mapping)}`);
        if (m.person) lines.push(`  - ${b.person}: ${m.person}`);
        lines.push(`  - ${m.step === 'daily' ? b.nowDaily : b.nowSixHourly}`, '');
      }
      lines.push(b.moreOften);
      break;
    case 'keep_or_finish': {
      const several = event.migrations.length === 1 ? 'one' : 'many';
      lines.push(b.keepAsk[several], '');
      for (const m of event.migrations) {
        lines.push(`${b.migration}: ${mappingLabel(m.mapping)}`);
        if (m.person) lines.push(`  - ${b.person}: ${m.person}`);
        lines.push(`  - ${named(b.keepWhy[m.why], { since: m.since })}`);
        const first = b.keepFinishFirst[m.why];
        if (first !== undefined) lines.push(`  - ${first}`);
        if (m.nowDaily) lines.push(`  - ${b.keepNowDaily}`);
        lines.push('');
      }
      // Where it is answered, then what each answer does and what the migration
      // costs, so that nobody has to choose to find out.
      lines.push(b.keepWhere[several]);
      if (event.url !== undefined) lines.push(event.url);
      lines.push('', b.keepMeans, '', b.finishMeans, '');
      lines.push(event.plan === undefined ? b.keepFree : named(b.keepCounts[several], { plan: event.plan }), '');
      lines.push(b.keepNoAnswer);
      break;
    }
    case 'stops_unless_confirmed': {
      const several = event.migrations.length === 1 ? 'one' : 'many';
      const when = event.stops;
      lines.push(named(b.yearStops[several], { when }), '');
      for (const m of event.migrations) {
        lines.push(`${b.migration}: ${mappingLabel(m.mapping)}`);
        if (m.person) lines.push(`  - ${b.person}: ${m.person}`);
        lines.push(`  - ${named(b.yearConfirmed, { when: m.confirmed })}`, '');
      }
      lines.push(b.keepWhere[several]);
      if (event.url !== undefined) lines.push(event.url);
      lines.push('', named(b.yearKeepMeans, { plan: event.plan }), '', b.finishMeans, '');
      lines.push(named(b.yearNoAnswer[several], { when }));
      break;
    }
    case 'stopped_unconfirmed': {
      const several = event.migrations.length === 1 ? 'one' : 'many';
      lines.push(named(b.yearStopped[several], { when: event.stopped }), '');
      for (const m of event.migrations) {
        lines.push(`${b.migration}: ${mappingLabel(m.mapping)}`);
        if (m.person) lines.push(`  - ${b.person}: ${m.person}`);
        lines.push(`  - ${m.afterTheSwitch ? b.yearGoOn.keepCopying : b.yearGoOn.start}`, '');
      }
      lines.push(b.yearStays);
      if (event.url !== undefined) lines.push(event.url);
      lines.push('', b.yearNothingToDo[several]);
      break;
    }
    case 'migration_needs_you': {
      lines.push(`${b.migration}: ${mappingLabel(event.mapping)}`);
      if (event.person) lines.push(`${b.person}: ${event.person}`);
      for (const s of event.stopped) lines.push('', ...stoppedLines(b, s));
      // Before what to do: a reader who learns that something stopped asks first
      // whether they lost anything.
      lines.push('', b.needsNothingLost);
      for (const s of event.stopped) {
        const [what, ...where] = wayBackLines(b, s);
        // Two of them: each says which account it is about.
        lines.push('', event.stopped.length > 1 ? `${s.accounts.join(` ${b.or} `)}: ${what}` : what!, ...where);
      }
      break;
    }
    case 'contract_withdrawn':
      lines.push(`${b.grantedOrganisation}: ${event.organisation}`, '');
      lines.push(`${b.withdrawnReceived} ${event.withdrawnAt}. ${b.withdrawnConfirms}`, '');
      lines.push(b.withdrawnSent);
      lines.push(`  - ${b.withdrawnName}: ${event.name}`);
      lines.push(`  - ${b.withdrawnContract}: Ownpace ${event.tier}, ${b.withdrawnConcluded} ${event.since}`);
      lines.push(`  - ${b.withdrawnConfirmTo}: ${event.confirmTo}`, '');
      lines.push(b.withdrawnFree, '');
      if (event.credits === 0) lines.push(b.withdrawnNothingInvoiced);
      else lines.push(event.beganOnRequest ? b.withdrawnCreditedRest : b.withdrawnCreditedInFull, '', b.withdrawnRefund);
      break;
    case 'order_confirmed':
      lines.push(`${b.grantedOrganisation}: ${event.organisation}`, '');
      lines.push(`${b.orderedOn} ${event.orderedAt}:`);
      lines.push(
        event.order.kind === 'tier'
          ? `  - Ownpace ${event.order.tier}, ${event.order.monthly} ${b.orderedMonthly}`
          : event.order.kind === 'year'
            ? `  - Ownpace ${event.order.tier}, ${b.orderedYear} ${event.order.from} ${b.orderedYearTo} ${event.order.to}: ${event.order.price}`
            : `  - ${event.order.band} ${b.orderedOnce} ${event.order.price}`,
      );
      lines.push(
        '',
        `${b.orderedConfirms} ${
          event.order.kind === 'tier' ? b.orderedBilledMonthly : event.order.kind === 'year' ? b.orderedBilledYear : b.orderedBilledOnce
        }`,
      );
      if (event.withdrawUntil !== null) {
        lines.push('', `${b.orderedWithdrawUntil} ${event.withdrawUntil}. ${b.orderedWithdrawHow}`);
        lines.push('', event.beganOnRequest ? b.orderedBeganOnRequest : b.orderedNotAsked);
      }
      lines.push('', `${b.orderedTerms} ${event.terms}`);
      break;
    case 'credit_running_out':
      lines.push(`${b.grantedOrganisation}: ${event.organisation}`, '');
      lines.push(`${b.creditShort} ${event.month}:`);
      lines.push(`  - ${b.creditLeft}: ${event.left}`);
      lines.push(`  - Ownpace ${event.tier}, ${event.month}: ${event.cost}${event.halfPrice ? `, ${b.creditAtHalf}` : ''}`, '');
      lines.push(b.creditInvoiced, '', b.creditAnotherYear);
      break;
    case 'rollback_finished':
      lines.push(`${b.migration}: ${mappingLabel(event.mapping)}`, '');
      lines.push(b.rolledBack, '');
      // The operator's own sentence, carried through untouched — the prose
      // boundary covers a human's words for the same reason it covers the
      // server's: whoever reads this needs what was actually said.
      lines.push(b.rollbackReason, event.reason);
      break;
    case 'money_to_give_back':
      lines.push(...moneyToGiveBackLines(event));
      break;
    case 'grace_ends_soon':
      lines.push(`${b.migration}: ${mappingLabel(event.mapping)}`);
      if (event.person) lines.push(`${b.person}: ${event.person}`);
      lines.push('', b.graceAlmostOver, '', b.graceEndsFor);
      for (const e of event.ends) lines.push(`  - ${b.domain[e.domain]}: ${e.at}`);
      lines.push('', b.graceNobodyChose, '', b.graceChoose);
      if (event.url !== undefined) lines.push(event.url);
      break;
    case 'your_organisation_closed':
      lines.push(`${b.grantedOrganisation}: ${event.organisation}`);
      if (event.closedBy) lines.push(`${b.closedBy}: ${event.closedBy}`);
      lines.push('', b.closedNow, '');
      if (event.windowDays === 0) lines.push(b.closedAtOnce);
      else {
        lines.push(named(b.closedReopen, { day: event.erasedFrom }));
        if (event.url !== undefined) lines.push(event.url);
      }
      lines.push('', event.completes, '', b.closedLonger, event.privacyPolicy, '', b.closedUntouched);
      if (event.access.length > 0) {
        lines.push('', b.closedTheirs);
        for (const a of event.access) lines.push(`  - ${a.heading}: ${a.body} (${a.where})`);
      }
      break;
    case 'organisation_closed':
      lines.push(...organisationClosedLines(event));
      break;
  }

  // Every event closes with "open the app to take action" — except the three
  // read by somebody who has no account. Telling them to open an app they cannot
  // open is the sentence that makes an otherwise clear email confusing, and it is
  // worse than confusing on a refusal.
  const readerHasAnApp =
    event.kind !== 'access_granted' &&
    event.kind !== 'access_declined' &&
    event.kind !== 'member_invited';
  // Nor after the first copy, which has just said that nothing is urgent and
  // what to do when the reader is ready: "act on this" under it would
  // contradict the one and repeat the other (0154 T7). Nor after a slower
  // cadence, which has just said how to choose more often (0157 T7), or after
  // the question keep or finish, which says where it is answered (0189 T21),
  // with a day on it or without one, or after a stop that nobody confirmed.
  // Nor after a withdrawal's acknowledgement or an order's confirmation, which
  // ask nothing of their reader. Nor after a credit running out, which has
  // just said what to do (0111 T11).
  // Nor under the operator's notice of a let-in, which has just said that
  // nothing waits for them (0177 §8), or of an owner's own close, whose two
  // steps are taken outside the app (0144 T8). Nor after a migration that
  // stopped, whose mail ends with the page to open and the button to press, or
  // one that is finished or about to stop copying, whose mail ends with its
  // page (0189 T22). Nor after their own organisation closed, whose mail names
  // the page while it helps.
  const nothingWaits = event.kind === 'access_requested' && event.withCode === true;
  if (
    readerHasAnApp &&
    !nothingWaits &&
    event.kind !== 'migration_finished' &&
    event.kind !== 'grace_ends_soon' &&
    event.kind !== 'first_copy_complete' &&
    event.kind !== 'looking_less_often' &&
    event.kind !== 'keep_or_finish' &&
    event.kind !== 'stops_unless_confirmed' &&
    event.kind !== 'stopped_unconfirmed' &&
    event.kind !== 'migration_needs_you' &&
    event.kind !== 'contract_withdrawn' &&
    event.kind !== 'order_confirmed' &&
    event.kind !== 'credit_running_out' &&
    event.kind !== 'organisation_closed' &&
    event.kind !== 'your_organisation_closed'
  ) {
    lines.push('', b.act);
  }
  return { subject, body: lines.join('\n') };
}
