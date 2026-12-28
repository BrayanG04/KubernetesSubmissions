const { randomUUID } = require('crypto')

// Generated once at startup and kept only in memory
const id = randomUUID()

const log = () => console.log(`${new Date().toISOString()}: ${id}`)

log()
setInterval(log, 5000)

// Exit promptly when Kubernetes stops the pod
process.on('SIGTERM', () => process.exit(0))
