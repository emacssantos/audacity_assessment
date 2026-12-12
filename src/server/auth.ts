import type { RequestHandler } from 'express'
import type { User } from '../shared/types'
import type { Store } from './store'

declare module 'express-session' {
  interface SessionData {
    userId?: string
  }
}

export function requireAuthentication(store: Store): RequestHandler {
  return (request, response, next) => {
    const user: User | undefined = request.session.userId
      ? store.users.get(request.session.userId)
      : undefined
    if (!user) {
      response.status(401).json({ error: 'Sign in first' })
      return
    }
    next()
  }
}
