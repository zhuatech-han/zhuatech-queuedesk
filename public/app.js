// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { hall, hallAction, hallReady, resetHall, selectedDay } from './hall.js'
const enterprise = document.documentElement.dataset.enterprise === '1'
const api = enterprise ? '/api' : ''
const pages = { desk: '窗口工作台', phone: '顾客取号', screen: '候场大屏' }
const states = {
  waiting: '等候中',
  calling: '正在呼叫',
  missed: '已过号',
  done: '已完成',
  cancelled: '已取消',
}
const tabs = { waiting: '等候队列', missed: '已过号', done: '已完成' }
const page = () => {
  const key = location.hash.slice(1) || 'phone'
  return key.startsWith('phone/') ? 'phone' : Object.hasOwn(pages, key) ? key : 'desk'
}
const time = (ts = Date.now(), full = false) => new Date(ts).toTimeString().slice(0, full ? 8 : 5)
const duration = (t) => {
  if (t.calls > 1 && t.firstCalled == null) return '—'
  const end = t.firstCalled ?? t.called ?? t.end ?? Date.now()
  const minutes = Math.floor((end - t.at) / 60000)
  return minutes > 0 ? minutes + ' 分钟' : '不足 1 分钟'
}
const waitLabel = (t) =>
  t.status === 'waiting' ? `<span data-wait="${t.id}">${duration(t)}</span>` : duration(t)
const stampTime = (ts, full = true) => {
  const d = new Date(ts)
  return (
    (d.toDateString() === new Date().toDateString() ? '' : d.toLocaleDateString('sv-SE') + ' ') +
    time(ts, full)
  )
}
let q,
  desk = ['01', '02', '03'].includes(sessionStorage.getItem('desk'))
    ? sessionStorage.getItem('desk')
    : '01',
  tab = 'waiting',
  search = '',
  n = 1,
  selected = 'A'
let online = false,
  busy = false,
  lastSync,
  serial = 0,
  timer,
  voice = false,
  previousCalls = new Map(),
  confirmData
const waiting = () =>
  q.tickets
    .filter((t) => t.status === 'waiting' && t.day <= q.dates[0])
    .sort((a, b) => a.day.localeCompare(b.day))
const nextTicket = () => waiting().find((t) => tab !== 'waiting' || !filter || t.service === filter)
const aheadOf = (t) =>
  waiting()
    .filter((x) => x.service === t.service)
    .indexOf(t)
const paused = () => !Object.values(q.desks).some(Boolean)
const current = (d) => q.tickets.find((t) => t.desk === d && t.status === 'calling')
const mine = () => q.tickets.findLast((t) => t.mine)
const service = (t) => q.services[t.service]
const active = (t) => t && ['waiting', 'calling'].includes(t.status)
const toast = (message) => {
  $('#toast').textContent = message
  clearTimeout(timer)
  timer = setTimeout(() => ($('#toast').textContent = ''), 2900)
}
const $ = (s) => document.querySelector(s)
const dialog = $('#task'),
  drawer = $('#drawer')
const mobile = matchMedia('(max-width:720px)')
const icon = (k, size = 'xs') =>
  `<i aria-hidden="true" class="next-icon next-icon-${k} next-${size}"></i>`
const btn = (op, label, symbol = '', cls = '', disabled = false, id = '') =>
  `<button type="button" data-do="${op}" data-id="${id || ''}" class="next-btn next-medium next-btn-${/primary|text/.test(cls) ? 'primary' : 'normal'} ${cls.includes('text') ? 'next-btn-text' : ''} ${cls}" ${disabled ? 'disabled' : ''}>${symbol ? icon(symbol) : ''}<span class="next-btn-helper">${label}</span></button>`
const xbtn = (op, k, label, cls = '') =>
  `<button type="button" class="plain ${cls}" data-do="${op}" aria-label="${label}" title="${label}">${icon(k, 'small')}</button>`
const statusText = (text, tone = 'neutral') =>
  `<span class="record-status record-status--${tone}"><span class="record-status-dot" aria-hidden="true"></span><span class="record-status-label">${text}</span></span>`
const ticketState = (t) =>
  statusText(
    (t.started && t.status === 'calling' ? '办理中' : states[t.status]) || '—',
    { waiting: 'warning', calling: 'processing', done: 'success', missed: 'error' }[t.status],
  )
let draft = '',
  filter = '',
  draftFilter = '',
  detailId,
  detailTab = 'info',
  logPage = 1,
  menuOpen = false
