---
name: sequence-ecosystem-wallet
description: Headless Sequence Ecosystem Wallet (v3) for CLI/AI blockchain operations. Creates wallet session links, ingests encrypted session credentials, queries balances (Sequence Indexer), executes token transfers (native/ERC20), and performs DEX swaps (Trails exact-input intents). Primary chain is Polygon (137).
---

# Sequence Ecosystem Wallet — CLI Skill

**Headless blockchain wallet** for Polygon. One-time browser auth → CLI automation (transfers, swaps, balances) without popups.

## Prerequisites

- **Credential Storage**: macOS Keychain (auto-detected) OR file-based (cross-platform)
- **Node.js 20+**
- **Installation**: Clone repository to any location
- **CLI paths** (relative to repo root):
  - Sequence: `cli/sequence-eco/seq-eco.mjs`
  - Trails: `cli/trails/trails.mjs`

> **Agent-Friendly**: Works in Linux/cloud environments with automatic file-based storage fallback

## Quick Start (3 Steps)

```bash
# 1. Create session link (generates encrypted auth URL)
cd /path/to/openclaw-ecosystem-wallet-skill
node cli/sequence-eco/seq-eco.mjs create-request --name my-wallet --chain polygon

# 2. Open URL in browser → approve wallet → copy encrypted ciphertext

# 3. Ingest credentials (stores in Keychain)
node cli/sequence-eco/seq-eco.mjs ingest-session \
  --name my-wallet --rid <rid> --ciphertext '<encrypted-blob>'

# ✅ Ready! Now use wallet without browser popups
```

## Commands by Category

### Setup (One-Time)

| Command | Purpose | Required Flags | Optional Flags |
|---------|---------|----------------|----------------|
| `create-request` | Generate auth link | `--name` | `--chain`, `--webhook` |
| `ingest-session` | Store credentials | `--name`, `--ciphertext` | `--rid` (auto-detects if omitted) |

**Example: create-request**
```bash
node cli/sequence-eco/seq-eco.mjs create-request --name my-wallet --chain polygon
# Output: { ok, rid, url }
# Append limits to URL: &tokenLimits=USDC:50,USDT:50&nativeLimit=100
```

**Example: ingest-session**
```bash
# Method 1: With rid (traditional)
node cli/sequence-eco/seq-eco.mjs ingest-session \
  --name my-wallet \
  --rid abc123... \
  --ciphertext 'eyJjaXB...'

# Method 2: Auto-detect rid (agent-friendly, survives context loss)
node cli/sequence-eco/seq-eco.mjs ingest-session \
  --name my-wallet \
  --ciphertext 'eyJjaXB...'

# Method 3: Read ciphertext from file (handles large blobs)
echo 'eyJjaXB...(long blob)...' > /tmp/session.txt
node cli/sequence-eco/seq-eco.mjs ingest-session \
  --name my-wallet \
  --ciphertext @/tmp/session.txt

# Output includes: walletAddress, chainId, chain for verification
# Storage: Auto-detected (Keychain on macOS, encrypted file elsewhere)
```

### Query Operations

| Command | Purpose | Required Flags | Optional Flags | Env Required |
|---------|---------|----------------|----------------|--------------|
| `balances` | View token holdings | `--name` | `--chain` | `SEQUENCE_INDEXER_ACCESS_KEY` |
| `address` | Get wallet address | `--name` | - | - |
| `wallets` | List all wallets | - | - | - |

**Example: balances**
```bash
SEQUENCE_INDEXER_ACCESS_KEY='...' \
  node cli/sequence-eco/seq-eco.mjs balances --name my-wallet --chain polygon
# Output: JSON with native + ERC20 balances per chain
```

**Example: wallets**
```bash
node cli/sequence-eco/seq-eco.mjs wallets
# Output: { ok: true, wallets: [] }
```

### Token Operations

