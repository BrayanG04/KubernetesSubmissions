const http = require('http')
const https = require('https')
const fs = require('fs')
const path = require('path')

const PORT = process.env.PORT || 3000
const CACHE_DIR = '/usr/src/app/files/todo-image'
const IMAGE_PATH = path.join(CACHE_DIR, 'current-image')
const METADATA_PATH = path.join(CACHE_DIR, 'metadata.json')
const CACHE_TTL_MS = 10 * 60 * 1000

fs.mkdirSync(CACHE_DIR, { recursive: true })

let refreshPromise = null

function downloadImage(url, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https:') ? https : http

    const request = client.get(url, (response) => {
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
      response.on('data', (chunk) => chunks.push(chunk))
      response.on('end', () => {
        const image = Buffer.concat(chunks)
        if (image.length === 0) return reject(new Error('Downloaded image is empty'))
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
    const image = await downloadImage('https://picsum.photos/1200')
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

  // Once the cache has expired, allow the old image for one final request.
  if (!metadata.staleServed) {
    writeMetadata({ ...metadata, staleServed: true })
    console.log('Serving the expired cached image one final time')
    return fs.readFileSync(IMAGE_PATH)
  }

  // The request after that final stale response fetches and stores a new image.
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
      h1 { margin: 28px 0 36px; font-size: clamp(2.5rem, 6vw, 3.5rem); }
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
      .todo-input:focus { box-shadow: 0 0 0 3px rgba(76,175,80,.15); }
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
      h2 { margin: 0 0 30px; font-size: 2.3rem; }
      .todo-list { width: 100%; margin: 0 auto; padding: 0; list-style: none; text-align: left; }
      .todo-list li {
        margin: 0 0 16px;
        padding: 23px 26px;
        min-height: 80px;
        border-left: 6px solid #4caf50;
        border-radius: 6px;
        background: #f8f8f8;
        box-shadow: 0 2px 5px rgba(0,0,0,.12);
        color: #111;
        font-size: 1.35rem;
      }
      footer { margin-top: 42px; color: #666; font-size: 1rem; }
      @media (max-width: 600px) {
        body { padding-top: 20px; }
        .todo-form { gap: 8px; margin-top: 55px; }
        .todo-input { height: 58px; font-size: 1rem; }
        .send-button { min-width: 88px; padding: 0 12px; font-size: 1rem; }
        .todo-list li { padding: 20px; font-size: 1.1rem; }
      }
    </style>
  </head>
  <body>
    <h1>Todo App</h1>
    <img class="random-image" src="/image" alt="Random image from Lorem Picsum">

    <form class="todo-form" id="todo-form">
      <input
        class="todo-input"
        id="todo-content"
        type="text"
        maxlength="140"
        placeholder="Enter a new todo (max 140 characters)"
        aria-label="New todo"
        required
      >
      <button class="send-button" type="submit">Send</button>
    </form>

    <p id="todo-message" role="status" aria-live="polite"></p>
    <h2>Todos</h2>
    <ul class="todo-list" id="todo-list"></ul>
    <footer>DevOps with Kubernetes 2026</footer>

    <script>
      const form = document.getElementById('todo-form')
      const input = document.getElementById('todo-content')
      const list = document.getElementById('todo-list')
      const message = document.getElementById('todo-message')

      function renderTodos(todos) {
        list.replaceChildren()
        for (const todo of todos) {
          const item = document.createElement('li')
          item.textContent = todo.content
          list.appendChild(item)
        }
      }

      async function loadTodos() {
        const response = await fetch('/todos')
        if (!response.ok) throw new Error('Could not load todos')
        renderTodos(await response.json())
      }

      form.addEventListener('submit', async (event) => {
        event.preventDefault()
        const content = input.value.trim()
        if (!content || content.length > 140) return

        message.textContent = ''
        try {
          const response = await fetch('/todos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content })
          })
          const result = await response.json()
          if (!response.ok) throw new Error(result.error || 'Could not create todo')
          input.value = ''
          await loadTodos()
        } catch (error) {
          message.textContent = error.message
        }
      })

      loadTodos().catch(error => { message.textContent = error.message })
    </script>
  </body>
</html>`

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    return res.end(page)
  }

  if (req.method === 'GET' && req.url === '/image') {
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

  if (req.method === 'GET' && req.url === '/health') {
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
