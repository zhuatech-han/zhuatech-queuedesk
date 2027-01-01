[中文](README.md) | [English](README.en.md)

# QueueDesk · 知华排队叫号系统

[知华科技（上海如静知华信息科技有限公司）](https://www.zhuatech.cn/) · v2.1.0 · Spring Boot、Vue 3、MySQL 8.4

适合单个营业厅的取号、窗口服务和候场显示。顾客在手机上看排队进度，三个窗口共用一条队列，主管按业务查看等候和办理情况。多个窗口同时呼叫时，同一张号票只会分配一次。

商业授权或深度定制开发请联系知华科技。微信 `zhuatech`、`zhuatech2` · [微信二维码](#反馈与授权) · [han@zhuatech.cn](mailto:han@zhuatech.cn)

[更多截图](#实际页面) · [部署说明](docs/enterprise.md) · [操作手册](docs/operations.md) · [非商业许可](LICENSE)

![窗口按队首呼叫、重呼或办结。过号在原处确认，其他终端重呼后旧确认失效。](docs/images/enterprise/desk.png)

窗口按队首呼叫、重呼或办结。过号在原处确认，其他终端重呼后旧确认失效。

## 先跑一次叫号

安装 Node.js 24.19，执行 `npm run demo`。分别打开[顾客取号](http://127.0.0.1:4320/#phone)、[窗口工作台](http://127.0.0.1:4320/#desk)和[候场大屏](http://127.0.0.1:4320/#screen)。在队列设置清空示例，取一张号，再点「呼叫下一位」。演示免登录，数据只保留到进程退出。单机 SQLite 模式使用 `npm run setup`、`npm start`，默认端口 4321，详见[值班与单机手册](docs/operations.md)。

## 部署含运营后台的完整版本

需要 Node.js 24.19、Docker Compose v2 和 BuildKit。首次构建需联网。源码根目录执行以下命令。

```sh
node scripts/init-env.js
docker compose up -d --build --wait --wait-timeout 180
curl -fsS http://127.0.0.1:4322/api/health
```

打开[工作台](http://127.0.0.1:4322/#desk)，用 `admin` 和本机 `.env` 内随机生成的 `ADMIN_PASSWORD` 登录，进入[运营管理](http://127.0.0.1:4322/admin.html)改密并建立员工账号。顾客使用 [/#phone](http://127.0.0.1:4322/#phone)，大屏使用 [/#screen](http://127.0.0.1:4322/#screen)。

端口冲突时在启动前改 `.env` 的 `WEB_PORT`。`DATABASE_PASSWORD`、`MYSQL_ROOT_PASSWORD` 和 `ENGINE_SECRET` 分别用于数据库应用账号、数据库维护和内部服务认证。默认只监听本机，跨设备请配置同源 HTTPS 代理并设 `COOKIE_SECURE=true`。参见[变量表](.env.example)和[部署手册](docs/enterprise.md)。

## 实际页面

### 顾客、窗口和大屏

员工登录后进入所分配的窗口。

![员工登录后进入所分配的窗口。](docs/images/enterprise/login.png)

顾客按业务取号，叫到时可见目标窗口。

<img src="docs/images/enterprise/phone.png" width="280" alt="顾客取号"> <img src="docs/images/enterprise/call.png" width="280" alt="到号提醒">

候场大屏显示当前叫号、各窗口和等候人数。

![候场大屏显示当前叫号、各窗口和等候人数。](docs/images/enterprise/screen.png)

### 运营管理

按办理日期查询各业务的等待、完成和取消情况，导出 CSV。

![按办理日期查询各业务的等待、完成和取消情况，导出 CSV。](docs/images/enterprise/stats.png)

配置员工所属部门、角色和窗口，停用账号后旧会话失效。

![配置员工所属部门、角色和窗口，停用账号后旧会话失效。](docs/images/enterprise/accounts.png)

按姓名、账号或状态查找员工。查看详情、修改资料后，列表保留原筛选和页码。

![员工详情](docs/images/enterprise/staff-detail.png)

![编辑员工](docs/images/enterprise/staff-edit.png)

<img src="docs/images/enterprise/staff-phone.png" width="224" alt="手机员工列表"> <img src="docs/images/enterprise/staff-view.png" width="224" alt="手机详情"> <img src="docs/images/enterprise/staff-form.png" width="224" alt="手机编辑">

按岗位授予窗口、统计、导出、审计和配置权限。

![按岗位授予窗口、统计、导出、审计和配置权限。](docs/images/enterprise/role.png)

维护业务名称、名额、公告及营业信息。

![维护业务名称、名额、公告及营业信息。](docs/images/enterprise/site.png)

[手机端运营概览](docs/images/enterprise/mobile.png) · [预约日期](docs/images/dates390.png) · [过号记录](docs/images/missed390.png) · [叫号规则](docs/images/rules-mobile.png)

## 工程与数据

| 目录或文件 | 职责 |
| --- | --- |
| [public](public) | 顾客七日内取号、取消、评价，窗口代取、办理、暂停和大屏播报。完整版约每两秒刷新 |
| [frontend](frontend) | Vue 3、Vite 管理台，含部门、菜单、角色、员工、统计、参数与审计。Nginx 同源转发 API |
| [backend](backend) | Java 21、Spring Boot、Spring Security、BCrypt、JPA 与 JDBC。处理会话、权限、事务、统计及审计 |
| [engine.js](engine.js)、[queue.js](queue.js) | 内部 Node.js 24 服务执行队列规则，不单独保存数据 |
| [数据库迁移](backend/src/main/resources/db/migration) | Flyway 按 V1、V2 初始化 MySQL 的 zhuatech_queuedesk。先建目录、角色、菜单和大厅，再建号票、审计和索引 |
| [scripts](scripts)、[test](test) | 初始化、备份、迁移与浏览器回归 |

新库含营业厅、三个预设角色、七项菜单和管理员，号票为空。升级前执行 `node scripts/database.js backup`。2.x 启动时自动应用后续迁移。1.x 先在原目录执行 `npm run backup`，再按[迁移与恢复步骤](docs/enterprise.md)将副本导入独立新库。旧员工密钥不迁移。

## 验证与排查

以下为 POSIX 终端命令。最后一组测试会写入数据，必须使用全新测试项目、空卷和空闲端口。Docker 构建会执行 Maven 测试、前端格式检查、ESLint 和生产构建。

```sh
npm ci --ignore-scripts
npx playwright install chromium
CHANNEL=chromium npm run verify
WEB_PORT=14572 node scripts/init-env.js .env.qa
docker compose -p queuedeskqa --env-file .env.qa up -d --build --wait --wait-timeout 180
CHANNEL=chromium QUEUE_TEST_ENV=.env.qa npm run test:enterprise
CHANNEL=chromium QUEUE_TEST_ENV=.env.qa node test/console.js
docker compose -p queuedeskqa --env-file .env.qa stop
```

- 启动失败先看 `docker compose ps` 与 `docker compose logs --tail=80 backend`。已有卷以库内密码为准，修改首次口令不会重置账号。
- 找不到号票时检查域名和浏览器 Cookie。大屏无声时先手动开启播报并检查中文语音。营业时间仅展示，距离判断限演示。未接入短信、微信通知、硬件打印或跨门店调度。
- 单厅快照会随历史增长。正式使用前需自行评估容量、备份恢复、权限与网络隔离。禁止提交 .env、完整日志、备份和真实用户信息。

## 反馈与授权

在 [Issues](https://github.com/zhuatech-han/zhuatech-queuedesk/issues) 提供版本、步骤和脱敏现象。贡献修改请附回归测试和涉及页面截图。安全问题请私发 [han@zhuatech.cn](mailto:han@zhuatech.cn)，不要公开凭据或漏洞细节。

**源码公开、非商业使用。** 软件按现状提供，使用条件和免责声明见 [LICENSE](LICENSE)，[第三方许可](vendor/README.md)单独保留。

本项目由知华科技（上海如静知华信息科技有限公司）提供公开源码学习版本，主要用于个人学习、技术研究与非商业交流。未经书面授权不得商用。企业信息化建设、中小企业数字化转型、中小企业 AI 转型、私有化部署、软件外包、软件项目外包、软件实施、FDE 外包、OPC 技术支持及深度定制开发，请访问知华科技官网 <https://www.zhuatech.cn/>，或添加微信 zhuatech、zhuatech2 咨询。

**商业授权或深度定制开发请联系知华科技**

| 微信 zhuatech | 微信 zhuatech2 |
| --- | --- |
| <img src="public/brand/wechat-zhuatech.png" width="180" alt="微信 zhuatech"> | <img src="public/brand/wechat-zhuatech2.png" width="180" alt="微信 zhuatech2"> |
