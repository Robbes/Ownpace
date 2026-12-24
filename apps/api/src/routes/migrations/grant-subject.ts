// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * What both halves of a grant link read about one migration (workplan 0108
 * T6–T8a, 2026-09-23).
 *
 * The owner's route reads it when a link is issued and the grant route when one
 * is used, and both hand the result to `grantLinkAsk`. ONE reading, because the
 * defect this reopening found was two: the issue check and the use check each
 * decrypted the source's credentials their own way, neither knew the
 * deployment's client, and so a migration the product could run was one its
 * link refused.
 *
 * The rows come back as they are stored. `grantReadiness` reduces them to the
 * booleans the decision takes. The client VALUES are decrypted only by the
 * grant route, at the moment it builds a consent URL, and only when the
 * decision says the connection's own pair is the one to use.
 */

import { and, asc, eq, inArray } from 'drizzle-orm';
import * as schema from '@openmig/ledger';
import type { PgDatabase } from '@openmig/ledger';
import { SecretStore } from '@openmig/core/secret-store';
import {
  dropboxDeploymentClient,
  googleDeploymentClient,
  microsoftDeploymentClient,
  readTenantContactPhone,
  type DropboxClientEnv,
  type GoogleClientEnv,
  type MicrosoftClientEnv,
} from '@openmig/shared';
import { tenantMember } from '@openmig/managed/schema-managed';
import type { GrantLinkReadiness } from './grant-link-readiness.ts';
import { accountOfMapping } from './account-on-connection.ts';
import { accountNamed, namesAGoogleAccount } from './signed-in-account.ts';
import { checkedCompanyName, readVatStanding } from '../../services/vat-standing.ts';

interface StoredConnection {
  /** The connection's id: a person's grant card names its account by it (workplan 0174 §4.1). */
  readonly id: string;
  readonly kind: string;
  readonly config: unknown;
  readonly secretRef: string | null;
}

export interface GrantRows {
  readonly organisation: string;
  /**
   * The organisation's phone number, when it gave one (0108 T8a), read through
   * the one reader that shows nothing that is not a phone number.
   */
  readonly organisationPhone: string | null;
  readonly source: StoredConnection;
  /** `mailbox_mapping.source_config_override`: this migration's own account. */
  readonly sourceOverride: unknown;
  /** Null when the migration has no destination (never set, or deleted). */
  readonly target: StoredConnection | null;
  readonly targetOverride: unknown;
  /** Its included `scope_selection` rows — the scheduler's reading. */
  readonly includedDomains: ReadonlyArray<string>;
}

/**
 * Hold what a grant's ending reads and writes until the caller's transaction
 * ends, before it reads whose account it is: the saved accounts these
 * migrations read, or write, and then the migrations. An address put right
 * meanwhile (`../saved-address.ts`, 2026-12-24) holds the same rows in the same
 * order, an account first and each by its id. So a sign-in or a password for
 * the old address is compared with the new one, and not kept, and no two of
 * them wait for each other in turn. In statements of their own: after a wait,
 * the ending's read would see the row it waited for anew, and nothing else.
 */
export async function holdForAGrant(
  db: PgDatabase,
  tenantId: string,
  role: 'source' | 'target',
  mappingIds: readonly string[],
): Promise<void> {
  const { connection, mailbox, mailboxMapping: mapping } = schema;
  const these = and(inArray(mapping.id, [...mappingIds]), eq(mapping.tenantId, tenantId));
  const accounts = db
    .select({ id: mailbox.connectionId })
    .from(mailbox)
    .innerJoin(mapping, eq(mailbox.id, role === 'source' ? mapping.sourceMailboxId : mapping.targetMailboxId))
    .where(these);
  await db
    .select({ id: connection.id })
    .from(connection)
    .where(and(inArray(connection.id, accounts), eq(connection.tenantId, tenantId)))
    .orderBy(asc(connection.id))
    .for('no key update');
  await db.select({ id: mapping.id }).from(mapping).where(these).orderBy(asc(mapping.id)).for('no key update');
}