| Command | Purpose | Required Flags | Optional Flags | Env Required |
|---------|---------|----------------|----------------|--------------|
| `send-native` | Send POL (native) | `--name`, `--to`, `--amount` | `--broadcast` | `SEQUENCE_PROJECT_ACCESS_KEY`, `SEQUENCE_DAPP_ORIGIN` |
| `send-token` | Send ERC20 by symbol | `--name`, `--symbol`, `--to`, `--amount` | `--broadcast` | Same as above |
| `send-erc20` | Send ERC20 by address | `--name`, `--token`, `--decimals`, `--to`, `--amount` | `--broadcast` | Same as above |

**⚠️ Important**: Omit `--broadcast` for dry-run (simulation only). Add `--broadcast` to execute on blockchain.

**Example: send-native (POL)**
```bash
node cli/sequence-eco/seq-eco.mjs send-native \
  --name my-wallet \
  --to 0xRecipientAddress \
  --amount 10 \
  --broadcast
# Uses ValueForwarder contract: 0xABAAd93EeE2a569cF0632f39B10A9f5D734777ca
# Output: { ok, txHash, explorerUrl }
```

**Example: send-token (by symbol)**
```bash
node cli/sequence-eco/seq-eco.mjs send-token \
  --name my-wallet \
  --symbol USDC \
  --to 0xRecipientAddress \
  --amount 50 \
  --broadcast
# Auto-resolves USDC address via token-directory (cached 10min)
# Output: { ok, txHash, explorerUrl }
```

**Example: send-erc20 (by address)**
```bash
node cli/sequence-eco/seq-eco.mjs send-erc20 \
  --name my-wallet \
  --token 0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359 \
  --decimals 6 \
  --to 0xRecipientAddress \
  --amount 50 \
  --broadcast
```

**Aliases**: `send-pol` → `send-native`

### DEX Swaps (Trails)

| Command | Purpose | Required Flags | Optional Flags | Env Required |
|---------|---------|----------------|----------------|--------------|
| `swap` | Exact-input DEX swap | `--name`, `--from`, `--to`, `--amount` | `--broadcast`, `--chain`, `--slippage` | `TRAILS_API_KEY`, `SEQUENCE_ECOSYSTEM_WALLET_URL`, `SEQUENCE_DAPP_ORIGIN` |

**Example: swap (USDC → USDT)**
```bash
cd cli/trails
node trails.mjs swap \
  --name my-wallet \
  --from USDC \
  --to USDT \
  --amount 10 \
  --slippage 0.005 \
  --broadcast
# Output: { depositTxHash, intentId, receipt, status, explorerUrl }
```

**Token Symbols**:
- Use `NATIVE`, `POL` for native token
- Use `USDC`, `USDT`, `WETH` for ERC20
- Default slippage: 0.5% (0.005)

### Management

| Command | Purpose | Required Flags | Warning |
|---------|---------|----------------|---------|
| `wallet-remove` | Delete wallet | `--name`, `--yes` | 🔴 Permanent deletion from Keychain |
| `config-update` | Update session config | `--name` | ⚠️ Deprecated (bundled in SDK) |

**Example: wallet-remove**
```bash
node cli/sequence-eco/seq-eco.mjs wallet-remove --name my-wallet --yes
# Deletes all Keychain entries for this wallet
```

## Environment Variables

### Required (Core Operations)

| Variable | Purpose | Required For |
|----------|---------|--------------|
| `SEQUENCE_PROJECT_ACCESS_KEY` | Sequence project key | All transactions |
| `SEQUENCE_DAPP_ORIGIN` | Dapp origin (must match connector) | All transactions |
| `SEQUENCE_ECOSYSTEM_CONNECTOR_URL` | Connector UI URL | `create-request` |
| `SEQUENCE_INDEXER_ACCESS_KEY` | Indexer access key | `balances` |

### Required (Swaps Only)

| Variable | Purpose | Default |
|----------|---------|---------|
| `TRAILS_API_KEY` | Trails API key | Falls back to `SEQUENCE_PROJECT_ACCESS_KEY` |
| `SEQUENCE_ECOSYSTEM_WALLET_URL` | Wallet URL | `https://acme-wallet.ecosystem-demo.xyz` |

### Optional (Defaults Available)

