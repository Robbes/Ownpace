# Workplan 0185 — A key exchange recorded today stays closed

> **In one line:** The hybrid post-quantum key exchange our connections already make, kept on by a guard; TLS 1.3 to the named cloud providers, with the version shown; the cryptography written down (alpha.31); the stored credentials' key rotation (alpha.32).

## Status — 2026-12-08 (update this block at the end of every session)

**2026-12-08: T4 merged for alpha.32, as workplan 0186's T1 to T6 and T9.** #2368 (`0490e85f`)
merged at 09:44 UTC and #2369 (`a8918a95`) at 10:12 UTC: the version byte a dispatcher, format 2
naming its key, two keys held, and the rotation with its proof. The rotations themselves are the
operator's, after alpha.32's deploy: on the OTA stack first, then on live (0186 T7, T8).

**2026-12-07: T4 planned in a plan of its own.** [Workplan 0186](./0186-the-credentials-key-changed-and-no-credential-lost.md)
designs the dispatcher, format 2 naming its key, the rotation and the old key's retirement, and
puts seven decisions to the owner; nothing is built before they answer.

**2026-12-06, later: T1 and T3 merged.** #2342 (`b2214384`) merged at 23:31 UTC, for
alpha.31.

**2026-12-06: decided; T1, T2 and T3 built for alpha.31; T4 planned for alpha.32.** After the news of 30 November
and 2 December (§1), the owner asked: *"recent news lets me believe we need to replace some of the
encryption. Do we have any, and can we apply PQC ciphers? Aim for the next alpha."* The code was
read for every place it encrypts, signs or hashes (§2), four choices were put to them (§3), and
they answered: *"A, B, C in alpha.31; D in alpha.32"*.

| Task | State | Note |
|---|---|---|
| T0 This plan | ✅ Written 2026-12-06 | §1 to §3. |
| T1 The default kept on by a guard | ✅ **Merged 2026-12-06 at 23:31 UTC** as #2342 (`b2214384`), for alpha.31 | S. Choice A. `packages/connectors/src/a-key-exchange-recorded-today-stays-closed.unit.test.ts`. |
| T2 TLS 1.3 to the named providers, and the version shown | ✅ Built 2026-12-06 (alpha.31) | M. Choice B. ADR-0037 decision 5, its first half. §5: the hosts in `packages/shared/src/tls-floor-hosts.ts`; the floor in `tls-floor.ts` (`flooredFetch`, `tenantFetch`), msal's network client, imapflow and the SMTP relay for Gmail (not Exchange Online's mail servers, §5); `tls` on every Test door, the API description and both screens. Proved against local TLS 1.2 and 1.3 servers. |
| T3 The cryptography written down | ✅ **Merged 2026-12-06 at 23:31 UTC** as #2342 (`b2214384`), for alpha.31 | S. Choice C. `docs/cryptography.md`; ADR-0037 amended. |
| T4 The version byte as a dispatcher, and the key rotated | ✅ **Merged 2026-12-08** for alpha.32, as workplan 0186's T1 to T6 and T9 (#2368, #2369); the rotations are 0186 T7 and T8, the operator's | M. Choice D. ADR-0037 decision 4; [workplan 0186](./0186-the-credentials-key-changed-and-no-credential-lost.md), its decisions answered 2026-12-07. |

## 1. What changed, read 2026-12-06

