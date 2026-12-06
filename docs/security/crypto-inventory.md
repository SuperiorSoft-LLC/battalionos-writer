# Crypto inventory (CRYPTO-INV-1): this app

The full inventory and post-quantum migration plan for BattalionOS, Services, the apps and Infantry AI is one document
in the BattalionOS repo: [docs/security/crypto-inventory.md](https://github.com/SuperiorSoft-LLC/BattalionOS/blob/crypto-inv-1/docs/security/crypto-inventory.md). This page lists only what is specific to this repo.

- **Package signing:** `scripts/minisign.mjs` signs each `.bosapp` with minisign Ed25519 (over BLAKE2b-512), and the
  secret key is unlocked with scrypt. The OS verifies it with minisign-verify against the key pinned at first install.
  Ed25519 is quantum-vulnerable; the plan adds a second ML-DSA signature (feed `sigAlg` / `signaturePq`, catalog
  `publicKeyPq`) that old installs ignore until they update, so nobody is stranded (main document, plan step P4).

- **Integrity:** `feed.json` carries a SHA-256 per platform package (fine against quantum attacks).
- **Remote file service:** `vendor/app-api/src/remote.ts` sends a bearer token and, with "remember", keeps it in
  `localStorage` as plain JSON; it also accepts `http://` URLs (hygiene item, CRYPTO-HYGIENE-1).
