const fs = require('fs')
const { randomUUID } = require('crypto')

const directory = '/usr/src/app/files'
const filePath = `${directory}/output.txt`
const id = randomUUID()

fs.mkdirSync(directory, { recursive: true })

const generateLog = () => {
  const line = `${new Date().toISOString()}: ${id}\n`
  fs.appendFileSync(filePath, line)
  console.log(line.trim())
}

generateLog()
setInterval(generateLog, 5000)

process.on('SIGTERM', () => process.exit(0))
