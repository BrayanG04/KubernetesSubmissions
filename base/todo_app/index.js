const http = require('http')
const https = require('https')
const fs = require('fs')
const path = require('path')

const PORT = Number(process.env.PORT)
const CACHE_DIR = process.env.IMAGE_CACHE_DIR
const IMAGE_SOURCE_URL = process.env.IMAGE_SOURCE_URL
const TODO_API_PATH = process.env.TODO_API_PATH
const IMAGE_ROUTE = process.env.IMAGE_ROUTE
const ROOT_ROUTE = process.env.ROOT_ROUTE
const HEALTH_ROUTE = process.env.HEALTH_ROUTE
const MAX_TODO_LENGTH = Number(process.env.MAX_TODO_LENGTH)
const IMAGE_PATH = path.join(CACHE_DIR, 'current-image')
const METADATA_PATH = path.join(CACHE_DIR, 'metadata.json')
const CACHE_TTL_MS = Number(process.env.IMAGE_CACHE_TTL_MS)

for (const [name, value] of Object.entries({
  PORT,
  CACHE_DIR,
  IMAGE_SOURCE_URL,
  TODO_API_PATH,
  IMAGE_ROUTE,
  ROOT_ROUTE,
  HEALTH_ROUTE,
  MAX_TODO_LENGTH,
  CACHE_TTL_MS
})) {
  if (
    value === undefined ||
    value === '' ||
    (typeof value === 'number' && (!Number.isFinite(value) || value <= 0))
  ) {
    throw new Error(`Missing or invalid required configuration: ${name}`)
  }
}

fs.mkdirSync(CACHE_DIR, { recursive: true })

let refreshPromise = null

function downloadImage(url, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https:') ? https : http

    const request = client.get(url, response => {
      const status = response.statusCode || 0

      if ([301, 302, 303, 307, 308].includes(status) && response.headers.location) {
        response.resume()

        if (redirectsLeft <= 0) {
          return reject(new Error('Too many redirects while downloading image'))
        }

        const nextUrl = new URL(response.headers.location, url).toString()
        return resolve(downloadImage(nextUrl, redirectsLeft - 1))
      }

      if (status < 200 || status >= 300) {
        response.resume()
        return reject(new Error(`Image service returned HTTP ${status}`))
      }

      const chunks = []

      response.on('data', chunk => chunks.push(chunk))
      response.on('end', () => {
        const image = Buffer.concat(chunks)

        if (image.length === 0) {
          return reject(new Error('Downloaded image is empty'))
        }

        resolve(image)
      })
      response.on('error', reject)
    })

    request.setTimeout(30000, () => {
      request.destroy(new Error('Image download timed out'))
    })
    request.on('error', reject)
  })
}

function readMetadata() {
  try {
    return JSON.parse(fs.readFileSync(METADATA_PATH, 'utf8'))
  } catch {
    return null
  }
}

function writeMetadata(metadata) {
  const temporaryPath = `${METADATA_PATH}.tmp`
  fs.writeFileSync(temporaryPath, JSON.stringify(metadata))
  fs.renameSync(temporaryPath, METADATA_PATH)
}

function hasCachedImage() {
  try {
    return fs.statSync(IMAGE_PATH).isFile() && fs.statSync(IMAGE_PATH).size > 0
  } catch {
    return false
  }
}

async function saveNewImage() {
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    const image = await downloadImage(IMAGE_SOURCE_URL)
    const temporaryImagePath = `${IMAGE_PATH}.tmp`

    fs.writeFileSync(temporaryImagePath, image)
    fs.renameSync(temporaryImagePath, IMAGE_PATH)

    const metadata = {
      fetchedAt: Date.now(),
      staleServed: false
    }

    writeMetadata(metadata)
    console.log(`Cached a new image (${image.length} bytes)`)
    return metadata
  })()

  try {
    return await refreshPromise
  } finally {
    refreshPromise = null
  }
}

async function getImageForRequest() {
  if (!hasCachedImage()) {
    await saveNewImage()
    return fs.readFileSync(IMAGE_PATH)
  }

  const metadata = readMetadata()

  if (!metadata || !Number.isFinite(metadata.fetchedAt)) {
    await saveNewImage()
    return fs.readFileSync(IMAGE_PATH)
  }

  const age = Date.now() - metadata.fetchedAt

  if (age < CACHE_TTL_MS) {
    return fs.readFileSync(IMAGE_PATH)
  }

  if (!metadata.staleServed) {
    writeMetadata({ ...metadata, staleServed: true })
    console.log('Serving the expired cached image one final time')
    return fs.readFileSync(IMAGE_PATH)
  }

  await saveNewImage()
  return fs.readFileSync(IMAGE_PATH)
}

