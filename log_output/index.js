const http = require('http')
const { randomUUID } = require('crypto')

const PORT = process.env.PORT || 3000

// Generated once at startup and kept only in memory
const id = randomUUID()

const status = () => `${new Date().toISOString()}: ${id}`

console.log(status())
setInterval(() => console.log(status()), 5000)

http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/plain' })
    return res.end(status())
  }
  res.writeHead(404)
  res.end('Not found')
}).listen(PORT, () => console.log(`Server started in port ${PORT}`))

process.on('SIGTERM', () => process.exit(0))
