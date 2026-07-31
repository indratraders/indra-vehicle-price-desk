# Indra Vehicle Price Desk — Internal Server Deployment

This package is ready for a Linux internal server using Docker Compose,
PostgreSQL, Nginx, and HTTPS. It does not require Cloudflare.

## 1. Server requirements

Recommended minimum:

- Ubuntu Server 24.04 LTS or a comparable supported Linux distribution
- 2 CPU cores
- 4 GB RAM
- 20 GB free disk space plus backup capacity
- Docker Engine with the Docker Compose plugin
- OpenSSL for the one-time configuration assistant
- An internal DNS name, such as `vehicle-prices.indra.internal`
- Access to a company-issued TLS certificate

The server must be reachable only from the company LAN or VPN.

## 2. Prepare internal DNS and firewall

Ask the network administrator to:

1. Point the selected internal hostname to the server's internal IP address.
2. Permit inbound TCP port 443 only from approved company LAN and VPN ranges.
3. Optionally permit port 80 from the same ranges for the HTTPS redirect.
4. Do not expose ports 3000 or 5432.
5. Do not create a public DNS record or public router forwarding rule.

The provided Compose configuration exposes only Nginx on ports 80 and 443.
The application and PostgreSQL networks remain private inside Docker.

## 3. Copy and extract the release

Copy the release ZIP to the internal server, then run:

```bash
unzip indra-vehicle-price-desk-internal-server.zip
cd indra-vehicle-price-desk
```

Do not reuse a `.env`, database volume, or certificate from a test server in
production.

## 4. Create production configuration

Run:

```bash
./scripts/configure.sh
```

Enter:

- The internal hostname
- Administrator username and password
- View-only username and password

The assistant creates `.env` with file permissions restricted by `umask`,
generates random database and session secrets, and derives password digests.
The login passwords themselves are not written to disk.

Do not email, commit, or place the resulting `.env` file in shared storage.
The assistant refuses to overwrite an existing `.env` because replacing its
database password would disconnect an existing PostgreSQL volume.

## 5. Install the company HTTPS certificate

The configuration assistant creates a self-signed certificate only so the
package can be tested immediately. Browsers will warn about that certificate.

Before employee use, replace:

```text
nginx/certs/fullchain.pem
nginx/certs/privkey.pem
```

with the matching certificate chain and private key issued for the internal
hostname by your company certificate authority. Protect the private key:

```bash
chmod 600 nginx/certs/privkey.pem
chmod 644 nginx/certs/fullchain.pem
```

## 6. Build and start the application

Run:

```bash
./scripts/deploy.sh
```

The deployment:

1. Builds the production Next.js container.
2. Starts PostgreSQL.
3. Creates the required tables and indexes.
4. Imports the 594 supplied vehicle records without duplicating existing IDs.
5. Starts the application.
6. Starts Nginx after the application passes its health check.

View status:

```bash
docker compose ps
```

View recent logs:

```bash
docker compose logs --tail=100 application nginx database
```

## 7. Open and verify

Open:

```text
https://YOUR-INTERNAL-HOST/
```

Verify:

1. The site is unavailable from outside the LAN or VPN.
2. HTTP redirects to HTTPS.
3. The browser reports the company certificate as trusted.
4. The administrator can sign in and sees editing controls.
5. The view-only user can sign in but cannot create, change, or delete records.
6. The vehicle list contains 594 records on the first deployment.
7. Make, grade, fuel, year, and mileage filtering works.
8. Administrator changes appear in the user notification panel.
9. The health endpoint returns a successful response at `/api/health`.
10. Browser developer tools show the session cookie as `HttpOnly`, `Secure`,
    and `SameSite=Strict`.

## 8. Create backups

Run a manual backup:

```bash
./scripts/backup.sh
```

Backups are saved under `backups/` using PostgreSQL's custom dump format.
Copy them to an encrypted backup destination on another machine. A backup left
only on the application server is not sufficient.

Example daily cron entry:

```cron
15 1 * * * cd /opt/indra-vehicle-price-desk && ./scripts/backup.sh >> /var/log/indra-price-backup.log 2>&1
```

Adjust `/opt/indra-vehicle-price-desk` to the actual installation directory.
Apply a retention policy to prevent the disk from filling.

## 9. Restore a backup

Restoring replaces the current database. First create a fresh backup, then run:

```bash
./scripts/restore.sh backups/indra-vehicle-prices-YYYYMMDD-HHMMSS.dump
```

The restore script requires typing `RESTORE` before it changes the database.

## 10. Deploy an application update

Before every update:

```bash
./scripts/backup.sh
```

Then copy the changed source files into the installation directory and run:

```bash
docker compose build
docker compose up -d
docker compose ps
```

Database migration and initial seeding are idempotent. After the first
successful import, updates do not overwrite changed records or recreate
records that an administrator intentionally deleted.

## 11. Change the shared login credentials

Run:

```bash
./scripts/change-login-credentials.sh
```

The assistant preserves the database configuration, creates new keyed password
digests, and recreates the application container so the new credentials take
effect. Existing signed sessions remain valid until they expire; rotate the
`SESSION_SECRET` manually and recreate the application if all sessions must be
invalidated immediately.

## 12. Operational commands

Restart the application:

```bash
docker compose restart application
```

Restart all services:

```bash
docker compose restart
```

Stop the site without deleting data:

```bash
docker compose down
```

Start it again:

```bash
docker compose up -d
```

Never add `--volumes` to `docker compose down` unless you intentionally want to
delete the PostgreSQL data volume and already have a verified backup.

## 13. Security responsibilities

- Keep Ubuntu, Docker, PostgreSQL base images, and Nginx base images updated.
- Rotate login passwords and the session secret if they may have been exposed.
- Limit access to the installation directory, `.env`, certificate key, and
  backups.
- Review login and Nginx logs.
- Use separate employee identities or company SSO if individual audit history
  is required; this release retains the requested shared administrator and
  shared view-only accounts.
- Use company device management or VDI if screenshot prevention is mandatory.
- Test a backup restore at least quarterly.
