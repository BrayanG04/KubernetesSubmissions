const http = require('http')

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
let nextId = 4
let todos = [
  { id: 1, content: 'Learn Kubernetes basics' },
  { id: 2, content: 'Deploy application to cluster' },
  { id: 3, content: 'Configure persistent volumes' }
]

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
      if (body.length > MAX_REQUEST_BODY_BYTES) {
        reject(new Error('Request body too large'))
        req.destroy()
      }
    })
    req.on('end', () => resolve(body))
    req.on('error', reject)
  })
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

  if (req.url === TODO_PATH && req.method === 'GET') {
    return sendJson(res, 200, todos)
  }

  if (req.url === TODO_PATH && req.method === 'POST') {
    try {
      const body = await readRequestBody(req)
      const data = JSON.parse(body)
      const content = typeof data.content === 'string' ? data.content.trim() : ''

      if (!content) {
        return sendJson(res, 400, { error: 'Todo content is required' })
      }
      if (content.length > MAX_TODO_LENGTH) {
        return sendJson(res, 400, { error: `Todo must be at most ${MAX_TODO_LENGTH} characters` })
      }

      const todo = { id: nextId++, content }
      todos.push(todo)
      return sendJson(res, 201, todo)
    } catch (error) {
      return sendJson(res, 400, { error: 'Invalid JSON request body' })
    }
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end('Not found')
})

server.listen(PORT, () => console.log(`Todo backend started on port ${PORT}`))
process.on('SIGTERM', () => server.close(() => process.exit(0)))
