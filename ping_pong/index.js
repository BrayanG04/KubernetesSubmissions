const http = require('http')

const PORT = process.env.PORT || 3000

// Kept in memory, so it resets when the pod restarts
let counter = 0

http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/pingpong') {
    res.writeHead(200, { 'Content-Type': 'text/plain' })
    return res.end(`pong ${counter++}`)
  }
  res.writeHead(404)
  res.end('Not found')
}).listen(PORT, () => console.log(`Server started in port ${PORT}`))

process.on('SIGTERM', () => process.exit(0))
