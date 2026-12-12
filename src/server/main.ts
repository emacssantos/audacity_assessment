import 'dotenv/config'
import { createApp } from './app'

const port = Number(process.env.PORT ?? 3001)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535')
}

const app = createApp()
app.listen(port, '0.0.0.0', () => {
  console.log(`Expense API listening on http://localhost:${port}`)
  console.log(`Endpoint documentation: http://localhost:${port}/docs`)
})
