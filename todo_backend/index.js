const http = require('http')

const PORT = process.env.PORT || 3000
let nextId = 4
let todos = [
  { id: 1, content: 'Learn Kubernetes basics' },
  { id: 2, content: 'Deploy application to cluster' },
  { id: 3, content: 'Configure persistent volumes' }
]

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  })
  res.end(JSON.stringify(data))
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', chunk => {
      body += chunk
      if (body.length > 10_000) {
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
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    })
    return res.end()
  }

  if (req.url === '/todos' && req.method === 'GET') {
    return sendJson(res, 200, todos)
  }

  if (req.url === '/todos' && req.method === 'POST') {
    try {
      const body = await readRequestBody(req)
      const data = JSON.parse(body)
      const content = typeof data.content === 'string' ? data.content.trim() : ''

      if (!content) {
        return sendJson(res, 400, { error: 'Todo content is required' })
      }
      if (content.length > 140) {
        return sendJson(res, 400, { error: 'Todo must be at most 140 characters' })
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
