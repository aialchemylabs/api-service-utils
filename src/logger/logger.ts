import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import winston from 'winston';
import type { LoggerConfig, Logger } from './logger.types.js';

const DEFAULT_SERVICE = 'api-service-utils';
const DEFAULT_VERSION = '0.0.0';
const DEFAULT_LEVEL = 'info';

const buildFormat = (): winston.Logform.Format =>
	winston.format.combine(winston.format.timestamp(), winston.format.errors({ stack: true }), winston.format.json());

const buildConsoleTransport = (): winston.transport =>
	new winston.transports.Console({
		format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
	});

/**
 * Create a winston logger instance.
 *
 * File transports are opt-in via `config.file`. No filesystem side effects occur unless
 * a file transport is configured, so this is safe to import in serverless or read-only
 * environments.
 */
export const createLogger = (config: LoggerConfig = {}): Logger => {
	const {
		level = DEFAULT_LEVEL,
		service = DEFAULT_SERVICE,
		version = DEFAULT_VERSION,
		file,
		extraTransports = [],
	} = config;

	const transports: winston.transport[] = [buildConsoleTransport(), ...extraTransports];

	if (file) {
		const { dir, combinedFilename = 'combined.log', errorFilename = 'error.log' } = file;
		if (!existsSync(dir)) {
			mkdirSync(dir, { recursive: true });
		}
		transports.push(
			new winston.transports.File({ filename: join(dir, combinedFilename) }),
			new winston.transports.File({ filename: join(dir, errorFilename), level: 'error' }),
		);
	}

	return winston.createLogger({
		level,
		format: buildFormat(),
		defaultMeta: { service, version },
		transports,
	});
};

/**
 * Minimal logger interface used by consumers that want to inject a logger without
 * taking a hard dependency on winston.
 */
export interface LoggerLike {
	info: (message: string, meta?: Record<string, unknown>) => void;
	warn: (message: string, meta?: Record<string, unknown>) => void;
	error: (message: string, meta?: Record<string, unknown>) => void;
	debug?: (message: string, meta?: Record<string, unknown>) => void;
}

export const noopLogger: LoggerLike = {
	info: () => {},
	warn: () => {},
	error: () => {},
	debug: () => {},
};
