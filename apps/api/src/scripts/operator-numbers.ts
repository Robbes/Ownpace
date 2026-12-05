// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * `operator.sh numbers`: the service's own totals, for the operator's eyes
 * (workplan 0184, decision 1).
 *
 * WHY IT EXISTS. The owner asked what Ownpace can count for its own insight,
 * and chose this on 2026-12-05: how many people asked to be let in, how many
 * organisations and members there are, and how many migrations and checks ran,
 * in all and over the last 30 and 7 days. Until now that meant an SQL session
 * on the machine. The website's visits are counted elsewhere, from the site's
 * log (`site-visits.sh`, workplan 0183); this reads only live's database.
 *
 * COUNTS, AND NOTHING THAT NAMES ANYONE. Every line is a state and three
 * numbers. No name, no address, no organisation's name and no id is selected,
 * so none can be printed: the queries below return a state and counts, and two
 * single counts, and nothing else (`an-operator-reads-the-numbers.unit.test.ts`
 * holds every statement to that).
 *
 * PRIVATE. These are the service's own business numbers (decision 5): they go
 * to the terminal of the person who ran the command and nowhere else. Never in
 * an issue, a pull request, a commit, the public repository or the business
 * repository. The output says so on its second line.
 *
 * READ ONLY, AT THE MACHINE. The counts span every organisation, and `tenant`,
 * `tenant_member`, `run` and `verification_run` carry FORCE ROW LEVEL SECURITY
 * keyed on one organisation at a time, so it needs the owner connection
 * `operator.sh` composes. A connection those policies apply to would count
 * nothing and answer "none yet", confidently and wrongly, so that is refused
 * before anything is counted, as `operator.sh testers` refuses it. Every
 * statement is a SELECT, and operator.ts runs them in one READ ONLY
 * transaction, which Postgres itself holds to that, and rolls it back.
 *
 * THE WINDOWS. "30 days" and "7 days" count from the moment of the read
 * backwards: an access request by when it was sent, an organisation by when it
 * was made, a member by when they joined (or were let in, or invited, while
 * they have not joined yet), a migration run by when it was queued, and a check
 * by when it started. The state is today's: a run queued 3 days ago that
 * failed counts under `failed` in all three columns.
 */

/**
 * How the command's one transaction begins: READ ONLY, so Postgres itself
 * refuses a write, and REPEATABLE READ, so every count is read from the same
 * snapshot and the lines add up. operator.ts begins it, runs the verb on that
 * one connection and rolls it back; the test begins it the same way.
 */
export const NUMBERS_TRANSACTION = 'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY';

/** Read rows over a connection: one `pg` client in that transaction at the machine, PGlite in tests. */
export type ReadRows = <R>(text: string, params?: readonly unknown[]) => Promise<R[]>;

/** The command takes no arguments: anything else is refused before a count is read. */
export function parseNumbersCommand(args: readonly string[]): { ok: true } | { error: string } {
  if (args.length === 0) return { ok: true };
  return {
    error:
      'numbers takes nothing:\n' +
      "  ./deploy/compose/operator.sh numbers   live's totals, counts only, for your eyes",
  };
}

/** One state of one kind of thing: how many in all, and how many of those fall in the last 30 and 7 days. */
export interface StateCount {
  readonly state: string;
  readonly all: number;
  readonly last30: number;
  readonly last7: number;
}

export interface NumbersReport {
  readonly readAt: Date;
  readonly accessRequests: readonly StateCount[];
  readonly organisations: readonly StateCount[];
  /** Organisations an operator is an active or let-in member of: the owner's own tests among them. */
  readonly organisationsWithAnOperator: number;
  readonly members: readonly StateCount[];
  /** Memberships, active or let in, held by an operator: the owner's own among the members above. */
  readonly operatorMemberships: number;
  readonly runs: readonly StateCount[];
  readonly checks: readonly StateCount[];
}

/**
 * Every statement the command runs, in the order it runs them, each written
 * out whole: no value is put into the text (workplan 0178, G2), and the one
 * value, the moment of the read, goes as `$1`. A state and three counts (in
 * all, and how many of those fall in the last 30 and 7 days), or a single
 * count. An operator is one by subject or by address, as `operator.sh testers`
 * recognises one. Exported for the test that reads them.
 */
