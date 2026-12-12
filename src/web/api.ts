import type { Expense, Page, Role, User } from '../shared/types'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, credentials: 'include' })
  const text = await response.text()
  let body: unknown
  if (text) {
    try {
      body = JSON.parse(text)
    } catch {
      if (response.ok) throw new Error('The API returned an invalid response')
    }
  }
  if (!response.ok) {
    const message =
      body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
        ? body.error
        : 'Something went wrong'
    throw new ApiError(response.status, message)
  }
  return body as T
}

export const getMe = () => call<User>('/api/me')

export const login = (username: string, password: string) =>
  call<User>('/api/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password })
  })

export const register = (input: {
  username: string
  name: string
  password: string
  role: Role
  inviteCode?: string
}) =>
  call<User>('/api/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input)
  })

export const logout = () => call<void>('/api/logout', { method: 'POST' })

export const listExpenses = (cursor: string | null) =>
  call<Page<Expense>>(`/api/expenses${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`)

export const approveExpense = (id: string) =>
  call<Expense>(`/api/expenses/${encodeURIComponent(id)}/approve`, { method: 'POST' })

export const rejectExpense = (id: string) =>
  call<Expense>(`/api/expenses/${encodeURIComponent(id)}/reject`, { method: 'POST' })
