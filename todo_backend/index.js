const http = require('http')
const { Pool } = require('pg')
const { connect, StringCodec } = require('nats')

const PORT = Number(process.env.PORT)
const TODO_PATH = process.env.TODO_PATH
const MAX_TODO_LENGTH = Number(process.env.MAX_TODO_LENGTH)
const MAX_REQUEST_BODY_BYTES = Number(process.env.MAX_REQUEST_BODY_BYTES)
const CORS_ORIGIN = process.env.CORS_ORIGIN
const NATS_URL = process.env.NATS_URL
const NATS_SUBJECT = process.env.NATS_SUBJECT
const stringCodec = StringCodec()

for (const [name, value] of Object.entries({
  PORT,
  TODO_PATH,
  MAX_TODO_LENGTH,
  MAX_REQUEST_BODY_BYTES,
  CORS_ORIGIN,
  NATS_URL,
  NATS_SUBJECT
})) {
  if (
    value === undefined ||
    value === '' ||
    (typeof value === 'number' && (!Number.isFinite(value) || value <= 0))
  ) {
    throw new Error(`Missing or invalid required configuration: ${name}`)
  }
}

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  connectionTimeoutMillis: 5000
})

let isHealthy = true
let natsConnection

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': CORS_ORIGIN
  })
  res.end(JSON.stringify(data))
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = ''

    req.on('data', chunk => {
      body += chunk

      if (Buffer.byteLength(body) > MAX_REQUEST_BODY_BYTES) {
        reject(new Error('Request body too large'))
        req.destroy()
      }
    })

    req.on('end', () => resolve(body))
    req.on('error', reject)
  })
}

