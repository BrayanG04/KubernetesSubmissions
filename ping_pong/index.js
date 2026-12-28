const http = require('http')

const PORT = process.env.PORT || 3000
let counter = 0

http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/pingpong') {
    const response = `pong ${counter}`
    counter += 1

    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    return res.end(response)
  }

  // This endpoint exposes the current counter without incrementing it.
  if (req.method === 'GET' && req.url === '/pings') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    return res.end(String(counter))
  }

  res.writeHead(404)
  res.end('Not found')
}).listen(PORT, () => console.log(`Server started on port ${PORT}`))

process.on('SIGTERM', () => process.exit(0))
