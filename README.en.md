[中文](README.md) | [English](README.en.md)

# QueueDesk · Queue management for a single service hall

[ZhiHua Technology (Shanghai Rujing Zhihua Information Technology Co., Ltd.)](https://www.zhuatech.cn/) · v2.1.0 · Spring Boot, Vue 3 and MySQL 8.4

Visitors take a ticket on their phones and see which counter to visit. Three counters share the same queue. Concurrent calls assign a ticket only once. Supervisors can review waiting times, service volumes and staff actions.

For licensing or customization contact [han@zhuatech.cn](mailto:han@zhuatech.cn) or [jack@zhuatech.cn](mailto:jack@zhuatech.cn). WhatsApp [+86 17521234993](https://wa.me/8617521234993).

[Screenshots](#screens-from-a-running-instance) · [Deployment](#deploy-with-the-operations-console) · [License](LICENSE)

![Call the next ticket, repeat a call or finish service. A new call invalidates a pending no-show confirmation.](docs/images/enterprise/desk.png)

Call the next ticket, repeat a call or finish service. A new call invalidates a pending no-show confirmation.

## Try one visit

With Node.js 24.19, run `npm run demo`. Open [tickets](http://127.0.0.1:4320/#phone), [counters](http://127.0.0.1:4320/#desk) and the [lobby display](http://127.0.0.1:4320/#screen). Clear sample tickets in queue settings, take a ticket and call the next visitor. This in-memory demo needs no sign-in and resets on exit. For the standalone SQLite edition, run `npm run setup` followed by `npm start` on port 4321. See the [operator guide in Chinese](docs/operations.md).

## Deploy with the operations console

Use Node.js 24.19, Docker Compose v2 with BuildKit and network access to the package registries. Run from the repository root.

```sh
node scripts/init-env.js
docker compose up -d --build --wait --wait-timeout 180
curl -fsS http://127.0.0.1:4322/api/health
```

Sign in at the [counter](http://127.0.0.1:4322/#desk) as `admin` with the randomly generated `ADMIN_PASSWORD` from your private `.env`. Change it under staff accounts in the [console](http://127.0.0.1:4322/admin.html). Set up staff before opening the [ticket page](http://127.0.0.1:4322/#phone) and [display](http://127.0.0.1:4322/#screen).

Change `WEB_PORT` in .env before startup if necessary. `DATABASE_PASSWORD` and `MYSQL_ROOT_PASSWORD` belong to separate MySQL accounts. `ENGINE_SECRET` authenticates internal calls. The default binding is loopback only. For other devices, use a same-origin HTTPS reverse proxy and set `COOKIE_SECURE=true`. Keep credentials, logs and backups private. See [environment variables](.env.example).

## Screens from a running instance

### Visitors, staff and lobby

Sign in to the assigned counter.

![Sign in to the assigned counter.](docs/images/enterprise/login.png)

Customers choose a service and see their counter when called.

<img src="docs/images/enterprise/phone.png" width="280" alt="Take a ticket"> <img src="docs/images/enterprise/call.png" width="280" alt="Ticket called">

The lobby display shows the latest call, counter assignments and waiting count.

![The lobby display shows the latest call, counter assignments and waiting count.](docs/images/enterprise/screen.png)

### Operations console

Filter by visit date, compare service volumes and export CSV.

![Filter by visit date, compare service volumes and export CSV.](docs/images/enterprise/stats.png)

Assign staff to departments, roles and counters. Disabling an account invalidates its sessions.

![Assign staff to departments, roles and counters. Disabling an account invalidates its sessions.](docs/images/enterprise/accounts.png)

Search by name or account and filter by status. View or edit an employee without losing your place in the list.

![Employee details](docs/images/enterprise/staff-detail.png)

![Edit employee](docs/images/enterprise/staff-edit.png)

<img src="docs/images/enterprise/staff-phone.png" width="224" alt="Staff list"> <img src="docs/images/enterprise/staff-view.png" width="224" alt="Details"> <img src="docs/images/enterprise/staff-form.png" width="224" alt="Edit">

Grant counter, reporting, export, audit and configuration permissions by role.

![Grant counter, reporting, export, audit and configuration permissions by role.](docs/images/enterprise/role.png)

Edit service names, quotas, announcements and opening information.

![Edit service names, quotas, announcements and opening information.](docs/images/enterprise/site.png)

[Mobile overview](docs/images/enterprise/mobile.png) · [Visit dates](docs/images/dates390.png) · [Missed calls](docs/images/missed390.png) · [Queue rules](docs/images/rules-mobile.png)

## Architecture and data

| Source | Responsibility |
| --- | --- |
| [public](public) | Book within seven days, cancel, rate a visit, issue tickets at a counter, call, pause and announce. The full deployment polls about every two seconds. |
| [frontend](frontend) | Vue 3 and Vite for staff, departments, roles, menus, reports, settings and audit history. Nginx proxies the API. |
| [backend](backend) | Java 21, Spring Boot, Spring Security, BCrypt, JPA and JDBC for sessions, authorization, transactions, reporting and audit |
| [engine.js](engine.js) and [queue.js](queue.js) | Internal stateless Node.js 24 rule engine |
| [Migrations](backend/src/main/resources/db/migration) | Flyway creates the directory and hall in V1, then tickets, audit records and indexes in V2 in the zhuatech_queuedesk database. |
| [scripts](scripts) and [test](test) | Setup, backup, migration and browser checks |

A new deployment starts with one hall, three roles, seven menu entries, an administrator and no tickets. Run `node scripts/database.js backup` before upgrading. New migrations run on startup. For recovery start only MySQL in a separate empty project, then run `node scripts/database.js restore-new FILE.sql` with the adjacent checksum before starting all services.

For 1.x, stop writes and run `npm run backup` in the old directory. In a new deployment start the backend with its dependencies, then stop the backend. Run `node scripts/database.js import-v1 COPY.sqlite OLD_SITE.json` before accepting any tickets. Restart all services and verify counts. Recreate staff accounts. Keep the old database and credentials offline. See the [deployment and recovery guide in Chinese](docs/enterprise.md).

## Verification and troubleshooting

Use a POSIX shell and a fresh, isolated test database. The integration suite writes test records. Docker builds also run Maven tests, formatting checks, ESLint and a production frontend build.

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

- Check `docker compose ps` and `docker compose logs --tail=80 backend` for startup failures. Changing the initial password variable does not reset an existing account.
- Check browser cookies and the hostname for missing tickets. Enable announcements manually and install a Chinese voice on the display device. Opening hours are informational. Distance checks are demo-only. Messaging, hardware printers and multi-site dispatch are outside this edition.
- The queue snapshot grows with history. Assess capacity, access control, backup recovery and network isolation before deployment.

## Contributions, support and license

Include the version, reproduction steps and sanitized output in [issues](https://github.com/zhuatech-han/zhuatech-queuedesk/issues). Include regression tests and relevant screenshots with changes. Report security concerns privately to [han@zhuatech.cn](mailto:han@zhuatech.cn).

Source is available for personal study, technical research and non-commercial exchange. Commercial use, private enterprise deployment and custom development require prior written authorization. Provided as is without warranty under the [ZhuaTech Non-Commercial Source License 1.0](LICENSE). [Third-party licenses](vendor/README.md) remain in force.
