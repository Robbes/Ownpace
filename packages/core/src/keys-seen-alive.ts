// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHICH KEYS A FOLDER'S LISTING SAW WITHOUT HANDING THE ITEM OVER (2026-12-23).
 *
 * A mail listing over IMAP sees every message a folder holds and hands over
 * only the new and the changed ones. The rest are asked about once, at the end
 * of the pass: is a message that is in the bin alive somewhere?
 *
 * A mailbox holds hundreds of thousands of them, on every pass, so 8 bytes are
 * kept per message and not its key: the first 64 bits of a SHA-256, sorted when
 * first asked. Two keys that share them would read as alive for one that is
 * not, which withholds a claim of deletion and never makes one.
 */
export class KeysSeenAlive {
  private readonly keys: BigUint64Array;
  private sorted = false;

  /** `keys` are natural-key hashes: SHA-256, in hex. */
  constructor(keys: ReadonlyArray<string>) {
    this.keys = BigUint64Array.from(keys, first64Bits);
  }

  has(key: string): boolean {
    if (!this.sorted) {
      this.keys.sort();
      this.sorted = true;
    }
    const wanted = first64Bits(key);
    let low = 0;
    let high = this.keys.length - 1;
    while (low <= high) {
      const middle = (low + high) >>> 1;
      const found = this.keys[middle]!;
      if (found === wanted) return true;
      if (found < wanted) low = middle + 1;
      else high = middle - 1;
    }
    return false;
  }
}

function first64Bits(key: string): bigint {
  return BigInt(`0x${key.slice(0, 16)}`);
}
