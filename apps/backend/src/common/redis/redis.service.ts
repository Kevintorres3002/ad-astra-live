import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis;
  private subscriber: Redis;
  private publisher: Redis;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    const redisUrl = this.configService.get<string>('REDIS_URL', 'redis://localhost:6379');

    this.client = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      lazyConnect: false,
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        this.logger.warn(`Redis retry attempt ${times}, delay: ${delay}ms`);
        return delay;
      },
    });

    this.subscriber = new Redis(redisUrl);
    this.publisher = new Redis(redisUrl);

    this.client.on('connect', () => this.logger.log('Redis client connected'));
    this.client.on('error', (err) => this.logger.error('Redis client error', err));
    this.client.on('ready', () => this.logger.log('Redis client ready'));
  }

  async onModuleDestroy() {
    await this.client.quit();
    await this.subscriber.quit();
    await this.publisher.quit();
    this.logger.log('Redis connections closed');
  }

  getClient(): Redis { return this.client; }
  getSubscriber(): Redis { return this.subscriber; }
  getPublisher(): Redis { return this.publisher; }

  // ─── ATOMIC STOCK LOCK (The Core of Concurrency) ─────────────────────────
  /**
   * Attempts to acquire an atomic lock on a product's stock.
   * Uses SET PX NX (Set with TTL in milliseconds, only if Not eXists).
   * Only ONE thread/process can hold the lock at a time.
   * This is THE guarantee against double-selling.
   */
  async acquireProductLock(productId: string, ttlMs = 5000): Promise<string | null> {
    const lockKey = `product:${productId}:lock`;
    const lockToken = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // SET key value PX milliseconds NX - atomic!
    const result = await (this.client as any).set(lockKey, lockToken, 'PX', ttlMs, 'NX');

    if (result === 'OK') {
      this.logger.debug(`Lock acquired for product ${productId}: ${lockToken}`);
      return lockToken;
    }

    this.logger.debug(`Lock NOT acquired for product ${productId} - another process holds it`);
    return null;
  }

  /**
   * Releases a lock safely. Only releases if the token matches (prevents
   * releasing another process's lock if our TTL expired).
   */
  async releaseProductLock(productId: string, lockToken: string): Promise<boolean> {
    const lockKey = `product:${productId}:lock`;

    // Lua script for atomic check-and-delete
    const luaScript = `
      if redis.call("GET", KEYS[1]) == ARGV[1] then
        return redis.call("DEL", KEYS[1])
      else
        return 0
      end
    `;

    const result = await this.client.eval(luaScript, 1, lockKey, lockToken) as number;
    const released = result === 1;

    if (released) {
      this.logger.debug(`Lock released for product ${productId}`);
    } else {
      this.logger.warn(`Lock release failed for product ${productId} - token mismatch or expired`);
    }

    return released;
  }

  // ─── SESSION STATE ───────────────────────────────────────────────────────
  async setSessionState(sessionId: string, state: Record<string, any>, ttlSeconds = 86400): Promise<void> {
    const key = `session:${sessionId}:state`;
    await this.client.setex(key, ttlSeconds, JSON.stringify(state));
  }

  async getSessionState(sessionId: string): Promise<Record<string, any> | null> {
    const key = `session:${sessionId}:state`;
    const data = await this.client.get(key);
    return data ? JSON.parse(data) : null;
  }

  // ─── METRICS COUNTERS ────────────────────────────────────────────────────
  async incrementCounter(key: string, by = 1): Promise<number> {
    return this.client.incrby(key, by);
  }

  async getCounter(key: string): Promise<number> {
    const val = await this.client.get(key);
    return val ? parseInt(val, 10) : 0;
  }

  async setWithTTL(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.client.setex(key, ttlSeconds, value);
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async del(key: string): Promise<number> {
    return this.client.del(key);
  }

  // ─── PUB/SUB ────────────────────────────────────────────────────────────
  async publish(channel: string, message: string): Promise<number> {
    return this.publisher.publish(channel, message);
  }

  async subscribe(channel: string, handler: (message: string) => void): Promise<void> {
    await this.subscriber.subscribe(channel);
    this.subscriber.on('message', (ch, msg) => {
      if (ch === channel) handler(msg);
    });
  }

  // ─── RATE LIMITING (for auto-reply flood protection) ────────────────────
  async checkRateLimit(key: string, maxRequests: number, windowMs: number): Promise<boolean> {
    const now = Date.now();
    const windowKey = `ratelimit:${key}:${Math.floor(now / windowMs)}`;

    const count = await this.client.incr(windowKey);
    if (count === 1) {
      await this.client.pexpire(windowKey, windowMs);
    }

    return count <= maxRequests;
  }

  // ─── LATENCY TRACKING ────────────────────────────────────────────────────
  async recordLatency(sessionId: string, latencyMs: number): Promise<void> {
    const key = `session:${sessionId}:latencies`;
    await this.client.lpush(key, latencyMs.toString());
    await this.client.ltrim(key, 0, 999); // Keep last 1000 samples
    await this.client.expire(key, 86400);
  }

  async getAverageLatency(sessionId: string): Promise<number> {
    const key = `session:${sessionId}:latencies`;
    const values = await this.client.lrange(key, 0, -1);
    if (!values.length) return 0;
    const sum = values.reduce((acc, v) => acc + parseInt(v, 10), 0);
    return Math.round(sum / values.length);
  }
}