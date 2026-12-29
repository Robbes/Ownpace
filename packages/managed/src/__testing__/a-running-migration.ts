// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A RUNNING MIGRATION, FOR A TEST WHOSE MONTHS MUST COUNT.
 *
 * A month in which no migration holds a path bills nothing, whatever was
 * copied before (workplan 0189 T21), and a plan somebody picked rests in it
 * (the owner, 2026-12-29). So a test about a year's credit, or about a pick
 * month after month, needs a migration that runs, or every month it asks
 * about is a quiet one and bills nothing. Until those two rules, such tests
 * had no migration at all and did not need one.
 *
 * One path holding a slot, as the doors leave it: a source, its mailbox, the
 * mapping, the data type in scope (only a path holds a slot, 0128 T4), and
 * the path active. Written as the owner, as a fixture.
 */

import { DISCOVERY_DOMAINS } from '@openmig/shared';

type AsOwner = (statement: string, params?: unknown[]) => Promise<unknown>;

/**
 * `family` is one hex digit, different for each organisation in a file, so
 * the ids do not meet.
 */
export async function aRunningMigration(asOwner: AsOwner, tenantId: string, family: string): Promise<void> {
  if (!/^[0-9a-f]$/.test(family)) throw new RangeError(`${family} is not one hex digit`);
  const id = (n: string) => `0189${family}000-e29b-41d4-a716-4466554400${n}`;
  const [connection, box, mapping] = [id('51'), id('70'), id('90')];
  await asOwner(`INSERT INTO connection (id, tenant_id, role, kind, display_name) VALUES ($1, $2, 'source', 'imap', 'i')`, [
    connection,
    tenantId,
  ]);
  await asOwner(`INSERT INTO mailbox (id, tenant_id, connection_id, external_id) VALUES ($1, $2, $3, 'box-0')`, [
    box,
    tenantId,
    connection,
  ]);
  await asOwner(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $3, 'active')`, [
    mapping,
    tenantId,
    box,
  ]);
  const domain = DISCOVERY_DOMAINS[0];
  await asOwner(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [
    tenantId,
    mapping,
    domain,
  ]);
  await asOwner(
    `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at)
     VALUES ($1, $2, $3, 'active', '2026-09-15T08:00:00Z')`,
    [tenantId, mapping, domain],
  );
}
