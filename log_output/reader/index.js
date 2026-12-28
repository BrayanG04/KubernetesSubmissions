const http = require('http')
const fs = require('fs')

const PORT = process.env.PORT || 3000
const filePath = '/usr/src/app/files/output.txt'

http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    try {
      const content = fs.readFileSync(filePath, 'utf8')
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
      return res.end(content)
    } catch (error) {
      if (error.code === 'ENOENT') {
        res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
        return res.end('Log file is not ready yet')
      }
      res.writeHead(500)
      return res.end('Unable to read log file')
    }
  }

  res.writeHead(404)
  res.end('Not found')
}).listen(PORT, () => console.log(`Server started on port ${PORT}`))

process.on('SIGTERM', () => process.exit(0))
