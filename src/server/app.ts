import { randomBytes, timingSafeEqual } from 'node:crypto'
import cors from 'cors'
import express from 'express'
import session from 'express-session'
import swaggerUi from 'swagger-ui-express'
import type { Role, User } from '../shared/types'
import { AccountRepository } from './accounts'
import { requireAuthentication } from './auth'
import { createHandler } from './handlers'
import { openApiDocument } from './openapi'
import { hashPassword, hashPasswordSync, verifyPassword } from './passwords'
import { seededStore, type Store } from './store'

const DEFAULT_CORS_ORIGINS = ['http://localhost:5173']

type AppOptions = {
  store?: Store
  accounts?: AccountRepository
  databasePath?: string
  sessionSecret?: string
  corsOrigins?: string[]
  privilegedRegistrationCode?: string
  seedDevelopmentManager?: boolean
}

export function createApp(options: AppOptions = {}) {
  const store = options.store ?? seededStore()
  const accounts =
    options.accounts ??
    new AccountRepository(options.databasePath ?? process.env.USER_DATABASE_PATH ?? './data/users.sqlite')
  const seedDevelopmentManager =
    options.seedDevelopmentManager ?? process.env.NODE_ENV !== 'production'

  for (const account of accounts.all()) store.addUser(account.user)
  if (!accounts.find('max') && seedDevelopmentManager) {
    const manager = store.users.get('max')
    if (!manager || manager.role !== 'manager') {
      throw new Error('The development manager must exist in the seeded store')
    }
    accounts.insert({ user: manager, passwordHash: hashPasswordSync('1234') }, true)
  }

  const sessionSecret = options.sessionSecret ?? process.env.SESSION_SECRET
  if (process.env.NODE_ENV === 'production' && !sessionSecret) {
    throw new Error('SESSION_SECRET must be set in production')
  }

  const app = express()
  const allowedOrigins = new Set([
    ...DEFAULT_CORS_ORIGINS,
    ...(options.corsOrigins ?? process.env.CORS_ALLOWED_ORIGINS?.split(',') ?? [])
      .map((origin) => origin.trim())
      .filter(Boolean)
  ])
  const handleApi = createHandler(store)

  app.disable('x-powered-by')
  app.use(
    cors({
      origin(origin, callback) {
        callback(null, origin && allowedOrigins.has(origin) ? origin : false)
      },
      credentials: true,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type']
    })
  )
  app.use(express.json({ limit: '16kb' }))
  app.use(
    session({
      name: 'expense.sid',
      secret: sessionSecret ?? randomBytes(32).toString('hex'),
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 8 * 60 * 60 * 1000
      }
    })
  )

  app.post('/api/login', async (request, response, next) => {
    const body: unknown = request.body
    if (
      !body ||
      typeof body !== 'object' ||
      !('username' in body) ||
      !('password' in body) ||
      typeof body.username !== 'string' ||
      typeof body.password !== 'string'
    ) {
      response.status(400).json({ error: 'Username and password are required' })
      return
    }

    const account = accounts.find(body.username.trim().toLowerCase())
    const disabledDevelopmentSeed =
      process.env.NODE_ENV === 'production' && account?.isDevelopmentSeed
    if (
      !account ||
      disabledDevelopmentSeed ||
      !(await verifyPassword(body.password, account.passwordHash))
    ) {
      response.status(401).json({ error: 'Invalid username or password' })
      return
    }

    try {
      await establishSession(request, account.user)
      response.json(account.user)
    } catch (error) {
      next(error)
    }
  })

  app.post('/api/register', async (request, response, next) => {
    const body: unknown = request.body
    if (!isRecord(body)) {
      response.status(400).json({ error: 'Registration details are required' })
      return
    }

    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : ''
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    const role = body.role
    const inviteCode = typeof body.inviteCode === 'string' ? body.inviteCode : ''

    if (!/^[a-z0-9][a-z0-9_-]{2,31}$/.test(username)) {
      response.status(400).json({ error: 'Username must be 3-32 letters, numbers, "_" or "-"' })
      return
    }
    if (!name || name.length > 80) {
      response.status(400).json({ error: 'Name must be between 1 and 80 characters' })
      return
    }
    if (password.length < 8 || password.length > 128) {
      response.status(400).json({ error: 'Password must be between 8 and 128 characters' })
      return
    }
    if (!isRole(role)) {
      response.status(400).json({ error: 'Choose a valid account role' })
      return
    }
    if (
      role !== 'employee' &&
      !matchesInviteCode(
        inviteCode,
        options.privilegedRegistrationCode ?? process.env.PRIVILEGED_REGISTRATION_CODE ?? ''
      )
    ) {
      response.status(403).json({ error: 'A valid invite code is required for this role' })
      return
    }

    if (store.users.has(username) || accounts.find(username)) {
      response.status(409).json({ error: 'That username is already registered' })
      return
    }

    const user: User = { id: username, name, role }
    const accountCreated = accounts.insert({ user, passwordHash: await hashPassword(password) })
    if (!accountCreated) {
      response.status(409).json({ error: 'That username is already registered' })
      return
    }
    store.addUser(user)

    try {
      await establishSession(request, user)
      response.status(201).json(user)
    } catch (error) {
      next(error)
    }
  })

  app.get('/', (_request, response) => response.redirect('/docs/'))
  app.get('/openapi.json', (_request, response) => response.json(openApiDocument))
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument))
  app.use('/api', requireAuthentication(store))
  app.post('/api/logout', (request, response, next) => {
    request.session.destroy((error) => {
      if (error) {
        next(error)
        return
      }
      response.clearCookie('expense.sid', { path: '/' }).status(204).end()
    })
  })
  app.use('/api', (request, response, next) => {
    try {
      const result = handleApi({
        method: request.method,
        url: request.originalUrl,
        userId: request.session.userId,
        body: request.body
      })
      response.status(result.status).json(result.body)
    } catch (error) {
      next(error)
    }
  })

  app.use(
    (
      error: Error & { status?: number },
      _request: express.Request,
      response: express.Response,
      next: express.NextFunction
    ) => {
      if (response.headersSent) {
        next(error)
        return
      }
      if (error.status === 400) {
        response.status(400).json({ error: 'Invalid request body' })
        return
      }
      console.error(error)
      response.status(500).json({ error: 'Internal server error' })
    }
  )

  return app
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isRole(value: unknown): value is Role {
  return value === 'employee' || value === 'manager' || value === 'finance'
}

function matchesInviteCode(provided: string, expected: string) {
  if (!provided || !expected) return false
  const providedBytes = Buffer.from(provided)
  const expectedBytes = Buffer.from(expected)
  return (
    providedBytes.length === expectedBytes.length && timingSafeEqual(providedBytes, expectedBytes)
  )
}

async function establishSession(
  request: express.Request,
  user: User
) {
  await new Promise<void>((resolve, reject) => {
    request.session.regenerate((error) => (error ? reject(error) : resolve()))
  })
  request.session.userId = user.id
  await new Promise<void>((resolve, reject) => {
    request.session.save((error) => (error ? reject(error) : resolve()))
  })
}
