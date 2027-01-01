/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { parseEnv } from 'node:util'
const dir = 'review/enterprise'
mkdirSync(dir, { recursive: true })
if (!process.env.QUEUE_TEST_ENV) throw Error('请指定专用测试卷对应的 QUEUE_TEST_ENV')
const conf = parseEnv(readFileSync(process.env.QUEUE_TEST_ENV, 'utf8'))
const base = 'http://127.0.0.1:' + Number(conf.WEB_PORT)
const b = await chromium.launch({ channel: process.env.CHANNEL || 'msedge' })
const errors = []
let checks = 0
try {
  const page = async (hash, width = 1366) => {
    const p = await b.newPage({
      viewport: { width, height: 850 },
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
      reducedMotion: 'reduce',
    })
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(8500)
    await p.goto(base + '/' + hash)
    return p
  }
  const shot = async (p, name) => {
    await p.evaluate(() => document.fonts.ready)
    await p.mouse.move(1, 1)
    await p.screenshot({ path: dir + '/' + name + '.png', fullPage: true })
  }
  const api = async (p, path, data, status = 200) => {
    const r = data
      ? await p.request.post(base + '/api/' + path, { data, headers: { 'X-Queue': '1' } })
      : await p.request.get(base + '/api/' + path)
    assert.equal(r.status(), status, path + ' ' + (data?.op || '') + ' ' + r.status())
    checks++
    if (path.startsWith('export')) return r.text()
    return r.json()
  }
  const admin = await page('#desk')
  const guest = await page('#phone', 390)
  const state = (p) => api(p, 'state')
  const change = (p, op, fields = {}, status = 200) =>
    api(p, 'change', { op, epoch, desk: '01', ...fields }, status)
  await admin.waitForSelector('#username')
  await shot(admin, 'login')
  assert.equal((await api(guest, 'health')).status, 'UP')
  const { epoch, dates } = await state(guest)
  await api(guest, 'directory', null, 403)
  await change(guest, 'next', {}, 403)
  const denied = await guest.request.post(base + '/api/change', {
    data: { epoch, op: 'take', service: 'A' },
  })
  assert.equal(denied.status(), 403)
  await admin.fill('#username', 'admin')
  await admin.fill('#key', conf.ADMIN_PASSWORD)
  await admin.click('#login button')
  await admin.waitForSelector('#search')
  assert.equal((await state(admin)).role, 'admin')
  assert.equal((await state(admin)).tickets.length, 0, '需要全新测试库')
  const id = randomBytes(4).toString('hex'),
    login = 'desk' + id,
    pwd = randomBytes(15).toString('hex')
  for (const permission of ['rules', 'export'])
    await api(admin, 'directory', { kind: 'roles', title: '权限测试', grants: [permission] }, 400)
  const edit = (data) => api(admin, 'directory', data)
  await edit({ kind: 'orgs', title: '接待组' + id })
  await edit({ kind: 'roles', title: '受理岗' + id, grants: ['desk'] })
  let directory = await api(admin, 'directory')
  const org = directory.orgs.find((x) => x.title.endsWith(id)).id,
    role = directory.roles.find((x) => x.title.endsWith(id)).id
  const staff = { kind: 'accounts', key: login, title: '测试专员', role, org, enabled: true, desk: '01' }
  await edit({ ...staff, password: pwd })
  await api(admin, 'directory', { ...staff, password: pwd }, 400)
  await api(admin, 'directory', { kind: 'orgs', key: String(org), remove: true }, 409)
  const employee = await page('#desk'),
    other = await page('#phone', 360)
  await api(employee, 'login', { login, password: pwd })
  await api(employee, 'directory', null, 403)
  await api(employee, 'audit', null, 403)
  await change(employee, 'pause', { desk: '02' }, 403)
  await change(employee, 'rules', {}, 403)
  const changedSite = (await state(admin)).site
  changedSite.hours = '09:00–17:00'
  await api(admin, 'site', changedSite)
  assert.equal((await state(guest)).site.hours, changedSite.hours)
  await api(employee, 'site', changedSite, 403)
  await api(admin, 'site', { ...changedSite, name: '<b>测试</b>' }, 409)
  await change(admin, 'empty', {}, 403)
  await change(admin, 'demo', {}, 403)
  await guest.locator('[data-do=take][data-id=A]').click()
  await guest.waitForURL('**/#phone/mine')
  const ticket = (await state(guest)).tickets.find((x) => x.mine)
  assert(ticket)
  await change(other, 'cancel', { id: ticket.id }, 409)
  assert(!JSON.stringify(await state(other)).includes(ticket.id))
  await change(employee, 'next', { id: ticket.id })
  await guest.getByText('请到 01 号窗口').first().waitFor()
  await shot(guest, 'call')
  await change(employee, 'recall', { id: ticket.id })
  await change(employee, 'missed', { id: ticket.id, calls: 1 }, 409)
  await change(employee, 'serve', { id: ticket.id })
  await change(employee, 'done', { id: ticket.id })
  await change(guest, 'rate', { id: ticket.id, rating: 5 })
  await change(guest, 'rate', { id: ticket.id, rating: 1 }, 409)
  const ticket2 = (await change(other, 'take', { service: 'B' })).tickets.find((x) => x.mine)
  await change(admin, 'next', { id: ticket2.id, desk: '02' })
  await change(admin, 'missed', { id: ticket2.id, desk: '02', calls: 1 })
  const when = dates[0],
    range = '?from=' + when + '&to=' + when
  await change(guest, 'take', { service: 'D', day: dates[1] })
  await change(guest, 'cancel', { id: (await state(guest)).tickets.at(-1).id })
  await edit({ ...staff, existing: true, enabled: false })
  await change(employee, 'next', {}, 403)
  assert.equal((await state(employee)).role, 'guest')
  await edit({ ...staff, existing: true, enabled: true })
  assert.equal((await state(employee)).role, 'guest')
  await edit({ ...staff, existing: true, remove: true })
  await edit({ kind: 'roles', key: String(role), remove: true })
  await edit({ kind: 'orgs', key: String(org), remove: true })
  const revenue = await api(admin, 'stats' + range)
  assert(revenue.some((x) => x.phase === 'done' && Number(x.score) === 5))
  assert((await api(admin, 'export' + range)).includes('done'))
  await api(other, 'export' + range, null, 403)
  assert((await api(admin, 'audit')).some((x) => x.action_name === 'recall'))
  console.log('OK 身份、会话撤销、部门和角色、业务参数、拒绝越权、过号冲突、评分、报表')
  const menu = async (k) => {
    await admin.click('[data-menu=' + k + ']')
    await admin.locator('[data-menu=' + k + '].active').waitFor()
  }
  await admin.goto(base + '/admin.html')
  await admin.waitForSelector('.metrics')
  await menu('menus')
  await admin.locator('tbody tr').first().getByText('编辑').click()
  await admin.locator('dialog input[type=number]').fill('9')
  await admin.locator('dialog .primary').click()
  await admin.getByText('已保存').waitFor()
  await menu('roles')
  await admin.locator('tbody tr').nth(1).getByText('编辑').click()
  await shot(admin, 'role')
  await admin.keyboard.press('Escape')
  await menu('orgs')
  await admin.locator('.heading .primary').click()
  await admin.locator('dialog input').fill('综合服务组')
  await admin.locator('dialog .primary').click()
  await admin.getByRole('button', { name:'综合服务组',exact:true }).waitFor()
  await menu('accounts')
  await admin.locator('.heading .primary').click()
  const form = admin.locator('dialog')
  await form.getByLabel('员工账号').fill(login)
  await form.getByLabel('名称').fill('测试专员')
  await form.getByLabel('密码').fill(pwd)
  await form.locator('.primary').click()
  await admin.getByRole('button', { name: '测试专员', exact: true }).waitFor()
  await api(employee, 'login', { login, password: pwd })
  await employee.reload()
  await employee.waitForSelector('#search')
  assert.equal(await employee.locator('[data-do=settings],[data-do=switch]').count(), 0)
  await edit({ ...staff, org: 1, role: 2, existing: true, remove: true })
  await menu('orgs')
  await admin.getByRole('button', { name:'综合服务组',exact:true }).waitFor()
  await admin.locator('tr', { hasText: '综合服务组' }).getByText('删除').click()
  await form.locator('.primary').click()
  await admin.getByText('已删除').waitFor()
  await admin.goto(base + '/#desk')
  await admin.waitForSelector('#search')
  for (const service of 'ABACADBCACDA') {
    await change(admin, 'assist', { service })
  }
  const queued = (await state(admin)).tickets.filter((t) => t.status === 'waiting' && t.day === when)
  const race = await Promise.all(
    ['01', '02', '03'].map((desk) =>
      admin.request.post(base + '/api/change', {
        headers: { 'X-Queue': '1' },
        data: { epoch, desk, op: 'next', id: queued[0].id },
      }),
    ),
  )
  assert.deepEqual(race.map((r) => r.status()).sort(), [200, 409, 409])
  const winner = ['01', '02', '03'][race.findIndex((r) => r.status() === 200)]
  if (winner !== '01') {
    await admin.locator('[data-do=switch]').click()
    await admin.locator('[data-do=choose][data-id="' + winner + '"]').click()
  }
  await admin.locator('.current [data-do=recall]').waitFor()
  await admin.reload()
  await admin.locator('#search').waitFor()
  await shot(admin, 'desk')
  const screen = await page('#screen')
  await screen.locator('.route strong').first().waitFor()
  await shot(screen, 'screen')
  await other.goto(base + '/#phone')
  await other.waitForSelector('.hall-service')
  await shot(other, 'phone')
  await admin.goto(base + '/admin.html')
  for (const [k, el] of Object.entries({
    stats: '.metrics',
    site: '.business',
    accounts: 'tbody tr',
    orgs: 'tbody tr',
    menus: 'tbody tr',
    audit: 'tbody tr',
    roles: 'tbody tr',
  })) {
    await menu(k)
    await admin.locator(el).first().waitFor()
    if (k === 'stats') await admin.getByText('14', { exact: true }).first().waitFor()
    if (['site', 'stats', 'accounts'].includes(k)) await shot(admin, k)
    for (const width of [320, 390, 768, 1366]) {
      await admin.setViewportSize({ width, height: 850 })
      assert(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth), k + width)
      assert(
        await admin
          .locator('nav button')
          .evaluateAll((nodes) => nodes.every((n) => n.scrollWidth <= n.clientWidth + 1)),
        '导航文字不应重叠',
      )
      if (k === 'stats' && width === 390) await shot(admin, 'mobile')
    }
  }
  for (const t of (await state(admin)).tickets.filter((t) => t.status === 'calling'))
    await change(admin, 'done', { id: t.id, desk: t.desk })
  const ruleState = await state(admin)
  const rules = { ...ruleState.rules, automatic: true }
  await change(admin, 'rules', { rules, ruleVersion: ruleState.ruleVersion })
  await screen.waitForFunction(
    () => [...document.querySelectorAll('.desks b')].every((x) => /^[ABCD]/.test(x.textContent)),
    null,
    { timeout: 10000 },
  )
  const auto = await state(admin)
  assert.equal(auto.tickets.filter((t) => t.status === 'calling').length, 3)
  await change(admin, 'rules', { rules: { ...rules, automatic: false }, ruleVersion: auto.ruleVersion })
  await api(admin, 'logout', {})
  await api(admin, 'audit', null, 403)
  assert.deepEqual(errors, [])
  console.log(
    'OK MySQL 争抢同一队首只成功一次，三窗口自动叫号、Vue 管理、7 页 × 4 宽度；已核对接口状态',
    checks,
  )
} finally {
  await b.close()
}
