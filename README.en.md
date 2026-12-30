[中文](README.md) | [English](README.en.md)

# QueueDesk · Single-hall queue management

[ZhiHua Technology (Shanghai Rujing Zhihua Information Technology Co., Ltd.)](https://www.zhuatech.cn/) · v1.0.0 · Node.js 24 and SQLite

QueueDesk connects a mobile ticket page, three service counters and a waiting-room display. The interface is in Chinese. The source license permits personal study, research and non-commercial exchange.

## Try it locally

Install Node.js 24 with npm and run `npm run demo` in the project directory. No package installation is needed at runtime. Open the [customer page](http://127.0.0.1:4320/#phone), [counter](http://127.0.0.1:4320/#desk) and [display](http://127.0.0.1:4320/#screen). Switch to counter 03 and call the next ticket. [Examples](http://127.0.0.1:4320/#phone/examples) include grouped and date-based entry points. Demo mode grants full control to local visitors, stores data in memory and resets on restart. Keep it on loopback.

## Screens and workflow

Operators can issue walk-in tickets, filter by service, call, recall, start or finish service, mark a no-show and pause an idle counter.

![Counter queue and controls](docs/images/desk1366.png)

Customers choose a service and a date within seven days including today. They can track their place, cancel while waiting and rate a completed visit once.

| Choose a service | Select a date | Called to a counter |
| --- | --- | --- |
| ![Services](docs/images/phone390.png) | ![Dates](docs/images/dates390.png) | ![Call](docs/images/called390.png) |

The full-screen display prioritizes outstanding calls. Voice announcements require a compatible browser with Chinese speech support.

![Waiting-room display](docs/images/screen1366.png)

| Inline no-show confirmation | Administrator settings |
| --- | --- |
| ![No-show](docs/images/missed390.png) | ![Automatic calls, timeouts, requeue and estimates](docs/images/rules-mobile.png) |

## Run with persistent data

```sh
npm run setup
npm start
```

Store the four keys separately when first displayed. The administrator can switch counters and set rules. A counter key controls only its assigned counter. Sign in at [the desk](http://127.0.0.1:4321/#desk). Use `#phone` and `#screen` on the same port for the other views. Startup creates an empty database. Run `npm run backup` for a verified copy. Protect the key file and the hall configuration separately.

Edit [site.json](site.json) for the name, four services, two groups, notices, opening hours, contact information and daily quotas. Zero means unlimited. Restart after edits. For Docker, run `docker compose build`, `docker compose run --rm app npm run setup` and `docker compose up -d`. For remote access set `PUBLIC_ORIGIN` to the exact HTTPS origin, preserve Host and disable buffering for `/events` at the reverse proxy. See the [Chinese operations manual](docs/operations.md).

## Implementation and checks

- `server.js`, `access.js` and `representation.js` handle HTTP, session permissions, role-specific responses and server-sent events.
- `queue.js` and `config.js` implement ordering, timeouts, quotas and configuration validation.
- `public/` and `vendor/` contain the browser application, styles and local fonts.
- `scripts/` and `test/` provide initialization, backups and regression tests.

Run `npm run check` offline. For browser tests, run `npm ci` then `npm run verify` with Microsoft Edge installed. Alternatively install Chromium with `npx playwright install chromium` and run `CHANNEL=chromium npm run verify`. Tests use isolated storage.

This version runs in one process with a SQLite snapshot for one small hall. History follows a browser cookie. Opening hours are informational. Location checks are demo-only. There is no integration with messaging services, printers or multi-site synchronization.

## License and contact

The [ZhuaTech Non-Commercial Source License 1.0](LICENSE) requires prior written authorization for commercial use. [Third-party licenses](vendor/README.md) remain in force.

Contact [han@zhuatech.cn](mailto:han@zhuatech.cn) or [jack@zhuatech.cn](mailto:jack@zhuatech.cn) for commercial licensing or customization. WhatsApp [+86 17521234993](https://wa.me/8617521234993).