- **30 November 2026.** Four theoretical papers on structured lattices, the problems under ML-KEM
  and ML-DSA, describe a quantum attack faster than those known, at sizes far larger than the
  standards use. The authors say it has no practical consequence for today's systems, an outside
  panel of cryptographers called its cost far out of reach, and both say the move to post-quantum
  cryptography should go on, at higher security levels where they can be had; the authors' long-term
  confidence in structured lattices is lower. ([IBM's reading](https://research.ibm.com/blog/anthropic-pqc-security))
- **2 December 2026.** A joint statement of the US Office of the National Cyber Director, the NSA
  and CISA: discoveries disclosed by AI companies affect some cryptography in use, without an
  immediate and widespread threat, and the move to post-quantum cryptography should be faster. It
  names no algorithm. ([the statement](https://www.whitehouse.gov/wp-content/uploads/2026/12/Encryption-Statement.pdf))
- **October 2026.** A preprint estimates RSA-2048 broken by about 22,600 physical qubits in about
  three days, an estimate and not a demonstration, the latest of a series that keeps falling.
  ([The Quantum Insider](https://thequantuminsider.com/2026/10/29/alice-bob-22593-qubits-break-rsa-2048/))

What a quantum computer threatens is public-key cryptography: key exchange and signatures.
Symmetric encryption and hashes at the sizes used here keep their margin (ADR-0037 decision 4).
Of the two, only key exchange is urgent: traffic recorded today can be opened once such a machine
exists, while a signature must be forged at the moment it is used.

## 2. What Ownpace encrypts, signs and hashes (read on `main` at `4c7ba1ba`, 2026-12-06)

| Where | What | Quantum |
|---|---|---|
| Stored credentials: mail passwords, refresh tokens, keys (`packages/core/src/secrets.ts`) | AES-256-GCM, one 256-bit key, 96-bit nonce | Holds |
| The sign-in service's own encrypted fields | AES-256 under its masterkey, 32 characters generated as 16 random bytes in hex (`deploy/compose/ensure-env-secrets.sh`): 128 bits | Holds at NIST's lowest post-quantum level, that of AES-128; a running instance's masterkey cannot be changed |
| Links, gift codes, audit pseudonyms, OAuth state, self-hosted tokens | SHA-256, HMAC-SHA-256, HS256 with 256-bit keys | Holds |
| TLS this code starts: providers, mail, calendars, files, token endpoints, the sign-in service's keys | Node 26's OpenSSL 3.5 with its defaults; nothing names a group | **Hybrid post-quantum** (X25519MLKEM768) with every server that takes it; X25519 with one that does not |
| TLS the sign-in service starts | Go's defaults | Hybrid post-quantum, as above |
| TLS a browser reaches | Ends at the managed service's front, which its operator runs outside this repository: TLS 1.3, read 2026-12-06 | The front's to say; its key-exchange group is the operator's to read |
| Inside the machine: the web container to the API, the API to the database and its pooler | Plain HTTP and the database's own protocol on the machine's own networks | No TLS, so no key exchange |
| Copies taken before an update, and the sign-in service's dumps | Not encrypted; a directory only its owner reads | No public-key encryption: nothing a recording could open later |
| Signatures: website certificates, the sign-in service's RS256 tokens, Google's RS256 and Apple's ES256 assertions, cosign's image signatures, WebAuthn | RSA and ECDSA, chosen by those systems | No post-quantum option offered by any of them in December 2026 |

There is no public-key encryption of stored data anywhere.

## 3. The choices, and the owner's answers

The advice that went with each is beside it; the owner's yes was to the advice.

- **A. Keep the default on with a guard.** Yes, alpha.31 → T1.
- **B. Build ADR-0037's TLS floor for the named providers.** TLS 1.3 to Microsoft, Google and
  Dropbox, which all serve it, and the hybrid needs 1.3; the TLS version each connection used
  shown in its Test result; the stricter rule for customers' own servers (1.2 with ECDHE and AEAD
  only) later, once the versions shown say what those servers speak. Yes, alpha.31 → T2.
- **C. Write the cryptography down,** a page of its own and a dated amendment of ADR-0037: the
  hybrid in transit, never ML-KEM alone, signatures when their systems offer more. Yes, alpha.31
  → T3.
- **D. The version byte as a dispatcher, and the key rotated** (ADR-0037 decision 4): crypto
  agility, not post-quantum, and larger. alpha.32 → T4.

Why the hybrid, and never ML-KEM alone: the hybrid holds while either half holds. Should
structured lattices weaken further, X25519 still stands against everything but a quantum computer;
should a quantum computer come, ML-KEM stands. ML-KEM alone would lean on the half the 30
November papers questioned.

## 4. T1 — the default kept on by a guard

Every TLS connection this code starts runs on Node's own OpenSSL with its defaults. From OpenSSL
3.5 they offer X25519MLKEM768 first and keep X25519, so a server that has not moved still
connects. `a-key-exchange-recorded-today-stays-closed.unit.test.ts`, on the Node CI runs (26,
as the images are):

- the OpenSSL is 3.5 or later;
- a server that takes X25519MLKEM768 only still connects, so the client offers it;
- two ends with the defaults take it;
- a server that takes X25519 only still connects, on X25519;
- a server that takes a group the defaults do not offer refuses, so the method can fail;
- no product file, image or compose file names a group (`ecdhCurve`, `DEFAULT_ECDH_CURVE`,
  `OPENSSL_CONF`): one would replace OpenSSL's list, the hybrid with it. A floor (`minVersion`)
  names no group and stays allowed.

The handshakes are TLS 1.3 with a pre-shared key and (EC)DHE on top, so they need no certificate,
and the group is still negotiated.

## 5. T2 — TLS 1.3 to the named providers, and the version shown

ADR-0037 decision 5, its first half, as decided on 2026-08-19 and not built since:

- Connections this code starts to Microsoft (Graph and sign-in), Google (its APIs and OAuth) and
  Dropbox refuse anything below TLS 1.3, in every path that reaches them: the global `fetch`, and
  the Microsoft sign-in library's own client. A provider that ever answered below 1.3 is refused
  in a sentence that says so, in both languages.
- Each connection check (*Test*) shows the TLS version its connections used, for every kind of
  server, the customers' own included.
- Customers' own servers keep today's floor, TLS 1.2: the restriction to ECDHE and AEAD waits for
  what the versions shown say (§3, B).
- Nothing names a key-exchange group: T1's guard holds T2 too.

**Built 2026-12-06.** The hosts, read from the code, are suffix rules in
`packages/shared/src/tls-floor-hosts.ts`: Microsoft's `graph.microsoft.com` and
`microsoftonline.com`; Google's `googleapis.com`, `googleusercontent.com`,
`google.com`, `gmail.com` and `dns.google`; Dropbox's `dropboxapi.com` and `dropbox.com`
(`the-providers-held-to-tls-1-3.unit.test.ts` lists them).

**Not Exchange Online's mail servers** (the review of 2026-12-06). `office365.com` was on the list
at first, for Exchange Online's IMAP (`outlook.office365.com:993`) and SMTP
(`smtp.office365.com:587`), and came off: nothing in this repository has read the TLS version
either negotiates. Microsoft's own documentation, on TLS for Exchange Online client connections,
gives *"TLS 1.2 or TLS 1.3"* for client submission and for IMAP and POP; a question on Microsoft
Q&A in 2024 reports that the IMAP endpoint did not negotiate TLS 1.3. Held to 1.3 while either
speaks only 1.2, every Microsoft IMAP and SMTP connection would be refused. ADR-0037 decision 5
names Microsoft Graph, not Exchange's mail servers. They keep the default floor, as Apple and
customers' servers do, and a test holds that (`an-imap-provider-below-tls-1-3-is-refused`, the
relay's test). What brings them back: a reading that both negotiate TLS 1.3, which a Test against
them now shows.

The floor is a `minVersion` and nothing else:

- **`fetch`:** `flooredFetch` (`tls-floor.ts`) hands a named provider's request a dispatcher whose
  connector holds it to TLS 1.3, and every other request to Node's own `fetch` as it was; the
  processes' calls to their own services by compose name are untouched. Every client of the three
  calls it, which `scripts/a-client-that-reaches-a-tenant-host.unit.test.ts` holds
  (`FLOORED_CLIENTS`). `tenantFetch` is `flooredFetch` with its rule off, and its checked
  dispatcher is built on the same connector, so Google's CalDAV and Graph through
  `http-rate-limit.ts` keep the floor too. The connector chooses per socket, so a redirect to a
  customer's host keeps that host at TLS 1.2.
- **Microsoft's sign-in library:** msal-node 7 talks through Node's own `fetch` and has no
  `customAgentOptions` any more; `system.networkClient` takes ours (`msal-network-client.ts`).
- **IMAP and SMTP:** imapflow and nodemailer take `tlsFloorFor(host)` in their TLS options, by
  the typed host: Gmail's are held to TLS 1.3, Exchange Online's are not (above).
- **The refusal:** `TlsOlderThanWeAccept`, with `reason` and `reasonNl`: *"Google's connection is
  older than we accept (below TLS 1.3), so nothing was sent."* A Test answers it as the outcome
  `tlsOlderThanWeAccept`, which the screens say in their reader's language.
- **The version shown:** `tls-versions-seen.ts` reads the version from undici's diagnostics
  channels, which Node's own `fetch` and our dispatchers both publish on, and from the IMAP
  clients once connected. Every probe runs under it (`withProbeDeadline`), and the doors that also
  measure add the qualification's connections: `tls` on the four Test doors, in
  `apps/api/docs/openapi.yaml` (`TlsVersionsSeen`), and one line on the Accounts page and the
  add-account form, in English and Dutch.

## 6. T3 — the cryptography written down

`docs/cryptography.md` says what §2 says, for a reader outside the project: what is encrypted, with
what, and what a quantum computer changes, and what is the operator's to check. ADR-0037's
operative rules gain the hybrid in transit, and its amendment log the date.

## 7. Not here

- **T4, alpha.32:** the version byte as a dispatcher and the key rotated (ADR-0037 decision 4).
- **The operator's own:** the front's key-exchange group, the link between the front and the machine,
  SSH, and the copy of `.env` kept off the machine. They live outside this repository and are read there.
- **Signatures:** none of the systems that sign for us offers a post-quantum signature yet. They
  move when those systems do; nothing recorded today depends on them.
