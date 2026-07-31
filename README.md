# Indra Vehicle Price Desk

A fully self-hosted internal vehicle price directory for Indra Traders.
Administrators can maintain vehicle records, while view-only users can search
current prices and receive notifications when records change.

## Included features

- Separate administrator and view-only user logins
- Server-side authorization for vehicle and notification APIs
- PostgreSQL-backed vehicle data, login throttling, and notifications
- 594 supplied vehicle records included as an idempotent initial dataset
- Make, fuel, grade, year, and mileage filters
- Grade choices restricted to the selected vehicle make
- Mileage bands for 0–5,000, 5,000–11,000, 11,000–31,000, and over 31,000 km
- Year-based row colors
- Administrator create, update, and delete controls
- User notification panel with per-user read status
- Indra Traders branding and responsive layout
- HTTPS reverse proxy and security response headers
- Browser-side copy, print, context-menu, and common shortcut deterrents

## Internal-server technology

- TypeScript, React 19, and Next.js 16
- PostgreSQL 16 with Drizzle ORM
- Docker Engine and Docker Compose
- Nginx reverse proxy
- HTTPS

Cloudflare Workers, D1, Wrangler, Vinext, and the previous Sites hosting
configuration are not used in this internal-server edition.

## Quick start

On the internal Ubuntu server:

```bash
unzip indra-vehicle-price-desk-internal-server.zip
cd indra-vehicle-price-desk
./scripts/configure.sh
./scripts/deploy.sh
```

The configuration assistant asks for the internal hostname, both usernames, and
both passwords. It generates the session signing key, password digests, database
password, and an initial self-signed HTTPS certificate without storing either
login password.

Replace the self-signed certificate in `nginx/certs/` with a certificate issued
by your company certificate authority before normal employee use.

See [SERVER_DEPLOYMENT.md](SERVER_DEPLOYMENT.md) for the complete deployment,
DNS, firewall, backup, restore, update, and verification guide.

## Local development

Local development requires Node.js 22.13 or newer and access to PostgreSQL:

```bash
npm ci
cp .env.example .env
npm run db:migrate
npm run dev
```

Update `.env` with working PostgreSQL and login values before starting.

## Quality checks

```bash
npm run check
```

## Database files

- `database/001_schema.sql` creates the PostgreSQL schema.
- `database/seed-vehicles.sql` contains all 594 supplied vehicle records.
- `scripts/migrate.mjs` applies the schema and dataset safely.

The initial dataset is recorded in the database after its first successful
import. Restarting or redeploying therefore does not overwrite changed records
or recreate records that an administrator intentionally deleted.

## Content-protection note

The site deters ordinary selection, copying, dragging, printing, context-menu
access, page-initiated display capture, and common inspection shortcuts.
Browser-delivered content cannot be made technically impossible to photograph,
capture, or inspect. Strong screenshot controls require managed endpoints, VDI,
kiosk policies, or company device-management software. Server login and role
checks remain the actual security boundary.
