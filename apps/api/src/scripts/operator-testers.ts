// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * `operator.sh testers`: every tester's address, ready to paste into Bcc.
 *
 * WHY IT EXISTS. The Alpha conditions promise the testers a mail before a
 * reset or the end, and after a breach (§§5, 6, 11), and the owner writes to
 * them from the support mailbox. Who the testers are is in live's database, one
 * organisation at a time: the support screens find a person by search, and the
 * people a tester invites never send a request, so the mailbox does not hold
 * them. The owner, 2026-11-29: *"make it easy for me to run and fetch all
 * mailadressess to copy/paste into bcc"*.
 *
 * WHO IS A TESTER. A person in an open organisation (`tenant.status =
 * 'active'`, which a close changes and a reopen sets back):
 *
 *   - a member who has signed in (`tenant_member.status = 'active'`), whatever
 *     their role; and
 *   - a person whose request the owner granted and who has not signed in yet:
 *     the grant made their organisation, and their membership waits for their
 *     first sign-in (`status = 'invited'`, `origin = 'requested'`, managed
 *     migration 0021).
 *
 * Left out, and counted, so the owner sees why a number is what it is: the
 * operators' own addresses (`platform_operator`, by subject or by address),
 * since they send the mail; and people a tester invited who have not joined
 * (`origin = 'invited'`), who have accepted nothing yet. Not read at all:
 * removed, declined and suspended members, and every organisation that is
 * closed, suspended or being deleted.
 *
 * ONE ADDRESS ONCE. Two addresses are the same when `lower(btrim(…))` says so,
 * which is how the access queue compares them (managed migration 0020). The
 * Bcc line keeps the first spelling in sorted order, trimmed; an address that
 * is also an operator's is left out wherever it appears.
 *
 * READ ONLY, AT THE MACHINE. It reads across organisations, and
 * `tenant_member` and `tenant` carry FORCE ROW LEVEL SECURITY keyed on one
 * organisation at a time, so it needs the owner connection `operator.sh`
 * composes. A connection those policies apply to would see no organisation and
 * answer "no testers yet", confidently and wrongly, so that is refused before
 * anything is read (as `operator.sh memberships` refuses it). It writes
 * nothing, not even a log row: the addresses go to the terminal, and from there
 * into a Bcc field, nowhere else.
 */

/** Read rows over a connection: `pg`'s pool at the machine, PGlite in tests. */
export type ReadRows = <R>(text: string, params?: readonly unknown[]) => Promise<R[]>;

/** What the command was asked: the Bcc line alone, or each address named first. */
export interface TestersCommand {
  readonly list: boolean;
}

export function parseTestersCommand(args: readonly string[]): TestersCommand | { error: string } {
  if (args.length === 0) return { list: false };
  if (args.length === 1 && args[0] === '--list') return { list: true };
  return {
    error:
      'testers takes nothing, or --list:\n' +
      '  ./deploy/compose/operator.sh testers         the Bcc line\n' +
      "  ./deploy/compose/operator.sh testers --list  each address's organisation, role and state first",
  };
}

/**
 * A membership in an open organisation, as the query hands it back. Removed,
 * declined and suspended members are not asked for, so `status` is `active`
 * or `invited`.
 */
export interface TesterRow {
  readonly email: string;
  readonly organisation: string;
  readonly role: string;
  readonly status: string;
  readonly origin: string;
  readonly since: Date | string | null;
  readonly is_operator: boolean;
}

/**
 * Every membership the command decides about, in one read. `since` is when the
 * person joined, or when the grant or invitation was made.
 */
export const TESTERS_SQL = `
SELECT btrim(m.email) AS email,
       t.name         AS organisation,
       m.role         AS role,
       m.status       AS status,
       m.origin       AS origin,
       COALESCE(m.joined_at, m.invited_at, m.created_at) AS since,
       EXISTS (SELECT 1 FROM platform_operator p
                WHERE p.user_id = m.user_id
                   OR lower(btrim(p.email)) = lower(btrim(m.email))) AS is_operator
  FROM tenant_member m
  JOIN tenant t ON t.id = m.tenant_id
 WHERE t.status = 'active'
   AND m.status IN ('active', 'invited')
 ORDER BY lower(btrim(m.email)), t.name, m.email`;

/** One line of `--list`: a membership that makes its address a tester's. */
export interface TesterLine {
  readonly email: string;
  readonly organisation: string;
  readonly role: string;
  readonly signedIn: boolean;
  readonly since: string;
}

export interface TestersReport {
  /** Each tester's address once, in the order the Bcc line gives them. */
  readonly addresses: readonly string[];
  /** Every membership that makes an address a tester's, for `--list`. */
  readonly lines: readonly TesterLine[];
  readonly organisations: number;
  /** Testers with at least one membership they signed in to. */
  readonly signedIn: number;
  /** Operators' addresses left out. */
  readonly operators: number;
  /** Addresses a tester invited that have not joined anything, left out. */
  readonly invitedNotJoined: number;
}

const keyOf = (email: string): string => email.trim().toLowerCase();

