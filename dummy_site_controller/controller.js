const fs = require('node:fs')
const https = require('node:https')

const API_HOST = process.env.KUBERNETES_SERVICE_HOST || 'kubernetes.default.svc'
const API_PORT = Number(process.env.KUBERNETES_SERVICE_PORT_HTTPS || 443)
const API_ROOT = '/apis/stable.dwk/v1'
const TOKEN_PATH = '/var/run/secrets/kubernetes.io/serviceaccount/token'
const CA_PATH = '/var/run/secrets/kubernetes.io/serviceaccount/ca.crt'
const token = fs.readFileSync(TOKEN_PATH, 'utf8').trim()
const ca = fs.readFileSync(CA_PATH)

function apiRequest(method, apiPath, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body))
    const request = https.request({
      hostname: API_HOST,
      port: API_PORT,
      path: apiPath,
      method,
      ca,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(payload ? {
          'Content-Type': 'application/json',
          'Content-Length': payload.length
        } : {})
      }
    }, response => {
      let responseBody = ''
      response.setEncoding('utf8')
      response.on('data', chunk => { responseBody += chunk })
      response.on('end', () => {
        const status = response.statusCode || 500
        if (status < 200 || status >= 300) {
          if (status === 409) return resolve(null)
          return reject(new Error(`${method} ${apiPath}: HTTP ${status}: ${responseBody.slice(0, 500)}`))
        }
        if (!responseBody) return resolve(null)
        try {
          resolve(JSON.parse(responseBody))
        } catch (error) {
          reject(error)
        }
      })
    })

    request.on('error', reject)
    request.setTimeout(30000, () => request.destroy(new Error('Kubernetes API request timed out')))
    if (payload) request.write(payload)
    request.end()
  })
}

function resourceName(name) {
  const prefix = `ds-${name.toLowerCase().replace(/[^a-z0-9-]/g, '-')}`
  if (prefix.length <= 63) return prefix.replace(/-+$/, '')
  return `${prefix.slice(0, 54).replace(/-+$/, '')}-${Buffer.from(name).toString('hex').slice(0, 8)}`
}

function ownerReference(site) {
  return [{
    apiVersion: 'stable.dwk/v1',
    kind: 'DummySite',
    name: site.metadata.name,
    uid: site.metadata.uid,
    controller: true
  }]
}

async function createSiteResources(site) {
  const siteName = site.metadata.name
  const namespace = site.metadata.namespace || 'default'
  const baseName = resourceName(siteName)
  const url = new URL(site.spec?.website_url)
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('website_url must use http or https')
  }

  console.log(`Fetching ${url.href} for DummySite ${namespace}/${siteName}`)
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error(`Website returned HTTP ${response.status}`)

  let html = await response.text()
  if (Buffer.byteLength(html, 'utf8') > 900 * 1024) {
    throw new Error('Downloaded HTML is larger than the 900 KiB ConfigMap limit')
  }
  const baseTag = `<base href="${url.href.replaceAll('"', '&quot;')}">`
  if (/<head(?:\s[^>]*)?>/i.test(html)) {
    html = html.replace(/<head(\s[^>]*)?>/i, match => `${match}\n${baseTag}`)
  } else {
    html = `<!doctype html><html><head>${baseTag}</head><body>${html}</body></html>`
  }

  const labels = { app: baseName }
  const ownerReferences = ownerReference(site)
  const configMapName = `${baseName}-html`

  await apiRequest('POST', `/api/v1/namespaces/${encodeURIComponent(namespace)}/configmaps`, {
    apiVersion: 'v1',
    kind: 'ConfigMap',
    metadata: { name: configMapName, namespace, labels, ownerReferences },
    data: { 'index.html': html }
  })

  await apiRequest('POST', `/apis/apps/v1/namespaces/${encodeURIComponent(namespace)}/deployments`, {
    apiVersion: 'apps/v1',
    kind: 'Deployment',
    metadata: { name: baseName, namespace, labels, ownerReferences },
    spec: {
      replicas: 1,
      selector: { matchLabels: labels },
      template: {
        metadata: { labels },
        spec: {
          containers: [{
            name: 'nginx',
            image: 'nginx:1.27-alpine',
            ports: [{ name: 'http', containerPort: 80 }],
            volumeMounts: [{ name: 'website', mountPath: '/usr/share/nginx/html', readOnly: true }],
            resources: {
              requests: { cpu: '25m', memory: '32Mi' },
              limits: { cpu: '200m', memory: '128Mi' }
            }
          }],
          volumes: [{ name: 'website', configMap: { name: configMapName } }]
        }
      }
    }
  })

  await apiRequest('POST', `/api/v1/namespaces/${encodeURIComponent(namespace)}/services`, {
    apiVersion: 'v1',
    kind: 'Service',
    metadata: { name: baseName, namespace, labels, ownerReferences },
    spec: {
      type: 'ClusterIP',
      selector: labels,
      ports: [{ name: 'http', port: 80, targetPort: 'http' }]
    }
  })

  console.log(`Created ${namespace}/${baseName}; access it with kubectl port-forward service/${baseName} 8080:80`)
}

async function listSites() {
  const result = await apiRequest('GET', `${API_ROOT}/dummysites`)
  for (const site of result.items || []) {
    try {
      await createSiteResources(site)
    } catch (error) {
      console.error(`Could not reconcile ${site.metadata.namespace}/${site.metadata.name}: ${error.message}`)
    }
  }
  return result.metadata?.resourceVersion || '0'
}

function watchSites(resourceVersion) {
  return new Promise((resolve, reject) => {
    const apiPath = `${API_ROOT}/dummysites?watch=true&allowWatchBookmarks=true&timeoutSeconds=300&resourceVersion=${encodeURIComponent(resourceVersion)}`
    const request = https.get({
      hostname: API_HOST,
      port: API_PORT,
      path: apiPath,
      ca,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
    }, response => {
      if (response.statusCode !== 200) {
        let message = ''
        response.on('data', chunk => { message += chunk })
        response.on('end', () => reject(new Error(`Watch returned HTTP ${response.statusCode}: ${message.slice(0, 500)}`)))
        return
      }

      let pending = ''
      response.setEncoding('utf8')
      response.on('data', chunk => {
        pending += chunk
        const lines = pending.split('\n')
        pending = lines.pop() || ''
        for (const line of lines) {
          if (!line.trim()) continue
          try {
            const event = JSON.parse(line)
            if (event.type === 'ERROR') {
              reject(new Error(`Watch error: ${JSON.stringify(event.object)}`))
              request.destroy()
              return
            }
            if (event.type === 'ADDED' || event.type === 'MODIFIED') {
              createSiteResources(event.object).catch(error => {
                console.error(`Could not reconcile DummySite: ${error.message}`)
              })
            }
          } catch (error) {
            console.error(`Could not parse watch event: ${error.message}`)
          }
        }
      })
      response.on('end', resolve)
      response.on('error', reject)
    })
    request.on('error', reject)
  })
}

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))

async function main() {
  console.log('DummySite controller started')
  while (true) {
    try {
      const resourceVersion = await listSites()
      await watchSites(resourceVersion)
    } catch (error) {
      console.error(`Controller watch loop failed: ${error.message}`)
      await delay(5000)
    }
  }
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
