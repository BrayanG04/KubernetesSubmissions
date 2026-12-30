const { connect, StringCodec } = require('nats')

const NATS_URL = process.env.NATS_URL
const NATS_SUBJECT = process.env.NATS_SUBJECT
const NATS_QUEUE_GROUP = process.env.NATS_QUEUE_GROUP
const WEBHOOK_URL = process.env.WEBHOOK_URL
const stringCodec = StringCodec()

for (const [name, value] of Object.entries({
  NATS_URL,
  NATS_SUBJECT,
  NATS_QUEUE_GROUP,
  WEBHOOK_URL
})) {
  if (!value) {
    throw new Error(`Missing required configuration: ${name}`)
  }
}

new URL(WEBHOOK_URL)

async function sendToWebhook(event) {
  const todo = event.todo

  if (!todo || typeof todo.content !== 'string') {
    throw new Error('NATS message has no valid todo')
  }

  if (!['created', 'updated', 'deleted'].includes(event.action)) {
    throw new Error(`Unknown todo event: ${event.action}`)
  }

  const payload = {
    user: 'bot',
    message: `Todo ${event.action}: ${todo.content} (id ${todo.id})`
  }

  const response = await fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000)
  })

  if (!response.ok) {
    const responseText = await response.text()
    throw new Error(
      `Webhook returned HTTP ${response.status}: ${responseText.slice(0, 300)}`
    )
  }
}

async function main() {
  const natsConnection = await connect({ servers: NATS_URL })
  const subscription = natsConnection.subscribe(NATS_SUBJECT, {
    queue: NATS_QUEUE_GROUP
  })

  console.log(
    `Listening on ${NATS_SUBJECT} in queue group ${NATS_QUEUE_GROUP}`
  )

  for await (const message of subscription) {
    try {
      const event = JSON.parse(stringCodec.decode(message.data))
      await sendToWebhook(event)
      console.log(
        `[BROADCAST_SENT] action=${event.action} todoId=${event.todo.id}`
      )
    } catch (error) {
      console.error('Could not forward NATS message:', error.message)
    }
  }
}

main().catch(error => {
  console.error('Broadcaster stopped:', error)
  process.exit(1)
})