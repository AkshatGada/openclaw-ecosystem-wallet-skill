# Sequence Ecosystem Wallet Skill - Implementation Summary

## Overview
Headless blockchain wallet CLI for Polygon with session-based authentication. Optimized for AI agents and headless environments.

## Recent Optimizations (Agent Experience)

### 1. Cross-Platform Storage Backend
**Problem**: Hard dependency on macOS Keychain blocked Linux/cloud agents.

**Solution**: Hybrid storage system with auto-detection:
- **macOS**: Uses Keychain via keytar (hardware security)
- **Linux/Docker/CI**: Uses AES-256-GCM encrypted file storage
- **Location**: `~/.openclaw/state/sequence-ecosystem/credentials.json`
- **Control**: `SEQ_ECO_STORAGE_BACKEND=auto|keychain|file`

**Implementation**: [cli/sequence-eco/storage-backend.mjs](cli/sequence-eco/storage-backend.mjs)

### 2. Optional --rid (Context-Loss Recovery)
**Problem**: Agents losing `--rid` value between `create-request` and `ingest-session` commands.

**Solution**: Auto-detection by wallet name:
```bash
# Old way (rid required)
node seq-eco.mjs ingest-session --name my-wallet --rid abc123 --ciphertext '<blob>'

# New way (rid optional)
node seq-eco.mjs ingest-session --name my-wallet --ciphertext '<blob>'
# Auto-detects rid by searching requests/ directory for matching wallet name
```

**Security**: Wallet-name scoping prevents cross-wallet credential errors.

### 3. File-Based Ciphertext Input
**Problem**: Large encrypted blobs exceed shell argument limits.

**Solution**: `@filename` syntax:
```bash
# Direct string (existing)
node seq-eco.mjs ingest-session --name my-wallet --ciphertext 'eyJjaXB...'

# Read from file (new)
echo '<5000-char-blob>' > /tmp/session.txt
node seq-eco.mjs ingest-session --name my-wallet --ciphertext @/tmp/session.txt
```

### 4. Enhanced Ingestion Output
**Problem**: No immediate verification of success.

**Solution**: Returns wallet address and chain info:
```json
{
  "ok": true,
  "walletName": "my-wallet",
  "walletAddress": "0xba2e...",
  "chainId": 137,
  "chain": "polygon",
  "message": "Session ingested successfully. Use \"balances\" command to check funds."
}
```

## Architecture Comparison: seq-eco vs builder-cli

| Feature | seq-eco.mjs | builder-cli |
|---------|-------------|-------------|
| **Auth Method** | Session-based (Ecosystem Wallet v3) | Private key EOA + JWT |
| **Credential Storage** | Keychain/File hybrid | File only (with passphrase) |
| **Primary Chain** | Polygon (137) | Multi-chain (Ethereum default) |
| **Gas Payment** | ERC20 fees (via Sequence smart wallet) | Native token fees (EOA) |
| **Token Resolution** | 0xsequence/token-directory (cached) | Direct contract address |
| **DEX Swaps** | Yes (Trails integration) | No |
| **Language** | JavaScript (ESM) | TypeScript |

## Critical Issue Identified: Indexer Endpoint