export const NUMBERS_SQL = {
  accessRequests: `
SELECT state AS state,
       count(*)::int AS in_all,
       (count(*) FILTER (WHERE created_at >= $1::timestamptz - interval '30 days'))::int AS last_30,
       (count(*) FILTER (WHERE created_at >= $1::timestamptz - interval '7 days'))::int AS last_7
  FROM access_request
 GROUP BY state
 ORDER BY state`,
  organisations: `
SELECT t.status AS state,
       count(*)::int AS in_all,
       (count(*) FILTER (WHERE t.created_at >= $1::timestamptz - interval '30 days'))::int AS last_30,
       (count(*) FILTER (WHERE t.created_at >= $1::timestamptz - interval '7 days'))::int AS last_7
  FROM tenant t
 GROUP BY t.status
 ORDER BY t.status`,
  organisationsWithAnOperator: `
SELECT count(*)::int AS n
  FROM tenant t
 WHERE EXISTS (SELECT 1 FROM tenant_member m
                WHERE m.tenant_id = t.id
                  AND m.status IN ('active', 'invited')
                  AND EXISTS (SELECT 1 FROM platform_operator p
                               WHERE p.user_id = m.user_id
                                  OR lower(btrim(p.email)) = lower(btrim(m.email))))`,
  members: `
SELECT m.status AS state,
       count(*)::int AS in_all,
       (count(*) FILTER (WHERE COALESCE(m.joined_at, m.invited_at, m.created_at)
                               >= $1::timestamptz - interval '30 days'))::int AS last_30,
       (count(*) FILTER (WHERE COALESCE(m.joined_at, m.invited_at, m.created_at)
                               >= $1::timestamptz - interval '7 days'))::int AS last_7
  FROM tenant_member m
 GROUP BY m.status
 ORDER BY m.status`,
  operatorMemberships: `
SELECT count(*)::int AS n
  FROM tenant_member m
 WHERE m.status IN ('active', 'invited')
   AND EXISTS (SELECT 1 FROM platform_operator p
                WHERE p.user_id = m.user_id
                   OR lower(btrim(p.email)) = lower(btrim(m.email)))`,
  runs: `
SELECT r.status AS state,
       count(*)::int AS in_all,
       (count(*) FILTER (WHERE r.created_at >= $1::timestamptz - interval '30 days'))::int AS last_30,
       (count(*) FILTER (WHERE r.created_at >= $1::timestamptz - interval '7 days'))::int AS last_7
  FROM run r
 GROUP BY r.status
 ORDER BY r.status`,
  checks: `
SELECT v.state AS state,
       count(*)::int AS in_all,
       (count(*) FILTER (WHERE v.started_at >= $1::timestamptz - interval '30 days'))::int AS last_30,
       (count(*) FILTER (WHERE v.started_at >= $1::timestamptz - interval '7 days'))::int AS last_7
  FROM verification_run v
 GROUP BY v.state
 ORDER BY v.state`,
} as const;

interface StateRow {
  readonly state: string;
  readonly in_all: number;
  readonly last_30: number;
  readonly last_7: number;
}

const toCounts = (rows: readonly StateRow[]): StateCount[] =>
  rows.map((r) => ({
    state: r.state,
    all: Number(r.in_all),
    last30: Number(r.last_30),
    last7: Number(r.last_7),
  }));

/** Read every count, over a connection that sees every organisation. */
export async function readNumbers(read: ReadRows, readAt: Date): Promise<NumbersReport> {
  const at = [readAt.toISOString()];
  const single = async (text: string): Promise<number> => Number((await read<{ n: number }>(text))[0]?.n ?? 0);
  return {
    readAt,
    accessRequests: toCounts(await read<StateRow>(NUMBERS_SQL.accessRequests, at)),
    organisations: toCounts(await read<StateRow>(NUMBERS_SQL.organisations, at)),
    organisationsWithAnOperator: await single(NUMBERS_SQL.organisationsWithAnOperator),
    members: toCounts(await read<StateRow>(NUMBERS_SQL.members, at)),
    operatorMemberships: await single(NUMBERS_SQL.operatorMemberships),
    runs: toCounts(await read<StateRow>(NUMBERS_SQL.runs, at)),
    checks: toCounts(await read<StateRow>(NUMBERS_SQL.checks, at)),
  };
}