const page = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Todo App</title>
    <style>
      * { box-sizing: border-box; }

      body {
        margin: 0;
        padding: 42px 20px 28px;
        font-family: Arial, Helvetica, sans-serif;
        color: #292929;
        background: #fff;
        text-align: center;
      }

      h1 {
        margin: 28px 0 36px;
        font-size: clamp(2.5rem, 6vw, 3.5rem);
      }

      .random-image {
        display: block;
        width: min(330px, 78vw);
        aspect-ratio: 1 / 1;
        object-fit: cover;
        margin: 0 auto;
        border-radius: 13px;
        box-shadow: 0 5px 16px rgba(0,0,0,.12);
      }

      .todo-form {
        display: flex;
        gap: 16px;
        width: min(850px, 92vw);
        margin: 88px auto 48px;
      }

      .todo-input {
        flex: 1;
        min-width: 0;
        height: 70px;
        padding: 0 18px;
        border: 3px solid #4caf50;
        border-radius: 6px;
        font-size: 1.35rem;
        outline: none;
      }

      .todo-input:focus {
        box-shadow: 0 0 0 3px rgba(76,175,80,.15);
      }

      .send-button {
        min-width: 128px;
        padding: 0 25px;
        border: 0;
        border-radius: 7px;
        background: #4caf50;
        color: white;
        font-size: 1.35rem;
        cursor: pointer;
      }

      h2 {
        margin: 0 0 30px;
        font-size: 2.3rem;
      }

      .todo-list {
        width: 100%;
        margin: 0 auto;
        padding: 0;
        list-style: none;
        text-align: left;
      }

      .todo-list li {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 20px;
        margin: 0 0 16px;
        padding: 18px 26px;
        min-height: 80px;
        border-left: 6px solid #4caf50;
        border-radius: 6px;
        background: #f8f8f8;
        box-shadow: 0 2px 5px rgba(0,0,0,.12);
        color: #111;
        font-size: 1.35rem;
      }

      .todo-content {
        flex: 1;
        overflow-wrap: anywhere;
      }

      .todo-list li.is-done {
        border-left-color: #999;
        background: #f1f1f1;
        color: #666;
      }

      .todo-list li.is-done .todo-content {
        text-decoration: line-through;
      }

      .todo-actions {
        display: flex;
        flex: 0 0 auto;
        align-items: center;
        gap: 10px;
      }

      .done-button {
        padding: 12px 20px;
        border: 0;
        border-radius: 7px;
        background: #1976d2;
        color: #fff;
        font-size: 1.05rem;
        cursor: pointer;
      }

      .done-button:hover {
        background: #125ca1;
      }

      .done-button:disabled,
      .delete-button:disabled {
        opacity: .65;
        cursor: wait;
      }

      .done-label {
        color: #2e7d32;
        font-weight: bold;
      }

      .delete-button {
        width: 38px;
        height: 38px;
        border: 0;
        border-radius: 50%;
        background: #df4f4f;
        color: white;
        font-size: 1.5rem;
        line-height: 1;
        cursor: pointer;
      }

      .delete-button:hover {
        background: #c93e3e;
      }

      .break-button {
        display: block;
        margin: 48px auto 0;
        padding: 20px 32px;
        border: 0;
        border-radius: 8px;
        background: #df4f4f;
        color: #fff;
        font-size: 1.35rem;
        cursor: pointer;
      }

      .break-button:hover {
        background: #c93e3e;
      }

      .failure-message {
        width: min(970px, 90vw);
        margin: 48px auto;
        padding: 38px 48px;
        border: 2px solid #efb1b1;
        border-radius: 16px;
        background: #ffebeb;
        color: #942323;
      }

      .failure-message h2 {
        margin: 0 0 28px;
        font-size: clamp(2.5rem, 5vw, 4rem);
      }

      .failure-message p {
        margin: 0;
        font-size: clamp(1.25rem, 2.2vw, 2rem);
      }

      footer {
        margin-top: 42px;
        color: #666;
        font-size: 1rem;
      }

      @media (max-width: 600px) {
        body { padding-top: 20px; }
        .todo-form { gap: 8px; margin-top: 55px; }
        .todo-input { height: 58px; font-size: 1rem; }
        .send-button { min-width: 88px; padding: 0 12px; font-size: 1rem; }
        .todo-list li { padding: 16px; font-size: 1.1rem; }
        .todo-actions { gap: 6px; }
        .done-button { padding: 10px 12px; font-size: .9rem; }
        .delete-button { width: 32px; height: 32px; font-size: 1.2rem; }
        .failure-message { padding: 28px 20px; }
      }
    </style>
  </head>
  <body>
    <h1>Todo App</h1>
    <img class="random-image" src="${IMAGE_ROUTE}" alt="Random image from Lorem Picsum">

    <form class="todo-form" id="todo-form">
      <input
        class="todo-input"
        id="todo-content"
        type="text"
        maxlength="${MAX_TODO_LENGTH}"
        placeholder="Enter a new todo (max 140 characters)"
        aria-label="New todo"
        required
      >
      <button class="send-button" type="submit">Send</button>
    </form>

    <p id="todo-message" role="status" aria-live="polite"></p>
    <h2>Todos</h2>
    <ul class="todo-list" id="todo-list"></ul>

    <button class="break-button" id="break-button" type="button">
      break the app
    </button>

    <section
      id="failure-message"
      class="failure-message"
      role="alert"
      aria-live="assertive"
      hidden
    >
      <h2>System Failure</h2>
      <p>The Todo App is currently unhealthy. Please wait for recovery.</p>
    </section>

    <footer>DevOps with Kubernetes 2026</footer>

    <script>
      const form = document.getElementById('todo-form')
      const input = document.getElementById('todo-content')
      const list = document.getElementById('todo-list')
      const message = document.getElementById('todo-message')
      const breakButton = document.getElementById('break-button')
      const failureMessage = document.getElementById('failure-message')
      const todoApiPath = ${JSON.stringify(TODO_API_PATH)}
      const maxTodoLength = ${MAX_TODO_LENGTH}

      function renderTodos(todos) {
        list.replaceChildren()

        for (const todo of todos) {
          const item = document.createElement('li')
          item.className = todo.done ? 'is-done' : ''

          const content = document.createElement('span')
          content.className = 'todo-content'
          content.textContent = todo.content
          item.appendChild(content)

          const actions = document.createElement('div')
          actions.className = 'todo-actions'

          if (todo.done) {
            const doneLabel = document.createElement('span')
            doneLabel.className = 'done-label'
            doneLabel.textContent = 'Done'
            actions.appendChild(doneLabel)
          } else {
            const doneButton = document.createElement('button')
            doneButton.className = 'done-button'
            doneButton.type = 'button'
            doneButton.textContent = 'Mark done'

            doneButton.addEventListener('click', async () => {
              doneButton.disabled = true
              message.textContent = ''

              try {
                const response = await fetch(
                  todoApiPath + '/' + encodeURIComponent(todo.id),
                  {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ done: true })
                  }
                )

                const result = await response.json()

                if (!response.ok) {
                  throw new Error(result.error || 'Could not update todo')
                }

                await loadTodos()
              } catch (error) {
                message.textContent = error.message
                doneButton.disabled = false
              }
            })

            actions.appendChild(doneButton)
          }

          const deleteButton = document.createElement('button')
          deleteButton.className = 'delete-button'
          deleteButton.type = 'button'
          deleteButton.textContent = '×'
          deleteButton.setAttribute('aria-label', 'Delete todo')

          deleteButton.addEventListener('click', async () => {
            deleteButton.disabled = true
            message.textContent = ''

            try {
              const response = await fetch(
                todoApiPath + '/' + encodeURIComponent(todo.id),
                { method: 'DELETE' }
              )

              const result = await response.json()

              if (!response.ok) {
                throw new Error(result.error || 'Could not delete todo')
              }

              await loadTodos()
            } catch (error) {
              message.textContent = error.message
              deleteButton.disabled = false
            }
          })

          actions.appendChild(deleteButton)
          item.appendChild(actions)
          list.appendChild(item)
        }
      }

      async function loadTodos() {
        const response = await fetch(todoApiPath)

        if (!response.ok) {
          throw new Error('Could not load todos')
        }

        renderTodos(await response.json())
      }

      form.addEventListener('submit', async event => {
        event.preventDefault()

        const content = input.value.trim()

        if (!content || content.length > maxTodoLength) return

        message.textContent = ''

        try {
          const response = await fetch(todoApiPath, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content })
          })

          const result = await response.json()

          if (!response.ok) {
            throw new Error(result.error || 'Could not create todo')
          }

          input.value = ''
          await loadTodos()
        } catch (error) {
          message.textContent = error.message
        }
      })

      breakButton.addEventListener('click', async () => {
        failureMessage.hidden = false

        try {
          await fetch(todoApiPath + '/break', { method: 'POST' })
        } catch (error) {
          console.error('Could not trigger the failure:', error)
        }
      })

      loadTodos().catch(error => {
        message.textContent = error.message
      })
    </script>
  </body>
</html>`

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === ROOT_ROUTE) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    return res.end(page)
  }

  if (req.method === 'GET' && req.url === IMAGE_ROUTE) {
    try {
      const image = await getImageForRequest()

      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Content-Length': image.length,
        'Cache-Control': 'no-store'
      })

      return res.end(image)
    } catch (error) {
      console.error('Unable to get image:', error.message)
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
      return res.end('Image is temporarily unavailable')
    }
  }

  if (req.method === 'GET' && req.url === HEALTH_ROUTE) {
    res.writeHead(200, { 'Content-Type': 'text/plain' })
    return res.end('OK')
  }

  res.writeHead(404)
  res.end('Not found')
})

server.listen(PORT, () => {
  console.log(`Server started on port ${PORT}`)
  console.log(`Persistent image cache: ${CACHE_DIR}`)
})

process.on('SIGTERM', () => {
  console.log('Received SIGTERM; cached image remains on the persistent volume')
  server.close(() => process.exit(0))
})