/** A day as `YYYY-MM-DD`, UTC; a value that is no date as it came. */
function dayOf(value: Date | string | null): string {
  if (value === null) return 'on a day not recorded';
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString().slice(0, 10);
}

export function classifyTesters(rows: readonly TesterRow[]): TestersReport {
  const operatorKeys = new Set(rows.filter((r) => r.is_operator).map((r) => keyOf(r.email)));
  const testerRows = rows.filter(
    (r) =>
      !operatorKeys.has(keyOf(r.email)) &&
      (r.status === 'active' || (r.status === 'invited' && r.origin === 'requested')),
  );
  const testerKeys = new Set(testerRows.map((r) => keyOf(r.email)));
  const invitedKeys = new Set(
    rows
      .filter((r) => r.status === 'invited' && r.origin === 'invited')
      .map((r) => keyOf(r.email))
      .filter((k) => !operatorKeys.has(k) && !testerKeys.has(k)),
  );

  const addresses: string[] = [];
  const seen = new Set<string>();
  for (const row of testerRows) {
    const key = keyOf(row.email);
    if (seen.has(key)) continue;
    seen.add(key);
    addresses.push(row.email.trim());
  }

  const signedInKeys = new Set(testerRows.filter((r) => r.status === 'active').map((r) => keyOf(r.email)));
  return {
    addresses,
    lines: testerRows.map((r) => ({
      email: r.email.trim(),
      organisation: r.organisation,
      role: r.role,
      signedIn: r.status === 'active',
      since: dayOf(r.since),
    })),
    organisations: new Set(testerRows.map((r) => r.organisation)).size,
    signedIn: signedInKeys.size,
    operators: operatorKeys.size,
    invitedNotJoined: invitedKeys.size,
  };
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** What the command prints; the Bcc line, when there is one, comes last. */
export function describeTesters(report: TestersReport, command: TestersCommand): string[] {
  const n = report.addresses.length;
  const lines: string[] = [];
  if (n === 0) {
    lines.push(
      'No testers yet: nobody has signed in to an open organisation, and no request you granted waits for a first sign-in.',
    );
  } else {
    const waiting = n - report.signedIn;
    lines.push(
      `The testers: ${count(n, 'address', 'addresses')}, in ${count(report.organisations, 'organisation', 'organisations')}.`,
    );
    lines.push(
      `  ${report.signedIn} signed in, ${waiting} let in who ${waiting === 1 ? 'has' : 'have'} not signed in yet.`,
    );
  }

  const leftOut: string[] = [];
  if (report.operators > 0) {
    leftOut.push(`${count(report.operators, "operator's address", "operators' addresses")} (you send the mail)`);
  }
  if (report.invitedNotJoined > 0) {
    const k = report.invitedNotJoined;
    leftOut.push(`${count(k, 'person', 'people')} a tester invited who ${k === 1 ? 'has' : 'have'} not joined yet`);
  }
  if (leftOut.length > 0) lines.push(`Left out: ${leftOut.join('; ')}.`);

  if (n === 0) return lines;

  if (command.list) {
    lines.push('');
    for (const line of report.lines) {
      const state = line.signedIn ? `signed in ${line.since}` : `let in ${line.since}, not signed in yet`;
      lines.push(`  ${line.email}  ${line.organisation}  ${line.role}  ${state}`);
    }
  }
  lines.push('', 'Paste this line into Bcc, never into To or Cc:', '', report.addresses.join(', '));
  return lines;
}

/** The refusal for a connection row security applies to: its answer would be empty for the wrong reason. */
export function testersNeedTheOwnerConnection(currentUser: string): string {
  return (
    `connected as ${currentUser}, which row level security applies to.\n\n` +
    'Every tester is in an organisation of their own, and `tenant_member` and\n' +
    '`tenant` carry FORCE ROW LEVEL SECURITY keyed on one organisation at a\n' +
    'time. This role would see none of them, and the answer would be "no\n' +
    'testers yet", confidently and wrongly.\n\n' +
    'It needs the DATABASE OWNER connection, which the wrapper composes:\n\n' +
    '    ./deploy/compose/operator.sh testers\n\n' +
    'NOTHING WAS READ.'
  );
}

/** Run the verb: the lines to print and the exit code. */
export async function runTestersVerb(
  args: readonly string[],
  read: ReadRows,
): Promise<{ lines: string[]; exitCode: number }> {
  const command = parseTestersCommand(args);
  if ('error' in command) return { lines: [command.error], exitCode: 1 };

  const [seat] = await read<{ current_user: string; bypasses: boolean }>(
    `SELECT current_user, (rolsuper OR rolbypassrls) AS bypasses
       FROM pg_roles WHERE rolname = current_user`,
  );
  if (!seat || !seat.bypasses) {
    return { lines: [testersNeedTheOwnerConnection(seat?.current_user ?? 'an unknown role')], exitCode: 1 };
  }

  const rows = await read<TesterRow>(TESTERS_SQL);
  return { lines: describeTesters(classifyTesters(rows), command), exitCode: 0 };
}
