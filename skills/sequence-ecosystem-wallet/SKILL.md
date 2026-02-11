---
name: sequence-ecosystem-wallet
description: Headless Sequence Ecosystem Wallet (v3) for CLI/AI blockchain operations. Creates wallet session links, ingests encrypted session credentials, queries balances (Sequence Indexer), executes token transfers (native/ERC20), and performs DEX swaps (Trails exact-input intents). Primary chain is Polygon (137). Cross-platform storage (macOS Keychain or encrypted file). Stateless ingestion (optional --rid auto-detection). File-based ciphertext input (@filename syntax).
---

# Sequence Ecosystem Wallet — CLI Skill

Headless blockchain wallet for Polygon. One-time browser auth → CLI automation without popups.

## Prerequisites

- **Storage**: Auto-detects (macOS Keychain or encrypted file)
- **Node.js 20+**
- **Repo**: Clone to any location
- **Paths**: `cli/sequence-eco/seq-eco.mjs`, `cli/trails/trails.mjs`

## Quick Start

```bash
# 1. Create session link
node cli/sequence-eco/seq-eco.mjs create-request --name my-wallet --chain polygon
# Output: { ok, rid, url }

# 2. Open URL in browser → approve → get encrypted ciphertext

# 3. Ingest credentials (3 methods - choose one)
# Method A: Traditional (with rid)
node cli/sequence-eco/seq-eco.mjs ingest-session --name my-wallet --rid <rid> --ciphertext '<blob>'

# Method B: Auto-detect rid (survives context loss)
node cli/sequence-eco/seq-eco.mjs ingest-session --name my-wallet --ciphertext '<blob>'

# Method C: Large blobs (read from file, no shell limits)
echo '<blob>' > /tmp/session.txt
node cli/sequence-eco/seq-eco.mjs ingest-session --name my-wallet --ciphertext @/tmp/session.txt

# Output includes: walletAddress, chainId, chain (immediate verification)
```

## Commands

### Setup
- `create-request --name <NAME> [--chain polygon] [--webhook]` → Generate auth link
- `ingest-session --name <NAME> --ciphertext '<BLOB>|@<FILE>' [--rid <RID>]` → Store credentials (rid optional)

### Query
- `wallets` → List all wallets
- `address --name <NAME>` → Get wallet address
- `balances --name <NAME> [--chain <CHAIN>]` → View token holdings (requires `SEQUENCE_INDEXER_ACCESS_KEY`)

### Transactions
- `send-native --name <NAME> --to <ADDR> --amount <NUM> [--broadcast]` → Send POL (native token)
- `send-token --name <NAME> --symbol <SYM> --to <ADDR> --amount <NUM> [--broadcast]` → Send ERC20 by symbol
- `send-erc20 --name <NAME> --token <ADDR> --decimals <N> --to <ADDR> --amount <NUM> [--broadcast]` → Send ERC20 by address

**Aliases**: `send-pol` → `send-native`

**Dry-run**: Omit `--broadcast` to simulate (default). Add `--broadcast` to execute on-chain.

### Swaps (Trails)
```bash
cd cli/trails
node trails.mjs swap --name <NAME> --from <SYM> --to <SYM> --amount <NUM> [--chain <CHAIN>] [--slippage 0.005] [--broadcast]
```
- Exact-input only (specify input amount, receive output)
- Symbols: `NATIVE`/`POL` (native), `USDC`, `USDT`, `WETH` (ERC20)
- Default slippage: 0.5% (0.005)

### Management
- `wallet-remove --name <NAME> --yes` → Delete wallet from storage (permanent)

## Environment Variables

### Required (Core)
- `SEQUENCE_PROJECT_ACCESS_KEY` → All transactions
- `SEQUENCE_DAPP_ORIGIN` → All transactions (must match connector URL)
- `SEQUENCE_ECOSYSTEM_CONNECTOR_URL` → `create-request` only
- `SEQUENCE_INDEXER_ACCESS_KEY` → `balances` only

### Required (Swaps)
- `TRAILS_API_KEY` → Defaults to `SEQUENCE_PROJECT_ACCESS_KEY`
- `SEQUENCE_ECOSYSTEM_WALLET_URL` → Default: `https://acme-wallet.ecosystem-demo.xyz`

### Optional (Storage)
- `SEQ_ECO_STORAGE_BACKEND` → `auto|keychain|file` (default: auto)
- `SEQ_ECO_CREDENTIAL_FILE` → File path (default: `~/.openclaw/state/sequence-ecosystem/credentials.json`)

