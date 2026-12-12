const errorResponse = {
  description: 'Request failed',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        required: ['error'],
        properties: { error: { type: 'string' } }
      }
    }
  }
}

const userSchema = {
  type: 'object',
  required: ['id', 'name', 'role'],
  properties: {
    id: { type: 'string', example: 'max' },
    name: { type: 'string', example: 'Max Planck' },
    role: { type: 'string', enum: ['employee', 'manager', 'finance'] }
  }
}

const expenseSchema = {
  type: 'object',
  required: [
    'id',
    'ownerId',
    'ownerName',
    'description',
    'amountCents',
    'currency',
    'status',
    'submittedAt',
    'decidedBy'
  ],
  properties: {
    id: { type: 'string', example: 'exp_1' },
    ownerId: { type: 'string', example: 'ada' },
    ownerName: { type: 'string', example: 'Ada Lovelace' },
    description: { type: 'string', example: 'Train to the client in Lyon' },
    amountCents: { type: 'integer', example: 12850, description: 'Amount in minor currency units' },
    currency: { type: 'string', enum: ['EUR', 'GBP', 'USD'] },
    status: { type: 'string', enum: ['submitted', 'approved', 'rejected', 'reimbursed'] },
    submittedAt: { type: 'string', format: 'date-time' },
    decidedBy: { type: 'string', nullable: true, example: 'max' }
  }
}

const sessionSecurity = [{ sessionCookie: [] }]

export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Expense Reimbursements API',
    version: '1.0.0',
    description:
      'Expense API. Development runs seed the manager account `max` / `1234`. Registration can create employees; manager and finance roles require the configured invite code.'
  },
  servers: [{ url: '/', description: 'Current server origin' }],
  components: {
    securitySchemes: {
      sessionCookie: {
        type: 'apiKey',
        in: 'cookie',
        name: 'expense.sid',
        description: 'Set by POST /api/login; send it with subsequent requests.'
      }
    },
    schemas: {
      User: userSchema,
      Expense: expenseSchema,
      Error: errorResponse.content['application/json'].schema,
      ExpensePage: {
        type: 'object',
        required: ['items', 'nextCursor'],
        properties: {
          items: { type: 'array', items: { $ref: '#/components/schemas/Expense' } },
          nextCursor: { type: 'string', nullable: true, example: 'exp_25' }
        }
      }
    }
  },
  paths: {
    '/api/login': {
      post: {
        tags: ['Authentication'],
        summary: 'Sign in with an account',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['username', 'password'],
                properties: {
                  username: { type: 'string', example: 'max' },
                  password: { type: 'string', format: 'password', example: '1234' }
                }
              }
            }
          }
        },
        responses: {
          200: {
            description: 'Signed in; sets the session cookie',
            headers: { 'Set-Cookie': { schema: { type: 'string' } } },
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/User' }
              }
            }
          },
          400: errorResponse,
          401: { ...errorResponse, description: 'Invalid username or password' }
        }
      }
    },
    '/api/register': {
      post: {
        tags: ['Authentication'],
        summary: 'Register an account and sign in',
        description:
          'New users choose a role. Employee registration is open; manager and finance registration require the configured privileged-registration invite code.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['username', 'name', 'password', 'role'],
                properties: {
                  username: { type: 'string', minLength: 3, maxLength: 32, example: 'jane_doe' },
                  name: { type: 'string', minLength: 1, maxLength: 80, example: 'Jane Doe' },
                  password: { type: 'string', minLength: 8, maxLength: 128, format: 'password' },
                  role: { type: 'string', enum: ['employee', 'manager', 'finance'] },
                  inviteCode: { type: 'string', format: 'password' }
                }
              }
            }
          }
        },
        responses: {
          201: {
            description: 'Account created and signed in; sets the session cookie',
            headers: { 'Set-Cookie': { schema: { type: 'string' } } },
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/User' }
              }
            }
          },
          400: errorResponse,
          403: { ...errorResponse, description: 'Privileged role requires a valid invite code' },
          409: { ...errorResponse, description: 'Username is already registered' }
        }
      }
    },
    '/api/logout': {
      post: {
        tags: ['Authentication'],
        summary: 'Sign out and destroy the current session',
        security: sessionSecurity,
        responses: { 204: { description: 'Signed out' } }
      }
    },
    '/api/me': {
      get: {
        tags: ['Authentication'],
        summary: 'Get the signed-in user',
        security: sessionSecurity,
        responses: {
          200: {
            description: 'Current user',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } }
          },
          401: errorResponse
        }
      }
    },
    '/api/expenses': {
      get: {
        tags: ['Expenses'],
        summary: 'List expenses visible to the signed-in user',
        security: sessionSecurity,
        parameters: [
          {
            in: 'query',
            name: 'cursor',
            required: false,
            schema: { type: 'string' },
            description: 'ID of the last expense from the previous page'
          }
        ],
        responses: {
          200: {
            description: 'A page of expenses, up to 25 items',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ExpensePage' }
              }
            }
          },
          400: errorResponse,
          401: errorResponse
        }
      }
    },
    '/api/expenses/{id}/approve': {
      post: {
        tags: ['Expenses'],
        summary: 'Approve a submitted expense',
        security: sessionSecurity,
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } }
        ],
        responses: {
          200: {
            description: 'Approved expense',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Expense' } } }
          },
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
          409: errorResponse
        }
      }
    },
    '/api/expenses/{id}/reject': {
      post: {
        tags: ['Expenses'],
        summary: 'Reject a submitted expense',
        security: sessionSecurity,
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } }
        ],
        responses: {
          200: {
            description: 'Rejected expense',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Expense' } } }
          },
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
          409: errorResponse
        }
      }
    }
  }
}
