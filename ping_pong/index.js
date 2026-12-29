const http = require('http')
const { Client } = require('pg')

const PORT = Number(process.env.PORT || 3000)
const dbConfig = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD
}
let db

async function connectToDatabase() {
  while (true) {
    const client = new Client(dbConfig)
    try {
      await client.connect()
      await client.query(`
        CREATE TABLE IF NOT EXISTS ping_counter (
          id INTEGER PRIMARY KEY,
          count BIGINT NOT NULL
        )
      `)
      await client.query(`
        INSERT INTO ping_counter (id, count)
        VALUES (1, 0)
        ON CONFLICT (id) DO NOTHING
      `)
      db = client
      console.log('Connected to PostgreSQL and initialized counter')
      return
    } catch (error) {
      console.error('PostgreSQL is not ready:', error.message)
      try { await client.end() } catch {}
      await new Promise(resolve => setTimeout(resolve, 3000))
    }
  }
}

async function handleRequest(req, res) {
  if (req.method === 'GET' && req.url === '/pingpong') {
    try {
      const result = await db.query(
        'UPDATE ping_counter SET count = count + 1 WHERE id = 1 RETURNING count'
      )
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
      return res.end(`pong ${result.rows[0].count}`)
    } catch (error) {
      console.error('Could not increment counter:', error.message)
      res.writeHead(503)
      return res.end('Database unavailable')
    }
  }

  if (req.method === 'GET' && req.url === '/pings') {
    try {
      const result = await db.query('SELECT count FROM ping_counter WHERE id = 1')
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
      return res.end(String(result.rows[0].count))
    } catch (error) {
      console.error('Could not read counter:', error.message)
      res.writeHead(503)
      return res.end('Database unavailable')
    }
  }

  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    return res.end('OK')
  }
  
  res.writeHead(404)
  res.end('Not found')
}

async function main() {
  for (const key of ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']) {
    if (!process.env[key]) throw new Error(`${key} is required`)
  }
  await connectToDatabase()
  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch(error => {
      console.error(error)
      if (!res.headersSent) res.writeHead(500)
      res.end('Internal server error')
    })
  })
  server.listen(PORT, () => console.log(`Server started on port ${PORT}`))
  process.on('SIGTERM', () => {
    server.close(async () => {
      if (db) await db.end()
      process.exit(0)
    })
  })
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
