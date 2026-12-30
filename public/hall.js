// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
// Customer routes are independent of the desk's selected window and filters.
const modes = [
  ['cover', '直接排队'],
  ['cover-status', '显示状态'],
  ['dates', '多日期排队'],
  ['group', '分类排队一'],
  ['start', '分类排队二'],
  ['fold', '分类排队三'],
  ['shop', '主页图标列表'],
  ['distance', '距离限制'],
  ['combo', '在线排队集成'],
  ['rules', '排队须知'],
]
const tabs = [
  ['', '开始排队', 'order-line'],
  ['progress', '查询进度', 'search-line'],
  ['history', '历史信息', 'time-line'],
]
const route = () => location.hash.slice(1).split('/')[1] || 'start'
let day,
  group = 0,
  expanded = new Set(),
  timer,
  deadline,
  stopped = false,
  read = false,
  agreed = false,
  distance
const link = (path, label, cls = '') =>
  `<a class="${cls}" href="#phone${path ? '/' + path : ''}">${label}</a>`
const step = (key, label, pressed) =>
  `<button type="button" class="plain" data-do="hall" data-id="${key}" ${pressed == null ? '' : 'aria-pressed="' + pressed + '"'}>${label}</button>`
const wide = (path, label) => link(path, label, 'hall-cta')
// Supply a real venue and radius before enabling distance-limited admission.
const venue = { lat: 22.54, lon: 114.05, radius: 500 }
/** 读取顾客选中的办理日。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function selectedDay(q) {
  return route() === 'dates' && q.dates.includes(day) ? day : q.dates[0]
}
/** 清除临时选项并返回顾客首页。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function resetHall() {
  clearInterval(timer)
  deadline = undefined
  stopped = read = agreed = false
  distance = undefined
}
/** 将顾客操作映射到页面或队列动作。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function hallAction(key, draw) {
  const [kind, value] = key.split(':')
  if (kind === 'proceed' && agreed) {
    location.hash = 'phone'
    return
  }
  if (kind === 'day') day = value
  if (kind === 'group') group = Number(value)
  if (kind === 'fold') expanded.has(value) ? expanded.delete(value) : expanded.add(value)
  if (kind === 'stop') {
    stopped = true
    clearInterval(timer)
  }
  if (kind === 'locate' && venue && distance !== '定位中') {
    distance = '定位中'
    if (!navigator.geolocation) {
      distance = '定位不可用'
      return draw()
    }
    const fail = () => {
      if (route() === 'distance') {
        distance = '无法定位'
        draw()
      }
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (route() !== 'distance') return
        const rad = Math.PI / 180
        const x =
          Math.sin(((coords.latitude - venue.lat) * rad) / 2) ** 2 +
          Math.cos(coords.latitude * rad) *
            Math.cos(venue.lat * rad) *
            Math.sin(((coords.longitude - venue.lon) * rad) / 2) ** 2
        distance = Math.round(12742000 * Math.asin(Math.sqrt(Math.min(1, x))))
        draw()
      },
      fail,
      { timeout: 8000 },
    )
  }
  draw()
}
/** 在页面更新后同步交互状态。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function hallReady() {
  clearInterval(timer)
  const counter = document.querySelector('#countDown')
  if (counter && !stopped) {
    const dest = document.querySelector('#goQueue').hash
    deadline ??= Date.now() + 3000
    function tick() {
      const seconds = Math.ceil((deadline - Date.now()) / 1000)
      if (seconds <= 0) {
        clearInterval(timer)
        location.replace(dest)
      } else counter.textContent = seconds
    }
    timer = setInterval(tick, 200)
    tick()
  }
  const terms = document.querySelector('.terms')
  if (terms) {
    const check = document.querySelector('#agree'),
      proceed = document.querySelector('#proceed')
    const sync = () => {
      read ||= terms.scrollHeight - terms.scrollTop <= terms.clientHeight + 2
      check.disabled = !read
      check.checked = agreed
      proceed.disabled = !agreed
      document.querySelector('#readHint').hidden = read
    }
    terms.onscroll = sync
    check.onchange = () => {
      agreed = check.checked
      sync()
    }
    sync()
  }
}
/** 渲染取号、候场和历史页面。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function hall({
  q,
  btn,
  icon,
  mine: t,
  paused,
  active,
  waiting,
  stampTime,
  ticketState,
  endedId,
}) {
  const profile = q.site
  const articles = profile.news
  const groups = profile.groups.map((name, i) => [name, i ? ['C', 'D'] : ['A', 'B']])
  const contact = () => {
    const { phone, address, hours } = profile
    return phone || address || hours
      ? `<dl class="hall-contact">${phone ? `<dt>联系电话</dt><dd><a href="tel:${phone}">${phone}</a></dd>` : ''}${hours ? `<dt>营业时间</dt><dd>${hours}</dd>` : ''}${address ? `<dt>所在地址</dt><dd>${address}</dd>` : ''}</dl>`
      : ''
  }
  const r = !q.preview && ['distance', 'examples'].includes(route()) ? 'start' : route(),
    arg = location.hash.split('/')[2]
  const key = Object.hasOwn(q.services, arg) ? arg : 'A'
  const date = selectedDay(q)
  const has = active(t)
  const all = Object.keys(q.services)
  const calls = q.tickets.filter((x) => x.status === 'calling')
  const row = (path, title, value = '') =>
    link(path, `<span>${title}</span><small>${value}</small>${icon('arrow-right')}`, 'hall-row')
  const news = () =>
    !articles.length
      ? ''
      : `<div class="hall-news">${icon('form', 'small')}<div>${articles.map(([title], i) => link('news/' + i, title)).join('')}</div></div>`
  const alert =
    has && r !== 'mine' && r !== 'examples'
      ? link(
          'mine',
          `<strong>${t.code}</strong>${t.status === 'calling' ? (t.started ? t.desk + ' 号窗口办理中' : '请到 ' + t.desk + ' 号窗口') : t.day > q.dates[0] ? t.day : '等候中'}${icon('arrow-right')}`,
          'call-link',
        )
      : ''
  const links = row('calls', '查询当前叫号进度') + row('mine', '查询我的排队信息')
  function list(keys, mode = r) {
    return keys
      .map((k) => {
        const occupied = calls.filter((x) => x.service === k)
        const numbers =
          occupied
            .filter((x) => x.started)
            .map((x) => x.code)
            .join('、') || '暂无'
        const calling =
          occupied
            .filter((x) => !x.started)
            .map((x) => x.code + ' · ' + x.desk + ' 号窗口')
            .join('、') || '暂无叫号'
        const { count, estimate } = q.forecast[date][k]
        if (mode === 'simple')
          return `<article class="hall-service"><div class="hall-title"><h2>${q.services[k]}</h2><span>等待 ${count} 位</span></div><div class="service-meta">当前进度 <b>${occupied.map((x) => x.code + ' · ' + x.desk + ' 号窗口').join('、') || '暂无叫号'}</b></div></article>`
        if (mode === 'calls')
          return `<article class="hall-service"><div class="hall-title"><h2>${q.services[k]}</h2><span>等待 ${count} 位</span></div><div class="service-meta"><span>当前办理 <b>${numbers}</b></span><span>当前叫号 <b>${calling}</b></span></div></article>`
        const take = btn('take', has ? '查看号码' : '排队', '', 'primary', false, k).replace(
          '<button',
          '<button aria-label="' + q.services[k] + (has ? '查看号码' : '排队') + '"',
        )
        return `<article class="hall-service"><div><div class="hall-title"><h2>${q.services[k]}</h2>${mode === 'status' ? '' : link('reviews/' + k, '点评')}${link('intro/' + k, '介绍')}</div>
      <div class="service-meta">${mode === 'dates' ? '' : '<span>当前办理 <b>' + numbers + '</b></span>'}<span>等待 <b>${count}</b> 位</span>${
        q.rules?.waitMode === 'hidden' ? '' : `<span>预计 <b>${estimate}</b></span>`
      }</div></div>${mode === 'status' || has ? '' : take}</article>`
      })
      .join('')
  }
  function pass() {
    if (!t || (!has && endedId !== t.id))
      return '<div class="empty">暂无排队信息</div>' + wide('', '开始排队')
    const ahead = t.ahead ?? waiting.filter((x) => x.service === t.service).indexOf(t)
    let text = { done: '已完成', cancelled: '已取消', missed: '已过号' }[t.status]
    if (t.status === 'calling')
      text = t.started ? t.desk + ' 号窗口办理中' : '请到 ' + t.desk + ' 号窗口'
    if (t.status === 'waiting')
      text =
        t.day > q.dates[0]
          ? t.day + ' 排队'
          : (paused ? '暂停叫号 · ' : '') +
            (ahead ? '前方 ' + ahead + ' 位' : paused ? '下一位' : '下一位，请等候叫号')
    return `<section class="pass" aria-live="polite"><span>${q.services[t.service]}</span><div class="number">${t.code}</div><h2>${text}</h2><p>取号 ${stampTime(t.at)}</p>${t.missedAt && t.status === 'waiting' ? '<p>已过号，保留原号' + (t.expireAt ? ' · ' + stampTime(t.expireAt) + ' 自动取消' : '') + '</p>' : ''}</section>
   ${t.status === 'waiting' ? btn('cancel', '取消排队', '', 'wide', false, t.id) : has ? '' : btn('new', '重新取号', '', 'primary wide')}${row('calls', '当前叫号进度')}`
  }
  function previous() {
    const items = q.tickets
      .filter((x) => x.mine && (x.status === r || (r === 'cancelled' && x.status === 'missed')))
      .reverse()
    return (
      items
        .map(
          (x) =>
            `<article class="service-entry"><div><h2>${x.code} · ${q.services[x.service]}</h2><time>${x.day} · ${stampTime(x.at).slice(-8)}${x.desk ? ' · ' + x.desk + ' 号窗口' : ''}</time></div>${r === 'done' ? (x.rating ? x.rating + ' 分' : link('rate/' + x.id, '评价')) : ticketState(x)}</article>`,
        )
        .join('') || '<div class="empty">暂无记录</div>'
    )
  }
  let title = profile.name,
    body = '',
    back = q.preview ? 'examples' : r === 'start' ? null : '',
    nav = true
  const recent = q.tickets.filter((x) => x.mine && !active(x))
  const summary = (items) => (items.length ? items.length + ' 条' : '')
  switch (r) {
    case 'examples':
      nav = false
      title = '营业厅排队示例'
      back = null
      body = modes.map(([path, label]) => row(path, label)).join('')
      break
    case 'cover':
    case 'cover-status':
      nav = false
      body = `<div class="cover">${icon('order-line', 'large')}${wide(r === 'cover' ? '' : 'status', '开始排队')}</div>`
      break
    case 'status':
      body =
        news() +
        (q.preview ? '<p class="muted">当前距离　未知</p>' : '') +
        wide('', '开始排队') +
        list(all) +
        links
      break
    case 'group':
      body =
        news() +
        '<div class="hall-groups">' +
        groups.map(([v], i) => step('group:' + i, v, i === group)).join('') +
        '</div>' +
        list(groups[group][1]) +
        links
      break
    case 'fold':
      body =
        news() +
        groups
          .map(
            ([name, items], i) =>
              step(
                'fold:' + i,
                name + icon(expanded.has(String(i)) ? 'arrow-up' : 'arrow-down'),
                expanded.has(String(i)),
              ) + (expanded.has(String(i)) ? list(items) : ''),
          )
          .join('') +
        links
      break
    case 'dates':
      body =
        news() +
        `<h2 class="day-heading">请选择排队日期</h2><div class="hall-days">${q.dates.map((d) => step('day:' + d, `<b>${d.slice(5).replace('-', '.')}</b>周${'日一二三四五六'[new Date(d + 'T12:00:00Z').getUTCDay()]}`, date === d)).join('')}</div>` +
        list(all) +
        links
      break
    case 'progress':
      title = '查询进度'
      back = ''
      body =
        row('mine', '我的排队信息', has ? t.code : '') +
        row('calls', '当前叫号进度') +
        news() +
        contact()
      break
    case 'simple':
      title = '叫号进度'
      back = 'combo'
      body = row('mine', '查看我的排队信息') + list(all)
      break
    case 'calls':
      title = '叫号进度'
      back = 'progress'
      body = row('mine', '查看我的排队信息') + list(all)
      break
    case 'history':
      title = '历史信息'
      back = ''
      body =
        row('cancelled', '已取消的排队', summary(recent.filter((x) => x.status !== 'done'))) +
        row('done', '已完成的排队', summary(recent.filter((x) => x.status === 'done'))) +
        news() +
        contact()
      break
    case 'cancelled':
    case 'done':
      title = r === 'done' ? '已完成的排队' : '已取消的排队'
      back = 'history'
      body = previous()
      break
    case 'mine':
      title = '我的排队信息'
      back = 'progress'
      body = pass()
      break
    case 'intro':
      title = q.services[key]
      back = ''
      body =
        news() +
        '<div class="article">' +
        (profile.intro[key] || '暂无业务介绍') +
        '</div>' +
        `<a id="goQueue" class="hall-cta" href="#phone/entry/${key}">立即排队</a>` +
        (stopped
          ? ''
          : `<div class="count-text"><span id="countDown">3</span> 秒后进入排队页　${step('stop', '取消自动跳转')}</div>`)
      break
    case 'entry':
      title = q.services[key]
      back = ''
      body = list([key])
      break
    case 'rate': {
      title = '服务评价'
      back = 'done'
      const item = q.tickets.find((x) => x.mine && x.status === 'done' && x.id === arg)
      body = !item
        ? '<div class="empty">暂无记录</div>'
        : `<section class="pass"><span>${q.services[item.service]} · ${item.code}</span><h2>${item.rating ? '已评 ' + item.rating + ' 分' : '本次服务打几分？'}</h2>${item.rating ? '' : `<div class="scores">${[1, 2, 3, 4, 5].map((n) => btn('rate', n + ' 分', '', '', false, item.id + ':' + n)).join('')}</div>`}</section>`
      break
    }
    case 'reviews':
      title = (arg ? q.services[key] : '') + '点评'
      back = arg ? '' : 'combo'
      body =
        (arg ? [key] : all)
          .map((k) => {
            const { sum, count } = q.ratings[k]
            return count
              ? row('entry/' + k, q.services[k], (sum / count).toFixed(1) + ' 分 · ' + count + ' 条')
              : ''
          })
          .join('') || '<div class="empty">暂无点评</div>'
      break
    case 'news': {
      const i = arg === '1' ? 1 : 0
      title = '通知'
      if (!articles[i]) {
        body = '<div class="empty">暂无通知</div>'
        break
      }
      back = ''
      body = `<article class="article"><h2>${articles[i][0]}</h2><p>${articles[i][1]}</p>${btn('like', (q.likes[i].mine ? '已赞' : '点赞') + ' · ' + q.likes[i].count, '', '', q.likes[i].mine, String(i))}</article>`
      break
    }
    case 'shop':
      nav = false
      body =
        news() +
        `<div class="hall-menu">${[
          ['', '在线排队', 'order-line'],
          ['progress', '查询进度', 'search-line'],
          ['history', '历史记录', 'time-line'],
          ...(contact() ? [['contact', '联系大厅', 'help']] : []),
        ]
          .map(([p, n, g]) => link(p, icon(g, 'large') + n))
          .join('')}</div>` +
        contact()
      break
    case 'contact':
      title = '联系大厅'
      back = 'shop'
      body = contact() || '<div class="empty">暂无联系方式</div>'
      break
    case 'combo':
      nav = false
      body =
        row('', '在线排队', '去排队') +
        row('simple', '叫号进度', '查看') +
        row('reviews', '点评内容', '查看') +
        contact()
      break
    case 'rules':
      nav = false
      title = '排队须知'
      body = `<div class="terms" tabindex="0"><ol><li>每人只保留一个有效号码。</li><li>请留意叫号进度，按提示前往指定窗口。</li><li>取号时请核对业务和排队日期。</li><li>无法到场时，请在我的排队信息中取消排队。</li></ol></div>
   <label class="agree"><input type="checkbox" id="agree" disabled>我已阅读并同意以上内容</label><p id="readHint" class="muted">请阅读至底部</p>
   <div class="row-actions">${link(q.preview ? 'examples' : 'progress', '返回')}<button class="next-btn next-medium next-btn-primary" id="proceed" type="button" data-do="hall" data-id="proceed" disabled>开始排队</button></div>`
      break
    case 'distance':
      title = '在线排队'
      nav = false
      body = venue
        ? `<p class="article">演示范围　${venue.radius} 米</p><p>当前距离　${typeof distance === 'number' ? distance + ' 米' : distance || '未知'}</p>${step('locate', '获取位置')}${typeof distance === 'number' ? (distance <= venue.radius ? wide('', '开始排队') : '<p class="article">超出排队范围</p>') : ''}`
        : '<div class="empty">未配置营业厅位置和排队范围</div>'
      break
    default:
      body = news() + (has ? '' : row('dates', '选择排队日期', '今天起七天')) + list(all) + links
  }
  const tab = ['rate', 'done', 'cancelled', 'history'].includes(r)
    ? 'history'
    : ['mine', 'progress', 'calls', 'simple'].includes(r)
      ? 'progress'
      : ''
  const foot = nav
    ? `<nav class="phone-nav" aria-label="排队服务">${tabs.map(([path, text, i]) => link(path, icon(i, 'medium') + text).replace('<a ', path === tab ? '<a aria-current="page" ' : '<a ')).join('')}</nav>`
    : ''
  const status =
    paused && ['start', 'status', 'group', 'fold', 'dates', 'calls'].includes(r) ? '暂停叫号' : ''
  return `<div class="workspace"><section class="customer hall"><div class="customer-head">${back === null ? '' : link(back, icon('arrow-left', 'small'), 'back-link').replace('<a ', '<a aria-label="返回" ')}<h1>${title}</h1><span class="muted">${status}</span></div>${alert}${body}${foot}</section></div>`
}
