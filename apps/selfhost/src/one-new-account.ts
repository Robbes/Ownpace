// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHICH OTHER MIGRATIONS OF THIS APPLIANCE BRING ANOTHER OLD ACCOUNT TO THE SAME NEW ONE (0092 T24, 2027-01-01).
 *
 * The press that removes a copy asks it. What two old accounts both hold has one copy in the new one, and it goes only
 * once both have thrown it away. The hosted edition reads the accounts from its database. Here they are in the
 * operator's files, and the database had a placeholder for the new account of each migration, unless it was one over
 * JMAP. So no two of them ever shared one, and the press removed what the other old account still had.
 *
 * An account is a name at a host, per data type, since a file can send each to a place of its own. Where a file names
 * nobody, as for a Google account, whose credentials are in the environment, two migrations count as two old accounts.
 * Then the press says so, and removes nothing.
 */

import { DOMAIN_CONFIG_KEY, type DiscoveryDomain } from '@openmig/shared';
import type { OthersInto } from '@openmig/ledger';
import type { LoadedMapping } from './config-dir.ts';

interface Account {
  readonly name: string;
  readonly at: string;
}

function accountOf(endpoint: object): Account | undefined {
  const { user, host, url, baseUrl } = endpoint as { user?: string; host?: string; url?: string; baseUrl?: string };
  const address = url ?? baseUrl;
  const at = address !== undefined && URL.canParse(address) ? new URL(address).hostname : host;
  const name = user?.trim().toLowerCase();
  return name && at ? { name, at: at.trim().toLowerCase() } : undefined;
}

const areOne = (one: Account | undefined, other: Account | undefined): boolean => one !== undefined && one.name === other?.name && one.at === other.at;

const between = ({ config }: LoadedMapping, domain: DiscoveryDomain) => {
  const own = config.domains?.[DOMAIN_CONFIG_KEY[domain]];
  return { from: accountOf(own?.source ?? config.source), to: accountOf(own?.target ?? config.target) };
};

/** The reader of it that the ledger is given, over the migrations of this appliance. */
export const othersIntoOneNewAccount =
  (mappings: ReadonlyArray<LoadedMapping>): OthersInto =>
  (mappingId, domain) => {
    const withFolder = ({ mailboxMappingId: id, config }: LoadedMapping) => ({ id, intoFolder: config.targetFolderPrefix });
    const mine = mappings.find((one) => one.mailboxMappingId === mappingId);
    if (!mine) return { mine: { id: mappingId }, others: [] };
    const { from, to } = between(mine, domain);
    const others = mappings
      .filter((other) => other !== mine && other.config.tenantId === mine.config.tenantId)
      .map((other) => ({ other, its: between(other, domain) }))
      .filter(({ its }) => areOne(its.to, to) && !areOne(its.from, from))
      .map(({ other, its }) => ({ ...withFolder(other), ...(from && its.from && from.name !== its.from.name ? { surely: true as const } : {}) }));
    return { mine: withFolder(mine), others };
  };
