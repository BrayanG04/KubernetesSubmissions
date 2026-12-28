const http = require('http')
const fs = require('fs')

const PORT = process.env.PORT || 3000
const logsPath = '/usr/src/app/files/output.txt'
const pingPongsPath = '/usr/src/app/files/ping-pongs.txt'

http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    try {
      const logs = fs.readFileSync(logsPath, 'utf8').trimEnd()

      let pingPongs = 0
      try {
        const savedCounter = Number.parseInt(fs.readFileSync(pingPongsPath, 'utf8'), 10)
        if (Number.isFinite(savedCounter) && savedCounter >= 0) {
          pingPongs = savedCounter
        }
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }

      const output = `${logs}\nPing / Pongs: ${pingPongs}.\n`
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
      return res.end(output)
    } catch (error) {
      if (error.code === 'ENOENT') {
        res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
        return res.end('Log file is not ready yet')
      }
      res.writeHead(500)
      return res.end('Unable to read shared data')
    }
  }

  res.writeHead(404)
  res.end('Not found')
}).listen(PORT, () => console.log(`Server started on port ${PORT}`))

process.on('SIGTERM', () => process.exit(0))
