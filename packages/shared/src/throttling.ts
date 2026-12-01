// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Throttling and Rate Limiting Module
 * 
 * Provides:
 * - Token bucket rate limiter per (tenant, provider)
 * - Concurrency cap per limiter instance (one per pass/process — NOT service-wide; the shared, cross-process limit is the RateBudget)
 * - Honor Retry-After header on 429/503 responses
 * - Throttle event counting in run stats
 * - Exponential backoff with jitter for other errors
 * - Budgets configurable via mapping config
 */

import { mapWithConcurrency } from './concurrency.ts';
import type { RateBudget } from './rate-budget.ts';

/**
 * Throttle budget configuration
 */
export interface ThrottleConfig {
  /** Max concurrent requests (default: 4) */
  maxConcurrent: number;
  
  /** Rate limit in requests per second (default: 10) */
  requestsPerSecond: number;
  
  /** Max retry attempts (default: 5) */
  maxRetries: number;
  
  /** Base backoff in milliseconds (default: 1000) */
  baseBackoffMs: number;

  /** Max backoff in milliseconds (default: 60000) */
  maxBackoffMs: number;

  /** Jitter range in milliseconds (default: 500) */
  jitterMs: number;

  /**
   * Daily DOWNLOAD ceiling in bytes for the mail source's endpoint (workplan
   * 0090 T3). Optional and deliberately without a default: the built-in
   * Gmail ceiling lives in `imapDownloadPlan` (keyed by endpoint, not kind),
   * and every other server gets no invented cap. Setting this overrides the
   * built-in for any host — including setting headroom under Gmail's.
   */
  downloadBytesPerDay?: number;
}

/**
 * Default throttle configuration
 */
export const DEFAULT_THROTTLE_CONFIG: ThrottleConfig = {
  maxConcurrent: 4,
  requestsPerSecond: 10,
  maxRetries: 5,
  baseBackoffMs: 1000,
  maxBackoffMs: 60000,
  jitterMs: 500,
};

/**
 * Throttle event statistics
 */
export interface ThrottleStats {
  /** Total number of throttle events (429/503 responses) */
  throttleEvents: number;
  
  /** Total number of retries attempted */
  retryAttempts: number;
  
  /** Total time spent waiting due to throttling (ms) */
  totalWaitTimeMs: number;
  
  /** Number of requests that exceeded max retries */
  exceededMaxRetries: number;
}

/**
 * How long to wait, in ms, given a `Retry-After` header value.
 *
 * RFC 9110 §10.2.3 allows either delay-seconds or an HTTP-date, so both are
 * accepted. An unparseable value falls back to 60s rather than to zero: a
 * server that answered 429 is asking for a pause, and retrying immediately
 * because we could not read its header is the one response guaranteed to be
 * wrong.
 *
 * NEVER BELOW ZERO (an outside, read-only check of 2026-12-01, RSK-01 F5). A
 * negative number read as a negative wait, and a loop that adds up what it
 * waited took it as time given back. `0`, below zero and a date already past
 * all come back as 0, and 0 asks for no pause at all: a caller that waits in a
 * loop treats it as no header and backs off instead (`handleRateLimited`,
 * `fetchWithRateLimitRetry`), or it asks again at once, without end.
 *
 * Standalone (and not just a `ThrottleLimiter` method) because connectors that
 * speak `fetch` directly need it without taking on the limiter's token bucket
 * and concurrency gate.
 */
export function parseRetryAfterMs(headerValue: string): number {
  const seconds = parseInt(headerValue, 10);
  if (!isNaN(seconds)) {
    return Math.max(0, seconds * 1000);
  }

  const date = new Date(headerValue);
  if (!isNaN(date.getTime())) {
    return Math.max(0, date.getTime() - Date.now());
  }

  return 60000;
}

/**
 * Node's and undici's codes for a network that did not answer: on the error
 * itself, or on its `cause` behind undici's `fetch failed`. A provider that
 * answered, whatever it said, is never one of these.
 */
const TRANSIENT_CODES: ReadonlySet<string> = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
  'EAI_AGAIN',
  'UND_ERR_SOCKET',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
]);

/**
 * Token bucket implementation for rate limiting
 */
class TokenBucket {
  private tokens: number;
  private lastRefill: number;
  private readonly capacity: number;
  private readonly refillRate: number; // tokens per second

  constructor(capacity: number, refillRate: number) {
    this.capacity = capacity;
    this.refillRate = refillRate;
    this.tokens = capacity;
    this.lastRefill = Date.now();
  }

  /**
   * Try to consume a token, returns true if successful
   */
  tryConsume(): boolean {
    this.refill();
    if (this.tokens >= 1) {
      this.tokens--;
      return true;
    }
    return false;
  }

