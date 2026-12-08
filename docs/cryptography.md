# Cryptography — what Ownpace encrypts, and what a quantum computer changes

> Read on `main` on 2026-12-06, and the stored credentials' key on 2026-12-08. The plans that keep
> this page true are [workplan 0185](./workplans/0185-a-key-exchange-recorded-today-stays-closed.md)
> and [workplan 0186](./workplans/0186-the-credentials-key-changed-and-no-credential-lost.md); the
> rules are [ADR-0037](./adr/0037-keys-credentials-and-transport-floors.md), as amended on
> 2026-12-06 and 2026-12-08.

## In short

- **Stored credentials** (mail passwords, refresh tokens, keys) are encrypted with AES-256-GCM.
  A quantum computer does not change that. From alpha.32 the key can be rotated without losing
  one.
- **Connections this code starts** take the hybrid post-quantum key exchange X25519MLKEM768 with
  every server that offers it, and X25519 with one that does not. Traffic recorded today on a
  hybrid connection cannot be opened later by a quantum computer. A test holds that default.
- **Signatures** (website certificates, sign-in tokens, image signatures, passkeys) are RSA and
  ECDSA, chosen by the systems that sign. None of them offers a post-quantum signature yet.
- **Nothing stored is encrypted to a public key**, so there is nothing a recording could open
  later.

## What a quantum computer threatens

Public-key cryptography: key exchange and signatures. A large enough quantum computer would solve
the problems under RSA, finite-field Diffie-Hellman and elliptic curves. Symmetric encryption and
hashes keep their margin at the sizes used here: Grover's algorithm halves a key's strength, which
leaves AES-256 about 128 bits.

Of the two threats, only key exchange is urgent. Someone who records a connection today can open
it once such a machine exists ("harvest now, decrypt later"). A signature has to be forged at the
moment it is checked, so it can wait until the systems that sign move.

## What is stored, and how

| What | How | Against a quantum computer |
|---|---|---|
| Credentials a person or operator saves: mail passwords, refresh tokens, API keys (`packages/core/src/secrets.ts`) | AES-256-GCM under a 256-bit key (`SECRET_ENCRYPTION_KEY`), a fresh 96-bit nonce per value, and a version byte that names the format; from alpha.32 each value names the key that wrote it, by id (*The key, and its rotation*, below) | Holds |
| The sign-in service's own encrypted fields | AES-256 under its masterkey: 32 characters generated as 16 random bytes in hex, so 128 bits of entropy | Holds at the lowest post-quantum level (that of AES-128). A running instance's masterkey cannot be changed |
| Links, gift codes, audit pseudonyms, OAuth state, the appliance's tokens | SHA-256, HMAC-SHA-256 and HS256 with 256-bit keys | Holds |
| Copies taken before an update, and the sign-in service's dumps | Not encrypted; kept in a directory only its owner reads | No public-key encryption, so nothing to open later |

Passwords for signing in are the sign-in service's to keep; it stores a one-way hash, never the
password.

## What travels, and how it is closed

| Connection | Key exchange | Against a quantum computer |
|---|---|---|
| Every TLS connection this code starts: Microsoft, Google, Dropbox, Apple, mail servers, calendars, file servers, token endpoints, the payment provider, the sign-in service's keys | Node's own OpenSSL (3.5 or later) with its defaults. Nothing in the code, an image or a compose file names a group | **Hybrid post-quantum** (X25519MLKEM768) with every server that takes it; X25519 with one that does not |
| Connections the sign-in service starts | Go's defaults | Hybrid post-quantum, as above |
| A browser to the managed service | Ends at the service's front, which its operator runs outside this repository. Read on 2026-12-06: TLS 1.3 | The front's to say: see *What the operator checks* below |
| Inside the machine: the web container to the API, the API to the database and its pooler | Plain HTTP and the database's own protocol, on the machine's own networks | No TLS, so no key exchange to record |

On the self-hosted appliance, a browser's connection is its operator's: it ends wherever they put
TLS.

The hybrid needs TLS 1.3. A server that only speaks TLS 1.2 connects with a classical exchange.
Built for alpha.31 (workplan 0185 T2): connections to Microsoft Graph and Microsoft's sign-in, to
Google and to Dropbox refuse anything below TLS 1.3, in every path that reaches them (`fetch`,
Microsoft's sign-in library, Gmail's IMAP and a mail relay at Gmail), with a sentence that says
nothing was sent; and every connection check (*Test*) shows the TLS version each of its
connections used. Exchange Online's IMAP and SMTP keep TLS 1.2 as the floor, because nothing has
read them negotiate TLS 1.3 (workplan 0185 §5 says why); so do customers' own servers, Apple and
everything else; whether to restrict them to ECDHE and AEAD suites waits for what those
versions show. The hosts held to TLS 1.3 are one list:
[`packages/shared/src/tls-floor-hosts.ts`](../packages/shared/src/tls-floor-hosts.ts).

