import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LoginPage } from './LoginPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LoginPage', () => {
  it('sends the entered mock credentials to the API', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({ id: 'max', name: 'Max Planck', role: 'manager' }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    )
    vi.stubGlobal('fetch', fetchMock)
    const onLoggedIn = vi.fn()

    render(<LoginPage onLoggedIn={onLoggedIn} />)
    await userEvent.type(screen.getByLabelText('Password'), '1234')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/login',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify({ username: 'max', password: '1234' })
      })
    )
    expect(onLoggedIn).toHaveBeenCalledWith({ id: 'max', name: 'Max Planck', role: 'manager' })
  })

  it('registers an employee and signs the new account in', async () => {
    const user = { id: 'jane_doe', name: 'Jane Doe', role: 'employee' }
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify(user), {
        status: 201,
        headers: { 'content-type': 'application/json' }
      })
    )
    vi.stubGlobal('fetch', fetchMock)
    const onLoggedIn = vi.fn()

    render(<LoginPage onLoggedIn={onLoggedIn} />)
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await userEvent.type(screen.getByLabelText('Full name'), 'Jane Doe')
    await userEvent.clear(screen.getByLabelText('Username'))
    await userEvent.type(screen.getByLabelText('Username'), 'jane_doe')
    await userEvent.type(screen.getByLabelText('Password'), 'a-secure-password')
    await userEvent.type(screen.getByLabelText('Confirm password'), 'a-secure-password')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/register',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify({
          username: 'jane_doe',
          name: 'Jane Doe',
          password: 'a-secure-password',
          role: 'employee',
          inviteCode: ''
        })
      })
    )
    expect(onLoggedIn).toHaveBeenCalledWith(user)
  })
})
