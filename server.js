// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { initial, change, advance } from './queue.js'

import { join } from 'node:path'
import { dataDir, demo, loadSite } from './config.js'
import { accessControl, authorize } from './access.js'
import { snapshot } from './representation.js'
process.umask(0o077)
const site = loadSite()
const access = accessControl(demo)
const port = Number(process.env.PORT || (demo ? 4320 : 4321))
const origin = process.env.PUBLIC_ORIGIN
if (origin && (demo || new URL(origin).origin !== origin || !origin.startsWith('https://')))
  throw Error('正式服务 PUBLIC_ORIGIN 仅接受 HTTPS 来源，不带末尾斜线')
const db = new DatabaseSync(demo ? ':memory:' : join(dataDir, 'queue.sqlite'))
db.exec('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, doc TEXT NOT NULL)')
const read = db.prepare('SELECT doc FROM state WHERE id=1')
const save = db.prepare('INSERT OR REPLACE INTO state VALUES (1,?)')
if (!read.get()) save.run(JSON.stringify(initial(demo)))
const clients = new Set()
const publish = () => {
  for (const peer of clients) peer.write('data: sync\n\n')
}
let scheduled = true
function persist(q) {
  save.run(JSON.stringify(q))
  scheduled = !!q.rules?.automatic || q.tickets.some((t) => t.timeoutAt || t.expireAt)
}
function runRules() {
  if (!scheduled) return
  db.exec('BEGIN IMMEDIATE')
  try {
    const q = JSON.parse(read.get().doc)
    const changed = advance(q)
    if (changed) persist(q)
    else scheduled = !!q.rules?.automatic || q.tickets.some((t) => t.timeoutAt || t.expireAt)
    db.exec('COMMIT')
    if (changed) publish()
  } catch (err) {
    db.exec('ROLLBACK')
    console.error('规则处理失败', err.message)
  }
}
runRules()
setInterval(runRules, 1000).unref()
const files = {
  '/': 'index.html',
  '/app.js': 'app.js',
  '/hall.js': 'hall.js',
  '/hall.css': 'hall.css',
  '/style.css': 'style.css',
  '/wind.css': 'wind.css',
  '/console.css': 'console.css',
  '/fonts/aliyun-wind.woff2': 'fonts/aliyun-wind.woff2',
  '/fonts/aliyun-wind-icons.woff2': 'fonts/aliyun-wind-icons.woff2',
  '/brand/logo.jpg': 'brand/logo.jpg',
}
const mime = {
  jpg: 'image/jpeg',
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
}
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
  )
  res.setHeader('X-Content-Type-Options', 'nosniff')
  const send = (status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(data))
  }
  const host = req.headers.host
  if (
    origin
      ? host !== new URL(origin).host
      : !['127.0.0.1', 'localhost'].some((name) => host === name + ':' + port)
  )
    return send(403, {})
  const url = req.url.split('?')[0]
  if (url === '/health' && req.method === 'GET') return send(200, { ok: true })
  const cookies = []
  function cookie(name, value, seconds) {
    cookies.push(
      name +
        '=' +
        value +
        '; Path=/; Max-Age=' +
        seconds +
        '; HttpOnly; SameSite=Strict' +
        (origin ? '; Secure' : ''),
    )
    res.setHeader('Set-Cookie', cookies)
  }
  const prefix = demo ? 'queueDemo' : 'queueDesk'
  const getCookie = (key, pattern) =>
    req.headers.cookie?.match(new RegExp('(?:^|; *)' + prefix + key + '=(' + pattern + ')(?:;|$)'))?.[1]
  let owner = getCookie('Visitor', '[a-f0-9-]{36}')
  if (!owner) {
    owner = randomUUID()
    if (url === '/' || url === '/state' || req.method === 'POST')
      cookie(prefix + 'Visitor', owner, 2592000)
  }
  const session = getCookie('Session', '[a-zA-Z0-9_-]{43}')
  const project = (q) => snapshot(q, owner, access.role(session), site, demo)
  try {
    if (req.method === 'GET') {
      if (Object.hasOwn(files, url)) {
        const file = files[url]
        const buf = readFileSync(new URL('./public/' + file, import.meta.url))
        res.writeHead(200, {
          'Content-Type': file.endsWith('.woff2')
            ? 'font/woff2'
            : mime[file.split('.').pop()] + '; charset=utf-8',
        })
        return res.end(buf)
      }
      if (url === '/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'keep-alive' })
        res.write('data: sync\n\n')
        clients.add(res)
        res.on('close', () => clients.delete(res))
        return
      }
      if (url === '/state') return send(200, project(JSON.parse(read.get().doc)))
    }
    if (req.method !== 'POST' || !['/change', '/login', '/logout'].includes(url)) return send(404, {})
    if (
      req.headers.origin !== (origin || 'http://' + host) ||
      req.headers['content-type'] !== 'application/json'
    )
      return send(403, {})
    req.setEncoding('utf8')
    let raw = ''
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 2048) return send(413, {})
    }
    const body = JSON.parse(raw)
    if (!body || typeof body !== 'object') return send(400, {})
    if (url === '/login') {
      const result = access.login(body.key, req.socket.remoteAddress, session)
      if (result.error) return send(result.status, { error: result.error })
      cookie(prefix + 'Session', result.session, result.seconds)
      return send(200, { ok: true })
    }
    if (url === '/logout') {
      access.logout(session)
      cookie(prefix + 'Session', '', 0)
      return send(200, { ok: true })
    }
    if (!authorize(access.role(session), body.op, body.desk, demo))
      return send(403, { error: '无操作权限' })
    runRules()
    // No await inside the write transaction. Match the exact ticket from the operator's screen.
    db.exec('BEGIN IMMEDIATE')
    let q
    try {
      q = change(JSON.parse(read.get().doc), body, owner, site)
      persist(q)
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      return send(409, { error: e.message })
    }
    send(200, project(q))
    publish()
  } catch {
    send(400, { error: '请求处理失败' })
  }
})
setInterval(() => {
  for (const peer of clients) peer.write(': keepalive\n\n')
}, 15000).unref()
server.listen(port, !demo && process.env.CONTAINER_BIND === '1' ? '0.0.0.0' : '127.0.0.1', () =>
  console.log('http://127.0.0.1:' + port),
)
