import { useState, type FormEvent } from 'react'
import type { Role, User } from '../shared/types'
import { ApiError, login, register } from './api'

type LoginPageProps = {
  onLoggedIn: (user: User) => void
}

export function LoginPage({ onLoggedIn }: LoginPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('max')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [role, setRole] = useState<Role>('employee')
  const [inviteCode, setInviteCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (mode === 'register' && password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    setBusy(true)
    setError(null)
    try {
      const user =
        mode === 'login'
          ? await login(username, password)
          : await register({ username, name, password, role, inviteCode })
      onLoggedIn(user)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not complete the request. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const isRegistering = mode === 'register'

  return (
    <main className="login-page">
      <section className="login-card">
        <p className="eyebrow">Expense reimbursements</p>
        <h1>{isRegistering ? 'Create account' : 'Sign in'}</h1>
        <p className="login-hint">
          {isRegistering
            ? 'Create an account to access the expenses app.'
            : 'Use your account to review expenses.'}
        </p>
        <form className="login-form" onSubmit={submit}>
          {isRegistering && (
            <label>
              Full name
              <input
                autoComplete="name"
                maxLength={80}
                name="name"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
          )}
          <label>
            Username
            <input
              autoComplete="username"
              name="username"
              minLength={isRegistering ? 3 : undefined}
              maxLength={isRegistering ? 32 : undefined}
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
          {isRegistering && (
            <label>
              Role
              <select
                value={role}
                onChange={(event) => {
                  const value = event.target.value
                  if (value === 'employee' || value === 'manager' || value === 'finance') {
                    setRole(value)
                  }
                }}
              >
                <option value="employee">Employee</option>
                <option value="manager">Manager (invite code required)</option>
                <option value="finance">Finance (invite code required)</option>
              </select>
            </label>
          )}
          {isRegistering && role !== 'employee' && (
            <label>
              Privileged role invite code
              <input
                autoComplete="off"
                name="inviteCode"
                required
                type="password"
                value={inviteCode}
                onChange={(event) => setInviteCode(event.target.value)}
              />
            </label>
          )}
          <label>
            Password
            <input
              autoComplete={isRegistering ? 'new-password' : 'current-password'}
              minLength={isRegistering ? 8 : undefined}
              maxLength={128}
              name="password"
              required
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {isRegistering && (
            <label>
              Confirm password
              <input
                autoComplete="new-password"
                minLength={8}
                name="confirmPassword"
                required
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="button button--primary" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : isRegistering ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <p className="auth-switch">
          {isRegistering ? 'Already have an account?' : 'New to the app?'}
          <button
            className="button-link"
            type="button"
            onClick={() => {
              setMode(isRegistering ? 'login' : 'register')
              setUsername(isRegistering ? 'max' : '')
              setPassword('')
              setConfirmPassword('')
              setInviteCode('')
              setError(null)
            }}
          >
            {isRegistering ? 'Sign in' : 'Create account'}
          </button>
        </p>
      </section>
    </main>
  )
}