/** One mapping's rows, inside the caller's tenant transaction. Null when it has no source. */
export async function readGrantRows(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
): Promise<GrantRows | null> {
  const found = await db
    .select({
      organisation: schema.tenant.name,
      organisationSettings: schema.tenant.settings,
      connectionId: schema.connection.id,
      kind: schema.connection.kind,
      config: schema.connection.config,
      secretRef: schema.connection.secretRef,
      sourceOverride: schema.mailboxMapping.sourceConfigOverride,
      targetOverride: schema.mailboxMapping.targetConfigOverride,
      targetMailboxId: schema.mailboxMapping.targetMailboxId,
    })
    .from(schema.mailboxMapping)
    .innerJoin(schema.mailbox, eq(schema.mailbox.id, schema.mailboxMapping.sourceMailboxId))
    .innerJoin(schema.connection, eq(schema.connection.id, schema.mailbox.connectionId))
    .innerJoin(schema.tenant, eq(schema.tenant.id, schema.mailboxMapping.tenantId))
    .where(and(eq(schema.mailboxMapping.id, mappingId), eq(schema.mailboxMapping.tenantId, tenantId)));
  const row = found[0];
  if (!row) return null;

  let target: StoredConnection | null = null;
  if (row.targetMailboxId) {
    const targets = await db
      .select({
        id: schema.connection.id,
        kind: schema.connection.kind,
        config: schema.connection.config,
        secretRef: schema.connection.secretRef,
      })
      .from(schema.mailbox)
      .innerJoin(schema.connection, eq(schema.connection.id, schema.mailbox.connectionId))
      .where(and(eq(schema.mailbox.id, row.targetMailboxId), eq(schema.mailbox.tenantId, tenantId)));
    target = targets[0] ?? null;
  }

  const scope = await db
    .select({ domain: schema.scopeSelection.domain })
    .from(schema.scopeSelection)
    .where(
      and(
        eq(schema.scopeSelection.tenantId, tenantId),
        eq(schema.scopeSelection.mappingId, mappingId),
        eq(schema.scopeSelection.included, true),
      ),
    );

  return {
    organisation: row.organisation,
    organisationPhone: readTenantContactPhone(row.organisationSettings),
    source: { id: row.connectionId, kind: row.kind, config: row.config, secretRef: row.secretRef },
    sourceOverride: row.sourceOverride,
    target,
    targetOverride: row.targetOverride,
    includedDomains: scope.map((s) => s.domain),
  };
}

/**
 * Who asked: the address of the member who issued this link (0108 T8a).
 *
 * The owner, 2026-09-23: *"It has to be clear who is facilitating a migration
 * of someone else."* So the page names a person, not only an organisation,
 * whose name anyone can choose. It is the address the member signs in with,
 * the one their identity provider verified, rather than anything typed for the
 * page, so it can be checked and reported. Null when the member who issued the
 * link has no membership row any more.
 */
export async function readAskedBy(
  db: PgDatabase,
  tenantId: string,
  linkId: string,
): Promise<string | null> {
  const rows = await db
    .select({ email: tenantMember.email })
    .from(schema.mappingLink)
    .innerJoin(
      tenantMember,
      and(
        eq(tenantMember.tenantId, schema.mappingLink.tenantId),
        eq(tenantMember.userId, schema.mappingLink.createdBy),
      ),
    )
    .where(and(eq(schema.mappingLink.id, linkId), eq(schema.mappingLink.tenantId, tenantId)));
  const email = rows[0]?.email.trim();
  return email ? email : null;
}

/**
 * The company name the EU VAT register gave for this organisation (0108 T8a).
 *
 * The owner, 2026-09-23: *"yes, build the VIES-check-and-show-that-name. But
 * it does require checks/lookup at fill-in of the VAT number."* The billing
 * screen asks VIES the moment a new business number is saved, and this reads
 * that answer through the billing page's own reading (`readVatStanding`), so
 * the two can never disagree about whether a name was checked. Null for a
 * consumer, and whenever the latest check of the number as stored is missing,
 * invalid, or disclosed no name.
 */
export async function readCheckedCompany(db: PgDatabase, tenantId: string): Promise<string | null> {
  return checkedCompanyName(await readVatStanding(db, tenantId));
}

/**
 * The stored credentials, or nothing. A secret this process cannot decrypt
 * reads as absent: from the owner's side an unreadable secret and a missing one
 * are the same fact (the consent has no client to run against), and the remedy
 * is the same. What must never happen is issuing a link anyway.
 */
