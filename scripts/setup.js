// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { dataDir, loadSite } from '../config.js'
import { roles, keysFile, token, digest } from '../access.js'
loadSite()
mkdirSync(dataDir, { recursive: true, mode: 0o700 })
const rotate = process.argv.slice(2).find((x) => x !== '--json')
const exists = existsSync(keysFile)
if (exists && !rotate) {
  console.log('已初始化。可运行 npm start。')
  process.exit(0)
}
if (rotate && (!exists || !roles.includes(rotate))) throw Error('请先初始化，再指定 admin、01、02 或 03')
const hashes = exists ? JSON.parse(readFileSync(keysFile, 'utf8')) : {}
const result = {}
for (const role of rotate ? [rotate] : roles) {
  const key = token()
  hashes[role] = digest(key)
  result[role] = key
}
const file = keysFile + '.' + process.pid + '.tmp'
writeFileSync(file, JSON.stringify(hashes), { flag: 'wx', mode: 0o600 })
renameSync(file, keysFile)
if (process.argv.includes('--json')) console.log(JSON.stringify(result))
else {
  console.log('请分别保管密钥，仅在这里显示一次。更换密钥后请重启服务。')
  for (const [role, key] of Object.entries(result))
    console.log(role === 'admin' ? '管理员' : role + ' 号窗口', key)
}
