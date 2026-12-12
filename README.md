# Expense reimbursements

A small expense-management app with a React web frontend and an Express API. The frontend and
API run on separate ports during development. Vite proxies browser API and documentation
requests to Express, avoiding browser CORS preflights through the Codespaces port-auth gateway.
The API also supports credentialed CORS for direct cross-origin clients.

## Run locally

Requirements: Node.js 22.22.2+ or 24.15+.

```sh
npm install
cp .env.example .env
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). Swagger UI is
available from that same origin at `/docs/`, and the OpenAPI JSON at `/openapi.json`. The Express
API itself listens on port `3001`.
Opening the API root (`http://localhost:3001/`) redirects to its endpoint documentation. The
frontend is served separately by Vite on port `5173`.

In development, the first startup seeds this manager account if it is not already in the
database:

- Username: `max`
- Password: `1234`

The frontend supports both sign-in and registration. New accounts can select employee, manager,
or finance roles. Employee registration is open; manager and finance registration require
`PRIVILEGED_REGISTRATION_CODE` in `.env`. Registration signs the new account in automatically.
Use a private invite code and share it only with trusted users.

The API hashes account passwords with scrypt and stores account records in SQLite at
`USER_DATABASE_PATH` (default `./data/users.sqlite`). The `max` / `1234` seed is development-only
and is disabled when `NODE_ENV=production`. Express sessions are still in memory, so a server
restart signs users out. In production, set a strong `SESSION_SECRET`.

The Express authentication middleware protects all `/api` endpoints except login and
registration. Expense authorization rules are still enforced separately by the server.

### CORS and Codespaces

The Vite proxy forwards `/api`, `/docs`, and `/openapi.json` to the API. This is the recommended
Codespaces setup: the browser talks only to the frontend origin, and the API port can remain
private. For direct cross-origin API clients, the API permits `http://localhost:5173` by default
and accepts exact additional origins from the comma-separated `CORS_ALLOWED_ORIGINS` environment
variable. Do not use `*`: credentialed requests require a specific allowed origin.

For Codespaces:

1. Make port `5173` available in the Codespaces Ports panel; keep API port `3001` private.
2. Open the frontend's forwarded URL. Use `/docs/` on that same URL for Swagger UI.
3. If a separate client must call the forwarded API port directly, set
   `CORS_ALLOWED_ORIGINS` to the exact forwarded **frontend** origin in `.env`.
4. Restart `npm run dev` after changing `.env`.

The frontend sends cookies with proxied API requests. CORS is not authentication: the API still
checks its session before returning protected data or changing an expense.

## API endpoints

All endpoints are documented interactively in Swagger UI at `/docs/`.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/login` | Validate an account and set a session cookie |
| `POST` | `/api/register` | Register an account and sign it in |
| `POST` | `/api/logout` | Destroy the current session |
| `GET` | `/api/me` | Return the signed-in user |
| `GET` | `/api/expenses?cursor=` | Return up to 25 visible expenses, newest first |
| `POST` | `/api/expenses/:id/approve` | Approve a submitted expense |
| `POST` | `/api/expenses/:id/reject` | Reject a submitted expense |

Expected API failures use JSON objects with an `error` message. The expense list uses
`nextCursor: null` on the last page. Amounts are integer cents plus an ISO currency code.

## Project layout

| File | What it holds |
| --- | --- |
| `src/shared/types.ts` | API types shared by the frontend and server |
| `src/server/app.ts` | Express app, CORS, session setup, login/logout, and API wiring |
| `src/server/auth.ts` | Session-backed authentication middleware |
| `src/server/accounts.ts` | SQLite-backed account storage |
| `src/server/passwords.ts` | Password hashing and verification |
| `src/server/openapi.ts` | OpenAPI endpoint definitions and schemas |
| `src/server/handlers.ts` | HTTP-independent API routing and response handling |
| `src/server/expenses.ts` | Expense visibility, permissions, pagination, and status rules |
| `src/server/store.ts` | In-memory expenses and local seed data |
| `src/web/api.ts` | Frontend HTTP client; includes credentials for session cookies |
| `src/web/App.tsx` | Session check and login/expense-page routing |
| `src/web/ExpensesPage.tsx` | Expense list and manager actions |
| `src/web/styles.scss` | Shared responsive SCSS layout |
| `src/test-server.ts` | Connects frontend tests to the real handler |

## Checks

```sh
npm test
npm run typecheck
npm run build
```

Expenses and Express sessions remain in memory and are lost when the server restarts. Account
records persist in SQLite. The payout ledger is not exposed as an API or connected to a bank.
Review session storage, CORS, and deployment settings before production use.