function header() {
  $('header').innerHTML =
    `<div class="topbar">${xbtn('menu', 'toggle-left', '切换导航', 'menu-toggle')}<a class="brand" href="#desk"><img class="mark" src="/brand/logo.jpg" alt=""><strong>知华科技</strong><span>排队叫号</span></a><div class="spacer"></div>${page() === 'desk' ? `<time id="clock">${time(Date.now(), true)}</time>${q.role === 'admin' || q.manageRules ? xbtn('settings', 'setting-line', '队列设置') : ''}${!q.preview && (q.signedIn || q.role !== 'guest') ? btn('logout', '退出', '', 'text') : ''}` : ''}</div>
 <aside class="sidebar"><div class="sidebar-title">排队管理</div><nav aria-label="业务导航">${Object.entries(
   pages,
 )
   .map(([k, v]) => `<a href="#${k}" ${page() === k ? 'aria-current="page"' : ''}>${v}</a>`)
   .join(
     '',
   )}${q.preview ? '<a href="#phone/examples">排队示例</a>' : ''}${enterprise ? '<a href="/admin.html">运营管理</a>' : ''}<button type="button" class="plain about" data-do="about">关于系统</button></nav></aside>`
  setMenu(menuOpen)
}
function setMenu(value) {
  menuOpen = value && mobile.matches
  $('.sidebar')?.classList.toggle('open', menuOpen)
  if ($('.sidebar')) $('.sidebar').inert = mobile.matches && !menuOpen
  $('[data-do=menu]')?.setAttribute('aria-expanded', String(menuOpen))
}
const details = (pairs) =>
  `<div class="details-grid">${pairs.map(([k, v]) => `<label>${k}</label><div>${v}</div>`).join('')}</div>`
