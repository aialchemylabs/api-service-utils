import type { LoggerLike } from '../logger/logger.js';

export interface RedisSessionServiceConfig {
	url: string;
	logger?: LoggerLike;
}
