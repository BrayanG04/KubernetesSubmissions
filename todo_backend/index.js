const http = require('http')
const { Pool } = require('pg')

const PORT = Number(process.env.PORT)
const TODO_PATH = process.env.TODO_PATH
const MAX_TODO_LENGTH = Number(process.env.MAX_TODO_LENGTH)
const MAX_REQUEST_BODY_BYTES = Number(process.env.MAX_REQUEST_BODY_BYTES)
const CORS_ORIGIN = process.env.CORS_ORIGIN

for (const [name, value] of Object.entries({ PORT, TODO_PATH, MAX_TODO_LENGTH, MAX_REQUEST_BODY_BYTES, CORS_ORIGIN })) {
  if (value === undefined || value === '' || (typeof value === 'number' && (!Number.isFinite(value) || value <= 0))) {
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
          content TEXT NOT NULL
        )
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

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': CORS_ORIGIN,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    })
    return res.end()
  }

  if (req.method === 'GET' && req.url === '/healthz') {
    if (!isHealthy) {
      return sendJson(res, 500, { status: 'unhealthy' })
    }
    return sendJson(res, 200, { status: 'ok' })
  }

  if (req.method === 'GET' && req.url === '/readyz') {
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

  if (req.method === 'POST' && req.url === `${TODO_PATH}/break`) {
    isHealthy = false
    console.warn('[APP_BROKEN] liveness endpoint will fail until container restart')
    return sendJson(res, 200, { status: 'broken' })
  }

  if (req.url === TODO_PATH && req.method === 'GET') {
    try {
      const result = await pool.query('SELECT id, content FROM todos ORDER BY id')
      return sendJson(res, 200, result.rows)
    } catch (error) {
      console.error('Failed to fetch todos:', error)
      return sendJson(res, 500, { error: 'Could not fetch todos' })
    }
  }

  if (req.url === TODO_PATH && req.method === 'POST') {
    let content = ''

    try {
      const body = await readRequestBody(req)
      const data = JSON.parse(body)
      content = typeof data.content === 'string' ? data.content.trim() : ''

      console.log(`[TODO_REQUEST] content=${JSON.stringify(content)} length=${content.length}`)

      if (!content) {
        console.warn('[TODO_REJECTED] reason=empty_content')
        return sendJson(res, 400, { error: 'Todo content is required' })
      }

      if (content.length > MAX_TODO_LENGTH) {
        console.warn(`[TODO_REJECTED] reason=too_long length=${content.length} limit=${MAX_TODO_LENGTH} content=${JSON.stringify(content)}`)
        return sendJson(res, 400, { error: `Todo must be at most ${MAX_TODO_LENGTH} characters` })
      }

      const result = await pool.query(
        'INSERT INTO todos (content) VALUES ($1) RETURNING id, content',
        [content]
      )

      console.log(`[TODO_CREATED] id=${result.rows[0].id} content=${JSON.stringify(result.rows[0].content)}`)
      return sendJson(res, 201, result.rows[0])
    } catch (error) {
      if (error instanceof SyntaxError) {
        console.warn('[TODO_REJECTED] reason=invalid_json')
        return sendJson(res, 400, { error: 'Invalid JSON request body' })
      }

      console.error('Failed to save todo:', error)
      return sendJson(res, 500, { error: 'Could not save todo' })
    }
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end('Not found')
})

initializeDatabase().then(() => {
  server.listen(PORT, () => console.log(`Todo backend started on port ${PORT}`))
})

process.on('SIGTERM', () => {
  server.close(async () => {
    await pool.end()
    process.exit(0)
  })
})