// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
export const dataDir = resolve(process.env.QUEUE_DATA || 'data')
export const demo = process.argv.includes('--demo')
/** 读取当前实例的营业厅配置。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function loadSite() {
  const cfg = JSON.parse(readFileSync(process.env.QUEUE_SITE || 'site.json', 'utf8'))
  return validateSite(cfg)
}
/** 校验业务、限额及可显示的大厅信息。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function validateSite(cfg) {
  const plain = (s, len = 80) => typeof s === 'string' && s.length <= len && !/[<>&"'\x00-\x1f]/.test(s)
  const limit = (n) => Number.isInteger(n) && n >= 0 && n <= 99999
  if (
    !plain(cfg.name, 24) ||
    !cfg.name.trim() ||
    !plain(cfg.address) ||
    !plain(cfg.hours) ||
    !plain(cfg.phone, 30) ||
    !/^[+\d ()-]*$/.test(cfg.phone) ||
    !Array.isArray(cfg.groups) ||
    cfg.groups.length !== 2 ||
    !cfg.groups.every((g) => plain(g, 12) && g.trim()) ||
    !limit(cfg.dailyLimit) ||
    Object.keys(cfg.services).sort().join('') !== 'ABCD'
  )
    throw Error('请检查 site.json 的大厅名称、联系方式、分组和总名额')
  const services = {},
    intro = {},
    serviceLimits = {}
  for (const k of 'ABCD') {
    if (
      !plain(cfg.services[k], 12) ||
      !cfg.services[k].trim() ||
      !plain(cfg.intro[k], 240) ||
      !limit(cfg.serviceLimits[k])
    )
      throw Error('请检查业务 ' + k + ' 的名称、介绍和限额')
    services[k] = cfg.services[k]
    intro[k] = cfg.intro[k]
    serviceLimits[k] = cfg.serviceLimits[k]
  }
  if (
    !Array.isArray(cfg.news) ||
    cfg.news.length > 2 ||
    !cfg.news.every((a) => Array.isArray(a) && a.length === 2 && plain(a[0], 40) && plain(a[1], 400))
  )
    throw Error('请检查 site.json 的公告')
  const { name, groups, phone, hours, address, news, dailyLimit } = cfg
  return {
    name,
    services,
    intro,
    serviceLimits,
    groups,
    phone,
    hours,
    address,
    dailyLimit,
    news: demo
      ? [
          ['办理进度查询', '在查询进度中选择我的排队信息，查看号码和窗口。'],
          ['排队日期选择', '多日期排队支持选择今天起七天内的办理日期。'],
        ]
      : news,
  }
}
