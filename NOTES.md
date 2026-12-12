# Project decisions

## App shape

- Keep the existing Node.js/TypeScript and React stack.
- Run the Express API on port `3001` and the Vite frontend on port `5173`.
- `npm run dev` starts both processes. During development, Vite proxies `/api`, `/docs`, and
  `/openapi.json` to Express.
- Keep server rules in `src/server/expenses.ts`, request/response routing in
  `src/server/handlers.ts`, and browser requests in `src/web/api.ts`.

## API and documentation

- Serve interactive OpenAPI/Swagger documentation at `/docs/` and the OpenAPI JSON at
  `/openapi.json`.
- Document login/logout, current-user lookup, paginated expense listing, approval, and rejection.
- The API root redirects to `/docs/`.
- The browser uses same-origin relative URLs through Vite's proxy. This avoids browser
  preflights through the Codespaces forwarded-port authentication gateway.
- Keep credentialed CORS for clients that call Express directly. Allow `http://localhost:5173`
  by default and exact additional origins from `CORS_ALLOWED_ORIGINS`; do not use a wildcard.
- Keep the API port private in Codespaces when the frontend proxy is used.

## Frontend layout

- Keep the app's shared styles in `src/web/styles.scss` using Sass, without adding a UI
  framework.
- Use a responsive login card, a contained expense table with horizontal scrolling on narrow
  screens, and clear role/action/status styling.

## Mock authentication and permissions

- Use the temporary manager credential `max` / `1234`.
- Validate the mock login on the server, create an HTTP-only `expense.sid` session cookie, and
  derive the API user from that session rather than trusting a user ID supplied by the browser.
- Use an eight-hour, in-memory Express session for this experiment. Sessions disappear when
  the server restarts.
- Only the seeded manager can log in with the mock credential. Preserve the existing domain
  rules: employees cannot decide expenses, managers and finance can decide, and nobody can
  decide their own expense. The API remains authoritative; hiding buttons is only UI behavior.
- Treat the credential and session setup as a mock, not production authentication. A later
  phase should extract/implement the intended reusable authentication middleware and replace
  the hardcoded credential.

## Data and scope

- Keep the current seeded `Store` in memory for the initial version. Expense changes and payouts
  are not durable across restarts.
- Do not imply that payout execution is implemented: the payout ledger is not exposed as an API
  and is not connected to a bank.
- Expense submission, durable persistence, production authentication, and payout safeguards
  remain follow-up work.

## Local workflow and validation

- Document startup, credentials, endpoints, and Codespaces configuration in `README.md`.
- Validate changes with `npm test`, `npm run typecheck`, and `npm run build`.
- Keep Codespace-installed skills, the skill lock, dependencies, `.env`, and build output local
  using this checkout's `.git/info/exclude`; do not add them to the shared `.gitignore`.
