# Troubleshooting Guide

This guide helps you diagnose and resolve common issues with Ownpace.

## Table of Contents

1. [Installation & Setup](#installation--setup)
2. [Database Issues](#database-issues)
3. [API Problems](#api-problems)
4. [Web Application Issues](#web-application-issues)
5. [Migration Failures](#migration-failures)
6. [Billing & Payment Issues](#billing--payment-issues)
7. [Performance Issues](#performance-issues)
8. [Docker & Container Issues](#docker--container-issues)

---

## Installation & Setup

### Issue: `pnpm install` fails

**Symptoms:**
```
ERROR: Cannot find module 'pnpm'
```

**Solution:**
```bash
# Install pnpm globally — 11, the major this repository pins; a bare
# `npm install -g pnpm` now installs pnpm 12
npm install -g pnpm@11

# Or corepack, which Node 26 no longer bundles (Node 25 stopped shipping it):
# install it from npm first. From the repository root, this installs exactly
# the version package.json's "packageManager" names
npm install -g corepack@0.36.0
corepack enable pnpm
corepack install
```

Inside this repository a global pnpm 10 or 11 switches itself to the
`packageManager` version on the first command, so `pnpm --version` there prints
that version, not the global one.

### Issue: Environment variables not loaded

**Symptoms:**
```
Error: DATABASE_URL is required
```

**Cause:** the API, the worker and the scripts under `apps/api/src/scripts`
read `process.env` only. Nothing loads a dotenv file, so a `.env` in the
repository root is read by nothing, and copying `.env.example` there does not
help.

**Solution:** supply the variables the way the edition you are running does.

```bash
# Managed stack: compose reads deploy/compose/.env and builds DATABASE_URL for
# the api container itself.
cp deploy/compose/managed.env.example deploy/compose/.env
./deploy/compose/ensure-env-secrets.sh
# Host-run commands: use the wrappers that read that file and compose the URL,
# e.g. ./deploy/compose/seed-managed.sh and ./deploy/compose/operator.sh.

# Self-host: compose loads deploy/selfhost/.env (see deploy/selfhost/README.md).
cp deploy/selfhost/selfhost.env.example deploy/selfhost/.env

# Running apps/api from source: export it in the shell that starts it.
export DATABASE_URL=postgresql://…
```

---

## Database Issues

### Issue: PostgreSQL connection refused

**Symptoms:**
```
Error: connect ECONNREFUSED 127.0.0.1:5432
```

**Solution:**
```bash
# Check if PostgreSQL is running
docker compose ps postgres

# If not running, start it
docker compose up -d postgres

# Check PostgreSQL logs
docker compose logs postgres

# Verify connection string
echo $DATABASE_URL
```

### Issue: RLS policies not working

**Symptoms:**
```
ERROR: permission denied for table mappings
```

**Diagnose first — and do not hand-enable RLS.** Row-level security here is owned entirely by
migrations `0001`–`0004`, which `ENABLE` *and* `FORCE` it (see
[`rls-guide.md`](./rls-guide.md), the authority on which tables carry which). Running a bare
`ALTER TABLE … ENABLE ROW LEVEL SECURITY` by hand produces a table that is enabled but **not
forced**, which looks fixed and still lets the owning role read every tenant's rows. That is a
worse state than the one you started in, because it is silent.

```sql
-- Is the policy actually missing, and is it FORCED?
SELECT relname, relrowsecurity, relforcerowsecurity
FROM pg_class WHERE relname = 'mappings';

SELECT policyname, permissive, roles, cmd, qual
FROM pg_policies WHERE tablename = 'mappings';

-- Which migrations does this database think it has applied?
SELECT * FROM schema_migrations ORDER BY version;
```

**If policies are genuinely missing**, the remedy is to let the migrator run — there is no
standalone RLS script, deliberately. The API applies `packages/ledger/migrations/` itself at
boot, under an advisory lock and idempotently, so restarting the API re-runs anything the
`schema_migrations` table says is outstanding. See the operator runbook's note on why the
migration files are **not** mounted into `initdb`: doing so applies them without bookkeeping and
the API's own migrator then re-applies the non-idempotent baseline and crashes.

**If the policies are present and forced**, `permission denied for table mappings` is a *grants*
problem, not an RLS one — check you are connecting as `app_user` (`APP_DATABASE_URL`) rather than
the database owner. Note the inverse trap: the owner is a superuser in the postgres image and
**bypasses RLS even under FORCE**, so a query that succeeds as the owner proves nothing about
tenant isolation.

### Issue: Database migration fails

**Symptoms:**
```
ERROR: relation "mappings" already exists
```

**Solution:**
```bash
# The API applies migrations itself at boot (runMigrations) — restart it;
# never apply SQL by hand (see "If policies are genuinely missing" above for why).
docker compose restart api

# What the database has recorded as applied
psql -U openmigrate -d openmigrate -c "SELECT * FROM schema_migrations ORDER BY version;"
```

---

## API Problems

### Issue: API server won't start

**Symptoms:**
```
Error: PORT 3001 is already in use
```

**Solution:**
```bash
# Find process using the port
lsof -i :3001

# Kill the process
kill -9 <PID>

# Or change the port
export API_PORT=3002
```

### Issue: JWT authentication fails

**Symptoms:**
```
Error: Invalid token
```

**Solution:**
```bash
# Verify JWT_SECRET is set
echo $JWT_SECRET

# Regenerate token if needed
# Check token expiration
# Token should be valid for 24h by default
```

### Issue: CORS errors in browser

**Symptoms:**
```
Access to fetch at 'http://localhost:3001/api/...' from origin 'http://localhost:3123' has been blocked by CORS policy
```

**Solution:**
```bash
# Set CORS_ORIGIN environment variable
export CORS_ORIGIN=http://localhost:3123

# Or allow all origins (development only)
export CORS_ORIGIN=*
```

---

## Web Application Issues

### Issue: Web app won't load

**Symptoms:**
```
White screen, nothing loads
```

**Solution:**
```bash
# Check browser console for errors
# Press F12 and check Console tab

# Verify API is accessible
curl http://localhost:3001/health

# Rebuild the web app
cd apps/web
pnpm install
pnpm build
pnpm dev
```

### Issue: Login not working

**Symptoms:**
```
Login button does nothing or shows error
```

**Solution:**
```bash
# Check API logs
docker compose logs api

# Managed: the web's VITE_OIDC_ISSUER must equal the API's JWT_ISSUER byte for
# byte, and is baked in at BUILD time (rebuild the web image after changing it). JWT_AUDIENCE
# is the issuer's project id and VITE_OIDC_CLIENT_ID the web app's client id;
# deploy/compose/setup-zitadel.sh writes all four. The web holds no JWT_SECRET in any mode.
# Check network tab in browser for failed requests
```

### Issue: Migration wizard stuck

**Symptoms:**
```
Wizard doesn't advance to next step
```

**Solution:**
```bash
# Check browser console for errors
# Verify all required fields are filled
# Check API logs for validation errors
# Clear browser cache and try again
```

---

## Migration Failures

### Issue: IMAP connection fails

**Symptoms:**
```
Error: IMAP connection failed: Authentication failed
```

**Solution:**
1. Verify IMAP credentials are correct
2. Check if IMAP is enabled on the source account
3. For Gmail, use an app password instead of regular password
4. Verify the IMAP server address and port
5. Check firewall rules allowing outbound connections

### Issue: JMAP target unreachable

**Symptoms:**
```
Error: JMAP endpoint not reachable
```

**Solution:**
```bash
# Fetch the JMAP session (RFC 8620 §2.2). target.baseUrl is the server ROOT, never .../jmap
curl -sL -u "$USER:$PASS" https://<host>/.well-known/jmap

# Verify JMAP server is running
# Check network connectivity
# Verify authentication credentials
```

### Issue: Migration runs out of memory

**Symptoms:**
```
FATAL: out of memory
```

**Solution:**
```bash
# Increase Node.js memory limit
export NODE_OPTIONS="--max-old-space-size=4096"

# Reduce batch size in migration config
# Process in smaller chunks
# Add delays between batches
```

### Issue: Delta sync not detecting changes

**Symptoms:**
```
Delta sync finds no changes but there are new emails
```

**Solution:**
1. Verify UIDVALIDITY hasn't changed on the source
2. Check if source server supports MODSEQ
3. Try a full sync to reset state
4. Check server logs for IMAP errors

---

## Billing & Payment Issues

### Issue: Mollie payment creation fails

**Symptoms:**
```
Error: MOLLIE_API_KEY not configured
```

**Solution:**
```bash
# Set Mollie API key
export MOLLIE_API_KEY=live_xxxxxx

# For testing, use test key
export MOLLIE_API_KEY=test_xxxxxx

# Verify key is valid
curl https://api.mollie.com/v2/payments \
  -H "Authorization: Bearer $MOLLIE_API_KEY"
```

### Issue: Invoice not generating

**Symptoms:**
```
No invoices appear in billing page
```

**Solution:**
```bash
# Check if usage data exists
curl http://localhost:3001/api/billing/usage

# Invoices are numbered and rendered by Moneybird (ADR-0044); Ownpace only mirrors them —
# never generate one locally
# Check billing service logs
docker compose logs api | grep billing
```

### Issue: Webhook not received from Mollie

**Symptoms:**
```
Payment status not updating
```

**Solution:**
```bash
# Verify webhook URL is accessible
curl https://yourdomain.com/api/billing/webhooks/mollie

# Check Mollie dashboard for webhook delivery status
# Verify webhook secret matches
# Check server logs for webhook requests
```

---

## Performance Issues

### Issue: API responds slowly

**Symptoms:**
```
Requests take > 5 seconds
```

**Solution:**
```bash
# Check database performance
psql -U openmigrate -d openmigrate -c "SELECT * FROM pg_stat_activity;"

# Enable query logging
export LOG_QUERIES=true

# Check for missing indexes
# Review slow query log

# Increase Node.js cluster workers
export NODE_CLUSTER_SIZE=4
```

### Issue: Database connections exhausted

**Symptoms:**
```
ERROR: too many connections for role
```

**Solution:**
```sql
-- Check active connections
SELECT count(*) FROM pg_stat_activity;

-- Increase max connections
ALTER SYSTEM SET max_connections = 200;
SELECT pg_reload_conf();

-- Kill idle connections
SELECT pg_terminate_backend(pid) 
FROM pg_stat_activity 
WHERE state = 'idle' AND query_start < now() - interval '5 minutes';
```

### Issue: High memory usage

**Symptoms:**
```
Container uses > 80% memory
```

**Solution:**
```bash
# Monitor memory usage
docker stats

# Restart containers to clear memory
docker compose restart

# Increase container memory limit
# Update deploy/compose/managed.yml
mem_limit: 4g
```

---

## Docker & Container Issues

### Issue: Containers won't start

**Symptoms:**
```
Error: Cannot start service api: driver failed programming external connector
```

**Solution:**
```bash
# Check for port conflicts
netstat -tulpn | grep LISTEN

# Remove stale containers. NEVER add -v here: it deletes the database volumes, i.e. every
# migration's ledger and every stored credential
docker compose down

# Rebuild the images that carry code, by name. Never a bare build: it rebuilds the
# databases' image too, which restarts the databases of every stack on this Docker daemon
docker compose build --no-cache api web

# Start fresh
docker compose up -d
```

### Issue: Volume permissions error

**Symptoms:**
```
Error: permission denied for directory
```

**Solution:**
```bash
# Fix volume permissions
sudo chown -R 999:999 /path/to/volumes

# Or run containers as root (not recommended)
docker compose up -d
```

### Issue: Container keeps restarting

**Symptoms:**
```
Container status shows "Restarting"
```

**Solution:**
```bash
# Check container logs
docker compose logs -f api

# Common causes:
# - Missing environment variables
# - Database connection failed
# - Port already in use
# - Application crash

# Run container in foreground to debug
docker compose run --rm api
```

---

## Getting Help

If you can't resolve your issue using this guide:

1. **Check the logs:**
   ```bash
   docker compose logs -f
   ```

2. **Search GitHub Issues:**
   https://github.com/Robbes/Ownpace/issues

3. **Open a new issue:**
   - Include error messages
   - Provide your configuration with every secret removed — never paste `.env` contents or credentials
   - Describe steps to reproduce


---

## Emergency Procedures

### Database Recovery

```bash
# Stop all services
docker compose down

# Restore from backup
gunzip < backup_20240101.sql.gz | psql -U openmigrate -d openmigrate

# Start services
docker compose up -d
```

### Reset Everything

```bash
# DESTROYS every migration record and stored credential. Never run this on a stack
# holding anyone's data. The file is named, or it would be the stack of the folder you are in.
docker compose -f deploy/compose/managed.yml down -v
# Removes every unused image, stopped container and network on this machine, of any project
docker system prune -a

# Rebuild from scratch (`up` builds the databases' image, by itself, where it is missing)
git pull
docker compose -f deploy/compose/managed.yml build api web
docker compose -f deploy/compose/managed.yml up -d
```