function pager(count, index, limit, op) {
  const total = Math.max(1, Math.ceil(count / limit))
  const range = [...new Set([1, index - 1, index, index + 1, total])]
    .filter((i) => i > 0 && i <= total)
    .sort((a, b) => a - b)
  return `<div class="pagination"><span>共 ${count} 条</span><div class="next-pagination next-medium next-normal"><div class="next-pagination-pages">
 ${btn(op === 'page' ? 'prev' : op, '上一页', 'arrow-left', 'next-pagination-item next-prev', index === 1, index - 1)}
 <div class="next-pagination-list">${range.map((i, j) => (j && i - range[j - 1] > 1 ? ' … ' : '') + btn(op, i, '', 'next-pagination-item ' + (i === index ? 'next-current' : ''), false, i).replace('<button', i === index ? '<button aria-current="page"' : '<button')).join('')}</div>
 ${btn(op === 'page' ? 'more' : op, '下一页' + icon('arrow-right'), '', 'next-pagination-item next-next', index === total, index + 1)}</div></div></div>`
}
function rows() {
  const size = mobile.matches ? 6 : 10
  const positions = new Map(),
    counts = {}
  for (const ticket of waiting()) {
    const count = counts[ticket.service] || 0
    positions.set(ticket, count)
    counts[ticket.service] = count + 1
  }
  const list = (tab === 'waiting' ? waiting() : q.tickets).filter(
    (t) =>
      t.status === tab &&
      (!filter || t.service === filter) &&
      (t.code.includes(search) || service(t).includes(search)),
  )
  if (tab !== 'waiting') list.sort((a, b) => b.end - a.end)
  n = Math.min(Math.max(n, 1), Math.ceil(list.length / size) || 1)
  const batch = list.slice((n - 1) * size, n * size)
  const first = nextTicket(),
    waitList = tab === 'waiting'
  const more = (t) => (waitList ? waitLabel(t) : stampTime(t.end))
  const position = (t) =>
    waitList
      ? t === first
        ? '下一位'
        : positions.get(t)
          ? '同类前方 ' + positions.get(t) + ' 位'
          : '同类首位'
      : t.desk + ' 号窗口'
  const html = mobile.matches
    ? `<div class="mobile-record-list">${batch.map((t) => `<article><button type="button" class="plain mobile-row" data-do="detail" data-id="${t.id}"><strong>${t.code} · ${service(t)}</strong><span>${position(t)}</span><small>${stampTime(t.at, false)} 取号</small><small>${waitList ? '已等候' : '处理于'} ${more(t)}</small>${icon('arrow-right')}</button></article>`).join('')}</div>`
    : `<div class="desktop-record-table"><table><thead><tr><th>号码</th><th>业务</th><th>取号时间</th><th>${waitList ? '等候时长' : '处理时间'}</th><th>${waitList ? '顺序' : '窗口'}</th></tr></thead><tbody>${batch.map((t) => `<tr><td>${btn('detail', t.code, '', 'text record-link', false, t.id)}</td><td>${service(t)}</td><td>${stampTime(t.at)}</td><td>${more(t)}</td><td>${position(t)}</td></tr>`).join('')}</tbody></table></div>`
  $('#rows').innerHTML =
    html +
    (list.length
      ? ''
      : `<div class="empty">${search || filter ? '没有匹配的号码 ' + btn('reset', '重置条件', '', 'text') : waitList ? '暂无等候顾客' : '暂无记录'}</div>`) +
    (list.length > size ? pager(list.length, n, size, 'page') : '')
}
let pendingMiss
function clearMiss(restoreFocus = false) {
  pendingMiss = null
  const bar = $('.miss-confirm')?.parentElement
  if (!bar) return
  bar.innerHTML = operate(current(desk), q.desks[desk], drawer.open)
  if (restoreFocus) bar.querySelector('[data-do=missed]')?.focus({ preventScroll: true })
}
function missedHint(t) {
  const rule = q.rules
  if (!rule?.move) return '过号后需重新取号'
  const count = waiting().filter((x) => x.day === t.day && x.service === t.service).length
  return count ? '过号后移 ' + Math.min(rule.move, count) + ' 位' : '过号后保留原号'
}
function operate(t, open, insideDrawer = false) {
  if (t && pendingMiss?.id === t.id && pendingMiss.insideDrawer === insideDrawer)
    return `<div role="group" aria-label="确认过号" class="miss-confirm">
      <span id="miss-hint"><b>${t.code}</b> ${missedHint(t)}</span>
      <div class="row-actions">${btn('confirmMiss', '确认过号', '', 'primary', false, t.id).replace('<button', '<button aria-describedby="miss-hint"')}${btn('abortMiss', '取消')}</div></div>`

  const first = nextTicket()
  return t
    ? `${t.started ? btn('done', '完成办理', '', 'primary', false, t.id) : btn('serve', '开始办理', '', 'primary', false, t.id)}${btn('recall', '重呼', '', '', false, t.id)}${btn('missed', '过号', '', '', false, t.id)}`
    : open
      ? btn(
          'next',
          tab === 'waiting' && filter ? '呼叫' + q.services[filter] : '呼叫下一位',
          '',
          'primary',
          !first,
          first?.id,
        )
      : btn('resume', '恢复服务', '', 'primary')
}
function work() {
  const t = current(desk),
    open = q.desks[desk],
    next = nextTicket(),
    shown = t || (open && next)
  return `<div class="workspace"><div class="page-heading"><div class="line"><h1>${q.role === 'admin' ? `<button type="button" class="plain switch" data-do="switch" aria-label="切换窗口">${desk} 号窗口 ${icon('arrow-down')}</button>` : desk + ' 号窗口'}</h1>${statusText(open ? '服务中' : '已暂停', open ? 'success' : 'neutral')}</div>
 <div class="row-actions">${open ? btn('pause', '暂停服务') : btn('resume', '恢复服务')}${btn('assist', '现场取号', '', 'primary')}</div></div>
 ${
   open
     ? `<section class="current"><div class="call-id"><span class="muted">${t ? (t.started ? '办理中' : '叫号中') : open && next ? '下一位' : ''}</span>${shown ? btn('detail', shown.code, '', 'text number', false, shown.id) : ''}<span>${shown ? service(shown) : '窗口空闲'}</span></div>
 ${t ? `<div class="call-meta"><span>呼叫 ${stampTime(t.called, false)} · ${t.calls} 次${t.timeoutAt ? ' · ' + time(t.timeoutAt, true) + ' 超时' : ''}</span></div>` : ''}
 <div class="row-actions">${operate(t, open)}</div></section>`
     : ''
 }
 <div class="tabs">${Object.entries(tabs)
   .map(
     ([k, v]) =>
       `<button class="plain" data-do="tab" data-id="${k}" aria-pressed="${k === tab}">${v}（${(k === 'waiting' ? waiting() : q.tickets.filter((t) => t.status === k)).length}）</button>`,
   )
   .join('')}<div class="spacer"></div>${btn('history', '操作记录', '', 'text')}</div>
 <form class="filters"><span class="next-input next-medium"><input type="search" aria-label="搜索号码或业务" id="search" maxlength="32" placeholder="号码或业务"></span><span class="next-select native"><select id="service" aria-label="筛选业务"><option value="">全部业务</option>${Object.entries(
   q.services,
 )
   .map(([k, v]) => `<option value="${k}">${v}</option>`)
   .join('')}</select>${icon('arrow-down')}</span>
 ${btn('query', '查询', '', 'primary')}${btn('reset', '重置')}</form><div id="rows"></div></div>`
}
function logs(entries) {
  return `<div class="logs">${
    entries
      .slice((logPage - 1) * 10, logPage * 10)
      .map(
        (l) =>
          `<div><time>${stampTime(l.at)}</time><span>${l.desk ? l.desk + ' 号窗口' : '顾客端'}</span><span>${l.label}</span><strong>${l.code}</strong></div>`,
      )
      .join('') || '<p>暂无窗口操作记录</p>'
  }</div>${entries.length > 10 ? pager(entries.length, logPage, 10, 'logPage') : ''}`
}
function renderDrawer() {
  const t = q.tickets.find((item) => item.id === detailId)
  if (detailId && !t) {
    drawer.close()
    return
  }
  const title = t ? t.code + ' · ' + service(t) : desk + ' 号窗口操作记录'
  const history = q.log.filter((l) => (t ? l.code === t.code : l.desk === desk))
  const canCall = t && t === nextTicket() && q.desks[desk] && !current(desk)
  const own = t && current(desk) === t
  const pairs = t
    ? [
        ['取号时间', stampTime(t.at)],
        ['等候时长', waitLabel(t)],
        t.desk
          ? ['办理窗口', t.desk + ' 号窗口']
          : ['排队进度', t.status === 'waiting' ? '同类前方 ' + aheadOf(t) + ' 位' : states[t.status]],
        ...(t.called
          ? [
              ['最近呼叫', stampTime(t.called)],
              ['呼叫次数', t.calls + ' 次'],
            ]
          : []),
        ...(t.end ? [['处理时间', stampTime(t.end)]] : []),
      ]
    : []
  const scroll = drawer.scrollTop
  drawer.innerHTML = `<div class="modal-head"><h3 id="drawerTitle">${title}</h3>${xbtn('back', 'closemark-line', '关闭详情')}</div><div class="drawer-body">${
    t
      ? `<div class="ticket-status">${ticketState(t)}</div>
 ${own || canCall ? `<div class="action-bar">${operate(own ? t : null, true, true)}</div>` : ''}
 <div class="tabs">${['基本信息', '办理记录'].map((v, i) => `<button class="plain" data-do="detailTab" data-id="${i ? 'log' : 'info'}" aria-pressed="${detailTab === (i ? 'log' : 'info')}">${v}</button>`).join('')}</div>${detailTab === 'info' ? details(pairs) : logs(history)}`
      : logs(history)
  }</div>`
  drawer.setAttribute('aria-labelledby', 'drawerTitle')
  if (!drawer.open) drawer.showModal()
  drawer.scrollTop = scroll
}
let drawerReturn
drawer.addEventListener('close', () => {
  if (pendingMiss?.insideDrawer) pendingMiss = null
  if (!drawerReturn || page() !== 'desk') return
  const { op, key } = drawerReturn
  if (!drawerReturn.el.isConnected)
    [...document.querySelectorAll('main button')]
      .find((b) => b.dataset.do === op && b.dataset.id === key)
      ?.focus({ preventScroll: true })
  drawerReturn = null
})
function openDrawer(id) {
  const el = document.activeElement
  drawerReturn = { el, op: el.dataset.do, key: el.dataset.id }
  detailId = id
  detailTab = 'info'
  logPage = 1
  renderDrawer()
  drawer.scrollTop = 0
}
function choices() {
  return `<div class="choices" role="group" aria-label="办理业务">${Object.entries(q.services)
    .map(
      ([k, v]) =>
        `<button type="button" class="plain" data-do="select" data-id="${k}" aria-pressed="${selected === k}"><b>${k}</b><span>${v}</span><small>${waiting().filter((t) => t.service === k).length} 位等候</small><i aria-hidden="true"></i></button>`,
    )
    .join('')}</div>`
}
let endedId
function updateState(state) {
  const previous = q && mine()
  if (q && q.role !== state.role) {
    dialog.close()
    drawer.close()
    pendingMiss = null
    confirmData = null
    search = draft = filter = draftFilter = ''
    n = 1
  }
  q = state
  if (Object.hasOwn(q.desks, q.role)) desk = q.role
  const now = mine()
  if (active(previous) && previous.id === now?.id && !active(now) && page() === 'phone') endedId = now.id
  if (!now || now.id !== endedId) endedId = undefined
}
function customer() {
  return hall({
    q,
    btn,
    icon,
    mine: mine(),
    paused: paused(),
    active,
    waiting: waiting(),
    stampTime,
    ticketState,
    endedId,
  })
}
function board() {
  const t = q.tickets
    .filter((t) => t.status === 'calling')
    .sort((a, b) => Number(!!a.started) - Number(!!b.started) || b.called - a.called)[0]
  return `<div class="workspace board"><div class="page-heading"><h1>${q.site.name}</h1><div class="row-actions">${btn('voice', voice ? '关闭播报' : '开启播报')}${btn('full', document.fullscreenElement ? '退出全屏' : '全屏显示')}</div></div>
 <section class="billboard" aria-live="polite">${t ? `<div>${service(t)}</div><div class="route"><strong>${t.code}</strong><span>${t.started ? '办理中' : '请到'}</span><strong>${t.desk}</strong><span>号窗口</span></div>` : paused() ? '暂停叫号' : '请等候叫号'}</section>
 <div class="desks">${Object.keys(q.desks)
   .map(
     (k) =>
       `<section>${k} 号窗口<b>${current(k)?.code || (q.desks[k] ? '空闲' : '暂停服务')}</b></section>`,
   )
   .join('')}</div>
 <div class="queueFoot">等候 ${q.totalWaiting} 位 <span>${time(Date.now(), true)}</span></div></div>`
}
function deskLabel(key) {
  return current(key)?.code || (q.desks[key] ? '空闲' : '已暂停')
}
function draw() {
  if (!q) return
  const focus = document.activeElement,
    pos = focus?.selectionStart,
    scroll = $('.desktop-record-table')?.scrollTop
  document.title = '知华排队 · ' + pages[page()]
  document.body.dataset.view = page()
  header()
  if (page() === 'desk' && q.role === 'guest') {
    $('#callAlert').textContent = ''
    if (q.signedIn) {
      $('main').innerHTML =
        '<div class="workspace"><div class="empty">当前账号没有窗口权限　<a href="/admin.html">进入运营管理</a></div></div>'
      return
    }
    if (!$('#login'))
      $('main').innerHTML = `<div class="workspace"><form id="login" method="post">
    <h1>窗口登录</h1>
    ${enterprise ? '<label for="username">员工账号</label><input id="username" autocomplete="username" required maxlength="40">' : ''}
    <label for="key">${enterprise ? '密码' : '登录密钥'}</label>
    <input id="key" type="password" autocomplete="current-password" required maxlength="80">
    <button type="submit" class="next-btn next-medium next-btn-primary">登录</button>
    </form></div>`
    return
  }
  $('main').innerHTML = { desk: work, phone: customer, screen: board }[page()]()
  if (page() === 'desk') {
    $('#search').value = draft
    $('#service').value = draftFilter
    rows()
    if (scroll && $('.desktop-record-table')) $('.desktop-record-table').scrollTop = scroll
  }
  if (page() === 'phone') hallReady()
  if (drawer.open) renderDrawer()
  if (dialog.open) {
    for (const b of dialog.querySelectorAll('[data-do=choose]'))
      b.querySelector('small').textContent = deskLabel(b.dataset.id)
    for (const b of dialog.querySelectorAll('[data-do=select]'))
      b.querySelector('small').textContent =
        waiting().filter((t) => t.service === b.dataset.id).length + ' 位等候'
  }
  if (!dialog.open) {
    if (focus?.id === 'search' && $('#search')) {
      $('#search').focus()
      $('#search').setSelectionRange(pos, pos)
    } else if (focus?.id === 'service') {
      $('#service')?.focus({ preventScroll: true })
    } else if (focus?.dataset.do) {
      const root = drawer.open ? drawer : document
      const match = [...root.querySelectorAll('button')].find(
        (b) => b.dataset.do === focus.dataset.do && b.dataset.id === focus.dataset.id,
      )
      match?.focus({ preventScroll: true })
    }
  }
  const call = page() === 'phone' && mine()?.status === 'calling' ? mine() : null
  const alert = $('#callAlert')
  const message =
    call && location.hash !== '#phone/mine'
      ? call.code + (call.started ? '，办理中 · ' : '，请到 ') + call.desk + ' 号窗口'
      : ''
  if (alert && alert.textContent !== message) alert.textContent = message
  announce()
}
function modal(title, body) {
  dialog.innerHTML = `<div class="modal-head"><h2 id="modalTitle">${title}</h2>${xbtn('close', 'close', '关闭')}</div><div class="modal-body"><div id="issueError" role="alert"></div>${body}</div>`
  dialog.setAttribute('aria-labelledby', 'modalTitle')
  if (!dialog.open) dialog.showModal()
}
function editRules() {
  const r = q.rules
  if (!r) return toast('请刷新工作台')
  const option = (field, choices) =>
    `<select name="${field}">${Object.entries(choices)
      .map(([k, v]) => `<option value="${k}" ${String(r[field]) === k ? 'selected' : ''}>${v}</option>`)
      .join('')}</select>`
  const number = (key, min, unit) =>
    `<input type="number" name="${key}" value="${r[key]}" min="${min}" max="${key === 'move' ? 99 : 1440}" required> ${unit}`
  modal(
    '叫号规则',
    `<form id="callRules" data-version="${q.ruleVersion}">
    <label>叫号方式${option('automatic', { false: '手动叫号', true: '空闲窗口自动叫号' })}</label>
    <label>叫号未到${option('timeout', { manual: '手动处理', missed: '超时过号', cancelled: '超时取消' })}</label>
    <label data-field="minutes">等待时限<span>${number('minutes', 1, '分钟')}</span></label>
    <label>过号后移<span>${number('move', 0, '位')}<small>0 表示不再排队</small></span></label>
    <label>过号后取消<span>${number('expiry', 0, '分钟')}<small>0 表示不自动取消</small></span></label>
    <label>预计等待${option('waitMode', { dynamic: '动态估算', fixed: '按每号时长计算', hidden: '不显示' })}</label>
    <label data-field="fixed">每号时长<span>${number('fixed', 1, '分钟')}</span></label>
    <div class="pair">${btn('saveRules', '保存', '', 'primary')}${btn('close', '取消')}</div></form>`,
  )
  const f = $('#callRules')
  const fields = () => {
    for (const [name, visible] of [
      ['minutes', f.elements.timeout.value !== 'manual'],
      ['fixed', f.elements.waitMode.value === 'fixed'],
    ]) {
      f.querySelector('[data-field=' + name + ']').hidden = !visible
      f.elements[name].disabled = !visible
    }
  }
  f.onchange = fields
  f.onsubmit = (e) => {
    e.preventDefault()
    saveRules()
  }
  fields()
}
function saveRules() {
  const f = $('#callRules')
  if (!f.reportValidity()) return
  const field = (name) => f.elements[name].value
  const rules = {
    timeout: field('timeout'),
    waitMode: field('waitMode'),
    automatic: field('automatic') === 'true',
  }
  for (const key of ['minutes', 'move', 'expiry', 'fixed'])
    rules[key] = f.elements[key].disabled ? q.rules[key] : Number(field(key))
  submit({ op: 'rules', ruleVersion: Number(f.dataset.version), rules })
}
function query(reset = false) {
  if (reset) {
    draft = ''
    draftFilter = ''
  }
  search = draft.trim().toUpperCase()
  filter = draftFilter
  n = 1
  draw()
}
function problem(message) {
  const box = dialog.open ? $('#issueError') : drawer.open ? drawer.querySelector('.drawer-body') : null
  if (box) {
    if (dialog.open) box.textContent = message
    else {
      box.querySelector('.error')?.remove()
      const p = document.createElement('p')
      p.className = 'error'
      p.textContent = message
      box.prepend(p)
    }
  } else toast(message)
}
function syncStatus(ok, code) {
  online = ok
  if (ok) lastSync = time(Date.now(), true)
  const denied = code === 401 || code === 403
  if (denied) {
    if ($('#callAlert')) $('#callAlert').textContent = ''
    q = null
    drawer.close()
    dialog.close()
    $('main').innerHTML = ''
    $('header').innerHTML = ''
  }
  const msg =
    code === 401
      ? '会话已失效，请重新登录后重试'
      : code === 403
        ? '无权访问当前队列，请核对访问权限'
        : '连接中断，正在重试' + (lastSync ? ' · 上次同步 ' + lastSync : '')
  $('#notice').innerHTML = ok ? '' : msg + ' ' + btn('retry', '重试', '', 'text')
  document.body.classList.toggle('offline', !ok)
}
function announce(force = false) {
  const calls = q.tickets.filter((t) => t.status === 'calling').sort((a, b) => a.called - b.called)
  const pending = force
    ? calls.filter((t) => !t.started).slice(-1)
    : calls.filter((t) => previousCalls.get(t.id) !== t.calls)
  previousCalls = new Map(calls.map((t) => [t.id, t.calls]))
  if (!voice || page() !== 'screen') return
  for (const t of pending) {
    const message = new SpeechSynthesisUtterance(
      '请 ' + [...t.code].join(' ') + ' 号，到 ' + Number(t.desk) + ' 号窗口办理',
    )
    message.lang = 'zh-CN'
    message.onerror = (e) => {
      if (!['interrupted', 'canceled'].includes(e.error)) toast('系统语音不可用，请检查中文语音设置')
    }
    speechSynthesis.speak(message)
  }
}
function confirmOp(data, title, hint, action) {
  confirmData = { ...data, epoch: q.epoch, desk, revision: q.revision ?? 0 }
  modal(
    title,
    `<p>${hint}</p><div class="pair">${btn('yes', action, '', 'primary')}${btn('close', '返回')}</div>`,
  )
}
function confirmationValid(state, data) {
  const { op, epoch, id, desk, calls } = data
  if (state.epoch !== epoch) return false
  const t = state.tickets.find((ticket) => ticket.id === id)
  if (op === 'cancel') return t?.mine && t.status === 'waiting'
  if (op === 'missed')
    return (
      t?.status === 'calling' &&
      t.desk === desk &&
      t.calls === calls &&
      t.started === data.started &&
      (state.ruleVersion || 0) === data.ruleVersion
    )
  // Clear and restore affect the entire snapshot.
  return false
}
async function refresh() {
  if (busy) return
  const stamp = ++serial
  try {
    const response = await fetch(api + '/state', { signal: AbortSignal.timeout(4000) })
    if (!response.ok) {
      if (stamp === serial) syncStatus(false, response.status)
      return
    }
    const state = await response.json()
    if (stamp !== serial) return
    const changed = JSON.stringify(q) !== JSON.stringify(state)
    const invalid =
      changed &&
      dialog.open &&
      dialog.querySelector('[data-do=yes]') &&
      !confirmationValid(state, confirmData)
    if (invalid) dialog.close()
    const expired = pendingMiss && !confirmationValid(state, pendingMiss) ? pendingMiss : null
    if (expired) pendingMiss = null
    if (q && q.epoch !== state.epoch) {
      dialog.close()
      drawer.close()
    }
    updateState(state)
    syncStatus(true)
    if (changed) draw()
    if (expired)
      problem(
        current(desk)?.id === expired.id ? expired.code + ' 状态或规则已更新，未过号' : '当前号码已变更',
      )
    if (invalid && confirmData?.op !== 'cancel') problem('队列已更新，请重新核对')
  } catch {
    if (stamp === serial) syncStatus(false)
  }
}
async function submit(data) {
  if (busy) return
  if (!online) {
    problem('请等待连接恢复')
    return
  }
  busy = true
  ++serial
  document.body.classList.add('busy')
  try {
    const res = await fetch(api + '/change', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Queue': '1' },
      body: JSON.stringify({ epoch: q.epoch, desk, ...data }),
      signal: AbortSignal.timeout(4500),
    })
    const result = await res.json()
    if (!res.ok) {
      if ([401, 403].includes(res.status)) syncStatus(false, res.status)
      else if (res.status === 409 && ['missed', 'cancel', 'demo', 'empty'].includes(data.op)) {
        dialog.close()
        if (drawer.open) drawer.close()
        toast(data.op === 'missed' ? data.code + ' 未标记过号，正在同步' : '队列已更新，正在同步')
      } else problem(result.error || '提交失败')
      return
    }
    dialog.close()
    if (drawer.open) drawer.close()
    updateState(result)
    if (data.op === 'take' && page() === 'phone') location.hash = 'phone/mine'
    if (['empty', 'demo'].includes(data.op)) {
      tab = 'waiting'
      n = 1
      search = draft = filter = draftFilter = ''
    }
    syncStatus(true)
    draw()
    if (data.op === 'assist')
      modal(
        '取号成功',
        `<div class="pass"><div class="number">${q.tickets.at(-1).code}</div>${service(q.tickets.at(-1))} · 前方 ${aheadOf(q.tickets.at(-1))} 位</div>${btn('close', '关闭', '', 'primary')}`,
      )
    else if (!['take', 'cancel', 'next', 'pause', 'resume', 'like'].includes(data.op))
      toast(
        {
          rate: '已评价',
          serve: '已开始办理',
          done: '办理完成',
          recall: '已重新呼叫',
          rules: '叫号规则已保存',
          missed: data.code + (q.rules?.move ? ' 已重新排队' : ' 已过号'),
          demo: '已恢复示例数据',
          empty: '已清空队列',
        }[data.op],
      )
  } catch {
    syncStatus(false)
    dialog.close()
    drawer.close()
    toast('提交结果待核对，请等待重新同步')
  } finally {
    if (data.op === 'missed' && $('.miss-confirm')) clearMiss(true)
    busy = false
    document.body.classList.remove('busy')
    refresh()
  }
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'search') draft = e.target.value
})
document.addEventListener('change', (e) => {
  if (e.target.id === 'service') draftFilter = e.target.value
})
async function sessionAction(url, key) {
  if (busy) return
  busy = true
  ++serial
  try {
    const response = await fetch(api + url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Queue': '1' },
      body: JSON.stringify(enterprise ? { login: $('#username')?.value, password: key } : { key }),
      signal: AbortSignal.timeout(4500),
    })
    if (!response.ok) {
      toast(
        response.status === 429
          ? '尝试过于频繁，请稍后重试'
          : (await response.json()).error || '请求失败',
      )
      return
    }
    if (url === '/logout') {
      $('main').innerHTML = ''
      $('header').innerHTML = ''
      drawer.close()
      dialog.close()
      q = null
    }
  } catch {
    toast('请检查连接后重试')
  } finally {
    busy = false
    refresh()
  }
}
document.addEventListener('submit', (e) => {
  e.preventDefault()
  if (e.target.id === 'login')
    sessionAction('/login', enterprise ? $('#key').value : $('#key').value.trim())
  if (e.target.matches('.filters')) query()
})
document.addEventListener('keydown', (e) => {
  if (pendingMiss && e.key === 'Escape') {
    e.preventDefault()
    clearMiss(true)
    return
  }
  if (e.key === 'Escape' && menuOpen) setMenu(false)
})
mobile.addEventListener('change', () => {
  setMenu(false)
  draw()
})
dialog.addEventListener('cancel', (e) => {
  if (busy) e.preventDefault()
})
document.addEventListener('click', (e) => {
  if (pendingMiss && !e.target.closest('.miss-confirm')) clearMiss()
  if (!e.target.closest('[data-do=menu]') && menuOpen) setMenu(false)
  if (e.target.closest('a[href="#phone"]') && endedId) {
    endedId = undefined
    if (location.hash === '#phone') draw()
  }
  const el = e.target.closest('button')
  if (!el?.dataset.do || busy) return
  const { do: op, id } = el.dataset
  if (op === 'retry') {
    refresh()
    return
  }
  if (!q) return
  const t = q.tickets.find((x) => x.id === id)
  switch (op) {
    case 'about':
      setMenu(false)
      modal(
        '关于系统',
        '<p>知华科技排队叫号 · 2.1.0 公开源码学习版</p><p>上海如静知华信息科技有限公司<br><a href="https://www.zhuatech.cn/" target="_blank" rel="noopener">www.zhuatech.cn</a></p><p>未经书面授权不得商用。<br>商业授权微信　zhuatech / zhuatech2</p>',
      )
      break
    case 'logout':
      sessionAction('/logout')
      break
    case 'rate': {
      const [ticket, score] = id.split(':')
      submit({ op: 'rate', id: ticket, rating: Number(score) })
      break
    }
    case 'menu':
      setMenu(!menuOpen)
      break
    case 'back':
      drawer.close()
      break
    case 'detailTab':
      detailTab = id
      logPage = 1
      renderDrawer()
      drawer.querySelector('[aria-pressed=true]')?.focus()
      break
    case 'logPage':
      logPage = Number(id)
      renderDrawer()
      break
    case 'page':
      n = Number(id)
      rows()
      break
    case 'query':
      query()
      break
    case 'reset':
      query(true)
      break
    case 'close':
      dialog.close()
      break
    case 'tab':
      tab = id
      n = 1
      search = draft = filter = draftFilter = ''
      draw()
      break
    case 'prev':
    case 'more':
      n += op === 'more' ? 1 : -1
      rows()
      break
    case 'switch':
      modal(
        '切换窗口',
        `<div class="choices">${Object.keys(q.desks)
          .map((k) =>
            btn(
              'choose',
              `${k} 号窗口 <small>${deskLabel(k)}</small>`,
              '',
              k === desk ? 'chosen' : '',
              false,
              k,
            ),
          )
          .join('')}</div>`,
      )
      break
    case 'choose':
      desk = id
      sessionStorage.setItem('desk', desk)
      dialog.close()
      draw()
      break
    case 'rules':
      editRules()
      break
    case 'saveRules':
      saveRules()
      break
    case 'settings':
      modal(
        '队列设置',
        `<div class="choices">${btn('rules', '叫号规则')}${q.preview ? btn('demo', '恢复示例数据') + btn('empty', '清空队列') : ''}</div>`,
      )
      break
    case 'empty':
    case 'demo':
      confirmOp(
        { op },
        op === 'empty' ? '清空所有窗口的队列？' : '恢复示例数据？',
        '所有号票和记录将被替换，无法撤销。',
        op === 'empty' ? '确认清空' : '恢复示例',
      )
      break
    case 'cancel':
      confirmOp({ op, id }, '取消 ' + t.code + ' 的排队？', '取消后须重新取号。', '确认取消')
      break
    case 'missed':
      if (!t || current(desk) !== t) return
      pendingMiss = {
        op,
        id,
        desk,
        epoch: q.epoch,
        calls: t.calls,
        started: t.started,
        ruleVersion: q.ruleVersion || 0,
        code: t.code,
        insideDrawer: drawer.open,
      }
      el.parentElement.innerHTML = operate(t, true, drawer.open)
      $('[data-do=abortMiss]').focus({ preventScroll: true })
      break
    case 'abortMiss':
      clearMiss(true)
      break
    case 'confirmMiss': {
      if (!pendingMiss || pendingMiss.id !== id || !confirmationValid(q, pendingMiss)) return
      if (!online) return problem('请等待连接恢复')
      const { insideDrawer, ...request } = pendingMiss
      pendingMiss = null
      el.disabled = true
      el.parentElement.querySelector('[data-do=abortMiss]').disabled = true
      submit(request)
      break
    }
    case 'yes':
      submit(confirmData)
      break
    case 'history':
      openDrawer()
      break
    case 'detail':
      openDrawer(id)
      break
    case 'pause':
      if (current(desk)) toast('请先完成办理或过号')
      else submit({ op })
      break
    case 'assist':
      modal(
        '现场取号',
        `<div class="form-grid"><div class="next-form-item"><div class="next-form-item-label"><span class="required">*</span> 办理业务</div>${choices()}</div></div><div class="pair">${btn('issue', '确认取号', '', 'primary')}${btn('close', '取消')}</div>`,
      )
      break
    case 'select':
      selected = id
      if (dialog.open) {
        dialog.querySelector('.choices').outerHTML = choices()
        dialog.querySelector('[aria-pressed=true]').focus()
      } else draw()
      break
    case 'hall':
      hallAction(id, draw)
      break
    case 'like':
      submit({ op, id })
      break
    case 'take':
      if (active(mine())) location.hash = 'phone/mine'
      else submit({ op, service: id, day: selectedDay(q) })
      break
    case 'next':
      submit({ op, id, service: tab === 'waiting' ? filter : '' })
      break
    case 'issue':
      submit({ op: 'assist', service: selected })
      break
    case 'new':
      endedId = undefined
      if (location.hash !== '#phone') location.hash = 'phone'
      else draw()
      break
    case 'full':
      ;(document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(() => toast('当前环境不支持全屏'))
      break
    case 'voice':
      if (!window.speechSynthesis) {
        toast('浏览器不支持语音播报')
        break
      }
      voice = !voice
      if (voice) announce(true)
      else speechSynthesis.cancel()
      draw()
      break
    default:
      submit({ op, id })
  }
})
window.addEventListener('hashchange', () => {
  resetHall()
  pendingMiss = null
  endedId = undefined
  dialog.close()
  drawer.close()
  setMenu(false)
  if (document.fullscreenElement && page() !== 'screen') document.exitFullscreen()
  if (voice) window.speechSynthesis?.cancel()
  voice = false
  draw()
  window.scrollTo(0, 0)
})
document.addEventListener('fullscreenchange', draw)
setInterval(() => {
  if ($('#clock')) $('#clock').textContent = time(Date.now(), true)
  if ($('.queueFoot span')) $('.queueFoot span').textContent = time(Date.now(), true)
  if (q && page() === 'desk') {
    for (const el of document.querySelectorAll('[data-wait]')) {
      const ticket = q.tickets.find((t) => t.id === el.dataset.wait)
      if (!ticket) continue
      const value = duration(ticket)
      if (el.textContent !== value) el.textContent = value
    }
  }
}, 1000)
if (!enterprise) {
  const source = new EventSource('/events')
  source.onmessage = refresh
  source.onerror = () => syncStatus(false)
}
window.addEventListener('online', refresh)
window.addEventListener('offline', () => syncStatus(false))
setInterval(refresh, enterprise ? 2000 : 7000)
refresh()
