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
})