## Why the hybrid, and never ML-KEM alone

The hybrid combines X25519 with ML-KEM-768 (FIPS 203) and holds while either half holds. If the
lattice problems under ML-KEM turn out weaker than thought, X25519 still stands against every
attacker without a quantum computer. If a quantum computer comes, ML-KEM still stands. ML-KEM alone
would rest everything on the half that the research of late 2026 questioned. So the code never
names a group: naming one would replace OpenSSL's whole list, hybrid included.

## How it is held

[`packages/connectors/src/a-key-exchange-recorded-today-stays-closed.unit.test.ts`](../packages/connectors/src/a-key-exchange-recorded-today-stays-closed.unit.test.ts)
runs with the unit tests on Node 26, the Node the images run. It fails when:

- Node's OpenSSL is older than 3.5;
- a server that takes only X25519MLKEM768 can no longer connect, so the client stopped offering it;
- a server that takes only X25519 can no longer connect;
- a product file, an image or a compose file names a group (`ecdhCurve`, `DEFAULT_ECDH_CURVE`,
  `OPENSSL_CONF`).

A control in the same file proves the method can fail: a server that takes only a group the
defaults do not offer refuses the handshake.

The TLS 1.3 floor for Microsoft, Google and Dropbox is held by tests against servers on the test's
own machine, one that speaks TLS 1.2 only and one with the defaults: a provider's host refuses the
first and takes the second, any other host still takes TLS 1.2, and a Test answers the version it
used (`packages/shared/src/a-provider-below-tls-1-3-is-refused.unit.test.ts` and the tests beside
it). The floor names no group, so it leaves the hybrid as it is.

## What the operator checks

These live outside this repository, so the operator reads them where they run:

- the key-exchange group the front negotiates with a browser (a browser's developer tools show it
  under *Security*);
- the link between the front and the machine;
- SSH to the machine;
- the copy of `.env` kept off the machine, and how it travels.

## The key, and its rotation

Built for alpha.32 ([workplan 0186](./workplans/0186-the-credentials-key-changed-and-no-credential-lost.md);
ADR-0037 decision 4).

- **The version byte dispatches.** Format 1, written by every release before alpha.32, names no
  key. Format 2, every write from alpha.32, is the same cipher and names the key that wrote it
  by its id: the first 8 bytes of HMAC-SHA-256 of a fixed label under the key, in hex. The id is
  derived, says nothing about the key, and lets the rows be counted by key without decrypting
  one. A format this release does not know is refused in a sentence of its own, never tried as
  another. No associated data: a value is not bound to its row (0186 decision 7).
- **Two keys during a rotation only.** `SECRET_ENCRYPTION_KEY` is the current key, which every
  write uses; `SECRET_ENCRYPTION_KEY_PREVIOUS` is one previous key, read with and never written
  with. Format 1 is read under the current key, then the previous one; format 2 under the key it
  names and no other. The api and the worker each log the ids of the keys they hold at start,
  never the keys.
- **How a rotation runs:** `rotate-secret-key.sh begin` moves the current key to the previous one
  and makes a new current one on the machine; `operator.sh secrets rotate` moves every row onto
  it, one row at a time under the row's lock; `operator.sh secrets` proves no row needs the old key;
  `rotate-secret-key.sh retire` removes it once no row and no copy of the databases needs it.
  Rows are moved by that job and by every ordinary write, never on read. The steps:
  [`docs/operator-runbook.md`](./operator-runbook.md), *Rotating the credentials key*.
- **How often:** on a suspected exposure of the key; otherwise when the owner chooses. Nothing
  rotates on a schedule, and no test lane rotates a stack's key.
- **The appliance** stores no credential today, so it holds no such key; ADR-0037 says where its
  key would live if it ever does.

## Not done yet

- **Signatures:** they move when the systems that sign for us offer a post-quantum option. Nothing
  recorded today depends on them.

## Sources (read 2026-12-06)

- [IBM Research on the structured-lattice papers of 30 November 2026](https://research.ibm.com/blog/anthropic-pqc-security)
- [The joint statement of 2 December 2026 (ONCD, NSA, CISA)](https://www.whitehouse.gov/wp-content/uploads/2026/12/Encryption-Statement.pdf)
- [FIPS 203, the ML-KEM standard](https://csrc.nist.gov/pubs/fips/203/final)
