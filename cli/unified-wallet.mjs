#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const cmd = process.argv[2]

// Builder-CLI commands (Phase 1: Bootstrap)
const builderCommands = [
  'create-wallet', 'login', 'projects', 'apikeys',
  'wallet-info', 'indexer', 'transfer'
]

// Ecosystem commands (Phase 2: Setup + Phase 3: Operations)
const ecoCommands = [
  'create-request', 'ingest-session', 'wallets', 'address',
  'balances', 'send-native', 'send-token', 'send-erc20',
  'send-pol', 'wallet-remove', 'config-update'
]

// Trails commands
const trailsCommands = ['swap']

if (builderCommands.includes(cmd)) {
  // Route to builder-cli
  const builderBin = path.join(__dirname, '../builder-cli/dist/bin.js')
  try {
    execFileSync('node', [builderBin, ...process.argv.slice(2)], { stdio: 'inherit' })
  } catch (err) {
    process.exit(err.status || 1)
  }
} else if (ecoCommands.includes(cmd)) {
  // Route to seq-eco.mjs
  const seqEcoBin = path.join(__dirname, 'sequence-eco/seq-eco.mjs')
  try {
    execFileSync('node', [seqEcoBin, ...process.argv.slice(2)], { stdio: 'inherit' })
  } catch (err) {
    process.exit(err.status || 1)
  }
} else if (trailsCommands.includes(cmd)) {
  // Route to trails.mjs
  const trailsBin = path.join(__dirname, 'trails/trails.mjs')
  try {
    execFileSync('node', [trailsBin, ...process.argv.slice(2)], { stdio: 'inherit' })
  } catch (err) {
    process.exit(err.status || 1)
  }
} else {
  console.log(`
Usage: node unified-wallet.mjs <command> [options]

PHASE 1: Bootstrap (Builder-CLI)
  create-wallet              Generate EOA keypair
  login -k <key>             Authenticate with Sequence Builder
  projects create <name>     Create project and get access key
  wallet-info -a <key>       Show builder-cli smart wallet address

PHASE 2: Ecosystem Wallet Setup
  create-request --name <n>  Generate ecosystem wallet session link
  ingest-session --name <n>  Import session credentials
  address --name <n>         Show ecosystem wallet address (fund this!)

PHASE 3: Operations
  balances --name <n>        Check token balances
  send-token --name <n>      Transfer tokens by symbol
  swap --name <n>            Execute DEX swap

For detailed help: node unified-wallet.mjs <command> --help

Note: This is the ONLY entry point for agents. Direct CLI access to seq-eco.mjs,
trails.mjs, or builder-cli/dist/bin.js is not supported for agent workflows.
`)
  process.exit(cmd ? 1 : 0)
}
