import { useEffect, useState } from 'react'
import type { User } from '../shared/types'
import { ApiError, getMe, logout } from './api'
import { ExpensesPage } from './ExpensesPage'
import { LoginPage } from './LoginPage'

type AuthState =
  | { status: 'checking' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; user: User }
  | { status: 'error'; message: string }

export function App() {
  const [auth, setAuth] = useState<AuthState>({ status: 'checking' })

  useEffect(() => {
    let active = true
    getMe()
      .then((user) => {
        if (active) setAuth({ status: 'signed-in', user })
      })
      .catch((error: unknown) => {
        if (!active) return
        if (error instanceof ApiError && error.status === 401) {
          setAuth({ status: 'signed-out' })
        } else {
          setAuth({ status: 'error', message: 'Could not connect to the API. Try reloading.' })
        }
      })
    return () => {
      active = false
    }
  }, [])

  if (auth.status === 'checking') return <p>Connecting to the API…</p>
  if (auth.status === 'signed-out') {
    return <LoginPage onLoggedIn={(user) => setAuth({ status: 'signed-in', user })} />
  }
  if (auth.status === 'error') {
    return (
      <main>
        <p role="alert">{auth.message}</p>
        <button type="button" onClick={() => window.location.reload()}>
          Retry
        </button>
      </main>
    )
  }

  const signOut = async () => {
    try {
      await logout()
      setAuth({ status: 'signed-out' })
    } catch {
      setAuth({ status: 'error', message: 'Could not sign out. Try reloading.' })
    }
  }

  return <ExpensesPage initialUser={auth.user} onLogout={signOut} />
}
