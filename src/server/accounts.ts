import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { User } from '../shared/types'

export type Account = {
  user: User
  passwordHash: string
  isDevelopmentSeed: boolean
}

type AccountRow = {
  id: string
  name: string
  role: User['role']
  password_hash: string
  development_seed: number
}

export class AccountRepository {
  private readonly database: DatabaseSync

  constructor(databasePath: string) {
    const resolvedPath = databasePath === ':memory:' ? databasePath : resolve(databasePath)
    if (resolvedPath !== ':memory:') mkdirSync(dirname(resolvedPath), { recursive: true })
    this.database = new DatabaseSync(resolvedPath)
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY COLLATE NOCASE,
        name TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('employee', 'manager', 'finance')),
        password_hash TEXT NOT NULL,
        development_seed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `)
    const columns = this.database.prepare('PRAGMA table_info(accounts)').all() as { name: string }[]
    if (!columns.some((column) => column.name === 'development_seed')) {
      this.database.exec(
        'ALTER TABLE accounts ADD COLUMN development_seed INTEGER NOT NULL DEFAULT 0'
      )
      this.database
        .prepare("UPDATE accounts SET development_seed = 1 WHERE id = 'max' AND role = 'manager'")
        .run()
    }
  }

  find(username: string): Account | undefined {
    const row = this.database
      .prepare('SELECT id, name, role, password_hash, development_seed FROM accounts WHERE id = ?')
      .get(username) as AccountRow | undefined
    return row ? this.toAccount(row) : undefined
  }

  all(): Account[] {
    const rows = this.database
      .prepare('SELECT id, name, role, password_hash, development_seed FROM accounts ORDER BY id')
      .all() as AccountRow[]
    return rows.map((row) => this.toAccount(row))
  }

  insert(account: Omit<Account, 'isDevelopmentSeed'>, isDevelopmentSeed = false): boolean {
    const result = this.database
      .prepare(
        'INSERT OR IGNORE INTO accounts (id, name, role, password_hash, development_seed) VALUES (?, ?, ?, ?, ?)'
      )
      .run(
        account.user.id,
        account.user.name,
        account.user.role,
        account.passwordHash,
        isDevelopmentSeed ? 1 : 0
      )
    return result.changes === 1
  }

  close() {
    this.database.close()
  }

  private toAccount(row: AccountRow): Account {
    return {
      user: { id: row.id, name: row.name, role: row.role },
      passwordHash: row.password_hash,
      isDevelopmentSeed: row.development_seed === 1
    }
  }
}
