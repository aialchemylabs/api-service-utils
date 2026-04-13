import type { LoggerLike } from '../logger/logger.js';

export interface ProcessManagerConfig {
	lockFilePath: string;
	serviceName: string;
	metadata?: Record<string, unknown>;
	logger?: LoggerLike;
}

export interface ProcessLockData {
	pid: number;
	startTime: string;
	serviceName: string;
	[key: string]: unknown;
}
