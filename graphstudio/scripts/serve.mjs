import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { root } from './common.mjs'

const args = process.argv.slice(2)
if (args.some(arg => arg !== '--internal')) throw new Error('Usage: npm run preview -- [--internal]')
const internal = args.includes('--internal')
const directory = join(root, internal ? '.internal-dist' : 'dist')
const port = internal ? 4318 : 4317
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }
if (!existsSync(join(directory, 'index.html'))) throw new Error(`Build ${internal ? 'internal' : 'public'} Graphstudio first`)
// Use the same read-only JAR index as the standalone Python launcher. One
// worker owns the open archives. The browser only requests assets in use.
const prefix = '/copycat/mod-resources/'
const pending = []
let worker
function modResource(key, response) {
  if (!/^[a-z0-9_./-]+$/.test(key) || key.includes('..')) return response.writeHead(404).end()
  if (!worker) {
    worker = spawn('python3', ['-B', join(root, 'scripts/create_resources.py')], {stdio:['pipe','pipe','inherit']})
    const child = worker
    const lines = createInterface({input:child.stdout})
    lines.on('line', line => {
      const current = pending.shift()
      if (!current || current.response.destroyed) return
      if (!line) return current.response.writeHead(404).end()
      current.response.writeHead(200, {
        'Content-Type': current.key.endsWith('.png') ? 'image/png' : current.key.endsWith('.json') ? 'application/json' : 'text/plain',
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'
      }).end(Buffer.from(line, 'base64'))
    })
    const unavailable = () => {
      if (worker !== child) return
      worker = null
      lines.close()
      for (const {response} of pending.splice(0)) response.writeHead(503).end()
    }
    child.on('close', unavailable)
    child.on('error', unavailable)
    child.stdin.on('error', unavailable)
  }
  pending.push({key, response})
  worker.stdin.write(key + '\n')
}
const server = createServer((request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
    if (path.startsWith(prefix)) return modResource(path.slice(prefix.length), response)
    const localProject = path === '/lua-projects/cc-mek-scada.json'
    let file = localProject ? join(root,'.cache/lua-projects/cc-mek-scada.json') : resolve(directory, `.${path}`)
    if (!localProject && file !== directory && !file.startsWith(directory + sep)) { response.writeHead(403).end(); return }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    if (!existsSync(file) || !statSync(file).isFile()) { response.writeHead(404).end(); return }
    response.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
    createReadStream(file).pipe(response)
  } catch { response.writeHead(400).end() }
})
server.listen(port, '127.0.0.1', () => console.log(`Graphstudio ${internal ? 'internal' : 'public'}: http://127.0.0.1:${port}/`))
