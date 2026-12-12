import { useEffect, useState } from 'react'
import type { Expense, User } from '../shared/types'
import { ApiError, approveExpense, getMe, listExpenses, rejectExpense } from './api'
import { formatDate, formatMoney } from './format'

const STATUS_LABELS: Record<Expense['status'], string> = {
  submitted: 'Waiting for approval',
  approved: 'Approved',
  rejected: 'Rejected',
  reimbursed: 'Reimbursed'
}

type ExpensesPageProps = {
  initialUser?: User
  onLogout?: () => void
}

// The expenses the user can see, newest first, with "Load more" for the next page. Managers
// and finance approve or reject submitted ones from here.
export function ExpensesPage({ initialUser, onLogout }: ExpensesPageProps) {
  const [me, setMe] = useState<User | null>(null)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    const pageRequest = listExpenses(null)
    const userRequest = initialUser ? Promise.resolve(initialUser) : getMe()
    Promise.all([userRequest, pageRequest])
      .then(([user, page]) => {
        setMe(user)
        setExpenses(page.items)
        setNextCursor(page.nextCursor)
      })
      .catch(() => setError('The expenses could not be loaded. Reload the page.'))
  }, [])

  const loadMore = async () => {
    if (!nextCursor) return
    try {
      const page = await listExpenses(nextCursor)
      setExpenses((current) => [...current, ...page.items])
      setNextCursor(page.nextCursor)
    } catch {
      setError('More expenses could not be loaded. Try again.')
    }
  }

  // Shows the expense as the API answered
  const act = async (id: string, action: (id: string) => Promise<Expense>) => {
    setBusy(id)
    setError(null)
    try {
      const updated = await action(id)
      setExpenses((current) => current.map((expense) => (expense.id === id ? updated : expense)))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'That did not work. Try again.')
    } finally {
      setBusy(null)
    }
  }

  if (!me) return <p>{error ?? 'Loading…'}</p>
  const decides = me.role !== 'employee'

  return (
    <main className="expenses-page">
      <header className="page-header">
        <h1>Expenses</h1>
        {onLogout && (
          <button className="button button--quiet" type="button" onClick={() => void onLogout()}>
            Sign out
          </button>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      <div className="table-scroll">
        <table className="expense-table">
          <thead>
            <tr>
              <th>Submitted</th>
              <th>Who</th>
              <th>What</th>
              <th>Amount</th>
              <th>Status</th>
              {decides && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {expenses.map((expense) => (
              <tr key={expense.id}>
                <td>{formatDate(expense.submittedAt)}</td>
                <td>{expense.ownerName}</td>
                <td>{expense.description}</td>
                <td>{formatMoney(expense.amountCents, expense.currency)}</td>
                <td className={`status status--${expense.status}`}>
                  {STATUS_LABELS[expense.status]}
                </td>
                {decides && (
                  <td>
                    <div className="expense-actions">
                      {expense.status === 'submitted' && expense.ownerId !== me.id && (
                        <>
                          <button
                            className="button button--small button--approve"
                            type="button"
                            aria-label={`Approve ${expense.description}`}
                            disabled={busy === expense.id}
                            onClick={() => act(expense.id, approveExpense)}
                          >
                            Approve
                          </button>
                          <button
                            className="button button--small button--reject"
                            type="button"
                            aria-label={`Reject ${expense.description}`}
                            disabled={busy === expense.id}
                            onClick={() => act(expense.id, rejectExpense)}
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {nextCursor && (
        <button className="button button--primary load-more" type="button" onClick={loadMore}>
          Load more
        </button>
      )}
    </main>
  )
}
