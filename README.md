<div align="center">

<img src="backend/public/favicon.svg" alt="" width="84" height="84">

# Pool Tables Manager

**Run your whole pool hall from one screen**: live tables and timers, billing, drink orders from the
player's phone, payments, reports and French VAT compliance, all self-hosted.

[![Latest release](https://img.shields.io/github/v/release/sbourdeaud/pool-tables-manager?label=release&color=10b981)](https://github.com/sbourdeaud/pool-tables-manager/releases/latest)
[![CI](https://github.com/sbourdeaud/pool-tables-manager/actions/workflows/ci.yml/badge.svg)](https://github.com/sbourdeaud/pool-tables-manager/actions/workflows/ci.yml)
[![Docker image](https://img.shields.io/badge/docker-ghcr.io-2496ed?logo=docker&logoColor=white)](https://github.com/sbourdeaud/pool-tables-manager/pkgs/container/pool-tables-manager)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![11 languages](https://img.shields.io/badge/languages-11-8b5cf6)](#features)

<a href="https://cdn.jsdelivr.net/gh/sbourdeaud/pool-tables-manager@v1.11.2/docs/media/demo.mp4"><img src="docs/media/demo-preview.gif" alt="Pool Tables Manager in action: the live dashboard with animated tables, ordering drinks from a phone, and rearranging tables in edit mode" width="880"></a>

**[▶ Watch the full 1-minute demo](https://cdn.jsdelivr.net/gh/sbourdeaud/pool-tables-manager@v1.11.2/docs/media/demo.mp4)**

[Quick start](#quick-start) · [Features](#features) · [Screenshots](#screenshots) · [Documentation](#documentation)

</div>

## Highlights

<table>
<tr>
<td width="33%" valign="top">

**🎱 Live floor view**<br>
Every table, timer, player count and running tab at a glance, with optional looping game animations
on busy tables.

</td>
<td width="33%" valign="top">

**📱 Players order from their phone**<br>
Each table has a QR code: players follow their time and tab live and order drinks. No app to install.

</td>
<td width="33%" valign="top">

**💶 Checkout in seconds**<br>
Per-player billing, split payments in cash or by card, receipts, refunds and credit notes.

</td>
</tr>
<tr>
<td valign="top">

**🧾 Reports and VAT built in**<br>
Financial charts, PDF/Excel export, a French VAT (TVA) ledger, period closures and day-close
reconciliation.

</td>
<td valign="top">

**📺 Public status board**<br>
Opening hours, free tables, hourly rates and waiting lists for a screen in your venue.

</td>
<td valign="top">

**🐳 Self-hosted in one command**<br>
`docker compose up -d`, with automatic database migrations, one-click backups and an 11-language
interface.

</td>
</tr>
</table>

## Features

- **Session management:** live sessions, players and table usage with timers, plus a dashboard edit mode to
  add, remove, drag and renumber tables
- **Billing:** hourly table-time slots split between numbered players, subscriber discounts, per-player
  settlement, adjustable shares and split-even checkout
- **Subscriptions:** monthly plans with automatic discounts and renewal tracking
- **Drink ordering:** a categorised menu (cold, warm, alcoholic, other) that players order from on their phone
  (PIN-protected); staff get an audio alert and fulfil orders from the dashboard queue
- **QR codes:** every active table shows a QR code for its player view, with a configurable public hostname
- **Dashboard layouts:** collapsible sections with an icon navigator, or one table type per tab; tile
  backgrounds (flags, top-down tables or your own pictures) and optional table animations
- **Reporting:** financial reports by day, week, month, quarter or year with charts, PDF/Excel export and
  email delivery; financial, VAT and day-close figures count sales when they are paid
- **Payments (optional POS):** cash and card-terminal payments with split payers and change, payment methods
  on receipts, cash-shift reconciliation, refunds with **VAT credit notes (avoir)**, day-close reconciliation
  tied to accounting closures and per-method CSV export. Off by default; enable it in Settings
- **French VAT (TVA) compliance:** per-item VAT rates, an anti-tamper audit trail, sequential receipts, a VAT
  report with CSV ledger export and period closures. See [VAT-COMPLIANCE.md](VAT-COMPLIANCE.md)
- **Database backups:** one-click export of a consistent, compressed snapshot and transactional restore
- **Authentication:** OIDC single sign-on or a local admin password
- **11 languages:** English, French, German, Spanish, Italian, Dutch, Arabic, Portuguese, Chinese, Japanese and
  Korean, for the staff app, the player view and the status board
- **Public status board:** venue open or closed from opening hours, hourly rate per table type and live
  availability
- **Currencies:** 112 currencies covering the countries where the supported languages are spoken, with Stripe
  currency mapping

## Screenshots

All screenshots use the dark theme; a light theme is one click away in the header.

### Dashboard

Live sessions with timers, per-table QR codes, pending drink orders, an icon navigator and collapsible
groups. Each table type uses a top-down table background here, and occupied tables play their game
animation:

![Dashboard with top-down table backgrounds and active sessions](docs/screenshots/dashboard.png)

Tile backgrounds are set per table type in Admin → Table Types & Inventory: none, a flag, a top-down table
or an uploaded picture, with adjustable gradient transparency.

<table>
<tr>
<th width="50%">No background</th>
<th width="50%">Flags</th>
</tr>
<tr>
<td><img src="docs/screenshots/dashboard-no-overlay.png" alt="Dashboard without tile backgrounds"></td>
<td><img src="docs/screenshots/dashboard-overlays-flags.png" alt="Dashboard with flag backgrounds"></td>
</tr>
</table>

**Edit mode:** add, remove and drag tables, bring tables back from maintenance, and switch the layout and
animations. Numbers update as you go, and everything is saved when you press Done:

![Dashboard edit mode](docs/screenshots/dashboard-edit.png)

**Tabs layout:** one table type per tab:

![Dashboard in tabs layout](docs/screenshots/dashboard-tabs.png)

### For players and your venue

<table>
<tr>
<th width="34%">Player table view</th>
<th width="66%">Public status board (<code>/status</code>)</th>
</tr>
<tr>
<td valign="top"><img src="docs/screenshots/table-view.png" alt="Player table view with live timer, tab and drink ordering"></td>
<td valign="top"><img src="docs/screenshots/public-status.png" alt="Public status board"></td>
</tr>
</table>

The player view opens when a player scans a table's QR code (PIN-protected) and shows the live timer, the
tab and categorised drink ordering. The status board shows whether the venue is open, the hourly rate
for each table type and live availability.

### Payments (optional POS)

Per-player splits, split-even, cash and card payments, the card-terminal flow and cash-shift
reconciliation:

![Checkout with split cash/card payments](docs/screenshots/pos-checkout.png)

<details>
<summary><b>Card terminal and Cash & Payments</b></summary>

![Card terminal waiting for the customer](docs/screenshots/pos-card.png)

![Cash & Payments with day-close reconciliation](docs/screenshots/pos-cash.png)

</details>

### Reports and VAT

Revenue by table type, drinks and subscriptions, with a distribution chart and, for multi-day periods, a
revenue-over-time chart; the invoices and utilisation tabs sit alongside:

![Financial reports](docs/screenshots/reports-financial.png)

<details>
<summary><b>VAT / TVA report</b>: per-rate breakdown, CSV ledger export and accounting period closures</summary>

![VAT report](docs/screenshots/vat-report.png)

</details>

### Administration

![Admin panel](docs/screenshots/admin-panel.png)

<details>
<summary><b>Table inventory, drinks menu, settings, backups, help, API reference and login</b></summary>

**Table inventory:** table-type ball icons, tile backgrounds, inline renumbering, maintenance mode and
ordered type groups:

![Table inventory](docs/screenshots/table-inventory.png)

**Drinks menu:** categories group the menu on the player ordering screen:

![Drink menu management with categories](docs/screenshots/drinks-menu.png)

**Settings:** branding, localisation, dashboard layout and animations, fiscal, email and security:

![Settings page](docs/screenshots/settings.png)

**Database backup:** download a compressed snapshot or restore one:

![Database backup](docs/screenshots/backup.png)

**In-app documentation:** the Help menu renders the User Guide with a table of contents, and `/api-docs` is an
interactive Swagger UI:

![In-app help](docs/screenshots/help.png)

![API reference (Swagger UI)](docs/screenshots/api-docs.png)

**Login:** a full-page local admin login (OIDC deployments redirect to the identity provider):

![Login page](docs/screenshots/login.png)

</details>

## Quick Start

```bash
git clone https://github.com/sbourdeaud/pool-tables-manager.git
cd pool-tables-manager
```

**Option A — prebuilt image** (published to GHCR on every release, amd64 + arm64):

```bash
docker compose pull && docker compose up -d
```

Pin a version with `IMAGE_TAG`, e.g. `IMAGE_TAG=v1.1.0 docker compose pull && IMAGE_TAG=v1.1.0 docker compose up -d`.

**Option B — build from source:**

```bash
docker compose up -d --build
```

In both cases the application initialises the database (all migrations), generates the Prisma client
and starts the server automatically.

**Access**: <http://localhost:3000> — on first launch you are asked to define the local admin password
(or enable OIDC later in Settings → Security).

## Technology Stack

| Layer     | Stack                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------- |
| Frontend  | React 19 · TypeScript 7 · Vite 8 · Tailwind CSS 4 · shadcn-style components on Radix UI (CLI-enabled) |
| Backend   | Node.js 22 · Express 5 · Prisma ORM 7 (driver adapter) · openid-client 6 · nodemailer               |
| Database  | PostgreSQL 18                                                                                       |
| Testing   | Jest 30 + Supertest (API integration)                                                               |
| Packaging | Docker & Docker Compose                                                                            |

The React app is built into `backend/public/` and served by Express (staff SPA at `/`, player app at
`/tableN`, public board at `/status`). The previous vanilla-JS client is archived at `/classic/`
(unlinked) for reference and rollback.

## Development

```bash
# Backend API tests (Node 22 required)
cd backend && npm test

# Frontend dev server (proxies /api and /auth to :3000)
cd frontend && npm install && npm run dev

# Frontend production build (writes index.html/table.html/status.html + assets into backend/public/)
cd frontend && npm run build

# Database
docker exec -it pool-tables-manager-db-1 psql -U postgres -d pool_tables

# Logs
docker compose logs -f app
```

## Updating

```bash
git pull
docker compose up -d --build
```

Database migrations (if any) are applied automatically at container start — see
[UPGRADE-GUIDE.md](UPGRADE-GUIDE.md) for the database impact of each release.

## Documentation

- **[DEPLOYMENT.md](DEPLOYMENT.md)**: deployment guide, backups, troubleshooting
- **[DEVELOPER_README.md](DEVELOPER_README.md)**: architecture, API reference and development guide
- **[USER_GUIDE.md](USER_GUIDE.md)**: staff and player documentation
- **[VAT-COMPLIANCE.md](VAT-COMPLIANCE.md)**: French VAT/anti-fraud conformity notes
- **[UPGRADE-GUIDE.md](UPGRADE-GUIDE.md)**: version history and upgrade checklists
- **[docs/POS-INTEGRATION-PLAN.md](docs/POS-INTEGRATION-PLAN.md)**: point-of-sale / card terminal integration plan
- **[frontend/README.md](frontend/README.md)**: React app, shadcn CLI workflow and build notes
- **[backend/tests/README.md](backend/tests/README.md)**: testing documentation and CI integration
- **In-app help**: the user guide is available at `/help` in the app (Help menu) and in the [repository wiki](https://github.com/sbourdeaud/pool-tables-manager/wiki)
- **API reference**: interactive Swagger UI at `/api-docs` (OpenAPI spec at [`openapi.json`](backend/public/openapi.json))

## How it's built

Pool Tables Manager is developed with AI coding agents ([Kilo Code](https://github.com/Kilo-Org/kilocode)
and [Claude Code](https://claude.com/claude-code)) working under human direction and review. Every change
goes through automated tests (including PostgreSQL integration tests), linting, type checks and CodeQL
analysis before it is released. As with any self-hosted software, try it in your own environment before
relying on it in production.

## License

[MIT](LICENSE)

## Support

For deployment issues, see [DEPLOYMENT.md](DEPLOYMENT.md). For API documentation, see
[DEVELOPER_README.md](DEVELOPER_README.md).