  /**
   * Wait until a token is available, then consume it
   */
  async acquire(): Promise<void> {
    while (!this.tryConsume()) {
      const waitTime = this.getTimeUntilToken();
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }

  /**
   * Get time in ms until a token is available
   */
  private getTimeUntilToken(): number {
    const tokensNeeded = 1 - this.tokens;
    const secondsNeeded = tokensNeeded / this.refillRate;
    return Math.ceil(secondsNeeded * 1000);
  }

  /**
   * Refill tokens based on elapsed time
   */
  private refill(): void {
    const now = Date.now();
    const elapsedSeconds = (now - this.lastRefill) / 1000;
    const tokensToAdd = elapsedSeconds * this.refillRate;
    this.tokens = Math.min(this.capacity, this.tokens + tokensToAdd);
    this.lastRefill = now;
  }
}

/**
 * Throttle limiter that manages rate limiting and concurrency for API requests
 */
export class ThrottleLimiter {
  private readonly buckets: Map<string, TokenBucket>;
  private readonly _config: ThrottleConfig;
  private readonly stats: ThrottleStats;
  private activeRequests: number;

  /**
   * A budget shared with every OTHER process, or undefined for in-process only.
   *
   * The local `buckets` below stay either way. They are not redundant: this
   * instance handles a whole pass, so the local bucket absorbs that pass's own
   * burst without a round trip, and the shared budget is consulted for the
   * thing only it can know — what the rest of the service is spending against
   * the same provider quota (workplan 0082 T5).
   */
  private readonly shared: RateBudget | undefined;

  constructor(config: Partial<ThrottleConfig> = {}, shared?: RateBudget) {
    this._config = { ...DEFAULT_THROTTLE_CONFIG, ...config };
    this.shared = shared;
    this.buckets = new Map();
    this.stats = {
      throttleEvents: 0,
      retryAttempts: 0,
      totalWaitTimeMs: 0,
      exceededMaxRetries: 0,
    };
    this.activeRequests = 0;
  }

  /**
   * Get the throttle configuration (read-only)
   */
  get config(): Readonly<ThrottleConfig> {
    return { ...this._config };
  }

  /**
   * Get or create a token bucket for a (tenant, provider) pair
   */
  private getBucket(tenantId: string, provider: string): TokenBucket {
    const key = `${tenantId}:${provider}`;
    if (!this.buckets.has(key)) {
      this.buckets.set(key, new TokenBucket(
        this._config.requestsPerSecond,
        this._config.requestsPerSecond
      ));
    }
    return this.buckets.get(key)!;
  }

  /**
   * Wait for rate limit and concurrency slot
   */
  async waitForSlot(tenantId: string, provider: string): Promise<void> {
    // Wait for concurrency slot
    while (this.activeRequests >= this.config.maxConcurrent) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    this.activeRequests++;

    try {
      // Wait for rate limit token
      const bucket = this.getBucket(tenantId, provider);
      await bucket.acquire();
      // Then the budget the rest of the service shares. Second, not first: the
      // local bucket is free and rejects the easy cases without a round trip,
      // so the shared store only sees traffic this process was already willing
      // to send.
      if (this.shared) await this.shared.acquire(tenantId, provider);
    } catch (error) {
      this.activeRequests--;
      throw error;
    }
  }

  /**
   * Release a concurrency slot
   */
  releaseSlot(): void {
    this.activeRequests--;
  }

  /**
   * Calculate backoff delay with jitter
   * Formula: min(base * (2^attempt) + random(jitter), max)
   */
  calculateBackoff(attempt: number): number {
    const exponentialBackoff = this.config.baseBackoffMs * Math.pow(2, attempt);
    const jitter = Math.random() * this.config.jitterMs;
    const totalDelay = exponentialBackoff + jitter;
    return Math.min(totalDelay, this.config.maxBackoffMs);
  }

  /**
   * Parse Retry-After header value
   * Supports both seconds (integer) and HTTP-date format
   */
  parseRetryAfterHeader(headerValue: string): number {
    return parseRetryAfterMs(headerValue);
  }

  /**
   * Handle a 429 or 503 response
   * Returns the wait time in ms
   */
  // `_responseStatus` is accepted and deliberately unread: 429 and 503 are
  // handled identically today (honour Retry-After, else back off), and every
  // call site already has the status to hand, so keeping it in the signature
  // documents what the argument is and leaves room to distinguish them without
  // touching four connectors. Underscored so the unused-symbol check stays on.
  handleRateLimited(_responseStatus: number, retryAfterHeader?: string): number {
    this.stats.throttleEvents++;

    // An ask of no wait (`0`, below zero, a date already past) says nothing
    // about how long to wait, and obeyed it is a retry at once: it gets the
    // backoff a 429 without the header gets (RSK-01 F5).
    const asked = retryAfterHeader ? this.parseRetryAfterHeader(retryAfterHeader) : 0;
    if (asked > 0) return asked;

    // Default backoff if no Retry-After header
    return this.calculateBackoff(0);
  }

