---
name: sequence-ecosystem-wallet
description: Headless Sequence Ecosystem Wallet (v3) for CLI/AI blockchain operations. Creates wallet session links, ingests encrypted session credentials, queries balances (Sequence Indexer), executes token transfers (native/ERC20), and performs DEX swaps (Trails exact-input intents). Primary chain is Polygon (137).
---

# Sequence Ecosystem Wallet — CLI Skill

**Headless blockchain wallet** for Polygon. One-time browser auth → CLI automation (transfers, swaps, balances) without popups.

## Core Capabilities

- **Session Management**: Create encrypted session links, ingest credentials to macOS Keychain
- **Balance Queries**: Multi-chain token balances via Sequence Indexer
- **Token Transfers**: Native (POL) and ERC20 (USDC, USDT, etc.) by symbol or address
- **DEX Swaps**: Trails intent-based swaps (exact-input only)
- **Security**: Time-limited sessions with per-token spending caps

## Chain & Limitations

- **Primary**: Polygon (137)
- **Swaps**: Exact-input only (no exact-output)
- **Storage**: macOS Keychain required
- **Network**: `https://nodes.sequence.app/{network}` (fixed base URL)

## Required Environment Variables

```bash
SEQUENCE_PROJECT_ACCESS_KEY          # Core: Required for most operations
SEQUENCE_INDEXER_ACCESS_KEY          # For balance queries
SEQUENCE_ECOSYSTEM_CONNECTOR_URL     # Your connector UI URL
SEQUENCE_ECOSYSTEM_WALLET_URL        # Wallet URL (for swaps)
SEQUENCE_DAPP_ORIGIN                 # Must match connector origin (for swaps)
TRAILS_API_KEY                       # Defaults to SEQUENCE_PROJECT_ACCESS_KEY
SEQ_ECO_DEFAULT_WEBHOOK=true         # Recommended: auto-callback via ngrok
```

## Command Reference

### 1. Create Session Link
```bash
cd /path/to/openclaw-ecosystem-wallet-skill
SEQUENCE_ECOSYSTEM_CONNECTOR_URL='<your-connector-url>' \
  node cli/sequence-eco/seq-eco.mjs create-request --name <wallet-name> --chain polygon
```
**Output**: `rid` + `url`
**Append to URL for limits**: `&tokenLimits=USDC:50,USDT:50&nativeLimit=100`

### 2. Ingest Session (Store Credentials)
```bash
node cli/sequence-eco/seq-eco.mjs ingest-session \
  --name <wallet-name> \
  --rid <rid> \
  --ciphertext "<encrypted-blob>"
```
**Storage**: macOS Keychain (`openclaw.sequence-ecosystem`)

### 3. Check Balances
```bash
SEQUENCE_INDEXER_ACCESS_KEY='...' \
  node cli/sequence-eco/seq-eco.mjs balances --name <wallet-name> --chain polygon
```

### 4. Send Native Token (POL)
```bash
node cli/sequence-eco/seq-eco.mjs send-native \
  --name <wallet-name> \
  --to <address> \
  --amount <pol-amount> \
  --broadcast
```
**Dry-run**: Omit `--broadcast`

### 5. Send ERC20 by Symbol
```bash
node cli/sequence-eco/seq-eco.mjs send-token \
  --name <wallet-name> \
  --symbol USDC \
  --to <address> \
  --amount <token-amount> \
  --broadcast
```

### 6. Send ERC20 by Address
```bash
node cli/sequence-eco/seq-eco.mjs send-erc20 \
  --name <wallet-name> \
  --token <contract-address> \
  --decimals <decimals> \
  --to <address> \
  --amount <token-amount> \
  --broadcast
```

### 7. Swap Tokens (Trails)
```bash
cd cli/trails
node trails.mjs swap \
  --name <wallet-name> \
  --from USDC \
  --to USDT \
  --amount <input-amount> \
  --broadcast
```
**Note**: Exact-input only. Omit `--broadcast` for quote.

### 8. List Wallets
```bash
node cli/sequence-eco/seq-eco.mjs wallets
```

### 9. Get Wallet Address
```bash
node cli/sequence-eco/seq-eco.mjs address --name <wallet-name>
```

### 10. Remove Wallet
```bash
node cli/sequence-eco/seq-eco.mjs wallet-remove --name <wallet-name> --yes
```
**Warning**: Permanent deletion from Keychain.

## Key Concepts

**Session Flow**:
1. `create-request` → Browser auth → Encrypted ciphertext returned
2. `ingest-session` → Decrypt & store in Keychain
3. Commands use stored credentials (no browser needed)

**Security**:
- Per-token spending limits (set during session creation)
- Time-limited sessions (auto-expire)
- Credentials encrypted in macOS Keychain
- Three-tier relayer fee fallback

**Token Resolution**:
- Symbol → address via 0xsequence/token-directory (cached 10min)
- Supports USDC, USDT, WETH, POL, others

**Output**:
- All transactions return txHash + PolygonScan link
- Swaps return: `depositTxHash`, `intentId`, receipt status

