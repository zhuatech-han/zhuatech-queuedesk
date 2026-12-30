# QueueDesk 2.0 部署与管理

[知华科技（上海如静知华信息科技有限公司）](https://www.zhuatech.cn/) · 商业授权微信 zhuatech / zhuatech2

## 首次启动

在独立目录解压源码。使用 Node.js 24.19、Docker Compose v2（支持 `--wait`）和 BuildKit。首次构建需能访问镜像仓库、Maven Central 和 npm。以下命令均在仓库根目录执行。

```sh
node scripts/init-env.js
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 180
docker compose ps
curl -fsS http://127.0.0.1:4322/api/health
```

成功时返回 `UP`。脚本仅创建新文件。请在本机私下查看 `.env`，限制读取权限，切勿发到聊天、日志或工单。只向管理员提供首次密码。修改配置后执行 `docker compose up -d --wait`。不要发布 `docker compose config` 的完整展开结果。

| 变量 | 设置 |
| --- | --- |
| WEB_PORT | 默认 4322，仅绑定本机。端口被占用时在 .env 内换成空闲端口 |
| ADMIN_PASSWORD | 首次建库为 admin 生成 BCrypt 摘要。已有账号改密在员工账号页操作，修改环境变量不会重置密码 |
| DATABASE_PASSWORD / MYSQL_ROOT_PASSWORD | MySQL 应用与维护凭据。已有数据卷须同时在数据库中轮换对应口令 |
| ENGINE_SECRET | Spring 与规则服务共用，轮换时同步重建这两个容器 |
| COOKIE_SECURE | 本机 HTTP 为 false。使用独立域名、同源 HTTPS 代理后设为 true，代理需覆盖页面与 /api/ |

## 开厅和值班

1. 打开 [窗口工作台](http://127.0.0.1:4322/#desk)，用 admin 登录后进入[运营管理](http://127.0.0.1:4322/admin.html)。在员工账号中更换口令，重新登录。新口令至少 12 个字符且不超过 72 个 UTF-8 字节。
2. 在「业务与参数」核对四类服务、营业信息、公告、总名额和各业务限额。0 表示该项不限。营业时间仅供展示。管理员在工作台的「队列设置」选择自动或手动叫号及过号规则。
3. 建立部门，按岗位建角色，再为每位员工创建独立账号并分配 01、02 或 03 号窗口。窗口专员只可操作所分配的窗口。叫号规则权限需配窗口叫号，导出需配运营概览。菜单显隐决定入口，接口另行核权。管理员保留全部入口。修改账号后旧会话失效。
4. 用独立浏览器登录窗口。顾客从 [取号页](http://127.0.0.1:4322/#phone) 选日期及业务。大屏从 [候场页](http://127.0.0.1:4322/#screen) 开启播报。跨设备访问需换成代理域名。详见[值班操作](operations.md)。
5. 在运营概览按办理日期查各业务和状态，导出 CSV。等待时间从取号算到首次呼叫，含提前预约时间。审计页显示最近 1000 条记录。离岗退出，服务重启或会话闲置八小时后需重新登录。

## 备份与恢复

MySQL 通过 Compose 项目名区分数据卷。固定工作目录和项目名。备份前确认 `docker compose ps` 指向预期实例。使用自定义环境文件时，给维护脚本及 Compose 设置相同的 `COMPOSE_ENV_FILES` 和 `COMPOSE_PROJECT_NAME`。

```sh
node scripts/database.js backup
```

将输出的 SQL 和相邻的 .sha256 文件加密离线保存，另存私有环境配置。备份包含账号摘要和业务记录。只恢复自己保管且可信的备份。在另一个目录使用新项目名、新端口和新的 .env，**只启动 MySQL**。以下文件名需换成实际备份路径。

```sh
export COMPOSE_PROJECT_NAME=queuedeskrestore
docker compose up -d --wait mysql
node scripts/database.js restore-new /path/to/queuedesk-123.sql
docker compose up -d --build --wait
```

脚本检查空库和 SHA-256，已有表时拒绝恢复。使用备份时的账号密码登录，核对号票、人员和统计后再切换入口。出错时保留原库，并在另一个空库重新演练。停止实例用 `docker compose stop`，不要删除数据卷。

## 从 1.x 升级

1. 暂停旧版写入，在旧目录执行 `npm run backup`，保留原 SQLite、密钥和 site.json。升级期间只读备份副本。演示库不可导入。
2. 在新目录生成 .env，使用全新项目名，运行下列命令。路径换成旧版已校验的备份及配置。不要先打开网页取号。

```sh
export COMPOSE_PROJECT_NAME=queuedeskupgrade
docker compose up -d --build --wait backend
docker compose stop backend
node scripts/database.js import-v1 /path/to/queue.sqlite /path/to/site.json
docker compose up -d --build --wait
```

3. 核对旧号、队列顺序和业务参数。导入使用事务，已有业务数据或不合规的旧配置会拒绝写入。后端重启后从快照生成报表记录。旧密钥和登录会话不迁移，重新建员工账号。切换域名或浏览器可能使访客无法找回旧票，建议清完在办票后切换。回退时先停新版并核对新增业务，再启用旧版，避免两个库并行写入。
4. 后续 2.x 更新先备份，在副本演练 `docker compose up -d --build --wait`。Flyway 按版本执行新增 SQL，不改历史文件。校验失败先核对版本和备份，禁止直接删除迁移记录。

## 运行边界

仅对本机暴露 Nginx。外部代理需配置 TLS、来源限制和限流，核实代理后多个终端共用 IP 的影响。MySQL、后端和规则服务均不开放主机端口。禁止共享数据库凭据。定期演练恢复，按实际要求制定历史保留及清除计划。单厅使用单份队列快照，历史增长会增加读写成本，未做高可用或容量承诺。部署前请核对[授权条件](../LICENSE)。

启动异常先看 `docker compose ps`，再查看 `docker compose logs --tail=80 backend`。排查数据库凭据、端口、仓库连接、数据库迁移或浏览器 Cookie。分享日志前删除敏感内容。
