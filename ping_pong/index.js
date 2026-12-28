const http = require('http')
const fs = require('fs')

const PORT = process.env.PORT || 3000
const filePath = '/usr/src/app/files/ping-pongs.txt'

fs.mkdirSync('/usr/src/app/files', { recursive: true })

let counter = 0

try {
  const savedCounter = Number.parseInt(fs.readFileSync(filePath, 'utf8'), 10)
  if (Number.isFinite(savedCounter) && savedCounter >= 0) {
    counter = savedCounter
  }
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}

http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/pingpong') {
    const response = `pong ${counter}`
    counter += 1

    // Persist the total number of requests so it survives Pod restarts.
    fs.writeFileSync(filePath, String(counter))

    res.writeHead(200, { 'Content-Type': 'text/plain' })
    return res.end(response)
  }

  res.writeHead(404)
  res.end('Not found')
}).listen(PORT, () => console.log(`Server started in port ${PORT}`))

process.on('SIGTERM', () => process.exit(0))