| Variable | Purpose | Default |
|----------|---------|---------|
| `SEQ_ECO_STORAGE_BACKEND` | Storage backend selection | `auto` (keychain on macOS, file elsewhere) |
| `SEQ_ECO_CREDENTIAL_FILE` | File storage location | `~/.openclaw/state/sequence-ecosystem/credentials.json` |
| `SEQ_ECO_DEFAULT_WEBHOOK` | Auto-use webhook in create-request | `false` |
| `SEQUENCE_NODES_URL` | Nodes gateway override | `https://nodes.sequence.app/{network}` |
| `SEQUENCE_RELAYER_URL` | Relayer endpoint override | `https://{network}-relayer.sequence.app` |
| `SEQUENCE_KEYMACHINE_URL` | Keymachine endpoint override | `https://keymachine.sequence.app` |
| `SEQUENCE_INDEXER_URL` | Indexer endpoint override | `https://indexer.sequence.app/rpc/...` |

### Debug/Advanced

| Variable | Purpose | Values |
|----------|---------|--------|
| `SEQ_ECO_DEBUG_FETCH` | Log all HTTP requests | `true`, `1`, `yes` |
| `SEQ_ECO_FETCH_LOG_PATH` | Fetch log location | Default: `~/.openclaw/workspace/tmp/seq-eco-fetch.log` |
| `SEQ_ECO_FEEOPTIONS_WORKAROUND` | Enable fee fallback | `true` (default), `false` |
| `TRAILS_DEBUG_FETCH` | Log Trails HTTP requests | `true`, `1`, `yes` |
| `TRAILS_TOKEN_MAP_JSON` | Override token mapping | JSON: `{"137":{"USDC":{"address":"0x...","decimals":6}}}` |
| `TRAILS_API_HOSTNAME` | Custom Trails API host | - |

## Troubleshooting

| Issue | Solution |
|-------|----------|
| **Session expired** | Re-run `create-request` + `ingest-session` |
| **Unknown token symbol** | Check token-directory cache: `~/.openclaw/state/sequence-ecosystem/token-directory/` |
| **FeeOptions 400 error** | Set `SEQ_ECO_FEEOPTIONS_WORKAROUND=true` (enabled by default) |
| **Webhook fails** | Ensure `ngrok` installed + authenticated |
| **Balance shows 0** | Verify `SEQUENCE_INDEXER_ACCESS_KEY` is valid |
| **DAPP_ORIGIN mismatch** | Must match connector URL exactly |
| **Missing dependencies** | Run `npm install` in `cli/sequence-eco/` and `cli/trails/` |

## Key Concepts

### Session Flow
1. **create-request** → Browser auth → Encrypted ciphertext returned
2. **ingest-session** → Decrypt & store in Keychain
3. **Commands** use stored credentials (no browser needed)

### Security Model
- **Per-token spending limits** (set during session creation)
- **Time-limited sessions** (auto-expire after deadline)
- **Keychain encryption** (macOS OS-level security)
- **Three-tier relayer fee fallback** (handles edge cases)

