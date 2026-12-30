# QueueDesk 值班操作与单机部署

[知华科技](https://www.zhuatech.cn/) · 商业授权微信 zhuatech / zhuatech2

窗口操作适用于两个版本。员工账号、MySQL 部署与升级请查阅[管理手册](enterprise.md)。

## 在同一台电脑试用

在源码目录执行 `npm run demo`。macOS 也可运行 `启动本地预览.command`。用三个标签页分别打开 [顾客](http://127.0.0.1:4320/#phone)、[窗口](http://127.0.0.1:4320/#desk)、[大屏](http://127.0.0.1:4320/#screen)。

1. 打开工作台右上角「队列设置」，选择「清空队列」。这项操作仅在演示中提供。
2. 顾客选择「个人业务」排队，得到 A001。切到工作台点击「呼叫下一位」，核对大屏、顾客和窗口显示同一号码。
3. 顾客到场时点「开始办理」，结束时点「完成办理」。顾客打开「历史信息 → 已完成的排队 → 评价」打分。
4. 再取一个号，试一次「重呼 → 过号」。在原位置点击「确认过号」，按 Esc 可取消确认。如果另一台设备重新呼叫，旧确认失效，号码保留。
5. 在「队列设置」中恢复示例数据，或停止后重新启动演示。

## 值班操作

- 顾客默认取当天号。也可以选择今天起七天内的日期，未来号码到办理日才进入可叫队列。日期按上海时间划分，终端时钟使用浏览器时区，建议统一终端时区。未处理的旧号优先，编号按业务连续递增，跨日不重置。
- 每个浏览器身份最多一张有效号票。访客 Cookie 有效期为 30 天。换设备、清除 Cookie 或关闭无痕窗口后可能无法找回。现场代取的号码由工作人员告知顾客，没有手机关联。
- 顾客看到的是同业务前方人数。窗口默认叫最早可办的号码，按业务筛选后可叫该业务的队首。关键词只影响列表显示。
- 窗口办理结束后可暂停服务。全部窗口暂停期间仍能取号。请在独立浏览器环境中登录不同窗口，同一浏览器的多个标签共享登录状态。下班点「退出」。
- 大屏点击「开启播报」，再进入全屏。先确认设备安装中文语音并在现场试听。断线时等待重连，操作结果不明时先查号码和操作记录，避免重复代取。

## 叫号规则

管理员进入「队列设置 → 叫号规则」。自动叫号按空闲窗口分配，手动模式需要窗口点击。每次重呼重新计算未到等待时限，开始办理后停止未到计时。

| 设置 | 执行方式 |
| --- | --- |
| 叫号未到 | 手动处理、超时过号、超时取消三选一 |
| 过号后移 | 0 表示结束本次排队。正数表示保留原号，最多后移指定数量的同日同业务等候者 |
| 过号后取消 | 0 表示不开启。正数从首次过号起按分钟计算，开始办理后停止 |
| 预计等待 | 动态模式优先参考当天同类业务首次呼叫间隔，样本不足时参考历史办理时长。也可按每号固定时长计算或隐藏 |

## 单机 SQLite 持久化部署

安装 Node.js 24 与 npm，修改 `site.json` 后执行 `npm run setup`，分别保管一次性显示的四把密钥。执行 `npm start`，访问 [工作台](http://127.0.0.1:4321/#desk)。首次创建空库。演示端口 4320 与正式端口 4321 互相独立。

`site.json` 中 `name` 是大厅名称。`services` 和 `intro` 对应 A 到 D 四个业务，`groups` 依次对应 A/B、C/D。`news` 最多两条，每条为标题和正文组成的数组。`phone`、`hours`、`address` 留空即隐藏。`dailyLimit` 是当日总名额，`serviceLimits` 为各业务名额，0 不限，取消后归还名额。营业时间只作展示。公告点赞按位置统计，更换公告不会清零。配置修改后需重启，原有号票按新名称展示。

| 环境变量 | 默认值或用途 |
| --- | --- |
| `PORT` | 4321。Compose 使用容器内固定端口 4321 |
| `QUEUE_SITE` | `site.json`，可指定部署目录外的 JSON 配置 |
| `QUEUE_DATA` | `data/`，含 queue.sqlite 和 access.json |
| `QUEUE_BACKUPS` | `backups/`，备份输出目录 |
| `PUBLIC_ORIGIN` | 留空只接受本机 Host。通过反向代理部署时使用完整 HTTPS 来源，不加尾部斜线 |

### Docker Compose

```sh
docker compose -f compose.local.yaml build
docker compose -f compose.local.yaml run --rm app npm run setup
docker compose -f compose.local.yaml up -d
docker compose -f compose.local.yaml ps
docker compose -f compose.local.yaml exec app npm run backup
docker compose -f compose.local.yaml cp app:/app/backups ./exported-backups
```

容器以 node 用户运行。数据和备份分别保存在命名卷。需要停止时运行 `docker compose -f compose.local.yaml stop`。不要删除数据卷。单机只运行一个服务实例。

### 手机与大厅设备共用服务

在已授权环境中使用专用域名与 HTTPS 反向代理。将 `PUBLIC_ORIGIN` 设置为实际来源，例如 `https://queue.example.org`。让代理保留原始 Host，转发到 `127.0.0.1:4321`，关闭 `/events` 的响应缓冲并允许长连接。顾客入口用域名加 `/#phone`，大屏用 `/#screen`。不要将本机回环地址印成现场二维码。

对外部署前应按现场流量设置入口限流、检查访问控制和日志保留策略。登录失败限速按直连地址计数，代理后的顾客可能共享限速。系统按浏览器区分访客，无法阻止清除 Cookie 后重复取号。建议先在受控网络内试运行，按预期数据量压测并定期演练恢复。

## 更换密钥与备份

- 登录会话八小时有效，服务重启后失效。执行 `node scripts/setup.js 01` 轮换 01 号窗口密钥，其他可选值为 `02`、`03`、`admin`。随后重启。容器内可执行 `docker compose -f compose.local.yaml exec app node scripts/setup.js 01` 和 `docker compose -f compose.local.yaml restart app`。
- `npm run backup` 生成一致的 SQLite 副本并校验完整性。将备份、`site.json` 和 `access.json` 分开保管，限制读取权限，禁止提交到 Git。
- 恢复时先停止写入，保留原目录。在新目录放入已校验的副本并命名为 `queue.sqlite`。设置 `QUEUE_DATA` 指向新目录，运行 `npm run setup` 生成新密钥，或从受保护的备份恢复 `access.json`。核对大厅配置后启动。用管理员核对总数、当前号和队列顺序，核验后再切换入口。
- 数据以单份队列快照存储，操作记录保留最近 150 条，号票历史不自动删除。长期使用需评估快照大小与数据保留周期。此版本没有多实例调度、员工个人审计或硬件驱动。

[返回项目主页](../README.md) · [知华科技](https://www.zhuatech.cn/)