const COLUMN = 10;
const LABEL = 30;
const row = (label: string, ...cells: Array<number | string>): string =>
  `  ${label.padEnd(LABEL - 2)}${cells.map((c) => String(c).padStart(COLUMN)).join('')}`;

/** One block: its heading, a line per state, and the sum when there is more than one. */
function block(heading: string, counts: readonly StateCount[]): string[] {
  const lines = [heading];
  if (counts.length === 0) {
    lines.push('  none yet');
    return lines;
  }
  for (const c of counts) lines.push(row(c.state, c.all, c.last30, c.last7));
  if (counts.length > 1) {
    const sum = (pick: (c: StateCount) => number): number => counts.reduce((n, c) => n + pick(c), 0);
    lines.push(row('together', sum((c) => c.all), sum((c) => c.last30), sum((c) => c.last7)));
  }
  return lines;
}

/** What the command prints. */
export function describeNumbers(report: NumbersReport): string[] {
  const when = `${report.readAt.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
  const lines = [
    `Live's numbers, read ${when}. Read only: nothing was written.`,
    'PRIVATE: the service\'s own numbers. Keep them out of every public place: issues, pull',
    'requests, commits, the public repository and the business repository (workplan 0184).',
    '',
    `${''.padEnd(LABEL)}${'in all'.padStart(COLUMN)}${'30 days'.padStart(COLUMN)}${'7 days'.padStart(COLUMN)}`,
    ...block('Access requests, by when they were sent', report.accessRequests),
    ...block('Organisations, by when they were made', report.organisations),
  ];
  if (report.organisations.length > 0) {
    lines.push(`  of these, ${report.organisationsWithAnOperator} with an operator in them (your own tests among them)`);
  }
  lines.push(...block('Members, by when they joined (or were let in or invited)', report.members));
  if (report.members.length > 0) {
    lines.push(`  of the active and let-in ones, ${report.operatorMemberships} an operator's own`);
  }
  lines.push(
    ...block('Migration runs, by when they were queued', report.runs),
    ...block('Checks of a migration, by when they started', report.checks),
  );
  return lines;
}

/** The refusal for a connection row security applies to: its counts would be zero for the wrong reason. */
export function numbersNeedTheOwnerConnection(currentUser: string): string {
  return (
    `connected as ${currentUser}, which row level security applies to.\n\n` +
    'The counts span every organisation, and `tenant`, `tenant_member`, `run`\n' +
    'and `verification_run` carry FORCE ROW LEVEL SECURITY keyed on one\n' +
    'organisation at a time. This role would count none of them, and the answer\n' +
    'would be "none yet", confidently and wrongly.\n\n' +
    'It needs the DATABASE OWNER connection, which the wrapper composes:\n\n' +
    '    ./deploy/compose/operator.sh numbers\n\n' +
    'NOTHING WAS COUNTED.'
  );
}

/** Run the verb: the lines to print and the exit code. `read` runs inside the caller's READ ONLY transaction. */
export async function runNumbersVerb(
  args: readonly string[],
  read: ReadRows,
  readAt: Date,
): Promise<{ lines: string[]; exitCode: number }> {
  const command = parseNumbersCommand(args);
  if ('error' in command) return { lines: [command.error], exitCode: 1 };

  const [seat] = await read<{ current_user: string; bypasses: boolean }>(
    `SELECT current_user, (rolsuper OR rolbypassrls) AS bypasses
       FROM pg_roles WHERE rolname = current_user`,
  );
  if (!seat || !seat.bypasses) {
    return { lines: [numbersNeedTheOwnerConnection(seat?.current_user ?? 'an unknown role')], exitCode: 1 };
  }

  return { lines: describeNumbers(await readNumbers(read, readAt)), exitCode: 0 };
}
