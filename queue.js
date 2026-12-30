// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { randomUUID } from 'node:crypto'

const services = { A: '个人业务', B: 'VIP业务', C: '申报业务', D: '对公业务' }
const defaults = {
  timeout: 'manual',
  minutes: 5,
  move: 0,
  expiry: 0,
  automatic: false,
  waitMode: 'dynamic',
  fixed: 5,
}
function rulesFor(q) {
  return { ...defaults, ...q.rules }
}
function validateRules(r) {
  check(
    r && ['manual', 'missed', 'cancelled'].includes(r.timeout) && typeof r.automatic === 'boolean',
    '请选择叫号方式',
  )
  check(['dynamic', 'fixed', 'hidden'].includes(r.waitMode), '请选择等待时间模式')
  for (const field of ['minutes', 'move', 'expiry', 'fixed']) {
    const minimum = ['move', 'expiry'].includes(field) ? 0 : 1
    check(
      Number.isInteger(r[field]) && r[field] >= minimum && r[field] <= (field === 'move' ? 99 : 1440),
      '请检查分钟数和后移人数',
    )
  }
  return Object.fromEntries(Object.keys(defaults).map((key) => [key, r[key]]))
}
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' })
/** 按上海日期计算连续七天的可预约日。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function dates(now = Date.now()) {
  return Array.from({ length: 7 }, (_, i) => dateFormat.format(now + i * 86400000))
}
/** 选出当天或更早可叫的等候号。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function ready(q, today = dates()[0]) {
  return q.tickets
    .filter((t) => t.status === 'waiting' && t.day <= today)
    .sort((a, b) => a.day.localeCompare(b.day))
}
export const active = (t) => ['waiting', 'calling'].includes(t.status)
function check(condition, message) {
  if (!condition) throw new Error(message)
}
function record(q, t, label, at = Date.now()) {
  q.log.unshift({ at, label, code: t.code, desk: t.desk })
  q.log.length = Math.min(150, q.log.length)
}
function issue(q, service, owner, at = Date.now(), day = dates()[0]) {
  check(dates().includes(day), '请重新选择排队日期')
  check(typeof service === 'string' && Object.hasOwn(services, service), '请选择业务')
  const code = service + String(++q.seq[service]).padStart(3, '0')
  const t = { id: randomUUID(), code, service, day, at, owner, status: 'waiting', calls: 0, desk: null }
  q.tickets.push(t)
  return t
}
// Older snapshots keep only the latest call. Recover the original from the log when available.
function firstCall(q, t) {
  if (t.firstCalled != null) return t.firstCalled
  if (t.calls === 1) return t.called
  return q.log.find((l) => l.code === t.code && l.label === '呼叫号码')?.at
}
function call(q, t, desk, at = Date.now()) {
  const rules = rulesFor(q)
  delete t.timeoutAt
  if (rules.timeout !== 'manual' && !t.started) {
    t.timeoutAt = at + rules.minutes * 60000
    t.timeoutAction = rules.timeout
  }
  t.status = 'calling'
  t.desk = desk
  t.firstCalled = t.calls ? firstCall(q, t) : at
  t.called = at
  t.calls++
  record(q, t, t.calls > 1 ? '重新呼叫' : '呼叫号码', at)
}
function finish(q, t, status, at = Date.now()) {
  t.status = status
  t.end = at
  record(q, t, status === 'missed' ? '标记过号' : '完成办理', at)
}
function cancel(q, t, reason, now) {
  record(q, { ...t, desk: t.desk || t.lastDesk }, reason, now)
  t.status = 'cancelled'
  t.end = now
  delete t.timeoutAt
  delete t.expireAt
}
function miss(q, t, now) {
  const { move, expiry } = rulesFor(q)
  t.lastDesk = t.desk
  t.missedAt = now
  t.missCount = (t.missCount || 0) + 1
  delete t.timeoutAt
  if (expiry) t.expireAt ??= now + expiry * 60000
  delete t.started
  if (!move) return finish(q, t, 'missed', now)
  const others = q.tickets.filter(
    (x) => x.status === 'waiting' && x.service === t.service && x.day === t.day,
  )
  const after = others.slice(0, move).at(-1)
  if (after) {
    q.tickets.splice(q.tickets.indexOf(t), 1)
    q.tickets.splice(q.tickets.indexOf(after) + 1, 0, t)
  }
  record(q, t, '过号后移 ' + Math.min(move, others.length) + ' 位', now)
  t.status = 'waiting'
  t.desk = null
}
/** 处理已到期的过号及自动叫号动作。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function advance(q, now = Date.now()) {
  let changed = false
  for (const t of [...q.tickets]) {
    if (t.started || ['cancelled', 'done'].includes(t.status)) continue
    if (t.expireAt && t.expireAt <= now && (!t.timeoutAt || t.expireAt <= t.timeoutAt)) {
      cancel(q, t, '过号超时取消', t.expireAt)
      changed = true
    } else if (t.status === 'calling' && t.timeoutAt && t.timeoutAt <= now) {
      if (t.timeoutAction === 'missed') miss(q, t, t.timeoutAt)
      else cancel(q, t, '叫号超时取消', t.timeoutAt)
      if (t.expireAt && t.expireAt <= now) cancel(q, t, '过号超时取消', t.expireAt)
      changed = true
    }
  }
  if (q.rules?.automatic) {
    const list = ready(q, dates(now)[0])
    for (const [key, open] of Object.entries(q.desks)) {
      if (!list.length) break
      if (!open || q.tickets.some((t) => t.status === 'calling' && t.desk === key)) continue
      call(q, list.shift(), key, now)
      changed = true
    }
  }
  if (changed) q.revision = (q.revision || 0) + 1
  return changed
}
/** 建立空队列或带有示例号票的演示队列。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function initial(demo = true) {
  const q = {
    epoch: randomUUID(),
    revision: 0,
    services,
    seq: { A: 0, B: 0, C: 0, D: 0 },
    desks: { '01': true, '02': true, '03': true },
    tickets: [],
    log: [],
    demo,
  }
  if (!demo) return q
  const ago = (m) => Date.now() - m * 60000
  q.seq = { A: 18, B: 8, C: 4, D: 0 }
  ;['A', 'B', 'C', 'A', 'B', 'A', 'A'].forEach((s, i) => {
    const t = issue(q, s, null, ago(54 - i * 4))
    call(q, t, i % 2 ? '02' : '01', ago(37 - i * 5))
    finish(q, t, i === 2 || i === 5 ? 'missed' : 'done', ago(33 - i * 5))
  })
  const a = issue(q, 'A', null, ago(24))
  const b = issue(q, 'B', null, ago(22))
  call(q, b, '02', ago(2))
  call(q, a, '01', ago(1))
  a.started = ago(0.5)
  record(q, a, '开始办理', a.started)
  ;['A', 'B', 'A', 'C', 'B', 'D', 'C', 'A'].forEach((s, i) =>
    issue(q, s, null, ago([18, 15, 13, 10, 8, 5, 3, 1][i])),
  )
  return q
}
/** 计算顾客本人可见的排队状态。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function view(q, owner) {
  return {
    ...q,
    rules: rulesFor(q),
    ruleVersion: q.ruleVersion || 0,
    dates: dates(),
    likes: Object.fromEntries(
      ['0', '1'].map((k) => [
        k,
        { count: q.likes?.[k]?.length || 0, mine: !!q.likes?.[k]?.includes(owner) },
      ]),
    ),
    revision: q.revision ?? 0,
    tickets: q.tickets.map(({ owner: key, ...t }) => ({
      ...t,
      ...(t.calls ? { firstCalled: firstCall(q, t) } : {}),
      mine: key === owner,
    })),
  }
}
/** 校验版本、归属及状态后执行一次队列操作。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function change(q, body, owner, site) {
  const { op, desk, id, service, epoch } = body
  check(epoch === q.epoch, '数据已更新，请刷新后重试')
  if (op === 'demo' || op === 'empty') {
    check(body.revision === (q.revision ?? 0), '队列已更新，请重新核对')
    return initial(op === 'demo')
  }
  const t = q.tickets.find((x) => x.id === id)
  if (op === 'rules') {
    check(body.ruleVersion === (q.ruleVersion || 0), '规则已修改，请重新打开设置')
    q.rules = validateRules(body.rules)
    q.ruleVersion = (q.ruleVersion || 0) + 1
  } else if (op === 'take' || op === 'assist') {
    if (op === 'take' && q.tickets.some((x) => x.owner === owner && active(x))) return q
    if (site) {
      check(typeof service === 'string' && Object.hasOwn(services, service), '请选择业务')
      const issued = q.tickets.filter(
        (x) => x.day === (body.day ?? dates()[0]) && x.status !== 'cancelled',
      )
      const max = site.serviceLimits[service]
      check(!site.dailyLimit || issued.length < site.dailyLimit, '当日名额已满')
      check(!max || issued.filter((x) => x.service === service).length < max, '该业务当日名额已满')
    }
    issue(q, service, op === 'take' ? owner : null, Date.now(), body.day)
  } else if (op === 'rate') {
    check(t?.owner === owner && t.status === 'done' && !t.rating, '该号码无法评价')
    check(Number.isInteger(body.rating) && body.rating >= 1 && body.rating <= 5, '请选择评分')
    t.rating = body.rating
  } else if (op === 'like') {
    if (site) check(!!site.news[id] && ['0', '1'].includes(id), '通知不存在')
    check(['0', '1'].includes(id), '通知不存在')
    q.likes ??= {}
    const list = (q.likes[id] ??= [])
    if (!list.includes(owner)) list.push(owner)
  } else if (op === 'cancel') {
    check(t?.owner === owner && t.status === 'waiting', '此号码已无法取消')
    cancel(q, t, '自行取消', Date.now())
  } else {
    check(typeof desk === 'string' && Object.hasOwn(q.desks, desk), '窗口不存在')
    const current = q.tickets.find((x) => x.desk === desk && x.status === 'calling')
    if (op === 'pause' || op === 'resume') {
      check(!current, '请先处理当前号码')
      q.desks[desk] = op === 'resume'
    } else {
      check(q.desks[desk], '窗口已暂停')
      if (op === 'next') {
        check(!current, '请先处理当前号码')
        if (service) check(typeof service === 'string' && Object.hasOwn(services, service), '请选择业务')
        const next = ready(q).find((ticket) => !service || ticket.service === service)
        check(next && next.id === id, '队首已变化，请核对后重试')
        call(q, next, desk)
      } else {
        check(t && current === t, '当前号码已变化')
        if (op === 'serve') {
          check(!t.started, '已开始办理')
          delete t.expireAt
          delete t.timeoutAt
          t.started = Date.now()
          record(q, t, '开始办理', t.started)
        } else if (op === 'recall') call(q, t, desk)
        else if (op === 'done' || op === 'missed') {
          if (op === 'missed')
            check(
              body.calls === t.calls && (body.started ?? null) === (t.started ?? null),
              '号码已重呼，请重新核对',
            )
          if (op === 'missed') {
            check((body.ruleVersion ?? 0) === (q.ruleVersion || 0), '规则已更新')
            miss(q, t, Date.now())
          } else {
            delete t.expireAt
            delete t.timeoutAt
            finish(q, t, op)
          }
        } else check(false, '操作无效')
      }
    }
  }
  q.revision = (q.revision ?? 0) + 1
  return q
}