### The Problem
**Location**: [cli/sequence-eco/seq-eco.mjs:211](cli/sequence-eco/seq-eco.mjs#L211)

```javascript
function indexerUrl() {
  return process.env.SEQUENCE_INDEXER_URL ||
    'https://indexer.sequence.app/rpc/Indexer/GetTokenBalancesSummary'
}
```

**Issues**:
1. Uses **global endpoint** for all chains
2. Hard-coded to `GetTokenBalancesSummary` RPC method
3. Causes **404 (WebrpcBadRoute)** and **400 (InvalidArgument)** errors on Polygon
4. Agent feedback: "Endpoint exists but rejects Polygon-specific payloads"

**Current Workaround** (lines 732-742):
```javascript
const res = await fetch(indexerUrl(), {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Access-Key': idxKey
  },
  body: JSON.stringify({
    // NOTE: omit chainID so the indexer returns results for all supported chains.
    omitMetadata: false,
    filter: { contractStatus: 'VERIFIED', accountAddresses: [walletAddress] }
  })
})
```
- Requests data for **all chains** then filters client-side
- Inefficient and fragile

### Builder-CLI's Solution
**Location**: [builder-cli/src/commands/indexer.ts:10-16](builder-cli/src/commands/indexer.ts#L10-L16)

```typescript
function getIndexerUrl(chainId: number): string {
  const network = networks[chainId as ChainId]
  if (!network) {
    throw new Error(`Unsupported chain ID: ${chainId}`)
  }
  return `https://${network.name}-indexer.sequence.app`
}

// Usage (lines 45-55)
const indexerUrl = getIndexerUrl(chainId)
const indexer = new SequenceIndexer(indexerUrl, accessKey)

const response = await indexer.getTokenBalances({
  accountAddress: address,
  includeMetadata: includeMetadata || false,
})
```

**Why This Works**:
1. **Chain-specific base URLs**:
   - Polygon: `https://polygon-indexer.sequence.app`
   - Ethereum: `https://mainnet-indexer.sequence.app`
   - Base: `https://base-indexer.sequence.app`

2. **SDK-based abstraction**: Uses `@0xsequence/indexer` package
   - Handles RPC method selection automatically
   - Uses `getTokenBalances()` instead of raw `GetTokenBalancesSummary`
   - Adapts payload format per chain

3. **Network metadata**: Uses `@0xsequence/network` for chain info
   - Chain name lookup
   - Native token decimals/symbol
   - Supported chain validation

### Recommended Fix for seq-eco.mjs

**Phase 1: Add Dependencies**
```bash
cd cli/sequence-eco
npm install @0xsequence/indexer @0xsequence/network
```

**Phase 2: Replace indexerUrl() Function**
```javascript
import { SequenceIndexer } from '@0xsequence/indexer'
import { networks, ChainId } from '@0xsequence/network'

function getIndexerUrl(chainId) {
  const network = networks[chainId]
  if (!network) {
    throw new Error(`Unsupported chain ID: ${chainId}`)
  }
  return `https://${network.name}-indexer.sequence.app`
}
```

**Phase 3: Refactor balances Command** (lines 721-787)
```javascript
if (cmd === 'balances') {
  const walletAddress = await storage.get(`wallet:${name}`)
  if (!walletAddress) throw new Error(`Missing wallet address: wallet:${name}`)

  const idxKey = process.env.SEQUENCE_INDEXER_ACCESS_KEY
  if (!idxKey) throw new Error('Missing SEQUENCE_INDEXER_ACCESS_KEY env var')

  const chainArg = getArg(args, '--chain')
  const storedChain = await storage.get(`chain:${name}`)
  const net = resolveNetworkFromChain(chainArg || storedChain || 'polygon')

  // NEW: Use chain-specific indexer
  const indexerUrl = getIndexerUrl(net.chainId)
  const indexer = new SequenceIndexer(indexerUrl, idxKey)

  // NEW: Use SDK method
  const response = await indexer.getTokenBalances({
    accountAddress: walletAddress,
    includeMetadata: true,
  })

  // Transform response to existing format
  const nativeDecimals = net?.nativeCurrency?.decimals ?? 18
  const native = []  // Native balance handling (SDK may separate this)
  const erc20 = (response.balances || []).map((b) => ({
    type: 'erc20',
    symbol: b.contractInfo?.symbol || 'ERC20',
    contractAddress: b.contractAddress,
    balance: formatUnits(b.balance || '0', b.contractInfo?.decimals ?? 0)
  }))

  console.log(
    JSON.stringify(
      { ok: true, walletName: name, walletAddress, chainId: net.chainId, chain: net.name, balances: [...native, ...erc20] },
      null,
      2
    )
  )
  return
}
```

**Impact**:
- ✅ Fixes 404/400 errors on Polygon
- ✅ Chain-specific optimization (no multi-chain filtering)
- ✅ Future-proof (SDK handles API changes)
- ✅ Consistent with builder-cli patterns

## Testing Recommendations

### 1. Storage Backend Tests
```bash
# Test file-based storage (Linux/Docker)
export SEQ_ECO_STORAGE_BACKEND=file
node cli/sequence-eco/seq-eco.mjs create-request --name test-file
# Verify: ~/.openclaw/state/sequence-ecosystem/credentials.json exists
# Verify: File permissions are 0600

# Test keychain storage (macOS only)
export SEQ_ECO_STORAGE_BACKEND=keychain
node cli/sequence-eco/seq-eco.mjs create-request --name test-keychain
# Verify: No file created
# Verify: Keychain entry exists (Keychain Access.app → openclaw.sequence-ecosystem)

# Test auto-detection
unset SEQ_ECO_STORAGE_BACKEND
node cli/sequence-eco/seq-eco.mjs create-request --name test-auto
# Expected: Uses keychain on macOS, file elsewhere
```

### 2. Optional --rid Tests
```bash
# Create request
node cli/sequence-eco/seq-eco.mjs create-request --name test-rid
# Output: { ok, rid, url }

# (Simulate context loss - don't save rid)

# Ingest without --rid (should auto-detect)
node cli/sequence-eco/seq-eco.mjs ingest-session --name test-rid --ciphertext '<blob>'
# Expected: Success with "Found matching request: rid=..." message

