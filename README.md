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

The initial mock credential is:

- Username: `max`
- Password: `1234`

The login is checked by the API. It creates an HTTP-only session cookie, and the expense API
uses the session's user to enforce its existing permissions. This is demo authentication only;
the credential is intentionally fixed and must not be used for a real deployment.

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
| `POST` | `/api/login` | Validate the mock manager credential and set a session cookie |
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
| `src/server/openapi.ts` | OpenAPI endpoint definitions and schemas |
| `src/server/handlers.ts` | HTTP-independent API routing and response handling |
| `src/server/expenses.ts` | Expense visibility, permissions, pagination, and status rules |
| `src/server/store.ts` | In-memory users, expenses, and local seed data |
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

This first version intentionally uses in-memory expenses and Express's in-memory session store;
data and sessions are lost when the server restarts. The payout ledger is not yet exposed as an
API or connected to a bank. Replace the mock credential, session setup, and storage before
production use.
