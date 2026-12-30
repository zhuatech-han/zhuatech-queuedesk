// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { view, ready } from './queue.js'
function estimate(q, count, key, calls) {
  if (!count) return '0 分钟'
  if (q.rules?.waitMode === 'fixed') return count * q.rules.fixed + ' 分钟'
  const open = Object.values(q.desks).filter(Boolean).length
  if (!open) return '—'
  const times = q.tickets
    .filter((t) => t.service === key && t.firstCalled && t.day === q.dates[0])
    .map((t) => t.firstCalled)
    .sort((a, b) => b - a)
    .slice(0, 6)
  if (times.length > 1 && times[0] > times.at(-1))
    return Math.ceil(((times[0] - times.at(-1)) * count) / ((times.length - 1) * 60000)) + ' 分钟'
  const finished = q.tickets.filter((t) => t.status === 'done' && (t.started || t.firstCalled) < t.end)
  const local = finished.filter((t) => t.service === key)
  const samples = local.length ? local : finished
  if (!samples.length) return '—'
  const avg = samples.reduce((sum, t) => sum + t.end - (t.started || t.firstCalled), 0) / samples.length
  return Math.ceil((avg * count) / (60000 * Math.max(1, calls.length))) + ' 分钟'
}

/** 按访客和窗口权限裁剪队列快照。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function snapshot(q, owner, role, site, preview) {
  const state = view(q, owner)
  const today = state.dates[0]
  const waiting = ready(state, today)
  const keys = Object.keys(site.services)
  const ratings = {}
  const forecast = {}
  for (const day of state.dates) forecast[day] = {}
  for (const key of keys) {
    const tickets = state.tickets.filter((t) => t.service === key)
    const scored = tickets.filter((t) => t.rating)
    ratings[key] = { count: scored.length, sum: scored.reduce((a, t) => a + t.rating, 0) }
    const calls = tickets.filter((t) => t.status === 'calling')
    for (const day of state.dates) {
      const list =
        day === today
          ? waiting.filter((t) => t.service === key)
          : tickets.filter((t) => t.status === 'waiting' && t.day === day)
      const count = list.length
      forecast[day][key] = { count, estimate: estimate(state, count, key, calls) }
      list.forEach((t, i) => {
        if (t.mine) t.ahead = i
      })
    }
  }
  Object.assign(state, {
    role,
    site,
    services: site.services,
    preview,
    ratings,
    forecast,
    totalWaiting: waiting.length,
  })
  if (role === 'guest') {
    delete state.seq
    state.log = []
    state.tickets = state.tickets
      .filter((t) => t.mine || t.status === 'calling')
      .map((t) => {
        if (t.mine) return t
        const { code, status, service, desk, called, started, calls } = t
        return { id: code, code, status, service, desk, called, started, calls }
      })
  }
  return state
}
