/**
 * Process lock utilities for preventing multiple instances of a service from
 * running simultaneously. The logger is injected so this module has no
 * dependency on a module-level singleton.
 */

import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { noopLogger, type LoggerLike } from '../logger/logger.js';
import type { ProcessLockData, ProcessManagerConfig } from './processManager.types.js';

const resolveLogger = (config: ProcessManagerConfig): LoggerLike => config.logger ?? noopLogger;

export const createProcessLock = (config: ProcessManagerConfig): void => {
	const logger = resolveLogger(config);
	try {
		const lockData: ProcessLockData = {
			pid: process.pid,
			startTime: new Date().toISOString(),
			serviceName: config.serviceName,
			...(config.metadata ?? {}),
		};
		writeFileSync(config.lockFilePath, JSON.stringify(lockData, null, 2));
		logger.info('Process lock created', {
			pid: process.pid,
			serviceName: config.serviceName,
			lockFilePath: config.lockFilePath,
		});
	} catch (error) {
		logger.error('Failed to create process lock', {
			error: error instanceof Error ? error.message : String(error),
			serviceName: config.serviceName,
		});
		throw error;
	}
};

export const removeProcessLock = (config: ProcessManagerConfig): void => {
	const logger = resolveLogger(config);
	try {
		if (existsSync(config.lockFilePath)) {
			unlinkSync(config.lockFilePath);
			logger.info('Process lock removed', { serviceName: config.serviceName });
		}
	} catch (error) {
		logger.error('Failed to remove process lock', {
			error: error instanceof Error ? error.message : String(error),
			serviceName: config.serviceName,
		});
	}
};

export const isAnotherInstanceRunning = (config: ProcessManagerConfig): boolean => {
	const logger = resolveLogger(config);
	if (!existsSync(config.lockFilePath)) return false;

	try {
		const lockData = JSON.parse(readFileSync(config.lockFilePath, 'utf8')) as ProcessLockData;
		const lockPid = lockData.pid;

		try {
			process.kill(lockPid, 0);
			logger.warn('Another instance is already running', {
				serviceName: config.serviceName,
				lockPid,
			});
			return true;
		} catch {
			logger.info('Removing stale lock file', { serviceName: config.serviceName, lockPid });
			removeProcessLock(config);
			return false;
		}
	} catch (error) {
		logger.error('Error reading lock file', {
			error: error instanceof Error ? error.message : String(error),
			serviceName: config.serviceName,
		});
		removeProcessLock(config);
		return false;
	}
};

export const initializeProcessManagement = (config: ProcessManagerConfig): void => {
	const logger = resolveLogger(config);

	if (isAnotherInstanceRunning(config)) {
		logger.error('Another instance is already running', { serviceName: config.serviceName });
		process.exit(1);
	}

	createProcessLock(config);

	let cleanedUp = false;
	const cleanup = (): void => {
		if (cleanedUp) return;
		cleanedUp = true;
		logger.info('Cleaning up process lock', { serviceName: config.serviceName });
		removeProcessLock(config);
	};

	const handleSignal = (signal: NodeJS.Signals): void => {
		logger.info('Received signal, performing graceful shutdown', {
			serviceName: config.serviceName,
			signal,
		});
		cleanup();
		process.exit(0);
	};

	process.once('SIGTERM', () => handleSignal('SIGTERM'));
	process.once('SIGINT', () => handleSignal('SIGINT'));
	process.once('exit', cleanup);

	process.once('uncaughtException', (error, origin) => {
		logger.error('Uncaught Exception', {
			error: error.message,
			stack: error.stack,
			serviceName: config.serviceName,
			origin,
		});
		cleanup();
		process.exit(1);
	});

	process.once('unhandledRejection', (reason) => {
		logger.error('Unhandled Rejection', {
			reason: reason instanceof Error ? reason.message : String(reason),
			serviceName: config.serviceName,
		});
		cleanup();
		process.exit(1);
	});
};
