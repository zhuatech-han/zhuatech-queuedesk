// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  copyFileSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { chromium } from 'playwright'
const root = mkdtempSync(join(tmpdir(), 'queuedesk-'))
const config = JSON.parse(readFileSync('site.json', 'utf8'))
config.serviceLimits.A = 2
config.name = '测试服务中心'
const env = {
  ...process.env,
  PUBLIC_ORIGIN: '',
  CONTAINER_BIND: '0',
  PORT: '45323',
  QUEUE_DATA: join(root, 'data'),
  QUEUE_SITE: join(root, 'site.json'),
  QUEUE_BACKUPS: join(root, 'copies'),
}
writeFileSync(env.QUEUE_SITE, JSON.stringify(config))
mkdirSync('review', { recursive: true })
const base = 'http://127.0.0.1:' + env.PORT
const run = (...args) => execFileSync(process.execPath, args, { env, encoding: 'utf8' })
let browser, server
async function start() {
  server = spawn(process.execPath, ['server.js'], { env, stdio: ['ignore', 'pipe', 'inherit'] })
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => {
      throw Error('Service failed to start')
    }),
  ])
}
async function stop() {
  if (!server || server.exitCode !== null || server.signalCode) return
  const closed = once(server, 'exit')
  server.kill()
  await closed
}
try {
  const keys = JSON.parse(run('scripts/setup.js', '--json'))
  assert(!readFileSync(join(env.QUEUE_DATA, 'access.json'), 'utf8').includes(keys.admin))
  await start()
  browser = await chromium.launch({ channel: process.env.CHANNEL || 'msedge' })
  const errors = []
  async function page(route, width) {
    const p = await browser.newPage({ viewport: { width, height: 840 }, locale: 'zh-CN' })
    p.setDefaultTimeout(6000)
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(base + '/#' + route)
    await p.locator('body[data-view]').waitFor()
    return p
  }
  const guest = await page('phone', 390),
    other = await page('phone', 360),
    desk = await page('desk', 1366),
    admin = await page('desk', 320)
  const read = async (p) => (await p.request.get(base + '/state')).json()
  const { epoch, role, tickets } = await read(guest)
  assert.equal(role, 'guest')
  assert.equal(tickets.length, 0)
  async function post(p, path, data, status = 200, origin = base) {
    const r = await p.request.post(base + path, { headers: { Origin: origin }, data })
    assert.equal(r.status(), status, path + ' ' + (data.op || ''))
    return r.json()
  }
  const change = (p, op, fields = {}, status) =>
    post(p, '/change', { op, epoch, desk: '01', ...fields }, status)
  await post(desk, '/login', { key: 'wrong' }, 401)
  await post(guest, '/change', { op: 'take', epoch, service: 'A' }, 403, 'https://other.invalid')
  await change(guest, 'next', {}, 403)
  await change(guest, 'take', { service: ['A'] }, 409)
  assert.equal((await guest.request.get(base + '/data/access.json')).status(), 404)
  await guest.getByText('选择排队日期').click()
  await guest.locator('.hall-days').waitFor()
  await guest.locator('[data-do=take][data-id=A]').click()
  await guest.waitForURL('**/#phone/mine')
  const { id } = (await read(guest)).tickets[0]
  assert.equal((await read(other)).tickets.length, 0)
  await change(other, 'cancel', { id }, 409)
  const second = await change(other, 'take', { service: 'A' })
  assert.equal(second.tickets[0].ahead, 1)
  assert.equal(second.tickets.length, 1)
  await desk.screenshot({ path: 'review/login.png' })
  for (const [p, key] of [
    [desk, keys['01']],
    [admin, keys.admin],
  ]) {
    await p.fill('#key', key)
    await p.click('#login button')
    await p.locator('#search').waitFor()
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  assert.equal(await desk.locator('[data-do=settings],[data-do=switch]').count(), 0)
  await admin.click('[data-do=settings]')
  assert.equal(await admin.locator('[data-do=empty],[data-do=demo]').count(), 0)
  await change(admin, 'empty', {}, 403)
  await change(desk, 'rules', {}, 403)
  await change(desk, 'assist', { service: 'A' }, 409)
  await change(desk, 'next', { id, desk: '02' }, 403)
  await change(desk, 'next', { id })
  const shown = await read(other)
  assert(!JSON.stringify(shown).includes(id))
  assert.equal(shown.log.length, 0)
  await change(desk, 'recall', { id })
  await change(desk, 'missed', { id, calls: 1 }, 409)
  await change(desk, 'serve', { id })
  await change(desk, 'done', { id })
  await change(other, 'rate', { id, rating: 1 }, 409)
  await guest.goto(base + '/#phone/done')
  await guest.getByText('评价', { exact: true }).click()
  await guest.getByText('5 分', { exact: true }).click()
  await guest.getByText('已评 5 分').waitFor()
  await change(guest, 'rate', { id, rating: 3 }, 409)
  assert.equal((await read(other)).ratings.A.sum, 5)
  await desk.click('[data-do=logout]')
  await desk.waitForSelector('#login')
  await change(desk, 'next', { id }, 403)
  run('scripts/backup.js')
  const copy = join(env.QUEUE_BACKUPS, readdirSync(env.QUEUE_BACKUPS)[0])
  await stop()
  const fresh = JSON.parse(run('scripts/setup.js', '01', '--json'))
  await start()
  await post(desk, '/login', { key: keys['01'] }, 401)
  await post(desk, '/login', { key: fresh['01'] })
  assert.equal((await read(admin)).role, 'guest')
  assert.equal((await read(guest)).tickets[0].rating, 5)
  await stop()
  env.QUEUE_DATA = join(root, 'restore')
  run('scripts/setup.js', '--json')
  copyFileSync(copy, join(env.QUEUE_DATA, 'queue.sqlite'))
  await start()
  assert.equal((await read(guest)).tickets[0].rating, 5)
  assert.deepEqual(errors, [])
  console.log(
    'OK 正式空库、登录、窗口隔离、名额、访客隐私、重呼冲突、评价、退出、密钥更新、重启及备份恢复',
  )
} finally {
  await browser?.close()
  await stop()
  rmSync(root, { recursive: true, force: true })
}