# Test mismatched wallet name (should fail)
node cli/sequence-eco/seq-eco.mjs ingest-session --name wrong-name --ciphertext '<blob>'
# Expected: Error - "No matching request found for wallet name: wrong-name"
```

### 3. File-Based Ciphertext Tests
```bash
# Generate large blob (5000+ chars)
node cli/sequence-eco/seq-eco.mjs create-request --name test-large
# (Complete browser auth, get ciphertext)

# Test direct string (baseline)
node cli/sequence-eco/seq-eco.mjs ingest-session --name test-large --ciphertext '<blob>'

# Test file input
echo '<same-blob>' > /tmp/large-session.txt
node cli/sequence-eco/seq-eco.mjs ingest-session --name test-large --ciphertext @/tmp/large-session.txt
# Expected: Identical success output

# Test nonexistent file
node cli/sequence-eco/seq-eco.mjs ingest-session --name test-large --ciphertext @/nonexistent.txt
# Expected: Error - "Failed to read ciphertext from file '/nonexistent.txt'"
```

### 4. Enhanced Output Tests
```bash
# Verify ingestion returns address
node cli/sequence-eco/seq-eco.mjs ingest-session --name test-output --ciphertext '<blob>' | jq .
# Expected JSON:
# {
#   "ok": true,
#   "walletName": "test-output",
#   "walletAddress": "0x...",
#   "chainId": 137,
#   "chain": "polygon",
#   "message": "Session ingested successfully..."
# }

# Verify address command still works
node cli/sequence-eco/seq-eco.mjs address --name test-output
# Expected: Same address as ingestion output
```

### 5. Indexer Fix Tests (After SDK Migration)
```bash
# Set up wallet with funds
export SEQUENCE_INDEXER_ACCESS_KEY=<your-key>
node cli/sequence-eco/seq-eco.mjs create-request --name test-indexer
# (Fund wallet via Trails link)

# Test balances on Polygon
node cli/sequence-eco/seq-eco.mjs balances --name test-indexer --chain polygon
# Expected: Success with balance list (no 404/400 errors)

# Test other chains
node cli/sequence-eco/seq-eco.mjs balances --name test-indexer --chain base
node cli/sequence-eco/seq-eco.mjs balances --name test-indexer --chain arbitrum
# Expected: Chain-specific results

# Test unsupported chain
node cli/sequence-eco/seq-eco.mjs balances --name test-indexer --chain 99999
# Expected: Error - "Unsupported chain ID: 99999"
```

### 6. End-to-End Agent Flow
```bash
# Simulate agent workflow (no human intervention after setup)
export SEQ_ECO_STORAGE_BACKEND=file
export SEQUENCE_INDEXER_ACCESS_KEY=<key>

# 1. Create request
RESULT=$(node cli/sequence-eco/seq-eco.mjs create-request --name agent-test)
URL=$(echo $RESULT | jq -r .url)

# 2. (Manual: Open URL, approve, copy ciphertext)

# 3. Ingest (no --rid)
echo '<ciphertext>' > /tmp/agent-session.txt
node cli/sequence-eco/seq-eco.mjs ingest-session --name agent-test --ciphertext @/tmp/agent-session.txt

# 4. Check balances
node cli/sequence-eco/seq-eco.mjs balances --name agent-test

# 5. Send transaction (dry-run)
node cli/sequence-eco/seq-eco.mjs send-token --name agent-test --symbol USDC --to 0x... --amount 1

# 6. Send transaction (broadcast)
node cli/sequence-eco/seq-eco.mjs send-token --name agent-test --symbol USDC --to 0x... --amount 1 --broadcast

# 7. Verify transaction
# Expected: { ok, txHash, explorerUrl }
```

### 7. Security Tests
```bash
# Test wallet-name scoping
node cli/sequence-eco/seq-eco.mjs create-request --name wallet-a
node cli/sequence-eco/seq-eco.mjs create-request --name wallet-b

# (Get ciphertext-a and ciphertext-b from browser)

# Attempt cross-wallet ingestion
node cli/sequence-eco/seq-eco.mjs ingest-session --name wallet-a --ciphertext '<ciphertext-b>'
# Expected: Decryption failure (sealed-box only works with correct keypair)