### Token Resolution
- Symbol → address via [0xsequence/token-directory](https://github.com/0xsequence/token-directory)
- Cached locally (10-min TTL)
- Cache location: `~/.openclaw/state/sequence-ecosystem/token-directory/`

### Transaction Output Format

**Standard transactions** (send-native, send-token, send-erc20):
```json
{
  "ok": true,
  "txHash": "0x...",
  "explorerUrl": "https://polygonscan.com/tx/0x..."
}
```

**Swaps** (trails):
```json
{
  "depositTxHash": "0x...",
  "intentId": "...",
  "receipt": { ... },
  "status": "success",
  "explorerUrl": "https://polygonscan.com/tx/0x..."
}
```

### Keychain Storage

**Service**: `openclaw.sequence-ecosystem`

**Stored items per wallet**:
- `explicitSession:<name>` - Full explicit session JSON
- `sessionPk:<name>` - Explicit session private key
- `implicitPk:<name>` - Implicit session private key
- `implicitAttestation:<name>` - Implicit attestation object
- `implicitIdentitySig:<name>` - Implicit identity signature
- `implicitMeta:<name>` - Implicit session metadata
- `wallet:<name>` - Wallet address
- `chain:<name>` - Chain/network name

## Agent-Friendly Features

### 1. Cross-Platform Storage
**Problem**: macOS Keychain blocks Linux/cloud agents
**Solution**: Automatic file-based encrypted storage fallback

```bash
# Auto-detect (keychain on macOS, file on Linux/cloud)
node seq-eco.mjs ingest-session --name my-wallet --ciphertext '...'

# Force file-based storage (useful for Docker/CI)
export SEQ_ECO_STORAGE_BACKEND=file
node seq-eco.mjs ingest-session --name my-wallet --ciphertext '...'
```

**Storage Details**:
- File location: `~/.openclaw/state/sequence-ecosystem/credentials.json`
- Encryption: AES-256-GCM with auto-generated key
- Encryption key: `~/.openclaw/state/sequence-ecosystem/.encryption-key`
- Permissions: 0600 (owner read/write only)

### 2. Stateless Ingestion (Optional --rid)
**Problem**: Agents lose `rid` between context clears
**Solution**: Auto-detect rid from pending requests

```bash
# Traditional (requires rid from create-request output)
node seq-eco.mjs ingest-session --name my-wallet --rid abc123 --ciphertext '...'

# Agent-friendly (automatically finds matching request)
node seq-eco.mjs ingest-session --name my-wallet --ciphertext '...'
# Output: "No --rid provided, attempting auto-detection..."
#         "Found matching request: rid=abc123"
```

**How it works**: Searches `~/.openclaw/state/sequence-ecosystem/requests/` for matching wallet name

### 3. File-Based Ciphertext Input
**Problem**: Large ciphertext blobs exceed shell argument limits
**Solution**: `@filename` syntax to read from file

```bash
# Write blob to file first
echo 'eyJjaXB...(very long)...' > /tmp/blob.txt

# Read from file (no shell limits)
node seq-eco.mjs ingest-session \
  --name my-wallet \
  --ciphertext @/tmp/blob.txt
```

**Benefits**:
- Handles arbitrarily large ciphertext blobs
- Avoids shell escaping issues
- Agent-safe (write-then-reference pattern)

### 4. Immediate Verification
**Problem**: Agents can't confirm ingestion success
**Solution**: Enhanced output with wallet info

```json
{
  "ok": true,
  "walletName": "my-wallet",
  "walletAddress": "0xba2e...",
  "chainId": 137,
  "chain": "polygon",
  "message": "Session ingested successfully. Use 'balances' command to check funds."
}
```

**Agent workflow**:
1. Ingest session → see wallet address immediately
2. Run `balances` to verify funds (optional)
3. Proceed with confidence

## Advanced Features

### Webhook Mode (Auto-Callback)

```bash
# Requires: ngrok installed + authenticated
node cli/sequence-eco/seq-eco.mjs create-request --name my-wallet --webhook
# → Starts local server + ngrok tunnel
# → URL includes callbackUrl parameter
# → Credentials auto-ingested after approval
```

### Debug Logging

```bash
# Enable fetch logging
export SEQ_ECO_DEBUG_FETCH=true
node cli/sequence-eco/seq-eco.mjs send-token ...

# View logs
tail ~/.openclaw/workspace/tmp/seq-eco-fetch.log
```

### Custom Token Mapping (Trails)

```bash
# Override token addresses
export TRAILS_TOKEN_MAP_JSON='{"137":{"USDC":{"address":"0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359","decimals":6}}}'
node trails.mjs swap --from USDC --to USDT --amount 10 --broadcast
```

## Notes

- **Nodes URL constraint**: Must use base `https://nodes.sequence.app/{network}` (access key is separate)
- **Exact-input only**: Trails swaps use exact-input semantics (specify input amount, receive output amount)
- **ValueForwarder**: Native token sends use special contract `0xABAAd93EeE2a569cF0632f39B10A9f5D734777ca`
- **Fee preference**: Commands prefer native token fees when available
- **Session expiration check**: Validated before each transaction
- **Token directory**: 10-minute cache TTL, auto-refreshes on expiry