export function storedCredentials(secretRef: string | null): Record<string, unknown> {
  if (!secretRef) return {};
  try {
    return SecretStore.decryptCredentials(secretRef);
  } catch {
    return {};
  }
}

/** A non-empty string under this key, or ''. */
export function credential(creds: Record<string, unknown>, key: string): string {
  const value = creds[key];
  return typeof value === 'string' && value.trim().length > 0 ? value : '';
}

/**
 * The variables this reads, and nothing else from the environment: Google's
 * client and scope class, since workplan 0171 Microsoft's application, and
 * since 0174 Dropbox's app.
 */
export type GrantEnv = GoogleClientEnv &
  MicrosoftClientEnv &
  DropboxClientEnv & { readonly GOOGLE_ACCOUNT_SCOPE_CLASS?: string | undefined };

/**
 * The rows, reduced to what `grantLinkAsk` takes. The credentials are decrypted
 * and immediately become two booleans: the secret's lifetime is this function.
 */
export function grantReadiness(
  rows: GrantRows | null,
  env: GrantEnv = process.env,
): Omit<GrantLinkReadiness, 'hasWebUrl'> {
  const deployment = {
    hasDeploymentClient: googleDeploymentClient(env) !== null,
    hasDeploymentMicrosoftClient: microsoftDeploymentClient(env) !== null,
    hasDeploymentDropboxClient: dropboxDeploymentClient(env) !== null,
    scopeClass: env.GOOGLE_ACCOUNT_SCOPE_CLASS,
  };
  if (!rows) {
    return {
      sourceKind: null,
      includedDomains: [],
      hasNamedAccount: false,
      hasTarget: false,
      hasClientId: false,
      hasClientSecret: false,
      ...deployment,
    };
  }
  const creds = storedCredentials(rows.source.secretRef);
  return {
    sourceKind: rows.source.kind,
    includedDomains: rows.includedDomains,
    hasNamedAccount: namesAGoogleAccount(namedAccount(rows)),
    hasTarget: rows.target !== null,
    hasClientId: credential(creds, 'clientId') !== '',
    hasClientSecret: credential(creds, 'clientSecret') !== '',
    ...deployment,
  };
}

/** Where the destination lives: its host, or the host of the address it was given. */
function hostOf(config: unknown): string | null {
  const c = (config ?? {}) as Record<string, unknown>;
  if (typeof c.host === 'string' && c.host.trim() !== '') return c.host.trim();
  for (const key of ['url', 'baseUrl']) {
    const value = c[key];
    if (typeof value !== 'string') continue;
    try {
      return new URL(value).host;
    } catch {
      // Not an address. The next key, or no host at all.
    }
  }
  return null;
}

/** What the page says about where the data comes from and goes to (T8a). */
export interface WhereFromAndTo {
  /** The account the migration reads, or null when it names none. */
  readonly from: string | null;
  /** The destination: which kind of server, where, and the account on it. */
  readonly to: {
    readonly provider: string;
    readonly host: string | null;
    readonly account: string | null;
  };
}

/**
 * The account the migration reads, as a pass uses it (`accountOfMapping`): the
 * page's **From**, and since T8 (b) the only account whose sign-in is accepted.
 * Null when it names none. Without the characters nobody can see
 * (`accountNamed`): a name saved since 2026-12-24 has none, an older one can,
 * and a link hands this to the provider as the account to offer first.
 */
export function namedAccount(rows: GrantRows): string | null {
  return accountNamed(accountOfMapping(rows.source, rows.sourceOverride));
}

/**
 * The accounts are the ones a pass uses (`accountOfMapping`), and the provider
 * is the target connection's kind, for the page to put a name to. Null when
 * the migration has no destination, which `grantLinkAsk` refuses before any
 * page is drawn.
 */
export function whereFromAndTo(rows: GrantRows): WhereFromAndTo | null {
  if (!rows.target) return null;
  return {
    from: namedAccount(rows),
    to: {
      provider: rows.target.kind,
      host: hostOf(rows.target.config),
      account: accountOfMapping(rows.target, rows.targetOverride) ?? null,
    },
  };
}
