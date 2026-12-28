const http = require('http')
const fs = require('fs')

const PORT = process.env.PORT || 3000
const logsPath = '/usr/src/app/files/output.txt'
const informationPath = '/usr/src/app/config/information.txt'
const pingPongUrl = process.env.PING_PONG_URL || 'http://ping-pong-svc.exercises.svc.cluster.local:2346/pings'

async function getPingPongs() {
  const response = await fetch(pingPongUrl)
  if (!response.ok) throw new Error(`Ping-pong returned HTTP ${response.status}`)
  const value = (await response.text()).trim()
  if (!/^\d+$/.test(value)) throw new Error(`Invalid ping-pong counter: ${value}`)
  return value
}

http.createServer(async (req, res) => {
  if (req.method === 'GET' && (req.url === '/' || req.url === '/log-output')) {
    try {
      const information = fs.readFileSync(informationPath, 'utf8').trimEnd()
      const logs = fs.readFileSync(logsPath, 'utf8').trimEnd()
      const pingPongs = await getPingPongs()
      const output = `file content: ${information}\nenv variable: MESSAGE=${process.env.MESSAGE}\n${logs}\nPing / Pongs: ${pingPongs}.\n`
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
      return res.end(output)
    } catch (error) {
      console.error('Unable to get application data:', error.message)
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
      return res.end('Unable to retrieve application data')
    }
  }
  res.writeHead(404)
  res.end('Not found')
}).listen(PORT, () => console.log(`Server started on port ${PORT}`))

process.on('SIGTERM', () => process.exit(0))
