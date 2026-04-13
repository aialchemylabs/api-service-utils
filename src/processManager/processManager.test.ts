import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createProcessLock, isAnotherInstanceRunning, removeProcessLock } from './processManager.js';
import type { ProcessLockData } from './processManager.types.js';

describe('process lock helpers', () => {
	let dir: string;
	let lockFilePath: string;

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), 'proc-lock-'));
		lockFilePath = join(dir, 'svc.lock');
	});

	afterEach(() => {
		rmSync(dir, { recursive: true, force: true });
	});

	it('writes a lock file containing the current PID', () => {
		createProcessLock({ lockFilePath, serviceName: 'svc', metadata: { port: 1234 } });
		const data = JSON.parse(readFileSync(lockFilePath, 'utf8')) as ProcessLockData;
		expect(data.pid).toBe(process.pid);
		expect(data.serviceName).toBe('svc');
		expect(data.port).toBe(1234);
	});

	it('removes its own lock file', () => {
		createProcessLock({ lockFilePath, serviceName: 'svc' });
		removeProcessLock({ lockFilePath, serviceName: 'svc' });
		expect(isAnotherInstanceRunning({ lockFilePath, serviceName: 'svc' })).toBe(false);
	});

	it('detects a live process via its lock file', () => {
		createProcessLock({ lockFilePath, serviceName: 'svc' });
		expect(isAnotherInstanceRunning({ lockFilePath, serviceName: 'svc' })).toBe(true);
	});

	it('removes a stale lock file pointing at a dead PID', () => {
		const stale: ProcessLockData = {
			pid: 2_147_483_646,
			startTime: new Date().toISOString(),
			serviceName: 'svc',
		};
		writeFileSync(lockFilePath, JSON.stringify(stale));
		expect(isAnotherInstanceRunning({ lockFilePath, serviceName: 'svc' })).toBe(false);
		expect(existsSync(lockFilePath)).toBe(false);
	});
});
