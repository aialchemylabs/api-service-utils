import { createClient, type RedisClientType } from 'redis';
import { noopLogger, type LoggerLike } from '../logger/logger.js';
import type { RedisSessionServiceConfig } from './redisService.types.js';

/**
 * Redis-backed session store.
 *
 * Manages a single Redis client and provides typed JSON session operations.
 * The logger is injected so this module has no dependency on a module-level singleton.
 */
export class RedisSessionService {
	private client: RedisClientType | null = null;
	private connected = false;
	private readonly url: string;
	private readonly logger: LoggerLike;

	constructor(config: RedisSessionServiceConfig) {
		this.url = config.url;
		this.logger = config.logger ?? noopLogger;
	}

	async connect(): Promise<void> {
		try {
			this.logger.info('Connecting to Redis', { url: this.redactedUrl() });

			const client = createClient({ url: this.url }) as RedisClientType;
			this.client = client;

			client.on('error', (error: unknown) => {
				this.logger.error('Redis client error', {
					error: error instanceof Error ? error.message : String(error),
				});
				this.connected = false;
			});
			client.on('connect', () => this.logger.info('Redis client connected'));
			client.on('ready', () => {
				this.logger.info('Redis client ready');
				this.connected = true;
			});
			client.on('end', () => {
				this.logger.info('Redis client connection ended');
				this.connected = false;
			});

			await client.connect();
			await client.ping();
			this.logger.info('Redis connection successful');
		} catch (error) {
			this.logger.error('Failed to connect to Redis', {
				error: error instanceof Error ? error.message : String(error),
			});
			this.connected = false;
			throw error;
		}
	}

	async disconnect(): Promise<void> {
		if (!this.client || !this.connected) return;
		try {
			this.logger.info('Disconnecting from Redis');
			await this.client.quit();
			this.connected = false;
			this.logger.info('Redis disconnected successfully');
		} catch (error) {
			this.logger.error('Error disconnecting from Redis', {
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}

	isConnected(): boolean {
		return this.connected && this.client !== null;
	}

	getClient(): RedisClientType | null {
		return this.client;
	}

	async setSession(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
		const client = this.requireClient();
		try {
			const serialized = JSON.stringify(value);
			if (ttlSeconds !== undefined) {
				await client.setEx(key, ttlSeconds, serialized);
			} else {
				await client.set(key, serialized);
			}
		} catch (error) {
			this.logger.error('Failed to set session value', {
				key,
				error: error instanceof Error ? error.message : String(error),
			});
			throw error;
		}
	}

	async getSession<T = unknown>(key: string): Promise<T | null> {
		const client = this.requireClient();
		try {
			const value = await client.get(key);
			if (value === null) return null;
			return JSON.parse(value) as T;
		} catch (error) {
			this.logger.error('Failed to get session value', {
				key,
				error: error instanceof Error ? error.message : String(error),
			});
			throw error;
		}
	}

	async deleteSession(key: string): Promise<void> {
		const client = this.requireClient();
		try {
			await client.del(key);
		} catch (error) {
			this.logger.error('Failed to delete session value', {
				key,
				error: error instanceof Error ? error.message : String(error),
			});
			throw error;
		}
	}

	async hasSession(key: string): Promise<boolean> {
		const client = this.requireClient();
		try {
			return (await client.exists(key)) === 1;
		} catch (error) {
			this.logger.error('Failed to check session existence', {
				key,
				error: error instanceof Error ? error.message : String(error),
			});
			throw error;
		}
	}

	private requireClient(): RedisClientType {
		if (!this.connected || !this.client) {
			throw new Error('Redis not connected');
		}
		return this.client;
	}

	private redactedUrl(): string {
		return this.url.replace(/\/\/.*@/, '//***@');
	}
}
