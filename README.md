[中文](README.md) | [English](README.en.md)

# QueueDesk · 知华排队叫号系统

[知华科技（上海如静知华信息科技有限公司）](https://www.zhuatech.cn/) · v1.0.0 · Node.js 24 + SQLite

适用于单个营业厅的排队办理。顾客在手机上选业务、取号、看进度。工作人员在三个窗口共用一条队列，候场大屏同步显示号码和窗口。自有源码仅供非商业学习研究，商业使用须取得书面授权。

## 本地试用

安装 Node.js 24 和 npm。在源码目录运行以下命令，启动时无需联网安装依赖。

```sh
npm run demo
```

分别打开[顾客取号](http://127.0.0.1:4320/#phone)、[窗口工作台](http://127.0.0.1:4320/#desk)和[候场大屏](http://127.0.0.1:4320/#screen)。在工作台切换到 03 号窗口，点击「呼叫下一位」，观察大屏变化。[其他取号入口](http://127.0.0.1:4320/#phone/examples)包含分组、折叠和日期选择。演示模式免登录，数据只存在内存中，重启后恢复示例。不要对外转发演示端口。

## 操作界面

窗口按队首叫号。可按业务叫号、代取号、重呼、开始或完成办理。点击过号会在当前号码旁确认，其他窗口的无关更新不会打断操作。

![工作台的当前号、队列与窗口操作](docs/images/desk1366.png)

顾客可选今天起七天内的日期，查看同类业务前方人数、取消等候中的号码，办理结束后从历史记录评分。

| 选择业务 | 选择日期 | 叫号提醒 |
| --- | --- | --- |
| ![取号](docs/images/phone390.png) | ![日期](docs/images/dates390.png) | ![窗口提示](docs/images/called390.png) |

候场大屏可切换全屏并手动开启语音。窗口人员开始办理后，大屏优先提示仍在呼叫的顾客。

![候场大屏](docs/images/screen1366.png)

| 过号确认 | 管理员规则 |
| --- | --- |
| ![过号操作](docs/images/missed390.png) | ![自动叫号、超时、后移与等待估算](docs/images/rules-mobile.png) |

## 持久化运行

```sh
npm run setup
npm start
```

首次初始化会显示管理员和 01、02、03 三个窗口的独立密钥，请分开保管。服务启动时创建空库。打开[登录页](http://127.0.0.1:4321/#desk)，使用对应密钥。管理员可切换窗口并调整叫号规则，普通窗口只可操作自己的窗口。顾客与大屏入口使用同一端口上的 `#phone` 和 `#screen`。

- 在 [site.json](site.json) 设置大厅名称、四项业务、两组分类、公告、联系方式及每日限额，修改后重启。限额为 0 表示不限。
- 使用 `npm run backup` 创建经完整性检查的数据库副本。密钥配置和大厅配置另行保管。
- [操作与部署手册](docs/operations.md)包含 Docker Compose、HTTPS 反向代理、密钥轮换、恢复和故障排查。

## 代码与验证

| 路径 | 用途 |
| --- | --- |
| `server.js`、`access.js`、`representation.js` | HTTP、会话权限、按角色返回数据、SSE 同步 |
| `queue.js`、`config.js` | 队列状态、超时处理、限额与配置校验 |
| `public/`、`vendor/` | 原生 JavaScript 页面、本地样式与字体 |
| `scripts/`、`test/` | 初始化、备份、规则测试与多端回归 |

`npm run check` 可离线检查语法、主题资源和队列规则。完整浏览器测试在安装 Microsoft Edge 后运行 `npm ci` 和 `npm run verify`。也可使用 `npx playwright install chromium` 后执行 `CHANNEL=chromium npm run verify`。测试用独立数据库，截图保存在 `review/`。

## 使用边界与许可

单进程运行，SQLite 保存队列快照，适合小型单厅。服务时间以页面文字展示，未按时段自动停发。浏览器 Cookie 用来找回本机号码。未接入微信消息、短信、硬件打印机或多门店同步。距离判断仅用于本地示例。大屏播报依赖设备语音支持。

自有代码使用 [ZhuaTech 非商业源码许可 1.0](LICENSE)，限个人学习、技术研究与非商业交流。未经上海如静知华信息科技有限公司书面授权不得商用。第三方组件保留[原始许可](vendor/README.md)。

**商业授权或深度定制开发请联系知华科技** · [官网](https://www.zhuatech.cn/)

| 微信 zhuatech | 微信 zhuatech2 |
| --- | --- |
| <img src="public/brand/wechat-zhuatech.png" width="180" alt="微信 zhuatech"> | <img src="public/brand/wechat-zhuatech2.png" width="180" alt="微信 zhuatech2"> |
