import 'dotenv/config'
import { AccountRepository } from './accounts'
import { createApp } from './app'

const port = Number(process.env.PORT ?? 3001)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535')
}

const accounts = new AccountRepository(process.env.USER_DATABASE_PATH ?? './data/users.sqlite')
const app = createApp({ accounts })
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Expense API listening on http://localhost:${port}`)
  console.log(`Endpoint documentation: http://localhost:${port}/docs`)
})

const shutdown = () => {
  server.close((error) => {
    accounts.close()
    if (error) {
      console.error(error)
      process.exitCode = 1
    }
  })
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
