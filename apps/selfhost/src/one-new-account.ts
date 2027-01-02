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
 *
 * OVER ANOTHER PROTOCOL ONE NEW ACCOUNT CAN BE AT ANOTHER HOST (workplan 0190, 2027-01-02): a provider has one for IMAP and one for JMAP. Two
 * migrations to one account were then two accounts, and the one removed what the other had found there. So there the name is enough, where it is an
 * address, as it is in the hosted edition.
 *
 * Starting over asks for a second migration of the same old account as well (workplan 0190): it can count on our copy too.
 */

import { DOMAIN_CONFIG_KEY, type DiscoveryDomain } from '@openmig/shared';
import type { OthersInto } from '@openmig/ledger';
import type { LoadedMapping } from './config-dir.ts';

interface Account {
  readonly name: string;
  readonly host: string;
  /** The kind of endpoint, as the file calls it: over which protocol the account is reached. */
  readonly over: string;
}

function accountOf(endpoint: { readonly type: string }): Account | undefined {
  const { type, user, host, url, baseUrl } = endpoint as { type: string; user?: string; host?: string; url?: string; baseUrl?: string };
  const address = url ?? baseUrl;
  const at = address !== undefined && URL.canParse(address) ? new URL(address).hostname : host;
  const name = user?.trim().toLowerCase();
  return name && at ? { name, host: at.trim().toLowerCase(), over: type } : undefined;
}
const isTheSame = (one: Account, other: Account): boolean => one.name === other.name && one.host === other.host;
const isOneNewAccount = (one: Account, other: Account): boolean => isTheSame(one, other) || (one.name === other.name && one.name.includes('@') && one.over !== other.over);

const between = ({ config }: LoadedMapping, domain: DiscoveryDomain) => {
  const own = config.domains?.[DOMAIN_CONFIG_KEY[domain]];
  return { from: accountOf(own?.source ?? config.source), to: accountOf(own?.target ?? config.target) };
};

/** The reader of it that the ledger is given, over the migrations of this appliance. */
export const othersIntoOneNewAccount =
  (mappings: ReadonlyArray<LoadedMapping>): OthersInto =>
  (mappingId, domain, sameOldAccountToo) => {
    const withFolder = ({ mailboxMappingId: id, config }: LoadedMapping) => ({ id, intoFolder: config.targetFolderPrefix });
    const mine = mappings.find((one) => one.mailboxMappingId === mappingId);
    if (!mine) return { mine: { id: mappingId }, others: [] };
    const { from, to } = between(mine, domain);
    const others = mappings
      .filter((other) => other !== mine && other.config.tenantId === mine.config.tenantId)
      .filter((other) => {
        const its = between(other, domain);
        const isOneOldAccount = from !== undefined && its.from !== undefined && isTheSame(from, its.from);
        return to !== undefined && its.to !== undefined && isOneNewAccount(to, its.to) && (sameOldAccountToo === true || !isOneOldAccount);
      });
    return { mine: withFolder(mine), others: others.map(withFolder) };
  };
