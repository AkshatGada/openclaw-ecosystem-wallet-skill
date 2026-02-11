---
name: unified-sequence-wallet
description: Complete Sequence wallet solution for AI agents. Phase 1 - Bootstrap (create wallet, authenticate, get project access key). Phase 2 - Ecosystem wallet setup (session-based spending wallet). Phase 3 - Operations (balances, transfers, swaps). Supports EOA creation, builder-cli smart wallet, and ecosystem wallet (3-wallet architecture). Cross-platform storage, chain-specific indexer, Polygon primary.
---

# Unified Sequence Wallet — CLI Skill

Complete blockchain wallet solution: wallet creation → authentication → session-based spending.

## Prerequisites
- **Node.js 20+**
- **Storage**: Auto-detects (macOS Keychain or encrypted file)
- **Repo**: Clone to any location
- **Path**: `cli/unified-wallet.mjs`

## Three-Wallet Architecture

| Wallet | Created By | Purpose | Fund? |
|--------|-----------|---------|-------|
| **EOA** | create-wallet | Authentication | NO |
| **Builder Smart Wallet** | wallet-info | Optional direct transfers | If using builder-cli transfer |
| **Ecosystem Wallet** | ingest-session | PRIMARY spending | YES ✅ |

## Complete Agent Flow

### Phase 1: Bootstrap
```bash
# 1. Generate EOA keypair
node cli/unified-wallet.mjs create-wallet --json
# Output: { privateKey: "0x...", address: "0xEOA..." }

# 2. Authenticate
node cli/unified-wallet.mjs login -k <private-key>

# 3. Create project
node cli/unified-wallet.mjs projects create "Agent Project"
# Output: { project: {...}, accessKey: "AQAAAA..." }

# 4. View builder-cli smart wallet (optional)
node cli/unified-wallet.mjs wallet-info -k <private-key> -a <access-key>
```

### Phase 2: Ecosystem Wallet Setup
```bash
# 5. Create session link (using project access key from Phase 1)
export SEQUENCE_PROJECT_ACCESS_KEY=<access-key-from-step-3>
export SEQUENCE_DAPP_ORIGIN=<connector-url>
node cli/unified-wallet.mjs create-request --name my-wallet --chain polygon

# 6. [USER ACTION] Opens URL in browser → approves → returns ciphertext

# 7. Ingest session
echo '<ciphertext>' > /tmp/session.txt
node cli/unified-wallet.mjs ingest-session --name my-wallet --ciphertext @/tmp/session.txt
# Output: { ok, walletAddress: "0xEco...", chainId: 137, chain: "polygon" }

# 8. Verify address (FUND THIS ADDRESS ✅)
node cli/unified-wallet.mjs address --name my-wallet
```

### Phase 3: Operations
```bash
# Check balances (requires SEQUENCE_INDEXER_ACCESS_KEY)
export SEQUENCE_INDEXER_ACCESS_KEY=<indexer-key>
node cli/unified-wallet.mjs balances --name my-wallet

# Send tokens by symbol
node cli/unified-wallet.mjs send-token --name my-wallet --symbol USDC --to 0x... --amount 10 --broadcast

# Execute swap
node cli/unified-wallet.mjs swap --name my-wallet --from USDC --to USDT --amount 5 --broadcast
```

## Commands by Phase

### Phase 1: Bootstrap (builder-cli)
- `create-wallet [--json]` → Generate EOA keypair
- `login -k <key> [-e <email>]` → Authenticate
- `projects create <name>` → Create project + access key
- `wallet-info -k <key> -a <access-key>` → Show builder smart wallet

### Phase 2: Setup (seq-eco)
- `create-request --name <N> [--chain <C>] [--access-key <KEY>]` → Session link
- `ingest-session --name <N> --ciphertext '<BLOB>|@<FILE>' [--rid <RID>]` → Import session
- `address --name <N>` → Show ecosystem wallet address
- `wallets` → List all wallets

### Phase 3: Operations (seq-eco + trails)
- `balances --name <N> [--chain <C>]` → Token holdings
- `send-native --name <N> --to <ADDR> --amount <NUM> [--broadcast]` → Native token
- `send-token --name <N> --symbol <SYM> --to <ADDR> --amount <NUM> [--broadcast]` → ERC20 by symbol
- `swap --name <N> --from <SYM> --to <SYM> --amount <NUM> [--broadcast]` → DEX swap

## Environment Variables

### Required (Phase 1)
- `SEQUENCE_PASSPHRASE` → Encrypt private key (optional but recommended)

### Required (Phase 2 & 3)
- `SEQUENCE_PROJECT_ACCESS_KEY` → From Phase 1 projects create OR pre-existing key
- `SEQUENCE_DAPP_ORIGIN` → Must match connector URL
- `SEQUENCE_ECOSYSTEM_CONNECTOR_URL` → create-request only
- `SEQUENCE_INDEXER_ACCESS_KEY` → balances only

### Optional
- `SEQ_ECO_STORAGE_BACKEND` → auto|keychain|file (default: auto)
- `SEQ_ECO_CREDENTIAL_FILE` → Custom path (default: ~/.openclaw/state/sequence-ecosystem/credentials.json)

## Key Features
- **Three-wallet architecture**: EOA + builder smart wallet + ecosystem wallet
- **Cross-platform storage**: Keychain (macOS) or AES-256-GCM file
- **Chain-specific indexer**: Fixes 404/400 errors on Polygon
- **Stateless ingestion**: Optional --rid with auto-detection
- **File-based ciphertext**: @filename syntax for large blobs
- **Token resolution**: Symbol-to-address via 0xsequence/token-directory

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Session expired | Re-run create-request + ingest-session |
| Unknown token | Check ~/.openclaw/state/sequence-ecosystem/token-directory/ |
| Indexer 404/400 | Ensure @0xsequence/indexer SDK is installed |
| Missing access key | Run Phase 1 (projects create) first OR set SEQUENCE_PROJECT_ACCESS_KEY |
| DAPP_ORIGIN mismatch | Must exactly match connector URL |
| Which wallet to fund? | Ecosystem wallet (from ingest-session output) ✅ |
