import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app'
import { seededStore } from './store'

describe('HTTP API', () => {
  it('authenticates the mock manager and protects manager actions with the session', async () => {
    const app = createApp({ store: seededStore(), sessionSecret: 'test-secret' })
    const client = request.agent(app)

    await client.get('/api/me').expect(401)
    await client
      .post('/api/login')
      .send({ username: 'max', password: 'wrong' })
      .expect(401)
    await client
      .post('/api/login')
      .send({ username: 'ada', password: '1234' })
      .expect(401)

    const login = await client
      .post('/api/login')
      .send({ username: 'max', password: '1234' })
      .expect(200)
    expect(login.body).toMatchObject({ id: 'max', role: 'manager' })
    expect(login.headers['set-cookie'][0]).toContain('HttpOnly')

    const page = await client.get('/api/expenses').expect(200)
    const submitted = page.body.items.find((expense: { status: string }) => expense.status === 'submitted')
    expect(submitted).toBeDefined()
    await client.post(`/api/expenses/${submitted.id}/approve`).expect(200)
    await client.post('/api/logout').expect(204)
    await client.get('/api/me').expect(401)
  })

  it('serves endpoint documentation and an OpenAPI document', async () => {
    const app = createApp({ sessionSecret: 'test-secret' })
    const spec = await request(app).get('/openapi.json').expect(200)
    expect(spec.body.paths).toHaveProperty('/api/expenses/{id}/approve')
    expect(spec.body.paths).toHaveProperty('/api/login')
    const root = await request(app).get('/').expect(302)
    expect(root.headers.location).toBe('/docs/')
    await request(app).get('/docs/').expect(200)
  })

  it('allows credentialed CORS only for configured frontend origins', async () => {
    const app = createApp({
      sessionSecret: 'test-secret',
      corsOrigins: ['https://codespace-5173.app.github.dev']
    })
    const allowed = await request(app)
      .options('/api/me')
      .set('Origin', 'https://codespace-5173.app.github.dev')
      .set('Access-Control-Request-Method', 'GET')
      .expect(204)
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://codespace-5173.app.github.dev'
    )
    expect(allowed.headers['access-control-allow-credentials']).toBe('true')

    const denied = await request(app)
      .options('/api/me')
      .set('Origin', 'https://untrusted.example')
      .set('Access-Control-Request-Method', 'GET')
      .expect(401)
    expect(denied.headers['access-control-allow-origin']).toBeUndefined()
  })
})
