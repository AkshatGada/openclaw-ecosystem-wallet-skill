#!/usr/bin/env node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'

const SERVICE = 'openclaw.sequence-ecosystem'

/**
 * Abstract storage interface for credentials
 */
class CredentialStorage {
  async set(key, value) {
    throw new Error('Not implemented')
  }

  async get(key) {
    throw new Error('Not implemented')
  }

  async delete(key) {
    throw new Error('Not implemented')
  }
}

/**
 * Keychain-based storage (macOS only)
 */
class KeychainStorage extends CredentialStorage {
  constructor() {
    super()
    this.keytar = null
  }

  async _ensureKeytar() {
    if (!this.keytar) {
      try {
        // Dynamic import to handle missing keytar gracefully
        const keytarModule = await import('keytar')
        this.keytar = keytarModule.default || keytarModule
      } catch (err) {
        throw new Error(
          `Keychain storage requires 'keytar' package. Install with: npm install keytar\n` +
          `Or use file-based storage: export SEQ_ECO_STORAGE_BACKEND=file`
        )
      }
    }
  }

  async set(key, value) {
    await this._ensureKeytar()
    await this.keytar.setPassword(SERVICE, key, value)
  }

  async get(key) {
    await this._ensureKeytar()
    return await this.keytar.getPassword(SERVICE, key)
  }

  async delete(key) {
    await this._ensureKeytar()
    await this.keytar.deletePassword(SERVICE, key)
  }

  static async isAvailable() {
    try {
      await import('keytar')
      // Also check if we're on macOS
      return os.platform() === 'darwin'
    } catch {
      return false
    }
  }
}

/**
 * File-based storage (cross-platform, encrypted)
 */
class FileStorage extends CredentialStorage {
  constructor(filePath = null, encryptionKey = null) {
    super()

    // Default file path
    this.filePath = filePath ||
      process.env.SEQ_ECO_CREDENTIAL_FILE ||
      path.join(os.homedir(), '.openclaw', 'state', 'sequence-ecosystem', 'credentials.json')

    // Encryption key (auto-generate if not provided)
    this.encryptionKey = encryptionKey || this._getOrCreateEncryptionKey()
  }

  _getOrCreateEncryptionKey() {
    const keyFile = path.join(
      path.dirname(this.filePath),
      '.encryption-key'
    )

    // Try to read existing key
    if (fs.existsSync(keyFile)) {
      try {
        return fs.readFileSync(keyFile, 'utf8').trim()
      } catch (err) {
        console.warn(`Warning: Could not read encryption key from ${keyFile}`)
      }
    }

    // Generate new key
    const newKey = crypto.randomBytes(32).toString('hex')

    try {
      fs.mkdirSync(path.dirname(keyFile), { recursive: true, mode: 0o700 })
      fs.writeFileSync(keyFile, newKey, { mode: 0o600 })
    } catch (err) {
      console.warn(`Warning: Could not save encryption key to ${keyFile}. Using in-memory key.`)
    }

    return newKey
  }

  _encrypt(plaintext) {
    const iv = crypto.randomBytes(16)
    const cipher = crypto.createCipheriv(
      'aes-256-gcm',
      Buffer.from(this.encryptionKey, 'hex'),
      iv
    )

    let encrypted = cipher.update(plaintext, 'utf8', 'hex')
    encrypted += cipher.final('hex')

    const authTag = cipher.getAuthTag().toString('hex')

    return {
      iv: iv.toString('hex'),
      encrypted,
      authTag
    }
  }

  _decrypt(data) {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      Buffer.from(this.encryptionKey, 'hex'),
      Buffer.from(data.iv, 'hex')
    )

    decipher.setAuthTag(Buffer.from(data.authTag, 'hex'))

    let decrypted = decipher.update(data.encrypted, 'hex', 'utf8')
    decrypted += decipher.final('utf8')

    return decrypted
  }

  _loadStore() {
    if (!fs.existsSync(this.filePath)) {
      return {}
    }

    try {
      const raw = fs.readFileSync(this.filePath, 'utf8')
      const data = JSON.parse(raw)

      // Decrypt all values
      const store = {}
      for (const [key, encryptedData] of Object.entries(data)) {
        try {
          store[key] = this._decrypt(encryptedData)
        } catch (err) {
          console.warn(`Warning: Could not decrypt key '${key}': ${err.message}`)
        }
      }

      return store
    } catch (err) {
      console.warn(`Warning: Could not load credentials from ${this.filePath}: ${err.message}`)
      return {}
    }
  }

  _saveStore(store) {
    // Encrypt all values
    const encrypted = {}
    for (const [key, value] of Object.entries(store)) {
      encrypted[key] = this._encrypt(value)
    }

    const dir = path.dirname(this.filePath)
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
    fs.writeFileSync(this.filePath, JSON.stringify(encrypted, null, 2), { mode: 0o600 })
  }

  async set(key, value) {
    const store = this._loadStore()
    store[key] = value
    this._saveStore(store)
  }

  async get(key) {
    const store = this._loadStore()
    return store[key] || null
  }

  async delete(key) {
    const store = this._loadStore()
    delete store[key]
    this._saveStore(store)
  }

  static async isAvailable() {
    // File storage is always available
    return true
  }
}

/**
 * Factory function to create the appropriate storage backend
 */
export async function createStorage() {
  const backend = (process.env.SEQ_ECO_STORAGE_BACKEND || 'auto').toLowerCase()

  if (backend === 'keychain') {
    if (await KeychainStorage.isAvailable()) {
      return new KeychainStorage()
    } else {
      throw new Error(
        `Keychain storage requested but not available. ` +
        `Ensure you're on macOS and keytar is installed, or use: export SEQ_ECO_STORAGE_BACKEND=file`
      )
    }
  }

  if (backend === 'file') {
    return new FileStorage()
  }

  if (backend === 'auto') {
    // Prefer keychain on macOS, fall back to file
    if (await KeychainStorage.isAvailable()) {
      return new KeychainStorage()
    } else {
      console.log('Using file-based credential storage (keychain not available)')
      return new FileStorage()
    }
  }

  throw new Error(
    `Unknown storage backend: ${backend}. Valid options: keychain, file, auto`
  )
}

// For testing/debugging
export { KeychainStorage, FileStorage }
