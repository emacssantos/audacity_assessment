import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccountRepository } from './accounts'
import { createApp } from './app'
import { seededStore } from './store'

const repositories: AccountRepository[] = []
const temporaryDirectories: string[] = []

afterEach(() => {
  vi.unstubAllEnvs()
  for (const repository of repositories.splice(0)) repository.close()
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

function createTestApp(options: { databasePath?: string; seedDevelopmentManager?: boolean } = {}) {
  const accounts = new AccountRepository(options.databasePath ?? ':memory:')
  repositories.push(accounts)
  const app = createApp({
    store: seededStore(),
    accounts,
    sessionSecret: 'test-secret',
    corsOrigins: ['https://codespace-5173.app.github.dev'],
    privilegedRegistrationCode: 'test-invite',
    seedDevelopmentManager: options.seedDevelopmentManager ?? true
  })
  return { app, accounts }
}

describe('HTTP API', () => {
  it('authenticates the development manager and protects API routes with the session', async () => {
    const { app, accounts } = createTestApp()
    const client = request.agent(app)

    await client.get('/api/me').expect(401)
    await client
      .post('/api/login')
      .send({ username: 'max', password: 'wrong' })
      .expect(401)
    await client
      .post('/api/login')
      .send({ username: 'ada', password: '1234' })
      .expect(401)

    const login = await client
      .post('/api/login')
      .send({ username: 'max', password: '1234' })
      .expect(200)
    expect(login.body).toMatchObject({ id: 'max', role: 'manager' })
    expect(login.headers['set-cookie'][0]).toContain('HttpOnly')
    expect(accounts.find('max')?.passwordHash).not.toBe('1234')

    const page = await client.get('/api/expenses').expect(200)
    const submitted = page.body.items.find(
      (expense: { status: string }) => expense.status === 'submitted'
    )
    expect(submitted).toBeDefined()
    await client.post(`/api/expenses/${submitted.id}/approve`).expect(200)
    await client.post('/api/logout').expect(204)
    await client.get('/api/me').expect(401)
    await client.post('/api/logout').expect(401)
  })

  it('registers employees, automatically signs them in, and enforces employee permissions', async () => {
    const { app } = createTestApp()
    const client = request.agent(app)
    const registration = await client
      .post('/api/register')
      .send({
        username: 'jane_doe',
        name: 'Jane Doe',
        password: 'a-secure-password',
        role: 'employee'
      })
      .expect(201)

    expect(registration.body).toEqual({ id: 'jane_doe', name: 'Jane Doe', role: 'employee' })
    await client.get('/api/me').expect(200, registration.body)
    await client.get('/api/expenses').expect(200, { items: [], nextCursor: null })
    await client.post('/api/expenses/exp_2/approve').expect(403)
  })

  it('does not allow the development seed credential in production', async () => {
    const { app } = createTestApp()
    vi.stubEnv('NODE_ENV', 'production')
    await request(app)
      .post('/api/login')
      .send({ username: 'max', password: '1234' })
      .expect(401)
  })

  it('requires an invite code for manager and finance registration', async () => {
    const { app } = createTestApp()
    const client = request.agent(app)
    const base = {
      username: 'new_manager',
      name: 'New Manager',
      password: 'a-secure-password',
      role: 'manager'
    }

    await client.post('/api/register').send(base).expect(403)
    const registration = await client
      .post('/api/register')
      .send({ ...base, inviteCode: 'test-invite' })
      .expect(201)
    expect(registration.body.role).toBe('manager')
    await client.post('/api/expenses/exp_2/approve').expect(200)
  })

  it('persists registered accounts across app restarts', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'expense-accounts-'))
    temporaryDirectories.push(directory)
    const databasePath = join(directory, 'accounts.sqlite')
    const first = createTestApp({ databasePath })
    await request(first.app)
      .post('/api/register')
      .send({
        username: 'persistent_user',
        name: 'Persistent User',
        password: 'a-secure-password',
        role: 'employee'
      })
      .expect(201)
    first.accounts.close()
    repositories.splice(repositories.indexOf(first.accounts), 1)

    const second = createTestApp({ databasePath, seedDevelopmentManager: false })
    const login = await request.agent(second.app)
      .post('/api/login')
      .send({ username: 'persistent_user', password: 'a-secure-password' })
      .expect(200)
    expect(login.body).toMatchObject({ id: 'persistent_user', role: 'employee' })
  })

  it('migrates the previous SQLite account schema and marks its seeded manager', () => {
    const directory = mkdtempSync(join(tmpdir(), 'expense-account-migration-'))
    temporaryDirectories.push(directory)
    const databasePath = join(directory, 'accounts.sqlite')
    const oldDatabase = new DatabaseSync(databasePath)
    oldDatabase.exec(`
      CREATE TABLE accounts (
        id TEXT PRIMARY KEY COLLATE NOCASE,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO accounts (id, name, role, password_hash)
      VALUES ('max', 'Max Planck', 'manager', 'old-hash');
    `)
    oldDatabase.close()

    const accounts = new AccountRepository(databasePath)
    repositories.push(accounts)
    expect(accounts.find('max')?.isDevelopmentSeed).toBe(true)
  })

  it('serves endpoint documentation and an OpenAPI document', async () => {
    const { app } = createTestApp()
    const spec = await request(app).get('/openapi.json').expect(200)
    expect(spec.body.paths).toHaveProperty('/api/expenses/{id}/approve')
    expect(spec.body.paths).toHaveProperty('/api/login')
    expect(spec.body.paths).toHaveProperty('/api/register')
    const root = await request(app).get('/').expect(302)
    expect(root.headers.location).toBe('/docs/')
    await request(app).get('/docs/').expect(200)
  })

  it('allows credentialed CORS only for configured frontend origins', async () => {
    const { app } = createTestApp()
    const allowed = await request(app)
      .options('/api/me')
      .set('Origin', 'https://codespace-5173.app.github.dev')
      .set('Access-Control-Request-Method', 'GET')
      .expect(204)
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://codespace-5173.app.github.dev'
    )
    expect(allowed.headers['access-control-allow-credentials']).toBe('true')

    const denied = await request(app)
      .options('/api/me')
      .set('Origin', 'https://untrusted.example')
      .set('Access-Control-Request-Method', 'GET')
      .expect(401)
    expect(denied.headers['access-control-allow-origin']).toBeUndefined()
  })
})
