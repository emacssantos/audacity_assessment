import { randomBytes } from 'node:crypto'
import cors from 'cors'
import express from 'express'
import session from 'express-session'
import swaggerUi from 'swagger-ui-express'
import { createHandler } from './handlers'
import { openApiDocument } from './openapi'
import { seededStore, type Store } from './store'

declare module 'express-session' {
  interface SessionData {
    userId?: string
  }
}

const DEFAULT_CORS_ORIGINS = ['http://localhost:5173']

type AppOptions = {
  store?: Store
  sessionSecret?: string
  corsOrigins?: string[]
}

export function createApp(options: AppOptions = {}) {
  const store = options.store ?? seededStore()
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
      secret: options.sessionSecret ?? process.env.SESSION_SECRET ?? randomBytes(32).toString('hex'),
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

    const user = store.users.get(body.username)
    if (body.username !== 'max' || body.password !== '1234' || user?.role !== 'manager') {
      response.status(401).json({ error: 'Invalid username or password' })
      return
    }

    try {
      await new Promise<void>((resolve, reject) => {
        request.session.regenerate((error) => (error ? reject(error) : resolve()))
      })
      request.session.userId = user.id
      await new Promise<void>((resolve, reject) => {
        request.session.save((error) => (error ? reject(error) : resolve()))
      })
      response.json(user)
    } catch (error) {
      next(error)
    }
  })

  app.post('/api/logout', (request, response, next) => {
    request.session.destroy((error) => {
      if (error) {
        next(error)
        return
      }
      response.clearCookie('expense.sid', { path: '/' }).status(204).end()
    })
  })

  app.get('/', (_request, response) => response.redirect('/docs/'))
  app.get('/openapi.json', (_request, response) => response.json(openApiDocument))
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument))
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