# Test encrypted file permissions
export SEQ_ECO_STORAGE_BACKEND=file
node cli/sequence-eco/seq-eco.mjs create-request --name perm-test
ls -la ~/.openclaw/state/sequence-ecosystem/
# Expected: credentials.json has mode 0600 (owner read/write only)
```

## Dependencies

### seq-eco.mjs Current Dependencies
```json
{
  "@0xsequence/api": "3.0.0-beta.12",
  "@0xsequence/abi": "3.0.0-beta.12",
  "@0xsequence/builder": "3.0.0-beta.12",
  "@0xsequence/dapp-client": "3.0.0-beta.12",
  "@0xsequence/relayer": "3.0.0-beta.12",
  "@0xsequence/wallet-core": "3.0.0-beta.12",
  "@0xsequence/wallet-primitives": "3.0.0-beta.12",
  "@0xsequence/wallet-wdk": "3.0.0-beta.12",
  "keytar": "^7.9.0",
  "tweetnacl": "^1.0.3",
  "tweetnacl-sealedbox-js": "^1.2.0"
}
```

### Missing for Indexer Fix
```bash
npm install @0xsequence/indexer @0xsequence/network
```

### builder-cli Dependencies (Reference)
```json
{
  "0xsequence": "2.3.39",
  "@0xsequence/auth": "2.3.39",
  "@0xsequence/indexer": "2.3.39",
  "@0xsequence/network": "2.3.39",
  "@0xsequence/relayer": "2.3.39",
  "ethers": "^6.13.0"
}
```

**Version Note**: builder-cli uses stable `2.3.39`, seq-eco uses beta `3.0.0-beta.12`. Check compatibility before adding indexer SDK.

## Environment Variables Reference

### Core (Required)
- `SEQUENCE_PROJECT_ACCESS_KEY` - All transactions
- `SEQUENCE_DAPP_ORIGIN` - All transactions (must match connector URL)
- `SEQUENCE_ECOSYSTEM_CONNECTOR_URL` - create-request only
- `SEQUENCE_INDEXER_ACCESS_KEY` - balances only

### Storage (Optional)
- `SEQ_ECO_STORAGE_BACKEND` - auto|keychain|file (default: auto)
- `SEQ_ECO_CREDENTIAL_FILE` - File path (default: ~/.openclaw/state/sequence-ecosystem/credentials.json)

### Swaps (Trails)
- `TRAILS_API_KEY` - Defaults to SEQUENCE_PROJECT_ACCESS_KEY
- `SEQUENCE_ECOSYSTEM_WALLET_URL` - Default: https://acme-wallet.ecosystem-demo.xyz

### Debug
- `SEQ_ECO_DEBUG_FETCH=true` - Log HTTP requests
- `SEQ_ECO_FEEOPTIONS_WORKAROUND=true` - Enable fee fallback (default: true)

## Files Modified in Optimization

1. **cli/sequence-eco/storage-backend.mjs** (NEW - 245 lines)
   - Abstract storage interface
   - KeychainStorage class (macOS)
   - FileStorage class (cross-platform)
   - AES-256-GCM encryption
   - Auto-detection factory

2. **cli/sequence-eco/seq-eco.mjs** (~80 lines changed)
   - Replaced all keytar imports with storage abstraction
   - Optional --rid with auto-detection (lines 640-665)
   - @filename syntax for ciphertext (line 641)
   - Enhanced ingestion output (line 647)

3. **cli/trails/trails.mjs** (~15 lines changed)
   - Storage abstraction integration

4. **cli/sequence-eco/dapp-client-cli-bridge.mjs** (~10 lines changed)
   - Storage abstraction integration

5. **skills/sequence-ecosystem-wallet/SKILL.md** (reduced 380 → 180 lines)
   - Context-efficient formatting
   - Removed redundant sections
   - Enhanced front-matter description

## Git History

```
00cc950 context-effecient skill.md file
e0c3fc5 CLI: try direct relayer feeOptions(wallet) before forced fee option
425c418 CLI: workaround relayer FeeOptions 400 by forcing fee option
3257b04 Restore dapp-client-cli-bridge helper
98983c4 Generic token limits + symbol-based sends (token-directory)
```

## Next Steps

1. **Add indexer SDK dependencies**
   ```bash
   cd cli/sequence-eco
   npm install @0xsequence/indexer @0xsequence/network
   ```

2. **Implement chain-specific indexer URL**
   - Replace `indexerUrl()` function
   - Use `@0xsequence/network` for chain metadata

3. **Refactor balances command**
   - Replace fetch-based implementation
   - Use `SequenceIndexer` SDK class
   - Test on Polygon, Base, Arbitrum

4. **Run comprehensive test suite** (see Testing Recommendations above)

5. **Update documentation** if SDK changes CLI behavior

6. **Consider builder-cli patterns for future features**
   - JSON output mode (--json flag)
   - Exit codes for error handling
   - TypeScript migration (long-term)

## References

- Builder-CLI repo: https://github.com/0xsequence/builder-cli
- Sequence Indexer docs: https://docs.sequence.xyz/api/indexer/overview
- Token Directory: https://github.com/0xsequence/token-directory
- Ecosystem Wallet v3: https://docs.sequence.xyz/solutions/wallets/ecosystem-wallet