async function initializeDatabase() {
  for (;;) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS todos (
          id SERIAL PRIMARY KEY,
          content TEXT NOT NULL,
          done BOOLEAN NOT NULL DEFAULT FALSE
        )
      `)

      await pool.query(`
        ALTER TABLE todos
        ADD COLUMN IF NOT EXISTS done BOOLEAN NOT NULL DEFAULT FALSE
      `)

      await pool.query(`
        INSERT INTO todos (content)
        SELECT seed.content
        FROM (VALUES
          ('Learn Kubernetes basics'),
          ('Deploy application to cluster'),
          ('Configure persistent volumes')
        ) AS seed(content)
        WHERE NOT EXISTS (SELECT 1 FROM todos)
      `)

      console.log('Connected to PostgreSQL and initialized todos table')
      return
    } catch (error) {
      console.error('Database is not ready yet:', error.message)
      await new Promise(resolve => setTimeout(resolve, 3000))
    }
  }
}

async function connectToNats() {
  for (;;) {
    try {
      natsConnection = await connect({ servers: NATS_URL })
      console.log(`Connected to NATS at ${NATS_URL}`)
      return
    } catch (error) {
      console.error('NATS is not ready yet:', error.message)
      await new Promise(resolve => setTimeout(resolve, 3000))
    }
  }
}

async function publishTodoEvent(action, todo) {
  if (!natsConnection) {
    console.error('NATS is unavailable; todo event was not published')
    return
  }

  const event = {
    action,
    todo,
    timestamp: new Date().toISOString()
  }

  try {
    natsConnection.publish(
      NATS_SUBJECT,
      stringCodec.encode(JSON.stringify(event))
    )
    await natsConnection.flush()
    console.log(`[TODO_EVENT_PUBLISHED] action=${action} id=${todo.id}`)
  } catch (error) {
    console.error('Could not publish todo event:', error.message)
  }
}

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, 'http://localhost')

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': CORS_ORIGIN,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    })
    return res.end()
  }

  if (req.method === 'GET' && requestUrl.pathname === '/healthz') {
    if (!isHealthy) {
      return sendJson(res, 500, { status: 'unhealthy' })
    }
    return sendJson(res, 200, { status: 'ok' })
  }

  if (req.method === 'GET' && requestUrl.pathname === '/readyz') {
    if (!isHealthy) {
      return sendJson(res, 503, { status: 'unhealthy' })
    }

    try {
      await pool.query('SELECT 1')
      return sendJson(res, 200, { status: 'ready' })
    } catch (error) {
      console.error('Readiness check failed:', error.message)
      return sendJson(res, 503, { status: 'database unavailable' })
    }
  }

  if (
    req.method === 'POST' &&
    requestUrl.pathname === `${TODO_PATH}/break`
  ) {
    isHealthy = false
    console.warn('[APP_BROKEN] liveness endpoint will fail until container restart')
    return sendJson(res, 200, { status: 'broken' })
  }

  if (req.method === 'GET' && requestUrl.pathname === TODO_PATH) {
    try {
      const result = await pool.query(
        'SELECT id, content, done FROM todos ORDER BY id'
      )
      return sendJson(res, 200, result.rows)
    } catch (error) {
      console.error('Failed to fetch todos:', error)
      return sendJson(res, 500, { error: 'Could not fetch todos' })
    }
  }

  if (req.method === 'POST' && requestUrl.pathname === TODO_PATH) {
    try {
      const body = await readRequestBody(req)
      const data = JSON.parse(body)
      const content = typeof data.content === 'string' ? data.content.trim() : ''

      if (!content) {
        return sendJson(res, 400, { error: 'Todo content is required' })
      }

      if (content.length > MAX_TODO_LENGTH) {
        return sendJson(res, 400, {
          error: `Todo must be at most ${MAX_TODO_LENGTH} characters`
        })
      }

      const result = await pool.query(
        'INSERT INTO todos (content) VALUES ($1) RETURNING id, content, done',
        [content]
      )

      await publishTodoEvent('created', result.rows[0])
      return sendJson(res, 201, result.rows[0])
    } catch (error) {
      if (error instanceof SyntaxError) {
        return sendJson(res, 400, { error: 'Invalid JSON request body' })
      }

      console.error('Failed to save todo:', error)
      return sendJson(res, 500, { error: 'Could not save todo' })
    }
  }

  const todoItemPrefix = `${TODO_PATH}/`
  const isTodoItemPath = requestUrl.pathname.startsWith(todoItemPrefix)

  if (
    isTodoItemPath &&
    (req.method === 'PUT' || req.method === 'DELETE')
  ) {
    const idText = requestUrl.pathname.slice(todoItemPrefix.length)

    if (!/^[1-9]\d*$/.test(idText)) {
      return sendJson(res, 400, { error: 'Todo id must be a positive integer' })
    }

    try {
      if (req.method === 'PUT') {
        const body = await readRequestBody(req)
        const data = JSON.parse(body)

        if (typeof data.done !== 'boolean') {
          return sendJson(res, 400, { error: 'Todo done must be a boolean' })
        }

        const result = await pool.query(
          'UPDATE todos SET done = $1 WHERE id = $2 RETURNING id, content, done',
          [data.done, Number(idText)]
        )

        if (result.rowCount === 0) {
          return sendJson(res, 404, { error: 'Todo not found' })
        }

        await publishTodoEvent('updated', result.rows[0])
        return sendJson(res, 200, result.rows[0])
      }

      const result = await pool.query(
        'DELETE FROM todos WHERE id = $1 RETURNING id, content, done',
        [Number(idText)]
      )

      if (result.rowCount === 0) {
        return sendJson(res, 404, { error: 'Todo not found' })
      }

      await publishTodoEvent('deleted', result.rows[0])
      return sendJson(res, 200, result.rows[0])
    } catch (error) {
      if (error instanceof SyntaxError) {
        return sendJson(res, 400, { error: 'Invalid JSON request body' })
      }

      console.error(`Failed to ${req.method.toLowerCase()} todo:`, error)
      return sendJson(res, 500, { error: 'Could not update todo' })
    }
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end('Not found')
})

async function start() {
  await initializeDatabase()
  await connectToNats()

  server.listen(PORT, () => {
    console.log(`Todo backend started on port ${PORT}`)
  })
}

start().catch(error => {
  console.error('Could not start todo backend:', error)
  process.exit(1)
})

process.on('SIGTERM', () => {
  server.close(async () => {
    try {
      if (natsConnection) {
        await natsConnection.drain()
      }
    } catch (error) {
      console.error('Error closing NATS connection:', error.message)
    }

    await pool.end()
    process.exit(0)
  })
})