### Optional (Other)
- `SEQ_ECO_DEFAULT_WEBHOOK=true` → Auto-use webhook in `create-request`
- `SEQUENCE_NODES_URL` → Nodes gateway (default: `https://nodes.sequence.app/{network}`)
- `SEQUENCE_RELAYER_URL` → Relayer endpoint (default: `https://{network}-relayer.sequence.app`)
- `SEQUENCE_KEYMACHINE_URL` → Keymachine endpoint (default: `https://keymachine.sequence.app`)
- `SEQUENCE_INDEXER_URL` → Indexer endpoint (default: `https://indexer.sequence.app/rpc/...`)

### Debug
- `SEQ_ECO_DEBUG_FETCH=true` → Log all HTTP requests to `~/.openclaw/workspace/tmp/seq-eco-fetch.log`
- `SEQ_ECO_FETCH_LOG_PATH` → Custom fetch log path
- `SEQ_ECO_FEEOPTIONS_WORKAROUND=true` → Enable fee fallback (default: true)
- `TRAILS_DEBUG_FETCH=true` → Log Trails HTTP requests
- `TRAILS_TOKEN_MAP_JSON` → Override token mapping (JSON: `{"137":{"USDC":{"address":"0x...","decimals":6}}}`)
- `TRAILS_API_HOSTNAME` → Custom Trails API host

## Key Features

### Storage
- **Auto-detection**: Keychain on macOS, encrypted file elsewhere
- **File backend**: AES-256-GCM encryption, auto-generated key at `~/.openclaw/state/sequence-ecosystem/.encryption-key`
- **Permissions**: 0600 (owner read/write only)
- **Service**: `openclaw.sequence-ecosystem`
- **Stored per wallet**: explicitSession, sessionPk, implicitPk, implicitAttestation, implicitIdentitySig, implicitMeta, wallet address, chain

### Ingestion
- **--rid optional**: Auto-detects from pending requests by matching wallet name
- **@filename syntax**: Read ciphertext from file to handle large blobs (no shell argument limits)
- **Output verification**: Returns `walletAddress`, `chainId`, `chain` immediately
- **Security**: Wallet-name scoping prevents cross-wallet credential errors

### Token Resolution
- Symbol → address via [0xsequence/token-directory](https://github.com/0xsequence/token-directory)
- Cached locally (10-min TTL) at `~/.openclaw/state/sequence-ecosystem/token-directory/`
- Supports: USDC, USDT, WETH, POL, others

### Transaction Output
```json
{
  "ok": true,
  "txHash": "0x...",
  "explorerUrl": "https://polygonscan.com/tx/0x..."
}
```

Swaps include: `depositTxHash`, `intentId`, `receipt`, `status`

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Session expired | Re-run `create-request` + `ingest-session` |
| Unknown token | Check `~/.openclaw/state/sequence-ecosystem/token-directory/` |
| FeeOptions 400 | Set `SEQ_ECO_FEEOPTIONS_WORKAROUND=true` (default) |
| Webhook fails | Install + authenticate ngrok |
| Balance shows 0 | Verify `SEQUENCE_INDEXER_ACCESS_KEY` |
| DAPP_ORIGIN mismatch | Must exactly match connector URL |
| Missing dependencies | Run `npm install` in `cli/sequence-eco/` and `cli/trails/` |
| No matching request (rid) | Create new request with matching wallet name |
| Cross-wallet error | Wallet name must match request wallet name |

## Advanced

### Webhook Mode
```bash
node cli/sequence-eco/seq-eco.mjs create-request --name my-wallet --webhook
# Starts local server + ngrok tunnel, auto-callback after browser approval
```
Requires: ngrok installed + authenticated

### Custom Token Limits
Append to URL from `create-request`:
```
&tokenLimits=USDC:50,USDT:50&nativeLimit=100
```
Sets spending caps: 50 USDC, 50 USDT, 100 POL per session

### Force File Storage (Docker/CI)
```bash
export SEQ_ECO_STORAGE_BACKEND=file
node cli/sequence-eco/seq-eco.mjs ingest-session --name my-wallet --ciphertext '...'
```

## Notes

- **Primary chain**: Polygon (137) - fully tested
- **Other chains**: Experimental - use `--chain` flag
- **Nodes URL**: Must use `https://nodes.sequence.app/{network}` (access key separate)
- **Exact-input swaps**: Specify input amount, receive output amount (no exact-output)
- **ValueForwarder**: Native sends use contract `0xABAAd93EeE2a569cF0632f39B10A9f5D734777ca`
- **Fee preference**: Commands prefer native token fees when available
- **Session validation**: Expiry checked before each transaction
- **Token cache**: 10-min TTL, auto-refreshes
- **Security model**: Time-limited sessions + per-token spending limits + wallet-name scoping
