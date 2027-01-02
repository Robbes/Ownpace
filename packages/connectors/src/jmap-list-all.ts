// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * EVERY OBJECT OF ONE KIND IN A JMAP ACCOUNT, HOWEVER MANY THERE ARE (workplan
 * 0031 T2 and T3; 2026-12-24).
 *
 * The contact and the file writer list the account before they write into it,
 * and again when a migration is checked. They did it in one call, `/get` with
 * `ids: null`, and a server answers that with no more than `maxObjectsInGet`
 * objects (RFC 8620 §2, §5.1). Past that Stalwart refuses the call,
 * `requestTooLarge`. So once an account held more, every new and every changed
 * item failed, from the pass after the one that filled it, and the check could
 * not read the account.
 *
 * So after that refusal the ids are asked for with `/query`, a page at a time
 * (§5.5), and the objects by those ids. After an answer as long as the limit
 * too: a server that gave the first ones and said nothing of the rest would
 * read as a smaller account. One under the limit costs the one call it always
 * did. The mail writer asks for its folders this way as well.
 *
 * A LIST THAT CAME OUT SHORT IS A FAILURE, NEVER A SHORTER ACCOUNT (hard rule
 * 9). The server says how many there are, and fewer than that throws. What it
 * cannot see: something deleted on the new side between two pages can hide
 * another object from that one reading. The next reading has it.
 */

/** One method call of the writer's own, with its session, its waiting and its refusals. */
type Ask = <R>(method: string, args: Record<string, unknown>) => Promise<R>;

/** The most objects the server gives in one `/get`, by its session. A server that does not say is asked as before. */
export function mostInOneGet(session: { readonly capabilities?: Readonly<Record<string, unknown>> }): number {
  const core = session.capabilities?.['urn:ietf:params:jmap:core'] as { readonly maxObjectsInGet?: unknown } | undefined;
  const most = core?.maxObjectsInGet;
  return typeof most === 'number' && most >= 1 ? Math.floor(most) : Number.POSITIVE_INFINITY;
}

/** An id from the books of something that is to be removed as a whole. An empty one names nothing, and here the top of the account is no id. */
export function assertAPlace(targetId: string, what: string): void {
  if (targetId.trim() === '') throw new Error(`Refusing to remove ${what}: the books hold no id for it. Nothing was changed.`);
}

export async function listAll<T>(
  ask: Ask,
  type: 'ContactCard' | 'FileNode' | 'Mailbox',
  account: { readonly accountId: string; readonly mostInOneGet: number },
  properties: ReadonlyArray<string>,
  /**
   * For a question whether something is EMPTY (`TargetPlaces.removePlace`, workplan 0190): then an answer without a list, or with fewer objects than
   * were asked for, throws too. Read as nothing there, a folder goes with what is in it.
   */
  orThrow?: 'or throw',
): Promise<ReadonlyArray<T>> {
  const { accountId, mostInOneGet: most } = account;
  const whole = (ids: ReadonlyArray<string> | null, list: ReadonlyArray<T> | undefined): ReadonlyArray<T> => {
    if (orThrow && (!Array.isArray(list) || list.length < (ids?.length ?? 0))) {
      throw new Error(`The JMAP server did not show all that it was asked for (${type}), so nobody knows what is there. Nothing was removed.`);
    }
    return list ?? [];
  };
  const get = async (ids: ReadonlyArray<string> | null) =>
    whole(ids, (await ask<{ readonly list?: ReadonlyArray<T> }>(`${type}/get`, { accountId, ids, properties: [...properties] })).list);

  try {
    const atOnce = await get(null);
    if (atOnce.length < most) return atOnce;
  } catch (err) {
    // The one refusal that says there is more than one answer holds. Every other is a failure.
    if (!(err instanceof Error && /\brequestTooLarge\b/.test(err.message))) throw err;
  }

  const all: T[] = [];
  /** The ids so far, each once: a server that gives the same page again has not listed more. */
  const listed = new Set<string>();
  let total = Number.POSITIVE_INFINITY;
  for (let position = 0; position < total; ) {
    const page = await ask<{ readonly ids?: ReadonlyArray<string>; readonly total?: number }>(`${type}/query`, {
      accountId,
      position,
      // A server is free to give fewer, and the next page starts where this one ended.
      ...(Number.isFinite(most) ? { limit: most } : {}),
      calculateTotal: true,
    });
    const ids = page.ids ?? [];
    total = page.total ?? total;
    if (ids.length === 0) break;
    position += ids.length;
    for (const id of ids) listed.add(id);
    all.push(...(await get(ids)));
  }
  if (Number.isFinite(total) && listed.size < total) {
    throw new Error(
      `The JMAP server listed ${listed.size} of the ${total} it says this account holds (${type}), so what is ` +
        'there cannot be told. Nothing was taken for missing.',
    );
  }
  return all;
}
