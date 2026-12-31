// Copyright 2026 The Ownpace authors (Apache-2.0)
// Testcontainers setup for integration tests.
// Spins up Postgres and Stalwart programmatically.
//
// IMPORTANT: Stalwart v1.2.2 requires a two-phase startup:
//   Phase 1: Recovery mode container - provisions accounts via stalwart-cli
//   Phase 2: Normal mode container - starts with mail listeners enabled
// Both phases share the same Docker named volume for data persistence.
//
// NOTE: Bind mounts to host directories do not sync data in this Docker-in-Docker environment.
//       We use Docker named volumes instead, which work reliably.

import { GenericContainer, Wait, Network, getContainerRuntimeClient } from 'testcontainers';
import type { StartedTestContainer } from 'testcontainers';
import { writeFileSync, appendFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFile, execFileSync, execSync } from 'node:child_process';
import { promisify } from 'node:util';
import { nextcloudImageAsked, versionstringOf, wrongServer } from './nextcloud-image.ts';
import { appendToTestLog, removeContainerOrGone } from './container-chores.ts';
import { HELPER_IMAGE, fetchPatiently } from './patient-pulls.ts';

const execFileAsync = promisify(execFile);

/**
 * Test logs directory - created once at module load
 */
const TEST_LOGS_DIR = path.join(process.cwd(), 'test-logs');

/**
 * Ensure the test-logs directory exists
 */
function ensureTestLogsDir(): void {
  if (!existsSync(TEST_LOGS_DIR)) {
    mkdirSync(TEST_LOGS_DIR, { recursive: true });
    console.log(`[TestLogs] Created directory: ${TEST_LOGS_DIR}`);
  }
}

/**
 * Create a log consumer function that writes to a file.
 * This can be used with container.withLogConsumer() to capture logs from container start.
 */