  /**
   * Execute a request with throttling, retry logic, and backoff
   *
   * @param tenantId - The tenant ID
   * @param provider - The provider name (e.g., 'graph.microsoft.com')
   * @param requestFn - Async function returning anything with a `status`
   * @param retryAfterOf - How to read Retry-After off that response
   * @returns The response from the request
   *
   * GENERIC OVER THE RESPONSE, AND ONLY SINCE 0120 T5. It was fixed to
   * `{ status, headers, body }` — a body already read as a STRING — which
   * meant every caller had to decode before it could be throttled. That is
   * how `GraphDriveSource` came to text-decode a JPEG: the shape it had to
   * satisfy here had already made the decision, one layer down, for file
   * bytes and JSON alike.
   *
   * The default type parameter and the default reader keep every existing
   * caller exactly as it was. What is new is that a caller may hand back a
   * `Response` and read its own bytes afterwards — the header lookup differs
   * (`Headers.get`, not an index), which is why the reader is a parameter
   * rather than an assumption.
   */
  async executeWithThrottling<
    T extends { status: number } = { status: number; headers: Record<string, string>; body: string },
  >(
    tenantId: string,
    provider: string,
    requestFn: () => Promise<T>,
    retryAfterOf: (response: T) => string | undefined = (response) =>
      (response as { headers?: Record<string, string> }).headers?.['retry-after'],
  ): Promise<T> {
    let lastError: Error | undefined;
    let attempt = 0;

    while (attempt <= this.config.maxRetries) {
      // ONE SLOT PER ATTEMPT, HELD FOR THE REQUEST ALONE (workplan 0143 T10).
      //
      // Every retry used to take a new slot without giving the last one back,
      // so a 429 or a transient error cost the pass one of its
      // `maxConcurrent` slots for good. After four of them (the default),
      // `waitForSlot` waited for a slot nothing would free, until the pass's
      // deadline stopped it. A slot now goes back as soon as its request has
      // answered or thrown: a retry waits out its pause holding nothing, and
      // the requests that were not throttled keep moving meanwhile.
      //
      // `held` also keeps a failed `waitForSlot` from being released twice.
      // It gives its own slot back before it throws.
      let held = false;
      try {
        // Wait for rate limit and concurrency slot
        await this.waitForSlot(tenantId, provider);
        held = true;

        // Execute the request
        const response = await requestFn();
        this.releaseSlot();
        held = false;

        // Check for rate limited response
        if (response.status === 429 || response.status === 503) {
          this.stats.retryAttempts++;
          const retryAfter = retryAfterOf(response);
          const waitTime = this.handleRateLimited(response.status, retryAfter);
          
          this.stats.totalWaitTimeMs += waitTime;
          
          if (attempt < this.config.maxRetries) {
            await new Promise(resolve => setTimeout(resolve, waitTime));
            attempt++;
            continue;
          } else {
            this.stats.exceededMaxRetries++;
            throw new Error(`Rate limited after ${this.config.maxRetries} retries. Status: ${response.status}`);
          }
        }

        // Success
        return response;

      } catch (error) {
        if (held) this.releaseSlot();
        lastError = error instanceof Error ? error : new Error(String(error));

        // Don't retry on non-transient errors
        if (error instanceof Error && !this.isTransientError(error)) {
          throw error;
        }

        attempt++;

        if (attempt > this.config.maxRetries) {
          this.stats.exceededMaxRetries++;
          throw lastError;
        }

        // Calculate backoff with jitter
        const backoff = this.calculateBackoff(attempt - 1);
        this.stats.totalWaitTimeMs += backoff;
        this.stats.retryAttempts++;
        
        await new Promise(resolve => setTimeout(resolve, backoff));
      }
    }

    // Should never reach here, but TypeScript needs a return. No slot is held
    // here: every attempt gave its own back.
    throw lastError;
  }

