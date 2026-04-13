import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLogger, noopLogger } from './logger.js';

describe('createLogger', () => {
	it('creates a logger with the provided level and default meta', () => {
		const logger = createLogger({ level: 'debug', service: 'svc', version: '1.2.3' });
		expect(logger.level).toBe('debug');
		expect(logger.defaultMeta).toEqual({ service: 'svc', version: '1.2.3' });
	});

	it('does not touch the filesystem when file config is absent', () => {
		expect(() => createLogger()).not.toThrow();
	});

	it('creates the log directory when file config is provided', () => {
		const dir = mkdtempSync(join(tmpdir(), 'logger-test-'));
		const logDir = join(dir, 'nested', 'logs');
		try {
			const logger = createLogger({ file: { dir: logDir } });
			expect(logger.transports.length).toBeGreaterThanOrEqual(3);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe('noopLogger', () => {
	it('implements LoggerLike without throwing', () => {
		expect(() => noopLogger.info('x')).not.toThrow();
		expect(() => noopLogger.warn('x')).not.toThrow();
		expect(() => noopLogger.error('x')).not.toThrow();
		expect(() => noopLogger.debug?.('x')).not.toThrow();
	});
});

describe('middleware', () => {
	let calls: Array<{ level: string; msg: string; meta?: Record<string, unknown> }>;
	let fakeLogger: ReturnType<typeof makeFake>;

	const makeFake = () => {
		const record = (level: string) => (msg: string, meta?: Record<string, unknown>) => {
			calls.push({ level, msg, meta });
		};
		return { info: record('info'), warn: record('warn'), error: record('error') };
	};

	beforeEach(() => {
		calls = [];
		fakeLogger = makeFake();
	});

	afterEach(() => {
		calls = [];
	});

	it('logs requests on finish', async () => {
		const { createRequestLogger } = await import('./middleware.js');
		const mw = createRequestLogger(fakeLogger);
		const listeners: Array<() => void> = [];
		const req = { method: 'GET', url: '/x', get: () => 'ua', ip: '1.1.1.1' } as never;
		const res = { on: (_: string, fn: () => void) => listeners.push(fn), statusCode: 200 } as never;
		let nextCalled = false;
		mw(req, res, () => {
			nextCalled = true;
		});
		expect(nextCalled).toBe(true);
		for (const fn of listeners) fn();
		expect(calls).toHaveLength(1);
		expect(calls[0]?.level).toBe('info');
		expect(calls[0]?.meta?.method).toBe('GET');
	});

	it('logs errors and forwards them', async () => {
		const { createErrorLogger } = await import('./middleware.js');
		const mw = createErrorLogger(fakeLogger);
		const req = { method: 'POST', url: '/x', get: () => 'ua', ip: '1.1.1.1' } as never;
		const res = { statusCode: 500 } as never;
		let forwarded: unknown;
		mw(new Error('boom'), req, res, (e: unknown) => {
			forwarded = e;
		});
		expect(calls).toHaveLength(1);
		expect(calls[0]?.level).toBe('error');
		expect((forwarded as Error).message).toBe('boom');
	});
});