function createFileLogConsumer(logFileName: string): (stream: NodeJS.ReadableStream) => void {
  ensureTestLogsDir();
  const logFilePath = path.join(TEST_LOGS_DIR, logFileName);
  
  // Initialize the log file with header
  try {
    appendFileSync(logFilePath, `\n=== ${logFileName} started at ${new Date().toISOString()} ===\n`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[TestLogs] Warning: Could not initialize log file: ${msg}`);
  }
  
  return (logStream: NodeJS.ReadableStream) => {
    logStream.on('data', (line: string) => {
      appendToTestLog(logFilePath, line + '\n');
    });
    logStream.on('err', (line: string) => {
      appendToTestLog(logFilePath, `[ERR] ${line}\n`);
    });
    logStream.on('end', () => {
      appendToTestLog(logFilePath, `\n=== ${logFileName} ended ===\n`);
      console.log(`[TestLogs] Log stream completed for: ${logFileName}`);
    });
  };
}

/**
 * Stream container logs to a file from container start.
 * This is different from polling - it attaches a log consumer that streams
 * each line as it's produced.
 */
async function streamContainerLogs(
  container: StartedTestContainer,
  logFileName: string
): Promise<void> {
  ensureTestLogsDir();
  const logFilePath = path.join(TEST_LOGS_DIR, logFileName);
  
  console.log(`[TestLogs] Starting log stream to: ${logFilePath}`);
  
  // Clear/create the log file with header
  try {
    appendFileSync(logFilePath, `\n=== ${logFileName} started at ${new Date().toISOString()} ===\n`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[TestLogs] Warning: Could not initialize log file: ${msg}`);
    return;
  }
  
  // Use testcontainers' log consumer to stream logs
  try {
    const logStream = await container.logs();
    logStream.on('data', (line: string) => {
      appendToTestLog(logFilePath, line + '\n');
    });
    logStream.on('err', (line: string) => {
      appendToTestLog(logFilePath, `[ERR] ${line}\n`);
    });
    logStream.on('end', () => {
      appendToTestLog(logFilePath, `\n=== ${logFileName} ended ===\n`);
      console.log(`[TestLogs] Log stream ended for: ${logFileName}`);
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[TestLogs] Warning: Could not attach log stream for ${logFileName}: ${msg}`);
  }
}

/**
 * Capture final diagnostics for a container including docker logs,
 * internal logs, and network state.
 */
export async function captureContainerDiagnostics(
  container: StartedTestContainer,
  containerName: string,
  extraChecks: string[] = []
): Promise<void> {
  ensureTestLogsDir();
  const diagnosticsFile = path.join(TEST_LOGS_DIR, `diagnostics-${containerName}.txt`);
  
  console.log(`[TestLogs] Capturing diagnostics for ${containerName}...`);
  
  try {
    const containerId = container.getId();
    
    // Get Docker logs
    let dockerLogs = '';
    try {
      const { stdout } = await execFileAsync('docker', ['logs', '--tail', '200', containerId]);
      dockerLogs = stdout || 'No docker logs available';
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      dockerLogs = `Error getting docker logs: ${msg}`;
    }
    
    // Get container's internal /opt/stalwart/data/LOG if it exists
    let stalwartDbLog = '';
    try {
      const { stdout } = await execFileAsync('docker', [
        'exec', containerId, 'cat', '/opt/stalwart/data/LOG'
      ]);
      stalwartDbLog = stdout || 'No RocksDB LOG found';
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      stalwartDbLog = `Could not read RocksDB LOG: ${msg}`;
    }
    
    // Get network state from inside container
    let networkState = '';
    try {
      const { stdout } = await execFileAsync('docker', [
        'exec', containerId, 'sh', '-c', 'ss -ltn || netstat -ltn || cat /proc/net/tcp'
      ]);
      networkState = stdout || 'No network state available';
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      networkState = `Could not get network state: ${msg}`;
    }
    
    // Get docker ps -a for this container
    let dockerPs = '';
    try {
      const { stdout } = await execFileAsync('docker', ['ps', '-a', '--filter', `id=${containerId}`, '--no-trunc']);
      dockerPs = stdout || 'No container found in docker ps -a';
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      dockerPs = `Error: ${msg}`;
    }
    
    // Write all diagnostics
    const header = `=== Diagnostics for ${containerName} (Container ID: ${containerId}) ===\n`;
    const dockerLogsSection = `\n=== Docker Logs (last 200 lines) ===\n${dockerLogs}\n`;
    const dbLogSection = `\n=== Stalwart RocksDB LOG ===\n${stalwartDbLog}\n`;
    const networkSection = `\n=== Network State ===\n${networkState}\n`;
    const psSection = `\n=== Docker ps -a ===\n${dockerPs}\n`;
    
    appendFileSync(diagnosticsFile, header + dockerLogsSection + dbLogSection + networkSection + psSection);
    
    // Run any extra checks
    for (const check of extraChecks) {
      try {
        const { stdout } = await execFileAsync('docker', ['exec', containerId, 'sh', '-c', check]);
        appendFileSync(diagnosticsFile, `\n=== ${check} ===\n${stdout}\n`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendFileSync(diagnosticsFile, `\n=== ${check} ===\nError: ${msg}\n`);
      }
    }
    
    console.log(`[TestLogs] Diagnostics saved to: ${diagnosticsFile}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[TestLogs] Warning: Could not capture diagnostics for ${containerName}: ${msg}`);
  }
}

/**
 * Resolve the path to the stalwart-cli binary (lazy evaluation).
 * Only called when actually starting Stalwart containers.
 * Priority: STALWART_CLI_PATH env var > 'stalwart-cli' on PATH > error.
 */
function getStalwartCliPath(): string {
  const envPath = process.env.STALWART_CLI_PATH;
  if (envPath) {
    console.log(`[StalwartSetup] Using STALWART_CLI_PATH from env: ${envPath}`);
    return envPath;
  }
  
  // Try to find stalwart-cli on PATH
  try {
    const result = execFileSync('which', ['stalwart-cli'], { encoding: 'utf8' }).trim();
    if (result) {
      console.log(`[StalwartSetup] Found stalwart-cli on PATH: ${result}`);
      return result;
    }
  } catch {
    // which failed, binary not on PATH
  }
  
  throw new Error(
    'stalwart-cli not found. Please either:\n' +
    '  1. Install stalwart-cli and ensure it\'s on PATH, or\n' +
    '  2. Set the STALWART_CLI_PATH environment variable to the full path of the binary.\n' +
    'To install the release CI runs (the "Install stalwart-cli" step of .github/workflows/ci.yml): ' +
    'curl --proto \'=https\' --tlsv1.2 -LsSf https://github.com/stalwartlabs/cli/releases/download/v1.0.14/stalwart-cli-installer.sh | sh'
  );
}

// Docker named volume for Stalwart data persistence
// Bind mounts don't work in this DinD environment, so we use Docker volumes
// IMPORTANT: Use a UNIQUE volume name per test run to prevent RocksDB lock conflicts
// across parallel test runs or leftover state from previous runs
const STALWART_DATA_VOLUME = `stalwart-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * Ensure the Docker volume exists.
 */
function ensureVolume(): void {
  try {
    execFileSync('docker', ['volume', 'inspect', STALWART_DATA_VOLUME], { stdio: 'ignore' });
  } catch {
    execFileSync('docker', ['volume', 'create', STALWART_DATA_VOLUME]);
  }
}

/**
 * Wait for an HTTP endpoint to become available using manual polling.
 * This is more reliable than testcontainers' built-in HttpWaitStrategy for Stalwart.
 */
async function waitForHttpEndpoint(
  url: string,
  maxAttempts: number = 60,
  intervalMs: number = 3000
): Promise<void> {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        console.log(`[WaitForHttp] Endpoint ready after ${i + 1} attempts`);
        return;
      }
    } catch {
      // Ignore connection errors and keep trying
    }
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
  throw new Error(`Endpoint ${url} not available after ${maxAttempts} attempts`);
}

/**
 * THE LARGEST REQUEST THE TEST NEXTCLOUD TAKES: 16 MiB (workplan 0156).
 *
 * The image puts Apache's `LimitRequestBody` at `APACHE_BODY_LIMIT`, 1 GiB
 * unless set, and the owner's four largest files were refused with 413 by
 * exactly that limit on the demo Nextcloud. At 1 GiB no test can reach it, so
 * the integration Nextcloud runs with a limit a test CAN cross, the way a
 * real deployment behind nginx or a CDN does every day:
 * `a-file-larger-than-the-servers-request-limit.integration.test.ts` proves a
 * file above it arrives in pieces, and that one request of it is refused.
 *
 * Far above anything else the suites send. A suite that one day sends a
 * larger file in ONE request will be refused with 413, and the writer's
 * sentence names this limit; that is the deployment it should be tested
 * against. Exported to the suites as `NEXTCLOUD_BODY_LIMIT_BYTES`.
 */
export const NEXTCLOUD_BODY_LIMIT_BYTES = 16 * 1024 * 1024;

/**
 * Start Nextcloud container for WebDAV testing.
 * Uses SQLite for lightweight testing.
 */
async function startNextcloud(): Promise<{
  webdavUrl: string;
  username: string;
  password: string;
  container: StartedTestContainer;
}> {
  // NEXTCLOUD_IMAGE asks for another image than the default: the second-major
  // leg (.github/workflows/nextcloud-second-major.yml) sets it. See
  // nextcloud-image.ts for what an image asked for by name changes. The default
  // stays a literal call of its own, so the line that names the demo's major is
  // one a reader, and a guard, can find by its text.
  const asked = nextcloudImageAsked();
  console.log(
    `[NextcloudSetup] Starting Nextcloud container (${asked ? `NEXTCLOUD_IMAGE: ${asked}` : 'the default image'})...`,
  );

  // Start container WITHOUT HTTP wait strategy - we'll use internal readiness check instead.
  // The default is the dev stack's image, tag and digest: the pin watch reads dev.yml, not this
  // file, and scripts/a-float-nothing-ever-pulled.unit.test.ts holds the two equal.
  const nextcloudContainer = await (asked ? new GenericContainer(asked) : new GenericContainer('nextcloud:35.0.4-apache@sha256:f5c16074b7ddf0b82f2a66083470067198480dfdf20eb3026b832cb0b70922f0'))
    .withEnvironment({
      SQLITE_DATABASE: 'nextcloud',
      NEXTCLOUD_ADMIN_USER: 'testadmin',
      NEXTCLOUD_ADMIN_PASSWORD: 'testadmin_password',
      NEXTCLOUD_TRUSTED_DOMAINS: 'localhost',
      APACHE_BODY_LIMIT: String(NEXTCLOUD_BODY_LIMIT_BYTES),
    })
    .withExposedPorts(80)
    .withStartupTimeout(300000) // 5 minutes for Nextcloud to initialize
    .withWaitStrategy(Wait.forListeningPorts()); // Just wait for port to be open, not HTTP response

  const container = await nextcloudContainer.start();
  const containerId = container.getId() as string;

  // Read the real host/port at runtime
  const nextcloudHost = container.getHost() as string;
  const nextcloudPort = container.getMappedPort(80) as number;
  const webdavUrl = `http://${nextcloudHost}:${nextcloudPort}/remote.php/dav`;

  console.log(`[NextcloudSetup] Nextcloud container started at ${webdavUrl}`);

  // GATE 1: Internal readiness check - poll from INSIDE the container where Host = localhost
  // This bypasses the trusted domain issue since localhost is always trusted
  console.log('[NextcloudSetup] Gate 1: Waiting for internal readiness (curl to localhost/status.php)...');
  let internalReady = false;
  const maxInternalAttempts = 60; // 5 minutes at 5s intervals
  const internalIntervalMs = 5000;
  
  for (let i = 0; i < maxInternalAttempts; i++) {
    try {
      const { stdout } = await execFileAsync('docker', [
        'exec', containerId, 'curl', '-s', '-o', '/dev/null', '-w', '%{http_code}',
        'http://localhost/status.php',
      ] as string[]);
      
      const statusCode = stdout.trim();
      if (statusCode === '200') {
        console.log(`[NextcloudSetup] Gate 1 PASSED: Internal readiness confirmed after ${i + 1} attempts (HTTP 200)`);
        internalReady = true;
        break;
      } else {
        console.log(`[NextcloudSetup] Gate 1: Internal status = ${statusCode}, waiting...`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.log(`[NextcloudSetup] Gate 1: Internal check failed (attempt ${i + 1}): ${msg}`);
    }
    await new Promise(resolve => setTimeout(resolve, internalIntervalMs));
  }
  
  if (!internalReady) {
    throw new Error(`Nextcloud internal readiness failed: Did not get HTTP 200 from localhost/status.php after ${maxInternalAttempts} attempts. Nextcloud may not have started properly.`);
  }

  // GATE 2: Configure trusted domains using runtime host:port values
  console.log('[NextcloudSetup] Gate 2: Registering trusted domains...');
  const trustedDomains: string[] = [
    `${nextcloudHost}:${nextcloudPort}`,           // direct host:port from testcontainers (e.g., 172.17.0.1:40920)
    `localhost:${nextcloudPort}`,                  // localhost access
    `host.docker.internal:${nextcloudPort}`,       // bridge gateway access
  ];

  try {
    // Register each trusted domain via occ command
    // Start from index 0 to replace the default 'localhost' and add all necessary domains
    for (let i = 0; i < trustedDomains.length; i++) {
      const domain = trustedDomains[i]!;
      await execFileAsync('docker', [
        'exec', containerId, 'php', 'occ',
        'config:system:set', 'trusted_domains', `${i}`, '--value', domain,
      ] as string[]);
      console.log(`[NextcloudSetup] Registered trusted domain: ${domain}`);
    }
    console.log('[NextcloudSetup] Gate 2 PASSED: Trusted domains configured');
    // Small delay to ensure occ changes are fully applied
    await new Promise(resolve => setTimeout(resolve, 2000));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[NextcloudSetup] Error registering trusted domains: ${msg}`);
    throw new Error(`Failed to configure Nextcloud trusted domains: ${msg}`, { cause: err });
  }

  // GATE 3: External verification - check if DAV is accessible from the host
  console.log('[NextcloudSetup] Gate 3: Verifying DAV readiness (checking DAV root access)...');
  const username = 'testadmin';
  const password = 'testadmin_password';
  const davRootUrl = `http://${nextcloudHost}:${nextcloudPort}/remote.php/dav/`;
  
  let propfindReady = false;
  const maxPropfindAttempts = 30;
  const propfindIntervalMs = 2000;
  let lastStatus = 0;
  let lastBody = '';
  let statusBody = '';
  
  for (let i = 0; i < maxPropfindAttempts; i++) {
    try {
      // First, check if the status page is accessible (to verify trusted domains are working)
      const statusResponse = await fetch(`http://${nextcloudHost}:${nextcloudPort}/status.php`, {
        method: 'GET',
      });
      statusBody = await statusResponse.text();
      
      // Now try PROPFIND on the DAV root
      const response = await fetch(davRootUrl, {
        method: 'PROPFIND',
        headers: {
          'Authorization': `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`,
          'Depth': '0',
        },
      });
      
      lastStatus = response.status;
      lastBody = await response.text().then(b => b.slice(0, 200));
      
      if (response.status === 207) {
        console.log(`[NextcloudSetup] Gate 3 PASSED: DAV ready after ${i + 1} attempts (PROPFIND 207)`);
        propfindReady = true;
        break;
      } else {
        console.log(`[NextcloudSetup] Gate 3: PROPFIND returned ${response.status}, status.php returned ${statusResponse.status}, waiting...`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.log(`[NextcloudSetup] Gate 3: PROPFIND error (attempt ${i + 1}): ${msg}`);
      lastBody = msg.slice(0, 200);
    }
    await new Promise(resolve => setTimeout(resolve, propfindIntervalMs));
  }
  
  if (!propfindReady) {
    const errorMsg = `Nextcloud DAV not ready: PROPFIND did not return 207 after ${maxPropfindAttempts} attempts. Last status: ${lastStatus}. Response body (first 200 chars): ${lastBody}. status.php body: ${statusBody.slice(0, 200)}`;
    console.error(`[NextcloudSetup] ${errorMsg}`);
    throw new Error(errorMsg);
  }

  // Which server answered, in its own words, so a run's log says which major
  // its DAV suites ran against; and, for an image asked for by name, a refusal
  // when it is not the version the tag names.
  console.log(`[NextcloudSetup] Nextcloud ${versionstringOf(statusBody) ?? '(status.php said no version)'} answered`);
  const notAsked = wrongServer(asked, statusBody);
  if (notAsked) {
    console.error(`[NextcloudSetup] ${notAsked}`);
    throw new Error(notAsked);
  }

  console.log(`[NextcloudSetup] Nextcloud DAV fully ready at ${webdavUrl}`);

  return {
    webdavUrl,
    username,
    password,
    container,
  };
}

export interface TestEnvironment {
  postgres: {
    host: string;
    port: number;
    connectionString: string;
    container: StartedTestContainer;
  };
  stalwart?: {
    imapHost: string;
    imapPort: number;
    /** SMTPS (465). TLS-only, self-signed — see SmtpSettings.allowSelfSignedCertificate. */
    smtpPort: number;
    jmapUrl: string;
    jmapUsername: string;
    jmapPassword: string;
    container: StartedTestContainer;
  };
  nextcloud?: {
    webdavUrl: string;
    username: string;
    password: string;
    container: StartedTestContainer;
  };
}

/**
 * Start Stalwart in two phases:
 *   Phase 1: Recovery mode - provision accounts via stalwart-cli
 *   Phase 2: Normal mode - start with mail listeners enabled
 * Both phases share the same Docker named volume for data persistence.
 */
async function startStalwart(): Promise<{
  jmapUrl: string;
  imapHost: string;
  imapPort: number;
  smtpPort: number;
  container: StartedTestContainer;
}> {
  // Ensure Docker volume exists for data persistence
  ensureVolume();
  console.log('[StalwartSetup] Using Docker named volume:', STALWART_DATA_VOLUME);

  // Generate recovery admin credentials
  const recoveryPassword = 'provision_' + Math.random().toString(36).slice(2, 10);
  const provisionAdmin = `admin:${recoveryPassword}`;
  const [adminUser, adminPass] = provisionAdmin.split(':');

  console.log('[StalwartSetup] Phase 1: Starting recovery mode container...');

  // Minimal config.json for Stalwart - just the data store settings
  // This prevents bootstrap mode and allows recovery mode to work properly
  // Format MUST be valid JSON (not JS object notation)
  // Path must match the volume mount target
  const configJson = '{"@type":"RocksDb","path":"/opt/stalwart/data"}';

  // Phase 1: Provisioning container in recovery mode
  // Use Docker-managed NAMED VOLUME (not host bind mount) for consistent UID/permissions
  // The source is the Docker volume name, which Docker handles with proper permissions
  // CRITICAL: Attach log consumer BEFORE start() to capture ALL logs from container creation
  const containerA = await new GenericContainer('stalwartlabs/stalwart:v1.2.2-alpine@sha256:d3ce3f1b3952efe54d9dd9494075d5e8069dcdb6d5ab20eefe98ba0323186d71')
    .withBindMounts([
      { source: STALWART_DATA_VOLUME, target: '/opt/stalwart/data' },
    ])
    .withCopyContentToContainer([
      { content: configJson, target: '/etc/stalwart/config.json' },
    ])
    .withEnvironment({
      STALWART_HOSTNAME: 'localhost',
      STALWART_RECOVERY_MODE: '1',
      STALWART_RECOVERY_ADMIN: provisionAdmin,
    })
    .withExposedPorts(8080)
    .withStartupTimeout(120000)
    .withUser('root')
    .withCommand(['--config', '/etc/stalwart/config.json'])
    // Attach log consumer BEFORE start() to capture ALL logs including startup failures
    .withLogConsumer(createFileLogConsumer('stalwart-phase1.log'))
    // Wait for HTTP port (8080) to be listening - more reliable than log matching
    .withWaitStrategy(Wait.forListeningPorts())
    .start();

  // Log stream is already attached via withLogConsumer above
  // No need to call streamContainerLogs again

  const mgmtPort = containerA.getMappedPort(8080);
  const mgmtHost = containerA.getHost();

  console.log(`[StalwartSetup] Recovery listener ready at http://${mgmtHost}:${mgmtPort}`);

  // Wait a moment for recovery listener to be fully ready
  await new Promise((resolve) => setTimeout(resolve, 3000));

  console.log('[StalwartSetup] Provisioning accounts via stalwart-cli...');
  
  // Stalwart account format since v0.16 (v1.1.1, v1.2.0 and v1.2.2 read the same) - name is local part, account ID is the key
  // With config.json present, server starts in recovery mode (not bootstrap)
  // Can directly create Domain and Account objects
  //
  // An account has 2,000 IMAP requests a minute, by this server's own default, and past that it ends
  // every connection of that account ("Unexpected close"). The mail tests run one after another on
  // the same two accounts, and passed it on 2026-12-31. So a test's account is not counted.
  const asOftenAsTheyLike = { '@type': 'Merge', enabledPermissions: { unlimitedRequests: true } };
  const plan = [
    // Step 1: Create Domain
    { '@type': 'upsert', object: 'Domain', matchOn: ['name'], value: { 'dom-a': { name: 'dev.local' } } },
    // Step 2: Create source account (name is local part only)
    { '@type': 'upsert', object: 'Account', matchOn: ['name'], value: { 'source': {
        '@type': 'User', name: 'source', domainId: '#dom-a',
        credentials: { '0': { '@type': 'Password', secret: 'source_password' } },
        roles: { '@type': 'User' }, permissions: asOftenAsTheyLike, encryptionAtRest: { '@type': 'Disabled' },
    } } },
    // Step 3: Create target account (name is local part only)
    { '@type': 'upsert', object: 'Account', matchOn: ['name'], value: { 'target': {
        '@type': 'User', name: 'target', domainId: '#dom-a',
        credentials: { '0': { '@type': 'Password', secret: 'target_password' } },
        roles: { '@type': 'User' }, permissions: asOftenAsTheyLike, encryptionAtRest: { '@type': 'Disabled' },
    } } },
    // Step 4: Create shared mailbox account (name is local part only)
    { '@type': 'upsert', object: 'Account', matchOn: ['name'], value: { 'shared': {
        '@type': 'User', name: 'shared', domainId: '#dom-a',
        credentials: { '0': { '@type': 'Password', secret: 'shared_password' } },
        roles: { '@type': 'User' }, permissions: asOftenAsTheyLike, encryptionAtRest: { '@type': 'Disabled' },
    } } },
    // Step 5: Create target-shared account (name is local part only)
    { '@type': 'upsert', object: 'Account', matchOn: ['name'], value: { 'target-shared': {
        '@type': 'User', name: 'target-shared', domainId: '#dom-a',
        credentials: { '0': { '@type': 'Password', secret: 'target-shared_password' } },
        roles: { '@type': 'User' }, permissions: asOftenAsTheyLike, encryptionAtRest: { '@type': 'Disabled' },
    } } },
  ].map((op) => JSON.stringify(op)).join('\n');

  try {
    // Use host-level stalwart-cli binary to provision accounts
    // This avoids Docker networking issues and container lifecycle problems
    console.log('[StalwartSetup] STALWART_URL:', `http://${mgmtHost}:${mgmtPort}`);
    
    // Write plan to temp file
    const planFile = path.join(tmpdir(), `stalwart-plan-${Date.now()}.jsonl`);
    writeFileSync(planFile, plan);
    console.log('[StalwartSetup] Plan written to:', planFile);
    
    console.log('[StalwartSetup] Running stalwart-cli...');
    const stalwartCli = getStalwartCliPath();
    const { stdout, stderr } = await execFileAsync(
      stalwartCli,
      ['apply', '--file', planFile],
      {
        env: {
          STALWART_URL: `http://${mgmtHost}:${mgmtPort}`,
          STALWART_USER: adminUser,
          STALWART_PASSWORD: adminPass,
        },
        timeout: 30000, // 30 second timeout to prevent hanging
        maxBuffer: 10 * 1024 * 1024, // 10MB buffer
      }
    );
    
    console.log('[StalwartSetup] stalwart-cli completed successfully');
    if (stderr) console.log('[StalwartSetup] Output:', stderr);
    if (stdout) console.log('[StalwartSetup] Stdout:', stdout);
    
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[StalwartSetup] stalwart-cli failed:', msg);
    const code = err && typeof err === 'object' && 'code' in err ? (err.code as string | undefined) : undefined;
    const signal = err && typeof err === 'object' && 'signal' in err ? (err.signal as string | undefined) : undefined;
    const stdoutVal = err && typeof err === 'object' && 'stdout' in err ? err.stdout : undefined;
    const stderrVal = err && typeof err === 'object' && 'stderr' in err ? err.stderr : undefined;
    console.error('[StalwartSetup] Exit code:', code);
    console.error('[StalwartSetup] Signal:', signal);
    if (stdoutVal) console.error('[StalwartSetup] Stdout:', stdoutVal);
    if (stderrVal) console.error('[StalwartSetup] Stderr:', stderrVal);
    await containerA.stop();
    throw new Error(`Failed to provision accounts: ${msg}`, { cause: err });
  }

  // Verify accounts were created using host-level CLI
  console.log('[StalwartSetup] Verifying accounts...');
  try {
    const stalwartCli = getStalwartCliPath();
    // Use 'query Account' to list all accounts and verify both exist
    const { stdout: queryOutput } = await execFileAsync(
      stalwartCli,
      ['query', 'Account'],
      {
        env: {
          STALWART_URL: `http://${mgmtHost}:${mgmtPort}`,
          STALWART_USER: adminUser,
          STALWART_PASSWORD: adminPass,
        },
        timeout: 10000,
      }
    );
    console.log('[StalwartSetup] Account query result:', queryOutput);
    
    // Verify all four accounts exist in the query output
    const hasSource = queryOutput.includes('source') && queryOutput.includes('source@dev.local');
    const hasTarget = queryOutput.includes('target') && queryOutput.includes('target@dev.local');
    const hasShared = queryOutput.includes('shared') && queryOutput.includes('shared@dev.local');
    const hasTargetShared = queryOutput.includes('target-shared') && queryOutput.includes('target-shared@dev.local');
    
    if (!hasSource || !hasTarget || !hasShared || !hasTargetShared) {
      throw new Error(
        `Account verification failed. ` +
        `Source: ${hasSource ? 'yes' : 'NO'}, Target: ${hasTarget ? 'yes' : 'NO'}, ` +
        `Shared: ${hasShared ? 'yes' : 'NO'}, Target-Shared: ${hasTargetShared ? 'yes' : 'NO'}. ` +
        `Expected accounts: source@dev.local, target@dev.local, shared@dev.local, target-shared@dev.local`
      );
    }
    
    console.log('[StalwartSetup] ✓ All accounts verified: source@dev.local, target@dev.local, shared@dev.local, target-shared@dev.local');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[StalwartSetup] Account verification FAILED:', msg);
    throw new Error(`Failed to verify accounts: ${msg}`, { cause: err });
  }

  // A FIFTH ACCOUNT, WHOSE MAILBOX HOLDS 64 KiB (workplan 0110): a destination
  // with no room left, for `a-mailbox-with-no-room-left`. In a plan of its own,
  // after the four above are known to be there, and a refusal of it is said and
  // passed over: every suite of the tier needs this server, and one needs this
  // account. That one signs in to it first, so it fails in its own words.
  try {
    const smallPlanFile = path.join(tmpdir(), `stalwart-plan-small-${Date.now()}.jsonl`);
    writeFileSync(smallPlanFile, [
      { '@type': 'upsert', object: 'Domain', matchOn: ['name'], value: { 'dom-a': { name: 'dev.local' } } },
      { '@type': 'upsert', object: 'Account', matchOn: ['name'], value: { 'small': {
          '@type': 'User', name: 'small', domainId: '#dom-a',
          credentials: { '0': { '@type': 'Password', secret: 'small_password' } },
          roles: { '@type': 'User' }, permissions: { '@type': 'Inherit' }, encryptionAtRest: { '@type': 'Disabled' },
          quotas: { maxDiskQuota: 64 * 1024 },
      } } },
    ].map((op) => JSON.stringify(op)).join('\n'));
    const { stdout } = await execFileAsync(getStalwartCliPath(), ['apply', '--file', smallPlanFile], {
      env: {
        STALWART_URL: `http://${mgmtHost}:${mgmtPort}`,
        STALWART_USER: adminUser,
        STALWART_PASSWORD: adminPass,
      },
      timeout: 30000,
      maxBuffer: 10 * 1024 * 1024,
    });
    console.log('[StalwartSetup] small@dev.local has a mailbox of 64 KiB.', stdout);
  } catch (err) {
    const { message, stdout = '', stderr = '' } = err as { message?: string; stdout?: string; stderr?: string };
    console.error('[StalwartSetup] small@dev.local could not be made, and only its own test needs it:', message, stdout, stderr);
  }

  // Stop provisioning container
  console.log('[StalwartSetup] Stopping recovery container...');
  await containerA.stop();
  
  // CRITICAL: Wait for RocksDB lock to be released
  // containerA.stop() may return before the Stalwart process fully releases the lock file
  // We need to ensure the LOCK file is actually gone before starting Phase 2
  console.log('[StalwartSetup] Waiting for Phase 1 container to fully terminate...');
  const stopContainerId = containerA.getId();
  let attempts = 0;
  const maxAttempts = 30; // 30 seconds total
  
  // Step 1: Wait for container to disappear from docker ps
  while (attempts < maxAttempts) {
    try {
      const { stdout } = await execFileAsync('docker', ['ps', '-q', '--filter', `id=${stopContainerId}`]);
      if (!stdout.trim()) {
        console.log('[StalwartSetup] Phase 1 container no longer in docker ps.');
        break;
      }
    } catch {
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
    attempts++;
  }
  
  if (attempts >= maxAttempts) {
    console.warn('[StalwartSetup] Container still appearing, forcing removal...');
    await removeContainerOrGone(stopContainerId, execFileAsync);
    await new Promise(resolve => setTimeout(resolve, 3000));
  }

  // A container disappearing from `docker ps` only means the container object is
  // gone — it does NOT guarantee the Stalwart process has finished closing its file
  // descriptors and releasing the RocksDB LOCK file at the filesystem/volume level.
  // This settling wait previously only ran on the timeout-fallback branch above; the
  // common (fast) path fell straight through to Phase 2's first start attempt with
  // zero buffer, making that first attempt prone to racing the lock release and
  // failing near-instantly (observed: Phase 2 exiting before Stalwart's own logger
  // even initializes — i.e. before a RocksDB lock error would normally be logged,
  // producing an empty stalwart-phase2.log despite the retry loop's log consumer
  // being correctly attached).
  console.log('[StalwartSetup] Settling before Phase 2 (let the RocksDB LOCK file release)...');
  await new Promise(resolve => setTimeout(resolve, 3000));

  console.log('[StalwartSetup] Phase 1 fully terminated. RocksDB lock released.');
  console.log('[StalwartSetup] Phase 2: Starting normal mode container with provisioned data...');

  // Phase 2: Production container with MINIMAL config
  // REUSE the same Docker volume from Phase 1 (contains provisioned accounts in DB)
  console.log('[StalwartSetup] Phase 2 using Docker volume:', STALWART_DATA_VOLUME);

  // MINIMAL config per FIXED TRUTH: only DataStore, no http/imap/listeners/accounts/domains
  // Accounts/domains are in the DB from Phase 1 provisioning
  // Listeners auto-start in normal mode (no recovery mode)
  const normalConfig = '{"@type":"RocksDb","path":"/opt/stalwart/data"}';

  // Phase 2: Normal mode container (no recovery mode env vars)
  // Uses SAME bind mount approach as Phase 1 (host path -> container path)
  // withUser('root') sidesteps any UID/permission issues with the bind-mounted directory
  const containerBBuilder = new GenericContainer('stalwartlabs/stalwart:v1.2.2-alpine@sha256:d3ce3f1b3952efe54d9dd9494075d5e8069dcdb6d5ab20eefe98ba0323186d71')
    .withBindMounts([
      { source: STALWART_DATA_VOLUME, target: '/opt/stalwart/data' },
    ])
    .withCopyContentToContainer([
      { content: normalConfig, target: '/etc/stalwart/config.json' },
    ])
    .withEnvironment({
      STALWART_HOSTNAME: 'localhost',
    })
    // 465 = SMTPS. Stalwart binds 25, 443, 465, 993, 995, 4190 and 8080 here, and
    // not 143, 110 or 587 (docs/stalwart-integration-fix.md, "TLS Ports"); only
    // 8080, 993 and 465 are published, so plain SMTP on 25 and ManageSieve on
    // 4190 stay unreachable from the tests. 465 is published so 0043 T1 can prove
    // this product actually sends an email rather than proving its digest logic
    // in isolation.
    .withExposedPorts(8080, 993, 465)
    .withStartupTimeout(180000)
    .withUser('root')
    .withCommand(['--config', '/etc/stalwart/config.json'])
    // Attach log consumer BEFORE start() to capture ALL logs including startup failures
    .withLogConsumer(createFileLogConsumer('stalwart-phase2.log'))
    // Wait for both HTTP (8080) and IMAPS (993) ports to be listening
    // Note: Stalwart binds IMAPS and POP3S (993/995) but NOT plaintext IMAP or POP3 (143/110)
    .withWaitStrategy(Wait.forListeningPorts());

  // Start the container with retry logic for RocksDB lock race condition
  // Even after containerA stops, the OS may still hold the flock on the LOCK file.
  // If Phase 2 starts too soon, it fails with "LOCK: Resource temporarily unavailable"
  // and exits immediately. Retry with backoff to handle this race.
  let containerB: StartedTestContainer | undefined;
  const maxRetries = 5;
  let lastError: Error | undefined;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`[StalwartSetup] Phase 2 startup attempt ${attempt}/${maxRetries}...`);
      containerB = await containerBBuilder.start();
      
      // CRITICAL: Also attach a log stream AFTER successful start to ensure logs are captured
      // The withLogConsumer on the builder may not capture all logs reliably
      await streamContainerLogs(containerB, 'stalwart-phase2.log');
      console.log('[StalwartSetup] Phase 2 container started successfully with log stream attached.');
      break;
      
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const msg = lastError.message;
      console.error(`[StalwartSetup] Phase 2 startup attempt ${attempt} FAILED:`, msg);
      
      // CRITICAL: Stop the failed container BEFORE retrying to release resources
      // Without this, each failed attempt leaves a zombie container that can cause
      // port conflicts and resource leaks
      if (containerB) {
        try {
          await containerB.stop();
          console.log('[StalwartSetup] Failed container stopped.');
          containerB = undefined;
        } catch (stopErr) {
          const stopMsg = stopErr instanceof Error ? stopErr.message : String(stopErr);
          console.warn('[StalwartSetup] Warning: Could not stop failed container:', stopMsg);
          containerB = undefined;
        }
      }
      
      if (attempt < maxRetries) {
        if (msg.includes('LOCK') || msg.includes('Resource temporarily unavailable') || 
            msg.includes('993/tcp not bound') || msg.includes('exit code')) {
          console.log('[StalwartSetup] Possible lock/port issue, waiting 2s before retry...');
          // Note: containerB is now undefined, so we can't get logs from the failed container
          // The log consumer should have already captured startup logs to stalwart-phase2.log
        }
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
  }
  
  if (!containerB) {
    const msg = lastError?.message || 'Unknown error';
    console.error('[StalwartSetup] Phase 2 failed after all retries:', msg);
    
    try {
      const { stdout: allContainers } = await execFileAsync('docker', [
        'ps', '-a', '--filter', 'name=stalwart', '--format', '{{.ID}} {{.Names}}'
      ]);
      const lines = allContainers.trim().split('\n').filter((l): l is string => l.length > 0);
      if (lines.length > 0) {
        const latestLine = lines[lines.length - 1]!;
        const latestId = latestLine.split(' ')[0]!;
        const { stdout: finalLogs } = await execFileAsync('docker', ['logs', latestId, '--tail', '200'] as string[]);
        console.log('[StalwartSetup] Final failed container logs:\n', finalLogs);
        
        const diagFile = path.join(TEST_LOGS_DIR, 'stalwart-phase2-diagnostics.log');
        appendFileSync(diagFile, `=== FINAL FAILED CONTAINER LOGS (Container: ${latestId}) ===\n`);
        appendFileSync(diagFile, finalLogs);
        
        try {
          const { stdout: volumeMountpoint } = await execFileAsync('docker', [
            'volume', 'inspect', STALWART_DATA_VOLUME, '--format', '{{.Mountpoint}}'
          ]);
          const mountpoint = volumeMountpoint.trim();
          
          const rocksdbLog = execSync(`cat ${mountpoint}/LOG 2>/dev/null || echo 'No ROCKSDB LOG'`, { 
            encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore']
          });
          appendFileSync(diagFile, `\n=== RocksDB LOG from volume ===\n${rocksdbLog}\n`);
        } catch (volErr) {
          appendFileSync(diagFile, `\n=== RocksDB LOG ===\nCould not read: ${volErr}\n`);
        }
        
        appendFileSync(diagFile, '\n=== END DIAGNOSTICS ===\n');
      }
    } catch (diagErr) {
      console.warn('[TestLogs] Could not capture final diagnostics:', diagErr);
    }
    
    throw new Error(`Phase 2 failed to start after ${maxRetries} attempts: ${msg}`, { cause: lastError });
  }
  
  // Log stream is already attached via withLogConsumer above
  // No need to call streamContainerLogs again
  
  const stalwartHost = containerB.getHost();
  const imapsPort = containerB.getMappedPort(993);
  const smtpsPort = containerB.getMappedPort(465);
  const jmapPort = containerB.getMappedPort(8080);
  const jmapUrl = `http://${stalwartHost}:${jmapPort}`;
  
  // Use manual polling instead of testcontainers' wait strategy
  await waitForHttpEndpoint(`${jmapUrl}/.well-known/jmap`);
  
  console.log('[StalwartSetup] JMAP endpoint ready at:', jmapUrl);
  console.log('[StalwartSetup] IMAPS available at:', `${stalwartHost}:${imapsPort}`);

  console.log(`[StalwartSetup] Stalwart ready - JMAP: ${jmapUrl}, IMAPS: ${stalwartHost}:${imapsPort}`);

  return {
    jmapUrl,
    imapHost: stalwartHost,
    imapPort: imapsPort,
    smtpPort: smtpsPort,
    container: containerB,
  };
}

/**
 * Start the test environment using Testcontainers.
 * Spins up Postgres and optionally Stalwart (two-phase startup) and Nextcloud.
 * @param skipStalwart - If true, skip starting Stalwart container (useful for unit tests)
 * @param skipNextcloud - If true, skip starting Nextcloud container (useful for CalDAV/CardDAV only tests)
 */
export async function startTestEnvironment(skipStalwart: boolean = false, skipNextcloud: boolean = false): Promise<TestEnvironment> {
  console.log('[Testcontainers] Starting test environment...');

  // Before anything is started: an image a registry refuses is asked for again, and the
  // library's own helper, which the network below starts first, has its digest.
  fetchPatiently((await getContainerRuntimeClient()).image);
  process.env.RYUK_CONTAINER_IMAGE ||= HELPER_IMAGE;

  // Create a shared network for containers
  const network = await new Network().start();

  // Start Postgres container
  console.log('[Testcontainers] Starting Postgres container...');
  // The base of the stacks' build, deploy/compose/postgres/Dockerfile, tag and
  // digest, started as its postgres user (uid 70) as the stacks' build is: the
  // entrypoint then never reaches gosu, and initdb makes this container's new
  // volume as uid 70, the way every new volume of the stacks is made
  // (scripts/a-database-started-as-root.unit.test.ts). The build only removes
  // gosu, so pulling its base keeps every run from building an image.
  const postgresContainer = await new GenericContainer('postgres:18.7-alpine3.24@sha256:35e905948140421ac0f2eb620a4c387d3d9de12d20e6654f14917dbd2851e0df')
    .withUser('70:70')
    .withExposedPorts(5432)
    .withEnvironment({
      POSTGRES_DB: 'ownpace',
      POSTGRES_USER: 'ownpace',
      POSTGRES_PASSWORD: 'ownpace',
      POSTGRES_INITDB_ARGS: '-E UTF8',
    })
    .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/))
    .withStartupTimeout(120000)
    .withNetwork(network)
    .withNetworkAliases('postgres')
    .start();

  const postgresPort = postgresContainer.getMappedPort(5432);
  const postgresHost = postgresContainer.getHost();
  const postgresConnectionString = `postgres://ownpace:ownpace@${postgresHost}:${postgresPort}/ownpace`;

  console.log(`[Testcontainers] Postgres ready at ${postgresConnectionString}`);

  // Start Stalwart only if not skipped
  let stalwartEnv: TestEnvironment['stalwart'] | undefined;
  
  if (!skipStalwart) {
    const stalwart = await startStalwart();
    stalwartEnv = {
      imapHost: stalwart.imapHost,
      imapPort: stalwart.imapPort,
      smtpPort: stalwart.smtpPort,
      jmapUrl: stalwart.jmapUrl,
      jmapUsername: 'target@dev.local',
      jmapPassword: 'target_password',
      container: stalwart.container,
    };
    console.log(`[StalwartSetup] Stalwart ready - JMAP: ${stalwart.jmapUrl}, IMAPS: ${stalwart.imapHost}:${stalwart.imapPort}`);
  } else {
    console.log('[Testcontainers] Skipping Stalwart startup (unit test mode).');
  }

  // Start Nextcloud only if not skipped
  let nextcloudEnv: TestEnvironment['nextcloud'] | undefined;
  
  if (!skipNextcloud) {
    try {
      const nextcloud = await startNextcloud();
      nextcloudEnv = {
        webdavUrl: nextcloud.webdavUrl,
        username: nextcloud.username,
        password: nextcloud.password,
        container: nextcloud.container,
      };
      console.log(`[NextcloudSetup] Nextcloud ready - WebDAV: ${nextcloud.webdavUrl}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // A run that names its Nextcloud exists for that Nextcloud: without it
      // every DAV suite would skip and the run would be green over nothing.
      const asked = nextcloudImageAsked();
      if (asked) {
        throw new Error(`NEXTCLOUD_IMAGE asks for ${asked}, and that Nextcloud did not start: ${msg}`, { cause: err });
      }
      // CI's run is a proof for a merge, so it may not go on without one either
      // (workplan 0163 T14). Only a developer's own run does, and says so.
      if (process.env.CI) {
        throw new Error(`Nextcloud did not start, and without it every calendar, contacts and files suite would skip itself: ${msg}`, { cause: err });
      }
      console.warn(`[Testcontainers] Warning: Could not start Nextcloud: ${msg}`);
      console.warn('[Testcontainers] Continuing without Nextcloud - WebDAV tests will be skipped.');
    }
  } else {
    console.log('[Testcontainers] Skipping Nextcloud startup.');
  }

  const result: TestEnvironment = {
    postgres: {
      host: postgresHost,
      port: postgresPort,
      connectionString: postgresConnectionString,
      container: postgresContainer,
    },
  };
  
  if (stalwartEnv) {
    result.stalwart = stalwartEnv;
  }
  
  if (nextcloudEnv) {
    result.nextcloud = nextcloudEnv;
  }
  
  return result;
}

/**
 * Stop the test environment and clean up all containers.
 * Also captures diagnostics on failure or during teardown.
 */
export async function stopTestEnvironment(env: TestEnvironment): Promise<void> {
  console.log('[Testcontainers] Stopping containers...');
  
  // Attach log stream for Postgres
  await streamContainerLogs(env.postgres.container, 'postgres.log');
  
  try {
    await env.postgres.container.stop();
    console.log('[Testcontainers] Postgres stopped.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Testcontainers] Error stopping Postgres:', msg);
    // Capture diagnostics on error
    await captureContainerDiagnostics(env.postgres.container, 'postgres', ['ps aux', 'df -h']);
  }
  
  // Only stop Stalwart if it was started
  if (env.stalwart) {
    try {
      await env.stalwart.container.stop();
      console.log('[Testcontainers] Stalwart stopped.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[Testcontainers] Error stopping Stalwart:', msg);
      // Capture full diagnostics on Stalwart failure
      await captureContainerDiagnostics(
        env.stalwart.container,
        'stalwart-phase2',
        ['ps aux', 'df -h', 'cat /etc/stalwart/config.json 2>/dev/null || echo "no config"', 'ls -la /opt/stalwart/data/']
      );
    }
    
    // Clean up the Stalwart data volume to prevent stale locks for next run
    try {
      execFileSync('docker', ['volume', 'rm', STALWART_DATA_VOLUME], { stdio: 'ignore' });
      console.log(`[Testcontainers] Cleaned up Stalwart volume: ${STALWART_DATA_VOLUME}`);
    } catch {
      // Volume might already be gone or in use
      console.warn(`[Testcontainers] Could not remove volume ${STALWART_DATA_VOLUME}`);
    }
  } else {
    console.log('[Testcontainers] No Stalwart container to stop.');
  }
  
  // Stop Nextcloud if it was started
  if (env.nextcloud) {
    try {
      await env.nextcloud.container.stop();
      console.log('[Testcontainers] Nextcloud stopped.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[Testcontainers] Error stopping Nextcloud:', msg);
      await captureContainerDiagnostics(
        env.nextcloud.container,
        'nextcloud',
        ['ps aux', 'df -h']
      );
    }
  } else {
    console.log('[Testcontainers] No Nextcloud container to stop.');
  }
  
  console.log('[Testcontainers] All containers stopped.');
}