  /**
   * Whether an error is the network's rather than the provider's answer, and
   * so worth asking again.
   *
   * THE CODES ARE READ, NOT ONLY THE WORDS (2026-09-29, found with workplan
   * 0143 T10). The message was lowercased and then searched for `ECONN`,
   * `ETIMEDOUT` and `EPIPE` in capitals, so none of the three ever matched.
   * And undici throws `fetch failed` with the code on its `cause`, so a reset
   * connection carried no word the search could find either: the request
   * failed at once, and its item with it, where one more try would have
   * carried it.
   */
  private isTransientError(error: Error): boolean {
    for (const thrown of [error, (error as { cause?: unknown }).cause]) {
      const code = (thrown as { code?: unknown } | undefined)?.code;
      if (typeof code === 'string' && TRANSIENT_CODES.has(code)) return true;
    }
    const message = error.message.toLowerCase();
    return (
      message.includes('timeout') ||
      message.includes('network') ||
      message.includes('connection') ||
      message.includes('econn') ||
      message.includes('etimedout') ||
      message.includes('epipe') ||
      message.includes('socket hang up')
    );
  }

  /**
   * Get current throttle statistics
   */
  getStats(): Readonly<ThrottleStats> {
    return { ...this.stats };
  }

  /**
   * Reset throttle statistics
   */
  resetStats(): void {
    this.stats.throttleEvents = 0;
    this.stats.retryAttempts = 0;
    this.stats.totalWaitTimeMs = 0;
    this.stats.exceededMaxRetries = 0;
  }

  /**
   * Get the number of active requests
   */
  getActiveRequests(): number {
    return this.activeRequests;
  }
}

/**
 * Throttle configuration mapping per domain/provider
 */
export interface ThrottleConfigMapping {
  [domain: string]: Partial<ThrottleConfig>;
}

/**
 * ONE shared limiter from a per-domain configuration mapping — not per-domain
 * limiters, and the name of the input type should not suggest otherwise
 * (0026 T1 item 4; `DomainConfig.throttleConfig` documents the same).
 *
 * The merge is deliberately the SAFE collapse: the most restrictive
 * `maxConcurrent` and `requestsPerSecond` across every domain's block win, so
 * no provider's cap is ever exceeded (rule 4) — at the cost that one slow
 * domain's cap slows all of them. Retry/backoff fields have no "safest" value,
 * so for those the last block enumerated wins; give domains identical values
 * if you care which. True per-domain limiters are future work and need the
 * connector wiring to route by domain first (today only the mail source
 * receives a limiter at all — see `build-deps.ts`).
 */
export function createThrottleLimiterFromMapping(
  mapping: ThrottleConfigMapping,
  defaultConfig: Partial<ThrottleConfig> = {},
  shared?: RateBudget
): ThrottleLimiter {
  const mergedConfig: ThrottleConfig = { ...DEFAULT_THROTTLE_CONFIG, ...defaultConfig };

  // Apply the most restrictive settings from all domains
  for (const domainConfig of Object.values(mapping)) {
    if (domainConfig.maxConcurrent && domainConfig.maxConcurrent < mergedConfig.maxConcurrent) {
      mergedConfig.maxConcurrent = domainConfig.maxConcurrent;
    }
    if (domainConfig.requestsPerSecond && domainConfig.requestsPerSecond < mergedConfig.requestsPerSecond) {
      mergedConfig.requestsPerSecond = domainConfig.requestsPerSecond;
    }
    // Merge other config values from mapping
    if (domainConfig.maxRetries !== undefined) {
      mergedConfig.maxRetries = domainConfig.maxRetries;
    }
    if (domainConfig.baseBackoffMs !== undefined) {
      mergedConfig.baseBackoffMs = domainConfig.baseBackoffMs;
    }
    if (domainConfig.maxBackoffMs !== undefined) {
      mergedConfig.maxBackoffMs = domainConfig.maxBackoffMs;
    }
    if (domainConfig.jitterMs !== undefined) {
      mergedConfig.jitterMs = domainConfig.jitterMs;
    }
  }

  return new ThrottleLimiter(mergedConfig, shared);
}

/**
 * Execute multiple requests with throttling and concurrency control
 */
export async function executeWithConcurrencyAndThrottling<T, R>(
  items: ReadonlyArray<T>,
  throttleLimiter: ThrottleLimiter,
  // Accepted for call-site symmetry with the per-tenant budgets in hard rule 4,
  // but not used to key anything here: this helper shares one limiter across the
  // batch it is given. Underscored rather than removed so the signature keeps
  // saying which tenant a batch belongs to.
  _tenantId: string,
  _provider: string,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  const errors: Error[] = [];

  await mapWithConcurrency(
    items,
    throttleLimiter.config.maxConcurrent,
    async (item: T, index: number) => {
      try {
        const result = await worker(item, index);
        results.push(result);
      } catch (error) {
        errors.push(error instanceof Error ? error : new Error(String(error)));
      }
    }
  );

  if (errors.length > 0) {
    throw errors[0];
  }

  return results;
}
