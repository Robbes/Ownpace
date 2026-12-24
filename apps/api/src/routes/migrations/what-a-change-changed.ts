// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO CHANGED WHAT A MIGRATION DOES, FOR THE AUDIT LOG (workplan 0137 T4).
 *
 * `PUT /api/migrations/:id` writes a migration's name and schedule, the folders
 * it copies from and into, its file format, whether it copies only the last 90
 * days, and which of the calendars somebody else shares it copies. Its state is
 * recorded where it changes (`mapping.status`), and a data type that is added
 * too (`path.added`). These left nothing.
 *
 * Told by comparing the row as it was with the row as it is. So a press that
 * restates a value records nothing, and a setting that is added later is named
 * by the key it is stored under, without a list here to keep up with.
 *
 * The names of the settings, never what they hold: a migration's name, a
 * folder and a calendar's path can say who somebody is. Of the calendars it
 * says how many are copied from now on.
 */

import { CALENDARS_FIELD } from '@openmig/shared';
import type { CalendarsSetting, TenantId } from '@openmig/shared';
import { PgLedger } from '@openmig/ledger';
import type * as schema from '@openmig/ledger';
import type { PgDatabase } from '@openmig/ledger';

/** The audit action a change of a migration's own settings is recorded under. */
export const MAPPING_REVISED_ACTION = 'mapping.revised';

/** What a member can change on a migration, beside its state: five columns, and the settings kept as one value. */
export type MappingSettings = Pick<
  typeof schema.mailboxMapping.$inferSelect,
  'name' | 'schedule' | 'targetFolderPrefix' | 'mode' | 'pattern' | 'sourceConfigOverride'
>;

/** Every setting by the name it is stored under, those inside `source_config_override` among them. */
function byName(row: MappingSettings): Readonly<Record<string, unknown>> {
  const { name, schedule, targetFolderPrefix, mode, pattern, sourceConfigOverride } = row;
  return { ...((sourceConfigOverride ?? {}) as Record<string, unknown>), name, schedule, targetFolderPrefix, mode, pattern };
}

/**
 * Record who changed which settings, and nothing when none holds anything else.
 *
 * `db` must be the transaction that wrote the change, so that the two are kept
 * together or not at all, as a status change is (`mapping-status-audit.ts`).
 */
export async function recordWhatChanged(
  db: PgDatabase,
  tenantId: string,
  change: { readonly mappingId: string; readonly actor: string; readonly before: MappingSettings; readonly after: MappingSettings },
): Promise<void> {
  const was = byName(change.before);
  const is = byName(change.after);
  const changed = Object.keys({ ...was, ...is })
    .filter((setting) => JSON.stringify(was[setting] ?? null) !== JSON.stringify(is[setting] ?? null))
    .sort();
  if (changed.length === 0) return;
  const chosen = (is[CALENDARS_FIELD] as CalendarsSetting | undefined)?.copyNotOwned ?? 'all';
  await new PgLedger(db).recordAuditEvent(tenantId as TenantId, {
    actor: change.actor,
    action: MAPPING_REVISED_ACTION,
    entity: 'mapping',
    detail: {
      mappingId: change.mappingId,
      changed,
      ...(changed.includes(CALENDARS_FIELD) ? { sharedCalendars: chosen === 'all' ? chosen : chosen.length } : {}),
    },
  });
}
